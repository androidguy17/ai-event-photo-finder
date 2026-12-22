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
