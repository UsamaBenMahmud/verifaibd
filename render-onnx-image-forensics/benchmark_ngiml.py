import os
import sys
import time
import json
import urllib.request
from io import BytesIO
from pathlib import Path

import numpy as np
import torch
from PIL import Image, ImageDraw, ImageFilter, ImageEnhance
from huggingface_hub import hf_hub_download

NGIML_INFER_DIR = os.environ.get("NGIML_INFER_DIR", "/tmp/ngiml-infer")
if NGIML_INFER_DIR not in sys.path:
    sys.path.insert(0, NGIML_INFER_DIR)

from src import load_model_from_checkpoint  # type: ignore

NGIML_REPO = "juhenes/ngiml"
NGIML_REV = "027d6f86b7761eafd0e237cc52a8e1070f05339e"

CHECKPOINTS = [
    "CASIA2-EffNet+Noise-42.pt",
    "TampCOCO-Full-42.pt",
]

THRESHOLDS = [0.30, 0.40, 0.50, 0.60, 0.70, 0.80]
IMAGENET_MEAN = np.array([0.485, 0.456, 0.406], dtype=np.float32)
IMAGENET_STD = np.array([0.229, 0.224, 0.225], dtype=np.float32)

# Publicly accessible CC0 / Wikimedia / standard test images
SAMPLE_URLS = {
    "cathedral": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3a/Cat03.jpg/640px-Cat03.jpg",
    "landscape": "https://upload.wikimedia.org/wikipedia/commons/thumb/4/47/PNG_transparency_demonstration_1.png/640px-PNG_transparency_demonstration_1.png",
    "bridge": "https://upload.wikimedia.org/wikipedia/commons/thumb/a/a3/June_odd-eyed-cat.jpg/640px-June_odd-eyed-cat.jpg",
    "flower": "https://upload.wikimedia.org/wikipedia/commons/thumb/b/b6/Image_created_with_a_mobile_phone.png/640px-Image_created_with_a_mobile_phone.png",
    "building": "https://upload.wikimedia.org/wikipedia/commons/thumb/3/3f/Fronalpstock_big.jpg/640px-Fronalpstock_big.jpg",
}


def fetch_image(name: str, size=(512, 512)) -> Image.Image:
    url = SAMPLE_URLS.get(name)
    if url:
        try:
            req = urllib.request.Request(url, headers={"User-Agent": "VerifAI-Benchmark/1.0"})
            with urllib.request.urlopen(req, timeout=15) as resp:
                img = Image.open(BytesIO(resp.read())).convert("RGB")
                return img.resize(size, Image.Resampling.BILINEAR)
        except Exception as e:
            print(f"[warn] failed to fetch {name}: {e}")
    # Deterministic textured fallback if network fetch fails
    rng = np.random.default_rng(abs(hash(name)) % (2**32))
    arr = rng.integers(40, 220, size=(size[1], size[0], 3), dtype=np.uint8)
    return Image.fromarray(arr, mode="RGB").filter(ImageFilter.GaussianBlur(radius=1.2))


def make_copy_move(img: Image.Image, src_box=(60, 60, 180, 180), dst=(280, 280)):
    out = img.copy()
    patch = img.crop(src_box)
    out.paste(patch, dst)
    mask = np.zeros((img.height, img.width), dtype=np.uint8)
    w, h = src_box[2] - src_box[0], src_box[3] - src_box[1]
    mask[dst[1]:dst[1] + h, dst[0]:dst[0] + w] = 1
    return out, mask


def make_splicing(base: Image.Image, donor: Image.Image, src_box=(100, 100, 260, 260), dst=(150, 150)):
    out = base.copy()
    patch = donor.crop(src_box)
    out.paste(patch, dst)
    mask = np.zeros((base.height, base.width), dtype=np.uint8)
    w, h = src_box[2] - src_box[0], src_box[3] - src_box[1]
    mask[dst[1]:dst[1] + h, dst[0]:dst[0] + w] = 1
    return out, mask


def make_ai_inpainting_sim(img: Image.Image, box=(160, 160, 340, 340)):
    # Simulates smooth generative fill / object removal with feathered boundary
    out = img.copy()
    region = img.crop(box).filter(ImageFilter.GaussianBlur(radius=12))
    out.paste(region, (box[0], box[1]))
    mask = np.zeros((img.height, img.width), dtype=np.uint8)
    mask[box[1]:box[3], box[0]:box[2]] = 1
    return out, mask


def make_ordinary_edit(img: Image.Image):
    # Global brightness/contrast + JPEG recompression (should NOT be flagged as localized forgery)
    out = ImageEnhance.Contrast(img).enhance(1.15)
    buf = BytesIO()
    out.save(buf, format="JPEG", quality=85)
    buf.seek(0)
    return Image.open(buf).convert("RGB"), np.zeros((img.height, img.width), dtype=np.uint8)


def make_compressed(img: Image.Image, mask: np.ndarray, quality=55):
    buf = BytesIO()
    img.save(buf, format="JPEG", quality=quality)
    buf.seek(0)
    return Image.open(buf).convert("RGB"), mask


def build_datasets():
    base_a = fetch_image("cathedral")
    base_b = fetch_image("bridge")
    base_c = fetch_image("flower")
    base_d = fetch_image("building")
    base_e = fetch_image("landscape")

    # Calibration set (8 samples)
    calib = [
        ("cal_genuine_1", "genuine", base_a, np.zeros((512, 512), dtype=np.uint8)),
        ("cal_ordinary_1", "ordinary_non_ai_edit", *make_ordinary_edit(base_b)),
        ("cal_copymove_1", "copy_move", *make_copy_move(base_a, (40, 40, 180, 180), (260, 260))),
        ("cal_splicing_1", "splicing", *make_splicing(base_a, base_b, (80, 80, 240, 240), (140, 140))),
        ("cal_inpaint_1", "ai_inpainting", *make_ai_inpainting_sim(base_c, (150, 150, 330, 330))),
        ("cal_removal_1", "object_removal", *make_ai_inpainting_sim(base_d, (100, 120, 280, 300))),
    ]
    cm_img, cm_mask = make_copy_move(base_c, (50, 50, 190, 190), (250, 250))
    calib.append(("cal_compressed_1", "compressed_resized", *make_compressed(cm_img, cm_mask, quality=50)))
    calib.append(("cal_genuine_2", "genuine", base_d, np.zeros((512, 512), dtype=np.uint8)))

    # Held-out test set (10 samples)
    test = [
        ("test_genuine_1", "genuine", base_c, np.zeros((512, 512), dtype=np.uint8)),
        ("test_genuine_2", "genuine", base_e, np.zeros((512, 512), dtype=np.uint8)),
        ("test_ordinary_1", "ordinary_non_ai_edit", *make_ordinary_edit(base_d)),
        ("test_copymove_1", "copy_move", *make_copy_move(base_b, (60, 60, 210, 210), (270, 240))),
        ("test_splicing_1", "splicing", *make_splicing(base_d, base_c, (90, 90, 260, 260), (120, 180))),
        ("test_splicing_2", "splicing", *make_splicing(base_e, base_a, (70, 70, 230, 230), (200, 150))),
        ("test_inpaint_1", "ai_inpainting", *make_ai_inpainting_sim(base_b, (140, 140, 340, 340))),
        ("test_removal_1", "object_removal", *make_ai_inpainting_sim(base_e, (180, 100, 360, 280))),
    ]
    sp_img, sp_mask = make_splicing(base_b, base_d, (80, 80, 240, 240), (160, 160))
    test.append(("test_compressed_1", "compressed_resized", *make_compressed(sp_img, sp_mask, quality=50)))
    test.append(("test_unseen_1", "unseen_source", *make_copy_move(base_e, (30, 30, 170, 170), (290, 290))))

    return calib, test


def preprocess(img: Image.Image) -> torch.Tensor:
    arr = np.asarray(img, dtype=np.float32) / 255.0
    arr = (arr - IMAGENET_MEAN) / IMAGENET_STD
    arr = np.transpose(arr, (2, 0, 1))
    return torch.from_numpy(arr).unsqueeze(0)


def compute_metrics(prob_map: np.ndarray, gt_mask: np.ndarray, thr: float):
    pred = (prob_map >= thr).astype(np.uint8)
    gt = (gt_mask > 0).astype(np.uint8)
    tp = int(np.sum((pred == 1) & (gt == 1)))
    fp = int(np.sum((pred == 1) & (gt == 0)))
    fn = int(np.sum((pred == 0) & (gt == 1)))
    tn = int(np.sum((pred == 0) & (gt == 0)))

    precision = tp / (tp + fp) if (tp + fp) > 0 else 0.0
    recall = tp / (tp + fn) if (tp + fn) > 0 else 0.0
    f1 = (2 * tp) / (2 * tp + fp + fn) if (2 * tp + fp + fn) > 0 else 0.0
    iou = tp / (tp + fp + fn) if (tp + fp + fn) > 0 else 0.0
    fpr = fp / (fp + tn) if (fp + tn) > 0 else 0.0
    img_fp = 1 if (gt.sum() == 0 and (pred.mean() >= 0.01)) else 0
    return {
        "precision": precision,
        "recall": recall,
        "f1": f1,
        "iou": iou,
        "fpr": fpr,
        "img_fp": img_fp,
        "has_gt": bool(gt.sum() > 0),
    }


def evaluate_checkpoint(ckpt_name: str, calib, test):
    print(f"\n=== Evaluating {ckpt_name} ===")
    ckpt_path = hf_hub_download(repo_id=NGIML_REPO, filename=ckpt_name, revision=NGIML_REV)
    model = load_model_from_checkpoint(ckpt_path, device=torch.device("cpu"))
    model.eval()

    def infer_all(dataset):
        probs = []
        latencies = []
        with torch.no_grad():
            for sample_id, cat, img, mask in dataset:
                x = preprocess(img)
                t0 = time.perf_counter()
                out = model(x)
                latencies.append((time.perf_counter() - t0) * 1000.0)
                if isinstance(out, (tuple, list)):
                    out = out[0]
                prob = torch.sigmoid(out).squeeze().cpu().numpy()
                probs.append((sample_id, cat, prob, mask))
        return probs, float(np.mean(latencies))

    calib_probs, calib_lat = infer_all(calib)
    best_thr = 0.50
    best_score = -1e9
    for thr in THRESHOLDS:
        f1s, fprs = [], []
        for _, cat, prob, mask in calib_probs:
            m = compute_metrics(prob, mask, thr)
            if m["has_gt"]:
                f1s.append(m["f1"])
            else:
                fprs.append(m["fpr"])
        mean_f1 = float(np.mean(f1s)) if f1s else 0.0
        mean_fpr = float(np.mean(fprs)) if fprs else 0.0
        score = mean_f1 - (0.5 * mean_fpr if mean_fpr > 0.05 else 0.0)
        print(f"  [calib] thr={thr:.2f} mean_f1={mean_f1:.4f} genuine_fpr={mean_fpr:.4f}")
        if score > best_score:
            best_score = score
            best_thr = thr

    test_probs, test_lat = infer_all(test)
    per_cat = {}
    tampered_f1, tampered_iou, genuine_fpr, genuine_img_fp = [], [], [], []
    inpaint_f1 = []

    for sample_id, cat, prob, mask in test_probs:
        m = compute_metrics(prob, mask, best_thr)
        per_cat.setdefault(cat, []).append(m)
        if m["has_gt"]:
            tampered_f1.append(m["f1"])
            tampered_iou.append(m["iou"])
            if cat in ("ai_inpainting", "object_removal"):
                inpaint_f1.append(m["f1"])
        else:
            genuine_fpr.append(m["fpr"])
            genuine_img_fp.append(m["img_fp"])

    summary = {
        "checkpoint": ckpt_name,
        "selected_threshold": best_thr,
        "mean_latency_ms": round(test_lat, 2),
        "test_mean_f1": round(float(np.mean(tampered_f1)), 4),
        "test_mean_iou": round(float(np.mean(tampered_iou)), 4),
        "test_genuine_pixel_fpr": round(float(np.mean(genuine_fpr)), 4),
        "test_genuine_image_fpr": round(float(np.mean(genuine_img_fp)), 4),
        "test_ai_inpainting_f1": round(float(np.mean(inpaint_f1)), 4) if inpaint_f1 else 0.0,
        "per_category": {
            cat: {
                "f1": round(float(np.mean([x["f1"] for x in items])), 4),
                "iou": round(float(np.mean([x["iou"] for x in items])), 4),
                "fpr": round(float(np.mean([x["fpr"] for x in items])), 4),
            }
            for cat, items in per_cat.items()
        },
    }
    summary["passes_targets"] = (
        summary["test_mean_f1"] >= 0.60
        and summary["test_mean_iou"] >= 0.40
        and summary["test_genuine_pixel_fpr"] <= 0.05
        and summary["test_ai_inpainting_f1"] >= 0.40
    )
    print(f"  [test] summary={json.dumps(summary, indent=2)}")
    return summary, model


def main():
    calib, test = build_datasets()
    results = []
    best_model = None
    best_f1 = -1.0
    for ckpt in CHECKPOINTS:
        summary, model = evaluate_checkpoint(ckpt, calib, test)
        results.append(summary)
        if summary["test_mean_f1"] > best_f1:
            best_f1 = summary["test_mean_f1"]
            best_model = (ckpt, model)

    out_dir = Path("benchmark_artifacts")
    out_dir.mkdir(exist_ok=True)
    (out_dir / "ngiml_v2_results.json").write_text(json.dumps(results, indent=2))

    if best_model is not None:
        ckpt_name, model = best_model
        dummy = torch.randn(1, 3, 512, 512)
        onnx_path = out_dir / "ngiml_best.onnx"
        torch.onnx.export(
            model,
            dummy,
            str(onnx_path),
            input_names=["input"],
            output_names=["output"],
            opset_version=17,
        )
        print(f"Exported {ckpt_name} to {onnx_path} ({onnx_path.stat().st_size / (1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
