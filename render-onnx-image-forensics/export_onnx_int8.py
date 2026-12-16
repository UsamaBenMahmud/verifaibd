"""
ONNX Export, Quantization (INT8 & FP16 for SigLIP2), Preprocessing Verification,
and Multi-Image Numerical Accuracy / Peak RSS Benchmark for VerifAI Image Forensics:
  1. Ateeqq/ai-vs-human-image-detector (SiglipForImageClassification)
  2. prithivMLmods/Deep-Fake-Detector-v2-Model (ViTForImageClassification)
"""

from __future__ import annotations

import argparse
import gc
import io
import json
import time
import urllib.request
from pathlib import Path

import numpy as np
import onnx
import onnxruntime as ort
import torch
from onnxconverter_common import float16
from onnxruntime.quantization import QuantType, quant_pre_process, quantize_dynamic
from PIL import Image
from transformers import AutoImageProcessor, AutoModelForImageClassification

MODELS = {
    "ateeqq": "Ateeqq/ai-vs-human-image-detector",
    "prithiv": "prithivMLmods/Deep-Fake-Detector-v2-Model",
}

SAMPLE_URLS = [
    ("tiger.jpg", "https://huggingface.co/datasets/mishig/sample_images/resolve/main/tiger.jpg"),
    ("teapot.jpg", "https://huggingface.co/datasets/mishig/sample_images/resolve/main/teapot.jpg"),
    ("palace.jpg", "https://huggingface.co/datasets/mishig/sample_images/resolve/main/palace.jpg"),
]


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


def _manual_preprocess(rgb: Image.Image, width: int, height: int, mean: list[float], std: list[float]) -> np.ndarray:
    resized = rgb.resize((width, height), Image.Resampling.BILINEAR)
    arr = np.asarray(resized, dtype=np.float32) / 255.0
    m = np.asarray(mean, dtype=np.float32).reshape(1, 1, 3)
    s = np.asarray(std, dtype=np.float32).reshape(1, 1, 3)
    normed = (arr - m) / s
    return np.expand_dims(np.transpose(normed, (2, 0, 1)), axis=0).astype(np.float32)


def _load_validation_images() -> list[tuple[str, Image.Image]]:
    imgs: list[tuple[str, Image.Image]] = []
    for name, url in SAMPLE_URLS:
        try:
            with urllib.request.urlopen(url, timeout=10) as resp:
                data = resp.read()
            imgs.append((name, Image.open(io.BytesIO(data)).convert("RGB")))
        except Exception:
            pass
    # Always include deterministic synthetic images as well
    imgs.append(("synthetic_gray", Image.new("RGB", (256, 256), color=(120, 140, 160))))
    arr = np.zeros((256, 256, 3), dtype=np.uint8)
    arr[:, :, 0] = np.linspace(0, 255, 256, dtype=np.uint8)
    arr[:, :, 1] = np.linspace(255, 0, 256, dtype=np.uint8)[:, None]
    imgs.append(("synthetic_gradient", Image.fromarray(arr, mode="RGB")))
    return imgs


def _bench_ort(onnx_path: Path, tensors: list[np.ndarray], fp32_probs: list[np.ndarray], input_dtype=np.float32) -> dict:
    opts = ort.SessionOptions()
    opts.intra_op_num_threads = 1
    opts.inter_op_num_threads = 1
    opts.enable_mem_pattern = False
    opts.enable_cpu_mem_arena = False
    sess = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"])
    diffs = []
    top1_matches = 0
    latencies = []
    try:
        for t, ref in zip(tensors, fp32_probs):
            t_in = t.astype(input_dtype)
            t0 = time.perf_counter()
            logits = sess.run(["logits"], {"pixel_values": t_in})[0].astype(np.float32)
            latencies.append((time.perf_counter() - t0) * 1000.0)
            p = _softmax(logits)[0]
            diffs.append(float(np.max(np.abs(ref - p))))
            if int(np.argmax(ref)) == int(np.argmax(p)):
                top1_matches += 1
    finally:
        rss = _rss_mb()
        del sess
        gc.collect()

    return {
        "size_mb": round(onnx_path.stat().st_size / (1024 * 1024), 2),
        "max_prob_diff": round(max(diffs), 5),
        "mean_prob_diff": round(float(np.mean(diffs)), 5),
        "top1_agreement": f"{top1_matches}/{len(tensors)}",
        "top1_match_all": top1_matches == len(tensors),
        "mean_latency_ms": round(float(np.mean(latencies)), 1),
        "rss_mb": rss,
    }


def export_and_benchmark_one(key: str, repo_id: str, out_dir: Path, val_images: list[tuple[str, Image.Image]]) -> dict:
    processor = AutoImageProcessor.from_pretrained(repo_id)
    model = AutoModelForImageClassification.from_pretrained(repo_id)
    model.eval()

    size_cfg = getattr(processor, "size", {"height": 224, "width": 224})
    height = int(size_cfg.get("height") or size_cfg.get("shortest_edge") or 224)
    width = int(size_cfg.get("width") or size_cfg.get("shortest_edge") or 224)
    mean = list(getattr(processor, "image_mean", [0.5, 0.5, 0.5]))
    std = list(getattr(processor, "image_std", [0.5, 0.5, 0.5]))

    hf_tensors = []
    manual_tensors = []
    max_prep_diff = 0.0
    fp32_probs = []
    with torch.inference_mode():
        for _, img in val_images:
            pt = processor(images=img, return_tensors="pt")["pixel_values"]
            mt = _manual_preprocess(img, width, height, mean, std)
            max_prep_diff = max(max_prep_diff, float(np.max(np.abs(pt.numpy() - mt))))
            hf_tensors.append(pt.numpy())
            manual_tensors.append(mt)
            logits = model(pixel_values=pt).logits.numpy()
            fp32_probs.append(_softmax(logits)[0])

    fp32_path = out_dir / f"{key}_fp32.onnx"
    torch.onnx.export(
        model,
        (torch.from_numpy(hf_tensors[0]),),
        str(fp32_path),
        input_names=["pixel_values"],
        output_names=["logits"],
        dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    del model
    gc.collect()

    candidates = {}
    if key == "ateeqq":
        # 1) Pre-processed selective INT8 (exclude classifier head)
        prep_path = out_dir / f"{key}_prep.onnx"
        sel_int8_path = out_dir / f"{key}_selective_int8.onnx"
        quant_pre_process(str(fp32_path), str(prep_path))
        quantize_dynamic(
            model_input=str(prep_path),
            model_output=str(sel_int8_path),
            weight_type=QuantType.QUInt8,
            op_types_to_quantize=["MatMul"],
        )
        candidates["selective_int8"] = _bench_ort(sel_int8_path, manual_tensors, fp32_probs)

        # 2) ONNX FP16 (keep_io_types=True, preserve Cast nodes to avoid SigLIP embedding mismatch)
        fp16_path = out_dir / f"{key}_fp16.onnx"
        try:
            fp32_proto = onnx.load(str(fp32_path))
            block_list = list(getattr(float16, "DEFAULT_OP_BLOCK_LIST", [])) + ["Cast", "Where", "Reshape"]
            fp16_proto = float16.convert_float_to_float16(
                fp32_proto, keep_io_types=True, op_block_list=block_list
            )
            onnx.save(fp16_proto, str(fp16_path))
            del fp32_proto, fp16_proto
            gc.collect()
            candidates["fp16"] = _bench_ort(fp16_path, manual_tensors, fp32_probs, input_dtype=np.float32)
        except Exception as exc:
            candidates["fp16"] = {"error": str(exc), "max_prob_diff": 999.0, "top1_match_all": False}

        # 3) Always keep FP32 metrics as lossless baseline
        candidates["fp32"] = _bench_ort(fp32_path, manual_tensors, fp32_probs, input_dtype=np.float32)

        if candidates["selective_int8"]["max_prob_diff"] < 0.01 and candidates["selective_int8"]["top1_match_all"]:
            chosen_mode, chosen_src = "selective_int8", sel_int8_path
        elif candidates["fp16"].get("max_prob_diff", 999.0) < 0.01 and candidates["fp16"].get("top1_match_all"):
            chosen_mode, chosen_src = "fp16", fp16_path
        else:
            chosen_mode, chosen_src = "fp32", fp32_path
    else:
        int8_path = out_dir / f"{key}_int8.onnx"
        quantize_dynamic(
            model_input=str(fp32_path),
            model_output=str(int8_path),
            weight_type=QuantType.QUInt8,
        )
        candidates["int8"] = _bench_ort(int8_path, manual_tensors, fp32_probs)
        chosen_mode = "int8"
        chosen_src = int8_path

    final_path = out_dir / f"{key}_model.onnx"
    chosen_src.replace(final_path)

    meta = {
        "repo_id": repo_id,
        "precision": chosen_mode,
        "id2label": {str(k): str(v) for k, v in AutoModelForImageClassification.from_pretrained(repo_id).config.id2label.items()},
        "height": height,
        "width": width,
        "image_mean": mean,
        "image_std": std,
    }
    (out_dir / f"{key}_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

    return {
        "key": key,
        "repo_id": repo_id,
        "val_images": [name for name, _ in val_images],
        "max_preprocess_diff": round(max_prep_diff, 6),
        "fp32_mb": round(fp32_path.stat().st_size / (1024 * 1024), 2),
        "chosen_mode": chosen_mode,
        "chosen_metrics": candidates[chosen_mode],
        "all_candidates": candidates,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out-dir", default="./models")
    args = parser.parse_args()
    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    val_images = _load_validation_images()
    results = []
    for key, repo_id in MODELS.items():
        results.append(export_and_benchmark_one(key, repo_id, out_dir, val_images))
    print(json.dumps({"benchmark": results}, indent=2))


if __name__ == "__main__":
    main()
