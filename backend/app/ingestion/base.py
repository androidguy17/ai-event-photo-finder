"""Shared types and helpers for photo ingestion sources."""

from __future__ import annotations

from dataclasses import dataclass, field
from pathlib import PurePosixPath
from typing import Any, Callable

IMAGE_EXTENSIONS = {
    ".jpg",
    ".jpeg",
    ".png",
    ".webp",
    ".bmp",
    ".tif",
    ".tiff",
    ".jfif",
    ".heic",
    ".heif",
}


def is_image_filename(name: str) -> bool:
    if not name:
        return False
    base = PurePosixPath(name.replace("\\", "/")).name
    if base.startswith("._") or base.startswith("."):
        return False
    if "__MACOSX" in name:
        return False
    return PurePosixPath(base).suffix.lower() in IMAGE_EXTENSIONS


@dataclass
class PhotoCandidate:
    """Represents a single remote or archive image discovered before indexing."""

    source_key: str
    filename: str
    download_url: str = ""
    open_url: str = ""
    preview_url: str = ""
    source_type: str = "http"  # http | zip_entry
    source_meta: dict[str, Any] = field(default_factory=dict)
    size_bytes: int = 0
    fetcher: Callable[[], bytes] | None = None
