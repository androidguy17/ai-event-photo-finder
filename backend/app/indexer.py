"""Zero-bloat stream-and-delete face indexer with resumability and SSE progress events."""

from __future__ import annotations

import asyncio
from collections import deque
from concurrent.futures import Future, ThreadPoolExecutor
import json
import logging
import tempfile
from io import BytesIO
from pathlib import Path
from typing import Any, AsyncIterator, Callable

import cv2
import httpx
import numpy as np
from PIL import Image, ImageOps

from app.config import Settings, settings
from app.database import Database, utc_now_iso
from app.face_engine import FaceEngine, decode_image_bytes
from app.ingestion.base import PhotoCandidate
from app.ingestion.onedrive_graph import enumerate_onedrive_link
from app.ingestion.playwright_auth import enumerate_sharepoint_folder_with_session
from app.ingestion.zip_source import (
    download_remote_zip_to_temp,
    enumerate_local_zip,
    normalize_remote_zip_url,
)

logger = logging.getLogger(__name__)


def make_webp_thumbnail_from_bgr(
    image_bgr: np.ndarray, max_width: int = 320, quality: int = 75
) -> tuple[bytes, int, int]:
    """Create a ~300px wide compressed WebP thumbnail from an already-decoded BGR array."""
    orig_h, orig_w = image_bgr.shape[:2]
    if orig_w > max_width:
        new_h = max(1, int(orig_h * (max_width / orig_w)))
        resized = cv2.resize(image_bgr, (max_width, new_h), interpolation=cv2.INTER_AREA)
    else:
        resized = image_bgr

    rgb = cv2.cvtColor(resized, cv2.COLOR_BGR2RGB)
    pil_img = Image.fromarray(rgb)
    out = BytesIO()
    pil_img.save(out, format="WEBP", quality=quality, method=4)
    thumb = out.getvalue()
    # Gently lower quality once if thumbnail exceeds 32 KB on busy textures.
    if len(thumb) > 32 * 1024 and quality > 55:
        out = BytesIO()
        pil_img.save(out, format="WEBP", quality=55, method=4)
        thumb = out.getvalue()
    return thumb, orig_w, orig_h


def make_webp_thumbnail(
    image_bytes: bytes, max_width: int = 320, quality: int = 75
) -> tuple[bytes, int, int]:
    """Create a ~300px wide compressed WebP thumbnail (~15-25 KB) in memory."""
    from app.face_engine import register_heif_support

    register_heif_support()
    with Image.open(BytesIO(image_bytes)) as img:
        img = ImageOps.exif_transpose(img)
        orig_w, orig_h = img.size
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        elif img.mode == "L":
            img = img.convert("RGB")

        if orig_w > max_width:
            new_h = max(1, int(orig_h * (max_width / orig_w)))
            img = img.resize((max_width, new_h), Image.Resampling.LANCZOS)

        out = BytesIO()
        img.save(out, format="WEBP", quality=quality, method=4)
        thumb = out.getvalue()
        # Gently lower quality once if thumbnail exceeds 32 KB on busy textures.
        if len(thumb) > 32 * 1024 and quality > 55:
            out = BytesIO()
            img.save(out, format="WEBP", quality=55, method=4)
            thumb = out.getvalue()
        return thumb, orig_w, orig_h


def _build_cookie_jar(storage_state: dict[str, Any] | None) -> httpx.Cookies:
    jar = httpx.Cookies()
    if not storage_state:
        return jar
    for c in storage_state.get("cookies", []):
        if c.get("name") and c.get("value") is not None:
            jar.set(
                c["name"],
                c["value"],
                domain=c.get("domain", ""),
                path=c.get("path", "/"),
            )
    return jar


class ProgressBroker:
    """In-memory pub/sub broker streaming live job progress to Admin UI via SSE."""

    def __init__(self) -> None:
        self._subscribers: dict[int, list[asyncio.Queue[dict[str, Any]]]] = {}

    def publish(self, job_id: int, event_payload: dict[str, Any]) -> None:
        queues = self._subscribers.get(job_id, [])
        for q in list(queues):
            try:
                q.put_nowait(event_payload)
            except asyncio.QueueFull:
                pass

    async def subscribe(self, job_id: int) -> AsyncIterator[str]:
        queue: asyncio.Queue[dict[str, Any]] = asyncio.Queue(maxsize=200)
        self._subscribers.setdefault(job_id, []).append(queue)
        try:
            while True:
                payload = await queue.get()
                yield f"data: {json.dumps(payload)}\n\n"
                if payload.get("status") in {"completed", "failed", "cancelled"}:
                    break
        finally:
            subs = self._subscribers.get(job_id, [])
            if queue in subs:
                subs.remove(queue)
            if not subs:
                self._subscribers.pop(job_id, None)


class PhotoIndexer:
    """Orchestrates stream-and-delete indexing for OneDrive, Playwright SSO, and ZIP sources."""

    def __init__(
        self,
        db: Database,
        face_engine: FaceEngine,
        cfg: Settings = settings,
        broker: ProgressBroker | None = None,
    ) -> None:
        self.db = db
        self.face_engine = face_engine
        self.cfg = cfg
        self.broker = broker or ProgressBroker()
        self._active_tasks: dict[int, asyncio.Task[None]] = {}
        self._cancelled_jobs: set[int] = set()

    def cancel_job(self, job_id: int) -> None:
        self._cancelled_jobs.add(job_id)

    def _emit_job(self, job_id: int, event_id: int) -> dict[str, Any] | None:
        job = self.db.get_job(job_id)
        if job is not None:
            self.broker.publish(job_id, job)
        return job

    def _fetch_and_prepare_candidate(
        self,
        candidate: PhotoCandidate,
        client: httpx.Client,
        byte_fetcher: Callable[[PhotoCandidate], bytes] | None,
    ) -> tuple[np.ndarray, bytes, int, int]:
        """Download, decode once with EXIF orientation, and build WebP thumbnail in memory.

        When a high-resolution server-side preview_url is available (e.g. SharePoint
        getpreview.ashx?resolution=6), uses it only if it returns an image at least as
        large as max(det_size, 1200)px (for large originals), otherwise transparently
        falls back to the full-resolution download_url so face accuracy is never degraded.
        """
        raw_bytes: bytes | None = None
        if byte_fetcher is not None:
            raw_bytes = byte_fetcher(candidate)
        elif candidate.fetcher is not None:
            raw_bytes = candidate.fetcher()
        elif candidate.preview_url and self.cfg.index_use_preview and candidate.download_url:
            try:
                resp = client.get(candidate.preview_url)
                ctype = (resp.headers.get("content-type") or "").lower()
                if resp.status_code == 200 and ctype.startswith("image/") and resp.content:
                    preview_img = decode_image_bytes(resp.content)
                    ph, pw = preview_img.shape[:2]
                    min_long_edge = max(int(self.cfg.det_size), 1200)
                    original_is_large = candidate.size_bytes == 0 or candidate.size_bytes > 500_000
                    if max(pw, ph) >= min_long_edge or not original_is_large:
                        thumb_webp, _, _ = make_webp_thumbnail_from_bgr(
                            preview_img,
                            max_width=self.cfg.thumbnail_max_width,
                            quality=self.cfg.thumbnail_quality,
                        )
                        max_work_edge = max(int(self.cfg.det_size) * 2, 1920)
                        long_edge = max(pw, ph)
                        if long_edge > max_work_edge:
                            scale = max_work_edge / float(long_edge)
                            preview_img = cv2.resize(
                                preview_img,
                                (max(1, int(pw * scale)), max(1, int(ph * scale))),
                                interpolation=cv2.INTER_AREA,
                            )
                        return preview_img, thumb_webp, pw, ph
                    del preview_img
            except Exception:
                pass

        if raw_bytes is None:
            if candidate.download_url:
                resp = client.get(candidate.download_url)
                resp.raise_for_status()
                raw_bytes = resp.content
            else:
                raise ValueError("Candidate has no downloadable source URL or fetcher.")

        try:
            img = decode_image_bytes(raw_bytes)
        finally:
            raw_bytes = None

        height, width = img.shape[:2]
        thumb_webp, _, _ = make_webp_thumbnail_from_bgr(
            img,
            max_width=self.cfg.thumbnail_max_width,
            quality=self.cfg.thumbnail_quality,
        )
        # Pre-downscale oversized DSLR photos (>1920px) on worker threads before
        # face detection (RetinaFace det_size=640 sees zero accuracy loss above 1920px,
        # while memory bandwidth and inference prep drop dramatically).
        max_work_edge = max(int(self.cfg.det_size) * 2, 1920)
        long_edge = max(width, height)
        if long_edge > max_work_edge:
            scale = max_work_edge / float(long_edge)
            img = cv2.resize(
                img,
                (max(1, int(width * scale)), max(1, int(height * scale))),
                interpolation=cv2.INTER_AREA,
            )
        return img, thumb_webp, width, height

    def index_candidates_sync(
        self,
        *,
        event_id: int,
        job_id: int,
        candidates: list[PhotoCandidate],
        min_confidence: float = 0.5,
        resume: bool = True,
        cookies: httpx.Cookies | None = None,
        extra_headers: dict[str, str] | None = None,
        byte_fetcher: Callable[[PhotoCandidate], bytes] | None = None,
    ) -> dict[str, Any]:
        """Pipeline concurrent download/decode with stream-and-delete face indexing."""
        existing_keys = self.db.get_indexed_source_keys(event_id) if resume else set()
        total = len(candidates)
        processed = 0
        indexed = 0
        skipped = 0
        errors = 0
        faces_found = 0
        error_log: list[str] = []

        self.db.update_job(
            job_id,
            status="running",
            total_items=total,
            processed_items=0,
            indexed_items=0,
            skipped_items=0,
            error_items=0,
            faces_found=0,
            current_file="",
            error_log=[],
        )
        self._emit_job(job_id, event_id)

        # Fast-skip already-indexed items in memory (batched DB/SSE updates instead of per-item commits).
        pending: list[PhotoCandidate] = []
        for candidate in candidates:
            if job_id in self._cancelled_jobs:
                self.db.update_job(
                    job_id,
                    status="cancelled",
                    processed_items=processed,
                    skipped_items=skipped,
                    current_file="",
                    finished_at=utc_now_iso(),
                )
                self._cancelled_jobs.discard(job_id)
                return self._emit_job(job_id, event_id) or {}

            if resume and candidate.source_key in existing_keys:
                processed += 1
                skipped += 1
                if skipped % 50 == 0:
                    self.db.update_job(
                        job_id,
                        processed_items=processed,
                        skipped_items=skipped,
                        current_file=f"Skipping already indexed ({skipped})...",
                    )
                    self._emit_job(job_id, event_id)
            else:
                pending.append(candidate)

        if skipped > 0:
            self.db.update_job(
                job_id,
                processed_items=processed,
                skipped_items=skipped,
                current_file=f"Skipped {skipped} already indexed",
            )
            self._emit_job(job_id, event_id)

        headers = {"User-Agent": "Mozilla/5.0 (compatible; AIEventPhotoFinder/1.0)"}
        if extra_headers:
            headers.update(extra_headers)

        workers = max(1, int(self.cfg.index_concurrency))
        prefetch = 1 if workers == 1 else max(2, min(12, workers * 2))

        with httpx.Client(
            follow_redirects=True,
            timeout=self.cfg.http_timeout_seconds,
            cookies=cookies,
            headers=headers,
            limits=httpx.Limits(
                max_connections=workers + 2,
                max_keepalive_connections=workers,
            ),
        ) as client, ThreadPoolExecutor(max_workers=workers) as pool:
            pending_iter = iter(pending)
            inflight: deque[
                tuple[PhotoCandidate, Future[tuple[np.ndarray, bytes, int, int]]]
            ] = deque()

            def _enqueue_next() -> None:
                try:
                    nxt = next(pending_iter)
                except StopIteration:
                    return
                fut = pool.submit(self._fetch_and_prepare_candidate, nxt, client, byte_fetcher)
                inflight.append((nxt, fut))

            for _ in range(min(prefetch, len(pending))):
                _enqueue_next()

            while inflight:
                if job_id in self._cancelled_jobs:
                    for _, pending_fut in inflight:
                        pending_fut.cancel()
                    inflight.clear()
                    self.db.update_job(
                        job_id,
                        status="cancelled",
                        processed_items=processed,
                        indexed_items=indexed,
                        skipped_items=skipped,
                        error_items=errors,
                        faces_found=faces_found,
                        current_file="",
                        finished_at=utc_now_iso(),
                    )
                    self._cancelled_jobs.discard(job_id)
                    return self._emit_job(job_id, event_id) or {}

                candidate, fut = inflight.popleft()
                _enqueue_next()

                processed += 1
                # Emit start progress immediately on the first photo, then batch DB commits
                # at the end of every 3rd photo (plus the final photo) to cut SQLite lock overhead.
                if processed == 1:
                    self.db.update_job(
                        job_id,
                        processed_items=processed,
                        current_file=candidate.filename,
                    )
                    self._emit_job(job_id, event_id)

                img: np.ndarray | None = None
                try:
                    img, thumb_webp, width, height = fut.result()
                    faces = self.face_engine.extract_faces(
                        img, min_confidence=min_confidence
                    )
                    face_records = [
                        {
                            "embedding": f.embedding,
                            "det_score": f.det_score,
                            "bbox": f.bbox,
                        }
                        for f in faces
                    ]

                    self.db.save_indexed_photo(
                        event_id=event_id,
                        source_key=candidate.source_key,
                        filename=candidate.filename,
                        source_url=candidate.download_url,
                        open_url=candidate.open_url or candidate.download_url,
                        source_type=candidate.source_type,
                        source_meta=candidate.source_meta,
                        thumbnail_webp=thumb_webp,
                        width=width,
                        height=height,
                        faces=face_records,
                        status="indexed",
                    )
                    indexed += 1
                    faces_found += len(face_records)
                    existing_keys.add(candidate.source_key)
                except Exception as exc:
                    errors += 1
                    msg = f"{candidate.filename}: {exc}"
                    logger.warning("Skipping corrupt/unreadable photo (%s)", msg)
                    error_log.append(msg)
                    if len(error_log) > 100:
                        error_log = error_log[-100:]
                    self.db.save_indexed_photo(
                        event_id=event_id,
                        source_key=candidate.source_key,
                        filename=candidate.filename,
                        source_url=candidate.download_url,
                        open_url=candidate.open_url or candidate.download_url,
                        source_type=candidate.source_type,
                        source_meta=candidate.source_meta,
                        thumbnail_webp=None,
                        width=0,
                        height=0,
                        faces=[],
                        status="error",
                        error_message=str(exc)[:300],
                    )
                finally:
                    # Immediately drop decoded full-resolution image array from RAM.
                    img = None

                if processed == 1 or processed % 3 == 0 or not inflight:
                    self.db.update_job(
                        job_id,
                        processed_items=processed,
                        indexed_items=indexed,
                        skipped_items=skipped,
                        error_items=errors,
                        faces_found=faces_found,
                        current_file=candidate.filename,
                        error_log=error_log,
                    )
                    self._emit_job(job_id, event_id)

        final_job = self.db.update_job(
            job_id,
            status="completed",
            processed_items=processed,
            indexed_items=indexed,
            skipped_items=skipped,
            error_items=errors,
            faces_found=faces_found,
            current_file="",
            error_log=error_log,
            finished_at=utc_now_iso(),
        )
        self._emit_job(job_id, event_id)
        return final_job or {}

    def start_event_index_job(
        self,
        *,
        event: dict[str, Any],
        resume: bool = True,
        min_confidence: float | None = None,
        source_url_override: str | None = None,
        session_id_override: int | None = None,
        msal_access_token: str | None = None,
        max_items: int | None = None,
        local_zip_path: Path | None = None,
        cleanup_local_zip: bool = True,
    ) -> dict[str, Any]:
        event_id = int(event["id"])
        job = self.db.create_job(event_id=event_id, total_items=0)
        job_id = int(job["id"])

        async def _runner() -> None:
            temp_dir: tempfile.TemporaryDirectory[str] | None = None
            try:
                mode = event["ingestion_mode"]
                src_cfg = dict(event.get("source_config") or {})
                conf = float(min_confidence if min_confidence is not None else event["min_confidence"])
                folder_url = (source_url_override or src_cfg.get("folder_url") or src_cfg.get("zip_url") or "").strip()
                session_id = session_id_override or src_cfg.get("session_id")
                extra_headers: dict[str, str] = {}
                cookies: httpx.Cookies | None = None

                self.db.update_job(job_id, status="running", current_file="Discovering images...")
                self._emit_job(job_id, event_id)

                candidates: list[PhotoCandidate] = []
                if local_zip_path is not None:
                    candidates = await asyncio.to_thread(
                        enumerate_local_zip,
                        local_zip_path,
                        keep_for_download=not cleanup_local_zip,
                        max_items=max_items,
                    )
                elif mode == "onedrive_link":
                    if msal_access_token:
                        extra_headers["Authorization"] = f"Bearer {msal_access_token}"
                    candidates = await enumerate_onedrive_link(
                        folder_url,
                        access_token=msal_access_token,
                        timeout=self.cfg.http_timeout_seconds,
                        max_items=max_items,
                    )
                elif mode == "playwright_sso":
                    if not session_id:
                        raise ValueError(
                            "No Microsoft 365 browser session selected. Sign in first or import cookies."
                        )
                    storage_state = self.db.get_browser_storage_state(int(session_id))
                    if not storage_state:
                        raise ValueError("Selected browser session was not found or expired.")
                    cookies = _build_cookie_jar(storage_state)
                    candidates = await enumerate_sharepoint_folder_with_session(
                        folder_url,
                        storage_state,
                        headless=self.cfg.playwright_headless,
                        timeout_ms=self.cfg.playwright_timeout_ms,
                        max_items=max_items,
                    )
                elif mode == "zip_source":
                    if not folder_url:
                        raise ValueError("Upload a .zip file or provide a direct ZIP download URL.")
                    temp_dir = tempfile.TemporaryDirectory(prefix="epf_zip_")
                    zip_file = Path(temp_dir.name) / "source.zip"
                    if session_id:
                        cookies = _build_cookie_jar(
                            self.db.get_browser_storage_state(int(session_id))
                        )
                    await download_remote_zip_to_temp(
                        folder_url,
                        zip_file,
                        timeout=max(self.cfg.http_timeout_seconds, 120.0),
                        cookies=cookies,
                    )
                    direct_url = normalize_remote_zip_url(folder_url)
                    candidates = await asyncio.to_thread(
                        enumerate_local_zip,
                        zip_file,
                        keep_for_download=False,
                        max_items=max_items,
                    )
                    for c in candidates:
                        c.download_url = direct_url
                        c.open_url = folder_url
                        c.source_meta["zip_url"] = direct_url
                        c.source_key = f"zip:{direct_url}:{c.source_meta.get('zip_member', '')}"
                else:
                    raise ValueError(f"Unsupported ingestion mode: {mode}")

                await asyncio.to_thread(
                    self.index_candidates_sync,
                    event_id=event_id,
                    job_id=job_id,
                    candidates=candidates,
                    min_confidence=conf,
                    resume=resume,
                    cookies=cookies,
                    extra_headers=extra_headers,
                )
            except Exception as exc:
                logger.exception("Indexing job %d failed: %s", job_id, exc)
                self.db.update_job(
                    job_id,
                    status="failed",
                    current_file="",
                    error_log=[str(exc)],
                    finished_at=utc_now_iso(),
                )
                self._emit_job(job_id, event_id)
            finally:
                if temp_dir is not None:
                    temp_dir.cleanup()
                if local_zip_path is not None and cleanup_local_zip:
                    try:
                        local_zip_path.unlink(missing_ok=True)
                    except OSError:
                        pass
                self._active_tasks.pop(job_id, None)

        task = asyncio.create_task(_runner())
        self._active_tasks[job_id] = task
        return job
