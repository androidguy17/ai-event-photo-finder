"""FastAPI application entry point for AI Event Photo Finder."""

from __future__ import annotations

import asyncio
import hashlib
import logging
import math
import os
import re
import secrets
import shutil
import sqlite3
import tempfile
import time
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from io import BytesIO
from pathlib import Path
from typing import Any, Optional
from urllib.parse import parse_qs, quote, unquote, urlencode, urlparse

from fastapi import (
    Depends,
    FastAPI,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    Response,
    UploadFile,
    status,
)
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from starlette.background import BackgroundTask

from app.auth import (
    clear_admin_cookie,
    create_session_token,
    is_admin_authenticated,
    require_admin,
    set_admin_cookie,
    verify_admin_secret,
)
from app.bundle import (
    BundleSlugConflictError,
    BundleValidationError,
    export_all_events_bundle,
    export_event_bundle,
    import_event_bundle,
    import_workspace_bundle,
    is_workspace_bundle,
)
from app.config import (
    MATCH_THRESHOLD_PRESETS,
    MAX_SELFIES_PER_SEARCH,
    Settings,
    settings as default_settings,
)
from app.database import Database
from app.face_engine import FaceEngine
from app.gcs_sync import GcsDatabaseSync
from app.indexer import PhotoIndexer, ProgressBroker
from app.ingestion.onedrive_graph import (
    build_msal_auth_url,
    exchange_msal_code,
    get_msal_status,
)
from app.ingestion.playwright_auth import (
    PlaywrightBrowserManager,
    normalize_storage_state,
)
from app.matcher import NoFaceFoundError, SelfieMatcher
from app.session_renewer import SessionRenewer
from app.models import (
    BrowserActionRequest,
    BrowserSaveRequest,
    BrowserStartRequest,
    DownloadSelectedRequest,
    EventCreateRequest,
    EventUpdateRequest,
    LoginRequest,
    SessionImportRequest,
    StartIndexRequest,
    TrackAnalyticsRequest,
)
from app.zip_streamer import UpstreamAuthRequiredError, ZipStreamer, sanitize_zip_filename

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)s [%(name)s] %(message)s",
)
logger = logging.getLogger(__name__)


def _encode_selfie_webp(raw_bytes: bytes, max_width: int = 320, quality: int = 72) -> bytes | None:
    """Convert raw selfie bytes into a compact EXIF-stripped WebP thumbnail."""
    try:
        from PIL import Image, ImageOps
        from app.face_engine import register_heif_support

        register_heif_support()
        with Image.open(BytesIO(raw_bytes)) as img:
            img = ImageOps.exif_transpose(img).convert("RGB")
            if img.width > max_width:
                new_h = max(1, int(round(img.height * (max_width / img.width))))
                img = img.resize((max_width, new_h), Image.Resampling.LANCZOS)
            out = BytesIO()
            img.save(out, format="WEBP", quality=quality, method=4)
            return out.getvalue()
    except Exception as exc:
        logger.warning("Could not encode search selfie thumbnail: %s", exc)
        return None


def _classify_device_type(user_agent: str) -> str:
    ua = (user_agent or "").lower()
    if not ua:
        return "unknown"
    if any(k in ua for k in ("ipad", "tablet", "playbook", "silk")) or (
        "android" in ua and "mobile" not in ua
    ):
        return "tablet"
    if any(
        k in ua
        for k in ("iphone", "ipod", "android", "mobile", "webos", "blackberry", "iemobile")
    ):
        return "mobile"
    return "desktop"


def _extract_visitor_info(request: Request, session_secret: str) -> tuple[str, str]:
    forwarded = request.headers.get("x-forwarded-for", "")
    ip = forwarded.split(",", 1)[0].strip() if forwarded else ""
    if not ip and request.client is not None:
        ip = request.client.host or ""
    ua = request.headers.get("user-agent", "")
    today = datetime.now(timezone.utc).date().isoformat()
    raw = f"{session_secret}:{today}:{ip}:{ua}".encode("utf-8")
    visitor_hash = hashlib.sha256(raw).hexdigest()[:16] if (ip or ua) else ""
    return visitor_hash, _classify_device_type(ua)


def _resolve_working_open_url(event: dict[str, Any], photo: dict[str, Any]) -> str:
    """Return a SharePoint open URL that preserves the folder's sharing token when needed."""
    raw_open = str(photo.get("open_url") or photo.get("source_url") or "").strip()
    folder_url = str((event.get("source_config") or {}).get("folder_url") or "").strip()
    if not raw_open:
        return folder_url

    parsed_open = urlparse(raw_open)
    if "sharepoint.com" not in (parsed_open.netloc or "").lower():
        return raw_open

    open_qs = parse_qs(parsed_open.query)
    if "share" in open_qs or "/:i:/" in parsed_open.path or "/:u:/" in parsed_open.path:
        return raw_open

    if not folder_url:
        return raw_open

    parsed_folder = urlparse(folder_url)
    folder_qs = parse_qs(parsed_folder.query)
    share_token = (folder_qs.get("share") or [""])[0]
    if not share_token:
        return raw_open

    server_rel_file = unquote(parsed_open.path)
    if "/personal/" in server_rel_file and "/Documents/" in server_rel_file:
        parent_dir = server_rel_file.rsplit("/", 1)[0]
        parts = server_rel_file.split("/")
        if len(parts) >= 4:
            site_prefix = f"/{parts[1]}/{parts[2]}"
            viewer_qs = urlencode(
                {
                    "id": server_rel_file,
                    "parent": parent_dir,
                    "share": share_token,
                },
                quote_via=quote,
            )
            return f"{parsed_open.scheme}://{parsed_open.netloc}{site_prefix}/_layouts/15/onedrive.aspx?{viewer_qs}"

    return folder_url


def create_app(
    cfg: Settings | None = None,
    face_engine: FaceEngine | None = None,
    zip_streamer: ZipStreamer | None = None,
    gcs_sync: GcsDatabaseSync | None = None,
) -> FastAPI:
    app_cfg = cfg or default_settings
    db_sync = gcs_sync or GcsDatabaseSync(app_cfg.gcs_db_uri, app_cfg.db_path)
    if db_sync.enabled:
        db_sync.download_if_exists()
    db = Database(app_cfg.db_path, app_cfg.session_secret)
    engine = face_engine or FaceEngine(app_cfg)
    broker = ProgressBroker()
    indexer = PhotoIndexer(db, engine, app_cfg, broker=broker)
    matcher = SelfieMatcher(db, engine)
    browser_mgr = PlaywrightBrowserManager(app_cfg)

    sync_state: dict[str, Any] = {"dirty": False, "last_sync": 0.0, "task": None}

    async def _sync_db_to_gcs() -> None:
        if db_sync.enabled:
            sync_state["dirty"] = False
            sync_state["last_sync"] = time.monotonic()
            await asyncio.to_thread(db_sync.upload_snapshot)

    async def _deferred_gcs_sync(delay: float) -> None:
        try:
            await asyncio.sleep(delay)
            if sync_state["dirty"] and db_sync.enabled:
                await _sync_db_to_gcs()
        except asyncio.CancelledError:
            return
        finally:
            sync_state["task"] = None

    def _schedule_gcs_sync(min_interval: float = 90.0) -> None:
        if not db_sync.enabled:
            return
        sync_state["dirty"] = True
        if sync_state["task"] is not None:
            return
        elapsed = time.monotonic() - float(sync_state["last_sync"])
        delay = max(1.0, min_interval - elapsed)
        try:
            loop = asyncio.get_running_loop()
            sync_state["task"] = loop.create_task(_deferred_gcs_sync(delay))
        except RuntimeError:
            pass

    session_renewer = SessionRenewer(
        db,
        app_cfg,
        on_session_updated=lambda: _schedule_gcs_sync(15.0),
    )
    streamer = zip_streamer or ZipStreamer(db, app_cfg, session_renewer=session_renewer)

    keepalive_interval = max(
        0,
        int(os.getenv("SESSION_KEEPALIVE_INTERVAL_SECONDS", "14400")),
    )

    async def _session_keepalive_loop() -> None:
        if keepalive_interval <= 0:
            return
        try:
            # Small initial delay so startup stays instant, then refresh sliding cookies
            await asyncio.sleep(8.0)
            while True:
                sessions = db.list_browser_sessions()
                if sessions or session_renewer.has_auto_credentials():
                    try:
                        results = await asyncio.to_thread(session_renewer.check_and_renew_all)
                        if any(r.get("renewed") for r in results):
                            await _sync_db_to_gcs()
                    except Exception as exc:
                        logger.warning("Background M365 session keep-alive check failed: %s", exc)
                await asyncio.sleep(keepalive_interval)
        except asyncio.CancelledError:
            return

    @asynccontextmanager
    async def lifespan(app: FastAPI):
        if app_cfg.face_engine_preload:
            try:
                engine.load()
            except Exception as exc:
                logger.warning("Preloading face engine failed (will retry lazily): %s", exc)
        keepalive_task: asyncio.Task[None] | None = None
        if keepalive_interval > 0:
            keepalive_task = asyncio.create_task(_session_keepalive_loop())
        yield
        if keepalive_task is not None:
            keepalive_task.cancel()
        pending_task = sync_state.get("task")
        if pending_task is not None:
            pending_task.cancel()
        await browser_mgr.close()
        await _sync_db_to_gcs()

    app = FastAPI(
        title=app_cfg.app_name,
        version="1.0.0",
        lifespan=lifespan,
    )
    app.state.settings = app_cfg
    app.state.db = db
    app.state.gcs_sync = db_sync
    app.state.face_engine = engine
    app.state.indexer = indexer
    app.state.matcher = matcher
    app.state.zip_streamer = streamer
    app.state.browser_mgr = browser_mgr
    app.state.session_renewer = session_renewer

    allow_all_origins = "*" in app_cfg.cors_origins
    app.add_middleware(
        CORSMiddleware,
        allow_origins=app_cfg.cors_origins,
        allow_credentials=not allow_all_origins,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    # ------------------------------------------------------------------
    # Health & System Status
    # ------------------------------------------------------------------
    @app.get("/api/health")
    async def health() -> dict[str, Any]:
        return {
            "status": "ok",
            "app": app_cfg.app_name,
            "search_only_mode": app_cfg.search_only_mode,
            "gcs_sync_enabled": db_sync.enabled,
            "face_engine": engine.get_status(),
            "msal": get_msal_status(app_cfg),
        }

    # ------------------------------------------------------------------
    # Admin Auth
    # ------------------------------------------------------------------
    def _get_admin_password_override() -> str:
        stored = db.get_encrypted_setting("admin_password_override")
        if stored is None:
            return ""
        data, _ = stored
        return str(data.get("password") or "")

    @app.post("/api/admin/login")
    async def admin_login(body: LoginRequest, response: Response) -> dict[str, Any]:
        if not verify_admin_secret(
            body.password,
            app_cfg,
            db_override_password=_get_admin_password_override(),
        ):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid admin password or token.",
            )
        token = create_session_token(app_cfg)
        set_admin_cookie(response, token, app_cfg)
        return {"authenticated": True, "token": token}

    @app.post("/api/admin/logout")
    async def admin_logout(response: Response) -> dict[str, Any]:
        clear_admin_cookie(response)
        return {"authenticated": False}

    @app.get("/api/admin/me")
    async def admin_me(request: Request) -> dict[str, Any]:
        return {
            "authenticated": is_admin_authenticated(request, app_cfg),
            "search_only_mode": app_cfg.search_only_mode,
            "gcs_sync_enabled": db_sync.enabled,
            "msal": get_msal_status(app_cfg),
            "face_engine": engine.get_status(),
            "browser": browser_mgr.status(),
        }

    # ------------------------------------------------------------------
    # Public Attendee Endpoints
    # ------------------------------------------------------------------
    @app.get("/api/events")
    async def list_public_events() -> dict[str, Any]:
        return {"events": db.list_events(public_only=True)}

    @app.get("/api/events/highlights")
    async def list_event_highlights(limit: int = Query(default=12, ge=1, le=24)) -> dict[str, Any]:
        return {"photos": db.list_highlight_thumbnails(limit=limit)}

    @app.get("/api/events/{slug}")
    async def get_public_event(slug: str) -> dict[str, Any]:
        event = db.get_event_by_slug(slug)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        raw_folder_url = str((event.get("source_config") or {}).get("folder_url") or "").strip()
        parsed_folder = urlparse(raw_folder_url)
        safe_folder_url = (
            raw_folder_url
            if parsed_folder.scheme in {"http", "https"} and parsed_folder.netloc
            else ""
        )
        return {
            "slug": event["slug"],
            "title": event["title"],
            "description": event["description"],
            "event_date": event["event_date"],
            "emoji": event.get("emoji", ""),
            "cover_url": event.get("cover_url", ""),
            "folder_url": safe_folder_url,
            "photo_count": event["photo_count"],
            "face_count": event["face_count"],
            "default_threshold": app_cfg.default_match_threshold,
            "max_selfies": MAX_SELFIES_PER_SEARCH,
            "presets": [dict(p) for p in MATCH_THRESHOLD_PRESETS],
        }

    @app.get("/api/events/{slug}/cover")
    async def get_event_cover_image(slug: str) -> Response:
        cover = db.get_event_cover(slug)
        if cover is None:
            raise HTTPException(status_code=404, detail="Event cover not found.")
        return Response(
            content=cover,
            media_type="image/webp",
            headers={"Cache-Control": "public, max-age=3600"},
        )

    @app.get("/api/events/{slug}/photos/{photo_id}/thumb")
    async def get_photo_thumbnail(slug: str, photo_id: int) -> Response:
        thumb = db.get_photo_thumbnail(slug, photo_id)
        if thumb is None:
            raise HTTPException(status_code=404, detail="Thumbnail not found.")
        return Response(
            content=thumb,
            media_type="image/webp",
            headers={"Cache-Control": "public, max-age=86400"},
        )

    @app.post("/api/preview-image")
    async def preview_uploaded_image(file: UploadFile = File(...)) -> Response:
        """RAM-only preview converter (e.g. iOS .heic/.heif -> WebP) for browsers that cannot render HEIC natively."""
        max_bytes = app_cfg.max_selfie_upload_mb * 1024 * 1024
        try:
            raw = await file.read(max_bytes + 1)
            if not raw:
                raise HTTPException(status_code=400, detail="Empty image.")
            if len(raw) > max_bytes:
                raise HTTPException(
                    status_code=413,
                    detail=f"Image exceeds {app_cfg.max_selfie_upload_mb} MB limit.",
                )
            webp = await asyncio.to_thread(_encode_selfie_webp, raw, 480, 82)
            if not webp:
                raise HTTPException(status_code=400, detail="Could not decode image preview.")
            return Response(
                content=webp,
                media_type="image/webp",
                headers={"Cache-Control": "no-store"},
            )
        finally:
            await file.close()

    @app.post("/api/track/home")
    async def track_home_visit(request: Request) -> dict[str, Any]:
        visitor_hash, device_type = _extract_visitor_info(request, app_cfg.session_secret)
        db.record_site_analytics(
            event_type="home_view",
            visitor_hash=visitor_hash,
            device_type=device_type,
        )
        _schedule_gcs_sync()
        return {"ok": True}

    @app.post("/api/events/{slug}/track")
    async def track_event_analytics(
        slug: str,
        body: TrackAnalyticsRequest,
        request: Request,
    ) -> dict[str, Any]:
        event = db.get_event_by_slug(slug)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        visitor_hash, device_type = _extract_visitor_info(request, app_cfg.session_secret)
        meta: dict[str, Any] = {}
        if body.photo_count is not None:
            meta["photo_count"] = body.photo_count
        db.record_analytics_event(
            event_id=int(event["id"]),
            event_type=body.event_type,
            visitor_hash=visitor_hash,
            device_type=device_type,
            photo_id=body.photo_id,
            meta=meta,
        )
        _schedule_gcs_sync()
        return {"ok": True}

    @app.get("/api/events/{slug}/photos/{photo_id}/full")
    async def get_full_res_photo(
        slug: str,
        photo_id: int,
        request: Request,
        inline: bool = Query(default=False),
    ) -> Response:
        event = db.get_event_by_slug(slug)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        photo = db.get_photo_for_download(int(event["id"]), photo_id)
        if photo is None:
            raise HTTPException(status_code=404, detail="Photo not found.")

        try:
            img_bytes, media_type = await asyncio.to_thread(
                streamer.fetch_single_photo,
                event=event,
                photo=photo,
            )
        except UpstreamAuthRequiredError:
            return JSONResponse(
                status_code=403,
                content={
                    "detail": "This photo requires BITSoM Microsoft sign-in. Tap Open Original to view or save it.",
                    "code": "requires_sso",
                    "open_url": _resolve_working_open_url(event, photo),
                },
            )
        except Exception as exc:
            logger.warning("Failed to fetch full-res photo %s: %s", photo_id, exc)
            raise HTTPException(
                status_code=502,
                detail="Could not fetch the full-resolution photo right now.",
            ) from exc

        if inline and media_type in {"image/heic", "image/heif", "image/tiff"}:
            # Convert HEIC/HEIF/TIFF originals to high-quality JPEG for inline browser lightbox display
            def _to_inline_jpeg(raw: bytes) -> bytes:
                from PIL import Image, ImageOps
                from app.face_engine import register_heif_support

                register_heif_support()
                with Image.open(BytesIO(raw)) as pil_img:
                    pil_img = ImageOps.exif_transpose(pil_img).convert("RGB")
                    buf = BytesIO()
                    pil_img.save(buf, format="JPEG", quality=92, optimize=True)
                    return buf.getvalue()

            try:
                img_bytes = await asyncio.to_thread(_to_inline_jpeg, img_bytes)
                media_type = "image/jpeg"
            except Exception as exc:
                logger.warning("Could not convert inline %s photo %s to JPEG: %s", media_type, photo_id, exc)

        if not inline:
            visitor_hash, device_type = _extract_visitor_info(request, app_cfg.session_secret)
            db.record_analytics_event(
                event_id=int(event["id"]),
                event_type="photo_download",
                visitor_hash=visitor_hash,
                device_type=device_type,
                photo_id=photo_id,
            )
            _schedule_gcs_sync()

        safe_name = sanitize_zip_filename(photo["filename"], f"photo_{photo_id}.jpg")
        disposition = "inline" if inline else "attachment"
        return Response(
            content=img_bytes,
            media_type=media_type,
            headers={
                "Content-Disposition": f'{disposition}; filename="{safe_name}"',
                "Cache-Control": "private, max-age=300",
            },
        )

    @app.post("/api/events/{slug}/search")
    async def search_event_by_selfie(
        slug: str,
        request: Request,
        selfies: list[UploadFile] = File(default=[]),
        selfie: Optional[UploadFile] = File(default=None),
        threshold: Optional[float] = Form(default=None),
    ) -> dict[str, Any]:
        event = db.get_event_by_slug(slug)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")

        uploads: list[UploadFile] = []
        if selfie is not None:
            uploads.append(selfie)
        if selfies:
            uploads.extend(selfies)

        if not uploads:
            raise HTTPException(
                status_code=400,
                detail="Please upload at least 1 selfie.",
            )
        if len(uploads) > MAX_SELFIES_PER_SEARCH:
            for up in uploads:
                await up.close()
            raise HTTPException(
                status_code=400,
                detail=f"You can upload up to {MAX_SELFIES_PER_SEARCH} selfies at a time.",
            )

        effective_threshold = (
            app_cfg.default_match_threshold if threshold is None else float(threshold)
        )
        if not math.isfinite(effective_threshold):
            raise HTTPException(status_code=400, detail="Invalid threshold.")
        effective_threshold = max(0.15, min(0.95, effective_threshold))
        max_bytes = app_cfg.max_selfie_upload_mb * 1024 * 1024
        raw_list: list[bytes] = []
        selfie_webps: list[bytes] = []
        try:
            for up in uploads:
                data = await up.read(max_bytes + 1)
                if len(data) > max_bytes:
                    raise HTTPException(
                        status_code=413,
                        detail=f"Selfie exceeds {app_cfg.max_selfie_upload_mb} MB limit.",
                    )
                if not data:
                    raise HTTPException(status_code=400, detail="Empty selfie file.")
                raw_list.append(data)

            # Encode compact EXIF-stripped WebP copies before matcher clears raw_list.
            for raw_item in raw_list:
                webp = await asyncio.to_thread(_encode_selfie_webp, raw_item)
                if webp:
                    selfie_webps.append(webp)

            result = await asyncio.to_thread(
                matcher.match_selfies_bytes,
                event_id=int(event["id"]),
                event_slug=event["slug"],
                selfie_bytes_list=raw_list,
                threshold=effective_threshold,
            )
            for item in result.get("matches", []):
                item["open_url"] = _resolve_working_open_url(event, item)
            visitor_hash, device_type = _extract_visitor_info(request, app_cfg.session_secret)
            match_count = int(result.get("match_count", 0))
            db.record_analytics_event(
                event_id=int(event["id"]),
                event_type="search",
                visitor_hash=visitor_hash,
                device_type=device_type,
                meta={
                    "match_count": match_count,
                    "selfies_used": result.get("selfies_used", len(selfie_webps)),
                },
            )
            # Disclosed testing log: store compact EXIF-stripped WebP copy for organizer review.
            for webp in selfie_webps:
                db.save_search_selfie(
                    event_id=int(event["id"]),
                    visitor_hash=visitor_hash,
                    match_count=match_count,
                    threshold=effective_threshold,
                    image_webp=webp,
                )
            _schedule_gcs_sync()
            return result
        except NoFaceFoundError as exc:
            raise HTTPException(status_code=422, detail=str(exc)) from exc
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        finally:
            raw_list.clear()
            selfie_webps.clear()
            for up in uploads:
                await up.close()

    @app.post("/api/events/{slug}/download")
    async def download_selected_photos(
        slug: str,
        body: DownloadSelectedRequest,
        request: Request,
    ) -> StreamingResponse:
        event = db.get_event_by_slug(slug)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")

        unique_ids = list(dict.fromkeys(int(pid) for pid in body.photo_ids))
        photos = db.get_photos_for_download(int(event["id"]), unique_ids)
        if not photos:
            raise HTTPException(
                status_code=404,
                detail="None of the requested photos are available for download.",
            )

        visitor_hash, device_type = _extract_visitor_info(request, app_cfg.session_secret)
        db.record_analytics_event(
            event_id=int(event["id"]),
            event_type="zip_download",
            visitor_hash=visitor_hash,
            device_type=device_type,
            meta={"photo_count": len(photos)},
        )
        _schedule_gcs_sync()

        zip_filename = sanitize_zip_filename(f"{event['slug']}-photos.zip", "event-photos.zip")
        return StreamingResponse(
            streamer.stream_photos_zip(event=event, photos=photos),
            media_type="application/zip",
            headers={
                "Content-Disposition": f'attachment; filename="{zip_filename}"',
                "Cache-Control": "no-store",
            },
        )

    # ------------------------------------------------------------------
    # Admin Event Management
    # ------------------------------------------------------------------
    @app.get("/api/admin/events", dependencies=[Depends(require_admin)])
    async def admin_list_events() -> dict[str, Any]:
        events = db.list_events(public_only=False)
        for ev in events:
            ev["latest_job"] = db.get_latest_job(int(ev["id"]))
        return {"events": events}

    @app.post("/api/admin/events", dependencies=[Depends(require_admin)], status_code=201)
    async def admin_create_event(body: EventCreateRequest) -> dict[str, Any]:
        try:
            event = db.create_event(
                slug=body.slug,
                title=body.title,
                description=body.description,
                event_date=body.event_date,
                emoji=body.emoji,
                ingestion_mode=body.ingestion_mode,
                source_config=body.source_config,
                min_confidence=body.min_confidence,
            )
            await _sync_db_to_gcs()
            return event
        except sqlite3.IntegrityError as exc:
            raise HTTPException(
                status_code=409,
                detail=f"An event with slug '{body.slug}' already exists.",
            ) from exc

    @app.put("/api/admin/events/{event_id}", dependencies=[Depends(require_admin)])
    async def admin_update_event(event_id: int, body: EventUpdateRequest) -> dict[str, Any]:
        updated = db.update_event(event_id, body.model_dump(exclude_none=True))
        if updated is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        await _sync_db_to_gcs()
        return updated

    @app.post("/api/admin/events/{event_id}/cover", dependencies=[Depends(require_admin)])
    async def admin_upload_event_cover(
        event_id: int,
        file: UploadFile = File(...),
    ) -> dict[str, Any]:
        event = db.get_event_by_id(event_id)
        if event is None:
            await file.close()
            raise HTTPException(status_code=404, detail="Event not found.")
        max_bytes = 10 * 1024 * 1024
        try:
            raw = await file.read(max_bytes + 1)
            if not raw:
                raise HTTPException(status_code=400, detail="Empty image file.")
            if len(raw) > max_bytes:
                raise HTTPException(status_code=413, detail="Cover image must be under 10 MB.")
            webp = await asyncio.to_thread(_encode_selfie_webp, raw, 640, 82)
            if not webp:
                raise HTTPException(status_code=400, detail="Could not read uploaded image.")
            db.set_event_cover(event_id, webp)
            await _sync_db_to_gcs()
            updated = db.get_event_by_id(event_id)
            assert updated is not None
            return updated
        finally:
            await file.close()

    @app.delete("/api/admin/events/{event_id}/cover", dependencies=[Depends(require_admin)])
    async def admin_delete_event_cover(event_id: int) -> dict[str, Any]:
        event = db.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        db.set_event_cover(event_id, None)
        await _sync_db_to_gcs()
        updated = db.get_event_by_id(event_id)
        assert updated is not None
        return updated

    @app.delete("/api/admin/events/{event_id}", dependencies=[Depends(require_admin)])
    async def admin_delete_event(event_id: int) -> dict[str, Any]:
        deleted = db.delete_event(event_id)
        if not deleted:
            raise HTTPException(status_code=404, detail="Event not found.")
        await _sync_db_to_gcs()
        return {"deleted": True, "id": event_id}

    @app.post("/api/admin/events/{event_id}/clear-index", dependencies=[Depends(require_admin)])
    async def admin_clear_event_index(event_id: int) -> dict[str, Any]:
        event = db.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        db.clear_event_index(event_id)
        await _sync_db_to_gcs()
        return {"cleared": True, "event_id": event_id}

    @app.get("/api/admin/events/{event_id}/photos", dependencies=[Depends(require_admin)])
    async def admin_list_event_photos(
        event_id: int,
        limit: int = Query(default=60, ge=1, le=500),
        offset: int = Query(default=0, ge=0),
    ) -> dict[str, Any]:
        event = db.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        return {
            "photos": db.list_event_photos(event_id, limit=limit, offset=offset),
            "event_slug": event["slug"],
        }

    @app.get("/api/admin/analytics/overview", dependencies=[Depends(require_admin)])
    async def admin_analytics_overview(
        days: int = Query(default=14, ge=1, le=90),
    ) -> dict[str, Any]:
        return db.get_global_analytics(days=days)

    @app.get("/api/admin/events/{event_id}/analytics", dependencies=[Depends(require_admin)])
    async def admin_event_analytics(
        event_id: int,
        days: int = Query(default=14, ge=1, le=90),
    ) -> dict[str, Any]:
        event = db.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        return db.get_event_analytics(event_id, days=days)

    @app.get(
        "/api/admin/events/{event_id}/analytics/selfies/{selfie_id}",
        dependencies=[Depends(require_admin)],
    )
    async def admin_get_search_selfie(event_id: int, selfie_id: int) -> Response:
        webp = db.get_search_selfie(event_id, selfie_id)
        if webp is None:
            raise HTTPException(status_code=404, detail="Logged selfie not found.")
        return Response(
            content=webp,
            media_type="image/webp",
            headers={"Cache-Control": "no-store"},
        )

    @app.delete(
        "/api/admin/events/{event_id}/analytics/selfies",
        dependencies=[Depends(require_admin)],
    )
    async def admin_clear_search_selfies(event_id: int) -> dict[str, Any]:
        event = db.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")
        deleted = db.clear_search_selfies(event_id)
        await _sync_db_to_gcs()
        return {"deleted": deleted}

    @app.get("/api/admin/events/export-all", dependencies=[Depends(require_admin)])
    async def admin_export_all_events() -> FileResponse:
        fd, tmp_name = tempfile.mkstemp(prefix="epf_export_all_", suffix=".zip")
        os.close(fd)
        dest = Path(tmp_name)
        try:
            await asyncio.to_thread(
                export_all_events_bundle,
                db,
                app_cfg.insightface_model,
                dest,
            )
        except ValueError as exc:
            dest.unlink(missing_ok=True)
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        except Exception as exc:
            dest.unlink(missing_ok=True)
            raise HTTPException(status_code=500, detail=f"Failed to export events: {exc}") from exc

        return FileResponse(
            path=str(dest),
            media_type="application/zip",
            filename="youfinder-all-events.framefind-all.zip",
            headers={"Cache-Control": "no-store"},
            background=BackgroundTask(lambda p: p.unlink(missing_ok=True), dest),
        )

    @app.get("/api/admin/events/{event_id}/export", dependencies=[Depends(require_admin)])
    async def admin_export_event(event_id: int) -> FileResponse:
        event = db.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")

        fd, tmp_name = tempfile.mkstemp(prefix="epf_export_", suffix=".zip")
        os.close(fd)
        dest = Path(tmp_name)
        try:
            await asyncio.to_thread(
                export_event_bundle,
                db,
                event_id,
                app_cfg.insightface_model,
                dest,
            )
        except Exception as exc:
            dest.unlink(missing_ok=True)
            raise HTTPException(status_code=500, detail=f"Failed to export event: {exc}") from exc

        dl_name = sanitize_zip_filename(f"{event['slug']}.framefind.zip", "event.framefind.zip")
        return FileResponse(
            path=str(dest),
            media_type="application/zip",
            filename=dl_name,
            headers={"Cache-Control": "no-store"},
            background=BackgroundTask(lambda p: p.unlink(missing_ok=True), dest),
        )

    @app.post(
        "/api/admin/events/import",
        dependencies=[Depends(require_admin)],
        status_code=201,
    )
    async def admin_import_event(
        file: UploadFile = File(...),
        slug_override: Optional[str] = Form(default=None),
        replace_existing: bool = Form(default=False),
    ) -> dict[str, Any]:
        fd, tmp_name = tempfile.mkstemp(prefix="epf_bundle_", suffix=".zip")
        os.close(fd)
        dest = Path(tmp_name)
        max_bytes = app_cfg.max_bundle_upload_mb * 1024 * 1024
        written = 0
        try:
            with dest.open("wb") as out:
                while chunk := await file.read(1024 * 1024):
                    written += len(chunk)
                    if written > max_bytes:
                        raise HTTPException(
                            status_code=413,
                            detail=f"Event bundle exceeds {app_cfg.max_bundle_upload_mb} MB limit.",
                        )
                    out.write(chunk)
            def _run_import_archive() -> list[dict[str, Any]]:
                if is_workspace_bundle(dest):
                    return import_workspace_bundle(
                        db,
                        dest,
                        expected_model=app_cfg.insightface_model,
                        max_total_uncompressed_bytes=max_bytes * 4,
                        replace_existing=replace_existing,
                    )
                return [
                    import_event_bundle(
                        db,
                        dest,
                        expected_model=app_cfg.insightface_model,
                        max_total_uncompressed_bytes=max_bytes * 2,
                        slug_override=slug_override.strip() if slug_override and slug_override.strip() else None,
                        replace_existing=replace_existing,
                    )
                ]

            imported_list = await asyncio.to_thread(_run_import_archive)
            await _sync_db_to_gcs()
            return {
                "event": imported_list[0],
                "events": imported_list,
                "imported_count": len(imported_list),
            }
        except BundleSlugConflictError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except BundleValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        finally:
            dest.unlink(missing_ok=True)
            await file.close()

    _UPLOAD_ID_RE = re.compile(r"^[0-9a-f]{32}$")
    _CHUNK_SIZE_BYTES = 10 * 1024 * 1024  # 10 MiB (safely below Cloud Run's 32 MiB request cap)
    _MAX_SINGLE_CHUNK_BYTES = 20 * 1024 * 1024

    def _validate_upload_id(upload_id: str) -> str:
        if not _UPLOAD_ID_RE.match(upload_id or ""):
            raise HTTPException(status_code=400, detail="Invalid upload_id.")
        return upload_id

    def _chunk_dir(upload_id: str) -> Path:
        return Path(tempfile.gettempdir()) / f"epf_chunk_{upload_id}"

    def _gcs_chunk_obj(upload_id: str, index: int) -> str:
        return f"_tmp_imports/{upload_id}/part_{index:05d}"

    async def _cleanup_upload_chunks(upload_id: str, total_chunks: int) -> None:
        if gcs_sync is not None and gcs_sync.enabled:
            for idx in range(max(0, total_chunks)):
                await asyncio.to_thread(
                    gcs_sync.delete_temp_object, _gcs_chunk_obj(upload_id, idx)
                )
        else:
            shutil.rmtree(_chunk_dir(upload_id), ignore_errors=True)

    @app.post(
        "/api/admin/events/import/init",
        dependencies=[Depends(require_admin)],
    )
    async def admin_import_event_init(request: Request) -> dict[str, Any]:
        max_bytes = app_cfg.max_bundle_upload_mb * 1024 * 1024
        try:
            body = await request.json()
        except Exception:
            body = {}
        total_size = int(body.get("total_size", 0) or 0) if isinstance(body, dict) else 0
        if total_size > max_bytes:
            raise HTTPException(
                status_code=413,
                detail=f"Event bundle exceeds {app_cfg.max_bundle_upload_mb} MB limit.",
            )
        upload_id = secrets.token_hex(16)
        if not (gcs_sync is not None and gcs_sync.enabled):
            _chunk_dir(upload_id).mkdir(parents=True, exist_ok=True)
        return {
            "upload_id": upload_id,
            "chunk_size_bytes": _CHUNK_SIZE_BYTES,
            "max_bytes": max_bytes,
        }

    @app.put(
        "/api/admin/events/import/{upload_id}/chunk",
        dependencies=[Depends(require_admin)],
    )
    async def admin_import_event_chunk(
        upload_id: str,
        request: Request,
        index: int = Query(..., ge=0, le=512),
    ) -> dict[str, Any]:
        _validate_upload_id(upload_id)
        data = await request.body()
        if not data:
            raise HTTPException(status_code=400, detail="Empty upload chunk.")
        if len(data) > _MAX_SINGLE_CHUNK_BYTES:
            raise HTTPException(status_code=413, detail="Single chunk exceeds 20 MB limit.")

        if gcs_sync is not None and gcs_sync.enabled:
            await asyncio.to_thread(
                gcs_sync.upload_temp_object,
                _gcs_chunk_obj(upload_id, index),
                data,
            )
        else:
            cdir = _chunk_dir(upload_id)
            cdir.mkdir(parents=True, exist_ok=True)
            (cdir / f"part_{index:05d}").write_bytes(data)

        return {"ok": True, "index": index, "bytes": len(data)}

    @app.post(
        "/api/admin/events/import/{upload_id}/complete",
        dependencies=[Depends(require_admin)],
        status_code=201,
    )
    async def admin_import_event_complete(
        upload_id: str,
        request: Request,
    ) -> dict[str, Any]:
        _validate_upload_id(upload_id)
        try:
            body = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON body.") from exc
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="Invalid JSON body.")

        total_chunks = int(body.get("total_chunks", 0) or 0)
        if total_chunks < 1 or total_chunks > 512:
            raise HTTPException(status_code=400, detail="total_chunks must be between 1 and 512.")

        slug_raw = body.get("slug_override")
        slug_override = str(slug_raw).strip() if isinstance(slug_raw, str) and slug_raw.strip() else None
        replace_existing = bool(body.get("replace_existing", False))

        fd, tmp_name = tempfile.mkstemp(prefix="epf_bundle_", suffix=".zip")
        os.close(fd)
        dest = Path(tmp_name)
        max_bytes = app_cfg.max_bundle_upload_mb * 1024 * 1024
        written = 0

        try:
            with dest.open("wb") as out:
                for idx in range(total_chunks):
                    if gcs_sync is not None and gcs_sync.enabled:
                        try:
                            chunk_bytes = await asyncio.to_thread(
                                gcs_sync.download_temp_object,
                                _gcs_chunk_obj(upload_id, idx),
                            )
                        except FileNotFoundError as exc:
                            raise HTTPException(
                                status_code=400,
                                detail=f"Missing upload chunk {idx + 1} of {total_chunks}.",
                            ) from exc
                    else:
                        part_path = _chunk_dir(upload_id) / f"part_{idx:05d}"
                        if not part_path.exists():
                            raise HTTPException(
                                status_code=400,
                                detail=f"Missing upload chunk {idx + 1} of {total_chunks}.",
                            )
                        chunk_bytes = part_path.read_bytes()

                    written += len(chunk_bytes)
                    if written > max_bytes:
                        raise HTTPException(
                            status_code=413,
                            detail=f"Event bundle exceeds {app_cfg.max_bundle_upload_mb} MB limit.",
                        )
                    out.write(chunk_bytes)

            def _run_chunked_import() -> list[dict[str, Any]]:
                if is_workspace_bundle(dest):
                    return import_workspace_bundle(
                        db,
                        dest,
                        expected_model=app_cfg.insightface_model,
                        max_total_uncompressed_bytes=max_bytes * 4,
                        replace_existing=replace_existing,
                    )
                return [
                    import_event_bundle(
                        db,
                        dest,
                        expected_model=app_cfg.insightface_model,
                        max_total_uncompressed_bytes=max_bytes * 2,
                        slug_override=slug_override,
                        replace_existing=replace_existing,
                    )
                ]

            imported_list = await asyncio.to_thread(_run_chunked_import)
            await _sync_db_to_gcs()
            return {
                "event": imported_list[0],
                "events": imported_list,
                "imported_count": len(imported_list),
            }
        except BundleSlugConflictError as exc:
            raise HTTPException(status_code=409, detail=str(exc)) from exc
        except BundleValidationError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        finally:
            dest.unlink(missing_ok=True)
            await _cleanup_upload_chunks(upload_id, total_chunks)

    @app.delete(
        "/api/admin/events/import/{upload_id}",
        dependencies=[Depends(require_admin)],
    )
    async def admin_import_event_abort(
        upload_id: str,
        total_chunks: int = Query(default=0, ge=0, le=512),
    ) -> dict[str, Any]:
        _validate_upload_id(upload_id)
        await _cleanup_upload_chunks(upload_id, total_chunks)
        return {"ok": True}

    # ------------------------------------------------------------------
    # Admin Indexing & Live SSE Progress
    # ------------------------------------------------------------------
    @app.post("/api/admin/events/{event_id}/index", dependencies=[Depends(require_admin)])
    async def admin_start_index(event_id: int, body: StartIndexRequest) -> dict[str, Any]:
        event = db.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")

        # Persist updated folder_url/session_id if admin provided overrides.
        src_cfg = dict(event.get("source_config") or {})
        cfg_changed = False
        if body.source_url is not None and body.source_url.strip():
            key = "zip_url" if event["ingestion_mode"] == "zip_source" else "folder_url"
            src_cfg[key] = body.source_url.strip()
            cfg_changed = True
        if body.session_id is not None:
            src_cfg["session_id"] = body.session_id
            cfg_changed = True
        if cfg_changed:
            event = db.update_event(event_id, {"source_config": src_cfg}) or event

        job = indexer.start_event_index_job(
            event=event,
            resume=body.resume,
            min_confidence=body.min_confidence,
            source_url_override=body.source_url,
            session_id_override=body.session_id,
            msal_access_token=body.msal_access_token,
            max_items=body.max_items,
        )
        return {"job": job}

    @app.post("/api/admin/events/{event_id}/index-zip", dependencies=[Depends(require_admin)])
    async def admin_start_zip_upload_index(
        event_id: int,
        file: UploadFile = File(...),
        resume: bool = Form(default=True),
        min_confidence: Optional[float] = Form(default=None),
        keep_for_download: bool = Form(default=False),
    ) -> dict[str, Any]:
        event = db.get_event_by_id(event_id)
        if event is None:
            raise HTTPException(status_code=404, detail="Event not found.")

        effective_min_confidence = (
            float(event["min_confidence"]) if min_confidence is None else float(min_confidence)
        )

        # Stream uploaded zip to temp location (or persistent cache dir only if explicitly opted in).
        if keep_for_download:
            zip_dir = app_cfg.data_dir / "ephemeral_zips"
            zip_dir.mkdir(parents=True, exist_ok=True)
            dest = zip_dir / f"event_{event_id}_{sanitize_zip_filename(file.filename or 'upload.zip', 'upload.zip')}"
        else:
            fd, tmp_name = tempfile.mkstemp(prefix="epf_upload_", suffix=".zip")
            import os

            os.close(fd)
            dest = Path(tmp_name)

        max_bytes = app_cfg.max_zip_upload_mb * 1024 * 1024
        written = 0
        try:
            with dest.open("wb") as out:
                while chunk := await file.read(1024 * 1024):
                    written += len(chunk)
                    if written > max_bytes:
                        raise HTTPException(
                            status_code=413,
                            detail=f"ZIP upload exceeds {app_cfg.max_zip_upload_mb} MB limit.",
                        )
                    out.write(chunk)
        except Exception:
            dest.unlink(missing_ok=True)
            raise
        finally:
            await file.close()

        job = indexer.start_event_index_job(
            event=event,
            resume=resume,
            min_confidence=effective_min_confidence,
            local_zip_path=dest,
            cleanup_local_zip=not keep_for_download,
        )
        return {"job": job}

    @app.get("/api/admin/events/{event_id}/jobs", dependencies=[Depends(require_admin)])
    async def admin_list_jobs(event_id: int) -> dict[str, Any]:
        return {"jobs": db.list_jobs(event_id)}

    @app.get("/api/admin/events/{event_id}/jobs/{job_id}/stream", dependencies=[Depends(require_admin)])
    async def admin_stream_job(event_id: int, job_id: int) -> StreamingResponse:
        job = db.get_job(job_id)
        if job is None or int(job["event_id"]) != event_id:
            raise HTTPException(status_code=404, detail="Job not found.")

        async def _sse_gen():
            import json

            yield f"data: {json.dumps(job)}\n\n"
            if job["status"] in {"completed", "failed", "cancelled"}:
                return
            async for chunk in broker.subscribe(job_id):
                yield chunk

        return StreamingResponse(
            _sse_gen(),
            media_type="text/event-stream",
            headers={
                "Cache-Control": "no-cache",
                "Connection": "keep-alive",
                "X-Accel-Buffering": "no",
            },
        )

    @app.post("/api/admin/events/{event_id}/jobs/{job_id}/cancel", dependencies=[Depends(require_admin)])
    async def admin_cancel_job(event_id: int, job_id: int) -> dict[str, Any]:
        job = db.get_job(job_id)
        if job is None or int(job["event_id"]) != event_id:
            raise HTTPException(status_code=404, detail="Job not found.")
        indexer.cancel_job(job_id)
        return {"cancelling": True, "job_id": job_id}

    # ------------------------------------------------------------------
    # Admin MSAL OAuth Helpers (optional when tenant allows consent)
    # ------------------------------------------------------------------
    @app.get("/api/admin/msal/auth-url", dependencies=[Depends(require_admin)])
    async def admin_msal_auth_url() -> dict[str, Any]:
        try:
            return {"auth_url": build_msal_auth_url(app_cfg)}
        except ValueError as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.get("/api/admin/msal/callback")
    async def admin_msal_callback(code: str = Query(...)) -> JSONResponse:
        try:
            token_result = exchange_msal_code(code, app_cfg)
            return JSONResponse(
                {
                    "ok": True,
                    "access_token": token_result["access_token"],
                    "expires_in": token_result.get("expires_in", 3600),
                    "note": "Copy this delegated access token into the Event Indexing panel.",
                }
            )
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    # ------------------------------------------------------------------
    # Admin Cloud-Hosted Playwright Browser Sign-In & Cookie Handoff
    # ------------------------------------------------------------------
    @app.get("/api/admin/sessions", dependencies=[Depends(require_admin)])
    async def admin_list_sessions() -> dict[str, Any]:
        sessions = db.list_browser_sessions()
        for s in sessions:
            cached = session_renewer.get_cached_status(int(s["id"]))
            if cached:
                s["health_status"] = cached.get("status", "")
                s["health_valid"] = bool(cached.get("valid"))
                s["health_detail"] = cached.get("detail", "")
        return {"sessions": sessions}

    @app.post("/api/admin/sessions/renew-all", dependencies=[Depends(require_admin)])
    async def admin_renew_all_sessions() -> dict[str, Any]:
        results = await asyncio.to_thread(session_renewer.check_and_renew_all)
        if any(r.get("renewed") for r in results):
            await _sync_db_to_gcs()
        return {"results": results}

    @app.post("/api/admin/sessions/{session_id}/renew", dependencies=[Depends(require_admin)])
    async def admin_renew_session(
        session_id: int,
        force: bool = Query(default=False),
    ) -> dict[str, Any]:
        result = await asyncio.to_thread(
            session_renewer.check_and_renew,
            session_id,
            force_renew=force,
            allow_cooldown=False,
        )
        if result.get("renewed"):
            await _sync_db_to_gcs()
        return result

    @app.get("/api/admin/sessions/{session_id}/export", dependencies=[Depends(require_admin)])
    async def admin_export_session(session_id: int) -> dict[str, Any]:
        state = db.get_browser_storage_state(session_id)
        if state is None:
            raise HTTPException(status_code=404, detail="Session not found.")
        return {"session_id": session_id, "storage_state": state}

    @app.get("/api/admin/settings/credentials", dependencies=[Depends(require_admin)])
    async def admin_get_credentials_settings() -> dict[str, Any]:
        stored_m365 = db.get_encrypted_setting("m365_auto_credentials")
        env_email = (os.getenv("M365_AUTO_EMAIL", "") or app_cfg.m365_auto_email).strip()
        env_pw = (os.getenv("M365_AUTO_PASSWORD", "") or app_cfg.m365_auto_password).strip()
        if stored_m365 is not None and stored_m365[0].get("email") and stored_m365[0].get("password"):
            m365_info = {
                "configured": True,
                "email": str(stored_m365[0].get("email") or ""),
                "source": "admin_db",
                "updated_at": stored_m365[1],
            }
        elif env_email and env_pw:
            m365_info = {
                "configured": True,
                "email": env_email,
                "source": "env",
                "updated_at": "",
            }
        else:
            m365_info = {
                "configured": False,
                "email": "",
                "source": "none",
                "updated_at": "",
            }
        stored_admin = db.get_encrypted_setting("admin_password_override")
        return {
            "m365_auto": m365_info,
            "admin_password_overridden": bool(stored_admin and stored_admin[0].get("password")),
        }

    @app.put("/api/admin/settings/m365-auto", dependencies=[Depends(require_admin)])
    async def admin_update_m365_auto_settings(request: Request) -> dict[str, Any]:
        try:
            body = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON body.") from exc
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="Invalid JSON body.")

        email = str(body.get("email") or "").strip()
        password = str(body.get("password") or "").strip()
        test_now = bool(body.get("test_now", False))
        if not email or "@" not in email:
            raise HTTPException(status_code=400, detail="Enter a valid Microsoft 365 email address.")

        if not password:
            # Allow updating email while keeping previously saved password
            existing_db = db.get_encrypted_setting("m365_auto_credentials")
            if existing_db and existing_db[0].get("password"):
                password = str(existing_db[0]["password"])
            else:
                env_pw = (os.getenv("M365_AUTO_PASSWORD", "") or app_cfg.m365_auto_password).strip()
                if env_pw:
                    password = env_pw
        if not password:
            raise HTTPException(status_code=400, detail="Password is required.")

        updated_at = db.set_encrypted_setting(
            "m365_auto_credentials",
            {"email": email, "password": password},
        )
        session_renewer.reset_cooldowns()
        await _sync_db_to_gcs()

        renew_results: list[dict[str, Any]] | None = None
        if test_now:
            renew_results = await asyncio.to_thread(session_renewer.check_and_renew_all)
            if any(r.get("renewed") for r in renew_results):
                await _sync_db_to_gcs()

        return {
            "m365_auto": {
                "configured": True,
                "email": email,
                "source": "admin_db",
                "updated_at": updated_at,
            },
            "renew_results": renew_results,
        }

    @app.delete("/api/admin/settings/m365-auto", dependencies=[Depends(require_admin)])
    async def admin_clear_m365_auto_settings() -> dict[str, Any]:
        db.delete_encrypted_setting("m365_auto_credentials")
        session_renewer.reset_cooldowns()
        await _sync_db_to_gcs()
        return {"ok": True}

    @app.put("/api/admin/settings/admin-password", dependencies=[Depends(require_admin)])
    async def admin_update_dashboard_password(
        request: Request,
        response: Response,
    ) -> dict[str, Any]:
        try:
            body = await request.json()
        except Exception as exc:
            raise HTTPException(status_code=400, detail="Invalid JSON body.") from exc
        if not isinstance(body, dict):
            raise HTTPException(status_code=400, detail="Invalid JSON body.")

        current_pw = str(body.get("current_password") or "")
        new_pw = str(body.get("new_password") or "").strip()
        if not verify_admin_secret(
            current_pw,
            app_cfg,
            db_override_password=_get_admin_password_override(),
        ):
            raise HTTPException(status_code=400, detail="Current admin password is incorrect.")
        if len(new_pw) < 6:
            raise HTTPException(
                status_code=400,
                detail="New admin password must be at least 6 characters.",
            )

        db.set_encrypted_setting("admin_password_override", {"password": new_pw})
        token = create_session_token(app_cfg)
        set_admin_cookie(response, token, app_cfg)
        await _sync_db_to_gcs()
        return {"ok": True}

    @app.post("/api/admin/sessions/import", dependencies=[Depends(require_admin)], status_code=201)
    async def admin_import_session(body: SessionImportRequest) -> dict[str, Any]:
        try:
            normalized = normalize_storage_state(body.storage_state_json)
        except (ValueError, Exception) as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc
        session = db.save_browser_session(
            label=body.label,
            storage_state=normalized,
            provider="microsoft",
            account_hint=body.account_hint,
        )
        await _sync_db_to_gcs()
        return {"session": session}

    @app.delete("/api/admin/sessions/{session_id}", dependencies=[Depends(require_admin)])
    async def admin_delete_session(session_id: int) -> dict[str, Any]:
        if not db.delete_browser_session(session_id):
            raise HTTPException(status_code=404, detail="Session not found.")
        await _sync_db_to_gcs()
        return {"deleted": True, "id": session_id}

    @app.get("/api/admin/browser/status", dependencies=[Depends(require_admin)])
    async def admin_browser_status() -> dict[str, Any]:
        return browser_mgr.status()

    @app.post("/api/admin/browser/start", dependencies=[Depends(require_admin)])
    async def admin_browser_start(body: BrowserStartRequest) -> dict[str, Any]:
        try:
            return await browser_mgr.start(url=body.url, label=body.label)
        except Exception as exc:
            raise HTTPException(
                status_code=500,
                detail=f"Could not launch Chromium browser: {exc}",
            ) from exc

    @app.get("/api/admin/browser/screenshot", dependencies=[Depends(require_admin)])
    async def admin_browser_screenshot() -> Response:
        try:
            jpeg = await browser_mgr.screenshot()
            return Response(
                content=jpeg,
                media_type="image/jpeg",
                headers={"Cache-Control": "no-store"},
            )
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/admin/browser/action", dependencies=[Depends(require_admin)])
    async def admin_browser_action(body: BrowserActionRequest) -> dict[str, Any]:
        try:
            return await browser_mgr.perform_action(
                action=body.action,
                x=body.x,
                y=body.y,
                text=body.text,
                key=body.key,
                delta_y=body.delta_y,
                url=body.url,
            )
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/admin/browser/save", dependencies=[Depends(require_admin)])
    async def admin_browser_save(body: BrowserSaveRequest) -> dict[str, Any]:
        try:
            state = await browser_mgr.capture_storage_state()
            session = db.save_browser_session(
                label=body.label,
                storage_state=state,
                provider="microsoft",
                account_hint=body.account_hint,
            )
            await browser_mgr.close()
            await _sync_db_to_gcs()
            return {"session": session}
        except Exception as exc:
            raise HTTPException(status_code=400, detail=str(exc)) from exc

    @app.post("/api/admin/browser/close", dependencies=[Depends(require_admin)])
    async def admin_browser_close() -> dict[str, Any]:
        await browser_mgr.close()
        return {"active": False}

    # ------------------------------------------------------------------
    # Static Frontend Serving (SPA fallback for /admin, /e/<slug>, /)
    # ------------------------------------------------------------------
    dist_dir = app_cfg.frontend_dist
    if dist_dir.exists() and (dist_dir / "index.html").exists():
        dist_root = dist_dir.resolve()
        assets_dir = dist_dir / "assets"
        if assets_dir.exists():
            app.mount("/assets", StaticFiles(directory=str(assets_dir)), name="assets")

        @app.get("/{full_path:path}")
        async def serve_spa(full_path: str) -> Response:
            if full_path.startswith("api/"):
                raise HTTPException(status_code=404, detail="API route not found.")
            if "\x00" in full_path:
                raise HTTPException(status_code=400, detail="Invalid path.")
            try:
                candidate = (dist_dir / full_path).resolve()
            except (ValueError, OSError) as exc:
                raise HTTPException(status_code=400, detail="Invalid path.") from exc
            if (
                full_path
                and candidate.is_relative_to(dist_root)
                and candidate.is_file()
            ):
                return FileResponse(str(candidate))
            return FileResponse(str(dist_dir / "index.html"))

    return app


app = create_app()
