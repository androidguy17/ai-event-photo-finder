"""Zero-dependency Google Cloud Storage SQLite sync for Cloud Run persistence.

When ``GCS_DB_URI`` (for example ``gs://my-bucket/app.db``) is set:
- On startup, downloads the existing SQLite database snapshot from GCS if present.
- After admin mutations (event create/update/delete/clear/import, session changes),
  creates a consistent online SQLite backup via ``Connection.backup()`` and uploads
  it to GCS using the Cloud Run metadata server's access token.

When ``GCS_DB_URI`` is empty/unset, every function is a fast no-op so local Mac,
Docker Compose, and VM deployments behave identically with zero overhead.
"""

from __future__ import annotations

import logging
import os
import sqlite3
import tempfile
import threading
import time
from pathlib import Path
from urllib.parse import quote

import httpx

logger = logging.getLogger(__name__)

_METADATA_TOKEN_URL = (
    "http://metadata.google.internal/computeMetadata/v1/"
    "instance/service-accounts/default/token"
)
_GCS_JSON_API = "https://storage.googleapis.com"


def parse_gcs_uri(uri: str) -> tuple[str, str]:
    """Parse ``gs://bucket/path/to/object`` into ``(bucket, object_name)``."""
    cleaned = (uri or "").strip()
    if not cleaned.startswith("gs://"):
        raise ValueError(f"Invalid GCS URI (must start with gs://): {uri!r}")
    rest = cleaned[len("gs://") :].lstrip("/")
    if "/" not in rest:
        raise ValueError(f"GCS URI must include an object path (e.g. gs://bucket/app.db): {uri!r}")
    bucket, obj = rest.split("/", 1)
    bucket = bucket.strip()
    obj = obj.strip().lstrip("/")
    if not bucket or not obj:
        raise ValueError(f"Invalid GCS URI: {uri!r}")
    return bucket, obj


def _create_sqlite_snapshot(db_path: Path, dest_path: Path) -> None:
    """Create a WAL-safe, consistent snapshot of a live SQLite database."""
    src = sqlite3.connect(str(db_path), timeout=30.0)
    dst = sqlite3.connect(str(dest_path), timeout=30.0)
    try:
        src.backup(dst)
        dst.commit()
    finally:
        dst.close()
        src.close()


class GcsDatabaseSync:
    """Lightweight GCS sync manager safe for concurrent FastAPI requests."""

    def __init__(self, gcs_uri: str, db_path: Path, *, timeout: float = 180.0) -> None:
        self.enabled = bool((gcs_uri or "").strip())
        self.gcs_uri = (gcs_uri or "").strip()
        self.db_path = Path(db_path)
        self.timeout = timeout
        self.bucket = ""
        self.object_name = ""
        if self.enabled:
            self.bucket, self.object_name = parse_gcs_uri(self.gcs_uri)
        self._token_lock = threading.Lock()
        self._upload_lock = threading.Lock()
        self._cached_token = ""
        self._token_expires_at = 0.0

    def _get_access_token(self) -> str:
        """Fetch an OAuth token from the GCP metadata server (or env override)."""
        env_token = os.getenv("GCS_ACCESS_TOKEN", "").strip()
        if env_token:
            return env_token
        now = time.monotonic()
        with self._token_lock:
            if self._cached_token and now < self._token_expires_at:
                return self._cached_token
            with httpx.Client(timeout=5.0) as client:
                resp = client.get(
                    _METADATA_TOKEN_URL,
                    headers={"Metadata-Flavor": "Google"},
                )
                resp.raise_for_status()
                payload = resp.json()
            token = str(payload["access_token"])
            expires_in = float(payload.get("expires_in", 300))
            self._cached_token = token
            self._token_expires_at = now + max(30.0, expires_in - 60.0)
            return token

    def download_if_exists(self) -> bool:
        """Download the DB snapshot from GCS before opening SQLite. Returns True if downloaded."""
        if not self.enabled:
            return False
        self.db_path.parent.mkdir(parents=True, exist_ok=True)
        try:
            token = self._get_access_token()
            encoded_obj = quote(self.object_name, safe="")
            url = f"{_GCS_JSON_API}/storage/v1/b/{self.bucket}/o/{encoded_obj}?alt=media"
            with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
                resp = client.get(url, headers={"Authorization": f"Bearer {token}"})
            if resp.status_code == 404:
                logger.info("No remote database found at %s — starting fresh.", self.gcs_uri)
                return False
            resp.raise_for_status()
            data = resp.content
            if not data:
                logger.info("Remote database at %s is empty — starting fresh.", self.gcs_uri)
                return False

            # Write atomically and clear any stale WAL/SHM sidecars
            fd, tmp_name = tempfile.mkstemp(
                prefix=".app_db_dl_", suffix=".tmp", dir=str(self.db_path.parent)
            )
            os.close(fd)
            tmp_path = Path(tmp_name)
            try:
                tmp_path.write_bytes(data)
                for suffix in ("-wal", "-shm"):
                    Path(f"{self.db_path}{suffix}").unlink(missing_ok=True)
                os.replace(tmp_path, self.db_path)
            except Exception:
                tmp_path.unlink(missing_ok=True)
                raise

            logger.info("Restored SQLite database from %s (%d bytes).", self.gcs_uri, len(data))
            return True
        except Exception as exc:
            logger.warning("Could not restore database from %s: %s", self.gcs_uri, exc)
            return False

    def upload_snapshot(self) -> bool:
        """Take a WAL-safe SQLite snapshot and upload it to GCS. Returns True on success."""
        if not self.enabled or not self.db_path.exists():
            return False
        with self._upload_lock:
            fd, tmp_name = tempfile.mkstemp(prefix="epf_gcs_snap_", suffix=".db")
            os.close(fd)
            snap_path = Path(tmp_name)
            try:
                _create_sqlite_snapshot(self.db_path, snap_path)
                payload = snap_path.read_bytes()
                token = self._get_access_token()
                url = (
                    f"{_GCS_JSON_API}/upload/storage/v1/b/{self.bucket}/o"
                    f"?uploadType=media&name={quote(self.object_name, safe='')}"
                )
                with httpx.Client(timeout=self.timeout) as client:
                    resp = client.post(
                        url,
                        content=payload,
                        headers={
                            "Authorization": f"Bearer {token}",
                            "Content-Type": "application/x-sqlite3",
                        },
                    )
                    resp.raise_for_status()
                logger.info("Synced SQLite database snapshot to %s (%d bytes).", self.gcs_uri, len(payload))
                return True
            except Exception as exc:
                logger.warning("Could not upload database snapshot to %s: %s", self.gcs_uri, exc)
                return False
            finally:
                snap_path.unlink(missing_ok=True)

    def upload_temp_object(self, object_name: str, data: bytes) -> None:
        """Upload a temporary binary object (e.g. a bundle upload chunk) to the GCS bucket."""
        if not self.enabled:
            raise RuntimeError("GCS sync is not enabled.")
        token = self._get_access_token()
        url = (
            f"{_GCS_JSON_API}/upload/storage/v1/b/{self.bucket}/o"
            f"?uploadType=media&name={quote(object_name, safe='')}"
        )
        with httpx.Client(timeout=self.timeout) as client:
            resp = client.post(
                url,
                content=data,
                headers={
                    "Authorization": f"Bearer {token}",
                    "Content-Type": "application/octet-stream",
                },
            )
            resp.raise_for_status()

    def download_temp_object(self, object_name: str) -> bytes:
        """Download a previously uploaded temporary binary object from GCS."""
        if not self.enabled:
            raise RuntimeError("GCS sync is not enabled.")
        token = self._get_access_token()
        url = f"{_GCS_JSON_API}/storage/v1/b/{self.bucket}/o/{quote(object_name, safe='')}?alt=media"
        with httpx.Client(timeout=self.timeout, follow_redirects=True) as client:
            resp = client.get(url, headers={"Authorization": f"Bearer {token}"})
        if resp.status_code == 404:
            raise FileNotFoundError(f"Temp upload part not found: {object_name}")
        resp.raise_for_status()
        return resp.content

    def delete_temp_object(self, object_name: str) -> None:
        """Best-effort delete of a temporary object in GCS (ignores 404)."""
        if not self.enabled:
            return
        try:
            token = self._get_access_token()
            url = f"{_GCS_JSON_API}/storage/v1/b/{self.bucket}/o/{quote(object_name, safe='')}"
            with httpx.Client(timeout=15.0) as client:
                resp = client.delete(url, headers={"Authorization": f"Bearer {token}"})
            if resp.status_code not in (200, 204, 404):
                logger.warning("Unexpected status %d deleting GCS temp object %s", resp.status_code, object_name)
        except Exception as exc:
            logger.warning("Could not delete GCS temp object %s: %s", object_name, exc)
