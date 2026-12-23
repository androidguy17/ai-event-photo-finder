"""Tests for cosine-similarity face matching, threshold filtering, and ranking."""

from __future__ import annotations

import pytest

from app.face_engine import DetectedFace
from app.matcher import NoFaceFoundError, SelfieMatcher
from tests.conftest import FakeFaceEngine, make_jpeg_bytes, make_similar_vec, make_unit_vec


def test_cosine_similarity_matching_ranks_and_filters(test_db):
    event = test_db.create_event(slug="fest-2026", title="Spring Fest")
    alice = make_unit_vec(10)
    alice_close = make_similar_vec(alice, noise_scale=0.02, seed=11)
    alice_medium = make_similar_vec(alice, noise_scale=0.06, seed=12)
    bob = make_unit_vec(99)

    p1 = test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="p1",
        filename="stage_group.jpg",
        source_url="https://example.com/1.jpg",
        thumbnail_webp=b"thumb1",
        width=1600,
        height=1000,
        faces=[
            {"embedding": bob, "det_score": 0.91, "bbox": [0, 0, 50, 50]},
            {"embedding": alice_medium, "det_score": 0.89, "bbox": [60, 0, 120, 50]},
        ],
    )
    p2 = test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="p2",
        filename="alice_portrait.jpg",
        source_url="https://example.com/2.jpg",
        thumbnail_webp=b"thumb2",
        width=1000,
        height=1500,
        faces=[{"embedding": alice_close, "det_score": 0.98, "bbox": [10, 10, 100, 100]}],
    )
    test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="p3",
        filename="bob_solo.jpg",
        source_url="https://example.com/3.jpg",
        thumbnail_webp=b"thumb3",
        width=1000,
        height=1000,
        faces=[{"embedding": bob, "det_score": 0.95, "bbox": [10, 10, 100, 100]}],
    )

    matcher = SelfieMatcher(test_db, FakeFaceEngine())
    results = matcher.match_embedding(
        event_id=event["id"],
        event_slug="fest-2026",
        query_embedding=alice,
        threshold=0.45,
    )

    assert [r["photo_id"] for r in results] == [p2, p1]
    assert results[0]["score"] > results[1]["score"]


def test_selfie_with_no_face_raises(test_db):
    event = test_db.create_event(slug="gala-2026", title="Gala Night")
    matcher = SelfieMatcher(test_db, FakeFaceEngine())
    blank_no_face = make_jpeg_bytes(color=(255, 0, 0), size=(400, 400))

    with pytest.raises(NoFaceFoundError):
        matcher.match_selfie_bytes(
            event_id=event["id"],
            event_slug="gala-2026",
            selfie_bytes=blank_no_face,
            threshold=0.40,
        )


class _StubTTAEngine:
    """Stub engine returning scripted (embedding, det_score, num_faces) per call."""

    def __init__(self, script):
        self._script = list(script)

    def extract_query_embedding_tta(
        self, _image_bgr, min_confidence: float = 0.35, min_face_px: int = 32
    ):
        return self._script.pop(0)


def test_multi_selfie_fuses_consistent_refs_and_uses_default_threshold(test_db):
    event = test_db.create_event(slug="multi-2026", title="Multi Selfie Fest")
    alice = make_unit_vec(50)
    alice_v2 = make_similar_vec(alice, noise_scale=0.015, seed=51)
    alice_v3 = make_similar_vec(alice, noise_scale=0.015, seed=52)
    bob = make_unit_vec(60)

    p_alice = test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="a1",
        filename="alice.jpg",
        source_url="https://example.com/a1.jpg",
        thumbnail_webp=b"t",
        width=800,
        height=600,
        faces=[{"embedding": alice, "det_score": 0.96, "bbox": [10, 10, 100, 100]}],
    )
    test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="b1",
        filename="bob.jpg",
        source_url="https://example.com/b1.jpg",
        thumbnail_webp=b"t",
        width=800,
        height=600,
        faces=[{"embedding": bob, "det_score": 0.96, "bbox": [10, 10, 100, 100]}],
    )

    s1 = make_jpeg_bytes(color=(10, 20, 30), size=(200, 200))
    s2 = make_jpeg_bytes(color=(11, 20, 30), size=(200, 200))
    s3 = make_jpeg_bytes(color=(12, 20, 30), size=(200, 200))

    matcher = SelfieMatcher(
        test_db,
        _StubTTAEngine(
            [
                (alice, 0.87, 1),
                (alice_v2, 0.83, 1),
                (alice_v3, 0.81, 1),
            ]
        ),
    )
    res = matcher.match_selfies_bytes(
        event_id=event["id"],
        event_slug="multi-2026",
        selfie_bytes_list=[s1, s2, s3],
    )
    assert res["threshold"] == 0.40
    assert res["selfie_count"] == 3
    assert res["selfies_used"] == 3
    assert res["selfie_faces_detected"] == 3
    assert res["selfie_confidence"] == pytest.approx(0.87)
    assert res["multi_face_detected"] is False
    assert res["reference_warnings"] == []
    assert [m["photo_id"] for m in res["matches"]] == [p_alice]


def test_multi_selfie_excludes_outlier_and_handles_partial_bad_inputs(test_db):
    event = test_db.create_event(slug="warn-2026", title="Warnings Event")
    alice = make_unit_vec(70)
    stranger = make_unit_vec(71)
    assert float(alice @ stranger) < 0.30

    test_db.save_indexed_photo(
        event_id=event["id"],
        source_key="a1",
        filename="alice.jpg",
        source_url="https://example.com/a1.jpg",
        thumbnail_webp=b"t",
        width=800,
        height=600,
        faces=[{"embedding": alice, "det_score": 0.95, "bbox": [10, 10, 100, 100]}],
    )

    good = make_jpeg_bytes(color=(10, 20, 30), size=(200, 200))
    bad_no_face = make_jpeg_bytes(color=(255, 0, 0), size=(200, 200))
    outlier = make_jpeg_bytes(color=(90, 20, 30), size=(200, 200))

    # 1 no-face + 1 multi-face good (primary) + 1 outlier
    matcher = SelfieMatcher(
        test_db,
        _StubTTAEngine(
            [
                (None, 0.0, 0),
                (alice, 0.91, 2),
                (stranger, 0.50, 1),  # outlier AND low confidence < 0.55
            ]
        ),
    )
    res = matcher.match_selfies_bytes(
        event_id=event["id"],
        event_slug="warn-2026",
        selfie_bytes_list=[bad_no_face, good, outlier],
        threshold=0.40,
    )
    assert res["selfie_count"] == 3
    assert res["selfies_used"] == 1
    assert res["selfie_faces_detected"] == 3  # 2 from good + 1 from outlier
    assert res["multi_face_detected"] is True
    assert res["match_count"] == 1
    warnings_text = " ".join(res["reference_warnings"]).lower()
    assert "no face detected" in warnings_text
    assert "multiple faces" in warnings_text
    assert "different person" in warnings_text
    assert "clarity" in warnings_text

    # 1 corrupt + 1 valid selfie still succeeds
    matcher_corrupt = SelfieMatcher(test_db, _StubTTAEngine([(alice, 0.88, 1)]))
    res_corrupt = matcher_corrupt.match_selfies_bytes(
        event_id=event["id"],
        event_slug="warn-2026",
        selfie_bytes_list=[b"corrupt-bytes", good],
    )
    assert res_corrupt["selfies_used"] == 1
    assert any("could not be read" in w.lower() for w in res_corrupt["reference_warnings"])


def test_multi_selfie_validation_errors(test_db):
    event = test_db.create_event(slug="val-2026", title="Validation Event")
    matcher = SelfieMatcher(test_db, FakeFaceEngine())
    one = make_jpeg_bytes(color=(42, 80, 120), size=(200, 200))

    with pytest.raises(ValueError, match="at least 1"):
        matcher.match_selfies_bytes(
            event_id=event["id"],
            event_slug="val-2026",
            selfie_bytes_list=[],
        )
    with pytest.raises(ValueError, match="up to 3"):
        matcher.match_selfies_bytes(
            event_id=event["id"],
            event_slug="val-2026",
            selfie_bytes_list=[one, one, one, one],
        )

