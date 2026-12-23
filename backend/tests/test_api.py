"""End-to-end FastAPI route tests covering admin auth, multi-event CRUD, zip upload indexing, and search."""

from __future__ import annotations

import time
import zipfile
from io import BytesIO

from fastapi.testclient import TestClient

from tests.conftest import make_jpeg_bytes


def test_admin_auth_and_multi_event_flow(test_app):
    with TestClient(test_app) as client:
        # Health check is public
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        # Protected admin endpoints require auth
        assert client.get("/api/admin/events").status_code == 401

        # Wrong password rejected
        assert client.post("/api/admin/login", json={"password": "wrong"}).status_code == 401

        # Correct password issues HttpOnly session cookie
        login = client.post("/api/admin/login", json={"password": "test-secret-password"})
        assert login.status_code == 200
        assert login.json()["authenticated"] is True

        # Create an event
        created = client.post(
            "/api/admin/events",
            json={
                "slug": "annual-day-2026",
                "title": "Annual Day 2026",
                "description": "Main auditorium photos",
                "event_date": "2026-04-02",
                "ingestion_mode": "zip_source",
                "min_confidence": 0.5,
            },
        )
        assert created.status_code == 201
        event_id = created.json()["id"]

        # Import encrypted browser session (Cookie-Editor format)
        imp = client.post(
            "/api/admin/sessions/import",
            json={
                "label": "College M365",
                "account_hint": "media@college.edu",
                "storage_state_json": '[{"name":"FedAuth","value":"abc","domain":".sharepoint.com"}]',
            },
        )
        assert imp.status_code == 201
        assert imp.json()["session"]["cookie_count"] == 1

        # Build a small zip archive in memory with 2 faces (identities 42 and 90)
        zip_buf = BytesIO()
        with zipfile.ZipFile(zip_buf, "w") as zf:
            zf.writestr("day1/alice.jpg", make_jpeg_bytes(color=(42, 80, 120), size=(600, 400)))
            zf.writestr("day1/bob.jpg", make_jpeg_bytes(color=(90, 80, 120), size=(600, 400)))
        zip_buf.seek(0)

        upload = client.post(
            f"/api/admin/events/{event_id}/index-zip",
            data={"resume": "true", "min_confidence": "0.5", "keep_for_download": "true"},
            files={"file": ("event.zip", zip_buf.getvalue(), "application/zip")},
        )
        assert upload.status_code == 200
        job_id = upload.json()["job"]["id"]

        # Wait briefly for background task to complete indexing
        final_job = None
        for _ in range(40):
            jobs = client.get(f"/api/admin/events/{event_id}/jobs").json()["jobs"]
            current = next(j for j in jobs if j["id"] == job_id)
            if current["status"] in {"completed", "failed"}:
                final_job = current
                break
            time.sleep(0.1)

        assert final_job is not None
        assert final_job["status"] == "completed"
        assert final_job["indexed_items"] == 2
        assert final_job["faces_found"] == 2

        # Attendee searches with Alice's selfie (color seed 42)
        search = client.post(
            "/api/events/annual-day-2026/search",
            data={"threshold": "0.45"},
            files={"selfie": ("selfie.jpg", make_jpeg_bytes(color=(42, 80, 120), size=(300, 300)), "image/jpeg")},
        )
        assert search.status_code == 200
        matches = search.json()["matches"]
        assert len(matches) == 1
        assert matches[0]["filename"] == "alice.jpg"

        # Thumbnail endpoint returns valid WebP
        thumb = client.get(matches[0]["thumbnail_url"])
        assert thumb.status_code == 200
        assert thumb.headers["content-type"] == "image/webp"

        # Attendee downloads matched photo as streamed ZIP
        dl = client.post(
            "/api/events/annual-day-2026/download",
            json={"photo_ids": [matches[0]["photo_id"]]},
        )
        assert dl.status_code == 200
        assert "application/zip" in dl.headers["content-type"]
        with zipfile.ZipFile(BytesIO(dl.content), "r") as zf:
            assert zf.namelist() == ["alice.jpg"]


def test_public_event_metadata_presets_and_max_selfies(test_app):
    test_app.state.db.create_event(slug="carnival-2026", title="Carnival 2026")
    with TestClient(test_app) as client:
        resp = client.get("/api/events/carnival-2026")
        assert resp.status_code == 200
        body = resp.json()
        assert body["default_threshold"] == 0.40
        assert body["max_selfies"] == 3
        assert body["presets"] == [
            {"id": "strict", "label": "Strict", "threshold": 0.50, "description": "Only very close matches"},
            {"id": "balanced", "label": "Balanced", "threshold": 0.40, "description": "Best mix — recommended"},
            {"id": "broad", "label": "Broad", "threshold": 0.32, "description": "More angles & candid shots"},
        ]


def test_multi_selfie_search_endpoint_contract_and_limits(test_app, test_settings, monkeypatch):
    import asyncio

    db = test_app.state.db
    ev = db.create_event(slug="search-multi", title="Search Multi")
    alice_img = make_jpeg_bytes(color=(42, 80, 120), size=(300, 300))
    no_face_img = make_jpeg_bytes(color=(255, 0, 0), size=(300, 300))

    # Index Alice photo via FakeFaceEngine
    faces, w, h = test_app.state.face_engine.extract_faces_from_bytes(alice_img)
    db.save_indexed_photo(
        event_id=ev["id"],
        source_key="alice-1",
        filename="alice_1.jpg",
        source_url="https://example.com/alice_1.jpg",
        thumbnail_webp=b"RIFFtestWEBP",
        width=w,
        height=h,
        faces=[{"embedding": faces[0].embedding, "det_score": faces[0].det_score, "bbox": faces[0].bbox}],
    )

    to_thread_calls: list[str] = []
    real_to_thread = asyncio.to_thread

    async def spy_to_thread(func, /, *args, **kwargs):
        to_thread_calls.append(getattr(func, "__name__", str(func)))
        return await real_to_thread(func, *args, **kwargs)

    monkeypatch.setattr("app.main.asyncio.to_thread", spy_to_thread)

    with TestClient(test_app) as client:
        # 0 selfies -> 400
        assert client.post("/api/events/search-multi/search").status_code == 400

        # >3 selfies -> 400
        four_files = [("selfies", (f"s{i}.jpg", alice_img, "image/jpeg")) for i in range(4)]
        resp_4 = client.post("/api/events/search-multi/search", files=four_files)
        assert resp_4.status_code == 400

        # All no-face selfies -> 422
        resp_nf = client.post(
            "/api/events/search-multi/search",
            files=[("selfies", ("blank.jpg", no_face_img, "image/jpeg"))],
        )
        assert resp_nf.status_code == 422

        # 2 valid selfies via repeated `selfies` field; omitted threshold defaults to 0.40
        two_files = [
            ("selfies", ("s1.jpg", alice_img, "image/jpeg")),
            ("selfies", ("s2.jpg", alice_img, "image/jpeg")),
        ]
        resp_2 = client.post("/api/events/search-multi/search", files=two_files)
        assert resp_2.status_code == 200
        body = resp_2.json()
        assert body["event_slug"] == "search-multi"
        assert body["threshold"] == 0.40
        assert body["selfie_count"] == 2
        assert body["selfies_used"] == 2
        assert body["selfie_faces_detected"] == 2
        assert body["multi_face_detected"] is False
        assert body["reference_warnings"] == []
        assert body["match_count"] == 1
        assert "match_selfies_bytes" in to_thread_calls

        # 3 selfies succeed
        three_files = [("selfies", (f"s{i}.jpg", alice_img, "image/jpeg")) for i in range(3)]
        resp_3 = client.post("/api/events/search-multi/search", files=three_files)
        assert resp_3.status_code == 200
        assert resp_3.json()["selfie_count"] == 3

        # Legacy single `selfie` alias works
        resp_legacy = client.post(
            "/api/events/search-multi/search",
            files={"selfie": ("legacy.jpg", alice_img, "image/jpeg")},
        )
        assert resp_legacy.status_code == 200
        assert resp_legacy.json()["selfie_count"] == 1

        # Threshold clamping
        resp_low = client.post(
            "/api/events/search-multi/search",
            data={"threshold": "0.01"},
            files={"selfie": ("s.jpg", alice_img, "image/jpeg")},
        )
        assert resp_low.status_code == 200
        assert resp_low.json()["threshold"] == 0.15

        # Oversized selfie -> 413
        test_settings.max_selfie_upload_mb = 1
        big_bytes = b"x" * (1024 * 1024 + 10)
        resp_big = client.post(
            "/api/events/search-multi/search",
            files={"selfie": ("big.jpg", big_bytes, "image/jpeg")},
        )
        assert resp_big.status_code == 413


def test_index_zip_uses_event_min_confidence_when_omitted(test_app, monkeypatch):
    captured: list[float] = []
    indexer = test_app.state.indexer
    real_start = indexer.start_event_index_job

    def spy_start(**kwargs):
        captured.append(kwargs["min_confidence"])
        return {"id": 999, "status": "completed"}

    monkeypatch.setattr(indexer, "start_event_index_job", spy_start)
    with TestClient(test_app) as client:
        assert client.post("/api/admin/login", json={"password": "test-secret-password"}).status_code == 200
        ev = client.post(
            "/api/admin/events",
            json={
                "slug": "conf-event",
                "title": "Conf Event",
                "ingestion_mode": "zip_source",
                "min_confidence": 0.73,
            },
        ).json()
        resp = client.post(
            f"/api/admin/events/{ev['id']}/index-zip",
            files={"file": ("empty.zip", b"PK\x05\x06" + b"\x00" * 18, "application/zip")},
        )
        assert resp.status_code == 200
        assert captured == [0.73]
    monkeypatch.setattr(indexer, "start_event_index_job", real_start)


def test_thumbnail_endpoint_filters_only_indexed_photos(test_app):
    db = test_app.state.db
    ev = db.create_event(slug="thumb-status", title="Thumb Status")
    with db.connect() as conn:
        cur = conn.execute(
            """
            INSERT INTO photos (event_id, source_key, filename, source_url, status, thumbnail_webp, indexed_at)
            VALUES (?, ?, ?, ?, ?, ?, ?)
            """,
            (
                ev["id"],
                "err-1",
                "bad.jpg",
                "https://example.com/bad.jpg",
                "error",
                b"RIFFbadWEBP",
                "2026-12-22T00:00:00+00:00",
            ),
        )
        bad_id = int(cur.lastrowid)

    good_id = db.save_indexed_photo(
        event_id=ev["id"],
        source_key="ok-1",
        filename="good.jpg",
        source_url="https://example.com/good.jpg",
        thumbnail_webp=b"RIFFgoodWEBP",
        width=100,
        height=100,
        faces=[],
    )

    assert db.get_photo_thumbnail("thumb-status", bad_id) is None
    assert db.get_photo_thumbnail("thumb-status", good_id) == b"RIFFgoodWEBP"
    with TestClient(test_app) as client:
        assert client.get(f"/api/events/thumb-status/photos/{bad_id}/thumb").status_code == 404
        ok_resp = client.get(f"/api/events/thumb-status/photos/{good_id}/thumb")
        assert ok_resp.status_code == 200
        assert ok_resp.content == b"RIFFgoodWEBP"


def test_spa_traversal_and_cors_hardening(tmp_path):
    from app.config import Settings
    from app.main import create_app
    from tests.conftest import FakeFaceEngine

    dist = tmp_path / "dist"
    dist.mkdir()
    (dist / "index.html").write_text("<html>spa-index</html>", encoding="utf-8")
    (dist / "app.js").write_text("console.log('ok')", encoding="utf-8")

    # Sibling directory sharing prefix with dist_dir (classic startswith bypass!)
    sibling = tmp_path / "dist_secret"
    sibling.mkdir()
    (sibling / "secret.txt").write_text("TOP-SECRET", encoding="utf-8")

    cfg_wildcard = Settings(
        data_dir=tmp_path / "data1",
        frontend_dist=dist,
        admin_password="pw",
        session_secret="sec-1",
        cors_origins=["*"],
    )
    app_wild = create_app(cfg=cfg_wildcard, face_engine=FakeFaceEngine())
    with TestClient(app_wild) as client:
        # Normal static file works
        ok = client.get("/app.js")
        assert ok.status_code == 200
        assert "console.log('ok')" in ok.text

        # Traversal to sibling prefix falls back to index.html, never leaks TOP-SECRET
        trav = client.get("/..%2Fdist_secret%2Fsecret.txt")
        assert trav.status_code == 200
        assert "TOP-SECRET" not in trav.text
        assert "spa-index" in trav.text

        # Wildcard CORS must NOT emit allow-credentials: true
        cors_resp = client.get("/api/health", headers={"Origin": "https://evil.example"})
        assert cors_resp.headers.get("access-control-allow-credentials") != "true"

    # Explicit CORS origin keeps allow-credentials: true
    cfg_explicit = Settings(
        data_dir=tmp_path / "data2",
        frontend_dist=dist,
        admin_password="pw",
        session_secret="sec-2",
        cors_origins=["https://photos.example.org"],
    )
    app_exp = create_app(cfg=cfg_explicit, face_engine=FakeFaceEngine())
    with TestClient(app_exp) as client:
        cors_ok = client.get("/api/health", headers={"Origin": "https://photos.example.org"})
        assert cors_ok.headers.get("access-control-allow-origin") == "https://photos.example.org"
        assert cors_ok.headers.get("access-control-allow-credentials") == "true"

