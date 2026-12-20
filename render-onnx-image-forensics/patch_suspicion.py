"""
Experimental Track B: Regional AI Suspicion Map using Ateeqq ONNX model.
Clearly labeled as regional suspicion, NOT a verified manipulation segmentation mask.
"""

from __future__ import annotations

import time
from typing import Any

import numpy as np
from PIL import Image

MAX_PATCHES = 13  # 2x2 (4) + 3x3 (9)
INPUT_SIZE = (224, 224)
SIGLIP_MEAN = np.array([0.5, 0.5, 0.5], dtype=np.float32)
SIGLIP_STD = np.array([0.5, 0.5, 0.5], dtype=np.float32)


def preprocess_ateeqq(img: Image.Image, size: tuple[int, int] = INPUT_SIZE) -> np.ndarray:
    resized = img.convert("RGB").resize(size, Image.Resampling.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) / 255.0
    arr = (arr - SIGLIP_MEAN) / SIGLIP_STD
    arr = np.transpose(arr, (2, 0, 1))
    return np.expand_dims(arr, axis=0)


def _softmax_ai_prob(logits: np.ndarray, ai_index: int = 0) -> float:
    x = logits.reshape(-1).astype(np.float64)
    x = x - np.max(x)
    exp_x = np.exp(x)
    probs = exp_x / np.sum(exp_x)
    return float(probs[ai_index])


def generate_multiscale_boxes(
    width: int, height: int, max_patches: int = MAX_PATCHES
) -> list[tuple[int, int, int, int]]:
    boxes: list[tuple[int, int, int, int]] = []
    # Scale 1: 2x2 overlapping (60% tile size)
    for r in range(2):
        for c in range(2):
            x0 = int(c * 0.4 * width)
            y0 = int(r * 0.4 * height)
            x1 = min(width, x0 + int(0.6 * width))
            y1 = min(height, y0 + int(0.6 * height))
            boxes.append((x0, y0, x1, y1))
    # Scale 2: 3x3 overlapping (45% tile size)
    for r in range(3):
        for c in range(3):
            x0 = int(c * 0.275 * width)
            y0 = int(r * 0.275 * height)
            x1 = min(width, x0 + int(0.45 * width))
            y1 = min(height, y0 + int(0.45 * height))
            boxes.append((x0, y0, x1, y1))
    return boxes[:max_patches]


def compute_regional_suspicion(
    img: Image.Image,
    session: Any,
    input_name: str = "pixel_values",
    ai_index: int = 0,
    max_patches: int = MAX_PATCHES,
    suspicion_threshold: float = 0.60,
) -> dict[str, Any]:
    t0 = time.perf_counter()
    rgb = img.convert("RGB")
    w, h = rgb.size

    # 1. Global AI probability (kept separate)
    global_inp = preprocess_ateeqq(rgb)
    global_logits = session.run(None, {input_name: global_inp})[0]
    global_ai_prob = _softmax_ai_prob(global_logits, ai_index=ai_index)

    # 2. Sequential overlapping patch inference
    boxes = generate_multiscale_boxes(w, h, max_patches=max_patches)
    score_acc = np.zeros((h, w), dtype=np.float32)
    weight_acc = np.zeros((h, w), dtype=np.float32)
    patch_scores: list[dict[str, Any]] = []

    for box in boxes:
        x0, y0, x1, y1 = box
        crop = rgb.crop(box)
        inp = preprocess_ateeqq(crop)
        logits = session.run(None, {input_name: inp})[0]
        prob = _softmax_ai_prob(logits, ai_index=ai_index)

        score_acc[y0:y1, x0:x1] += prob
        weight_acc[y0:y1, x0:x1] += 1.0
        patch_scores.append({"box": [x0, y0, x1, y1], "ai_probability": round(prob, 4)})

    # Overlap-weighted average (NO artificial per-image min-max normalization)
    valid = weight_acc > 0
    suspicion_map = np.zeros((h, w), dtype=np.float32)
    suspicion_map[valid] = score_acc[valid] / weight_acc[valid]

    suspicious_area_pct = float(np.mean(suspicion_map >= suspicion_threshold) * 100.0)
    latency_ms = (time.perf_counter() - t0) * 1000.0

    return {
        "kind": "regional_suspicion",
        "disclaimer": (
            "Regional AI suspicion map from overlapping patch classification — "
            "not a verified pixel-level manipulation segmentation mask."
        ),
        "global_ai_probability": round(global_ai_prob, 4),
        "max_regional_suspicion": round(float(np.max(suspicion_map)), 4),
        "mean_regional_suspicion": round(float(np.mean(suspicion_map)), 4),
        "suspicious_area_pct": round(suspicious_area_pct, 2),
        "patch_count": len(boxes),
        "latency_ms": round(latency_ms, 2),
        "suspicion_map": suspicion_map,
        "patches": patch_scores,
    }
