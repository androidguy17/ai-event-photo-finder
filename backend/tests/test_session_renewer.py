"""Tests for automatic M365 session renewal, cookie merging, fallback session, and SharePoint open_url."""

from __future__ import annotations

from pathlib import Path
from typing import Any

import httpx

from app.config import Settings
from app.database import Database
from app.main import _resolve_working_open_url
from app.session_renewer import (
    _extract_sharepoint_site_url,
    _is_sharepoint_auth_valid,
    _normalize_sharepoint_probe_url,
    _personal_site_url_for_email,
    _strip_sharepoint_cookies,
    has_persistent_sso_cookies,
    merge_jar_into_storage_state,
)
from app.zip_streamer import UpstreamAuthRequiredError, ZipStreamer
from tests.conftest import make_jpeg_bytes


def test_merge_jar_and_persistent_sso_detection():
    state = {
        "cookies": [
            {"name": "FedAuth", "value": "old", "domain": "bitsom-my.sharepoint.com", "path": "/"},
            {"name": "ESTSAUTHPERSISTENT", "value": "keep", "domain": ".login.microsoftonline.com", "path": "/"},
        ],
        "origins": [],
    }
    assert has_persistent_sso_cookies(state) is True

    jar = httpx.Cookies()
    jar.set("FedAuth", "fresh-token", domain="bitsom-my.sharepoint.com", path="/")
    jar.set("rtFa", "new-rtfa", domain=".sharepoint.com", path="/")

    merged, changed = merge_jar_into_storage_state(state, jar)
    assert changed is True
    by_name = {c["name"]: c["value"] for c in merged["cookies"]}
    assert by_name["FedAuth"] == "fresh-token"
    assert by_name["rtFa"] == "new-rtfa"
    assert by_name["ESTSAUTHPERSISTENT"] == "keep"


def test_zip_streamer_auto_fallback_and_renew_on_expired(tmp_path: Path):
    cfg = Settings(
        data_dir=tmp_path / "data",
        frontend_dist=tmp_path / "no_dist",
        admin_password="pw",
        session_secret="sec",
    )
    db = Database(cfg.db_path, cfg.session_secret)
    ev = db.create_event(
        slug="imported-event",
        title="Imported",
        ingestion_mode="playwright_sso",
        source_config={"folder_url": "https://bitsom-my.sharepoint.com/:f:/r/personal/club/_layouts/15/onedrive.aspx?id=foo&share=tok123"},
    )
    sess = db.save_browser_session(
        label="BITSoM M365",
        storage_state={
            "cookies": [
                {"name": "FedAuth", "value": "expired", "domain": "bitsom-my.sharepoint.com", "path": "/"},
            ],
            "origins": [],
        },
    )

    jpeg = make_jpeg_bytes((120, 80, 40))
    calls = {"fetch": 0, "renew": 0}

    def fake_fetcher(photo: dict[str, Any], *, cookies: httpx.Cookies | None = None, **kwargs: Any) -> bytes:
        calls["fetch"] += 1
        val = cookies.get("FedAuth", domain="bitsom-my.sharepoint.com") if cookies else None
        if val == "fresh":
            return jpeg
        return b"<html>Sign in to your account</html>"

    class FakeRenewer:
        def persist_cookie_updates(self, session_id: int, jar: httpx.Cookies) -> bool:
            return False

        def check_and_renew(self, session_id: int, **kwargs: Any) -> dict[str, Any]:
            calls["renew"] += 1
            assert session_id == sess["id"]
            db.update_browser_session_state(
                session_id,
                {
                    "cookies": [
                        {"name": "FedAuth", "value": "fresh", "domain": "bitsom-my.sharepoint.com", "path": "/"},
                    ],
                    "origins": [],
                },
            )
            return {"valid": True, "renewed": True, "status": "renewed"}

    streamer = ZipStreamer(db, cfg, fetcher=fake_fetcher, session_renewer=FakeRenewer())  # type: ignore[arg-type]
    data, media = streamer.fetch_single_photo(
        event=ev,
        photo={"id": 1, "filename": "DSC0001.JPG", "source_type": "http", "source_url": "https://bitsom-my.sharepoint.com/a.jpg"},
    )
    assert media == "image/jpeg"
    assert data == jpeg
    assert calls["fetch"] == 2
    assert calls["renew"] == 1


def test_resolve_working_open_url_attaches_share_token():
    event = {
        "source_config": {
            "folder_url": (
                "https://bitsom-my.sharepoint.com/:f:/r/personal/photography_club_bitsom_edu_in/"
                "_layouts/15/onedrive.aspx?id=%2Fpersonal%2Fphotography_club_bitsom_edu_in%2FDocuments%2FAperture"
                "&share=cgrTOKEN123"
            )
        }
    }
    photo = {
        "open_url": (
            "https://bitsom-my.sharepoint.com/personal/photography_club_bitsom_edu_in/"
            "Documents/Aperture/11-12-2026%20%28FILMY%20SHAAM%29/DSLR%20Photography/DSC00172.JPG"
        )
    }
    resolved = _resolve_working_open_url(event, photo)
    assert "onedrive.aspx?" in resolved
    assert "share=cgrTOKEN123" in resolved
    assert "DSC00172.JPG" in resolved


def test_zip_streamer_bootstraps_when_no_session_and_handles_failure_cleanly(tmp_path: Path):
    cfg = Settings(
        data_dir=tmp_path / "data2",
        frontend_dist=tmp_path / "no_dist",
        admin_password="pw",
        session_secret="sec",
    )
    db = Database(cfg.db_path, cfg.session_secret)
    ev = db.create_event(
        slug="cloud-imported",
        title="Cloud Imported",
        ingestion_mode="playwright_sso",
        source_config={"folder_url": "https://bitsom-my.sharepoint.com/:f:/r/personal/club/_layouts/15/onedrive.aspx?id=foo&share=tok"},
    )
    jpeg = make_jpeg_bytes((40, 120, 80))

    # Case 1: Bootstrap fails (e.g. MFA / invalid creds) -> raises UpstreamAuthRequiredError cleanly (never 500)
    class FailingRenewer:
        def has_auto_credentials(self) -> bool:
            return True

        def persist_cookie_updates(self, session_id: int, jar: httpx.Cookies) -> bool:
            return False

        def bootstrap_session(self, **kwargs: Any) -> dict[str, Any]:
            return {"valid": False, "status": "mfa_required", "detail": "MFA needed"}

    streamer_fail = ZipStreamer(
        db,
        cfg,
        fetcher=lambda *a, **kw: b"<html>Sign in</html>",
        session_renewer=FailingRenewer(),  # type: ignore[arg-type]
    )
    try:
        streamer_fail.fetch_single_photo(
            event=ev,
            photo={"id": 1, "filename": "a.jpg", "source_type": "http", "source_url": "https://bitsom-my.sharepoint.com/a.jpg"},
        )
        assert False, "Expected UpstreamAuthRequiredError"
    except UpstreamAuthRequiredError:
        pass

    # Case 2: Bootstrap succeeds -> saves new session & retries seamlessly
    class SucceedingRenewer:
        def has_auto_credentials(self) -> bool:
            return True

        def persist_cookie_updates(self, session_id: int, jar: httpx.Cookies) -> bool:
            return False

        def bootstrap_session(self, **kwargs: Any) -> dict[str, Any]:
            s = db.save_browser_session(
                label="Auto",
                storage_state={"cookies": [{"name": "FedAuth", "value": "ok", "domain": "bitsom-my.sharepoint.com", "path": "/"}], "origins": []},
            )
            return {"valid": True, "renewed": True, "session_id": s["id"], "status": "renewed"}

    def ok_fetcher(photo: dict[str, Any], *, cookies: httpx.Cookies | None = None, **kwargs: Any) -> bytes:
        if cookies and cookies.get("FedAuth", domain="bitsom-my.sharepoint.com") == "ok":
            return jpeg
        return b"<html>Sign in</html>"

    streamer_ok = ZipStreamer(db, cfg, fetcher=ok_fetcher, session_renewer=SucceedingRenewer())  # type: ignore[arg-type]
    data, media = streamer_ok.fetch_single_photo(
        event=ev,
        photo={"id": 1, "filename": "a.jpg", "source_type": "http", "source_url": "https://bitsom-my.sharepoint.com/a.jpg"},
    )
    assert media == "image/jpeg"
    assert data == jpeg


def test_admin_can_update_m365_credentials_and_admin_password(tmp_path: Path):
    from fastapi.testclient import TestClient
    from app.main import create_app
    from tests.conftest import FakeFaceEngine

    cfg = Settings(
        data_dir=tmp_path / "creds_data",
        frontend_dist=tmp_path / "no_dist",
        admin_password="old-admin-password",
        session_secret="creds-secret-key",
    )
    app = create_app(cfg=cfg, face_engine=FakeFaceEngine())

    with TestClient(app) as client:
        assert client.get("/api/admin/settings/credentials").status_code == 401
        assert client.post("/api/admin/login", json={"password": "old-admin-password"}).status_code == 200

        # Save M365 auto-renewal credentials (never returns password in response)
        r = client.put(
            "/api/admin/settings/m365-auto",
            json={"email": "student@bitsom.edu.in", "password": "MySecretPassword123", "test_now": False},
        )
        assert r.status_code == 200
        assert r.json()["m365_auto"]["email"] == "student@bitsom.edu.in"
        assert r.json()["m365_auto"]["source"] == "admin_db"
        assert "MySecretPassword123" not in r.text

        # Verify renewer picks up DB credentials
        assert app.state.session_renewer._auto_credentials() == ("student@bitsom.edu.in", "MySecretPassword123")

        # Update email while keeping password
        r2 = client.put(
            "/api/admin/settings/m365-auto",
            json={"email": "new@bitsom.edu.in", "test_now": False},
        )
        assert r2.status_code == 200
        assert app.state.session_renewer._auto_credentials() == ("new@bitsom.edu.in", "MySecretPassword123")

        # Change admin dashboard password
        bad_pw = client.put(
            "/api/admin/settings/admin-password",
            json={"current_password": "wrong", "new_password": "new-admin-password"},
        )
        assert bad_pw.status_code == 400

        good_pw = client.put(
            "/api/admin/settings/admin-password",
            json={"current_password": "old-admin-password", "new_password": "new-admin-password"},
        )
        assert good_pw.status_code == 200

        # Old password rejected, new password accepted
        client.post("/api/admin/logout")
        assert client.post("/api/admin/login", json={"password": "old-admin-password"}).status_code == 401
        assert client.post("/api/admin/login", json={"password": "new-admin-password"}).status_code == 200


def test_sharepoint_shared_url_normalization():
    origin = "https://bitsom-my.sharepoint.com"
    shared_url = (
        "https://bitsom-my.sharepoint.com/shared?"
        "listurl=https%3A%2F%2Fbitsom%2Dmy%2Esharepoint%2Ecom%2Fpersonal%2Fphotography%5Fclub%5Fbitsom%5Fedu%5Fin%2FDocuments"
        "&id=%2Fpersonal%2Fphotography%5Fclub%5Fbitsom%5Fedu%5Fin%2FDocuments%2FAperture%2F15%2DDec%2D2026"
        "&shareLink=1&ga=1&share=cgpygS6E_test"
    )
    assert _extract_sharepoint_site_url(origin, shared_url) == (
        "https://bitsom-my.sharepoint.com/personal/photography_club_bitsom_edu_in"
    )
    norm = _normalize_sharepoint_probe_url(origin, shared_url)
    assert norm.startswith("https://bitsom-my.sharepoint.com/personal/photography_club_bitsom_edu_in/_layouts/15/onedrive.aspx?")
    assert "share=cgpygS6E_test" in norm


def test_global_admin_analytics_overview(tmp_path: Path):
    from fastapi.testclient import TestClient
    from app.main import create_app
    from tests.conftest import FakeFaceEngine

    cfg = Settings(
        data_dir=tmp_path / "analytics_data",
        frontend_dist=tmp_path / "no_dist",
        admin_password="pw",
        session_secret="sec",
    )
    app = create_app(cfg=cfg, face_engine=FakeFaceEngine())
    db = app.state.db
    ev1 = db.create_event(slug="filmy", title="Filmy Shaam", emoji="🎬")
    ev2 = db.create_event(slug="open-mic", title="Open Mic", emoji="🎤")

    with TestClient(app) as client:
        assert client.post("/api/track/home").status_code == 200
        assert client.post("/api/track/home").status_code == 200
        assert client.post(f"/api/events/{ev1['slug']}/track", json={"event_type": "page_view"}).status_code == 200
        assert client.post(f"/api/events/{ev2['slug']}/track", json={"event_type": "page_view"}).status_code == 200
        assert client.post(f"/api/events/{ev2['slug']}/track", json={"event_type": "page_view"}).status_code == 200
        assert client.post(f"/api/events/{ev2['slug']}/track", json={"event_type": "gallery_save", "photo_count": 3}).status_code == 200

        assert client.get("/api/admin/analytics/overview").status_code == 401
        assert client.post("/api/admin/login", json={"password": "pw"}).status_code == 200
        ov = client.get("/api/admin/analytics/overview")
        assert ov.status_code == 200
        body = ov.json()
        assert body["home_visits"] == 2
        assert body["album_visits"] == 3
        assert body["total_visits"] == 5
        assert body["total_downloads"] == 1
        assert body["most_clicked_album"]["slug"] == "open-mic"
        assert body["most_clicked_album"]["visits"] == 2


def test_zip_streamer_redeems_sharepoint_folder_link_on_404_and_caches(tmp_path: Path, monkeypatch):
    cfg = Settings(
        data_dir=tmp_path / "sp_redeem_data",
        frontend_dist=tmp_path / "no_dist",
        admin_password="pw",
        session_secret="sec",
    )
    db = Database(cfg.db_path, cfg.session_secret)
    ev = db.create_event(
        slug="open-mic",
        title="Open Mic",
        ingestion_mode="playwright_sso",
        source_config={
            "folder_url": (
                "https://bitsom-my.sharepoint.com/shared?"
                "listurl=https%3A%2F%2Fbitsom%2Dmy%2Esharepoint%2Ecom%2Fpersonal%2Fphotography%5Fclub%5Fbitsom%5Fedu%5Fin%2FDocuments"
                "&id=%2Fpersonal%2Fphotography%5Fclub%5Fbitsom%5Fedu%5Fin%2FDocuments%2FAperture%2F15%2DDec%2D2026"
                "&shareLink=1&ga=1&share=cgTEST"
            )
        },
    )
    jpeg = make_jpeg_bytes((20, 90, 200))
    photo = {
        "id": 3683,
        "filename": "IMG_5671.jpeg",
        "source_type": "http",
        "source_url": (
            "https://bitsom-my.sharepoint.com/personal/photography_club_bitsom_edu_in/"
            "_api/web/GetFileByServerRelativePath(decodedurl='/personal/photography_club_bitsom_edu_in/"
            "Documents/Aperture/15-Dec-2026/IMG_5671.jpeg')/$value"
        ),
    }

    calls = {"redeem": 0, "photo": 0}
    real_client = httpx.Client

    def handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        cookie_hdr = request.headers.get("cookie", "")
        if "onedrive.aspx" in url and "share=cgTEST" in url:
            calls["redeem"] += 1
            return httpx.Response(
                200,
                text="<html>OneDrive</html>",
                headers={"Set-Cookie": "FedAuth=scoped_ok; Path=/; Secure"},
                request=request,
            )
        if "GetFileByServerRelativePath" in url:
            calls["photo"] += 1
            if "FedAuth=scoped_ok" in cookie_hdr:
                return httpx.Response(
                    200,
                    content=jpeg,
                    headers={"Content-Type": "application/octet-stream"},
                    request=request,
                )
            return httpx.Response(
                404,
                text="<m:error><m:code>-2130575338</m:code></m:error>",
                headers={"Content-Type": "application/xml"},
                request=request,
            )
        return httpx.Response(404, request=request)

    transport = httpx.MockTransport(handler)
    monkeypatch.setattr(
        httpx,
        "Client",
        lambda *args, **kwargs: real_client(*args, transport=transport, **kwargs),
    )

    streamer = ZipStreamer(db, cfg)
    data1, media1 = streamer.fetch_single_photo(event=ev, photo=photo)
    assert media1 == "image/jpeg"
    assert data1 == jpeg
    assert calls["redeem"] == 1
    assert calls["photo"] == 2  # 1st attempt got 404, 2nd succeeded with redeemed cookie

    # Second fetch reuses the cached folder-scoped cookie with zero extra redemption
    data2, media2 = streamer.fetch_single_photo(event=ev, photo=photo)
    assert media2 == "image/jpeg"
    assert data2 == jpeg
    assert calls["redeem"] == 1
    assert calls["photo"] == 3


def test_strip_sharepoint_cookies_and_personal_site_url():
    state = {
        "cookies": [
            {"name": "FedAuth", "value": "stale", "domain": "bitsom-my.sharepoint.com", "path": "/"},
            {"name": "rtFa", "value": "old", "domain": ".sharepoint.com", "path": "/"},
            {"name": "ESTSAUTHPERSISTENT", "value": "keep", "domain": ".login.microsoftonline.com", "path": "/"},
        ],
        "origins": [{"origin": "https://login.microsoftonline.com", "localStorage": []}],
    }
    stripped = _strip_sharepoint_cookies(state)
    assert [c["name"] for c in stripped["cookies"]] == ["ESTSAUTHPERSISTENT"]
    assert stripped["origins"] == state["origins"]

    assert _personal_site_url_for_email(
        "https://bitsom-my.sharepoint.com",
        "varun.goel2028@bitsom.edu.in",
    ) == "https://bitsom-my.sharepoint.com/personal/varun_goel2028_bitsom_edu_in"


def test_is_sharepoint_auth_valid_rejects_access_denied_and_checks_personal_site():
    origin = "https://bitsom-my.sharepoint.com"
    probe = f"{origin}/personal/marketing_committee_bitsom_edu_in/_layouts/15/onedrive.aspx?id=foo"

    # Case 1: AccessDenied.aspx (200 HTML) must return False
    def denied_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "/_api/web/currentuser" in url:
            return httpx.Response(403, text="Forbidden", request=request)
        if url.rstrip("/") == origin:
            return httpx.Response(
                302,
                headers={"Location": f"{origin}/personal/other/_layouts/15/AccessDenied.aspx"},
                request=request,
            )
        if "AccessDenied.aspx" in url:
            return httpx.Response(200, text="<html>Access Denied</html>", request=request)
        return httpx.Response(403, request=request)

    with httpx.Client(transport=httpx.MockTransport(denied_handler)) as c_denied:
        ok, hint = _is_sharepoint_auth_valid(
            c_denied,
            origin,
            probe,
            user_email="varun.goel2028@bitsom.edu.in",
        )
        assert ok is False
        assert hint == ""

    # Case 2: Personal site /_api/web/currentuser returning 200 JSON succeeds with email hint
    def ok_handler(request: httpx.Request) -> httpx.Response:
        url = str(request.url)
        if "/personal/varun_goel2028_bitsom_edu_in/_api/web/currentuser" in url:
            return httpx.Response(
                200,
                json={"Email": "varun.goel2028@bitsom.edu.in", "Title": "Varun Goel"},
                request=request,
            )
        return httpx.Response(403, request=request)

    with httpx.Client(transport=httpx.MockTransport(ok_handler)) as c_ok:
        ok, hint = _is_sharepoint_auth_valid(
            c_ok,
            origin,
            probe,
            user_email="varun.goel2028@bitsom.edu.in",
        )
        assert ok is True
        assert hint == "varun.goel2028@bitsom.edu.in"
