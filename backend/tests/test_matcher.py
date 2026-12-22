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
            threshold=0.45,
        )
