"""
VerifAI Phase 2 — Isolated Image Manipulation Localization Module
Model: juhenes/ngiml (CASIA2-EffNet-42.pt, Apache-2.0) via ONNX Runtime CPU.

Produces:
- Pixel-level manipulation probability mask (aligned to original image resolution)
- Binary mask at validated threshold (0.50)
- Connected-component suspicious regions & bounding boxes
- Estimated suspicious image area (%)
- Model provenance, limitations, and safe INCONCLUSIVE handling.

Never fabricates heatmaps or uses random values.
"""

from __future__ import annotations

import base64
import gc
import io
import json
import os
from pathlib import Path
from typing import Any, Dict, List, Optional

import numpy as np
import onnxruntime as ort
from PIL import Image

MODEL_DIR = Path(os.getenv("VERIFAI_ONNX_DIR", "/app/models"))
NGIML_ONNX = MODEL_DIR / "ngiml_effnet_model.onnx"
NGIML_META = MODEL_DIR / "ngiml_effnet_meta.json"


def _sigmoid(x: np.ndarray) -> np.ndarray:
    return 1.0 / (1.0 + np.exp(-np.clip(x, -40.0, 40.0)))


def _connected_regions(binary_mask: np.ndarray, prob_mask: np.ndarray, min_area_px: int = 64) -> List[Dict[str, Any]]:
    """Extract bounding boxes from binary mask without external OpenCV dependency."""
    h, w = binary_mask.shape
    visited = np.zeros_like(binary_mask, dtype=bool)
    regions: List[Dict[str, Any]] = []

    for y in range(h):
        for x in range(w):
            if not binary_mask[y, x] or visited[y, x]:
                continue
            stack = [(y, x)]
            visited[y, x] = True
            min_y, max_y, min_x, max_x = y, y, x, x
            area = 0
            prob_sum = 0.0
            while stack:
                cy, cx = stack.pop()
                area += 1
                prob_sum += float(prob_mask[cy, cx])
                if cy < min_y: min_y = cy
                if cy > max_y: max_y = cy
                if cx < min_x: min_x = cx
                if cx > max_x: max_x = cx
                for ny, nx in ((cy - 1, cx), (cy + 1, cx), (cy, cx - 1), (cy, cx + 1)):
                    if 0 <= ny < h and 0 <= nx < w and binary_mask[ny, nx] and not visited[ny, nx]:
                        visited[ny, nx] = True
                        stack.append((ny, nx))
            if area >= min_area_px:
                regions.append({
                    "id": len(regions) + 1,
                    "bbox_norm": [
                        round(min_x / w, 4),
                        round(min_y / h, 4),
                        round((max_x + 1) / w, 4),
                        round((max_y + 1) / h, 4),
                    ],
                    "area_pct": round((area / (h * w)) * 100.0, 2),
                    "mean_probability": round(prob_sum / area, 4),
                })

    regions.sort(key=lambda r: r["area_pct"], reverse=True)
    return regions[:10]


def _mask_to_png_data_url(mask_u8: np.ndarray) -> str:
    img = Image.fromarray(mask_u8, mode="L")
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    b64 = base64.b64encode(buf.getvalue()).decode("ascii")
    return f"data:image/png;base64,{b64}"


def run_ngiml_localization(rgb: Image.Image, threshold: float = 0.5) -> Dict[str, Any]:
    if not NGIML_ONNX.exists() or not NGIML_META.exists():
        return {
            "supported": False,
            "status": "INCONCLUSIVE",
            "reason": "NGIML localization ONNX model is not deployed in this runtime.",
            "model_id": "juhenes/ngiml (CASIA2-EffNet-42)",
            "license": "Apache-2.0",
        }

    orig_w, orig_h = rgb.size
    meta = json.loads(NGIML_META.read_text(encoding="utf-8"))
    in_h = int(meta.get("height", 512))
    in_w = int(meta.get("width", 512))
    mean = np.asarray(meta.get("image_mean", [0.485, 0.456, 0.406]), dtype=np.float32).reshape(1, 1, 3)
    std = np.asarray(meta.get("image_std", [0.229, 0.224, 0.225]), dtype=np.float32).reshape(1, 1, 3)

    resized = rgb.resize((in_w, in_h), Image.Resampling.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) / 255.0
    normed = (arr - mean) / std
    tensor = np.expand_dims(np.transpose(normed, (2, 0, 1)), axis=0).astype(np.float32)

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    opts.enable_mem_pattern = False
    opts.enable_cpu_mem_arena = False

    sess = ort.InferenceSession(str(NGIML_ONNX), sess_options=opts, providers=["CPUExecutionProvider"])
    try:
        out = sess.run(None, {sess.get_inputs()[0].name: tensor})[0]
    finally:
        del sess
        gc.collect()

    logits = np.squeeze(out)
    prob_small = _sigmoid(logits) if (logits.min() < 0.0 or logits.max() > 1.0) else np.clip(logits, 0.0, 1.0)

    # Align probability map back to original resolution
    prob_img = Image.fromarray((prob_small * 255.0).astype(np.uint8), mode="L").resize(
        (orig_w, orig_h), Image.Resampling.BILINEAR
    )
    prob_orig = np.asarray(prob_img, dtype=np.float32) / 255.0
    binary_orig = prob_orig >= threshold

    suspicious_area_pct = round(float(np.mean(binary_orig) * 100.0), 2)
    regions = _connected_regions(binary_orig, prob_orig)

    return {
        "supported": True,
        "status": "completed",
        "model_id": f"juhenes/ngiml (CASIA2-EffNet-42, ONNX-{meta.get('precision', 'fp32').upper()})",
        "license": "Apache-2.0",
        "threshold": threshold,
        "estimated_suspicious_area_pct": suspicious_area_pct,
        "regions": regions,
        "heatmap_png_data_url": _mask_to_png_data_url((prob_orig * 255.0).astype(np.uint8)),
        "binary_mask_png_data_url": _mask_to_png_data_url((binary_orig.astype(np.uint8) * 255)),
        "limitations": [
            "Trained primarily on CASIA2 splicing/copy-move benchmarks; generalization to unseen diffusion inpainting or heavy social-media recompression is limited.",
            "Binary mask threshold (0.50) and bounding boxes are probabilistic estimates, not forensic proof.",
        ],
    }
