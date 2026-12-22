"""InsightFace (buffalo_l) face detection & embedding engine with CUDA/CPU auto-selection."""

from __future__ import annotations

import logging
import threading
from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np

from app.config import Settings, settings

logger = logging.getLogger(__name__)


@dataclass
class DetectedFace:
    embedding: np.ndarray  # float32[512], L2-normalized
    det_score: float
    bbox: list[float]


def select_onnx_providers() -> tuple[list[str], int]:
    """Select CUDAExecutionProvider when available, falling back cleanly to CPU."""
    try:
        import onnxruntime as ort

        available = ort.get_available_providers()
    except Exception:
        return ["CPUExecutionProvider"], -1

    if "CUDAExecutionProvider" in available:
        return ["CUDAExecutionProvider", "CPUExecutionProvider"], 0
    return ["CPUExecutionProvider"], -1


def decode_image_bytes(image_bytes: bytes) -> np.ndarray:
    """Decode raw image bytes strictly in memory into a BGR OpenCV ndarray."""
    if not image_bytes:
        raise ValueError("Empty image payload.")
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is None or img.size == 0:
        raise ValueError("Unable to decode image data (corrupt or unsupported format).")
    return img


def normalize_embedding(vector: np.ndarray) -> np.ndarray:
    vec = np.asarray(vector, dtype=np.float32).reshape(-1)
    norm = float(np.linalg.norm(vec))
    if norm > 1e-12:
        vec = vec / norm
    return vec


class FaceEngine:
    """Lazy-loading InsightFace buffalo_l wrapper safe for concurrent FastAPI usage."""

    def __init__(self, cfg: Settings = settings) -> None:
        self.cfg = cfg
        self._app: Any = None
        self._lock = threading.Lock()
        self.providers: list[str] = []
        self.ctx_id: int = -1

    @property
    def is_loaded(self) -> bool:
        return self._app is not None

    def get_status(self) -> dict[str, Any]:
        providers, ctx_id = (
            (self.providers, self.ctx_id) if self.providers else select_onnx_providers()
        )
        return {
            "model": self.cfg.insightface_model,
            "loaded": self.is_loaded,
            "providers": providers,
            "device": "cuda" if ctx_id == 0 else "cpu",
        }

    def load(self) -> None:
        if self._app is not None:
            return
        with self._lock:
            if self._app is not None:
                return
            from insightface.app import FaceAnalysis

            self.providers, self.ctx_id = select_onnx_providers()
            kwargs: dict[str, Any] = {
                "name": self.cfg.insightface_model,
                "providers": self.providers,
            }
            if self.cfg.insightface_home:
                kwargs["root"] = self.cfg.insightface_home

            logger.info(
                "Loading InsightFace model '%s' with providers=%s (ctx_id=%d)",
                self.cfg.insightface_model,
                self.providers,
                self.ctx_id,
            )
            app = FaceAnalysis(**kwargs)
            app.prepare(
                ctx_id=self.ctx_id,
                det_size=(self.cfg.det_size, self.cfg.det_size),
            )
            self._app = app
            logger.info("InsightFace model '%s' ready.", self.cfg.insightface_model)

    def extract_faces(
        self, image_bgr: np.ndarray, min_confidence: float = 0.5
    ) -> list[DetectedFace]:
        """Extract all faces meeting min_confidence and return normalized embeddings."""
        self.load()
        with self._lock:
            raw_faces = self._app.get(image_bgr)

        results: list[DetectedFace] = []
        for face in raw_faces:
            score = float(getattr(face, "det_score", 0.0))
            if score < min_confidence:
                continue
            emb = getattr(face, "normed_embedding", None)
            if emb is None:
                emb = getattr(face, "embedding", None)
            if emb is None:
                continue
            normed = normalize_embedding(emb)
            bbox_raw = getattr(face, "bbox", [])
            bbox = [round(float(x), 1) for x in bbox_raw] if len(bbox_raw) else []
            results.append(DetectedFace(embedding=normed, det_score=score, bbox=bbox))
        results.sort(key=lambda f: f.det_score, reverse=True)
        return results

    def extract_faces_from_bytes(
        self, image_bytes: bytes, min_confidence: float = 0.5
    ) -> tuple[list[DetectedFace], int, int]:
        """Decode image in memory, extract faces, return (faces, width, height)."""
        img = decode_image_bytes(image_bytes)
        height, width = img.shape[:2]
        try:
            faces = self.extract_faces(img, min_confidence=min_confidence)
        finally:
            del img
        return faces, width, height
