"""Tests for cookie-free event bundle export and import (Mac-to-cloud handoff)."""

from __future__ import annotations

import json
import zipfile
from io import BytesIO
from pathlib import Path

import numpy as np
from fastapi.testclient import TestClient

from app.bundle import BUNDLE_FORMAT, BUNDLE_VERSION
from app.config import Settings
from app.main import create_app
from tests.conftest import FakeFaceEngine, make_jpeg_bytes


def _make_source_app_and_export(tmp_path: Path) -> bytes:
    cfg = Settings(
        data_dir=tmp_path / "mac_data",
        frontend_dist=tmp_path / "no_dist",
        admin_password="mac-password",
        session_secret="mac-secret-key",
        insightface_model="buffalo_l",
        det_size=960,
    )
    app = create_app(cfg=cfg, face_engine=FakeFaceEngine())
    db = app.state.db

    ev = db.create_event(
        slug="ganesh-day-3",
        title="Ganesh Chaturthi Day 3",
        description="Sony camera photos",
        event_date="2026-09-16",
        ingestion_mode="playwright_sso",
        source_config={
            "folder_url": "https://example.sharepoint.com/folder",
            "session_id": 7,
            "access_token": "should-be-stripped",
            "cookie_jar": "secret-cookie",
        },
        min_confidence=0.5,
    )
    # Also save a real browser session that must NEVER appear in the export
    db.save_browser_session(
        label="Private BITSoM SSO",
        storage_state={"cookies": [{"name": "FedAuth", "value": "TOP_SECRET_VALUE"}]},
    )

    eng = app.state.face_engine
    alice_faces, _, _ = eng.extract_faces_from_bytes(make_jpeg_bytes((42, 80, 120)), 0.5)
    bob_faces, _, _ = eng.extract_faces_from_bytes(make_jpeg_bytes((90, 80, 120)), 0.5)
    alice_face = alice_faces[0]
    bob_face = bob_faces[0]

    db.save_indexed_photo(
        event_id=ev["id"],
        source_key="sp:DSC0001.JPG",
        filename="DSC0001.JPG",
        source_url="https://example.sharepoint.com/download/DSC0001.JPG",
        open_url="https://example.sharepoint.com/open/DSC0001.JPG",
        source_type="http",
        source_meta={
            "requires_session": True,
            "local_zip_path": "/Users/alice/private/photos.zip",
            "msal_access_token": "secret-token",
        },
        thumbnail_webp=b"RIFF\x10\x00\x00\x00WEBPVP8 alice",
        width=1600,
        height=1066,
        faces=[{"embedding": alice_face.embedding, "det_score": 0.91, "bbox": [10, 20, 100, 120]}],
    )
    db.save_indexed_photo(
        event_id=ev["id"],
        source_key="sp:DSC0002.JPG",
        filename="DSC0002.JPG",
        source_url="https://example.sharepoint.com/download/DSC0002.JPG",
        open_url="https://example.sharepoint.com/open/DSC0002.JPG",
        source_type="http",
        source_meta={"requires_session": False},
        thumbnail_webp=b"RIFF\x10\x00\x00\x00WEBPVP8 bob",
        width=1600,
        height=1066,
        faces=[{"embedding": bob_face.embedding, "det_score": 0.88, "bbox": [5, 10, 90, 110]}],
    )

    with TestClient(app) as client:
        # Unauthenticated export must be blocked
        assert client.get(f"/api/admin/events/{ev['id']}/export").status_code == 401

        assert client.post("/api/admin/login", json={"password": "mac-password"}).status_code == 200
        resp = client.get(f"/api/admin/events/{ev['id']}/export")
        assert resp.status_code == 200
        assert "application/zip" in resp.headers["content-type"]
        return resp.content


def _make_cloud_app(tmp_path: Path, *, model: str = "buffalo_l", search_only: bool = True):
    cfg = Settings(
        data_dir=tmp_path / f"cloud_{model}",
        frontend_dist=tmp_path / "no_dist",
        admin_password="cloud-password",
        session_secret="cloud-different-secret",
        insightface_model=model,
        det_size=640,
        search_only_mode=search_only,
    )
    return create_app(cfg=cfg, face_engine=FakeFaceEngine())


def test_export_strips_secrets_and_roundtrips_to_search_only_cloud(tmp_path: Path):
    bundle_bytes = _make_source_app_and_export(tmp_path)

    # Inspect raw zip contents to verify zero secrets leaked
    with zipfile.ZipFile(BytesIO(bundle_bytes), "r") as zf:
        raw_all = b"".join(zf.read(name) for name in zf.namelist())
        assert b"TOP_SECRET_VALUE" not in raw_all
        assert b"should-be-stripped" not in raw_all
        assert b"secret-cookie" not in raw_all
        assert b"secret-token" not in raw_all
        assert b"/Users/alice/private/photos.zip" not in raw_all

        manifest = json.loads(zf.read("manifest.json").decode("utf-8"))
        assert manifest["format"] == BUNDLE_FORMAT
        assert manifest["version"] == BUNDLE_VERSION
        assert manifest["insightface_model"] == "buffalo_l"
        assert "session_id" not in manifest["event"]["source_config"]
        assert manifest["event"]["source_config"]["folder_url"] == "https://example.sharepoint.com/folder"
        assert manifest["stats"] == {"photo_count": 2, "face_count": 2}

    cloud_app = _make_cloud_app(tmp_path, model="buffalo_l", search_only=True)
    with TestClient(cloud_app) as client:
        # Search-only flag surfaced
        assert client.get("/api/health").json()["search_only_mode"] is True

        # Import requires auth
        assert (
            client.post(
                "/api/admin/events/import",
                files={"file": ("bundle.zip", bundle_bytes, "application/zip")},
            ).status_code
            == 401
        )

        assert client.post("/api/admin/login", json={"password": "cloud-password"}).status_code == 200
        assert client.get("/api/admin/me").json()["search_only_mode"] is True

        # First import succeeds
        imp = client.post(
            "/api/admin/events/import",
            files={"file": ("ganesh-day-3.framefind.zip", bundle_bytes, "application/zip")},
        )
        assert imp.status_code == 201
        ev = imp.json()["event"]
        assert ev["slug"] == "ganesh-day-3"
        assert ev["photo_count"] == 2
        assert ev["face_count"] == 2
        original_event_id = ev["id"]

        # Duplicate slug without replace_existing -> 409
        dup = client.post(
            "/api/admin/events/import",
            files={"file": ("ganesh-day-3.framefind.zip", bundle_bytes, "application/zip")},
        )
        assert dup.status_code == 409

        # Replace existing keeps the same event ID
        rep = client.post(
            "/api/admin/events/import",
            data={"replace_existing": "true"},
            files={"file": ("ganesh-day-3.framefind.zip", bundle_bytes, "application/zip")},
        )
        assert rep.status_code == 201
        assert rep.json()["event"]["id"] == original_event_id

        # Slug override creates a second independent event
        ovr = client.post(
            "/api/admin/events/import",
            data={"slug_override": "ganesh-copy"},
            files={"file": ("ganesh-day-3.framefind.zip", bundle_bytes, "application/zip")},
        )
        assert ovr.status_code == 201
        assert ovr.json()["event"]["slug"] == "ganesh-copy"

        # No browser sessions were created on the cloud server
        assert client.get("/api/admin/sessions").json()["sessions"] == []

        # Attendee selfie search works accurately against imported embeddings
        search = client.post(
            "/api/events/ganesh-day-3/search",
            data={"threshold": "0.45"},
            files={"selfie": ("selfie.jpg", make_jpeg_bytes((42, 80, 120), size=(300, 300)), "image/jpeg")},
        )
        assert search.status_code == 200
        matches = search.json()["matches"]
        assert len(matches) == 1
        assert matches[0]["filename"] == "DSC0001.JPG"
        assert matches[0]["open_url"] == "https://example.sharepoint.com/open/DSC0001.JPG"

        # Thumbnail returns the imported WebP bytes
        thumb = client.get(matches[0]["thumbnail_url"])
        assert thumb.status_code == 200
        assert thumb.headers["content-type"] == "image/webp"
        assert b"alice" in thumb.content


def test_import_rejects_model_mismatch(tmp_path: Path):
    bundle_bytes = _make_source_app_and_export(tmp_path)
    small_model_app = _make_cloud_app(tmp_path, model="buffalo_s", search_only=True)
    with TestClient(small_model_app) as client:
        assert client.post("/api/admin/login", json={"password": "cloud-password"}).status_code == 200
        resp = client.post(
            "/api/admin/events/import",
            files={"file": ("bundle.zip", bundle_bytes, "application/zip")},
        )
        assert resp.status_code == 400
        assert "buffalo_l" in resp.json()["detail"]
        assert "buffalo_s" in resp.json()["detail"]


def test_import_rejects_unsafe_and_corrupt_bundles(tmp_path: Path):
    cloud_app = _make_cloud_app(tmp_path, model="buffalo_l")
    with TestClient(cloud_app) as client:
        assert client.post("/api/admin/login", json={"password": "cloud-password"}).status_code == 200

        # Non-zip payload
        r1 = client.post(
            "/api/admin/events/import",
            files={"file": ("bad.zip", b"not a zip file", "application/zip")},
        )
        assert r1.status_code == 400

        # Path traversal thumb_file
        buf = BytesIO()
        vec = np.ones((1, 512), dtype="<f4")
        with zipfile.ZipFile(buf, "w") as zf:
            zf.writestr(
                "manifest.json",
                json.dumps(
                    {
                        "format": BUNDLE_FORMAT,
                        "version": BUNDLE_VERSION,
                        "insightface_model": "buffalo_l",
                        "event": {"slug": "evil-slug", "title": "Evil"},
                    }
                ),
            )
            zf.writestr("embeddings.bin", vec.tobytes())
            zf.writestr(
                "photos.jsonl",
                json.dumps(
                    {
                        "source_key": "k1",
                        "filename": "a.jpg",
                        "thumb_file": "../etc/passwd",
                        "faces": [{"embedding_index": 0, "det_score": 0.9}],
                    }
                ),
            )
        r2 = client.post(
            "/api/admin/events/import",
            files={"file": ("evil.zip", buf.getvalue(), "application/zip")},
        )
        assert r2.status_code == 400
        assert "Unsafe thumbnail" in r2.json()["detail"]

        # NaN embedding
        bad_buf = BytesIO()
        nan_vec = np.full((1, 512), np.nan, dtype="<f4")
        with zipfile.ZipFile(bad_buf, "w") as zf:
            zf.writestr(
                "manifest.json",
                json.dumps(
                    {
                        "format": BUNDLE_FORMAT,
                        "version": BUNDLE_VERSION,
                        "insightface_model": "buffalo_l",
                        "event": {"slug": "nan-slug", "title": "NaN"},
                    }
                ),
            )
            zf.writestr("embeddings.bin", nan_vec.tobytes())
            zf.writestr(
                "photos.jsonl",
                json.dumps(
                    {
                        "source_key": "k1",
                        "filename": "a.jpg",
                        "faces": [{"embedding_index": 0, "det_score": 0.9}],
                    }
                ),
            )
        r3 = client.post(
            "/api/admin/events/import",
            files={"file": ("nan.zip", bad_buf.getvalue(), "application/zip")},
        )
        assert r3.status_code == 400
        assert "NaN" in r3.json()["detail"]


def test_chunked_bundle_import_roundtrip(tmp_path: Path):
    bundle_bytes = _make_source_app_and_export(tmp_path)
    cloud_app = _make_cloud_app(tmp_path)

    with TestClient(cloud_app) as client:
        # Unauthenticated init must be blocked
        assert client.post("/api/admin/events/import/init", json={"total_size": len(bundle_bytes)}).status_code == 401

        assert client.post("/api/admin/login", json={"password": "cloud-password"}).status_code == 200

        init_res = client.post("/api/admin/events/import/init", json={"total_size": len(bundle_bytes)})
        assert init_res.status_code == 200
        upload_id = init_res.json()["upload_id"]

        # Split bundle into 3 tiny chunks and upload sequentially
        part_len = max(1, (len(bundle_bytes) + 2) // 3)
        parts = [bundle_bytes[i : i + part_len] for i in range(0, len(bundle_bytes), part_len)]
        for idx, chunk in enumerate(parts):
            put_res = client.put(
                f"/api/admin/events/import/{upload_id}/chunk",
                params={"index": idx},
                content=chunk,
                headers={"Content-Type": "application/octet-stream"},
            )
            assert put_res.status_code == 200
            assert put_res.json()["bytes"] == len(chunk)

        complete_res = client.post(
            f"/api/admin/events/import/{upload_id}/complete",
            json={
                "total_chunks": len(parts),
                "slug_override": "ganesh-chunked",
                "replace_existing": False,
            },
        )
        assert complete_res.status_code == 201
        ev = complete_res.json()["event"]
        assert ev["slug"] == "ganesh-chunked"
        assert ev["photo_count"] == 2
        assert ev["face_count"] == 2


def test_export_all_and_import_all_workspace_bundle(tmp_path: Path):
    src_cfg = Settings(
        data_dir=tmp_path / "ws_mac",
        frontend_dist=tmp_path / "no_dist",
        admin_password="mac-password",
        session_secret="mac-secret",
        insightface_model="buffalo_l",
    )
    src_app = create_app(cfg=src_cfg, face_engine=FakeFaceEngine())
    db = src_app.state.db
    eng = src_app.state.face_engine
    f1, _, _ = eng.extract_faces_from_bytes(make_jpeg_bytes((42, 80, 120)), 0.5)
    f2, _, _ = eng.extract_faces_from_bytes(make_jpeg_bytes((90, 80, 120)), 0.5)

    ev1 = db.create_event(slug="filmy-shaam", title="Filmy Shaam", emoji="🎬", ingestion_mode="playwright_sso")
    ev2 = db.create_event(slug="open-mic", title="Open Mic", emoji="🎤", ingestion_mode="playwright_sso")
    db.save_indexed_photo(
        event_id=ev1["id"],
        source_key="k1",
        filename="a.jpg",
        source_url="https://bitsom-my.sharepoint.com/a.jpg",
        open_url="https://bitsom-my.sharepoint.com/a.jpg",
        source_type="http",
        source_meta={},
        thumbnail_webp=b"RIFF\x10\x00\x00\x00WEBPVP8 a",
        width=800,
        height=600,
        faces=[{"embedding": f1[0].embedding, "det_score": 0.9, "bbox": [1, 2, 3, 4]}],
    )
    db.save_indexed_photo(
        event_id=ev2["id"],
        source_key="k2",
        filename="b.jpg",
        source_url="https://bitsom-my.sharepoint.com/b.jpg",
        open_url="https://bitsom-my.sharepoint.com/b.jpg",
        source_type="http",
        source_meta={},
        thumbnail_webp=b"RIFF\x10\x00\x00\x00WEBPVP8 b",
        width=800,
        height=600,
        faces=[{"embedding": f2[0].embedding, "det_score": 0.88, "bbox": [1, 2, 3, 4]}],
    )

    with TestClient(src_app) as mac_client:
        assert mac_client.post("/api/admin/login", json={"password": "mac-password"}).status_code == 200
        exp_res = mac_client.get("/api/admin/events/export-all")
        assert exp_res.status_code == 200
        all_zip = exp_res.content

    cloud_app = _make_cloud_app(tmp_path)
    with TestClient(cloud_app) as cloud_client:
        assert cloud_client.post("/api/admin/login", json={"password": "cloud-password"}).status_code == 200
        imp = cloud_client.post(
            "/api/admin/events/import",
            data={"replace_existing": "true"},
            files={"file": ("youfinder-all-events.framefind-all.zip", all_zip, "application/zip")},
        )
        assert imp.status_code == 201
        body = imp.json()
        assert body["imported_count"] == 2
        slugs = {e["slug"] for e in body["events"]}
        assert slugs == {"filmy-shaam", "open-mic"}
        by_slug = {e["slug"]: e for e in body["events"]}
        assert by_slug["filmy-shaam"]["emoji"] == "🎬"
        assert by_slug["open-mic"]["emoji"] == "🎤"
        assert by_slug["filmy-shaam"]["photo_count"] == 1
        assert by_slug["open-mic"]["photo_count"] == 1
