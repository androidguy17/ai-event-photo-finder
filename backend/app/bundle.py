"""Cookie-free Event Bundle export and import (.zip) for Mac-to-cloud handoff.

Bundle format (v1):
- manifest.json: format metadata, insightface_model, sanitized event config, stats
- photos.jsonl:  one JSON line per indexed photo (no thumbnails, no cookies/secrets)
- embeddings.bin: contiguous little-endian float32[N, 512] L2-normalized vectors
- thumbs/<idx>.webp: compressed preview thumbnails (optional per photo)
"""

from __future__ import annotations

import json
import os
import re
import tempfile
import zipfile
from pathlib import Path
from typing import Any

import numpy as np

from app.database import Database, utc_now_iso
from app.models import SLUG_PATTERN

BUNDLE_FORMAT = "framefind-event-bundle"
BUNDLE_VERSION = 1
WORKSPACE_BUNDLE_FORMAT = "framefind-workspace-bundle"
WORKSPACE_BUNDLE_VERSION = 1
EMBEDDING_DIM = 512

MAX_MANIFEST_BYTES = 1 * 1024 * 1024
MAX_PHOTOS_JSONL_BYTES = 50 * 1024 * 1024
MAX_EMBEDDINGS_BYTES = 250 * 1024 * 1024
MAX_THUMB_BYTES = 2 * 1024 * 1024
MAX_PHOTOS_PER_BUNDLE = 50_000
MAX_FACES_PER_BUNDLE = (MAX_EMBEDDINGS_BYTES) // (EMBEDDING_DIM * 4)

_SAFE_THUMB_RE = re.compile(r"^thumbs/\d+\.webp$")
_SAFE_WORKSPACE_EVENT_RE = re.compile(r"^events/[a-z0-9][a-z0-9_-]{0,120}\.framefind\.zip$")
_SENSITIVE_KEY_EXACT = {
    "session_id",
    "local_zip_path",
    "storage_state",
    "storage_state_json",
    "authorization",
    "password",
    "secret",
    "cookie",
    "cookies",
    "access_token",
    "msal_access_token",
    "refresh_token",
    "token",
}
_SENSITIVE_SUBSTRINGS = ("cookie", "secret", "password", "authorization", "token")
_ALLOWED_INGESTION_MODES = {"onedrive_link", "playwright_sso", "zip_source"}
_ALLOWED_SOURCE_TYPES = {"http", "zip_entry"}


class BundleValidationError(ValueError):
    """Raised when an imported event bundle is invalid, unsafe, or incompatible."""


class BundleSlugConflictError(ValueError):
    """Raised when importing a bundle whose slug already exists and replace=False."""


def _is_sensitive_key(key: str) -> bool:
    low = key.strip().lower()
    if low in _SENSITIVE_KEY_EXACT:
        return True
    return any(sub in low for sub in _SENSITIVE_SUBSTRINGS)


def sanitize_metadata(value: Any) -> Any:
    """Recursively strip credentials, session IDs, tokens, cookies, and local paths."""
    if isinstance(value, dict):
        cleaned: dict[str, Any] = {}
        for k, v in value.items():
            if not isinstance(k, str) or _is_sensitive_key(k):
                continue
            cleaned[k] = sanitize_metadata(v)
        return cleaned
    if isinstance(value, list):
        return [sanitize_metadata(item) for item in value]
    return value


def _read_zip_member_limited(zf: zipfile.ZipFile, name: str, max_bytes: int) -> bytes:
    try:
        info = zf.getinfo(name)
    except KeyError as exc:
        raise BundleValidationError(f"Bundle is missing required file '{name}'.") from exc
    if info.file_size > max_bytes:
        raise BundleValidationError(f"File '{name}' exceeds allowed size limit.")
    with zf.open(info, "r") as stream:
        data = stream.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise BundleValidationError(f"File '{name}' exceeds allowed size limit.")
    return data


def _normalize_row(vec: np.ndarray) -> np.ndarray:
    norm = float(np.linalg.norm(vec))
    if norm <= 1e-12:
        raise BundleValidationError("Embedding vector has zero magnitude.")
    return (vec / norm).astype(np.float32, copy=False)


def export_event_bundle(
    db: Database,
    event_id: int,
    insightface_model: str,
    dest_path: Path,
) -> dict[str, Any]:
    """Write a cookie-free event bundle .zip to dest_path and return manifest stats."""
    event = db.get_event_by_id(event_id)
    if event is None:
        raise ValueError("Event not found.")

    with db.connect() as conn:
        photo_rows = conn.execute(
            """
            SELECT id, source_key, filename, source_url, open_url, source_type,
                   source_meta, thumbnail_webp, width, height, face_count
            FROM photos
            WHERE event_id = ? AND status = 'indexed'
            ORDER BY id ASC
            """,
            (event_id,),
        ).fetchall()

        face_rows = conn.execute(
            """
            SELECT photo_id, embedding, det_score, bbox_json
            FROM faces
            WHERE event_id = ?
            ORDER BY photo_id ASC, id ASC
            """,
            (event_id,),
        ).fetchall()

    faces_by_photo: dict[int, list[Any]] = {}
    for frow in face_rows:
        faces_by_photo.setdefault(int(frow["photo_id"]), []).append(frow)

    embeddings: list[np.ndarray] = []
    photos_jsonl_lines: list[str] = []
    thumbs_to_write: list[tuple[str, bytes]] = []

    for idx, prow in enumerate(photo_rows):
        pid = int(prow["id"])
        raw_meta = json.loads(prow["source_meta"] or "{}")
        safe_meta = sanitize_metadata(raw_meta) if isinstance(raw_meta, dict) else {}

        thumb_name = ""
        if prow["thumbnail_webp"] is not None:
            thumb_bytes = bytes(prow["thumbnail_webp"])
            if thumb_bytes:
                thumb_name = f"thumbs/{idx}.webp"
                thumbs_to_write.append((thumb_name, thumb_bytes))

        exported_faces: list[dict[str, Any]] = []
        for frow in faces_by_photo.get(pid, []):
            vec = np.frombuffer(frow["embedding"], dtype=np.float32)
            if vec.size != EMBEDDING_DIM or not np.all(np.isfinite(vec)):
                continue
            emb_index = len(embeddings)
            embeddings.append(vec.astype("<f4", copy=False))
            try:
                bbox = json.loads(frow["bbox_json"] or "[]")
                if not isinstance(bbox, list):
                    bbox = []
            except (ValueError, TypeError):
                bbox = []
            exported_faces.append(
                {
                    "embedding_index": emb_index,
                    "det_score": float(frow["det_score"]),
                    "bbox": bbox,
                }
            )

        record = {
            "idx": idx,
            "source_key": prow["source_key"],
            "filename": prow["filename"],
            "source_url": prow["source_url"],
            "open_url": prow["open_url"],
            "source_type": prow["source_type"]
            if prow["source_type"] in _ALLOWED_SOURCE_TYPES
            else "http",
            "source_meta": safe_meta,
            "width": int(prow["width"]),
            "height": int(prow["height"]),
            "thumb_file": thumb_name,
            "faces": exported_faces,
        }
        photos_jsonl_lines.append(json.dumps(record, separators=(",", ":")))

    if embeddings:
        emb_matrix = np.vstack(embeddings).astype("<f4", copy=False)
        emb_bytes = emb_matrix.tobytes()
    else:
        emb_bytes = b""

    safe_source_cfg = sanitize_metadata(event.get("source_config") or {})
    if not isinstance(safe_source_cfg, dict):
        safe_source_cfg = {}

    cover_bytes = db.get_event_cover_by_id(event_id)

    manifest = {
        "format": BUNDLE_FORMAT,
        "version": BUNDLE_VERSION,
        "exported_at": utc_now_iso(),
        "insightface_model": (insightface_model or "").strip(),
        "event": {
            "slug": event["slug"],
            "title": event["title"],
            "description": event["description"],
            "event_date": event["event_date"],
            "emoji": event.get("emoji", ""),
            "has_cover": bool(cover_bytes),
            "ingestion_mode": event["ingestion_mode"],
            "source_config": safe_source_cfg,
            "min_confidence": float(event["min_confidence"]),
        },
        "stats": {
            "photo_count": len(photos_jsonl_lines),
            "face_count": len(embeddings),
        },
    }

    dest_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest_path, "w", allowZip64=True) as zf:
        zf.writestr(
            "manifest.json",
            json.dumps(manifest, indent=2).encode("utf-8"),
            compress_type=zipfile.ZIP_DEFLATED,
        )
        zf.writestr(
            "photos.jsonl",
            "\n".join(photos_jsonl_lines).encode("utf-8"),
            compress_type=zipfile.ZIP_DEFLATED,
        )
        zf.writestr(
            "embeddings.bin",
            emb_bytes,
            compress_type=zipfile.ZIP_STORED,
        )
        if cover_bytes:
            zf.writestr("cover.webp", cover_bytes, compress_type=zipfile.ZIP_STORED)
        for thumb_name, thumb_bytes in thumbs_to_write:
            zf.writestr(thumb_name, thumb_bytes, compress_type=zipfile.ZIP_STORED)

    return manifest


def import_event_bundle(
    db: Database,
    bundle_path: Path,
    *,
    expected_model: str,
    max_total_uncompressed_bytes: int,
    slug_override: str | None = None,
    replace_existing: bool = False,
) -> dict[str, Any]:
    """Validate and atomically import a cookie-free event bundle into SQLite."""
    if not zipfile.is_zipfile(bundle_path):
        raise BundleValidationError("Uploaded file is not a valid ZIP event bundle.")

    with zipfile.ZipFile(bundle_path, "r") as zf:
        # Guard against zip bombs before reading payloads
        total_uncompressed = 0
        for info in zf.infolist():
            if info.is_dir():
                continue
            if info.file_size < 0:
                raise BundleValidationError("Invalid entry size in bundle.")
            total_uncompressed += info.file_size
            if total_uncompressed > max_total_uncompressed_bytes:
                raise BundleValidationError("Uncompressed bundle size exceeds server limit.")

        manifest_raw = _read_zip_member_limited(zf, "manifest.json", MAX_MANIFEST_BYTES)
        try:
            manifest = json.loads(manifest_raw.decode("utf-8"))
        except (UnicodeDecodeError, json.JSONDecodeError) as exc:
            raise BundleValidationError("Bundle manifest.json is corrupt.") from exc

        if not isinstance(manifest, dict):
            raise BundleValidationError("Bundle manifest.json must be a JSON object.")
        if manifest.get("format") != BUNDLE_FORMAT:
            raise BundleValidationError("Unsupported bundle format. Export a bundle from FrameFind.")
        if manifest.get("version") != BUNDLE_VERSION:
            raise BundleValidationError(f"Unsupported bundle version: {manifest.get('version')}.")

        bundle_model = str(manifest.get("insightface_model") or "").strip()
        server_model = (expected_model or "").strip()
        if bundle_model and server_model and bundle_model.lower() != server_model.lower():
            raise BundleValidationError(
                f"Model mismatch: bundle was indexed with '{bundle_model}', "
                f"but this server uses '{server_model}'. Both must use the same model "
                "for face matching to work."
            )

        ev_meta = manifest.get("event")
        if not isinstance(ev_meta, dict):
            raise BundleValidationError("Bundle manifest is missing event metadata.")

        raw_slug = (slug_override or str(ev_meta.get("slug") or "")).strip().lower()
        if not SLUG_PATTERN.match(raw_slug):
            raise BundleValidationError(
                "Slug must contain only lowercase letters, numbers, and hyphens (2-64 chars)."
            )

        existing = db.get_event_by_slug(raw_slug)
        if existing is not None and not replace_existing:
            raise BundleSlugConflictError(
                f"An event with slug '{raw_slug}' already exists. "
                "Pick a different slug or enable 'Replace existing event'."
            )

        title = str(ev_meta.get("title") or raw_slug).strip()[:160] or raw_slug
        description = str(ev_meta.get("description") or "").strip()[:1000]
        event_date = str(ev_meta.get("event_date") or "").strip()[:40]
        emoji = str(ev_meta.get("emoji") or "").strip()[:16]
        cover_bytes: bytes | None = None
        if "cover.webp" in zf.namelist():
            cover_bytes = _read_zip_member_limited(zf, "cover.webp", MAX_THUMB_BYTES)
        ingestion_mode = str(ev_meta.get("ingestion_mode") or "onedrive_link")
        if ingestion_mode not in _ALLOWED_INGESTION_MODES:
            ingestion_mode = "onedrive_link"
        safe_source_cfg = sanitize_metadata(ev_meta.get("source_config") or {})
        if not isinstance(safe_source_cfg, dict):
            safe_source_cfg = {}
        try:
            min_confidence = float(ev_meta.get("min_confidence", 0.5))
        except (TypeError, ValueError):
            min_confidence = 0.5
        if not np.isfinite(min_confidence):
            min_confidence = 0.5
        min_confidence = max(0.1, min(0.99, min_confidence))

        emb_raw = _read_zip_member_limited(zf, "embeddings.bin", MAX_EMBEDDINGS_BYTES)
        row_byte_size = EMBEDDING_DIM * 4
        if len(emb_raw) % row_byte_size != 0:
            raise BundleValidationError("embeddings.bin length is not aligned to 512 float32 values.")
        total_faces = len(emb_raw) // row_byte_size
        if total_faces > MAX_FACES_PER_BUNDLE:
            raise BundleValidationError("Bundle contains too many face embeddings.")

        if total_faces > 0:
            emb_matrix = np.frombuffer(emb_raw, dtype="<f4").reshape((total_faces, EMBEDDING_DIM))
            if not np.all(np.isfinite(emb_matrix)):
                raise BundleValidationError("embeddings.bin contains NaN or infinite values.")
        else:
            emb_matrix = np.empty((0, EMBEDDING_DIM), dtype=np.float32)

        photos_raw = _read_zip_member_limited(zf, "photos.jsonl", MAX_PHOTOS_JSONL_BYTES)
        try:
            photos_text = photos_raw.decode("utf-8")
        except UnicodeDecodeError as exc:
            raise BundleValidationError("photos.jsonl is not valid UTF-8.") from exc

        parsed_photos: list[dict[str, Any]] = []
        zip_names = set(zf.namelist())
        seen_source_keys: set[str] = set()

        for line_no, line in enumerate(photos_text.splitlines(), start=1):
            line = line.strip()
            if not line:
                continue
            if len(parsed_photos) >= MAX_PHOTOS_PER_BUNDLE:
                raise BundleValidationError("Bundle exceeds maximum photo count.")
            try:
                rec = json.loads(line)
            except json.JSONDecodeError as exc:
                raise BundleValidationError(f"Invalid JSON on line {line_no} of photos.jsonl.") from exc
            if not isinstance(rec, dict):
                raise BundleValidationError(f"Expected object on line {line_no} of photos.jsonl.")

            source_key = str(rec.get("source_key") or "").strip()
            filename = str(rec.get("filename") or "").strip()
            if not source_key or not filename:
                raise BundleValidationError(
                    f"Photo entry on line {line_no} is missing source_key or filename."
                )
            if source_key in seen_source_keys:
                continue
            seen_source_keys.add(source_key)

            thumb_file = str(rec.get("thumb_file") or "").strip()
            thumb_bytes: bytes | None = None
            if thumb_file:
                if not _SAFE_THUMB_RE.match(thumb_file):
                    raise BundleValidationError(f"Unsafe thumbnail path '{thumb_file}'.")
                if thumb_file in zip_names:
                    thumb_bytes = _read_zip_member_limited(zf, thumb_file, MAX_THUMB_BYTES)

            raw_faces = rec.get("faces") or []
            if not isinstance(raw_faces, list):
                raise BundleValidationError(f"Invalid faces list on line {line_no}.")

            validated_faces: list[tuple[bytes, float, str]] = []
            for face in raw_faces:
                if not isinstance(face, dict):
                    continue
                try:
                    emb_idx = int(face["embedding_index"])
                    det_score = float(face.get("det_score", 0.0))
                except (KeyError, TypeError, ValueError) as exc:
                    raise BundleValidationError(f"Invalid face entry on line {line_no}.") from exc
                if emb_idx < 0 or emb_idx >= total_faces:
                    raise BundleValidationError(
                        f"Face embedding index {emb_idx} out of range on line {line_no}."
                    )
                if not np.isfinite(det_score):
                    det_score = 0.0
                norm_vec = _normalize_row(emb_matrix[emb_idx])
                bbox = face.get("bbox", [])
                if not isinstance(bbox, list):
                    bbox = []
                validated_faces.append((norm_vec.tobytes(), det_score, json.dumps(bbox)))

            source_type = str(rec.get("source_type") or "http")
            if source_type not in _ALLOWED_SOURCE_TYPES:
                source_type = "http"
            safe_meta = sanitize_metadata(rec.get("source_meta") or {})
            if not isinstance(safe_meta, dict):
                safe_meta = {}

            parsed_photos.append(
                {
                    "source_key": source_key,
                    "filename": filename,
                    "source_url": str(rec.get("source_url") or ""),
                    "open_url": str(rec.get("open_url") or ""),
                    "source_type": source_type,
                    "source_meta": json.dumps(safe_meta),
                    "thumbnail_webp": thumb_bytes,
                    "width": max(0, int(rec.get("width") or 0)),
                    "height": max(0, int(rec.get("height") or 0)),
                    "faces": validated_faces,
                }
            )

    # Atomic single-transaction import into SQLite
    now = utc_now_iso()
    cfg_json = json.dumps(safe_source_cfg)
    with db._lock, db.connect() as conn:
        row = conn.execute("SELECT id FROM events WHERE slug = ?", (raw_slug,)).fetchone()
        if row is not None:
            if not replace_existing:
                raise BundleSlugConflictError(
                    f"An event with slug '{raw_slug}' already exists. "
                    "Pick a different slug or enable 'Replace existing event'."
                )
            event_id = int(row["id"])
            conn.execute(
                """
                UPDATE events
                SET title = ?, description = ?, event_date = ?, emoji = ?, cover_webp = ?,
                    ingestion_mode = ?, source_config = ?, min_confidence = ?, updated_at = ?
                WHERE id = ?
                """,
                (
                    title,
                    description,
                    event_date,
                    emoji,
                    cover_bytes,
                    ingestion_mode,
                    cfg_json,
                    min_confidence,
                    now,
                    event_id,
                ),
            )
            conn.execute("DELETE FROM faces WHERE event_id = ?", (event_id,))
            conn.execute("DELETE FROM photos WHERE event_id = ?", (event_id,))
        else:
            cur = conn.execute(
                """
                INSERT INTO events (
                    slug, title, description, event_date, emoji, cover_webp,
                    ingestion_mode, source_config, min_confidence, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    raw_slug,
                    title,
                    description,
                    event_date,
                    emoji,
                    cover_bytes,
                    ingestion_mode,
                    cfg_json,
                    min_confidence,
                    now,
                    now,
                ),
            )
            event_id = int(cur.lastrowid)

        for p in parsed_photos:
            pcur = conn.execute(
                """
                INSERT INTO photos (
                    event_id, source_key, filename, source_url, open_url,
                    source_type, source_meta, thumbnail_webp, width, height,
                    face_count, status, error_message, indexed_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'indexed', '', ?)
                """,
                (
                    event_id,
                    p["source_key"],
                    p["filename"],
                    p["source_url"],
                    p["open_url"],
                    p["source_type"],
                    p["source_meta"],
                    p["thumbnail_webp"],
                    p["width"],
                    p["height"],
                    len(p["faces"]),
                    now,
                ),
            )
            photo_id = int(pcur.lastrowid)
            if p["faces"]:
                conn.executemany(
                    """
                    INSERT INTO faces (event_id, photo_id, embedding, det_score, bbox_json)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    [(event_id, photo_id, emb, score, bbox_json) for emb, score, bbox_json in p["faces"]],
                )

    result = db.get_event_by_id(event_id)
    assert result is not None
    return result


def is_workspace_bundle(bundle_path: Path) -> bool:
    """Return True if the .zip file is a multi-event workspace bundle (.framefind-all.zip)."""
    try:
        with zipfile.ZipFile(bundle_path, "r") as zf:
            return "workspace.json" in zf.namelist()
    except zipfile.BadZipFile:
        return False


def export_all_events_bundle(
    db: Database,
    insightface_model: str,
    dest_path: Path,
) -> dict[str, Any]:
    """Export every event in the database (cookie-free) into one .framefind-all.zip archive."""
    events = db.list_events(public_only=False)
    if not events:
        raise ValueError("No events available to export.")

    exported_meta: list[dict[str, Any]] = []
    dest_path.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(dest_path, "w", compression=zipfile.ZIP_STORED) as out_zf:
        for ev in events:
            fd, ev_tmp_name = tempfile.mkstemp(prefix="epf_ws_ev_", suffix=".zip")
            os.close(fd)
            ev_tmp = Path(ev_tmp_name)
            try:
                manifest = export_event_bundle(db, int(ev["id"]), insightface_model, ev_tmp)
                safe_slug = re.sub(r"[^a-z0-9_-]", "-", str(ev["slug"]).lower()).strip("-") or f"event-{ev['id']}"
                member_name = f"events/{safe_slug}.framefind.zip"
                out_zf.write(ev_tmp, arcname=member_name, compress_type=zipfile.ZIP_STORED)
                exported_meta.append(
                    {
                        "slug": ev["slug"],
                        "title": ev["title"],
                        "file": member_name,
                        "photo_count": int(manifest["stats"]["photo_count"]),
                        "face_count": int(manifest["stats"]["face_count"]),
                    }
                )
            finally:
                ev_tmp.unlink(missing_ok=True)

        workspace_manifest = {
            "format": WORKSPACE_BUNDLE_FORMAT,
            "version": WORKSPACE_BUNDLE_VERSION,
            "exported_at": utc_now_iso(),
            "insightface_model": (insightface_model or "").strip(),
            "event_count": len(exported_meta),
            "events": exported_meta,
        }
        out_zf.writestr(
            "workspace.json",
            json.dumps(workspace_manifest, indent=2).encode("utf-8"),
            compress_type=zipfile.ZIP_DEFLATED,
        )

    return workspace_manifest


def import_workspace_bundle(
    db: Database,
    bundle_path: Path,
    *,
    expected_model: str,
    max_total_uncompressed_bytes: int = 2048 * 1024 * 1024,
    replace_existing: bool = True,
) -> list[dict[str, Any]]:
    """Validate and import every event contained in a .framefind-all.zip archive."""
    if not zipfile.is_zipfile(bundle_path):
        raise BundleValidationError("Uploaded file is not a valid ZIP archive.")

    imported: list[dict[str, Any]] = []
    with zipfile.ZipFile(bundle_path, "r") as zf:
        raw_ws = _read_zip_member_limited(zf, "workspace.json", MAX_MANIFEST_BYTES)
        try:
            ws = json.loads(raw_ws.decode("utf-8"))
        except (UnicodeDecodeError, ValueError) as exc:
            raise BundleValidationError("workspace.json is not valid UTF-8 JSON.") from exc

        if not isinstance(ws, dict) or ws.get("format") != WORKSPACE_BUNDLE_FORMAT:
            raise BundleValidationError("Not a valid FrameFind all-events workspace bundle.")
        if ws.get("version") != WORKSPACE_BUNDLE_VERSION:
            raise BundleValidationError(f"Unsupported workspace bundle version: {ws.get('version')!r}.")

        ws_model = str(ws.get("insightface_model") or "").strip()
        exp_model = (expected_model or "").strip()
        if exp_model and ws_model and ws_model != exp_model:
            raise BundleValidationError(
                f"Model mismatch: bundle was indexed with '{ws_model}', "
                f"but this server uses '{exp_model}'."
            )

        entries = ws.get("events")
        if not isinstance(entries, list) or not entries:
            raise BundleValidationError("Workspace bundle contains no events.")

        per_event_limit = max(256 * 1024 * 1024, max_total_uncompressed_bytes)
        for entry in entries:
            if not isinstance(entry, dict):
                continue
            member_name = str(entry.get("file") or "")
            if not _SAFE_WORKSPACE_EVENT_RE.match(member_name):
                raise BundleValidationError(f"Unsafe event archive path in workspace bundle: {member_name!r}")
            try:
                info = zf.getinfo(member_name)
            except KeyError as exc:
                raise BundleValidationError(f"Workspace bundle is missing '{member_name}'.") from exc
            if info.file_size > per_event_limit:
                raise BundleValidationError(f"Event archive '{member_name}' exceeds size limit.")

            fd, ev_tmp_name = tempfile.mkstemp(prefix="epf_ws_imp_", suffix=".zip")
            os.close(fd)
            ev_tmp = Path(ev_tmp_name)
            try:
                with zf.open(info, "r") as src, ev_tmp.open("wb") as dst:
                    while chunk := src.read(1024 * 1024):
                        dst.write(chunk)
                ev = import_event_bundle(
                    db,
                    ev_tmp,
                    expected_model=expected_model,
                    max_total_uncompressed_bytes=per_event_limit,
                    slug_override=None,
                    replace_existing=replace_existing,
                )
                imported.append(ev)
            finally:
                ev_tmp.unlink(missing_ok=True)

    if not imported:
        raise BundleValidationError("No events were imported from workspace bundle.")
    return imported
