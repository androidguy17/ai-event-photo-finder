"""Unit tests for FaceEngine EXIF orientation, min_face_px filtering, status/logging, and guarded TTA."""

from __future__ import annotations

import logging
from io import BytesIO
from types import SimpleNamespace

import numpy as np
import pytest
from PIL import Image

from app.config import Settings
from app.face_engine import (
    DetectedFace,
    FaceEngine,
    bbox_iou,
    decode_image_bytes,
    normalize_embedding,
)
from tests.conftest import make_similar_vec, make_unit_vec


def _make_oriented_jpeg(orientation: int) -> bytes:
    """Create a 120x60 RGB image with a bright red marker in the top-left corner and EXIF orientation."""
    img = Image.new("RGB", (120, 60), color=(20, 40, 80))
    # Paint top-left 20x20 block bright red (RGB -> BGR (0, 0, 255)).
    for y in range(20):
        for x in range(20):
            img.putpixel((x, y), (255, 0, 0))
    exif = Image.Exif()
    exif[274] = orientation
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=98, exif=exif.tobytes())
    return buf.getvalue()


def test_decode_image_bytes_applies_exif_orientation_6_and_3():
    # orientation=6 rotates raw 120x60 image 90 degrees CW -> upright 60x120 (H=120, W=60),
    # moving the raw top-left marker to the top-right corner.
    raw_6 = _make_oriented_jpeg(orientation=6)
    decoded_6 = decode_image_bytes(raw_6)
    assert decoded_6.shape[:2] == (120, 60)
    top_right_6 = decoded_6[0:15, 45:60].mean(axis=(0, 1))
    top_left_6 = decoded_6[0:15, 0:15].mean(axis=(0, 1))
    assert top_right_6[2] > 200 and top_right_6[0] < 60
    assert top_left_6[2] < 80

    # orientation=3 rotates raw 120x60 image 180 degrees -> upright 60x120 (H=60, W=120),
    # moving the raw top-left marker to the bottom-right corner.
    raw_3 = _make_oriented_jpeg(orientation=3)
    decoded_3 = decode_image_bytes(raw_3)
    assert decoded_3.shape[:2] == (60, 120)
    bottom_right_3 = decoded_3[45:60, 105:120].mean(axis=(0, 1))
    top_left_3 = decoded_3[0:15, 0:15].mean(axis=(0, 1))
    assert bottom_right_3[2] > 200 and bottom_right_3[0] < 60
    assert top_left_3[2] < 80

    # orientation=1 leaves raw dimensions and top-left marker unchanged.
    raw_1 = _make_oriented_jpeg(orientation=1)
    decoded_1 = decode_image_bytes(raw_1)
    assert decoded_1.shape[:2] == (60, 120)
    top_left_1 = decoded_1[0:15, 0:15].mean(axis=(0, 1))
    assert top_left_1[2] > 200


def test_decode_image_bytes_rejects_empty_and_corrupt():
    with pytest.raises(ValueError, match="Empty"):
        decode_image_bytes(b"")
    with pytest.raises(ValueError, match="Unable to decode"):
        decode_image_bytes(b"not-a-jpeg")


def test_face_engine_status_includes_default_det_size_960(tmp_path):
    cfg = Settings(data_dir=tmp_path / "data", admin_password="pw")
    assert cfg.det_size == 960
    assert cfg.default_match_threshold == pytest.approx(0.40)

    engine = FaceEngine(cfg)
    status = engine.get_status()
    assert status["det_size"] == 960
    assert status["model"] == "buffalo_l"


def test_face_engine_load_logs_det_size(tmp_path, monkeypatch, caplog):
    import sys
    import types

    calls: list[tuple[str, object]] = []

    class StubFaceAnalysis:
        def __init__(self, **kwargs):
            calls.append(("init", kwargs))

        def prepare(self, **kwargs):
            calls.append(("prepare", kwargs))

    fake_insightface = types.ModuleType("insightface")
    fake_app_mod = types.ModuleType("insightface.app")
    fake_app_mod.FaceAnalysis = StubFaceAnalysis
    monkeypatch.setitem(sys.modules, "insightface", fake_insightface)
    monkeypatch.setitem(sys.modules, "insightface.app", fake_app_mod)

    cfg = Settings(data_dir=tmp_path / "data", admin_password="pw", det_size=960)
    engine = FaceEngine(cfg)
    with caplog.at_level(logging.INFO):
        engine.load()

    assert any("det_size=960" in rec.message for rec in caplog.records)
    assert ("prepare", {"ctx_id": engine.ctx_id, "det_size": (960, 960)}) in calls
    init_kwargs = dict(calls[0][1])  # type: ignore[arg-type]
    assert init_kwargs.get("allowed_modules") == ["detection", "recognition"]


def test_extract_faces_filters_by_min_face_px(tmp_path):
    cfg = Settings(data_dir=tmp_path / "data", admin_password="pw")
    engine = FaceEngine(cfg)
    vec = make_unit_vec(7)

    class StubApp:
        def get(self, _img):
            return [
                SimpleNamespace(det_score=0.95, bbox=[0, 0, 20, 40], normed_embedding=vec),  # too narrow
                SimpleNamespace(det_score=0.94, bbox=[0, 0, 40, 23], normed_embedding=vec),  # too short
                SimpleNamespace(det_score=0.90, bbox=[10, 10, 34, 34], normed_embedding=vec),  # exactly 24x24
                SimpleNamespace(det_score=0.88, bbox=[50, 50, 120, 120], normed_embedding=vec),  # large
            ]

    engine._app = StubApp()
    img = np.zeros((200, 200, 3), dtype=np.uint8)

    faces_24 = engine.extract_faces(img, min_confidence=0.5, min_face_px=24)
    assert len(faces_24) == 2
    assert [f.det_score for f in faces_24] == [0.90, 0.88]

    faces_32 = engine.extract_faces(img, min_confidence=0.5, min_face_px=32)
    assert len(faces_32) == 1
    assert faces_32[0].det_score == 0.88


def test_extract_query_embedding_tta_averages_matching_flip(tmp_path):
    cfg = Settings(data_dir=tmp_path / "data", admin_password="pw")
    engine = FaceEngine(cfg)
    orig_vec = make_unit_vec(101)
    flip_vec = make_similar_vec(orig_vec, noise_scale=0.015, seed=102)
    assert float(np.dot(orig_vec, flip_vec)) > 0.80

    # Image is 200px wide; face is at [20, 30, 80, 110]. Mirrored bbox is [120, 30, 180, 110].
    responses = [
        [DetectedFace(embedding=orig_vec, det_score=0.91, bbox=[20.0, 30.0, 80.0, 110.0])],
        [DetectedFace(embedding=flip_vec, det_score=0.89, bbox=[122.0, 31.0, 181.0, 109.0])],
    ]
    engine.extract_faces = lambda *_args, **_kwargs: responses.pop(0)  # type: ignore[method-assign]

    img = np.zeros((160, 200, 3), dtype=np.uint8)
    emb, score, num_faces = engine.extract_query_embedding_tta(img, min_confidence=0.35, min_face_px=32)
    assert emb is not None
    assert score == pytest.approx(0.91)
    assert num_faces == 1
    expected = normalize_embedding(np.mean([orig_vec, flip_vec], axis=0))
    assert np.allclose(emb, expected, atol=1e-5)
    assert not np.allclose(emb, orig_vec, atol=1e-3)


def test_extract_query_embedding_tta_returns_none_when_no_faces(tmp_path):
    cfg = Settings(data_dir=tmp_path / "data", admin_password="pw")
    engine = FaceEngine(cfg)
    engine.extract_faces = lambda *_args, **_kwargs: []  # type: ignore[method-assign]

    img = np.zeros((160, 200, 3), dtype=np.uint8)
    assert engine.extract_query_embedding_tta(img) == (None, 0.0, 0)


def test_extract_query_embedding_tta_multi_face_swap_guard_picks_mirrored_iou(tmp_path):
    cfg = Settings(data_dir=tmp_path / "data", admin_password="pw")
    engine = FaceEngine(cfg)
    alice = make_unit_vec(201)
    alice_flip = make_similar_vec(alice, noise_scale=0.01, seed=202)
    bob = make_unit_vec(301)

    # Width=300.
    # Orig: Alice on left [20, 20, 120, 140] (100x120, score=0.95 -> area*score=11400) -> primary.
    #       Bob on right  [180, 20, 270, 130] (90x110, score=0.90 -> area*score=8910).
    # Flip: Bob is now on left [30, 20, 135, 145] (BIGGER than Alice in flip! naive max would swap to Bob!).
    #       Alice is now on right [180, 20, 278, 138] -> matches mirrored Alice bbox [180, 20, 280, 140].
    assert bbox_iou([180, 20, 280, 140], [180, 20, 278, 138]) > 0.90
    responses = [
        [
            DetectedFace(embedding=alice, det_score=0.95, bbox=[20.0, 20.0, 120.0, 140.0]),
            DetectedFace(embedding=bob, det_score=0.90, bbox=[180.0, 20.0, 270.0, 130.0]),
        ],
        [
            DetectedFace(embedding=bob, det_score=0.99, bbox=[30.0, 20.0, 135.0, 145.0]),
            DetectedFace(embedding=alice_flip, det_score=0.85, bbox=[180.0, 20.0, 278.0, 138.0]),
        ],
    ]
    engine.extract_faces = lambda *_args, **_kwargs: responses.pop(0)  # type: ignore[method-assign]

    img = np.zeros((200, 300, 3), dtype=np.uint8)
    emb, score, num_faces = engine.extract_query_embedding_tta(img)
    assert emb is not None
    assert num_faces == 2
    assert score == pytest.approx(0.95)
    expected = normalize_embedding(np.mean([alice, alice_flip], axis=0))
    assert np.allclose(emb, expected, atol=1e-5)
    assert float(np.dot(emb, bob)) < 0.2


def test_extract_query_embedding_tta_guard_rejects_low_cosine_or_disjoint_bbox(tmp_path):
    cfg = Settings(data_dir=tmp_path / "data", admin_password="pw")
    engine = FaceEngine(cfg)
    alice = make_unit_vec(401)
    stranger = make_unit_vec(402)
    assert float(np.dot(alice, stranger)) < 0.2

    # Case 1: Only stranger detected at the mirrored bbox location (high IoU, low cosine < 0.50).
    responses_low_cos = [
        [
            DetectedFace(embedding=alice, det_score=0.92, bbox=[20.0, 20.0, 120.0, 140.0]),
            DetectedFace(embedding=stranger, det_score=0.80, bbox=[180.0, 20.0, 260.0, 120.0]),
        ],
        [
            DetectedFace(embedding=stranger, det_score=0.96, bbox=[180.0, 20.0, 280.0, 140.0]),
        ],
    ]
    engine.extract_faces = lambda *_args, **_kwargs: responses_low_cos.pop(0)  # type: ignore[method-assign]
    img = np.zeros((200, 300, 3), dtype=np.uint8)
    emb, score, num_faces = engine.extract_query_embedding_tta(img)
    assert emb is not None
    assert num_faces == 2
    assert score == pytest.approx(0.92)
    assert np.allclose(emb, alice, atol=1e-6)  # un-averaged!

    # Case 2: Only stranger detected on opposite side (disjoint bbox IoU == 0).
    responses_disjoint = [
        [DetectedFace(embedding=alice, det_score=0.93, bbox=[20.0, 20.0, 120.0, 140.0])],
        [DetectedFace(embedding=alice, det_score=0.93, bbox=[10.0, 20.0, 110.0, 140.0])],
    ]
    engine.extract_faces = lambda *_args, **_kwargs: responses_disjoint.pop(0)  # type: ignore[method-assign]
    emb2, score2, num_faces2 = engine.extract_query_embedding_tta(img)
    assert emb2 is not None
    assert num_faces2 == 1
    assert score2 == pytest.approx(0.93)
    assert np.allclose(emb2, alice, atol=1e-6)
