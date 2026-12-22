"""OneDrive / SharePoint public link & optional MSAL delegated Graph API connector."""

from __future__ import annotations

import base64
import logging
from typing import Any
from urllib.parse import parse_qs, urlencode, urlparse, urlunparse

import httpx
import msal

from app.config import Settings, settings
from app.ingestion.base import PhotoCandidate, is_image_filename

logger = logging.getLogger(__name__)

GRAPH_BASE = "https://graph.microsoft.com/v1.0"
MSAL_SCOPES = ["Files.Read", "Files.Read.All", "User.Read"]


def encode_sharing_url(url: str) -> str:
    """Encode a OneDrive or SharePoint sharing URL as a Microsoft Graph shareId."""
    b64 = base64.b64encode(url.strip().encode("utf-8")).decode("ascii")
    b64url = b64.rstrip("=").replace("/", "_").replace("+", "-")
    return f"u!{b64url}"


def build_direct_download_url(url: str) -> str:
    """Append download=1 for OneDrive/SharePoint file sharing URLs when appropriate."""
    parsed = urlparse(url.strip())
    qs = parse_qs(parsed.query)
    if "download" not in qs:
        qs["download"] = ["1"]
    return urlunparse(parsed._replace(query=urlencode(qs, doseq=True)))


def get_msal_status(cfg: Settings = settings) -> dict[str, Any]:
    configured = bool(cfg.msal_client_id)
    return {
        "configured": configured,
        "tenant_id": cfg.msal_tenant_id if configured else "",
        "redirect_uri": cfg.msal_redirect_uri if configured else "",
        "scopes": MSAL_SCOPES,
    }


def build_msal_auth_url(cfg: Settings = settings, state: str = "epf") -> str:
    if not cfg.msal_client_id or not cfg.msal_redirect_uri:
        raise ValueError(
            "MSAL_CLIENT_ID and MSAL_REDIRECT_URI must be set to use delegated Microsoft Graph OAuth."
        )
    authority = f"https://login.microsoftonline.com/{cfg.msal_tenant_id}"
    app = msal.PublicClientApplication(cfg.msal_client_id, authority=authority)
    return app.get_authorization_request_url(
        scopes=MSAL_SCOPES,
        redirect_uri=cfg.msal_redirect_uri,
        state=state,
    )


def exchange_msal_code(code: str, cfg: Settings = settings) -> dict[str, Any]:
    if not cfg.msal_client_id or not cfg.msal_redirect_uri:
        raise ValueError("MSAL OAuth is not configured.")
    authority = f"https://login.microsoftonline.com/{cfg.msal_tenant_id}"
    if cfg.msal_client_secret:
        app: Any = msal.ConfidentialClientApplication(
            cfg.msal_client_id,
            authority=authority,
            client_credential=cfg.msal_client_secret,
        )
    else:
        app = msal.PublicClientApplication(cfg.msal_client_id, authority=authority)
    result = app.acquire_token_by_authorization_code(
        code, scopes=MSAL_SCOPES, redirect_uri=cfg.msal_redirect_uri
    )
    if "access_token" not in result:
        raise RuntimeError(
            result.get("error_description")
            or result.get("error")
            or "Failed to acquire Microsoft Graph token."
        )
    return result


async def enumerate_onedrive_link(
    folder_url: str,
    *,
    access_token: str | None = None,
    timeout: float = 45.0,
    max_items: int | None = None,
) -> list[PhotoCandidate]:
    """Enumerate images from a public OneDrive/SharePoint link or via delegated Graph token."""
    cleaned = folder_url.strip()
    if not cleaned:
        raise ValueError("Please provide a OneDrive or SharePoint folder URL.")

    share_id = encode_sharing_url(cleaned)
    headers: dict[str, str] = {"Accept": "application/json"}
    if access_token:
        headers["Authorization"] = f"Bearer {access_token}"

    candidates: list[PhotoCandidate] = []

    async with httpx.AsyncClient(follow_redirects=True, timeout=timeout) as client:
        root_url = f"{GRAPH_BASE}/shares/{share_id}/driveItem"
        root_resp = await client.get(root_url, headers=headers)

        if root_resp.status_code in (401, 403):
            raise PermissionError(
                "This OneDrive/SharePoint link requires institutional Microsoft 365 login. "
                "Switch to 'Authenticated Browser Sign-In (Playwright SSO)' or supply a delegated MSAL token."
            )

        if root_resp.status_code == 200:
            root_item = root_resp.json()
            drive_id = (root_item.get("parentReference") or {}).get("driveId", "")
            item_id = root_item.get("id", "")

            if "folder" not in root_item and is_image_filename(root_item.get("name", "")):
                dl = root_item.get("@microsoft.graph.downloadUrl") or build_direct_download_url(
                    cleaned
                )
                return [
                    PhotoCandidate(
                        source_key=f"graph:{drive_id}:{item_id}" if item_id else cleaned,
                        filename=root_item.get("name", "photo.jpg"),
                        download_url=dl,
                        open_url=root_item.get("webUrl", cleaned),
                        source_type="http",
                        size_bytes=int(root_item.get("size", 0)),
                    )
                ]

            # BFS through nested folders using Graph API pagination.
            queue: list[str] = [f"{GRAPH_BASE}/shares/{share_id}/driveItem/children"]
            visited_folders: set[str] = set()

            while queue:
                next_url: str | None = queue.pop(0)
                while next_url:
                    resp = await client.get(next_url, headers=headers)
                    if resp.status_code in (401, 403):
                        raise PermissionError(
                            "Access denied while listing subfolder. Use Authenticated Browser Sign-In mode."
                        )
                    resp.raise_for_status()
                    payload = resp.json()
                    for item in payload.get("value", []):
                        name = item.get("name", "")
                        if "folder" in item:
                            child_drive = (item.get("parentReference") or {}).get(
                                "driveId", drive_id
                            )
                            child_id = item.get("id", "")
                            if child_drive and child_id and child_id not in visited_folders:
                                visited_folders.add(child_id)
                                queue.append(
                                    f"{GRAPH_BASE}/drives/{child_drive}/items/{child_id}/children"
                                )
                        elif is_image_filename(name):
                            child_drive = (item.get("parentReference") or {}).get(
                                "driveId", drive_id
                            )
                            child_id = item.get("id", "")
                            dl_url = item.get("@microsoft.graph.downloadUrl") or (
                                f"{GRAPH_BASE}/drives/{child_drive}/items/{child_id}/content"
                                if child_drive and child_id
                                else ""
                            )
                            candidates.append(
                                PhotoCandidate(
                                    source_key=f"graph:{child_drive}:{child_id}"
                                    if child_id
                                    else f"graph:{name}:{item.get('size', 0)}",
                                    filename=name,
                                    download_url=dl_url,
                                    open_url=item.get("webUrl", cleaned),
                                    source_type="http",
                                    size_bytes=int(item.get("size", 0)),
                                )
                            )
                            if max_items and len(candidates) >= max_items:
                                return candidates
                    next_url = payload.get("@odata.nextLink")

            return candidates

        raise RuntimeError(
            f"Could not access OneDrive/SharePoint link via Graph API (HTTP {root_resp.status_code}). "
            "If this is a restricted college/org folder, please use Authenticated Browser Sign-In (Playwright SSO)."
        )
