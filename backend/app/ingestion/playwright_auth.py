"""Cloud-hosted Playwright Chromium interactive Microsoft 365 SSO session & enumerator.

Passwords are never stored or logged. The organizer interacts directly with Microsoft's
login/MFA page inside a live browser frame, and only the resulting session storage_state
(cookies/origins) is encrypted and persisted in SQLite.
"""

from __future__ import annotations

import asyncio
import json
import logging
from typing import Any
from urllib.parse import quote, unquote, urlparse

import httpx

from app.config import Settings, settings
from app.ingestion.base import PhotoCandidate, is_image_filename

logger = logging.getLogger(__name__)


def normalize_storage_state(raw: str | dict[str, Any] | list[dict[str, Any]]) -> dict[str, Any]:
    """Normalize Playwright storage_state JSON or Cookie-Editor JSON array into storage_state."""
    if isinstance(raw, str):
        parsed = json.loads(raw)
    else:
        parsed = raw

    if isinstance(parsed, dict) and "cookies" in parsed:
        cookies = parsed["cookies"]
        origins = parsed.get("origins", [])
    elif isinstance(parsed, list):
        # Cookie-Editor / browser extension export format
        cookies = []
        for c in parsed:
            if not isinstance(c, dict) or not c.get("name"):
                continue
            same_site = str(c.get("sameSite", "Lax")).capitalize()
            if same_site in {"No_restriction", "None"}:
                same_site = "None"
            elif same_site not in {"Strict", "Lax", "None"}:
                same_site = "Lax"
            cookie_obj: dict[str, Any] = {
                "name": str(c["name"]),
                "value": str(c.get("value", "")),
                "domain": str(c.get("domain", "")),
                "path": str(c.get("path", "/")),
                "httpOnly": bool(c.get("httpOnly", False)),
                "secure": bool(c.get("secure", True)),
                "sameSite": same_site,
            }
            exp = c.get("expirationDate", c.get("expires"))
            if isinstance(exp, (int, float)) and exp > 0:
                cookie_obj["expires"] = float(exp)
            cookies.append(cookie_obj)
        origins = []
    else:
        raise ValueError(
            "Invalid session JSON. Paste either a Playwright storage_state object "
            "or a Cookie-Editor JSON cookie array."
        )

    if not cookies:
        raise ValueError("No cookies found in the provided session data.")
    return {"cookies": cookies, "origins": origins}


class PlaywrightBrowserManager:
    """Manages an interactive headless Chromium session for Microsoft 365 SSO login."""

    def __init__(self, cfg: Settings = settings) -> None:
        self.cfg = cfg
        self._lock = asyncio.Lock()
        self._pw: Any = None
        self._browser: Any = None
        self._context: Any = None
        self._page: Any = None
        self._active_url: str = ""
        self._label: str = ""

    @property
    def is_active(self) -> bool:
        return self._page is not None

    def status(self) -> dict[str, Any]:
        return {
            "active": self.is_active,
            "url": self._page.url if self._page is not None else self._active_url,
            "label": self._label,
        }

    async def start(self, url: str = "https://login.microsoftonline.com", label: str = "") -> dict[str, Any]:
        async with self._lock:
            await self._close_unlocked()
            from playwright.async_api import async_playwright

            self._pw = await async_playwright().start()
            self._browser = await self._pw.chromium.launch(
                headless=self.cfg.playwright_headless,
                args=[
                    "--no-sandbox",
                    "--disable-setuid-sandbox",
                    "--disable-dev-shm-usage",
                    "--disable-gpu",
                ],
            )
            self._context = await self._browser.new_context(
                viewport={"width": 1280, "height": 800},
                user_agent=(
                    "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
                    "(KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
                ),
            )
            self._page = await self._context.new_page()
            self._page.set_default_timeout(self.cfg.playwright_timeout_ms)
            self._label = label or "Microsoft 365 Session"
            self._active_url = url
            try:
                await self._page.goto(url, wait_until="domcontentloaded")
            except Exception as exc:
                logger.warning("Initial navigation warning for %s: %s", url, exc)
            return self.status()

    async def screenshot(self) -> bytes:
        async with self._lock:
            if self._page is None:
                raise RuntimeError("No active browser session. Start a session first.")
            return await self._page.screenshot(type="jpeg", quality=75)

    async def perform_action(
        self,
        *,
        action: str,
        x: float | None = None,
        y: float | None = None,
        text: str | None = None,
        key: str | None = None,
        delta_y: float | None = 400,
        url: str | None = None,
    ) -> dict[str, Any]:
        async with self._lock:
            if self._page is None:
                raise RuntimeError("No active browser session.")
            if action == "click" and x is not None and y is not None:
                await self._page.mouse.click(float(x), float(y))
            elif action == "type" and text is not None:
                await self._page.keyboard.type(text, delay=20)
            elif action == "press" and key:
                await self._page.keyboard.press(key)
            elif action == "scroll":
                await self._page.mouse.wheel(0, float(delta_y or 400))
            elif action == "goto" and url:
                await self._page.goto(url, wait_until="domcontentloaded")
            try:
                await self._page.wait_for_timeout(350)
            except Exception:
                pass
            self._active_url = self._page.url
            return self.status()

    async def capture_storage_state(self) -> dict[str, Any]:
        async with self._lock:
            if self._context is None:
                raise RuntimeError("No active browser session to save.")
            return await self._context.storage_state()

    async def close(self) -> None:
        async with self._lock:
            await self._close_unlocked()

    async def _close_unlocked(self) -> None:
        for obj, method in (
            (self._context, "close"),
            (self._browser, "close"),
            (self._pw, "stop"),
        ):
            if obj is not None:
                try:
                    await getattr(obj, method)()
                except Exception:
                    pass
        self._page = None
        self._context = None
        self._browser = None
        self._pw = None
        self._active_url = ""


def _build_httpx_cookies(storage_state: dict[str, Any]) -> httpx.Cookies:
    jar = httpx.Cookies()
    for c in storage_state.get("cookies", []):
        if c.get("name") and c.get("value") is not None:
            jar.set(
                c["name"],
                c["value"],
                domain=c.get("domain", ""),
                path=c.get("path", "/"),
            )
    return jar


def _extract_server_relative_folder(current_url: str) -> tuple[str, str] | None:
    """Return (site_origin_and_web, server_relative_folder_path) for SharePoint URLs."""
    parsed = urlparse(current_url)
    if "sharepoint.com" not in parsed.netloc.lower():
        return None
    from urllib.parse import parse_qs

    qs = parse_qs(parsed.query)
    folder_id = unquote(qs.get("id", [""])[0])
    # Derive owning site prefix from the folder path (not the viewer's redirected /personal/<viewer>/ path).
    site_prefix = ""
    rel_parts = [p for p in folder_id.split("/") if p]
    if len(rel_parts) >= 2 and rel_parts[0].lower() in {"sites", "teams", "personal"}:
        site_prefix = f"/{rel_parts[0]}/{rel_parts[1]}"
    elif qs.get("listurl"):
        list_parts = [p for p in urlparse(unquote(qs["listurl"][0])).path.split("/") if p]
        if len(list_parts) >= 2 and list_parts[0].lower() in {"sites", "teams", "personal"}:
            site_prefix = f"/{list_parts[0]}/{list_parts[1]}"
    if not site_prefix:
        parts = [p for p in parsed.path.split("/") if p]
        if len(parts) >= 2 and parts[0].lower() in {"sites", "teams", "personal"}:
            site_prefix = f"/{parts[0]}/{parts[1]}"
    site_url = f"{parsed.scheme}://{parsed.netloc}{site_prefix}"
    return site_url, folder_id


async def enumerate_sharepoint_folder_with_session(
    folder_url: str,
    storage_state: dict[str, Any],
    *,
    headless: bool = True,
    timeout_ms: int = 30000,
    max_items: int | None = None,
) -> list[PhotoCandidate]:
    """Enumerate all images (including nested subfolders) using an authenticated Playwright session."""
    from playwright.async_api import async_playwright

    candidates: list[PhotoCandidate] = []
    seen_keys: set[str] = set()
    cookies_jar = _build_httpx_cookies(storage_state)

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(
            headless=headless,
            args=["--no-sandbox", "--disable-setuid-sandbox", "--disable-dev-shm-usage"],
        )
        context = await browser.new_context(
            storage_state=storage_state,
            viewport={"width": 1280, "height": 900},
        )
        page = await context.new_page()
        page.set_default_timeout(timeout_ms)
        try:
            await page.goto(folder_url, wait_until="domcontentloaded")
            await page.wait_for_timeout(2500)
            resolved_url = page.url

            if "login.microsoftonline.com" in resolved_url.lower():
                raise PermissionError(
                    "Your saved Microsoft 365 session has expired or was not authenticated. "
                    "Please sign in again using the interactive browser modal."
                )

            # Strategy 1: SharePoint REST API inside authenticated browser context (fast + recursive).
            sp_info = _extract_server_relative_folder(resolved_url)
            if sp_info and sp_info[1]:
                site_url, root_rel = sp_info
                queue = [root_rel]
                visited_dirs: set[str] = set()

                while queue:
                    current_rel = queue.pop(0)
                    if current_rel in visited_dirs:
                        continue
                    visited_dirs.add(current_rel)
                    encoded_rel = quote(current_rel.replace("'", "''"), safe="/")
                    api_url = (
                        f"{site_url}/_api/web/GetFolderByServerRelativePath(decodedurl='{encoded_rel}')"
                        f"?$expand=Files,Folders"
                    )
                    data = await page.evaluate(
                        """async (url) => {
                            const r = await fetch(url, {
                                headers: { 'Accept': 'application/json;odata=verbose' },
                                credentials: 'include'
                            });
                            if (!r.ok) return { error: r.status };
                            return await r.json();
                        }""",
                        api_url,
                    )
                    if not isinstance(data, dict) or data.get("error"):
                        logger.warning(
                            "SharePoint REST API failed for %s: %s", current_rel, data
                        )
                        continue
                    d = data.get("d", data)
                    files = (d.get("Files") or {}).get("results", [])
                    folders = (d.get("Folders") or {}).get("results", [])

                    origin = f"{urlparse(site_url).scheme}://{urlparse(site_url).netloc}"
                    for f in files:
                        name = f.get("Name", "")
                        rel = f.get("ServerRelativeUrl", "")
                        if not is_image_filename(name) or not rel:
                            continue
                        key = f"sp:{rel}"
                        if key in seen_keys:
                            continue
                        seen_keys.add(key)
                        dl_url = (
                            f"{site_url}/_api/web/GetFileByServerRelativePath("
                            f"decodedurl='{quote(rel.replace(chr(39), chr(39)*2), safe='/')}')/$value"
                        )
                        preview_url = (
                            f"{site_url}/_layouts/15/getpreview.ashx"
                            f"?path={quote(rel, safe='/')}&resolution=4"
                        )
                        open_url = f"{origin}{quote(rel, safe='/')}"
                        candidates.append(
                            PhotoCandidate(
                                source_key=key,
                                filename=name,
                                download_url=dl_url,
                                open_url=open_url,
                                preview_url=preview_url,
                                source_type="http",
                                size_bytes=int(f.get("Length", 0) or 0),
                                source_meta={"requires_session": True},
                            )
                        )
                        if max_items and len(candidates) >= max_items:
                            return candidates

                    for sub in folders:
                        sub_name = sub.get("Name", "")
                        sub_rel = sub.get("ServerRelativeUrl", "")
                        if sub_rel and sub_name not in {"Forms", "_private"}:
                            queue.append(sub_rel)

            # Strategy 2: Fallback DOM scraping for modern OneDrive personal/business list views.
            if not candidates:
                await page.wait_for_timeout(1500)
                links = await page.evaluate(
                    """() => {
                        const out = [];
                        document.querySelectorAll('[data-automationid="FieldRenderer-name"], a[href]').forEach(el => {
                            const text = (el.textContent || '').trim();
                            const href = el.getAttribute('href') || '';
                            if (text) out.push({ text, href });
                        });
                        return out;
                    }"""
                )
                origin = f"{urlparse(resolved_url).scheme}://{urlparse(resolved_url).netloc}"
                for item in links:
                    text = item.get("text", "")
                    href = item.get("href", "")
                    if is_image_filename(text) and href:
                        full_href = href if href.startswith("http") else f"{origin}{href}"
                        key = f"dom:{full_href}"
                        if key in seen_keys:
                            continue
                        seen_keys.add(key)
                        dl = full_href
                        if "download=" not in dl:
                            dl = f"{dl}{'&' if '?' in dl else '?'}download=1"
                        candidates.append(
                            PhotoCandidate(
                                source_key=key,
                                filename=text,
                                download_url=dl,
                                open_url=full_href,
                                source_type="http",
                                source_meta={"requires_session": True},
                            )
                        )
                        if max_items and len(candidates) >= max_items:
                            return candidates

        finally:
            await context.close()
            await browser.close()
            cookies_jar.clear()

    return candidates
