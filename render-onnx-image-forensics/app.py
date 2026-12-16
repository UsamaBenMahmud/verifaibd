"""
VerifAI — Lightweight Sequential ONNX Runtime CPU Image Forensics Service

Runs BOTH Apache-2.0 models sequentially via onnxruntime-cpu ONLY (zero torch, zero transformers):
  1. Ateeqq/ai-vs-human-image-detector (INT8 ONNX)
  2. prithivMLmods/Deep-Fake-Detector-v2-Model (INT8 ONNX)

Each request loads Model 1, runs inference, releases the InferenceSession + gc.collect(),
then loads Model 2, runs inference, and releases the session to minimize peak RSS.
"""

from __future__ import annotations

import gc
import io
import json
import os
import threading
import time
from pathlib import Path
from typing import Dict, Optional

import numpy as np
import onnxruntime as ort
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from PIL import Image, ImageOps

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MIN_DIM = 32
MAX_DIM = 10000

MODEL_DIR = Path(os.getenv("VERIFAI_ONNX_DIR", "/app/models"))
SHARED_SECRET = os.getenv("VERIFAI_IMAGE_SPACE_SECRET", "").strip()

app = FastAPI(title="VerifAI ONNX INT8 Image Forensics", version="1.0.0")
_INFER_LOCK = threading.Lock()


def _rss_mb() -> Optional[float]:
    try:
        with open("/proc/self/status", "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("VmRSS:"):
                    return round(float(line.split()[1]) / 1024.0, 1)
    except Exception:
        return None
    return None


def _softmax(logits: np.ndarray) -> np.ndarray:
    e = np.exp(logits - np.max(logits, axis=-1, keepdims=True))
    return e / np.sum(e, axis=-1, keepdims=True)


def _preprocess(rgb: Image.Image, meta: dict) -> np.ndarray:
    w = int(meta["width"])
    h = int(meta["height"])
    resized = rgb.resize((w, h), Image.Resampling.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) / 255.0
    mean = np.asarray(meta["image_mean"], dtype=np.float32).reshape(1, 1, 3)
    std = np.asarray(meta["image_std"], dtype=np.float32).reshape(1, 1, 3)
    normed = (arr - mean) / std
    chw = np.transpose(normed, (2, 0, 1))
    return np.expand_dims(chw, axis=0).astype(np.float32)


def _run_sequential_model(key: str, rgb: Image.Image) -> tuple[Dict[str, float], str]:
    onnx_path = MODEL_DIR / f"{key}_model.onnx"
    if not onnx_path.exists():
        onnx_path = MODEL_DIR / f"{key}_int8.onnx"
    meta_path = MODEL_DIR / f"{key}_meta.json"
    if not onnx_path.exists() or not meta_path.exists():
        raise FileNotFoundError(f"Missing ONNX bundle for '{key}' in {MODEL_DIR}")

    meta = json.loads(meta_path.read_text(encoding="utf-8"))
    precision = str(meta.get("precision", "int8"))
    tensor = _preprocess(rgb, meta)

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    opts.enable_mem_pattern = False
    opts.enable_cpu_mem_arena = False

    sess = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"])
    try:
        logits = sess.run(["logits"], {"pixel_values": tensor})[0].astype(np.float32)
        probs = _softmax(logits)[0]
    finally:
        del sess
        gc.collect()

    id2label = meta["id2label"]
    scores = {
        str(id2label.get(str(idx), f"label_{idx}")).strip(): round(float(score), 5)
        for idx, score in enumerate(probs)
    }
    return scores, precision


def _extract_binary_probs(scores: Dict[str, float], pos_keys: set[str], neg_keys: set[str]):
    pos: Optional[float] = None
    neg: Optional[float] = None
    for label, score in scores.items():
        norm = label.lower()
        if norm in pos_keys:
            pos = score if pos is None else max(pos, score)
        elif norm in neg_keys:
            neg = score if neg is None else max(neg, score)
    if pos is None and neg is not None:
        pos = round(1.0 - neg, 5)
    if neg is None and pos is not None:
        neg = round(1.0 - pos, 5)
    return pos, neg


@app.get("/health")
def health():
    ateeqq_ready = (MODEL_DIR / "ateeqq_model.onnx").exists() or (MODEL_DIR / "ateeqq_int8.onnx").exists()
    prithiv_ready = (MODEL_DIR / "prithiv_model.onnx").exists() or (MODEL_DIR / "prithiv_int8.onnx").exists()
    return {
        "status": "online" if (ateeqq_ready and prithiv_ready) else "missing_models",
        "runtime": "onnxruntime-cpu",
        "ram_mb": _rss_mb(),
        "models_ready": {"ateeqq": ateeqq_ready, "prithiv": prithiv_ready},
    }


@app.post("/analyze-image")
async def analyze_image(
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(default=None),
):
    if not SHARED_SECRET:
        raise HTTPException(status_code=503, detail="Service authentication not configured.")
    if (authorization or "").strip() != f"Bearer {SHARED_SECRET}":
        raise HTTPException(status_code=401, detail="Unauthorized")

    t0 = time.perf_counter()
    raw_bytes = await file.read()
    try:
        if not raw_bytes:
            raise HTTPException(status_code=400, detail="Empty image file.")
        if len(raw_bytes) > MAX_IMAGE_BYTES:
            raise HTTPException(status_code=413, detail="Image exceeds 10 MB limit.")

        with Image.open(io.BytesIO(raw_bytes)) as img:
            fmt = (img.format or "").upper()
            if fmt not in {"JPEG", "PNG", "WEBP"}:
                raise HTTPException(status_code=415, detail="Unsupported image format.")
            img = ImageOps.exif_transpose(img)
            w, h = img.size
            if w < MIN_DIM or h < MIN_DIM or w > MAX_DIM or h > MAX_DIM:
                raise HTTPException(status_code=422, detail="Image dimensions out of bounds.")
            rgb = img.convert("RGB")

        with _INFER_LOCK:
            ai_raw, ai_precision = _run_sequential_model("ateeqq", rgb)
            manip_raw, manip_precision = _run_sequential_model("prithiv", rgb)

        ai_prob, human_prob = _extract_binary_probs(
            ai_raw, {"ai", "ai_generated", "fake", "synthetic"}, {"hum", "human", "real", "authentic"}
        )
        manip_prob, real_prob = _extract_binary_probs(
            manip_raw, {"deepfake", "fake", "manipulated"}, {"realism", "real", "authentic"}
        )

        if ai_prob is None or manip_prob is None:
            verdict = "INCONCLUSIVE"
        elif ai_prob >= 0.6:
            verdict = "LIKELY_AI_GENERATED"
        elif manip_prob >= 0.6:
            verdict = "POSSIBLE_MANIPULATION"
        elif ai_prob <= 0.4 and manip_prob <= 0.4:
            verdict = "LIKELY_AUTHENTIC"
        else:
            verdict = "INCONCLUSIVE"

        disagreement = (ai_prob is not None and manip_prob is not None) and (
            (ai_prob >= 0.6 and manip_prob <= 0.4) or (manip_prob >= 0.6 and ai_prob <= 0.4)
        )

        return {
            "status": "completed",
            "verdict": verdict,
            "disagreement": disagreement,
            "processing_ms": int((time.perf_counter() - t0) * 1000),
            "ram_mb": _rss_mb(),
            "ai_generated": {
                "model_id": f"Ateeqq/ai-vs-human-image-detector (ONNX-{ai_precision.upper()})",
                "license": "Apache-2.0",
                "ai_probability": ai_prob,
                "human_probability": human_prob,
                "confidence": max(ai_prob, human_prob) if ai_prob is not None and human_prob is not None else None,
                "raw_scores": ai_raw,
            },
            "manipulation_screening": {
                "model_id": f"prithivMLmods/Deep-Fake-Detector-v2-Model (ONNX-{manip_precision.upper()})",
                "license": "Apache-2.0",
                "manipulation_probability": manip_prob,
                "authenticity_probability": real_prob,
                "confidence": max(manip_prob, real_prob) if manip_prob is not None and real_prob is not None else None,
                "raw_scores": manip_raw,
                "supported_scope": "whole_image_deepfake_and_synthetic_manipulation_screening",
            },
            "localization": {
                "supported": False,
                "reason": "Whole-image ONNX INT8 classifiers do not produce neural pixel localization maps.",
            },
        }
    finally:
        raw_bytes = b""
