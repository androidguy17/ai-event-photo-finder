"""On-demand streamed ZIP generator and single full-resolution photo fetcher."""

from __future__ import annotations

from concurrent.futures import ThreadPoolExecutor, as_completed
import logging
import re
import threading
import time
import zipfile
from io import BytesIO
from pathlib import PurePosixPath
from typing import Any, Callable, Iterator
from urllib.parse import urlparse

import httpx
import zipstream

from app.config import Settings, settings
from app.database import Database
from app.session_renewer import (
    SessionRenewer,
    _BROWSER_USER_AGENT,
    _normalize_sharepoint_probe_url,
    infer_sharepoint_origin,
)

logger = logging.getLogger(__name__)

_SHARE_COOKIE_TTL_SECONDS = 900.0  # 15 minutes in-memory cache per SharePoint folder


def _is_sharepoint_url(url: str) -> bool:
    if not url:
        return False
    host = (urlparse(url).netloc or "").lower()
    return "sharepoint.com" in host or "1drv.ms" in host


def _snapshot_cookies(jar: httpx.Cookies) -> list[dict[str, Any]]:
    snap: list[dict[str, Any]] = []
    for hc in jar.jar:
        if hc.name and hc.value is not None:
            snap.append(
                {
                    "name": str(hc.name),
                    "value": str(hc.value),
                    "domain": str(hc.domain or ""),
                    "path": str(hc.path or "/"),
                }
            )
    return snap


def _jar_from_snapshot(snap: list[dict[str, Any]]) -> httpx.Cookies:
    jar = httpx.Cookies()
    for c in snap:
        jar.set(c["name"], c["value"], domain=c.get("domain", ""), path=c.get("path", "/"))
    return jar


def _merge_cookies_into_jar(target: httpx.Cookies, extra: httpx.Cookies) -> None:
    for hc in extra.jar:
        if hc.name and hc.value is not None:
            target.set(
                str(hc.name),
                str(hc.value),
                domain=str(hc.domain or ""),
                path=str(hc.path or "/"),
            )


class UpstreamAuthRequiredError(RuntimeError):
    """Raised when an upstream photo URL returns 401/403 or HTML/login content."""


def detect_image_media_type(data: bytes, content_type: str = "") -> str | None:
    """Detect image MIME type from magic bytes and explicitly reject HTML login pages."""
    if not data:
        return None
    head = data[:32]
    head_stripped = data[:256].lstrip().lower()
    ct = (content_type or "").split(";", 1)[0].strip().lower()

    if ct in {"text/html", "application/xhtml+xml"}:
        return None
    if head_stripped.startswith((b"<!doctype", b"<html", b"<?xml", b"<script", b"<head", b"<body")):
        return None

    if head.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if head.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if head[:4] == b"RIFF" and head[8:12] == b"WEBP":
        return "image/webp"
    if head.startswith((b"GIF87a", b"GIF89a")):
        return "image/gif"
    if head.startswith(b"BM"):
        return "image/bmp"
    if head.startswith((b"II*\x00", b"MM\x00*")):
        return "image/tiff"
    if len(head) >= 12 and head[4:8] == b"ftyp":
        brand = head[8:12].lower()
        if brand in {b"avif", b"avis"}:
            return "image/avif"
        if brand in {b"heic", b"heix", b"hevc", b"hevx", b"heim", b"heis", b"mif1", b"msf1"}:
            return "image/heic"

    # Reject unknown payloads with non-image content types (e.g. JSON error pages).
    if ct.startswith("image/"):
        return ct
    return None


def sanitize_zip_filename(name: str, fallback: str = "photo.jpg") -> str:
    base = PurePosixPath(name.replace("\\", "/")).name
    base = re.sub(r"[^\w.\- ()]", "_", base).strip(" .")
    return base or fallback


def _dedupe_name(name: str, seen: dict[str, int]) -> str:
    if name not in seen:
        seen[name] = 1
        return name
    stem = PurePosixPath(name).stem
    suffix = PurePosixPath(name).suffix
    count = seen[name]
    while True:
        candidate = f"{stem}_{count}{suffix}"
        count += 1
        if candidate not in seen:
            seen[name] = count
            seen[candidate] = 1
            return candidate


def _build_cookie_jar_from_storage_state(storage_state: dict[str, Any] | None) -> httpx.Cookies:
    jar = httpx.Cookies()
    if not storage_state:
        return jar
    for cookie in storage_state.get("cookies", []):
        name = cookie.get("name")
        value = cookie.get("value")
        domain = cookie.get("domain", "")
        path = cookie.get("path", "/")
        if name and value is not None:
            jar.set(name, value, domain=domain, path=path)
    return jar


def default_fetch_bytes(
    photo: dict[str, Any],
    *,
    cookies: httpx.Cookies | None = None,
    timeout: float = 60.0,
    remote_zip_cache: dict[str, bytes] | None = None,
    client: httpx.Client | None = None,
) -> bytes:
    """Fetch a single full-resolution photo on demand from its source."""
    source_type = photo.get("source_type", "http")
    source_url = photo.get("source_url", "")
    source_meta = photo.get("source_meta") or {}

    if source_type == "zip_entry":
        local_zip_path = source_meta.get("local_zip_path")
        member_name = source_meta.get("zip_member") or photo.get("source_key", "")
        if local_zip_path:
            with zipfile.ZipFile(local_zip_path, "r") as zf:
                return zf.read(member_name)
        zip_url = source_meta.get("zip_url") or source_url
        if zip_url:
            if remote_zip_cache is not None and zip_url in remote_zip_cache:
                raw_zip = remote_zip_cache[zip_url]
            else:
                if client is not None:
                    resp = client.get(zip_url)
                    if resp.status_code in (401, 403):
                        raise UpstreamAuthRequiredError(
                            "Authentication required to download archive."
                        )
                    resp.raise_for_status()
                    raw_zip = resp.content
                else:
                    with httpx.Client(
                        follow_redirects=True, timeout=timeout, cookies=cookies
                    ) as temp_client:
                        resp = temp_client.get(zip_url)
                        if resp.status_code in (401, 403):
                            raise UpstreamAuthRequiredError(
                                "Authentication required to download archive."
                            )
                        resp.raise_for_status()
                        raw_zip = resp.content
                if remote_zip_cache is not None:
                    remote_zip_cache[zip_url] = raw_zip
            with zipfile.ZipFile(BytesIO(raw_zip), "r") as zf:
                return zf.read(member_name)
        raise ValueError(f"ZIP entry '{member_name}' has no accessible archive source.")

    if not source_url:
        raise ValueError(f"Photo '{photo.get('filename')}' has no download URL.")

    headers = {"User-Agent": _BROWSER_USER_AGENT}
    if client is not None:
        resp = client.get(source_url, headers=headers)
    else:
        with httpx.Client(follow_redirects=True, timeout=timeout, cookies=cookies) as temp_client:
            resp = temp_client.get(source_url, headers=headers)

    # SharePoint Online frequently hides unauthorized / unredeemed shared-folder files
    # behind HTTP 404 (-2130575338, "The file ... does not exist") until the folder's
    # sharing link (&share=...) has been redeemed into a folder-scoped FedAuth cookie.
    if resp.status_code in (401, 403) or (
        resp.status_code == 404 and _is_sharepoint_url(source_url)
    ):
        raise UpstreamAuthRequiredError(
            "Authentication or SharePoint folder redemption required to download original photo."
        )
    resp.raise_for_status()
    payload = resp.content
    content_type = resp.headers.get("content-type", "")
    if detect_image_media_type(payload, content_type) is None:
        raise UpstreamAuthRequiredError(
            "Upstream returned a login page instead of an image."
        )
    return payload


class ZipStreamer:
    """Streams a ZIP archive or fetches individual full-res photos directly."""

    def __init__(
        self,
        db: Database,
        cfg: Settings = settings,
        fetcher: Callable[..., bytes] | None = None,
        session_renewer: SessionRenewer | None = None,
    ) -> None:
        self.db = db
        self.cfg = cfg
        self._fetcher = fetcher or default_fetch_bytes
        self._is_default_fetcher = fetcher is None
        self._renewer = session_renewer
        self._share_cache_lock = threading.Lock()
        self._share_cookie_cache: dict[str, tuple[list[dict[str, Any]], float]] = {}

    def _normalized_folder_url(self, event: dict[str, Any]) -> str:
        folder_url = str((event.get("source_config") or {}).get("folder_url") or "").strip()
        if not _is_sharepoint_url(folder_url):
            return ""
        origin = infer_sharepoint_origin(None, folder_url)
        return _normalize_sharepoint_probe_url(origin, folder_url)

    def _get_cached_share_cookies(self, norm_folder_url: str) -> httpx.Cookies | None:
        if not norm_folder_url:
            return None
        with self._share_cache_lock:
            entry = self._share_cookie_cache.get(norm_folder_url)
            if not entry:
                return None
            snap, expires_at = entry
            if time.monotonic() >= expires_at:
                self._share_cookie_cache.pop(norm_folder_url, None)
                return None
            return _jar_from_snapshot(snap)

    def _set_cached_share_cookies(self, norm_folder_url: str, jar: httpx.Cookies) -> None:
        if not norm_folder_url:
            return
        snap = _snapshot_cookies(jar)
        if not snap:
            return
        with self._share_cache_lock:
            self._share_cookie_cache[norm_folder_url] = (
                snap,
                time.monotonic() + _SHARE_COOKIE_TTL_SECONDS,
            )

    def _evict_cached_share_cookies(self, norm_folder_url: str) -> None:
        if not norm_folder_url:
            return
        with self._share_cache_lock:
            self._share_cookie_cache.pop(norm_folder_url, None)

    def _redeem_sharepoint_folder(
        self,
        norm_folder_url: str,
        *,
        base_cookies: httpx.Cookies | None = None,
    ) -> httpx.Cookies | None:
        """Visit a normalized SharePoint sharing URL to obtain a folder-scoped FedAuth cookie."""
        if not norm_folder_url:
            return None
        seed_jar = httpx.Cookies()
        if base_cookies is not None:
            _merge_cookies_into_jar(seed_jar, base_cookies)
        try:
            with httpx.Client(
                follow_redirects=True,
                timeout=min(float(self.cfg.http_timeout_seconds), 25.0),
                cookies=seed_jar,
                headers={"User-Agent": _BROWSER_USER_AGENT},
            ) as client:
                resp = client.get(norm_folder_url)
                final_url = str(resp.url).lower()
                if "login.microsoftonline.com" in final_url or "login.live.com" in final_url:
                    return None
                if resp.status_code != 200:
                    return None
                snap = _snapshot_cookies(client.cookies)
                if not any(c["name"].lower() == "fedauth" for c in snap):
                    return None
                return _jar_from_snapshot(snap)
        except Exception as exc:
            logger.debug("SharePoint folder link redemption failed for %s: %s", norm_folder_url, exc)
            return None

    def _resolve_session_id(self, event: dict[str, Any]) -> int | None:
        source_config = event.get("source_config") or {}
        session_id = source_config.get("session_id")
        if session_id:
            return int(session_id)
        # Fallback for events imported via cookie-free bundle onto Cloud Run:
        # automatically use the newest saved M365 session if one exists.
        if event.get("ingestion_mode") in {"playwright_sso", "onedrive_link"}:
            return self.db.get_latest_browser_session_id("microsoft")
        return None

    def _event_cookies(self, event: dict[str, Any]) -> tuple[httpx.Cookies, int | None]:
        session_id = self._resolve_session_id(event)
        storage_state = (
            self.db.get_browser_storage_state(session_id) if session_id else None
        )
        return _build_cookie_jar_from_storage_state(storage_state), session_id

    def _fetch_single_once(
        self,
        *,
        photo: dict[str, Any],
        cookies: httpx.Cookies,
        session_id: int | None,
    ) -> tuple[bytes, str]:
        if self._is_default_fetcher:
            with httpx.Client(
                follow_redirects=True,
                timeout=self.cfg.http_timeout_seconds,
                cookies=cookies,
            ) as client:
                data = default_fetch_bytes(
                    photo,
                    cookies=cookies,
                    timeout=self.cfg.http_timeout_seconds,
                    remote_zip_cache={},
                    client=client,
                )
                if session_id and self._renewer:
                    self._renewer.persist_cookie_updates(session_id, client.cookies)
        else:
            data = self._fetcher(
                photo,
                cookies=cookies,
                timeout=self.cfg.http_timeout_seconds,
                remote_zip_cache={},
            )
        media_type = detect_image_media_type(data)
        if media_type is None:
            raise UpstreamAuthRequiredError(
                "Upstream returned a login page instead of an image."
            )
        return data, media_type

    def fetch_single_photo(
        self,
        *,
        event: dict[str, Any],
        photo: dict[str, Any],
    ) -> tuple[bytes, str]:
        """Fetch one validated full-resolution image, redeeming SharePoint links and renewing M365 sessions."""
        norm_folder = self._normalized_folder_url(event) if self._is_default_fetcher else ""
        cached_jar = self._get_cached_share_cookies(norm_folder) if norm_folder else None
        cookies, session_id = self._event_cookies(event)

        if cached_jar is not None:
            try:
                return self._fetch_single_once(
                    photo=photo, cookies=cached_jar, session_id=None
                )
            except UpstreamAuthRequiredError:
                self._evict_cached_share_cookies(norm_folder)

        try:
            return self._fetch_single_once(
                photo=photo, cookies=cookies, session_id=session_id
            )
        except UpstreamAuthRequiredError:
            # Step 1: Fast pure-HTTP SharePoint share-link redemption.
            # Try a clean cookie jar first so a stale or other-owner FedAuth cannot block redemption,
            # then try with the saved M365 session cookies for org-only shared folders.
            if self._is_default_fetcher and norm_folder:
                clean_redeemed = self._redeem_sharepoint_folder(norm_folder, base_cookies=None)
                if clean_redeemed is not None:
                    try:
                        result = self._fetch_single_once(
                            photo=photo, cookies=clean_redeemed, session_id=None
                        )
                        self._set_cached_share_cookies(norm_folder, clean_redeemed)
                        return result
                    except UpstreamAuthRequiredError:
                        pass

                if session_id and len(cookies.jar) > 0:
                    auth_redeemed = self._redeem_sharepoint_folder(norm_folder, base_cookies=cookies)
                    if auth_redeemed is not None:
                        try:
                            result = self._fetch_single_once(
                                photo=photo, cookies=auth_redeemed, session_id=session_id
                            )
                            self._set_cached_share_cookies(norm_folder, auth_redeemed)
                            return result
                        except UpstreamAuthRequiredError:
                            pass

            # Step 2: Renew or bootstrap M365 session (for org-only folders whose session expired).
            if not self._renewer:
                raise
            probe_url = str((event.get("source_config") or {}).get("folder_url") or "")
            if session_id:
                renewed = self._renewer.check_and_renew(
                    session_id,
                    probe_url=probe_url,
                    force_renew=True,
                    allow_cooldown=True,
                )
            elif self._renewer.has_auto_credentials():
                renewed = self._renewer.bootstrap_session(
                    probe_url=probe_url,
                    allow_cooldown=True,
                )
                session_id = renewed.get("session_id")
            else:
                raise
            if not renewed.get("valid"):
                raise
            fresh_cookies, resolved_sid = self._event_cookies(event)
            if self._is_default_fetcher and norm_folder:
                post_renew_redeemed = self._redeem_sharepoint_folder(
                    norm_folder, base_cookies=fresh_cookies
                )
                if post_renew_redeemed is not None:
                    fresh_cookies = post_renew_redeemed
                    self._set_cached_share_cookies(norm_folder, post_renew_redeemed)
            return self._fetch_single_once(
                photo=photo, cookies=fresh_cookies, session_id=resolved_sid or session_id
            )

    def _prepare_zip_cookies(
        self,
        event: dict[str, Any],
    ) -> tuple[httpx.Cookies, int | None, bool]:
        """Resolve best cookie jar for streaming a ZIP. Returns (cookies, session_id, is_anonymous_share)."""
        cookies, session_id = self._event_cookies(event)
        norm_folder = self._normalized_folder_url(event) if self._is_default_fetcher else ""

        if norm_folder:
            cached = self._get_cached_share_cookies(norm_folder)
            if cached is not None:
                return cached, None, True
            clean_redeemed = self._redeem_sharepoint_folder(norm_folder, base_cookies=None)
            if clean_redeemed is not None:
                self._set_cached_share_cookies(norm_folder, clean_redeemed)
                return clean_redeemed, None, True
            if session_id and len(cookies.jar) > 0:
                auth_redeemed = self._redeem_sharepoint_folder(norm_folder, base_cookies=cookies)
                if auth_redeemed is not None:
                    self._set_cached_share_cookies(norm_folder, auth_redeemed)
                    return auth_redeemed, session_id, False

        # Fallback: proactively check/renew expired M365 session (or bootstrap if creds configured)
        if self._renewer:
            probe_url = str((event.get("source_config") or {}).get("folder_url") or "")
            if session_id:
                status = self._renewer.check_and_renew(
                    session_id,
                    probe_url=probe_url,
                    force_renew=False,
                    allow_cooldown=True,
                )
                if status.get("renewed"):
                    cookies, _ = self._event_cookies(event)
            elif self._renewer.has_auto_credentials():
                status = self._renewer.bootstrap_session(
                    probe_url=probe_url,
                    allow_cooldown=True,
                )
                if status.get("valid"):
                    cookies, session_id = self._event_cookies(event)
            if norm_folder and len(cookies.jar) > 0:
                post_redeemed = self._redeem_sharepoint_folder(norm_folder, base_cookies=cookies)
                if post_redeemed is not None:
                    self._set_cached_share_cookies(norm_folder, post_redeemed)
                    return post_redeemed, session_id, False

        return cookies, session_id, False

    def stream_photos_zip(
        self,
        *,
        event: dict[str, Any],
        photos: list[dict[str, Any]],
    ) -> Iterator[bytes]:
        if photos:
            cookies, session_id, is_anonymous_share = self._prepare_zip_cookies(event)
        else:
            cookies, session_id = self._event_cookies(event)
            is_anonymous_share = False

        remote_zip_cache: dict[str, bytes] = {}
        seen_names: dict[str, int] = {}
        skipped: list[str] = []

        # Pre-assign deduplicated archive names deterministically before parallel fetching.
        named_photos: list[tuple[str, dict[str, Any]]] = [
            (
                _dedupe_name(
                    sanitize_zip_filename(photo["filename"], f"photo_{photo['id']}.jpg"),
                    seen_names,
                ),
                photo,
            )
            for photo in photos
        ]

        zs = zipstream.ZipStream(compress_type=zipstream.ZIP_STORED)
        max_workers = min(4, max(1, len(named_photos)))

        def _chunk_stream(payload: bytes) -> Iterator[bytes]:
            chunk_size = 64 * 1024
            for offset in range(0, len(payload), chunk_size):
                yield payload[offset : offset + chunk_size]

        try:
            with httpx.Client(
                follow_redirects=True,
                timeout=self.cfg.http_timeout_seconds,
                cookies=cookies,
                limits=httpx.Limits(max_connections=8, max_keepalive_connections=6),
            ) as shared_client:
                def _fetch_one(safe_name: str, photo: dict[str, Any]) -> tuple[str, bytes]:
                    if self._is_default_fetcher:
                        data = default_fetch_bytes(
                            photo,
                            cookies=cookies,
                            timeout=self.cfg.http_timeout_seconds,
                            remote_zip_cache=remote_zip_cache,
                            client=shared_client,
                        )
                    else:
                        data = self._fetcher(
                            photo,
                            cookies=cookies,
                            timeout=self.cfg.http_timeout_seconds,
                            remote_zip_cache=remote_zip_cache,
                        )
                    if detect_image_media_type(data) is None:
                        raise UpstreamAuthRequiredError(
                            "Upstream returned a login page instead of an image."
                        )
                    return safe_name, data

                # Fetch up to 4 photos in parallel so bulk ZIPs stream ~3-4x faster.
                if max_workers == 1:
                    for safe_name, photo in named_photos:
                        try:
                            _, data = _fetch_one(safe_name, photo)
                        except Exception as exc:
                            logger.warning(
                                "Skipping photo %s (%s) during ZIP stream: %s",
                                photo.get("id"),
                                safe_name,
                                exc,
                            )
                            skipped.append(f"{safe_name}: {exc}")
                            continue
                        zs.add(_chunk_stream(data), arcname=safe_name)
                        yield from zs.file()
                        del data
                else:
                    with ThreadPoolExecutor(max_workers=max_workers) as pool:
                        future_map = {
                            pool.submit(_fetch_one, safe_name, photo): (safe_name, photo)
                            for safe_name, photo in named_photos
                        }
                        for future in as_completed(future_map):
                            safe_name, photo = future_map[future]
                            try:
                                _, data = future.result()
                            except Exception as exc:
                                logger.warning(
                                    "Skipping photo %s (%s) during ZIP stream: %s",
                                    photo.get("id"),
                                    safe_name,
                                    exc,
                                )
                                skipped.append(f"{safe_name}: {exc}")
                                continue
                            zs.add(_chunk_stream(data), arcname=safe_name)
                            yield from zs.file()
                            del data

            if skipped:
                error_report = ("\n".join(skipped) + "\n").encode("utf-8")
                err_name = _dedupe_name("_download_errors.txt", seen_names)
                zs.add(error_report, arcname=err_name)
                yield from zs.file()

            if session_id and self._renewer and not is_anonymous_share:
                self._renewer.persist_cookie_updates(session_id, shared_client.cookies)

            yield from zs.finalize()
        finally:
            remote_zip_cache.clear()
