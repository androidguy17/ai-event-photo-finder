"""Privacy-first RAM-only selfie matching using scikit-learn cosine similarity."""

from __future__ import annotations

import math
from typing import Any

import numpy as np
from sklearn.metrics.pairwise import cosine_similarity

from app.config import MAX_SELFIES_PER_SEARCH, settings
from app.database import Database
from app.face_engine import FaceEngine, decode_image_bytes, normalize_embedding


class NoFaceFoundError(ValueError):
    """Raised when the uploaded selfie(s) do not contain a detectable face."""


def _validate_threshold(threshold: float) -> float:
    val = float(threshold)
    if not math.isfinite(val):
        raise ValueError("Match threshold must be a finite number.")
    return val


def fuse_reference_embeddings(
    tta_results: list[tuple[np.ndarray | None, float, int]],
    *,
    unreadable_count: int = 0,
    outlier_cosine_threshold: float = 0.30,
    low_confidence_threshold: float = 0.55,
) -> tuple[np.ndarray, dict[str, Any]]:
    """Fuse 1-3 TTA selfie embeddings using majority medoid consensus for >=3 refs."""
    total_selfies = len(tta_results) + unreadable_count
    reference_warnings: list[str] = []
    valid_refs: list[tuple[np.ndarray, float, int, int]] = []
    multi_face_detected = False

    for idx, (emb, det_score, num_faces) in enumerate(tta_results, start=1):
        if emb is None or num_faces == 0:
            reference_warnings.append(f"No face detected in selfie {idx} — it was skipped.")
            continue
        try:
            normed = normalize_embedding(emb)
        except ValueError:
            reference_warnings.append(f"Selfie {idx} produced an invalid embedding and was skipped.")
            continue
        if float(np.linalg.norm(normed)) <= 1e-12:
            reference_warnings.append(f"Selfie {idx} produced an empty embedding and was skipped.")
            continue
        if num_faces > 1:
            multi_face_detected = True
            if total_selfies == 1:
                reference_warnings.append(
                    "Multiple faces were detected — we used the largest clearest face. Solo selfies work best."
                )
            else:
                reference_warnings.append(
                    f"Selfie {idx} had multiple faces — we used the largest clearest face. Solo selfies work best."
                )
        if det_score < low_confidence_threshold:
            if total_selfies == 1:
                reference_warnings.append(
                    "Your selfie has lower clarity or lighting — a brighter front-facing photo may improve matches."
                )
            else:
                reference_warnings.append(
                    f"Selfie {idx} has lower clarity or lighting — a brighter front-facing photo may improve matches."
                )
        valid_refs.append((normed, float(det_score), int(num_faces), idx))

    if not valid_refs:
        msg = (
            "No face detected in your selfie. Please upload a clear, well-lit front-facing photo."
            if total_selfies == 1
            else "No face detected in any uploaded selfie. Please upload clear, well-lit front-facing photos."
        )
        raise NoFaceFoundError(msg)

    # For 3+ references, pick the medoid (most agreeing peers >= threshold, then highest sum similarity, then det_score)
    # so a single high-confidence photobomber/friend cannot override 2 agreeing selfies of the attendee.
    if len(valid_refs) >= 3:
        best_idx = 0
        best_key: tuple[int, float, float] = (-1, -1.0, -1.0)
        for i, (vec_i, score_i, _nf_i, _slot_i) in enumerate(valid_refs):
            agree_count = 0
            sim_sum = 0.0
            for j, (vec_j, _sj, _nf_j, _slot_j) in enumerate(valid_refs):
                if i == j:
                    continue
                sim = float(np.dot(vec_i, vec_j))
                sim_sum += sim
                if sim >= outlier_cosine_threshold:
                    agree_count += 1
            key = (agree_count, sim_sum, score_i)
            if key > best_key:
                best_key = key
                best_idx = i
        primary = valid_refs[best_idx]
    else:
        primary = max(valid_refs, key=lambda r: r[1])

    primary_vec = primary[0]
    consistent_refs: list[tuple[np.ndarray, float, int, int]] = []
    excluded_count = 0
    for ref in valid_refs:
        if ref is primary:
            consistent_refs.append(ref)
            continue
        sim = float(np.dot(primary_vec, ref[0]))
        if sim < outlier_cosine_threshold:
            excluded_count += 1
            reference_warnings.append(
                f"Selfie {ref[3]} appears to show a different person than your consensus selfie and was skipped."
            )
        else:
            consistent_refs.append(ref)

    fused_vec = normalize_embedding(np.mean([r[0] for r in consistent_refs], axis=0))
    info = {
        "selfies_used": len(consistent_refs),
        "selfies_excluded_outlier": excluded_count,
        "selfie_faces_detected": sum(r[2] for r in valid_refs),
        "selfie_confidence": round(float(primary[1]), 4),
        "multi_face_detected": multi_face_detected,
        "reference_warnings": reference_warnings,
    }
    return fused_vec, info


class SelfieMatcher:
    """Matches 1-3 in-memory selfie embeddings against an event's stored embeddings."""

    def __init__(self, db: Database, face_engine: FaceEngine) -> None:
        self.db = db
        self.face_engine = face_engine

    def match_selfie_bytes(
        self,
        *,
        event_id: int,
        event_slug: str,
        selfie_bytes: bytes,
        threshold: float | None = None,
        min_det_confidence: float = 0.35,
        min_face_px: int = 32,
        max_results: int = 250,
    ) -> dict[str, Any]:
        """Backward-compatible single-selfie wrapper around match_selfies_bytes."""
        return self.match_selfies_bytes(
            event_id=event_id,
            event_slug=event_slug,
            selfie_bytes_list=[selfie_bytes],
            threshold=threshold,
            min_det_confidence=min_det_confidence,
            min_face_px=min_face_px,
            max_results=max_results,
        )

    def match_selfies_bytes(
        self,
        *,
        event_id: int,
        event_slug: str,
        selfie_bytes_list: list[bytes],
        threshold: float | None = None,
        min_det_confidence: float = 0.35,
        min_face_px: int = 32,
        max_results: int = 250,
    ) -> dict[str, Any]:
        """Extract 1-3 selfie embeddings strictly in RAM with TTA, fuse consistent refs, and discard immediately."""
        if not selfie_bytes_list:
            raise ValueError("Please upload at least 1 selfie.")
        if len(selfie_bytes_list) > MAX_SELFIES_PER_SEARCH:
            raise ValueError(
                f"You can upload up to {MAX_SELFIES_PER_SEARCH} selfies at a time."
            )

        effective_threshold = _validate_threshold(
            settings.default_match_threshold if threshold is None else threshold
        )
        selfie_count = len(selfie_bytes_list)
        decode_errors: list[str] = []
        decode_warnings: list[str] = []
        tta_results: list[tuple[np.ndarray | None, float, int]] = []
        decoded_count = 0

        for idx in range(selfie_count):
            raw_bytes = selfie_bytes_list[idx]
            img = None
            try:
                try:
                    img = decode_image_bytes(raw_bytes)
                except ValueError as exc:
                    if selfie_count == 1:
                        raise
                    decode_errors.append(str(exc))
                    decode_warnings.append(
                        f"Selfie {idx + 1} could not be read and was skipped."
                    )
                    tta_results.append((None, 0.0, 0))
                    continue

                decoded_count += 1
                tta_results.append(
                    self.face_engine.extract_query_embedding_tta(
                        img,
                        min_confidence=min_det_confidence,
                        min_face_px=min_face_px,
                    )
                )
            finally:
                # Explicitly drop references to raw image bytes & pixel matrix immediately.
                del img
                selfie_bytes_list[idx] = b""
                raw_bytes = b""

        selfie_bytes_list.clear()

        if decoded_count == 0 and decode_errors:
            raise ValueError(decode_errors[0])

        # Suppress duplicate "no face" warnings for slots that already logged a decode error.
        decode_slots = {
            int(w.split()[1]) for w in decode_warnings if w.startswith("Selfie ")
        }
        fused_vec, ref_info = fuse_reference_embeddings(
            tta_results,
            unreadable_count=0,
            outlier_cosine_threshold=0.30,
            low_confidence_threshold=0.55,
        )
        filtered_warnings = decode_warnings + [
            w
            for w in ref_info["reference_warnings"]
            if not any(f"selfie {slot} " in w.lower() for slot in decode_slots)
        ]

        matches = self.match_embedding(
            event_id=event_id,
            event_slug=event_slug,
            query_embedding=fused_vec,
            threshold=effective_threshold,
            max_results=max_results,
        )
        del fused_vec, tta_results

        return {
            "event_slug": event_slug,
            "threshold": round(effective_threshold, 3),
            "selfie_count": selfie_count,
            "selfies_used": ref_info["selfies_used"],
            "selfie_faces_detected": ref_info["selfie_faces_detected"],
            "selfie_confidence": ref_info["selfie_confidence"],
            "multi_face_detected": ref_info["multi_face_detected"],
            "reference_warnings": filtered_warnings,
            "match_count": len(matches),
            "matches": matches,
            "privacy_note": "Your selfies are processed temporarily in memory and discarded immediately.",
        }

    def match_embedding(
        self,
        *,
        event_id: int,
        event_slug: str,
        query_embedding: np.ndarray,
        threshold: float = 0.40,
        max_results: int = 250,
    ) -> list[dict[str, Any]]:
        effective_threshold = _validate_threshold(threshold)
        matrix, meta = self.db.load_event_embeddings(event_id)
        if matrix.shape[0] == 0:
            return []

        q = normalize_embedding(query_embedding).reshape(1, -1)
        valid_mask = np.all(np.isfinite(matrix), axis=1)
        if not np.any(valid_mask):
            return []
        if not np.all(valid_mask):
            matrix = matrix[valid_mask]
            meta = [m for m, ok in zip(meta, valid_mask) if ok]

        scores = cosine_similarity(q, matrix)[0]

        best_per_photo: dict[int, dict[str, Any]] = {}
        for idx, score in enumerate(scores):
            score_val = float(score)
            if not math.isfinite(score_val) or score_val < effective_threshold:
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
