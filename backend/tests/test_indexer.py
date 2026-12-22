"""Tests for zero-bloat stream-and-delete indexing, resumability, thumbnails, and error skipping."""

from __future__ import annotations

from app.indexer import PhotoIndexer, make_webp_thumbnail
from app.ingestion.base import PhotoCandidate
from tests.conftest import FakeFaceEngine, make_jpeg_bytes


def test_stream_and_delete_indexing_and_thumbnails(test_db, test_settings, fake_engine):
    event = test_db.create_event(slug="grad-2026", title="Graduation 2026")
    job = test_db.create_job(event["id"])
    indexer = PhotoIndexer(test_db, fake_engine, test_settings)

    img_a = make_jpeg_bytes(color=(10, 40, 80), size=(1600, 1200))
    img_b = make_jpeg_bytes(color=(25, 90, 150), size=(1200, 1600))
    corrupt = b"not-a-valid-image-payload"

    candidates = [
        PhotoCandidate(
            source_key="sp:/folder/a.jpg",
            filename="a.jpg",
            download_url="https://example.com/a.jpg",
            fetcher=lambda: img_a,
        ),
        PhotoCandidate(
            source_key="sp:/folder/b.jpg",
            filename="b.jpg",
            download_url="https://example.com/b.jpg",
            fetcher=lambda: img_b,
        ),
        PhotoCandidate(
            source_key="sp:/folder/broken.jpg",
            filename="broken.jpg",
            download_url="https://example.com/broken.jpg",
            fetcher=lambda: corrupt,
        ),
    ]

    result = indexer.index_candidates_sync(
        event_id=event["id"],
        job_id=job["id"],
        candidates=candidates,
        min_confidence=0.5,
        resume=True,
    )

    assert result["status"] == "completed"
    assert result["total_items"] == 3
    assert result["indexed_items"] == 2
    assert result["error_items"] == 1
    assert result["faces_found"] == 2

    # Ensure thumbnails are small WebP blobs (~320px max width).
    photos = test_db.list_event_photos(event["id"])
    indexed_photos = [p for p in photos if p["status"] == "indexed"]
    assert len(indexed_photos) == 2
    for p in indexed_photos:
        thumb = test_db.get_photo_thumbnail("grad-2026", p["id"])
        assert thumb is not None
        assert thumb[:4] == b"RIFF" and thumb[8:12] == b"WEBP"
        assert len(thumb) < 32 * 1024

    # Re-run with resume=True -> already-indexed items must be skipped!
    job2 = test_db.create_job(event["id"])
    calls_before = fake_engine.call_count
    resumed = indexer.index_candidates_sync(
        event_id=event["id"],
        job_id=job2["id"],
        candidates=candidates[:2],
        min_confidence=0.5,
        resume=True,
    )
    assert resumed["skipped_items"] == 2
    assert resumed["indexed_items"] == 0
    assert fake_engine.call_count == calls_before


def test_make_webp_thumbnail_resizes_large_image():
    large_jpeg = make_jpeg_bytes(color=(100, 140, 180), size=(2400, 1600))
    thumb, orig_w, orig_h = make_webp_thumbnail(large_jpeg, max_width=320, quality=75)
    assert (orig_w, orig_h) == (2400, 1600)
    assert len(thumb) < 25 * 1024
