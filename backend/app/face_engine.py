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

_HEIF_REGISTERED = False


def register_heif_support() -> bool:
    """Register pillow-heif with Pillow once so .heic / .heif iOS photos decode natively."""
    global _HEIF_REGISTERED
    if _HEIF_REGISTERED:
        return True
    try:
        import pillow_heif

        pillow_heif.register_heif_opener()
        _HEIF_REGISTERED = True
        return True
    except Exception:
        return False


register_heif_support()


@dataclass
class DetectedFace:
    embedding: np.ndarray  # float32[512], L2-normalized
    det_score: float
    bbox: list[float]


def select_onnx_providers() -> tuple[list[str], int]:
    """Select CUDA or Apple CoreML when available, falling back cleanly to CPU."""
    import os

    try:
        import onnxruntime as ort

        available = ort.get_available_providers()
    except Exception:
        return ["CPUExecutionProvider"], -1

    if "CUDAExecutionProvider" in available:
        return ["CUDAExecutionProvider", "CPUExecutionProvider"], 0

    use_coreml = os.getenv("USE_COREML", "true").strip().lower() not in {"0", "false", "no", "off"}
    if use_coreml and "CoreMLExecutionProvider" in available:
        return ["CoreMLExecutionProvider", "CPUExecutionProvider"], 0

    return ["CPUExecutionProvider"], -1


def decode_image_bytes(image_bytes: bytes) -> np.ndarray:
    """Decode raw image bytes strictly in memory with native EXIF upright orientation."""
    if not image_bytes:
        raise ValueError("Empty image payload.")
    # OpenCV 4.x IMREAD_COLOR natively applies EXIF orientation in C++ (3-5x faster than Pillow).
    arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(arr, cv2.IMREAD_COLOR)
    if img is not None and img.size > 0:
        return img

    # Fallback to Pillow (with pillow-heif for .heic/.heif) for formats OpenCV cannot decode directly.
    try:
        from io import BytesIO
        from PIL import Image, ImageOps

        register_heif_support()
        with Image.open(BytesIO(image_bytes)) as pil_img:
            pil_img = ImageOps.exif_transpose(pil_img)
            if pil_img.mode != "RGB":
                pil_img = pil_img.convert("RGB")
            rgb = np.asarray(pil_img)
            return cv2.cvtColor(rgb, cv2.COLOR_RGB2BGR)
    except Exception as exc:
        raise ValueError("Unable to decode image data (corrupt or unsupported format).") from exc


def normalize_embedding(vector: np.ndarray) -> np.ndarray:
    vec = np.asarray(vector, dtype=np.float32).reshape(-1)
    if not np.all(np.isfinite(vec)):
        raise ValueError("Embedding vector contains non-finite values.")
    norm = float(np.linalg.norm(vec))
    if norm > 1e-12:
        vec = vec / norm
    return vec


def bbox_iou(box_a: list[float], box_b: list[float]) -> float:
    """Compute intersection-over-union between two [x1, y1, x2, y2] bounding boxes."""
    if len(box_a) != 4 or len(box_b) != 4:
        return 0.0
    ix1 = max(float(box_a[0]), float(box_b[0]))
    iy1 = max(float(box_a[1]), float(box_b[1]))
    ix2 = min(float(box_a[2]), float(box_b[2]))
    iy2 = min(float(box_a[3]), float(box_b[3]))
    iw = max(0.0, ix2 - ix1)
    ih = max(0.0, iy2 - iy1)
    inter = iw * ih
    if inter <= 0.0:
        return 0.0
    area_a = max(0.0, float(box_a[2]) - float(box_a[0])) * max(0.0, float(box_a[3]) - float(box_a[1]))
    area_b = max(0.0, float(box_b[2]) - float(box_b[0])) * max(0.0, float(box_b[3]) - float(box_b[1]))
    union = area_a + area_b - inter
    return inter / union if union > 1e-9 else 0.0


def _face_area_score(face: DetectedFace) -> float:
    area = (
        max(0.0, float(face.bbox[2]) - float(face.bbox[0]))
        * max(0.0, float(face.bbox[3]) - float(face.bbox[1]))
        if len(face.bbox) == 4
        else 1.0
    )
    return area * float(face.det_score)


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
        if "CUDAExecutionProvider" in providers:
            device = "cuda"
        elif "CoreMLExecutionProvider" in providers:
            device = "coreml"
        else:
            device = "cpu"
        return {
            "model": self.cfg.insightface_model,
            "det_size": self.cfg.det_size,
            "loaded": self.is_loaded,
            "providers": providers,
            "device": device,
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
                "allowed_modules": ["detection", "recognition"],
            }
            if self.cfg.insightface_home:
                kwargs["root"] = self.cfg.insightface_home

            logger.info(
                "Loading InsightFace model '%s' with providers=%s (ctx_id=%d, det_size=%d)",
                self.cfg.insightface_model,
                self.providers,
                self.ctx_id,
                self.cfg.det_size,
            )
            try:
                app = FaceAnalysis(**kwargs)
                app.prepare(
                    ctx_id=self.ctx_id,
                    det_size=(self.cfg.det_size, self.cfg.det_size),
                )
            except Exception as exc:
                if self.providers != ["CPUExecutionProvider"]:
                    logger.warning(
                        "Failed to initialize %s (%s); falling back to CPUExecutionProvider.",
                        self.providers,
                        exc,
                    )
                    self.providers = ["CPUExecutionProvider"]
                    self.ctx_id = -1
                    kwargs["providers"] = self.providers
                    app = FaceAnalysis(**kwargs)
                    app.prepare(ctx_id=-1, det_size=(self.cfg.det_size, self.cfg.det_size))
                else:
                    raise
            self._app = app
            logger.info("InsightFace model '%s' ready.", self.cfg.insightface_model)

    def extract_faces(
        self,
        image_bgr: np.ndarray,
        min_confidence: float = 0.5,
        min_face_px: int = 24,
    ) -> list[DetectedFace]:
        """Extract all faces meeting min_confidence and min_face_px, returning normalized embeddings."""
        self.load()
        with self._lock:
            raw_faces = self._app.get(image_bgr)

        results: list[DetectedFace] = []
        for face in raw_faces:
            score = float(getattr(face, "det_score", 0.0))
            if not np.isfinite(score) or score < min_confidence:
                continue
            bbox_raw = getattr(face, "bbox", [])
            if len(bbox_raw) == 4:
                x1, y1, x2, y2 = (float(bbox_raw[0]), float(bbox_raw[1]), float(bbox_raw[2]), float(bbox_raw[3]))
                w, h = x2 - x1, y2 - y1
                if not (np.isfinite(w) and np.isfinite(h)) or w <= 0.0 or h <= 0.0:
                    continue
                if min_face_px > 0 and (w < min_face_px or h < min_face_px):
                    continue
                bbox = [round(x1, 1), round(y1, 1), round(x2, 1), round(y2, 1)]
            else:
                bbox = [round(float(x), 1) for x in bbox_raw] if len(bbox_raw) else []
            emb = getattr(face, "normed_embedding", None)
            if emb is None:
                emb = getattr(face, "embedding", None)
            if emb is None:
                continue
            try:
                normed = normalize_embedding(emb)
            except ValueError:
                continue
            if float(np.linalg.norm(normed)) <= 1e-12:
                continue
            results.append(DetectedFace(embedding=normed, det_score=score, bbox=bbox))
        results.sort(key=lambda f: f.det_score, reverse=True)
        return results

    def extract_query_embedding_tta(
        self,
        image_bgr: np.ndarray,
        min_confidence: float = 0.35,
        min_face_px: int = 32,
    ) -> tuple[np.ndarray | None, float, int]:
        """Extract primary face embedding averaged with a guarded horizontal flip.

        Returns (embedding_or_none, best_det_score, num_faces_detected).
        To prevent swapping identities on multi-face selfies, the flipped face must
        match the mirrored primary bbox (IoU >= 0.25 when bboxes are present) AND
        agree on identity (cosine similarity >= 0.50).
        """
        faces = self.extract_faces(
            image_bgr, min_confidence=min_confidence, min_face_px=min_face_px
        )
        if not faces:
            return None, 0.0, 0

        best = max(faces, key=_face_area_score)
        try:
            best_emb = normalize_embedding(best.embedding)
        except ValueError:
            return None, 0.0, 0
        img_width = float(image_bgr.shape[1])
        has_bbox = len(best.bbox) == 4
        mirrored_bbox = (
            [img_width - best.bbox[2], best.bbox[1], img_width - best.bbox[0], best.bbox[3]]
            if has_bbox
            else []
        )

        # Test-time augmentation: average with the matching face in the horizontally flipped selfie.
        flipped = cv2.flip(image_bgr, 1)
        matched_flip_emb: np.ndarray | None = None
        try:
            flip_faces = self.extract_faces(
                flipped, min_confidence=min_confidence, min_face_px=min_face_px
            )
            if flip_faces:
                candidate: DetectedFace | None = None
                if has_bbox:
                    bbox_candidates = [f for f in flip_faces if len(f.bbox) == 4]
                    if bbox_candidates:
                        best_match = max(
                            bbox_candidates,
                            key=lambda f: bbox_iou(mirrored_bbox, f.bbox),
                        )
                        if bbox_iou(mirrored_bbox, best_match.bbox) >= 0.25:
                            candidate = best_match
                else:
                    finite_cands: list[tuple[DetectedFace, float]] = []
                    for f in flip_faces:
                        try:
                            finite_cands.append((f, float(np.dot(best_emb, normalize_embedding(f.embedding)))))
                        except ValueError:
                            continue
                    if finite_cands:
                        candidate = max(finite_cands, key=lambda pair: pair[1])[0]

                if candidate is not None:
                    try:
                        cand_emb = normalize_embedding(candidate.embedding)
                        if float(np.dot(best_emb, cand_emb)) >= 0.50:
                            matched_flip_emb = cand_emb
                    except ValueError:
                        pass
        finally:
            del flipped

        if matched_flip_emb is not None:
            averaged = normalize_embedding(np.mean([best_emb, matched_flip_emb], axis=0))
            return averaged, float(best.det_score), len(faces)
        return best_emb, float(best.det_score), len(faces)

    def extract_faces_from_bytes(
        self,
        image_bytes: bytes,
        min_confidence: float = 0.5,
        min_face_px: int = 24,
    ) -> tuple[list[DetectedFace], int, int]:
        """Decode image in memory, extract faces, return (faces, width, height)."""
        img = decode_image_bytes(image_bytes)
        height, width = img.shape[:2]
        try:
            faces = self.extract_faces(
                img, min_confidence=min_confidence, min_face_px=min_face_px
            )
        finally:
            del img
        return faces, width, height
