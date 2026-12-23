"""On-demand streamed ZIP generator fetching only matched full-resolution images."""

from __future__ import annotations

import logging
import re
import zipfile
from io import BytesIO
from pathlib import PurePosixPath
from typing import Any, Callable, Iterator

import httpx
import zipstream

from app.config import Settings, settings
from app.database import Database

logger = logging.getLogger(__name__)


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
                with httpx.Client(
                    follow_redirects=True, timeout=timeout, cookies=cookies
                ) as client:
                    resp = client.get(zip_url)
                    resp.raise_for_status()
                    raw_zip = resp.content
                if remote_zip_cache is not None:
                    remote_zip_cache[zip_url] = raw_zip
            with zipfile.ZipFile(BytesIO(raw_zip), "r") as zf:
                return zf.read(member_name)
        raise ValueError(f"ZIP entry '{member_name}' has no accessible archive source.")

    if not source_url:
        raise ValueError(f"Photo '{photo.get('filename')}' has no download URL.")

    with httpx.Client(follow_redirects=True, timeout=timeout, cookies=cookies) as client:
        headers = {"User-Agent": "Mozilla/5.0 (compatible; AIEventPhotoFinder/1.0)"}
        resp = client.get(source_url, headers=headers)
        resp.raise_for_status()
        return resp.content


class ZipStreamer:
    """Streams a ZIP archive of only requested photos directly to the HTTP client."""

    def __init__(
        self,
        db: Database,
        cfg: Settings = settings,
        fetcher: Callable[..., bytes] | None = None,
    ) -> None:
        self.db = db
        self.cfg = cfg
        self._fetcher = fetcher or default_fetch_bytes

    def stream_photos_zip(
        self,
        *,
        event: dict[str, Any],
        photos: list[dict[str, Any]],
    ) -> Iterator[bytes]:
        source_config = event.get("source_config") or {}
        session_id = source_config.get("session_id")
        storage_state = (
            self.db.get_browser_storage_state(int(session_id)) if session_id else None
        )
        cookies = _build_cookie_jar_from_storage_state(storage_state)
        remote_zip_cache: dict[str, bytes] = {}
        seen_names: dict[str, int] = {}
        skipped: list[str] = []

        zs = zipstream.ZipStream(compress_type=zipstream.ZIP_STORED)

        try:
            for photo in photos:
                safe_name = _dedupe_name(
                    sanitize_zip_filename(photo["filename"], f"photo_{photo['id']}.jpg"),
                    seen_names,
                )
                try:
                    data = self._fetcher(
                        photo,
                        cookies=cookies,
                        timeout=self.cfg.http_timeout_seconds,
                        remote_zip_cache=remote_zip_cache,
                    )
                except Exception as exc:
                    logger.warning(
                        "Skipping photo %s (%s) during ZIP stream: %s",
                        photo.get("id"),
                        safe_name,
                        exc,
                    )
                    skipped.append(f"{safe_name}: {exc}")
                    continue

                def _chunk_stream(payload: bytes) -> Iterator[bytes]:
                    chunk_size = 64 * 1024
                    for offset in range(0, len(payload), chunk_size):
                        yield payload[offset : offset + chunk_size]

                # Stream one fetched photo at a time over the socket, then release its buffer.
                zs.add(_chunk_stream(data), arcname=safe_name)
                yield from zs.file()
                del data

            if skipped:
                error_report = ("\n".join(skipped) + "\n").encode("utf-8")
                err_name = _dedupe_name("_download_errors.txt", seen_names)
                zs.add(error_report, arcname=err_name)
                yield from zs.file()

            yield from zs.finalize()
        finally:
            remote_zip_cache.clear()
