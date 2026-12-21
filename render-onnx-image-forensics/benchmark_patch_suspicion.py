import json
import os
import time
import urllib.request
from io import BytesIO
from pathlib import Path

import numpy as np
import onnxruntime as ort
import psutil
import torch
from PIL import Image, ImageFilter
from transformers import AutoImageProcessor, AutoModelForImageClassification

from patch_suspicion import compute_regional_suspicion

MODEL_ID = "Ateeqq/ai-vs-human-image-detector"
SAMPLE_URLS = {
    "genuine_1": "https://picsum.photos/seed/verifai_g1/512/512",
    "genuine_2": "https://picsum.photos/seed/verifai_g2/512/512",
    "genuine_3": "https://picsum.photos/seed/verifai_g3/512/512",
}


def fetch_img(url: str) -> Image.Image:
    req = urllib.request.Request(url, headers={"User-Agent": "VerifAI-Bench/1.0"})
    with urllib.request.urlopen(req, timeout=15) as resp:
        return Image.open(BytesIO(resp.read())).convert("RGB").resize((512, 512))


def make_inpaint_sample(img: Image.Image, box=(140, 140, 340, 340)):
    out = img.copy()
    patch = img.crop(box).filter(ImageFilter.GaussianBlur(radius=14))
    out.paste(patch, (box[0], box[1]))
    mask = np.zeros((512, 512), dtype=np.uint8)
    mask[box[1]:box[3], box[0]:box[2]] = 1
    return out, mask


def export_ateeqq_onnx(out_path: Path):
    if out_path.exists():
        return
    model = AutoModelForImageClassification.from_pretrained(MODEL_ID)
    model.eval()
    dummy = torch.randn(1, 3, 224, 224)
    torch.onnx.export(
        model,
        dummy,
        str(out_path),
        input_names=["pixel_values"],
        output_names=["logits"],
        opset_version=17,
    )


def main():
    out_dir = Path("benchmark_artifacts")
    out_dir.mkdir(exist_ok=True)
    onnx_path = out_dir / "ateeqq_fp32.onnx"
    export_ateeqq_onnx(onnx_path)
    print(f"Ateeqq ONNX size: {onnx_path.stat().st_size / (1024*1024):.2f} MB")

    proc = psutil.Process(os.getpid())
    sess = ort.InferenceSession(str(onnx_path), providers=["CPUExecutionProvider"])
    load_rss = proc.memory_info().rss / (1024 * 1024)

    g1 = fetch_img(SAMPLE_URLS["genuine_1"])
    g2 = fetch_img(SAMPLE_URLS["genuine_2"])
    g3 = fetch_img(SAMPLE_URLS["genuine_3"])
    inp1, mask1 = make_inpaint_sample(g1)
    inp2, mask2 = make_inpaint_sample(g2, (100, 100, 300, 300))

    samples = [
        ("genuine_1", "genuine", g1, np.zeros((512, 512), dtype=np.uint8)),
        ("genuine_2", "genuine", g2, np.zeros((512, 512), dtype=np.uint8)),
        ("genuine_3", "genuine", g3, np.zeros((512, 512), dtype=np.uint8)),
        ("inpaint_1", "ai_inpainted", inp1, mask1),
        ("inpaint_2", "ai_inpainted", inp2, mask2),
    ]

    results = []
    for name, cat, img, gt in samples:
        res = compute_regional_suspicion(img, sess, input_name="pixel_values", ai_index=0)
        smap = res.pop("suspicion_map")
        pred = (smap >= 0.60).astype(np.uint8)
        tp = int(np.sum((pred == 1) & (gt == 1)))
        fp = int(np.sum((pred == 1) & (gt == 0)))
        fn = int(np.sum((pred == 0) & (gt == 1)))
        tn = int(np.sum((pred == 0) & (gt == 0)))
        f1 = (2 * tp) / (2 * tp + fp + fn) if (2 * tp + fp + fn) > 0 else 0.0
        iou = tp / (tp + fp + fn) if (tp + fp + fn) > 0 else 0.0
        fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
        results.append({
            "sample": name,
            "category": cat,
            "global_ai_prob": res["global_ai_probability"],
            "max_regional": res["max_regional_suspicion"],
            "mean_regional": res["mean_regional_suspicion"],
            "suspicious_area_pct": res["suspicious_area_pct"],
            "f1": round(f1, 4),
            "iou": round(iou, 4),
            "fpr": round(fpr, 4),
            "latency_ms": res["latency_ms"],
        })

    peak_rss = proc.memory_info().rss / (1024 * 1024)
    summary = {
        "load_rss_mb": round(load_rss, 2),
        "peak_rss_mb": round(peak_rss, 2),
        "results": results,
    }
    print("PATCH_BENCH_SUMMARY=" + json.dumps(summary, indent=2))
    (out_dir / "patch_suspicion_results.json").write_text(json.dumps(summary, indent=2))


if __name__ == "__main__":
    main()
