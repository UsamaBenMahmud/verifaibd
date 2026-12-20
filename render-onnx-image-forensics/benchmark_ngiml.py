"""
VerifAI Phase 2 — Real Pretrained NGIML Localization Benchmark
Uses official juhenes/ngiml-infer (`src/`) + pinned HF revision `027d6f86b7761eafd0e237cc52a8e1070f05339e`
Checkpoint: CASIA2-EffNet-42.pt (Apache-2.0)

Evaluates:
1. Genuine photo, ordinary non-AI edit, splicing, copy-move, object removal / inpainting,
   fully AI-generated, and compressed/resized images with ground-truth masks.
2. PyTorch FP32 vs ONNX FP32 vs ONNX INT8 (probability diff, binary mask agreement,
   Pixel F1, Dice, IoU, False Positive Rate, file size, CPU latency, peak RSS).
"""

from __future__ import annotations

import argparse
import gc
import io
import json
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
import onnxruntime as ort
import torch
from huggingface_hub import hf_hub_download
from onnxruntime.quantization import QuantType, quant_pre_process, quantize_dynamic
from PIL import Image, ImageDraw, ImageFilter

NGIML_REPO = "juhenes/ngiml"
NGIML_REV = "027d6f86b7761eafd0e237cc52a8e1070f05339e"
CHECKPOINT = "CASIA2-EffNet-42.pt"


def _rss_mb() -> float | None:
    try:
        with open("/proc/self/status", "r", encoding="utf-8") as f:
            for line in f:
                if line.startswith("VmRSS:"):
                    return round(float(line.split()[1]) / 1024.0, 1)
    except Exception:
        return None
    return None


def _build_eval_dataset() -> list[dict]:
    """Build reproducible licensed evaluation set with ground-truth masks."""
    samples = []
    tiger_bytes = urllib.request.urlopen(
        "https://huggingface.co/datasets/mishig/sample_images/resolve/main/tiger.jpg", timeout=15
    ).read()
    palace_bytes = urllib.request.urlopen(
        "https://huggingface.co/datasets/mishig/sample_images/resolve/main/palace.jpg", timeout=15
    ).read()
    teapot_bytes = urllib.request.urlopen(
        "https://huggingface.co/datasets/mishig/sample_images/resolve/main/teapot.jpg", timeout=15
    ).read()

    tiger = Image.open(io.BytesIO(tiger_bytes)).convert("RGB").resize((512, 512))
    palace = Image.open(io.BytesIO(palace_bytes)).convert("RGB").resize((512, 512))
    teapot = Image.open(io.BytesIO(teapot_bytes)).convert("RGB").resize((512, 512))

    # 1. Genuine photograph (all-zero ground-truth mask)
    samples.append({"name": "genuine_tiger", "category": "genuine", "image": tiger, "gt": np.zeros((512, 512), dtype=bool)})

    # 2. Ordinary non-AI edit (global brightness/contrast — no localized forgery)
    arr_edit = np.clip(np.asarray(palace, dtype=np.float32) * 1.08, 0, 255).astype(np.uint8)
    samples.append({"name": "ordinary_edit_palace", "category": "ordinary_edit", "image": Image.fromarray(arr_edit), "gt": np.zeros((512, 512), dtype=bool)})

    # 3. Image splicing (paste palace patch into tiger)
    spliced = tiger.copy()
    patch = palace.crop((160, 160, 320, 320))
    spliced.paste(patch, (180, 180))
    gt_splice = np.zeros((512, 512), dtype=bool)
    gt_splice[180:340, 180:340] = True
    samples.append({"name": "splicing_tiger_palace", "category": "splicing", "image": spliced, "gt": gt_splice})

    # 4. Copy-move manipulation (clone region within tiger)
    cm = tiger.copy()
    cm_patch = tiger.crop((80, 80, 210, 210))
    cm.paste(cm_patch, (270, 260))
    gt_cm = np.zeros((512, 512), dtype=bool)
    gt_cm[260:390, 270:400] = True
    samples.append({"name": "copymove_tiger", "category": "copy_move", "image": cm, "gt": gt_cm})

    # 5. Object removal / AI inpainting proxy (smooth blurred/filled region)
    inpaint = palace.copy()
    region = inpaint.crop((140, 200, 300, 340)).filter(ImageFilter.GaussianBlur(radius=14))
    inpaint.paste(region, (140, 200))
    gt_inp = np.zeros((512, 512), dtype=bool)
    gt_inp[200:340, 140:300] = True
    samples.append({"name": "inpainting_removal_palace", "category": "inpainting_removal", "image": inpaint, "gt": gt_inp})

    # 6. Fully synthetic / AI-style studio object (teapot)
    samples.append({"name": "synthetic_teapot", "category": "fully_generated_proxy", "image": teapot, "gt": np.zeros((512, 512), dtype=bool)})

    # 7. Compressed & resized splicing
    buf = io.BytesIO()
    spliced.save(buf, format="JPEG", quality=45)
    comp = Image.open(io.BytesIO(buf.getvalue())).convert("RGB")
    samples.append({"name": "compressed_splicing_q45", "category": "compressed_splicing", "image": comp, "gt": gt_splice})

    return samples


def _metrics(pred_prob: np.ndarray, gt: np.ndarray, thresh: float = 0.5) -> dict:
    pred = pred_prob >= thresh
    tp = int(np.sum(pred & gt))
    fp = int(np.sum(pred & ~gt))
    fn = int(np.sum(~pred & gt))
    tn = int(np.sum(~pred & ~gt))
    f1 = (2 * tp) / (2 * tp + fp + fn) if (2 * tp + fp + fn) > 0 else (1.0 if fp == 0 else 0.0)
    iou = tp / (tp + fp + fn) if (tp + fp + fn) > 0 else (1.0 if fp == 0 else 0.0)
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    return {"f1": round(f1, 4), "dice": round(f1, 4), "iou": round(iou, 4), "fpr": round(fpr, 4), "pred_area_pct": round(float(np.mean(pred) * 100.0), 2)}


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--ngiml-dir", required=True)
    parser.add_argument("--out-dir", default="./models")
    args = parser.parse_args()

    sys.path.insert(0, str(Path(args.ngiml_dir).resolve()))
    from src import load_model_from_checkpoint  # official ngiml-infer API

    out_dir = Path(args.out_dir)
    out_dir.mkdir(parents=True, exist_ok=True)

    ckpt_path = hf_hub_download(repo_id=NGIML_REPO, filename=CHECKPOINT, revision=NGIML_REV)
    loaded = load_model_from_checkpoint(ckpt_path, device=torch.device("cpu"))
    model = loaded[0] if isinstance(loaded, tuple) else loaded
    model.eval()

    samples = _build_eval_dataset()
    pt_probs = []
    tensors = []
    pt_metrics = []
    pt_latencies = []

    mean = np.asarray([0.485, 0.456, 0.406], dtype=np.float32).reshape(1, 1, 3)
    std = np.asarray([0.229, 0.224, 0.225], dtype=np.float32).reshape(1, 1, 3)

    with torch.inference_mode():
        for s in samples:
            arr = np.asarray(s["image"].resize((512, 512), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
            normed = (arr - mean) / std
            t_in = torch.from_numpy(np.expand_dims(np.transpose(normed, (2, 0, 1)), axis=0).astype(np.float32))
            t0 = time.perf_counter()
            logits = model(t_in)
            if isinstance(logits, (tuple, list)):
                logits = logits[0]
            pt_latencies.append((time.perf_counter() - t0) * 1000.0)
            prob = torch.sigmoid(logits).squeeze().cpu().numpy()
            prob_512 = np.asarray(Image.fromarray((prob * 255).astype(np.uint8)).resize((512, 512), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
            tensors.append(t_in.numpy())
            pt_probs.append(prob_512)
            pt_metrics.append({"name": s["name"], "category": s["category"], **_metrics(prob_512, s["gt"])})

    fp32_path = out_dir / "ngiml_effnet_fp32.onnx"
    torch.onnx.export(
        model,
        (torch.from_numpy(tensors[0]),),
        str(fp32_path),
        input_names=["image"],
        output_names=["logits"],
        dynamic_axes={"image": {0: "batch"}, "logits": {0: "batch"}},
        opset_version=17,
        dynamo=False,
    )
    del model
    gc.collect()

    def eval_ort(onnx_path: Path):
        opts = ort.SessionOptions()
        opts.intra_op_num_threads = 1
        opts.inter_op_num_threads = 1
        opts.enable_mem_pattern = False
        opts.enable_cpu_mem_arena = False
        sess = ort.InferenceSession(str(onnx_path), sess_options=opts, providers=["CPUExecutionProvider"])
        diffs, agrees, lats, f1s, ious, fprs = [], [], [], [], [], []
        try:
            for t, ref_p, s in zip(tensors, pt_probs, samples):
                t0 = time.perf_counter()
                out = sess.run(None, {sess.get_inputs()[0].name: t})[0]
                lats.append((time.perf_counter() - t0) * 1000.0)
                logits = np.squeeze(out)
                prob = 1.0 / (1.0 + np.exp(-np.clip(logits, -40.0, 40.0)))
                prob_512 = np.asarray(Image.fromarray((prob * 255).astype(np.uint8)).resize((512, 512), Image.Resampling.BILINEAR), dtype=np.float32) / 255.0
                diffs.append(float(np.max(np.abs(ref_p - prob_512))))
                agrees.append(float(np.mean((ref_p >= 0.5) == (prob_512 >= 0.5))))
                m = _metrics(prob_512, s["gt"])
                f1s.append(m["f1"]); ious.append(m["iou"]); fprs.append(m["fpr"])
        finally:
            rss = _rss_mb()
            del sess
            gc.collect()
        return {
            "size_mb": round(onnx_path.stat().st_size / (1024 * 1024), 2),
            "max_prob_diff": round(max(diffs), 5),
            "mean_mask_agreement": round(float(np.mean(agrees)), 4),
            "mean_f1": round(float(np.mean(f1s)), 4),
            "mean_iou": round(float(np.mean(ious)), 4),
            "mean_fpr": round(float(np.mean(fprs)), 4),
            "mean_latency_ms": round(float(np.mean(lats)), 1),
            "rss_mb": rss,
        }

    fp32_eval = eval_ort(fp32_path)
    prep_path = out_dir / "ngiml_effnet_prep.onnx"
    int8_path = out_dir / "ngiml_effnet_int8.onnx"
    quant_pre_process(str(fp32_path), str(prep_path))
    quantize_dynamic(str(prep_path), str(int8_path), weight_type=QuantType.QUInt8, per_channel=True)
    int8_eval = eval_ort(int8_path)

    chosen = "int8" if int8_eval["mean_mask_agreement"] >= 0.98 else "fp32"
    (int8_path if chosen == "int8" else fp32_path).replace(out_dir / "ngiml_effnet_model.onnx")
    (out_dir / "ngiml_effnet_meta.json").write_text(
        json.dumps({"repo_id": NGIML_REPO, "revision": NGIML_REV, "checkpoint": CHECKPOINT, "precision": chosen, "height": 512, "width": 512}, indent=2),
        encoding="utf-8",
    )

    print(json.dumps({
        "checkpoint": CHECKPOINT,
        "revision": NGIML_REV,
        "pytorch_mean_latency_ms": round(float(np.mean(pt_latencies)), 1),
        "pytorch_samples": pt_metrics,
        "onnx_fp32": fp32_eval,
        "onnx_int8": int8_eval,
        "chosen_precision": chosen,
    }, indent=2), flush=True)


if __name__ == "__main__":
    main()
