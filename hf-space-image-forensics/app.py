"""
VerifAI — Pretrained Image Forensics FastAPI Service (CPU-Optimized HF Space)

Runs two genuine Apache-2.0 open-source pretrained models on CPU:
  1. AI-Generated Image Detector: Ateeqq/ai-vs-human-image-detector (SigLIP2, 354.4 MB)
  2. Deepfake / Manipulation Screener: prithivMLmods/Deep-Fake-Detector-v2-Model (ViT-Base, 327.3 MB)

Design guarantees:
- Independent from VerifAI's Video Space (aahsann/verifai-deepfake-detector).
- In-memory processing only (BytesIO); zero disk persistence of uploaded media.
- Never merges AI-generated and manipulation scores; surfaces model disagreement explicitly.
- Honest localization reporting: supported=False (whole-image classifiers only; never fabricates neural heatmaps).
"""

from __future__ import annotations

import io
import os
import threading
import time
from typing import Any, Dict, Optional

import torch
from fastapi import FastAPI, File, Header, HTTPException, UploadFile
from PIL import Image, ImageOps
from transformers import AutoImageProcessor, AutoModelForImageClassification

MAX_IMAGE_BYTES = 10 * 1024 * 1024
MIN_DIM = 32
MAX_DIM = 10000
DEVICE = torch.device("cpu")
torch.set_num_threads(max(1, min(4, os.cpu_count() or 2)))

AI_MODEL_ID = os.getenv("VERIFAI_AI_IMAGE_MODEL", "Ateeqq/ai-vs-human-image-detector")
MANIP_MODEL_ID = os.getenv("VERIFAI_MANIP_IMAGE_MODEL", "prithivMLmods/Deep-Fake-Detector-v2-Model")
SHARED_SECRET = os.getenv("VERIFAI_IMAGE_SPACE_SECRET", "").strip()

app = FastAPI(title="VerifAI Pretrained Image Forensics", version="1.0.0")

_MODEL_LOCK = threading.Lock()
_MODELS: Dict[str, Any] = {}


def _load_model(repo_id: str):
    if repo_id in _MODELS:
        return _MODELS[repo_id]
    with _MODEL_LOCK:
        if repo_id in _MODELS:
            return _MODELS[repo_id]
        processor = AutoImageProcessor.from_pretrained(repo_id)
        model = AutoModelForImageClassification.from_pretrained(repo_id)
        model.to(DEVICE)
        model.eval()
        _MODELS[repo_id] = (processor, model)
        return _MODELS[repo_id]


def _classify_image(repo_id: str, rgb_image: Image.Image) -> Dict[str, float]:
    processor, model = _load_model(repo_id)
    inputs = processor(images=rgb_image, return_tensors="pt")
    inputs = {k: v.to(DEVICE) for k, v in inputs.items()}
    with torch.inference_mode():
        outputs = model(**inputs)
        probs = torch.softmax(outputs.logits[0], dim=-1).cpu().tolist()
    id2label = getattr(model.config, "id2label", {})
    return {
        str(id2label.get(idx, f"label_{idx}")).strip(): round(float(score), 5)
        for idx, score in enumerate(probs)
    }


def _extract_binary_probs(scores: Dict[str, float], positive_keys: set[str], negative_keys: set[str]):
    pos: Optional[float] = None
    neg: Optional[float] = None
    for label, score in scores.items():
        norm = label.lower()
        if norm in positive_keys:
            pos = score if pos is None else max(pos, score)
        elif norm in negative_keys:
            neg = score if neg is None else max(neg, score)
    if pos is None and neg is not None:
        pos = round(1.0 - neg, 5)
    if neg is None and pos is not None:
        neg = round(1.0 - pos, 5)
    return pos, neg


def _rss_mb() -> Optional[float]:
    try:
        with open("/proc/self/status", "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("VmRSS:"):
                    kb = float(line.split()[1])
                    return round(kb / 1024.0, 1)
    except Exception:
        return None
    return None


@app.get("/health")
def health():
    return {
        "status": "online",
        "device": str(DEVICE),
        "ram_mb": _rss_mb(),
        "ai_model": AI_MODEL_ID,
        "manipulation_model": MANIP_MODEL_ID,
        "loaded_models": list(_MODELS.keys()),
    }


@app.post("/analyze-image")
async def analyze_image(
    file: UploadFile = File(...),
    authorization: Optional[str] = Header(default=None),
):
    if SHARED_SECRET:
        expected = f"Bearer {SHARED_SECRET}"
        if (authorization or "").strip() != expected:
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

        ai_raw = _classify_image(AI_MODEL_ID, rgb)
        manip_raw = _classify_image(MANIP_MODEL_ID, rgb)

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
                "model_id": AI_MODEL_ID,
                "license": "Apache-2.0",
                "ai_probability": ai_prob,
                "human_probability": human_prob,
                "confidence": max(ai_prob, human_prob) if ai_prob is not None and human_prob is not None else None,
                "raw_scores": ai_raw,
            },
            "manipulation_screening": {
                "model_id": MANIP_MODEL_ID,
                "license": "Apache-2.0",
                "manipulation_probability": manip_prob,
                "authenticity_probability": real_prob,
                "confidence": max(manip_prob, real_prob) if manip_prob is not None and real_prob is not None else None,
                "raw_scores": manip_raw,
                "supported_scope": "whole_image_deepfake_and_synthetic_manipulation_screening",
            },
            "localization": {
                "supported": False,
                "reason": "Whole-image CPU classifiers (SigLIP2 + ViT-Base) do not produce neural pixel localization maps.",
            },
        }
    finally:
        raw_bytes = b""
