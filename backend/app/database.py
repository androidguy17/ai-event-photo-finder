"""SQLite persistence layer for events, photos, face embeddings, sessions, and jobs."""

from __future__ import annotations

import base64
import hashlib
import json
import sqlite3
import threading
from contextlib import contextmanager
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterator

import numpy as np
from cryptography.fernet import Fernet, InvalidToken


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat()


def _derive_fernet_key(secret: str) -> bytes:
    digest = hashlib.sha256(secret.encode("utf-8")).digest()
    return base64.urlsafe_b64encode(digest)


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    slug TEXT NOT NULL UNIQUE,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    event_date TEXT NOT NULL DEFAULT '',
    ingestion_mode TEXT NOT NULL DEFAULT 'onedrive_link',
    source_config TEXT NOT NULL DEFAULT '{}',
    min_confidence REAL NOT NULL DEFAULT 0.5,
    emoji TEXT NOT NULL DEFAULT '',
    cover_webp BLOB,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS photos (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    source_key TEXT NOT NULL,
    filename TEXT NOT NULL,
    source_url TEXT NOT NULL DEFAULT '',
    open_url TEXT NOT NULL DEFAULT '',
    source_type TEXT NOT NULL DEFAULT 'http',
    source_meta TEXT NOT NULL DEFAULT '{}',
    thumbnail_webp BLOB,
    width INTEGER NOT NULL DEFAULT 0,
    height INTEGER NOT NULL DEFAULT 0,
    face_count INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'indexed',
    error_message TEXT NOT NULL DEFAULT '',
    indexed_at TEXT NOT NULL,
    UNIQUE(event_id, source_key),
    FOREIGN KEY(event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS faces (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    photo_id INTEGER NOT NULL,
    embedding BLOB NOT NULL,
    det_score REAL NOT NULL,
    bbox_json TEXT NOT NULL DEFAULT '[]',
    FOREIGN KEY(event_id) REFERENCES events(id) ON DELETE CASCADE,
    FOREIGN KEY(photo_id) REFERENCES photos(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_photos_event_status ON photos(event_id, status);
CREATE INDEX IF NOT EXISTS idx_faces_event_id ON faces(event_id);
CREATE INDEX IF NOT EXISTS idx_faces_photo_id ON faces(photo_id);

CREATE TABLE IF NOT EXISTS browser_sessions (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    label TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'microsoft',
    storage_state_enc TEXT NOT NULL,
    account_hint TEXT NOT NULL DEFAULT '',
    expires_at TEXT NOT NULL DEFAULT '',
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS index_jobs (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    total_items INTEGER NOT NULL DEFAULT 0,
    processed_items INTEGER NOT NULL DEFAULT 0,
    indexed_items INTEGER NOT NULL DEFAULT 0,
    skipped_items INTEGER NOT NULL DEFAULT 0,
    error_items INTEGER NOT NULL DEFAULT 0,
    faces_found INTEGER NOT NULL DEFAULT 0,
    current_file TEXT NOT NULL DEFAULT '',
    error_log TEXT NOT NULL DEFAULT '[]',
    started_at TEXT NOT NULL,
    finished_at TEXT NOT NULL DEFAULT '',
    FOREIGN KEY(event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_jobs_event_id ON index_jobs(event_id, id DESC);

CREATE TABLE IF NOT EXISTS analytics_events (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    event_type TEXT NOT NULL,
    visitor_hash TEXT NOT NULL DEFAULT '',
    device_type TEXT NOT NULL DEFAULT 'unknown',
    photo_id INTEGER,
    meta_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    FOREIGN KEY(event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_analytics_event_time ON analytics_events(event_id, created_at);
CREATE INDEX IF NOT EXISTS idx_analytics_event_type ON analytics_events(event_id, event_type);

CREATE TABLE IF NOT EXISTS search_selfies (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_id INTEGER NOT NULL,
    visitor_hash TEXT NOT NULL DEFAULT '',
    match_count INTEGER NOT NULL DEFAULT 0,
    threshold REAL NOT NULL DEFAULT 0.4,
    image_webp BLOB NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY(event_id) REFERENCES events(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS idx_search_selfies_event ON search_selfies(event_id, id DESC);

CREATE TABLE IF NOT EXISTS app_settings (
    key TEXT PRIMARY KEY,
    value_enc TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS site_analytics (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    event_type TEXT NOT NULL,
    visitor_hash TEXT NOT NULL DEFAULT '',
    device_type TEXT NOT NULL DEFAULT 'unknown',
    created_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_site_analytics_time ON site_analytics(created_at);
"""


class Database:
    """Thread-safe SQLite repository with encrypted browser session storage."""

    def __init__(self, db_path: Path, session_secret: str) -> None:
        self.db_path = Path(db_path)
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        self._lock = threading.RLock()
        self._fernet = Fernet(_derive_fernet_key(session_secret))
        self.init_schema()

    @contextmanager
    def connect(self) -> Iterator[sqlite3.Connection]:
        conn = sqlite3.connect(str(self.db_path), timeout=30.0, check_same_thread=False)
        conn.row_factory = sqlite3.Row
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA foreign_keys=ON;")
        conn.execute("PRAGMA busy_timeout=10000;")
        try:
            yield conn
            conn.commit()
        except Exception:
            conn.rollback()
            raise
        finally:
            conn.close()

    def init_schema(self) -> None:
        with self._lock, self.connect() as conn:
            conn.executescript(SCHEMA_SQL)
            cols = {
                r["name"] for r in conn.execute("PRAGMA table_info(events)").fetchall()
            }
            if "emoji" not in cols:
                conn.execute("ALTER TABLE events ADD COLUMN emoji TEXT NOT NULL DEFAULT ''")
            if "cover_webp" not in cols:
                conn.execute("ALTER TABLE events ADD COLUMN cover_webp BLOB")

    # ------------------------------------------------------------------
    # Events
    # ------------------------------------------------------------------
    @staticmethod
    def _row_to_event(row: sqlite3.Row | None, include_stats: bool = True) -> dict[str, Any] | None:
        if row is None:
            return None
        keys = set(row.keys())
        has_cover = bool(row["cover_webp"]) if "cover_webp" in keys else False
        slug = row["slug"]
        data = {
            "id": row["id"],
            "slug": slug,
            "title": row["title"],
            "description": row["description"],
            "event_date": row["event_date"],
            "emoji": (row["emoji"] or "") if "emoji" in keys else "",
            "cover_url": f"/api/events/{slug}/cover" if has_cover else "",
            "ingestion_mode": row["ingestion_mode"],
            "source_config": json.loads(row["source_config"] or "{}"),
            "min_confidence": row["min_confidence"],
            "created_at": row["created_at"],
            "updated_at": row["updated_at"],
        }
        if include_stats:
            data["photo_count"] = row["photo_count"] if "photo_count" in keys else 0
            data["face_count"] = row["face_count"] if "face_count" in keys else 0
            data["error_count"] = row["error_count"] if "error_count" in keys else 0
            data["skipped_count"] = row["skipped_count"] if "skipped_count" in keys else 0
        return data

    def create_event(
        self,
        *,
        slug: str,
        title: str,
        description: str = "",
        event_date: str = "",
        emoji: str = "",
        ingestion_mode: str = "onedrive_link",
        source_config: dict[str, Any] | None = None,
        min_confidence: float = 0.5,
    ) -> dict[str, Any]:
        now = utc_now_iso()
        cfg_json = json.dumps(source_config or {})
        with self._lock, self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO events (
                    slug, title, description, event_date, emoji, ingestion_mode,
                    source_config, min_confidence, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    slug,
                    title,
                    description,
                    event_date,
                    (emoji or "").strip()[:16],
                    ingestion_mode,
                    cfg_json,
                    min_confidence,
                    now,
                    now,
                ),
            )
            event_id = cur.lastrowid
        return self.get_event_by_id(int(event_id))  # type: ignore[return-value]

    def list_events(self, public_only: bool = False) -> list[dict[str, Any]]:
        query = """
            SELECT e.*,
                   COALESCE(p.photo_count, 0) AS photo_count,
                   COALESCE(f.face_count, 0) AS face_count,
                   COALESCE(p.error_count, 0) AS error_count,
                   COALESCE(p.skipped_count, 0) AS skipped_count
            FROM events e
            LEFT JOIN (
                SELECT event_id,
                       SUM(CASE WHEN status = 'indexed' THEN 1 ELSE 0 END) AS photo_count,
                       SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS error_count,
                       SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) AS skipped_count
                FROM photos
                GROUP BY event_id
            ) p ON p.event_id = e.id
            LEFT JOIN (
                SELECT event_id, COUNT(*) AS face_count
                FROM faces
                GROUP BY event_id
            ) f ON f.event_id = e.id
            ORDER BY e.created_at DESC
        """
        with self.connect() as conn:
            rows = conn.execute(query).fetchall()
        events = [self._row_to_event(r) for r in rows]
        result = [e for e in events if e is not None]
        if public_only:
            return [
                {
                    "slug": e["slug"],
                    "title": e["title"],
                    "description": e["description"],
                    "event_date": e["event_date"],
                    "emoji": e.get("emoji", ""),
                    "cover_url": e.get("cover_url", ""),
                    "photo_count": e["photo_count"],
                    "face_count": e["face_count"],
                }
                for e in result
            ]
        return result

    def _get_event_where(self, column: str, value: Any) -> dict[str, Any] | None:
        query = f"""
            SELECT e.*,
                   COALESCE(p.photo_count, 0) AS photo_count,
                   COALESCE(f.face_count, 0) AS face_count,
                   COALESCE(p.error_count, 0) AS error_count,
                   COALESCE(p.skipped_count, 0) AS skipped_count
            FROM events e
            LEFT JOIN (
                SELECT event_id,
                       SUM(CASE WHEN status = 'indexed' THEN 1 ELSE 0 END) AS photo_count,
                       SUM(CASE WHEN status = 'error' THEN 1 ELSE 0 END) AS error_count,
                       SUM(CASE WHEN status = 'skipped' THEN 1 ELSE 0 END) AS skipped_count
                FROM photos
                GROUP BY event_id
            ) p ON p.event_id = e.id
            LEFT JOIN (
                SELECT event_id, COUNT(*) AS face_count
                FROM faces
                GROUP BY event_id
            ) f ON f.event_id = e.id
            WHERE e.{column} = ?
        """
        with self.connect() as conn:
            row = conn.execute(query, (value,)).fetchone()
        return self._row_to_event(row)

    def get_event_by_id(self, event_id: int) -> dict[str, Any] | None:
        return self._get_event_where("id", event_id)

    def get_event_by_slug(self, slug: str) -> dict[str, Any] | None:
        return self._get_event_where("slug", slug.strip().lower())

    def update_event(self, event_id: int, updates: dict[str, Any]) -> dict[str, Any] | None:
        allowed = {
            "title",
            "description",
            "event_date",
            "emoji",
            "ingestion_mode",
            "source_config",
            "min_confidence",
        }
        fields: list[str] = []
        values: list[Any] = []
        for key, val in updates.items():
            if key not in allowed or val is None:
                continue
            if key == "source_config":
                val = json.dumps(val)
            elif key == "emoji":
                val = str(val).strip()[:16]
            fields.append(f"{key} = ?")
            values.append(val)
        if not fields:
            return self.get_event_by_id(event_id)
        fields.append("updated_at = ?")
        values.append(utc_now_iso())
        values.append(event_id)
        with self._lock, self.connect() as conn:
            conn.execute(
                f"UPDATE events SET {', '.join(fields)} WHERE id = ?",
                values,
            )
        return self.get_event_by_id(event_id)

    def set_event_cover(self, event_id: int, cover_webp: bytes | None) -> bool:
        with self._lock, self.connect() as conn:
            cur = conn.execute(
                "UPDATE events SET cover_webp = ?, updated_at = ? WHERE id = ?",
                (cover_webp, utc_now_iso(), event_id),
            )
            return cur.rowcount > 0

    def get_event_cover(self, slug: str) -> bytes | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT cover_webp FROM events WHERE slug = ?",
                (slug.strip().lower(),),
            ).fetchone()
        if row is None or row["cover_webp"] is None:
            return None
        return bytes(row["cover_webp"])

    def get_event_cover_by_id(self, event_id: int) -> bytes | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT cover_webp FROM events WHERE id = ?",
                (event_id,),
            ).fetchone()
        if row is None or row["cover_webp"] is None:
            return None
        return bytes(row["cover_webp"])

    def list_highlight_thumbnails(self, limit: int = 12) -> list[dict[str, Any]]:
        """Return a diverse sample of indexed photo thumbnails across events for the landing strip."""
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT p.id AS photo_id, p.event_id, e.slug AS event_slug,
                       e.title AS event_title, e.emoji AS event_emoji, p.face_count
                FROM photos p
                JOIN events e ON e.id = p.event_id
                WHERE p.status = 'indexed' AND p.thumbnail_webp IS NOT NULL
                ORDER BY p.face_count DESC, p.id DESC
                LIMIT ?
                """,
                (max(limit * 4, 48),),
            ).fetchall()

        # Round-robin across events so every live event shows up in the filmstrip.
        by_event: dict[int, list[dict[str, Any]]] = {}
        for r in rows:
            ev_id = int(r["event_id"])
            by_event.setdefault(ev_id, []).append(
                {
                    "photo_id": int(r["photo_id"]),
                    "event_slug": r["event_slug"],
                    "event_title": r["event_title"],
                    "event_emoji": r["event_emoji"] or "",
                    "thumbnail_url": f"/api/events/{r['event_slug']}/photos/{int(r['photo_id'])}/thumb",
                }
            )

        result: list[dict[str, Any]] = []
        event_lists = list(by_event.values())
        idx = 0
        while len(result) < limit and event_lists:
            added = False
            for lst in event_lists:
                if idx < len(lst):
                    result.append(lst[idx])
                    added = True
                    if len(result) >= limit:
                        break
            if not added:
                break
            idx += 1
        return result

    def delete_event(self, event_id: int) -> bool:
        with self._lock, self.connect() as conn:
            cur = conn.execute("DELETE FROM events WHERE id = ?", (event_id,))
            return cur.rowcount > 0

    def clear_event_index(self, event_id: int) -> None:
        with self._lock, self.connect() as conn:
            conn.execute("DELETE FROM faces WHERE event_id = ?", (event_id,))
            conn.execute("DELETE FROM photos WHERE event_id = ?", (event_id,))

    # ------------------------------------------------------------------
    # Photos & Face Embeddings
    # ------------------------------------------------------------------
    def get_indexed_source_keys(self, event_id: int) -> set[str]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT source_key FROM photos WHERE event_id = ? AND status = 'indexed'",
                (event_id,),
            ).fetchall()
        return {r["source_key"] for r in rows}

    def save_indexed_photo(
        self,
        *,
        event_id: int,
        source_key: str,
        filename: str,
        source_url: str,
        open_url: str = "",
        source_type: str = "http",
        source_meta: dict[str, Any] | None = None,
        thumbnail_webp: bytes | None,
        width: int,
        height: int,
        faces: list[dict[str, Any]],
        status: str = "indexed",
        error_message: str = "",
    ) -> int:
        now = utc_now_iso()
        meta_json = json.dumps(source_meta or {})
        with self._lock, self.connect() as conn:
            existing = conn.execute(
                "SELECT id FROM photos WHERE event_id = ? AND source_key = ?",
                (event_id, source_key),
            ).fetchone()
            if existing is not None:
                photo_id = int(existing["id"])
                conn.execute("DELETE FROM faces WHERE photo_id = ?", (photo_id,))
                conn.execute(
                    """
                    UPDATE photos
                    SET filename = ?, source_url = ?, open_url = ?, source_type = ?,
                        source_meta = ?, thumbnail_webp = ?, width = ?, height = ?,
                        face_count = ?, status = ?, error_message = ?, indexed_at = ?
                    WHERE id = ?
                    """,
                    (
                        filename,
                        source_url,
                        open_url,
                        source_type,
                        meta_json,
                        thumbnail_webp,
                        width,
                        height,
                        len(faces),
                        status,
                        error_message,
                        now,
                        photo_id,
                    ),
                )
            else:
                cur = conn.execute(
                    """
                    INSERT INTO photos (
                        event_id, source_key, filename, source_url, open_url,
                        source_type, source_meta, thumbnail_webp, width, height,
                        face_count, status, error_message, indexed_at
                    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                    """,
                    (
                        event_id,
                        source_key,
                        filename,
                        source_url,
                        open_url,
                        source_type,
                        meta_json,
                        thumbnail_webp,
                        width,
                        height,
                        len(faces),
                        status,
                        error_message,
                        now,
                    ),
                )
                photo_id = int(cur.lastrowid)

            for face in faces:
                vec = np.asarray(face["embedding"], dtype=np.float32).reshape(-1)
                norm = np.linalg.norm(vec)
                if norm > 0:
                    vec = vec / norm
                conn.execute(
                    """
                    INSERT INTO faces (event_id, photo_id, embedding, det_score, bbox_json)
                    VALUES (?, ?, ?, ?, ?)
                    """,
                    (
                        event_id,
                        photo_id,
                        vec.tobytes(),
                        float(face["det_score"]),
                        json.dumps(face.get("bbox", [])),
                    ),
                )
        return photo_id

    def load_event_embeddings(self, event_id: int) -> tuple[np.ndarray, list[dict[str, Any]]]:
        """Return (embeddings_matrix [N, D], metadata_list) for an event."""
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT f.photo_id, f.embedding, f.det_score,
                       p.filename, p.source_url, p.open_url, p.width, p.height, p.face_count
                FROM faces f
                JOIN photos p ON p.id = f.photo_id
                WHERE f.event_id = ? AND p.status = 'indexed'
                ORDER BY f.id ASC
                """,
                (event_id,),
            ).fetchall()

        if not rows:
            return np.empty((0, 512), dtype=np.float32), []

        vectors: list[np.ndarray] = []
        meta: list[dict[str, Any]] = []
        for row in rows:
            vec = np.frombuffer(row["embedding"], dtype=np.float32)
            vectors.append(vec)
            meta.append(
                {
                    "photo_id": int(row["photo_id"]),
                    "det_score": float(row["det_score"]),
                    "filename": row["filename"],
                    "source_url": row["source_url"],
                    "open_url": row["open_url"],
                    "width": int(row["width"]),
                    "height": int(row["height"]),
                    "face_count": int(row["face_count"]),
                }
            )
        matrix = np.vstack(vectors).astype(np.float32, copy=False)
        return matrix, meta

    def get_photo_thumbnail(self, event_slug: str, photo_id: int) -> bytes | None:
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT p.thumbnail_webp
                FROM photos p
                JOIN events e ON e.id = p.event_id
                WHERE e.slug = ? AND p.id = ? AND p.status = 'indexed'
                """,
                (event_slug.strip().lower(), photo_id),
            ).fetchone()
        if row is None or row["thumbnail_webp"] is None:
            return None
        return bytes(row["thumbnail_webp"])

    def get_photos_for_download(self, event_id: int, photo_ids: list[int]) -> list[dict[str, Any]]:
        if not photo_ids:
            return []
        placeholders = ",".join("?" for _ in photo_ids)
        query = f"""
            SELECT id, event_id, source_key, filename, source_url, open_url, source_type, source_meta
            FROM photos
            WHERE event_id = ? AND status = 'indexed' AND id IN ({placeholders})
            ORDER BY id ASC
        """
        with self.connect() as conn:
            rows = conn.execute(query, [event_id, *photo_ids]).fetchall()
        return [
            {
                "id": int(r["id"]),
                "event_id": int(r["event_id"]),
                "source_key": r["source_key"],
                "filename": r["filename"],
                "source_url": r["source_url"],
                "open_url": r["open_url"],
                "source_type": r["source_type"],
                "source_meta": json.loads(r["source_meta"] or "{}"),
            }
            for r in rows
        ]

    def get_photo_for_download(self, event_id: int, photo_id: int) -> dict[str, Any] | None:
        items = self.get_photos_for_download(event_id, [photo_id])
        return items[0] if items else None

    def save_search_selfie(
        self,
        *,
        event_id: int,
        visitor_hash: str,
        match_count: int,
        threshold: float,
        image_webp: bytes,
    ) -> int:
        now = utc_now_iso()
        with self._lock, self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO search_selfies (
                    event_id, visitor_hash, match_count, threshold, image_webp, created_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (event_id, visitor_hash, match_count, float(threshold), image_webp, now),
            )
            return int(cur.lastrowid)

    def get_search_selfie(self, event_id: int, selfie_id: int) -> bytes | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT image_webp FROM search_selfies WHERE event_id = ? AND id = ?",
                (event_id, selfie_id),
            ).fetchone()
        if row is None or row["image_webp"] is None:
            return None
        return bytes(row["image_webp"])

    def clear_search_selfies(self, event_id: int) -> int:
        with self._lock, self.connect() as conn:
            cur = conn.execute("DELETE FROM search_selfies WHERE event_id = ?", (event_id,))
            return cur.rowcount

    def record_analytics_event(
        self,
        *,
        event_id: int,
        event_type: str,
        visitor_hash: str = "",
        device_type: str = "unknown",
        photo_id: int | None = None,
        meta: dict[str, Any] | None = None,
    ) -> None:
        now = utc_now_iso()
        meta_json = json.dumps(meta or {})
        with self._lock, self.connect() as conn:
            conn.execute(
                """
                INSERT INTO analytics_events (
                    event_id, event_type, visitor_hash, device_type,
                    photo_id, meta_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (event_id, event_type, visitor_hash, device_type, photo_id, meta_json, now),
            )

    def get_event_analytics(self, event_id: int, days: int = 14) -> dict[str, Any]:
        from datetime import timedelta

        event = self.get_event_by_id(event_id)
        slug = event["slug"] if event else ""
        today = datetime.now(timezone.utc).date()
        date_keys = [(today - timedelta(days=i)).isoformat() for i in range(days - 1, -1, -1)]
        cutoff = f"{date_keys[0]}T00:00:00"

        with self.connect() as conn:
            summary_row = conn.execute(
                """
                SELECT
                    SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS total_visits,
                    COUNT(DISTINCT CASE WHEN visitor_hash != '' THEN visitor_hash END) AS unique_visitors,
                    SUM(CASE WHEN event_type = 'search' THEN 1 ELSE 0 END) AS total_searches,
                    SUM(CASE WHEN event_type = 'gallery_save' THEN 1 ELSE 0 END) AS gallery_saves,
                    SUM(CASE WHEN event_type = 'zip_download' THEN 1 ELSE 0 END) AS zip_downloads,
                    SUM(CASE WHEN event_type = 'photo_download' THEN 1 ELSE 0 END) AS full_res_downloads,
                    SUM(CASE WHEN event_type = 'open_original' THEN 1 ELSE 0 END) AS open_originals
                FROM analytics_events
                WHERE event_id = ?
                """,
                (event_id,),
            ).fetchone()

            device_rows = conn.execute(
                """
                SELECT device_type, COUNT(*) AS cnt
                FROM analytics_events
                WHERE event_id = ? AND event_type IN ('page_view', 'search')
                GROUP BY device_type
                """,
                (event_id,),
            ).fetchall()

            daily_rows = conn.execute(
                """
                SELECT substr(created_at, 1, 10) AS day,
                       SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS visits,
                       COUNT(DISTINCT CASE WHEN visitor_hash != '' THEN visitor_hash END) AS unique_visitors,
                       SUM(CASE WHEN event_type = 'search' THEN 1 ELSE 0 END) AS searches,
                       SUM(CASE WHEN event_type IN ('photo_download', 'zip_download', 'gallery_save') THEN 1 ELSE 0 END) AS downloads
                FROM analytics_events
                WHERE event_id = ? AND created_at >= ?
                GROUP BY day
                ORDER BY day ASC
                """,
                (event_id, cutoff),
            ).fetchall()

            top_photo_rows = conn.execute(
                """
                SELECT a.photo_id, p.filename, COUNT(*) AS cnt
                FROM analytics_events a
                JOIN photos p ON p.id = a.photo_id AND p.event_id = a.event_id
                WHERE a.event_id = ?
                  AND a.photo_id IS NOT NULL
                  AND a.event_type IN ('photo_download', 'open_original')
                GROUP BY a.photo_id, p.filename
                ORDER BY cnt DESC, a.photo_id ASC
                LIMIT 8
                """,
                (event_id,),
            ).fetchall()

            selfie_count_row = conn.execute(
                "SELECT COUNT(*) AS cnt FROM search_selfies WHERE event_id = ?",
                (event_id,),
            ).fetchone()
            recent_selfie_rows = conn.execute(
                """
                SELECT id, visitor_hash, match_count, threshold, created_at
                FROM search_selfies
                WHERE event_id = ?
                ORDER BY id DESC
                LIMIT 24
                """,
                (event_id,),
            ).fetchall()

        total_visits = int(summary_row["total_visits"] or 0) if summary_row else 0
        unique_visitors = int(summary_row["unique_visitors"] or 0) if summary_row else 0
        total_searches = int(summary_row["total_searches"] or 0) if summary_row else 0
        gallery_saves = int(summary_row["gallery_saves"] or 0) if summary_row else 0
        zip_downloads = int(summary_row["zip_downloads"] or 0) if summary_row else 0
        full_res_downloads = int(summary_row["full_res_downloads"] or 0) if summary_row else 0
        open_originals = int(summary_row["open_originals"] or 0) if summary_row else 0
        total_downloads = gallery_saves + zip_downloads + full_res_downloads

        device_breakdown = {"mobile": 0, "tablet": 0, "desktop": 0, "unknown": 0}
        for row in device_rows:
            key = row["device_type"] if row["device_type"] in device_breakdown else "unknown"
            device_breakdown[key] += int(row["cnt"])

        daily_map = {
            r["day"]: {
                "date": r["day"],
                "visits": int(r["visits"] or 0),
                "unique_visitors": int(r["unique_visitors"] or 0),
                "searches": int(r["searches"] or 0),
                "downloads": int(r["downloads"] or 0),
            }
            for r in daily_rows
        }
        daily_series = [
            daily_map.get(
                d,
                {"date": d, "visits": 0, "unique_visitors": 0, "searches": 0, "downloads": 0},
            )
            for d in date_keys
        ]

        top_photos = [
            {
                "photo_id": int(r["photo_id"]),
                "filename": r["filename"],
                "count": int(r["cnt"]),
                "thumbnail_url": f"/api/events/{slug}/photos/{int(r['photo_id'])}/thumb",
            }
            for r in top_photo_rows
        ]

        saved_selfies_count = int(selfie_count_row["cnt"] or 0) if selfie_count_row else 0
        recent_selfies = [
            {
                "id": int(r["id"]),
                "visitor_hash": r["visitor_hash"],
                "match_count": int(r["match_count"]),
                "threshold": float(r["threshold"]),
                "created_at": r["created_at"],
                "image_url": f"/api/admin/events/{event_id}/analytics/selfies/{int(r['id'])}",
            }
            for r in recent_selfie_rows
        ]

        return {
            "event_id": event_id,
            "days": days,
            "total_visits": total_visits,
            "unique_visitors": unique_visitors,
            "total_searches": total_searches,
            "total_downloads": total_downloads,
            "gallery_saves": gallery_saves,
            "zip_downloads": zip_downloads,
            "full_res_downloads": full_res_downloads,
            "open_originals": open_originals,
            "device_breakdown": device_breakdown,
            "daily_series": daily_series,
            "top_photos": top_photos,
            "saved_selfies_count": saved_selfies_count,
            "recent_selfies": recent_selfies,
        }

    def record_site_analytics(
        self,
        *,
        event_type: str = "home_view",
        visitor_hash: str = "",
        device_type: str = "unknown",
    ) -> None:
        now = utc_now_iso()
        with self._lock, self.connect() as conn:
            conn.execute(
                """
                INSERT INTO site_analytics (event_type, visitor_hash, device_type, created_at)
                VALUES (?, ?, ?, ?)
                """,
                (event_type, visitor_hash, device_type, now),
            )

    def get_global_analytics(self, days: int = 14) -> dict[str, Any]:
        days = max(1, min(int(days), 90))
        today = datetime.now(timezone.utc).date()
        date_keys = [(today - timedelta(days=i)).isoformat() for i in range(days - 1, -1, -1)]
        cutoff = f"{date_keys[0]}T00:00:00"

        with self.connect() as conn:
            site_row = conn.execute(
                """
                SELECT
                    SUM(CASE WHEN event_type = 'home_view' THEN 1 ELSE 0 END) AS home_visits
                FROM site_analytics
                """
            ).fetchone()

            ev_summary = conn.execute(
                """
                SELECT
                    SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS album_visits,
                    SUM(CASE WHEN event_type = 'search' THEN 1 ELSE 0 END) AS total_searches,
                    SUM(CASE WHEN event_type IN ('photo_download', 'zip_download', 'gallery_save') THEN 1 ELSE 0 END) AS total_downloads,
                    SUM(CASE WHEN event_type = 'gallery_save' THEN 1 ELSE 0 END) AS gallery_saves,
                    SUM(CASE WHEN event_type = 'zip_download' THEN 1 ELSE 0 END) AS zip_downloads,
                    SUM(CASE WHEN event_type = 'photo_download' THEN 1 ELSE 0 END) AS full_res_downloads
                FROM analytics_events
                """
            ).fetchone()

            uniq_row = conn.execute(
                """
                SELECT COUNT(DISTINCT vh) AS cnt FROM (
                    SELECT visitor_hash AS vh FROM analytics_events WHERE visitor_hash != ''
                    UNION
                    SELECT visitor_hash AS vh FROM site_analytics WHERE visitor_hash != ''
                )
                """
            ).fetchone()

            device_rows = conn.execute(
                """
                SELECT device_type, COUNT(*) AS cnt FROM (
                    SELECT device_type FROM analytics_events WHERE event_type IN ('page_view', 'search')
                    UNION ALL
                    SELECT device_type FROM site_analytics WHERE event_type = 'home_view'
                )
                GROUP BY device_type
                """
            ).fetchall()

            album_rows = conn.execute(
                """
                SELECT
                    e.id,
                    e.slug,
                    e.title,
                    e.emoji,
                    COALESCE(p.photo_count, 0) AS photo_count,
                    COALESCE(f.face_count, 0) AS face_count,
                    COALESCE(a.visits, 0) AS visits,
                    COALESCE(a.unique_visitors, 0) AS unique_visitors,
                    COALESCE(a.searches, 0) AS searches,
                    COALESCE(a.downloads, 0) AS downloads
                FROM events e
                LEFT JOIN (
                    SELECT event_id, SUM(CASE WHEN status = 'indexed' THEN 1 ELSE 0 END) AS photo_count
                    FROM photos GROUP BY event_id
                ) p ON p.event_id = e.id
                LEFT JOIN (
                    SELECT event_id, COUNT(*) AS face_count
                    FROM faces GROUP BY event_id
                ) f ON f.event_id = e.id
                LEFT JOIN (
                    SELECT
                        event_id,
                        SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS visits,
                        COUNT(DISTINCT CASE WHEN visitor_hash != '' THEN visitor_hash END) AS unique_visitors,
                        SUM(CASE WHEN event_type = 'search' THEN 1 ELSE 0 END) AS searches,
                        SUM(CASE WHEN event_type IN ('photo_download', 'zip_download', 'gallery_save') THEN 1 ELSE 0 END) AS downloads
                    FROM analytics_events
                    GROUP BY event_id
                ) a ON a.event_id = e.id
                ORDER BY visits DESC, searches DESC, downloads DESC, e.created_at DESC
                """
            ).fetchall()

            daily_ev_rows = conn.execute(
                """
                SELECT substr(created_at, 1, 10) AS day,
                       SUM(CASE WHEN event_type = 'page_view' THEN 1 ELSE 0 END) AS album_visits,
                       SUM(CASE WHEN event_type = 'search' THEN 1 ELSE 0 END) AS searches,
                       SUM(CASE WHEN event_type IN ('photo_download', 'zip_download', 'gallery_save') THEN 1 ELSE 0 END) AS downloads
                FROM analytics_events
                WHERE created_at >= ?
                GROUP BY day
                """,
                (cutoff,),
            ).fetchall()

            daily_home_rows = conn.execute(
                """
                SELECT substr(created_at, 1, 10) AS day,
                       SUM(CASE WHEN event_type = 'home_view' THEN 1 ELSE 0 END) AS home_visits
                FROM site_analytics
                WHERE created_at >= ?
                GROUP BY day
                """,
                (cutoff,),
            ).fetchall()

        home_visits = int(site_row["home_visits"] or 0) if site_row else 0
        album_visits = int(ev_summary["album_visits"] or 0) if ev_summary else 0
        total_visits = home_visits + album_visits
        unique_visitors = int(uniq_row["cnt"] or 0) if uniq_row else 0
        total_searches = int(ev_summary["total_searches"] or 0) if ev_summary else 0
        total_downloads = int(ev_summary["total_downloads"] or 0) if ev_summary else 0

        device_breakdown = {"mobile": 0, "tablet": 0, "desktop": 0, "unknown": 0}
        for r in device_rows:
            k = r["device_type"] if r["device_type"] in device_breakdown else "unknown"
            device_breakdown[k] += int(r["cnt"] or 0)

        albums = [
            {
                "id": int(r["id"]),
                "slug": r["slug"],
                "title": r["title"],
                "emoji": r["emoji"] or "",
                "photo_count": int(r["photo_count"] or 0),
                "face_count": int(r["face_count"] or 0),
                "visits": int(r["visits"] or 0),
                "unique_visitors": int(r["unique_visitors"] or 0),
                "searches": int(r["searches"] or 0),
                "downloads": int(r["downloads"] or 0),
            }
            for r in album_rows
        ]
        most_clicked_album = albums[0] if albums else None

        ev_day_map = {r["day"]: r for r in daily_ev_rows}
        home_day_map = {r["day"]: int(r["home_visits"] or 0) for r in daily_home_rows}
        daily_series = []
        for d in date_keys:
            er = ev_day_map.get(d)
            hv = home_day_map.get(d, 0)
            av = int(er["album_visits"] or 0) if er else 0
            daily_series.append(
                {
                    "date": d,
                    "visits": hv + av,
                    "home_visits": hv,
                    "album_visits": av,
                    "searches": int(er["searches"] or 0) if er else 0,
                    "downloads": int(er["downloads"] or 0) if er else 0,
                }
            )

        return {
            "days": days,
            "total_visits": total_visits,
            "home_visits": home_visits,
            "album_visits": album_visits,
            "unique_visitors": unique_visitors,
            "total_searches": total_searches,
            "total_downloads": total_downloads,
            "total_events": len(albums),
            "total_photos": sum(a["photo_count"] for a in albums),
            "total_faces": sum(a["face_count"] for a in albums),
            "device_breakdown": device_breakdown,
            "most_clicked_album": most_clicked_album,
            "albums": albums,
            "daily_series": daily_series,
        }

    def list_event_photos(
        self, event_id: int, limit: int = 100, offset: int = 0
    ) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT id, source_key, filename, source_url, open_url, source_type,
                       width, height, face_count, status, error_message, indexed_at
                FROM photos
                WHERE event_id = ?
                ORDER BY id DESC
                LIMIT ? OFFSET ?
                """,
                (event_id, limit, offset),
            ).fetchall()
        return [dict(r) for r in rows]

    # ------------------------------------------------------------------
    # Encrypted Browser Sessions (no passwords stored)
    # ------------------------------------------------------------------
    def save_browser_session(
        self,
        *,
        label: str,
        storage_state: dict[str, Any],
        provider: str = "microsoft",
        account_hint: str = "",
        expires_at: str = "",
    ) -> dict[str, Any]:
        payload = json.dumps(storage_state).encode("utf-8")
        encrypted = self._fernet.encrypt(payload).decode("ascii")
        now = utc_now_iso()
        with self._lock, self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO browser_sessions (
                    label, provider, storage_state_enc, account_hint, expires_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?)
                """,
                (label, provider, encrypted, account_hint, expires_at, now),
            )
            session_id = int(cur.lastrowid)
        return {
            "id": session_id,
            "label": label,
            "provider": provider,
            "account_hint": account_hint,
            "cookie_count": len(storage_state.get("cookies", [])),
            "expires_at": expires_at,
            "updated_at": now,
        }

    def list_browser_sessions(self) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                """
                SELECT id, label, provider, storage_state_enc, account_hint, expires_at, updated_at
                FROM browser_sessions
                ORDER BY updated_at DESC
                """
            ).fetchall()
        result: list[dict[str, Any]] = []
        for r in rows:
            cookie_count = 0
            has_persistent_sso = False
            try:
                decrypted = self._fernet.decrypt(r["storage_state_enc"].encode("ascii"))
                state = json.loads(decrypted.decode("utf-8"))
                cookies = state.get("cookies", [])
                cookie_count = len(cookies)
                has_persistent_sso = any(
                    str(c.get("name", "")).lower()
                    in {"estsauthpersistent", "estsauth", "estsauthlight"}
                    for c in cookies
                )
            except (InvalidToken, ValueError):
                cookie_count = 0
            result.append(
                {
                    "id": int(r["id"]),
                    "label": r["label"],
                    "provider": r["provider"],
                    "account_hint": r["account_hint"],
                    "cookie_count": cookie_count,
                    "has_persistent_sso": has_persistent_sso,
                    "expires_at": r["expires_at"],
                    "updated_at": r["updated_at"],
                }
            )
        return result

    def update_browser_session_state(
        self,
        session_id: int,
        storage_state: dict[str, Any],
        *,
        account_hint: str | None = None,
        expires_at: str | None = None,
    ) -> bool:
        payload = json.dumps(storage_state).encode("utf-8")
        encrypted = self._fernet.encrypt(payload).decode("ascii")
        now = utc_now_iso()
        fields = ["storage_state_enc = ?", "updated_at = ?"]
        params: list[Any] = [encrypted, now]
        if account_hint is not None:
            fields.append("account_hint = ?")
            params.append(account_hint)
        if expires_at is not None:
            fields.append("expires_at = ?")
            params.append(expires_at)
        params.append(session_id)
        with self._lock, self.connect() as conn:
            cur = conn.execute(
                f"UPDATE browser_sessions SET {', '.join(fields)} WHERE id = ?",
                params,
            )
            return cur.rowcount > 0

    def get_latest_browser_session_id(self, provider: str = "microsoft") -> int | None:
        with self.connect() as conn:
            row = conn.execute(
                """
                SELECT id FROM browser_sessions
                WHERE provider = ?
                ORDER BY updated_at DESC
                LIMIT 1
                """,
                (provider,),
            ).fetchone()
        return int(row["id"]) if row is not None else None

    def get_browser_storage_state(self, session_id: int) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT storage_state_enc FROM browser_sessions WHERE id = ?",
                (session_id,),
            ).fetchone()
        if row is None:
            return None
        try:
            decrypted = self._fernet.decrypt(row["storage_state_enc"].encode("ascii"))
            return json.loads(decrypted.decode("utf-8"))
        except (InvalidToken, ValueError):
            return None

    def delete_browser_session(self, session_id: int) -> bool:
        with self._lock, self.connect() as conn:
            cur = conn.execute("DELETE FROM browser_sessions WHERE id = ?", (session_id,))
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # Encrypted App Settings (M365 auto-login override, admin password override)
    # ------------------------------------------------------------------
    def set_encrypted_setting(self, key: str, value: dict[str, Any]) -> str:
        payload = json.dumps(value).encode("utf-8")
        encrypted = self._fernet.encrypt(payload).decode("ascii")
        now = utc_now_iso()
        with self._lock, self.connect() as conn:
            conn.execute(
                """
                INSERT INTO app_settings (key, value_enc, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET
                    value_enc = excluded.value_enc,
                    updated_at = excluded.updated_at
                """,
                (key, encrypted, now),
            )
        return now

    def get_encrypted_setting(self, key: str) -> tuple[dict[str, Any], str] | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT value_enc, updated_at FROM app_settings WHERE key = ?",
                (key,),
            ).fetchone()
        if row is None:
            return None
        try:
            decrypted = self._fernet.decrypt(row["value_enc"].encode("ascii"))
            data = json.loads(decrypted.decode("utf-8"))
            if not isinstance(data, dict):
                return None
            return data, str(row["updated_at"] or "")
        except (InvalidToken, ValueError):
            return None

    def delete_encrypted_setting(self, key: str) -> bool:
        with self._lock, self.connect() as conn:
            cur = conn.execute("DELETE FROM app_settings WHERE key = ?", (key,))
            return cur.rowcount > 0

    # ------------------------------------------------------------------
    # Index Jobs
    # ------------------------------------------------------------------
    def create_job(self, event_id: int, total_items: int = 0) -> dict[str, Any]:
        now = utc_now_iso()
        with self._lock, self.connect() as conn:
            cur = conn.execute(
                """
                INSERT INTO index_jobs (event_id, status, total_items, started_at)
                VALUES (?, 'pending', ?, ?)
                """,
                (event_id, total_items, now),
            )
            job_id = int(cur.lastrowid)
        return self.get_job(job_id)  # type: ignore[return-value]

    def update_job(self, job_id: int, **kwargs: Any) -> dict[str, Any] | None:
        allowed = {
            "status",
            "total_items",
            "processed_items",
            "indexed_items",
            "skipped_items",
            "error_items",
            "faces_found",
            "current_file",
            "error_log",
            "finished_at",
        }
        fields: list[str] = []
        values: list[Any] = []
        for k, v in kwargs.items():
            if k not in allowed:
                continue
            if k == "error_log":
                v = json.dumps(v)
            fields.append(f"{k} = ?")
            values.append(v)
        if not fields:
            return self.get_job(job_id)
        values.append(job_id)
        with self._lock, self.connect() as conn:
            conn.execute(f"UPDATE index_jobs SET {', '.join(fields)} WHERE id = ?", values)
        return self.get_job(job_id)

    def get_job(self, job_id: int) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute("SELECT * FROM index_jobs WHERE id = ?", (job_id,)).fetchone()
        if row is None:
            return None
        return {
            "id": int(row["id"]),
            "event_id": int(row["event_id"]),
            "status": row["status"],
            "total_items": int(row["total_items"]),
            "processed_items": int(row["processed_items"]),
            "indexed_items": int(row["indexed_items"]),
            "skipped_items": int(row["skipped_items"]),
            "error_items": int(row["error_items"]),
            "faces_found": int(row["faces_found"]),
            "current_file": row["current_file"],
            "error_log": json.loads(row["error_log"] or "[]"),
            "started_at": row["started_at"],
            "finished_at": row["finished_at"],
        }

    def get_latest_job(self, event_id: int) -> dict[str, Any] | None:
        with self.connect() as conn:
            row = conn.execute(
                "SELECT id FROM index_jobs WHERE event_id = ? ORDER BY id DESC LIMIT 1",
                (event_id,),
            ).fetchone()
        if row is None:
            return None
        return self.get_job(int(row["id"]))

    def list_jobs(self, event_id: int, limit: int = 10) -> list[dict[str, Any]]:
        with self.connect() as conn:
            rows = conn.execute(
                "SELECT id FROM index_jobs WHERE event_id = ? ORDER BY id DESC LIMIT ?",
                (event_id, limit),
            ).fetchall()
        jobs = [self.get_job(int(r["id"])) for r in rows]
        return [j for j in jobs if j is not None]
