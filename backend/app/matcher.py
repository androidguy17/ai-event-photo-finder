"""Privacy-first RAM-only selfie matching using scikit-learn cosine similarity."""

from __future__ import annotations

from typing import Any

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from app.database import Database
from app.face_engine import FaceEngine, decode_image_bytes, normalize_embedding


class NoFaceFoundError(ValueError):
    """Raised when the uploaded selfie does not contain a detectable face."""


class SelfieMatcher:
    """Matches an in-memory selfie embedding against an event's stored embeddings."""

    def __init__(self, db: Database, face_engine: FaceEngine) -> None:
        self.db = db
        self.face_engine = face_engine

    def match_selfie_bytes(
        self,
        *,
        event_id: int,
        event_slug: str,
        selfie_bytes: bytes,
        threshold: float = 0.45,
        min_det_confidence: float = 0.35,
        max_results: int = 250,
    ) -> dict[str, Any]:
        """Extract selfie embedding strictly in RAM, match against index, and discard immediately."""
        img = None
        query_vec = None
        try:
            img = decode_image_bytes(selfie_bytes)
            faces = self.face_engine.extract_faces(img, min_confidence=min_det_confidence)
            if not faces:
                raise NoFaceFoundError(
                    "No face detected in your selfie. Please upload a clear, well-lit front-facing photo."
                )
            # Pick the highest-confidence / largest detected face from the selfie.
            best_face = max(
                faces,
                key=lambda f: (
                    (f.bbox[2] - f.bbox[0]) * (f.bbox[3] - f.bbox[1])
                    if len(f.bbox) == 4
                    else 1.0
                )
                * f.det_score,
            )
            query_vec = normalize_embedding(best_face.embedding).reshape(1, -1)
            selfie_faces_detected = len(faces)
            selfie_confidence = round(float(best_face.det_score), 4)
        finally:
            # Explicitly drop references to raw image bytes & pixel matrix immediately.
            del img
            selfie_bytes = b""

        matches = self.match_embedding(
            event_id=event_id,
            event_slug=event_slug,
            query_embedding=query_vec,
            threshold=threshold,
            max_results=max_results,
        )
        del query_vec

        return {
            "event_slug": event_slug,
            "threshold": round(float(threshold), 3),
            "selfie_faces_detected": selfie_faces_detected,
            "selfie_confidence": selfie_confidence,
            "match_count": len(matches),
            "matches": matches,
            "privacy_note": "Your selfie was processed strictly in memory and discarded immediately.",
        }

    def match_embedding(
        self,
        *,
        event_id: int,
        event_slug: str,
        query_embedding: np.ndarray,
        threshold: float = 0.45,
        max_results: int = 250,
    ) -> list[dict[str, Any]]:
        matrix, meta = self.db.load_event_embeddings(event_id)
        if matrix.shape[0] == 0:
            return []

        q = normalize_embedding(query_embedding).reshape(1, -1)
        scores = cosine_similarity(q, matrix)[0]

        best_per_photo: dict[int, dict[str, Any]] = {}
        for idx, score in enumerate(scores):
            score_val = float(score)
            if score_val < threshold:
                continue
            item = meta[idx]
            photo_id = item["photo_id"]
            existing = best_per_photo.get(photo_id)
            if existing is None or score_val > existing["score"]:
                best_per_photo[photo_id] = {
                    "photo_id": photo_id,
                    "filename": item["filename"],
                    "score": round(score_val, 4),
                    "thumbnail_url": f"/api/events/{event_slug}/photos/{photo_id}/thumb",
                    "open_url": item["open_url"] or item["source_url"],
                    "width": item["width"],
                    "height": item["height"],
                    "face_count": item["face_count"],
                }

        ranked = sorted(best_per_photo.values(), key=lambda r: r["score"], reverse=True)
        return ranked[:max_results]
