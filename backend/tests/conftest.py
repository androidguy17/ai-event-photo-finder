"""Shared pytest fixtures using deterministic synthetic embeddings and real JPEG images."""

from __future__ import annotations

from io import BytesIO
from pathlib import Path
from typing import Any

import numpy as np
import pytest
from PIL import Image

from app.config import Settings
from app.database import Database
from app.face_engine import DetectedFace, FaceEngine, decode_image_bytes, normalize_embedding
from app.main import create_app


def make_jpeg_bytes(color: tuple[int, int, int] = (40, 120, 160), size: tuple[int, int] = (900, 600)) -> bytes:
    """Create a real valid JPEG image in memory."""
    img = Image.new("RGB", size, color=color)
    out = BytesIO()
    img.save(out, format="JPEG", quality=92)
    return out.getvalue()


def make_unit_vec(seed: int, dim: int = 512) -> np.ndarray:
    rng = np.random.default_rng(seed)
    v = rng.standard_normal(dim).astype(np.float32)
    return normalize_embedding(v)


def make_similar_vec(base: np.ndarray, noise_scale: float = 0.08, seed: int = 99) -> np.ndarray:
    rng = np.random.default_rng(seed)
    noisy = base + rng.standard_normal(base.shape).astype(np.float32) * noise_scale
    return normalize_embedding(noisy)


class FakeFaceEngine:
    """Deterministic stub FaceEngine for fast unit/integration tests."""

    def __init__(self, embedding_map: dict[bytes, list[DetectedFace]] | None = None) -> None:
        self.embedding_map = embedding_map or {}
        self.default_faces: list[DetectedFace] = [
            DetectedFace(embedding=make_unit_vec(1), det_score=0.92, bbox=[10, 10, 120, 120])
        ]
        self.call_count = 0

    @property
    def is_loaded(self) -> bool:
        return True

    def get_status(self) -> dict[str, Any]:
        return {
            "model": "buffalo_l-fake",
            "det_size": 960,
            "loaded": True,
            "providers": ["CPUExecutionProvider"],
            "device": "cpu",
        }

    def load(self) -> None:
        pass

    def extract_faces(
        self,
        image_bgr: np.ndarray,
        min_confidence: float = 0.5,
        min_face_px: int = 24,
    ) -> list[DetectedFace]:
        self.call_count += 1
        # Derive deterministic face vector from average pixel color if not explicitly mapped.
        mean_rgb = image_bgr.mean(axis=(0, 1))
        seed = int(mean_rgb[2])  # Red channel acts as synthetic identity selector in tests.
        if seed >= 250:
            return []  # Simulate "no face found" image (tolerating JPEG rounding).
        vec = make_unit_vec(seed)
        bbox = [20, 20, 200, 200]
        if min_face_px > 0 and ((bbox[2] - bbox[0]) < min_face_px or (bbox[3] - bbox[1]) < min_face_px):
            return []
        return [
            f
            for f in [DetectedFace(embedding=vec, det_score=0.95, bbox=bbox)]
            if f.det_score >= min_confidence
        ]

    def extract_query_embedding_tta(
        self,
        image_bgr: np.ndarray,
        min_confidence: float = 0.35,
        min_face_px: int = 32,
    ) -> tuple[np.ndarray | None, float, int]:
        return FaceEngine.extract_query_embedding_tta(
            self,  # type: ignore[arg-type]
            image_bgr,
            min_confidence=min_confidence,
            min_face_px=min_face_px,
        )

    def extract_faces_from_bytes(
        self,
        image_bytes: bytes,
        min_confidence: float = 0.5,
        min_face_px: int = 24,
    ) -> tuple[list[DetectedFace], int, int]:
        img = decode_image_bytes(image_bytes)
        h, w = img.shape[:2]
        if image_bytes in self.embedding_map:
            faces = [
                f
                for f in self.embedding_map[image_bytes]
                if f.det_score >= min_confidence
                and (
                    len(f.bbox) != 4
                    or min_face_px <= 0
                    or ((f.bbox[2] - f.bbox[0]) >= min_face_px and (f.bbox[3] - f.bbox[1]) >= min_face_px)
                )
            ]
            return faces, w, h
        return self.extract_faces(img, min_confidence=min_confidence, min_face_px=min_face_px), w, h


@pytest.fixture
def test_settings(tmp_path: Path) -> Settings:
    return Settings(
        data_dir=tmp_path / "data",
        frontend_dist=tmp_path / "no_frontend",
        admin_password="test-secret-password",
        session_secret="test-session-secret-key-for-hmac-and-fernet",
    )


@pytest.fixture
def test_db(test_settings: Settings) -> Database:
    return Database(test_settings.db_path, test_settings.session_secret)


@pytest.fixture
def fake_engine() -> FakeFaceEngine:
    return FakeFaceEngine()


@pytest.fixture
def test_app(test_settings: Settings, fake_engine: FakeFaceEngine):
    return create_app(cfg=test_settings, face_engine=fake_engine)
