"""Tests for on-demand streamed ZIP downloads."""

from __future__ import annotations

import zipfile
from io import BytesIO

from app.zip_streamer import ZipStreamer
from tests.conftest import make_jpeg_bytes


def test_streamed_zip_contains_only_selected_photos_with_deduped_names(test_db, test_settings):
    event = test_db.create_event(slug="zip-test", title="ZIP Stream Test")
    img1 = make_jpeg_bytes(color=(10, 20, 30), size=(200, 200))
    img2 = make_jpeg_bytes(color=(40, 50, 60), size=(200, 200))
    payloads = {
        "https://cdn.example.com/1.jpg": img1,
        "https://cdn.example.com/2.jpg": img2,
    }

    id1 = test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="k1",
        filename="photo.jpg",
        source_url="https://cdn.example.com/1.jpg",
        thumbnail_webp=b"t1",
        width=200,
        height=200,
        faces=[],
    )
    id2 = test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="k2",
        filename="photo.jpg",  # duplicate filename should be cleanly deduplicated
        source_url="https://cdn.example.com/2.jpg",
        thumbnail_webp=b"t2",
        width=200,
        height=200,
        faces=[],
    )

    def fake_fetcher(photo, **_kwargs):
        return payloads[photo["source_url"]]

    streamer = ZipStreamer(test_db, test_settings, fetcher=fake_fetcher)
    selected = test_db.get_photos_for_download(event["id"], [id1, id2])
    raw_zip = b"".join(streamer.stream_photos_zip(event=event, photos=selected))

    with zipfile.ZipFile(BytesIO(raw_zip), "r") as zf:
        names = zf.namelist()
        assert names == ["photo.jpg", "photo_1.jpg"]
        assert zf.read("photo.jpg") == img1
        assert zf.read("photo_1.jpg") == img2


def test_streamed_zip_skips_failed_fetch_and_writes_error_report(test_db, test_settings):
    event = test_db.create_event(slug="zip-err-test", title="ZIP Error Test")
    good_img = make_jpeg_bytes(color=(15, 25, 35), size=(200, 200))

    id_ok = test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="ok",
        filename="good.jpg",
        source_url="https://cdn.example.com/good.jpg",
        thumbnail_webp=b"t1",
        width=200,
        height=200,
        faces=[],
    )
    id_fail = test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="fail",
        filename="missing.jpg",
        source_url="https://cdn.example.com/missing.jpg",
        thumbnail_webp=b"t2",
        width=200,
        height=200,
        faces=[],
    )

    def flaky_fetcher(photo, **_kwargs):
        if photo["id"] == id_fail:
            raise RuntimeError("404 Not Found")
        return good_img

    streamer = ZipStreamer(test_db, test_settings, fetcher=flaky_fetcher)
    selected = test_db.get_photos_for_download(event["id"], [id_ok, id_fail])
    raw_zip = b"".join(streamer.stream_photos_zip(event=event, photos=selected))

    with zipfile.ZipFile(BytesIO(raw_zip), "r") as zf:
        names = zf.namelist()
        assert "good.jpg" in names
        assert "missing.jpg" not in names
        assert "_download_errors.txt" in names
        assert zf.read("good.jpg") == good_img
        report = zf.read("_download_errors.txt").decode("utf-8")
        assert "missing.jpg" in report
        assert "404 Not Found" in report

