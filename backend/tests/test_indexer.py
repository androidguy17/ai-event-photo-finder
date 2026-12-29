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


def test_preview_url_used_when_high_res_and_falls_back_when_small_or_html(
    test_db, test_settings, fake_engine, monkeypatch
):
    """High-res preview skips full-res download; small/HTML/error previews fall back safely."""
    import httpx

    event = test_db.create_event(slug="preview-test", title="Preview Test")
    job = test_db.create_job(event["id"])
    indexer = PhotoIndexer(test_db, fake_engine, test_settings)

    high_res_preview = make_jpeg_bytes(color=(30, 60, 90), size=(1600, 1200))
    tiny_preview = make_jpeg_bytes(color=(30, 60, 90), size=(400, 300))
    full_res_original = make_jpeg_bytes(color=(50, 100, 150), size=(2400, 1600))

    requested_urls: list[str] = []

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        requested_urls.append(url)
        if url == "https://sp.test/preview/good.jpg":
            return httpx.Response(200, content=high_res_preview, headers={"content-type": "image/jpeg"})
        if url == "https://sp.test/preview/tiny.jpg":
            return httpx.Response(200, content=tiny_preview, headers={"content-type": "image/jpeg"})
        if url == "https://sp.test/preview/html.jpg":
            return httpx.Response(200, content=b"<html>Sign in</html>", headers={"content-type": "text/html"})
        if url.startswith("https://sp.test/full/"):
            return httpx.Response(200, content=full_res_original, headers={"content-type": "image/jpeg"})
        return httpx.Response(404)

    transport = httpx.MockTransport(handler)
    real_client = httpx.Client

    def patched_client(*args, **kwargs):
        kwargs["transport"] = transport
        return real_client(*args, **kwargs)

    monkeypatch.setattr(httpx, "Client", patched_client)

    candidates = [
        PhotoCandidate(
            source_key="sp:/good.jpg",
            filename="good.jpg",
            download_url="https://sp.test/full/good.jpg",
            open_url="https://sp.test/open/good.jpg",
            preview_url="https://sp.test/preview/good.jpg",
            size_bytes=8_000_000,
        ),
        PhotoCandidate(
            source_key="sp:/tiny.jpg",
            filename="tiny.jpg",
            download_url="https://sp.test/full/tiny.jpg",
            open_url="https://sp.test/open/tiny.jpg",
            preview_url="https://sp.test/preview/tiny.jpg",
            size_bytes=8_000_000,
        ),
        PhotoCandidate(
            source_key="sp:/html.jpg",
            filename="html.jpg",
            download_url="https://sp.test/full/html.jpg",
            open_url="https://sp.test/open/html.jpg",
            preview_url="https://sp.test/preview/html.jpg",
            size_bytes=8_000_000,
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
    assert result["indexed_items"] == 3
    assert result["error_items"] == 0

    # Good preview must NOT have fetched the 8MB full-res file.
    assert "https://sp.test/preview/good.jpg" in requested_urls
    assert "https://sp.test/full/good.jpg" not in requested_urls

    # Tiny preview and HTML login page MUST have fallen back to full-res originals.
    assert "https://sp.test/full/tiny.jpg" in requested_urls
    assert "https://sp.test/full/html.jpg" in requested_urls

    # Full-res download_url must still be stored in DB for all 3 photos.
    photos = {p["filename"]: p for p in test_db.list_event_photos(event["id"])}
    assert photos["good.jpg"]["source_url"] == "https://sp.test/full/good.jpg"
    assert photos["tiny.jpg"]["source_url"] == "https://sp.test/full/tiny.jpg"
    assert photos["html.jpg"]["source_url"] == "https://sp.test/full/html.jpg"
