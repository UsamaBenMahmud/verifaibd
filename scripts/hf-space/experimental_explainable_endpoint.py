"""
Isolated experimental endpoint (/analyze_explainable) for aahsann/verifai-deepfake-detector.
Preserves existing /analyze endpoint and model behavior.
Do NOT deploy to live Space without explicit release approval.
"""

from __future__ import annotations

from typing import Any

import cv2
import numpy as np
import torch

from scripts.gradcam_prep import EfficientNetGradCAM
from scripts.yunet_face_gate import YuNetFaceGate


def run_explainable_frame_analysis(
    frames_bgr: list[np.ndarray],
    timestamps_sec: list[float],
    yunet_model_path: str,
    effnet_model: torch.nn.Module,
    target_layer: torch.nn.Module,
    preprocess_fn: Any,
) -> dict[str, Any]:
    gate = YuNetFaceGate(yunet_model_path)
    gate_result = gate.evaluate_clip_frames(frames_bgr)
    if not gate_result["eligible"]:
        return {
            "status": "inconclusive",
            "verdict": "INCONCLUSIVE",
            "reason": gate_result["reason"],
            "frames_checked": gate_result["frames_checked"],
        }

    gradcam = EfficientNetGradCAM(effnet_model, target_layer)
    frame_outputs: list[dict[str, Any]] = []
    try:
        for frame_bgr, ts in zip(frames_bgr, timestamps_sec):
            boxes = gate.detect_frame(frame_bgr)
            if not boxes:
                continue
            primary = max(boxes, key=lambda b: b.width * b.height)
            x0, y0 = primary.x, primary.y
            x1, y1 = x0 + primary.width, y0 + primary.height
            crop_bgr = frame_bgr[y0:y1, x0:x1]
            crop_rgb = cv2.cvtColor(crop_bgr, cv2.COLOR_BGR2RGB)
            inp = preprocess_fn(crop_rgb)
            crop_cam = gradcam.compute_crop_heatmap(inp, class_idx=1)
            mapped = gradcam.map_to_original_frame(
                crop_cam, (x0, y0, x1, y1), frame_bgr.shape[:2]
            )
            frame_outputs.append(
                {
                    "timestamp_sec": round(ts, 2),
                    "faces": [
                        {
                            "track_id": b.track_id,
                            "box": [b.x, b.y, b.width, b.height],
                            "confidence": b.confidence,
                        }
                        for b in boxes
                    ],
                    "attribution_label": mapped["label"],
                    "heatmap_shape": list(mapped["heatmap"].shape),
                }
            )
    finally:
        gradcam.close()

    return {
        "status": "ok",
        "kind": "model_attribution_heatmap",
        "disclaimer": (
            "Model Attribution Heatmap from EfficientNet-B2 Grad-CAM — "
            "highlights model attention, not confirmed edited pixels."
        ),
        "frames": frame_outputs,
    }
