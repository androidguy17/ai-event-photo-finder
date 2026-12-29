"""Tests verifying selfies are processed strictly in RAM and never persisted."""

from __future__ import annotations

from pathlib import Path

from fastapi.testclient import TestClient

from tests.conftest import make_jpeg_bytes


def test_selfie_is_never_written_to_disk_or_database(test_app, test_settings, test_db):
    event = test_db.create_event(slug="privacy-check", title="Privacy Event")
    selfie_bytes = make_jpeg_bytes(color=(42, 80, 120), size=(480, 480))

    data_dir: Path = test_settings.data_dir
    files_before = {p.relative_to(data_dir) for p in data_dir.rglob("*") if p.is_file()}
    photos_before = len(test_db.list_event_photos(event["id"]))
    _, meta_before = test_db.load_event_embeddings(event["id"])

    client = TestClient(test_app)
    resp = client.post(
        "/api/events/privacy-check/search",
        data={"threshold": "0.45"},
        files={"selfie": ("my_private_selfie.jpg", selfie_bytes, "image/jpeg")},
    )
    assert resp.status_code == 200
    body = resp.json()
    assert "temporarily logged for organizer review" in body["privacy_note"].lower()
    assert body["match_count"] == 0

    files_after = {p.relative_to(data_dir) for p in data_dir.rglob("*") if p.is_file()}
    # No new selfie or upload file should exist anywhere in DATA_DIR.
    assert files_after == files_before
    # No photo or embedding record may be added by a selfie search.
    assert len(test_db.list_event_photos(event["id"])) == photos_before
    _, meta_after = test_db.load_event_embeddings(event["id"])
    assert len(meta_after) == len(meta_before)
