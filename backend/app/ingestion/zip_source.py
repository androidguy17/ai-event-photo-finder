"""Direct .zip upload & remote cloud ZIP link (Google Drive / S3 / R2 / SharePoint) connector."""

from __future__ import annotations

import logging
import re
import zipfile
from io import BytesIO
from pathlib import Path, PurePosixPath
from urllib.parse import parse_qs, urlparse

import httpx

from app.ingestion.base import PhotoCandidate, is_image_filename

logger = logging.getLogger(__name__)


def normalize_remote_zip_url(url: str) -> str:
    """Convert common cloud share URLs (Google Drive, Dropbox, OneDrive) into direct downloads."""
    cleaned = url.strip()
    parsed = urlparse(cleaned)
    host = parsed.netloc.lower()

    # Google Drive share URL: /file/d/<ID>/view or ?id=<ID>
    if "drive.google.com" in host:
        match = re.search(r"/file/d/([a-zA-Z0-9_-]+)", parsed.path)
        file_id = match.group(1) if match else parse_qs(parsed.query).get("id", [None])[0]
        if file_id:
            return f"https://drive.google.com/uc?export=download&id={file_id}"

    # Dropbox share URL
    if "dropbox.com" in host:
        if "dl=0" in cleaned:
            return cleaned.replace("dl=0", "dl=1")
        if "dl=1" not in cleaned:
            sep = "&" if "?" in cleaned else "?"
            return f"{cleaned}{sep}dl=1"

    return cleaned


def _safe_zip_member(name: str) -> bool:
    if name.endswith("/"):
        return False
    p = PurePosixPath(name.replace("\\", "/"))
    if p.is_absolute() or ".." in p.parts:
        return False
    return is_image_filename(name)


def enumerate_local_zip(
    zip_path: Path,
    *,
    keep_for_download: bool = False,
    max_items: int | None = None,
) -> list[PhotoCandidate]:
    """Enumerate image entries inside a local ZIP file without extracting them permanently."""
    candidates: list[PhotoCandidate] = []
    with zipfile.ZipFile(zip_path, "r") as zf:
        for info in zf.infolist():
            if not _safe_zip_member(info.filename):
                continue
            member_name = info.filename
            filename = PurePosixPath(member_name.replace("\\", "/")).name
            meta = {"zip_member": member_name}
            if keep_for_download:
                meta["local_zip_path"] = str(zip_path)

            def _make_fetcher(path: Path, member: str):
                def _fetch() -> bytes:
                    with zipfile.ZipFile(path, "r") as archive:
                        return archive.read(member)

                return _fetch

            candidates.append(
                PhotoCandidate(
                    source_key=f"zip:{member_name}",
                    filename=filename,
                    download_url="",
                    open_url="",
                    source_type="zip_entry",
                    source_meta=meta,
                    size_bytes=info.file_size,
                    fetcher=_make_fetcher(zip_path, member_name),
                )
            )
            if max_items and len(candidates) >= max_items:
                break
    return candidates


async def download_remote_zip_to_temp(
    url: str,
    dest_path: Path,
    *,
    timeout: float = 120.0,
    cookies: httpx.Cookies | None = None,
) -> Path:
    """Stream a remote ZIP URL to an ephemeral temp file."""
    direct_url = normalize_remote_zip_url(url)
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    async with httpx.AsyncClient(
        follow_redirects=True, timeout=timeout, cookies=cookies
    ) as client:
        async with client.stream("GET", direct_url) as resp:
            resp.raise_for_status()
            with dest_path.open("wb") as fh:
                async for chunk in resp.aiter_bytes(chunk_size=128 * 1024):
                    fh.write(chunk)
    return dest_path


def enumerate_remote_zip_bytes(
    raw_zip: bytes,
    zip_url: str,
    *,
    max_items: int | None = None,
) -> list[PhotoCandidate]:
    """Enumerate images from an in-memory ZIP archive fetched from a remote URL."""
    candidates: list[PhotoCandidate] = []
    direct_url = normalize_remote_zip_url(zip_url)
    with zipfile.ZipFile(BytesIO(raw_zip), "r") as zf:
        for info in zf.infolist():
            if not _safe_zip_member(info.filename):
                continue
            member_name = info.filename
            filename = PurePosixPath(member_name.replace("\\", "/")).name
            data = zf.read(member_name)

            def _make_fetcher(payload: bytes):
                return lambda: payload

            candidates.append(
                PhotoCandidate(
                    source_key=f"zip:{direct_url}:{member_name}",
                    filename=filename,
                    download_url=direct_url,
                    open_url=zip_url,
                    source_type="zip_entry",
                    source_meta={"zip_url": direct_url, "zip_member": member_name},
                    size_bytes=info.file_size,
                    fetcher=_make_fetcher(data),
                )
            )
            if max_items and len(candidates) >= max_items:
                break
    return candidates
