"""
ONNX Export, Pre-processed Selective INT8 Quantization, Preprocessing Verification,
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


def _manual_preprocess(
    rgb: Image.Image, width: int, height: int, mean: list[float], std: list[float]
) -> np.ndarray:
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
            with urllib.request.urlopen(url, timeout=8) as resp:
                data = resp.read()
            imgs.append((name, Image.open(io.BytesIO(data)).convert("RGB")))
        except Exception:
            pass
    imgs.append(("synthetic_gray", Image.new("RGB", (256, 256), color=(120, 140, 160))))
    arr = np.zeros((256, 256, 3), dtype=np.uint8)
    arr[:, :, 0] = np.linspace(0, 255, 256, dtype=np.uint8)
    arr[:, :, 1] = np.linspace(255, 0, 256, dtype=np.uint8)[:, None]
    imgs.append(("synthetic_gradient", Image.fromarray(arr, mode="RGB")))
    return imgs


def _bench_ort(onnx_path: Path, tensors: list[np.ndarray], fp32_probs: list[np.ndarray]) -> dict:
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
            t0 = time.perf_counter()
            logits = sess.run(["logits"], {"pixel_values": t})[0]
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


def export_and_benchmark_one(
    key: str, repo_id: str, out_dir: Path, val_images: list[tuple[str, Image.Image]]
) -> dict:
    processor = AutoImageProcessor.from_pretrained(repo_id)
    model = AutoModelForImageClassification.from_pretrained(repo_id)
    model.eval()
    id2label = {str(k): str(v) for k, v in model.config.id2label.items()}

    size_cfg = getattr(processor, "size", {"height": 224, "width": 224})
    height = int(size_cfg.get("height") or size_cfg.get("shortest_edge") or 224)
    width = int(size_cfg.get("width") or size_cfg.get("shortest_edge") or 224)
    mean = list(getattr(processor, "image_mean", [0.5, 0.5, 0.5]))
    std = list(getattr(processor, "image_std", [0.5, 0.5, 0.5]))

    manual_tensors = []
    max_prep_diff = 0.0
    fp32_probs = []
    with torch.inference_mode():
        for _, img in val_images:
            pt = processor(images=img, return_tensors="pt")["pixel_values"]
            mt = _manual_preprocess(img, width, height, mean, std)
            max_prep_diff = max(max_prep_diff, float(np.max(np.abs(pt.numpy() - mt))))
            manual_tensors.append(mt)
            logits = model(pixel_values=pt).logits.numpy()
            fp32_probs.append(_softmax(logits)[0])

    fp32_path = out_dir / f"{key}_fp32.onnx"
    torch.onnx.export(
        model,
        (torch.from_numpy(manual_tensors[0]),),
        str(fp32_path),
        input_names=["pixel_values"],
        output_names=["logits"],
        dynamic_axes={"pixel_values": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    del model
    gc.collect()
    fp32_mb = round(fp32_path.stat().st_size / (1024 * 1024), 2)

    candidates = {}
    prep_path = out_dir / f"{key}_prep.onnx"
    sel_int8_path = out_dir / f"{key}_selective_int8.onnx"
    quant_pre_process(str(fp32_path), str(prep_path))

    # Exclude classifier / pooler heads from MatMul quantization to preserve calibration
    onnx_m = onnx.load(str(prep_path), load_external_data=False)
    exclude_nodes = [
        n.name
        for n in onnx_m.graph.node
        if n.name and any(k in n.name.lower() for k in ("classifier", "head", "pool"))
    ]
    del onnx_m

    quantize_dynamic(
        model_input=str(prep_path),
        model_output=str(sel_int8_path),
        weight_type=QuantType.QUInt8,
        per_channel=True,
        op_types_to_quantize=["MatMul"],
        nodes_to_exclude=exclude_nodes,
    )
    candidates["per_channel_selective_int8"] = _bench_ort(sel_int8_path, manual_tensors, fp32_probs)

    # Also keep raw dynamic int8 for comparison on prithiv
    raw_int8_path = out_dir / f"{key}_int8.onnx"
    quantize_dynamic(
        model_input=str(fp32_path),
        model_output=str(raw_int8_path),
        weight_type=QuantType.QUInt8,
        per_channel=True,
    )
    candidates["per_channel_int8"] = _bench_ort(raw_int8_path, manual_tensors, fp32_probs)

    # Never ship 327 MB FP32 into a 512 MB container (verified OOMKilled=true ExitCode=137)
    s = candidates["per_channel_selective_int8"]
    r = candidates["per_channel_int8"]
    if (s["top1_match_all"], -s["max_prob_diff"]) >= (r["top1_match_all"], -r["max_prob_diff"]):
        chosen_mode, chosen_src = "per_channel_selective_int8", sel_int8_path
    else:
        chosen_mode, chosen_src = "per_channel_int8", raw_int8_path

    final_path = out_dir / f"{key}_model.onnx"
    chosen_src.replace(final_path)

    meta = {
        "repo_id": repo_id,
        "precision": chosen_mode,
        "id2label": id2label,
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
        "fp32_mb": fp32_mb,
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
    print(json.dumps({"benchmark": results}, indent=2), flush=True)


if __name__ == "__main__":
    main()
