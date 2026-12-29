"""Automatic Microsoft 365 / SharePoint session health check & silent renewal.

Works on both local Mac and Google Cloud Run:
1. Checks whether a saved SharePoint session (`FedAuth`/`rtFa`) is still valid.
2. Captures sliding-window `Set-Cookie` rotations from SharePoint and persists them
   back to SQLite (+ GCS sync on Cloud Run).
3. When `FedAuth` expires, automatically attempts silent renewal:
   - Step A (fast pure-HTTP): follows SharePoint -> login.microsoftonline.com
     redirects and auto-submits hidden SAML/OIDC forms using persistent Entra ID
     cookies (`ESTSAUTHPERSISTENT` / `ESTSAUTH`).
   - Step B (headless Playwright fallback, if Chromium is installed): loads the
     saved `storage_state` into headless Chromium, navigates to SharePoint so
     Microsoft's JS SSO / KMSI flow executes silently, and saves the newly minted
     `FedAuth` + `rtFa` + rotated cookies back to SQLite (+ GCS).
   - Step C (optional non-MFA env credentials): only if `M365_AUTO_EMAIL` and
     `M365_AUTO_PASSWORD` are explicitly configured in environment variables and
     Playwright is installed, attempts automated sign-in (stops cleanly if MFA
     approval is requested).
"""

from __future__ import annotations

import asyncio
from html.parser import HTMLParser
import logging
import os
import re
import threading
import time
from typing import Any, Callable
from urllib.parse import parse_qs, quote, unquote, urlencode, urljoin, urlparse

import httpx

from app.config import Settings, settings
from app.database import Database

logger = logging.getLogger(__name__)

_PERSISTENT_SSO_COOKIE_NAMES = {
    "estsauthpersistent",
    "estsauth",
    "estsauthlight",
}

_BROWSER_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
)


class _HiddenFormParser(HTMLParser):
    """Extract the first HTML form action and its input fields (for Entra auto-post SSO)."""

    def __init__(self) -> None:
        super().__init__()
        self._in_form = False
        self._found_form = False
        self.action: str = ""
        self.method: str = "GET"
        self.fields: dict[str, str] = {}

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        attr_map = {k.lower(): (v or "") for k, v in attrs}
        t = tag.lower()
        if t == "form" and not self._found_form:
            self._in_form = True
            self._found_form = True
            self.action = attr_map.get("action", "")
            self.method = (attr_map.get("method", "GET") or "GET").upper()
        elif t == "input" and self._in_form:
            name = attr_map.get("name", "")
            if name:
                self.fields[name] = attr_map.get("value", "")

    def handle_endtag(self, tag: str) -> None:
        if tag.lower() == "form" and self._in_form:
            self._in_form = False


def has_persistent_sso_cookies(storage_state: dict[str, Any] | None) -> bool:
    if not storage_state:
        return False
    for c in storage_state.get("cookies", []):
        if str(c.get("name", "")).lower() in _PERSISTENT_SSO_COOKIE_NAMES:
            return True
    return False


def build_cookie_jar(storage_state: dict[str, Any] | None) -> httpx.Cookies:
    jar = httpx.Cookies()
    if not storage_state:
        return jar
    for cookie in storage_state.get("cookies", []):
        name = cookie.get("name")
        value = cookie.get("value")
        domain = cookie.get("domain", "")
        path = cookie.get("path", "/")
        if name and value is not None:
            jar.set(str(name), str(value), domain=str(domain), path=str(path))
    return jar


def merge_jar_into_storage_state(
    storage_state: dict[str, Any] | None,
    jar: httpx.Cookies,
) -> tuple[dict[str, Any], bool]:
    """Merge any new or rotated cookies from an httpx cookie jar into storage_state."""
    base_cookies = list((storage_state or {}).get("cookies", []))
    origins = list((storage_state or {}).get("origins", []))
    index: dict[tuple[str, str, str], int] = {}
    for idx, c in enumerate(base_cookies):
        key = (
            str(c.get("name", "")),
            str(c.get("domain", "")).lower().lstrip("."),
            str(c.get("path", "/")) or "/",
        )
        index[key] = idx

    changed = False
    for hc in jar.jar:
        name = hc.name or ""
        if not name:
            continue
        domain = hc.domain or ""
        path = hc.path or "/"
        value = hc.value if hc.value is not None else ""
        key = (name, domain.lower().lstrip("."), path)
        entry: dict[str, Any] = {
            "name": name,
            "value": value,
            "domain": domain,
            "path": path,
            "httpOnly": bool(hc._rest.get("HttpOnly", False)) if hasattr(hc, "_rest") else False,
            "secure": bool(hc.secure),
            "sameSite": "None" if hc.secure else "Lax",
        }
        if hc.expires and hc.expires > 0:
            entry["expires"] = float(hc.expires)

        if key in index:
            old = base_cookies[index[key]]
            if old.get("value") != value or old.get("expires") != entry.get("expires"):
                merged = dict(old)
                merged["value"] = value
                if "expires" in entry:
                    merged["expires"] = entry["expires"]
                base_cookies[index[key]] = merged
                changed = True
        else:
            index[key] = len(base_cookies)
            base_cookies.append(entry)
            changed = True

    return {"cookies": base_cookies, "origins": origins}, changed


def infer_sharepoint_origin(
    storage_state: dict[str, Any] | None,
    fallback_url: str = "",
) -> str:
    """Resolve the SharePoint origin (e.g. https://bitsom-my.sharepoint.com) to probe."""
    if fallback_url:
        parsed = urlparse(fallback_url)
        if parsed.scheme in {"http", "https"} and parsed.netloc:
            return f"{parsed.scheme}://{parsed.netloc}"
    for c in (storage_state or {}).get("cookies", []):
        dom = str(c.get("domain", "")).lstrip(".")
        if dom.endswith(".sharepoint.com") and dom != "sharepoint.com":
            return f"https://{dom}"
    return ""


def _extract_sharepoint_site_url(origin: str, probe_url: str = "") -> str:
    """Extract https://<host>/personal/<user> or /sites/<name> from any SharePoint URL."""
    if not origin:
        return ""
    if probe_url:
        parsed = urlparse(probe_url)
        qs = parse_qs(parsed.query)
        candidates = [
            unquote(parsed.path or ""),
            unquote((qs.get("listurl") or [""])[0]),
            unquote((qs.get("id") or [""])[0]),
        ]
        for raw in candidates:
            if not raw:
                continue
            path = urlparse(raw).path if raw.startswith("http") else raw
            for marker in ("/personal/", "/sites/", "/teams/"):
                idx = path.lower().find(marker)
                if idx != -1:
                    rest = path[idx:].strip("/").split("/")
                    if len(rest) >= 2:
                        return f"{origin}/{rest[0]}/{rest[1]}"
    return origin


def _normalize_sharepoint_probe_url(origin: str, probe_url: str) -> str:
    """Convert SharePoint /shared?listurl=...&id=... SPA URLs to a direct onedrive.aspx URL."""
    if not probe_url:
        return origin
    parsed = urlparse(probe_url)
    if parsed.path.rstrip("/").lower() == "/shared":
        qs = parse_qs(parsed.query)
        item_id = (qs.get("id") or [""])[0]
        share_tok = (qs.get("share") or [""])[0]
        site_url = _extract_sharepoint_site_url(origin, probe_url)
        if site_url != origin and item_id:
            params: dict[str, str] = {"id": item_id}
            if share_tok:
                params["share"] = share_tok
            return f"{site_url}/_layouts/15/onedrive.aspx?{urlencode(params, quote_via=quote)}"
        return site_url or origin
    return probe_url


def _strip_sharepoint_cookies(storage_state: dict[str, Any] | None) -> dict[str, Any]:
    """Return a copy of storage_state without sharepoint.com cookies (keeps Entra/Microsoft SSO cookies)."""
    if not storage_state:
        return {"cookies": [], "origins": []}
    kept = [
        c
        for c in storage_state.get("cookies", [])
        if "sharepoint.com" not in str(c.get("domain", "")).lower()
    ]
    return {"cookies": kept, "origins": list(storage_state.get("origins", []))}


def _personal_site_url_for_email(origin: str, email: str) -> str:
    """Build https://<host>/personal/<user_slug> from an M365 email address."""
    if not origin or not email or "@" not in email:
        return ""
    slug = re.sub(r"[^a-z0-9]", "_", email.strip().lower())
    slug = re.sub(r"_+", "_", slug).strip("_")
    return f"{origin}/personal/{slug}" if slug else ""


def _is_sharepoint_url_bad(url: str) -> bool:
    low = (url or "").lower()
    return any(
        bad in low
        for bad in (
            "login.microsoftonline.com",
            "login.live.com",
            "accessdenied.aspx",
            "error.aspx",
            "authenticate.aspx",
        )
    )


def _is_sharepoint_auth_valid(
    client: httpx.Client,
    origin: str,
    probe_url: str = "",
    *,
    user_email: str = "",
) -> tuple[bool, str]:
    """Return (True, account_email_or_hint) if cookies authenticate against SharePoint."""
    if not origin:
        return False, ""
    site_url = _extract_sharepoint_site_url(origin, probe_url)
    normalized_probe = _normalize_sharepoint_probe_url(origin, probe_url)
    personal_url = _personal_site_url_for_email(origin, user_email)

    api_candidates: list[str] = []
    for base in (personal_url, site_url, origin):
        if base:
            cand = f"{base}/_api/web/currentuser"
            if cand not in api_candidates:
                api_candidates.append(cand)

    def _try_currentuser(url: str) -> tuple[bool, str]:
        resp = client.get(
            url,
            headers={
                "Accept": "application/json;odata=nometadata",
                "User-Agent": _BROWSER_USER_AGENT,
            },
            follow_redirects=False,
        )
        if resp.status_code == 200:
            ct = (resp.headers.get("content-type") or "").lower()
            if "json" in ct or resp.text.lstrip().startswith("{"):
                try:
                    data = resp.json()
                    hint = str(
                        data.get("Email")
                        or data.get("UserPrincipalName")
                        or data.get("Title")
                        or ""
                    )
                    return True, hint
                except Exception:
                    return True, ""
        return False, ""

    try:
        for api_url in api_candidates:
            ok, hint = _try_currentuser(api_url)
            if ok:
                return True, hint

        # Follow SharePoint root — lands on authenticated user's OneDrive (/personal/<user>/...)
        r_root = client.get(
            f"{origin}/",
            headers={"User-Agent": _BROWSER_USER_AGENT},
            follow_redirects=True,
        )
        final_root = str(r_root.url)
        if (
            r_root.status_code == 200
            and "sharepoint.com" in final_root.lower()
            and not _is_sharepoint_url_bad(final_root)
        ):
            body_head = r_root.text[:2048].lower()
            if "sign in to your account" not in body_head and "access denied" not in body_head:
                landed_site = _extract_sharepoint_site_url(origin, final_root)
                hint = ""
                if landed_site and landed_site != origin:
                    _, hint = _try_currentuser(f"{landed_site}/_api/web/currentuser")
                return True, hint

        # Fallback: verify authenticated access to the normalized folder/OneDrive URL
        if normalized_probe:
            parsed = urlparse(normalized_probe)
            if parsed.netloc and "sharepoint.com" in parsed.netloc.lower():
                r2 = client.get(
                    normalized_probe,
                    headers={"User-Agent": _BROWSER_USER_AGENT},
                    follow_redirects=False,
                )
                loc = (r2.headers.get("location") or "").lower()
                if r2.status_code == 200 and not _is_sharepoint_url_bad(str(r2.url)):
                    body_head = r2.text[:2048].lower()
                    if (
                        "login.microsoftonline.com" not in body_head
                        and "sign in to your account" not in body_head
                        and "access denied" not in body_head
                    ):
                        return True, ""
                if (
                    r2.status_code in {301, 302, 303, 307, 308}
                    and "sharepoint.com" in loc
                    and not _is_sharepoint_url_bad(loc)
                ):
                    r3 = client.get(
                        urljoin(normalized_probe, r2.headers["location"]),
                        headers={"User-Agent": _BROWSER_USER_AGENT},
                        follow_redirects=False,
                    )
                    if r3.status_code == 200 and not _is_sharepoint_url_bad(str(r3.url)):
                        body_head = r3.text[:2048].lower()
                        if (
                            "sign in to your account" not in body_head
                            and "access denied" not in body_head
                        ):
                            return True, ""
    except Exception as exc:
        logger.debug("SharePoint session probe failed for %s: %s", origin, exc)
    return False, ""


def _attempt_http_silent_sso_renew(
    client: httpx.Client,
    target_url: str,
) -> bool:
    """Follow SharePoint -> Entra ID silent redirects and hidden SSO POST forms."""
    url = target_url
    try:
        resp = client.get(
            url,
            headers={"User-Agent": _BROWSER_USER_AGENT},
            follow_redirects=True,
        )
        for _ in range(6):
            ct = (resp.headers.get("content-type") or "").lower()
            if "html" not in ct:
                break
            text = resp.text or ""
            parser = _HiddenFormParser()
            parser.feed(text)
            if not parser.action or not parser.fields:
                break
            action_url = urljoin(str(resp.url), parser.action)
            lower_action = action_url.lower()
            # Only auto-submit Microsoft/SharePoint SSO handoff forms (SAML/OIDC/KMSI)
            sso_keys = {"wresult", "id_token", "code", "wa", "ctx", "flowtoken", "canary", "t"}
            lower_field_names = {k.lower() for k in parser.fields}
            if not (lower_field_names & sso_keys):
                break
            if not (
                "sharepoint.com" in lower_action
                or "microsoftonline.com" in lower_action
                or "live.com" in lower_action
            ):
                break
            if parser.method == "POST":
                resp = client.post(
                    action_url,
                    data=parser.fields,
                    headers={"User-Agent": _BROWSER_USER_AGENT},
                    follow_redirects=True,
                )
            else:
                resp = client.get(
                    action_url,
                    params=parser.fields,
                    headers={"User-Agent": _BROWSER_USER_AGENT},
                    follow_redirects=True,
                )
            if "sharepoint.com" in str(resp.url).lower() and resp.status_code == 200:
                return True
    except Exception as exc:
        logger.info("HTTP silent SSO renewal step did not complete: %s", exc)
    return False


async def _attempt_playwright_silent_renew_async(
    storage_state: dict[str, Any],
    target_url: str,
    *,
    timeout_ms: int = 25000,
    auto_email: str = "",
    auto_password: str = "",
) -> tuple[dict[str, Any] | None, str]:
    """Use headless Chromium to silently renew SharePoint cookies via ESTSAUTHPERSISTENT (or optional env creds)."""
    try:
        from playwright.async_api import async_playwright
    except Exception:
        return None, "playwright_unavailable"

    pw = None
    browser = None
    context = None
    try:
        pw = await async_playwright().start()
        browser = await pw.chromium.launch(
            headless=True,
            timeout=30000,
            args=[
                "--no-sandbox",
                "--disable-setuid-sandbox",
                "--disable-dev-shm-usage",
                "--disable-gpu",
                "--disable-extensions",
                "--disable-background-networking",
            ],
        )
        clean_state = _strip_sharepoint_cookies(storage_state)
        context = await browser.new_context(
            storage_state=clean_state,
            viewport={"width": 1280, "height": 800},
            user_agent=_BROWSER_USER_AGENT,
        )
        page = await context.new_page()
        page.set_default_timeout(timeout_ms)

        try:
            await page.goto(target_url, wait_until="domcontentloaded", timeout=timeout_ms)
        except Exception as exc:
            logger.debug("Playwright renew initial goto notice: %s", exc)

        # Wait up to ~20s for silent Entra redirect, automated sign-in, KMSI, and SharePoint landing
        deadline = time.monotonic() + 22.0
        email_submitted = False
        password_submitted = False
        kmsi_clicked = False

        while time.monotonic() < deadline:
            cur_url = (page.url or "").lower()
            if "sharepoint.com" in cur_url and not _is_sharepoint_url_bad(cur_url):
                cookies = await context.cookies()
                has_fedauth = any(
                    str(c.get("name", "")).lower() == "fedauth"
                    and "sharepoint.com" in str(c.get("domain", "")).lower()
                    for c in cookies
                )
                has_user_session = any(
                    (
                        str(c.get("name", "")).lower() == "rtfa"
                        and "sharepoint.com" in str(c.get("domain", "")).lower()
                    )
                    or (
                        str(c.get("name", "")).lower() in {"estsauthpersistent", "estsauth"}
                        and "microsoftonline.com" in str(c.get("domain", "")).lower()
                    )
                    for c in cookies
                )
                if has_fedauth and (not auto_email or has_user_session):
                    new_state = await context.storage_state()
                    return new_state, "renewed_playwright"

            try:
                html_low = (await page.content()).lower()
            except Exception:
                html_low = ""

            # Fail fast on bad credentials or account lock so we never trigger lockout
            if any(
                marker in html_low
                for marker in (
                    "your account or password is incorrect",
                    "we couldn't find an account with that username",
                    "enter a valid email address",
                    "this username may be incorrect",
                )
            ):
                return None, "invalid_credentials"

            if any(
                marker in html_low
                for marker in (
                    "account has been locked",
                    "tried to sign in too many times",
                    "help us protect your account",
                )
            ):
                return None, "account_locked"

            # Detect interactive MFA screen early so we don't stall
            if any(
                marker in html_low
                for marker in (
                    "approve sign in request",
                    "approve a request on my microsoft authenticator",
                    "enter the code displayed",
                    "verify your identity",
                    "more information required",
                    "open your authenticator app",
                )
            ):
                return None, "mfa_required"

            # Handle "Stay signed in?" KMSI prompt automatically (click Yes for 90-day ESTSAUTHPERSISTENT)
            if not kmsi_clicked and "stay signed in" in html_low:
                try:
                    kmsi_btn = page.locator("#idSIButton9")
                    if await kmsi_btn.is_visible(timeout=500):
                        await kmsi_btn.click(timeout=2000)
                        kmsi_clicked = True
                        await asyncio.sleep(1.2)
                        continue
                except Exception:
                    pass

            # Handle Microsoft "Pick an account" tile if persistent session shows one
            if "pick an account" in html_low:
                try:
                    tile = (
                        page.locator(f'div[data-test-id="{auto_email}"]').first
                        if auto_email
                        else page.locator("div.table[data-test-id], div.tile-container .table").first
                    )
                    if await tile.count() > 0:
                        await tile.click(timeout=2000)
                        await asyncio.sleep(1.2)
                        continue
                except Exception:
                    pass

            # Automated credentials ONLY if explicitly provided via env vars
            if auto_email and not email_submitted:
                try:
                    email_input = page.locator('input[type="email"][name="loginfmt"]')
                    if await email_input.is_visible(timeout=500):
                        await email_input.fill(auto_email)
                        await page.locator("#idSIButton9").click(timeout=2000)
                        email_submitted = True
                        await asyncio.sleep(1.5)
                        continue
                except Exception:
                    pass

            if auto_password and not password_submitted:
                try:
                    pw_input = page.locator('input[type="password"][name="passwd"]')
                    if await pw_input.is_visible(timeout=500):
                        await pw_input.fill(auto_password)
                        await page.locator("#idSIButton9").click(timeout=2000)
                        password_submitted = True
                        await asyncio.sleep(2.0)
                        continue
                except Exception:
                    pass

            await asyncio.sleep(0.8)

        return None, "login_timeout"
    except Exception as exc:
        logger.warning("Playwright silent session renewal failed: %s", exc)
        return None, f"playwright_error: {exc}"
    finally:
        for closer in (
            context.close if context else None,
            browser.close if browser else None,
            pw.stop if pw else None,
        ):
            if closer:
                try:
                    await closer()
                except Exception:
                    pass


def _run_playwright_renew_sync(
    storage_state: dict[str, Any],
    target_url: str,
    *,
    timeout_ms: int = 25000,
    auto_email: str = "",
    auto_password: str = "",
) -> tuple[dict[str, Any] | None, str]:
    try:
        return asyncio.run(
            _attempt_playwright_silent_renew_async(
                storage_state,
                target_url,
                timeout_ms=timeout_ms,
                auto_email=auto_email,
                auto_password=auto_password,
            )
        )
    except RuntimeError:
        # Already inside an event loop (shouldn't happen inside asyncio.to_thread, but safe fallback)
        loop = asyncio.new_event_loop()
        try:
            return loop.run_until_complete(
                _attempt_playwright_silent_renew_async(
                    storage_state,
                    target_url,
                    timeout_ms=timeout_ms,
                    auto_email=auto_email,
                    auto_password=auto_password,
                )
            )
        finally:
            loop.close()


class SessionRenewer:
    """Thread-safe SharePoint/M365 session validator & auto-renewer."""

    def __init__(
        self,
        db: Database,
        cfg: Settings = settings,
        on_session_updated: Callable[[], None] | None = None,
    ) -> None:
        self.db = db
        self.cfg = cfg
        self._on_session_updated = on_session_updated
        self._locks_guard = threading.Lock()
        self._session_locks: dict[int, threading.Lock] = {}
        self._bootstrap_lock = threading.Lock()
        self._last_failed_renew: dict[int, tuple[float, float]] = {}  # session_id -> (ts, cooldown_secs)
        self._last_bootstrap_fail: tuple[float, float] = (0.0, 0.0)
        self._last_status: dict[int, dict[str, Any]] = {}

    def has_auto_credentials(self) -> bool:
        email, password = self._auto_credentials()
        return bool(email and password)

    def _auto_credentials(self) -> tuple[str, str]:
        stored = self.db.get_encrypted_setting("m365_auto_credentials")
        if stored is not None:
            data, _ = stored
            db_email = str(data.get("email") or "").strip()
            db_password = str(data.get("password") or "").strip()
            if db_email and db_password:
                return db_email, db_password
        email = (os.getenv("M365_AUTO_EMAIL", "") or self.cfg.m365_auto_email).strip()
        password = (os.getenv("M365_AUTO_PASSWORD", "") or self.cfg.m365_auto_password).strip()
        return email, password

    def reset_cooldowns(self) -> None:
        self._last_failed_renew.clear()
        self._last_bootstrap_fail = (0.0, 0.0)

    def _record_failure(self, session_id: int, reason: str) -> float:
        cooldown = 300.0 if reason in {"invalid_credentials", "account_locked", "mfa_required"} else 60.0
        self._last_failed_renew[session_id] = (time.monotonic(), cooldown)
        return cooldown

    @staticmethod
    def _error_detail_for_reason(reason: str, *, persistent_sso: bool = False) -> str:
        if reason == "invalid_credentials":
            return "M365 auto-login failed: Microsoft rejected the email or password in env (.env / Cloud Run). Check M365_AUTO_EMAIL and M365_AUTO_PASSWORD."
        if reason == "account_locked":
            return "M365 auto-login paused: Microsoft reported account protection/lockout. Sign in manually via Connect."
        if reason == "mfa_required":
            return "Microsoft requested interactive MFA approval. Click Connect once (and check 'Stay signed in') to establish a 90-day session."
        if reason == "playwright_unavailable":
            return "Headless Chromium is not installed in this container for automated M365 login."
        if reason == "login_timeout":
            return "Microsoft login timed out while renewing the SharePoint session. Will retry after cooldown."
        if persistent_sso:
            return "Session expired and Microsoft requires a fresh sign-in (click Connect and check 'Stay signed in')."
        return "Session expired and could not be renewed automatically."

    def bootstrap_session(
        self,
        *,
        probe_url: str = "",
        allow_cooldown: bool = True,
    ) -> dict[str, Any]:
        """Log in automatically using M365_AUTO_EMAIL / M365_AUTO_PASSWORD when no session exists yet."""
        auto_email, auto_password = self._auto_credentials()
        if not (auto_email and auto_password):
            return {
                "valid": False,
                "status": "no_credentials",
                "detail": "M365_AUTO_EMAIL / M365_AUTO_PASSWORD not configured.",
            }

        with self._bootstrap_lock:
            # Another thread may have already created a session while we waited
            existing_id = self.db.get_latest_browser_session_id("microsoft")
            if existing_id is not None:
                return self.check_and_renew(
                    existing_id,
                    probe_url=probe_url,
                    force_renew=False,
                    allow_cooldown=allow_cooldown,
                )

            if allow_cooldown:
                last_ts, last_cd = self._last_bootstrap_fail
                if last_ts > 0 and (time.monotonic() - last_ts) < last_cd:
                    return {
                        "valid": False,
                        "status": "cooldown",
                        "detail": "Recent M365 auto-login failed; waiting for cooldown before retrying.",
                    }

            target_url = self._find_probe_url_for_session(0, probe_url)
            if not target_url:
                return {
                    "valid": False,
                    "status": "no_sharepoint_target",
                    "detail": "No SharePoint event URL available for automated login.",
                }

            origin = infer_sharepoint_origin(None, target_url)
            login_target = f"{origin}/"
            logger.info("Bootstrapping new M365 session via automated headless login...")
            pw_state, pw_reason = _run_playwright_renew_sync(
                {"cookies": [], "origins": []},
                login_target,
                timeout_ms=self.cfg.playwright_timeout_ms,
                auto_email=auto_email,
                auto_password=auto_password,
            )
            if pw_state:
                pw_jar = build_cookie_jar(pw_state)
                with httpx.Client(
                    timeout=20.0,
                    cookies=pw_jar,
                    headers={"User-Agent": _BROWSER_USER_AGENT},
                ) as verify_client:
                    ok, hint = _is_sharepoint_auth_valid(
                        verify_client,
                        origin,
                        login_target,
                        user_email=auto_email,
                    )
                    merged, _ = merge_jar_into_storage_state(pw_state, verify_client.cookies)
                if ok:
                    saved = self.db.save_browser_session(
                        label="BITSoM M365 (Auto)",
                        storage_state=merged,
                        provider="microsoft",
                        account_hint=hint or auto_email,
                    )
                    if self._on_session_updated:
                        self._on_session_updated()
                    res = {
                        "session_id": int(saved["id"]),
                        "valid": True,
                        "status": "renewed",
                        "renewed": True,
                        "has_persistent_sso": has_persistent_sso_cookies(merged),
                        "cookie_count": len(merged.get("cookies", [])),
                        "account_hint": hint or auto_email,
                        "detail": "Signed in automatically via M365 credentials and saved session.",
                    }
                    self._last_status[int(saved["id"])] = res
                    return res
                pw_reason = "login_timeout"

            cd = 300.0 if pw_reason in {"invalid_credentials", "account_locked", "mfa_required"} else 60.0
            self._last_bootstrap_fail = (time.monotonic(), cd)
            detail = self._error_detail_for_reason(pw_reason)
            logger.warning("Automated M365 bootstrap login failed (%s): %s", pw_reason, detail)
            return {
                "valid": False,
                "status": pw_reason,
                "renewed": False,
                "detail": detail,
            }

    def _lock_for(self, session_id: int) -> threading.Lock:
        with self._locks_guard:
            lock = self._session_locks.get(session_id)
            if lock is None:
                lock = threading.Lock()
                self._session_locks[session_id] = lock
            return lock

    def get_cached_status(self, session_id: int) -> dict[str, Any] | None:
        return self._last_status.get(session_id)

    def _find_probe_url_for_session(self, session_id: int, probe_url: str = "") -> str:
        if probe_url and "sharepoint.com" in probe_url.lower():
            return probe_url
        events = self.db.list_events(public_only=False)
        for ev in events:
            cfg = ev.get("source_config") or {}
            folder = str(cfg.get("folder_url") or "")
            if cfg.get("session_id") == session_id and "sharepoint.com" in folder.lower():
                return folder
        for ev in events:
            cfg = ev.get("source_config") or {}
            folder = str(cfg.get("folder_url") or "")
            if "sharepoint.com" in folder.lower():
                return folder
        return probe_url

    def persist_cookie_updates(self, session_id: int, jar: httpx.Cookies) -> bool:
        """Persist any rotated cookies returned during normal photo downloads."""
        state = self.db.get_browser_storage_state(session_id)
        if not state:
            return False
        updated, changed = merge_jar_into_storage_state(state, jar)
        if not changed:
            return False
        self.db.update_browser_session_state(session_id, updated)
        if self._on_session_updated:
            self._on_session_updated()
        return True

    def check_and_renew(
        self,
        session_id: int,
        *,
        probe_url: str = "",
        force_renew: bool = False,
        allow_cooldown: bool = False,
    ) -> dict[str, Any]:
        """Check if session is alive; if expired (or force_renew), attempt silent renewal."""
        lock = self._lock_for(session_id)
        with lock:
            now = time.monotonic()
            if allow_cooldown:
                last_fail = self._last_failed_renew.get(session_id)
                if last_fail is not None and (now - last_fail[0]) < last_fail[1]:
                    cached = self._last_status.get(session_id)
                    if cached and not cached.get("valid"):
                        return cached

            state = self.db.get_browser_storage_state(session_id)
            if not state:
                res = {
                    "session_id": session_id,
                    "valid": False,
                    "status": "not_found",
                    "has_persistent_sso": False,
                    "detail": "Session not found or could not be decrypted.",
                }
                self._last_status[session_id] = res
                return res

            persistent_sso = has_persistent_sso_cookies(state)
            target_url = self._find_probe_url_for_session(session_id, probe_url)
            origin = infer_sharepoint_origin(state, target_url)
            if not origin:
                res = {
                    "session_id": session_id,
                    "valid": False,
                    "status": "no_sharepoint_target",
                    "has_persistent_sso": persistent_sso,
                    "detail": "No SharePoint domain found in session cookies or events.",
                }
                self._last_status[session_id] = res
                return res

            auto_email, auto_password = self._auto_credentials()
            target_probe = _normalize_sharepoint_probe_url(origin, target_url or origin)
            login_target = f"{origin}/"
            jar = build_cookie_jar(state)

            with httpx.Client(
                timeout=25.0,
                cookies=jar,
                headers={"User-Agent": _BROWSER_USER_AGENT},
            ) as client:
                # 1. Fast liveness check (also picks up SharePoint sliding-window cookie rotation)
                if not force_renew:
                    valid, hint = _is_sharepoint_auth_valid(
                        client,
                        origin,
                        target_probe,
                        user_email=auto_email,
                    )
                    if valid:
                        merged, changed = merge_jar_into_storage_state(state, client.cookies)
                        if changed or hint:
                            self.db.update_browser_session_state(
                                session_id,
                                merged,
                                account_hint=hint or None,
                            )
                            if self._on_session_updated:
                                self._on_session_updated()
                        res = {
                            "session_id": session_id,
                            "valid": True,
                            "status": "active",
                            "renewed": changed,
                            "has_persistent_sso": has_persistent_sso_cookies(merged),
                            "cookie_count": len(merged.get("cookies", [])),
                            "account_hint": hint,
                            "detail": "Session is active" + (" (cookies refreshed)." if changed else "."),
                        }
                        self._last_status[session_id] = res
                        return res

            # 2. Pure-HTTP silent SSO renewal using Entra cookies (strip stale sharepoint.com cookies)
            stripped_state = _strip_sharepoint_cookies(state)
            stripped_jar = build_cookie_jar(stripped_state)
            with httpx.Client(
                timeout=25.0,
                cookies=stripped_jar,
                headers={"User-Agent": _BROWSER_USER_AGENT},
            ) as sso_client:
                logger.info("Attempting silent HTTP renewal for M365 session %d...", session_id)
                _attempt_http_silent_sso_renew(sso_client, login_target)
                valid_after_http, hint = _is_sharepoint_auth_valid(
                    sso_client,
                    origin,
                    login_target,
                    user_email=auto_email,
                )
                if valid_after_http:
                    merged, _ = merge_jar_into_storage_state(stripped_state, sso_client.cookies)
                    self.db.update_browser_session_state(
                        session_id,
                        merged,
                        account_hint=hint or auto_email or None,
                    )
                    if self._on_session_updated:
                        self._on_session_updated()
                    res = {
                        "session_id": session_id,
                        "valid": True,
                        "status": "renewed",
                        "renewed": True,
                        "has_persistent_sso": has_persistent_sso_cookies(merged),
                        "cookie_count": len(merged.get("cookies", [])),
                        "account_hint": hint or auto_email,
                        "detail": "Session expired and was silently renewed via Microsoft SSO.",
                    }
                    self._last_status[session_id] = res
                    return res

            # 3. Headless Playwright silent SSO / automated env-credential login fallback
            pw_reason = "expired"
            if persistent_sso or (auto_email and auto_password):
                logger.info("Attempting headless Playwright renewal for M365 session %d...", session_id)
                pw_state, pw_reason = _run_playwright_renew_sync(
                    stripped_state,
                    login_target,
                    timeout_ms=self.cfg.playwright_timeout_ms,
                    auto_email=auto_email,
                    auto_password=auto_password,
                )
                if pw_state:
                    pw_jar = build_cookie_jar(pw_state)
                    with httpx.Client(
                        timeout=20.0,
                        cookies=pw_jar,
                        headers={"User-Agent": _BROWSER_USER_AGENT},
                    ) as verify_client:
                        ok, hint = _is_sharepoint_auth_valid(
                            verify_client,
                            origin,
                            login_target,
                            user_email=auto_email,
                        )
                        merged, _ = merge_jar_into_storage_state(pw_state, verify_client.cookies)
                    if ok:
                        self.db.update_browser_session_state(
                            session_id,
                            merged,
                            account_hint=hint or auto_email or None,
                        )
                        if self._on_session_updated:
                            self._on_session_updated()
                        res = {
                            "session_id": session_id,
                            "valid": True,
                            "status": "renewed",
                            "renewed": True,
                            "has_persistent_sso": has_persistent_sso_cookies(merged),
                            "cookie_count": len(merged.get("cookies", [])),
                            "account_hint": hint or auto_email,
                            "detail": "Session expired and was automatically renewed via headless browser SSO.",
                        }
                        self._last_status[session_id] = res
                        return res
                else:
                    logger.warning("Playwright renewal failed for session %d (%s).", session_id, pw_reason)

            self._record_failure(session_id, pw_reason)
            detail = self._error_detail_for_reason(pw_reason, persistent_sso=persistent_sso)
            res = {
                "session_id": session_id,
                "valid": False,
                "status": pw_reason if pw_reason in {"mfa_required", "invalid_credentials", "account_locked", "login_timeout", "playwright_unavailable"} else "expired",
                "renewed": False,
                "has_persistent_sso": persistent_sso,
                "detail": detail,
            }
            self._last_status[session_id] = res
            return res

    def check_and_renew_all(self) -> list[dict[str, Any]]:
        sessions = self.db.list_browser_sessions()
        if not sessions and self.has_auto_credentials():
            return [self.bootstrap_session(allow_cooldown=True)]
        results: list[dict[str, Any]] = []
        for s in sessions:
            results.append(self.check_and_renew(int(s["id"])))
        return results
