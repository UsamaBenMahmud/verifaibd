"""
Phase 1: Lightweight Face Detection & Quality Gate using OpenCV YuNet.
Model: opencv/opencv_zoo face_detection_yunet_2023mar.onnx (MIT License).
Requires: opencv-python-headless >= 4.8.0
"""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import cv2
import numpy as np


@dataclass
class FaceBox:
    track_id: int
    x: int
    y: int
    width: int
    height: int
    confidence: float
    frame_coverage: float


def _iou(a: tuple[int, int, int, int], b: tuple[int, int, int, int]) -> float:
    ax0, ay0, aw, ah = a
    bx0, by0, bw, bh = b
    ax1, ay1 = ax0 + aw, ay0 + ah
    bx1, by1 = bx0 + bw, by0 + bh
    ix0, iy0 = max(ax0, bx0), max(ay0, by0)
    ix1, iy1 = min(ax1, bx1), min(ay1, by1)
    inter = max(0, ix1 - ix0) * max(0, iy1 - iy0)
    union = aw * ah + bw * bh - inter
    return inter / union if union > 0 else 0.0


class YuNetFaceGate:
    def __init__(
        self,
        model_path: str,
        score_threshold: float = 0.65,
        nms_threshold: float = 0.30,
        min_face_px: int = 40,
        min_coverage: float = 0.015,
    ):
        self.model_path = model_path
        self.score_threshold = score_threshold
        self.nms_threshold = nms_threshold
        self.min_face_px = min_face_px
        self.min_coverage = min_coverage
        self._next_track_id = 1
        self._prev_tracks: list[tuple[int, tuple[int, int, int, int]]] = []

    def detect_frame(self, frame_bgr: np.ndarray) -> list[FaceBox]:
        h, w = frame_bgr.shape[:2]
        detector = cv2.FaceDetectorYN_create(
            self.model_path,
            "",
            (w, h),
            self.score_threshold,
            self.nms_threshold,
            top_k=50,
        )
        _, faces = detector.detect(frame_bgr)
        if faces is None or len(faces) == 0:
            self._prev_tracks = []
            return []

        results: list[FaceBox] = []
        new_tracks: list[tuple[int, tuple[int, int, int, int]]] = []
        frame_area = float(w * h)

        for row in faces:
            x, y, bw, bh = int(row[0]), int(row[1]), int(row[2]), int(row[3])
            conf = float(row[14])
            if bw < self.min_face_px or bh < self.min_face_px:
                continue
            coverage = (bw * bh) / frame_area
            if coverage < self.min_coverage:
                continue

            box_tuple = (max(0, x), max(0, y), bw, bh)
            track_id = None
            for prev_id, prev_box in self._prev_tracks:
                if _iou(box_tuple, prev_box) >= 0.30:
                    track_id = prev_id
                    break
            if track_id is None:
                track_id = self._next_track_id
                self._next_track_id += 1

            new_tracks.append((track_id, box_tuple))
            results.append(
                FaceBox(
                    track_id=track_id,
                    x=box_tuple[0],
                    y=box_tuple[1],
                    width=bw,
                    height=bh,
                    confidence=round(conf, 4),
                    frame_coverage=round(coverage, 4),
                )
            )

        self._prev_tracks = new_tracks
        return results

    def evaluate_clip_frames(self, frames_bgr: list[np.ndarray]) -> dict[str, Any]:
        per_frame = [self.detect_frame(f) for f in frames_bgr]
        frames_with_face = sum(1 for f in per_frame if len(f) > 0)
        if frames_with_face == 0:
            return {
                "eligible": False,
                "verdict": "INCONCLUSIVE",
                "reason": "No supported face detected.",
                "frames_checked": len(frames_bgr),
                "frames_with_face": 0,
            }
        return {
            "eligible": True,
            "frames_checked": len(frames_bgr),
            "frames_with_face": frames_with_face,
            "max_faces_in_frame": max(len(f) for f in per_frame),
        }
