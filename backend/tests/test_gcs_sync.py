"""Tests for Google Cloud Storage SQLite persistence (Cloud Run scale-to-zero)."""

from __future__ import annotations

import sqlite3
from pathlib import Path
from unittest.mock import MagicMock

import httpx
import pytest
from fastapi.testclient import TestClient

from app.config import Settings
from app.gcs_sync import GcsDatabaseSync, parse_gcs_uri
from app.main import create_app
from tests.conftest import FakeFaceEngine


def test_parse_gcs_uri_valid():
    assert parse_gcs_uri("gs://my-bucket/app.db") == ("my-bucket", "app.db")
    assert parse_gcs_uri("  gs://my-bucket/nested/path/app.db  ") == (
        "my-bucket",
        "nested/path/app.db",
    )


@pytest.mark.parametrize(
    "bad_uri",
    [
        "https://storage.googleapis.com/bucket/app.db",
        "gs://only-bucket",
        "gs://only-bucket/",
        "gs:///app.db",
        "s3://bucket/app.db",
    ],
)
def test_parse_gcs_uri_invalid(bad_uri: str):
    with pytest.raises(ValueError):
        parse_gcs_uri(bad_uri)


def test_gcs_sync_disabled_is_noop(tmp_path: Path):
    db_path = tmp_path / "app.db"
    sync = GcsDatabaseSync("", db_path)
    assert sync.enabled is False
    assert sync.download_if_exists() is False
    assert sync.upload_snapshot() is False


def test_download_if_exists_handles_404(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_path = tmp_path / "data" / "app.db"
    sync = GcsDatabaseSync("gs://test-bucket/app.db", db_path)
    monkeypatch.setenv("GCS_ACCESS_TOKEN", "dummy-token")

    fake_resp = httpx.Response(404, request=httpx.Request("GET", "https://example.com"))
    mock_client = MagicMock()
    mock_client.__enter__.return_value.get.return_value = fake_resp
    monkeypatch.setattr("app.gcs_sync.httpx.Client", lambda **kwargs: mock_client)

    assert sync.download_if_exists() is False
    assert not db_path.exists()


def test_download_if_exists_restores_atomically_and_clears_wal(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
):
    source_db = tmp_path / "remote.db"
    conn = sqlite3.connect(str(source_db))
    conn.execute("CREATE TABLE items (id INTEGER PRIMARY KEY, name TEXT)")
    conn.execute("INSERT INTO items (name) VALUES ('ganesh-day-3')")
    conn.commit()
    conn.close()
    remote_bytes = source_db.read_bytes()

    db_path = tmp_path / "local" / "app.db"
    db_path.parent.mkdir(parents=True, exist_ok=True)
    # Create stale sidecars that must be removed on restore
    wal_path = Path(f"{db_path}-wal")
    shm_path = Path(f"{db_path}-shm")
    wal_path.write_bytes(b"stale-wal")
    shm_path.write_bytes(b"stale-shm")

    sync = GcsDatabaseSync("gs://test-bucket/dir/app.db", db_path)
    monkeypatch.setenv("GCS_ACCESS_TOKEN", "dummy-token")

    captured: dict[str, object] = {}

    def fake_get(url: str, headers: dict[str, str]):
        captured["url"] = url
        captured["headers"] = headers
        return httpx.Response(
            200,
            content=remote_bytes,
            request=httpx.Request("GET", url),
        )

    mock_client = MagicMock()
    mock_client.__enter__.return_value.get.side_effect = fake_get
    monkeypatch.setattr("app.gcs_sync.httpx.Client", lambda **kwargs: mock_client)

    assert sync.download_if_exists() is True
    assert db_path.exists()
    assert not wal_path.exists()
    assert not shm_path.exists()
    assert "dir%2Fapp.db" in str(captured["url"])
    assert captured["headers"] == {"Authorization": "Bearer dummy-token"}

    check = sqlite3.connect(str(db_path))
    row = check.execute("SELECT name FROM items").fetchone()
    check.close()
    assert row == ("ganesh-day-3",)


def test_upload_snapshot_captures_wal_data(tmp_path: Path, monkeypatch: pytest.MonkeyPatch):
    db_path = tmp_path / "app.db"
    conn = sqlite3.connect(str(db_path))
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("CREATE TABLE events (id INTEGER PRIMARY KEY, slug TEXT)")
    conn.execute("INSERT INTO events (slug) VALUES ('christmas-2026')")
    conn.commit()
    # Intentionally keep connection open in WAL mode to prove online backup works

    sync = GcsDatabaseSync("gs://test-bucket/app.db", db_path)
    monkeypatch.setenv("GCS_ACCESS_TOKEN", "upload-token")

    captured: dict[str, object] = {}

    def fake_post(url: str, content: bytes, headers: dict[str, str]):
        captured["url"] = url
        captured["content"] = content
        captured["headers"] = headers
        return httpx.Response(200, json={"name": "app.db"}, request=httpx.Request("POST", url))

    mock_client = MagicMock()
    mock_client.__enter__.return_value.post.side_effect = fake_post
    monkeypatch.setattr("app.gcs_sync.httpx.Client", lambda **kwargs: mock_client)

    try:
        assert sync.upload_snapshot() is True
    finally:
        conn.close()

    assert "uploadType=media&name=app.db" in str(captured["url"])
    assert captured["headers"] == {
        "Authorization": "Bearer upload-token",
        "Content-Type": "application/x-sqlite3",
    }

    restored = tmp_path / "restored.db"
    restored.write_bytes(captured["content"])  # type: ignore[arg-type]
    check = sqlite3.connect(str(restored))
    row = check.execute("SELECT slug FROM events").fetchone()
    check.close()
    assert row == ("christmas-2026",)


def test_api_exposes_gcs_sync_status_and_uploads_on_mutations(tmp_path: Path):
    cfg = Settings(
        data_dir=tmp_path / "cloud_data",
        frontend_dist=tmp_path / "no_dist",
        admin_password="secret-password",
        session_secret="test-session-secret",
        gcs_db_uri="gs://framefind-db-demo/app.db",
        search_only_mode=True,
    )
    fake_sync = MagicMock(spec=GcsDatabaseSync)
    fake_sync.enabled = True
    fake_sync.download_if_exists.return_value = False
    fake_sync.upload_snapshot.return_value = True

    app = create_app(cfg=cfg, face_engine=FakeFaceEngine(), gcs_sync=fake_sync)
    fake_sync.download_if_exists.assert_called_once()

    with TestClient(app) as client:
        health = client.get("/api/health").json()
        assert health["gcs_sync_enabled"] is True
        assert health["search_only_mode"] is True

        assert client.post("/api/admin/login", json={"password": "secret-password"}).status_code == 200
        me = client.get("/api/admin/me").json()
        assert me["gcs_sync_enabled"] is True

        create_resp = client.post(
            "/api/admin/events",
            json={
                "slug": "annual-fest",
                "title": "Annual Fest",
                "ingestion_mode": "zip_source",
            },
        )
        assert create_resp.status_code == 201
        ev_id = create_resp.json()["id"]
        assert fake_sync.upload_snapshot.call_count == 1

        update_resp = client.put(
            f"/api/admin/events/{ev_id}",
            json={"title": "Annual Fest 2026"},
        )
        assert update_resp.status_code == 200
        assert fake_sync.upload_snapshot.call_count == 2

        clear_resp = client.post(f"/api/admin/events/{ev_id}/clear-index")
        assert clear_resp.status_code == 200
        assert fake_sync.upload_snapshot.call_count == 3

        del_resp = client.delete(f"/api/admin/events/{ev_id}")
        assert del_resp.status_code == 200
        assert fake_sync.upload_snapshot.call_count == 4

    # Lifespan shutdown also flushes a snapshot
    assert fake_sync.upload_snapshot.call_count == 5
