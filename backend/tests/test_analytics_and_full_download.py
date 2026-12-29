"""Tests for visitor/event analytics, full-res photo downloads, and SharePoint HTML guard."""

from __future__ import annotations

import io
import zipfile

from fastapi.testclient import TestClient

from app.main import create_app
from app.zip_streamer import ZipStreamer, detect_image_media_type
from tests.conftest import make_jpeg_bytes


def test_detect_image_media_type_rejects_html_login_pages():
    html = b"<!DOCTYPE html><html><head><title>Sign in to Microsoft</title></head></html>"
    assert detect_image_media_type(html, "text/html") is None
    assert detect_image_media_type(html, "image/jpeg") is None
    assert detect_image_media_type(b"<html>login</html>", "") is None

    jpeg = make_jpeg_bytes(color=(10, 20, 30), size=(64, 64))
    assert detect_image_media_type(jpeg, "application/octet-stream") == "image/jpeg"


def test_full_res_download_and_sso_html_guard(test_settings, fake_engine):
    sample_jpeg = make_jpeg_bytes(color=(120, 40, 200), size=(320, 240))
    login_html = b"<!DOCTYPE html><html><body>Sign in with BITSoM Microsoft</body></html>"

    def fake_fetcher(photo, *, cookies=None, timeout=60.0, remote_zip_cache=None):
        if "protected" in photo["source_url"]:
            return login_html
        return sample_jpeg

    bootstrap_app = create_app(cfg=test_settings, face_engine=fake_engine)
    streamer = ZipStreamer(bootstrap_app.state.db, test_settings, fetcher=fake_fetcher)
    app = create_app(cfg=test_settings, face_engine=fake_engine, zip_streamer=streamer)
    db = app.state.db

    event = db.create_event(slug="bitsom-gala", title="BITSoM Gala")
    ok_photo_id = db.save_indexed_photo(
        event_id=event["id"],
        source_key="ok_1",
        filename="DSC_0001.jpg",
        source_url="mock://ok/DSC_0001.jpg",
        open_url="https://example.com/open/1",
        source_type="http",
        thumbnail_webp=b"thumb",
        width=320,
        height=240,
        faces=[],
    )
    sso_photo_id = db.save_indexed_photo(
        event_id=event["id"],
        source_key="sso_1",
        filename="DSC_0002.jpg",
        source_url="mock://protected/DSC_0002.jpg",
        open_url="https://bitsom.sharepoint.com/photo/2",
        source_type="http",
        thumbnail_webp=b"thumb",
        width=320,
        height=240,
        faces=[],
    )

    client = TestClient(app)

    # Valid full-res download succeeds and records analytics
    r_ok = client.get(f"/api/events/bitsom-gala/photos/{ok_photo_id}/full")
    assert r_ok.status_code == 200
    assert r_ok.headers["content-type"] == "image/jpeg"
    assert 'attachment; filename="DSC_0001.jpg"' in r_ok.headers.get("content-disposition", "")
    assert r_ok.content == sample_jpeg

    # HTML login page on 200 OK is rejected with 403 requires_sso
    r_sso = client.get(f"/api/events/bitsom-gala/photos/{sso_photo_id}/full")
    assert r_sso.status_code == 403
    body = r_sso.json()
    assert body["code"] == "requires_sso"
    assert body["open_url"] == "https://bitsom.sharepoint.com/photo/2"

    # ZIP streamer skips HTML login page and records _download_errors.txt instead of fake .jpg
    r_zip = client.post(
        "/api/events/bitsom-gala/download",
        json={"photo_ids": [ok_photo_id, sso_photo_id]},
    )
    assert r_zip.status_code == 200
    with zipfile.ZipFile(io.BytesIO(r_zip.content), "r") as zf:
        names = set(zf.namelist())
        assert "DSC_0001.jpg" in names
        assert "DSC_0002.jpg" not in names
        assert "_download_errors.txt" in names
        err_text = zf.read("_download_errors.txt").decode("utf-8")
        assert "DSC_0002.jpg" in err_text


def test_analytics_tracks_visits_unique_devices_searches_and_downloads(
    test_app, test_db, test_settings
):
    event = test_db.create_event(slug="bitsom-convocation", title="Convocation")
    photo_id = test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="p1",
        filename="CONV_01.jpg",
        source_url="mock://p1.jpg",
        open_url="https://bitsom.sharepoint.com/p1",
        source_type="http",
        thumbnail_webp=b"thumb",
        width=640,
        height=480,
        faces=[],
    )
    selfie = make_jpeg_bytes(color=(180, 90, 40), size=(300, 300))

    client = TestClient(test_app)
    login = client.post("/api/admin/login", json={"password": test_settings.admin_password})
    assert login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {login.json()['token']}"}
    client.cookies.clear()

    mobile_ua = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) Mobile/15E148"
    desktop_ua = "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36"

    # Visitor 1 (mobile): 2 page views, 1 search, 1 gallery save, 1 open_original
    assert client.post(
        "/api/events/bitsom-convocation/track",
        json={"event_type": "page_view"},
        headers={"User-Agent": mobile_ua, "X-Forwarded-For": "10.0.0.1"},
    ).status_code == 200
    assert client.post(
        "/api/events/bitsom-convocation/track",
        json={"event_type": "page_view"},
        headers={"User-Agent": mobile_ua, "X-Forwarded-For": "10.0.0.1"},
    ).status_code == 200
    assert client.post(
        "/api/events/bitsom-convocation/search",
        data={"threshold": "0.40"},
        files={"selfie": ("s.jpg", selfie, "image/jpeg")},
        headers={"User-Agent": mobile_ua, "X-Forwarded-For": "10.0.0.1"},
    ).status_code == 200
    assert client.post(
        "/api/events/bitsom-convocation/track",
        json={"event_type": "gallery_save", "photo_count": 3},
        headers={"User-Agent": mobile_ua, "X-Forwarded-For": "10.0.0.1"},
    ).status_code == 200
    assert client.post(
        "/api/events/bitsom-convocation/track",
        json={"event_type": "open_original", "photo_id": photo_id},
        headers={"User-Agent": mobile_ua, "X-Forwarded-For": "10.0.0.1"},
    ).status_code == 200

    # Visitor 2 (desktop): 1 page view
    assert client.post(
        "/api/events/bitsom-convocation/track",
        json={"event_type": "page_view"},
        headers={"User-Agent": desktop_ua, "X-Forwarded-For": "10.0.0.2"},
    ).status_code == 200

    # Unauthenticated cannot access analytics
    assert client.get(f"/api/admin/events/{event['id']}/analytics").status_code == 401

    resp = client.get(
        f"/api/admin/events/{event['id']}/analytics?days=14",
        headers=admin_headers,
    )
    assert resp.status_code == 200
    data = resp.json()
    assert data["total_visits"] == 3
    assert data["unique_visitors"] == 2
    assert data["total_searches"] == 1
    assert data["gallery_saves"] == 1
    assert data["open_originals"] == 1
    assert data["total_downloads"] == 1
    assert data["device_breakdown"]["mobile"] == 3
    assert data["device_breakdown"]["desktop"] == 1
    assert len(data["daily_series"]) == 14
    assert len(data["top_photos"]) == 1
    assert data["top_photos"][0]["photo_id"] == photo_id
    assert data["top_photos"][0]["count"] == 1

    # Disclosed search selfie logging: saved as WebP and admin-only
    assert data["saved_selfies_count"] == 1
    assert len(data["recent_selfies"]) == 1
    selfie_id = data["recent_selfies"][0]["id"]
    selfie_url = f"/api/admin/events/{event['id']}/analytics/selfies/{selfie_id}"
    assert client.get(selfie_url).status_code == 401
    img_resp = client.get(selfie_url, headers=admin_headers)
    assert img_resp.status_code == 200
    assert img_resp.headers["content-type"] == "image/webp"
    assert len(img_resp.content) > 20

    # Admin can clear logged selfies
    assert client.delete(
        f"/api/admin/events/{event['id']}/analytics/selfies",
        headers=admin_headers,
    ).status_code == 200
    after = client.get(
        f"/api/admin/events/{event['id']}/analytics?days=14",
        headers=admin_headers,
    ).json()
    assert after["saved_selfies_count"] == 0
    assert after["recent_selfies"] == []


def test_event_emoji_rename_cover_highlights_and_bundle_roundtrip(
    test_app, test_db, test_settings, tmp_path
):
    from app.bundle import export_event_bundle, import_event_bundle

    client = TestClient(test_app)
    login = client.post("/api/admin/login", json={"password": test_settings.admin_password})
    assert login.status_code == 200
    admin_headers = {"Authorization": f"Bearer {login.json()['token']}"}
    client.cookies.clear()

    # Create event with emoji
    create_resp = client.post(
        "/api/admin/events",
        headers=admin_headers,
        json={
            "slug": "fimly-shaam",
            "title": "fimly shaam",
            "emoji": "🎬",
            "event_date": "11 Dec 2026",
            "ingestion_mode": "onedrive_link",
        },
    )
    assert create_resp.status_code == 201
    ev = create_resp.json()
    assert ev["emoji"] == "🎬"
    assert ev["cover_url"] == ""

    # Rename event + update emoji
    upd_resp = client.put(
        f"/api/admin/events/{ev['id']}",
        headers=admin_headers,
        json={"title": "Filmy Shaam 2026", "emoji": "🍿"},
    )
    assert upd_resp.status_code == 200
    assert upd_resp.json()["title"] == "Filmy Shaam 2026"
    assert upd_resp.json()["emoji"] == "🍿"

    # Upload cover image
    cover_jpg = make_jpeg_bytes(color=(245, 126, 16), size=(400, 400))
    cov_resp = client.post(
        f"/api/admin/events/{ev['id']}/cover",
        headers=admin_headers,
        files={"file": ("cover.jpg", cover_jpg, "image/jpeg")},
    )
    assert cov_resp.status_code == 200
    assert cov_resp.json()["cover_url"] == "/api/events/fimly-shaam/cover"

    # Public cover endpoint returns WebP
    pub_cov = client.get("/api/events/fimly-shaam/cover")
    assert pub_cov.status_code == 200
    assert pub_cov.headers["content-type"] == "image/webp"

    # Add indexed photo and verify /api/events/highlights
    test_db.save_indexed_photo(
        event_id=ev["id"],
        source_key="hl_1",
        filename="STAGE_01.jpg",
        source_url="mock://hl.jpg",
        open_url="mock://hl.jpg",
        source_type="http",
        thumbnail_webp=b"webpbytes",
        width=640,
        height=480,
        faces=[],
    )
    hl_resp = client.get("/api/events/highlights")
    assert hl_resp.status_code == 200
    photos = hl_resp.json()["photos"]
    assert len(photos) == 1
    assert photos[0]["event_emoji"] == "🍿"
    assert photos[0]["event_title"] == "Filmy Shaam 2026"

    # Verify emoji + cover round-trip through .framefind.zip bundle
    bundle_path = tmp_path / "filmy.framefind.zip"
    export_event_bundle(test_db, ev["id"], test_settings.insightface_model, bundle_path)
    imported = import_event_bundle(
        test_db,
        bundle_path,
        expected_model=test_settings.insightface_model,
        max_total_uncompressed_bytes=50 * 1024 * 1024,
        slug_override="filmy-imported",
    )
    assert imported["emoji"] == "🍿"
    assert imported["title"] == "Filmy Shaam 2026"
    assert imported["cover_url"] == "/api/events/filmy-imported/cover"

    # Delete cover works
    del_resp = client.delete(f"/api/admin/events/{ev['id']}/cover", headers=admin_headers)
    assert del_resp.status_code == 200
    assert del_resp.json()["cover_url"] == ""
    assert client.get("/api/events/fimly-shaam/cover").status_code == 404
