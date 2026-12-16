"""
Offline ONNX Export, INT8 Dynamic Quantization, and Numerical Accuracy / Peak RSS Benchmark
for VerifAI Image Forensics:
  1. Ateeqq/ai-vs-human-image-detector (SiglipForImageClassification, 354.4 MB FP32)
  2. prithivMLmods/Deep-Fake-Detector-v2-Model (ViTForImageClassification, 327.3 MB FP32)

Run on a build machine with Python 3.11+, torch, transformers, onnx, and onnxruntime:
  pip install torch transformers onnx onnxruntime pillow numpy
  python export_onnx_int8.py --out-dir ./models
"""

from __future__ import annotations

import argparse
import gc
import json
import time
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from onnxruntime.quantization import QuantType, quantize_dynamic
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForImageClassification

MODELS = {
    "ateeqq": "Ateeqq/ai-vs-human-image-detector",
    "prithiv": "prithivMLmods/Deep-Fake-Detector-v2-Model",
}


def _rss_mb() -> float | None:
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


def export_and_quantize_one(key: str, repo_id: str, out_dir: Path) -> dict:
    processor = AutoImageProcessor.from_pretrained(repo_id)
    model = AutoModelForImageClassification.from_pretrained(repo_id)
    model.eval()

    sample_img = Image.new("RGB", (256, 256), color=(120, 140, 160))
    inputs = processor(images=sample_img, return_tensors="pt")
    pixel_values = inputs["pixel_values"]

    fp32_path = out_dir / f"{key}_fp32.onnx"
    int8_path = out_dir / f"{key}_int8.onnx"
    meta_path = out_dir / f"{key}_meta.json"

    with torch.inference_mode():
        fp32_logits = model(pixel_values=pixel_values).logits.numpy()
        fp32_probs = _softmax(fp32_logits)[0]

    torch.onnx.export(
        model,
        (pixel_values,),
        str(fp32_path),
        input_names=["pixel_values"],
        output_names=["logits"],
        dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )

    quantize_dynamic(
        model_input=str(fp32_path),
        model_output=str(int8_path),
        weight_type=QuantType.QUInt8,
    )

    # Save preprocessing & id2label metadata so runtime needs ZERO transformers/torch
    size_cfg = getattr(processor, "size", {"height": 224, "width": 224})
    height = int(size_cfg.get("height") or size_cfg.get("shortest_edge") or 224)
    width = int(size_cfg.get("width") or size_cfg.get("shortest_edge") or 224)
    meta = {
        "repo_id": repo_id,
        "id2label": {str(k): str(v) for k, v in model.config.id2label.items()},
        "height": height,
        "width": width,
        "image_mean": list(getattr(processor, "image_mean", [0.5, 0.5, 0.5])),
        "image_std": list(getattr(processor, "image_std", [0.5, 0.5, 0.5])),
    }
    meta_path.write_text(json.dumps(meta, indent=2), encoding="utf-8")

    # Release PyTorch model before benchmarking ORT
    del model
    gc.collect()

    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.enable_mem_pattern = False
    sess = ort.InferenceSession(str(int8_path), sess_options=opts, providers=["CPUExecutionProvider"])
    t0 = time.perf_counter()
    ort_logits = sess.run(["logits"], {"pixel_values": pixel_values.numpy()})[0]
    latency_ms = int((time.perf_counter() - t0) * 1000)
    int8_probs = _softmax(ort_logits)[0]
    rss_after = _rss_mb()
    del sess
    gc.collect()

    max_prob_diff = float(np.max(np.abs(fp32_probs - int8_probs)))
    top1_match = bool(np.argmax(fp32_probs) == np.argmax(int8_probs))

    return {
        "key": key,
        "repo_id": repo_id,
        "fp32_mb": round(fp32_path.stat().st_size / (1024 * 1024), 2),
        "int8_mb": round(int8_path.stat().st_size / (1024 * 1024), 2),
        "max_prob_diff": round(max_prob_diff, 5),
        "top1_match": top1_match,
        "ort_latency_ms": latency_ms,
        "rss_mb": rss_after,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", default="./models")
    args = parser.parse_args()
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    results = []
    for key, repo_id in MODELS.items():
        results.append(export_and_quantize_one(key, repo_id, out_dir))
    print(json.dumps({"benchmark": results}, indent=2))


if __name__ == "__main__":
    main()
