"""
Ready-to-apply single-image deepfake handler for:
  https://huggingface.co/spaces/aahsann/verifai-deepfake-detector (app.py)

Reuses the exact loaded `MODEL` (`best_auc.pth.zip`), `LOCK`, `DEVICE`,
`crop_frames`, `MEAN`, `STD`, and `SIZE = 224` without adding another model.
Preserves `/analyze` (video) unchanged and exposes `/analyze_image` using
`active_branches={"frame"}` with `mask_temporal=[False]` and `mask_audio=[False]`.
"""

IMAGE_EXTENSIONS = [".jpg", ".jpeg", ".png", ".webp"]


def make_single_image_batch(rgb_frame):
    resized = cv2.resize(rgb_frame, (SIZE, SIZE), interpolation=cv2.INTER_LINEAR)
    tensor = torch.from_numpy(resized.copy()).permute(2, 0, 1).float() / 255.0
    mean = MEAN.squeeze(1)
    std = STD.squeeze(1)
    frame = ((tensor - mean) / std).unsqueeze(0).to(DEVICE)

    dummy_clip = torch.zeros((1, 3, CLIP_LEN, SIZE, SIZE), device=DEVICE)
    dummy_audio = torch.zeros((1, 64000), device=DEVICE)
    return {
        "frame": frame,
        "clip": dummy_clip,
        "audio": dummy_audio,
        "mask_frame": torch.tensor([True], device=DEVICE),
        "mask_temporal": torch.tensor([False], device=DEVICE),
        "mask_audio": torch.tensor([False], device=DEVICE),
    }


def analyze_image(image_path, face_crop=True):
    if not image_path:
        return None, {"status": "inconclusive", "reason": "missing_file", "message": "No image uploaded."}

    try:
        path = Path(image_path)
        if not path.exists() or path.stat().st_size > 10 * 1024 * 1024:
            raise ValueError("Image missing or larger than 10 MB.")

        bgr = cv2.imread(str(path), cv2.IMREAD_COLOR)
        if bgr is None or bgr.size == 0:
            raise ValueError("Cannot decode uploaded image.")

        rgb = cv2.cvtColor(bgr, cv2.COLOR_BGR2RGB)
        if MODEL is None:
            return None, {
                "status": "model_unavailable",
                "checkpoint_error": MODEL_ERROR,
            }

        frames, cropped = crop_frames([rgb], bool(face_crop))
        if bool(face_crop) and not cropped:
            return None, {
                "status": "inconclusive",
                "reason": "no_face_detected",
                "prediction": "INCONCLUSIVE",
                "face_cropped": False,
                "modalities_used": [],
                "checkpoint": MODEL_NAME,
                "message": "No face detected for face-deepfake screening; returning INCONCLUSIVE.",
            }

        batch = make_single_image_batch(frames[0])
        with LOCK, torch.inference_mode():
            result = MODEL(batch, active_branches={"frame"})["joint_logit"].reshape(-1)

        if result.numel() != 1 or not torch.isfinite(result).all():
            raise ValueError("Invalid model output.")

        p = float(torch.sigmoid(result[0]).item())
        label = {"FAKE": round(p, 5), "REAL": round(1 - p, 5)}
        details = {
            "status": "success",
            "prediction": "FAKE" if p >= 0.5 else "REAL",
            "fake_probability": round(p, 5),
            "real_probability": round(1 - p, 5),
            "modalities_used": ["frame"],
            "face_cropped": cropped,
            "checkpoint": MODEL_NAME,
            "disclaimer": (
                "Frame-branch face manipulation estimate without temporal video/audio. "
                "Does not establish general non-face AI-art detection."
            ),
        }
        return label, details

    except Exception as e:
        print("[VerifAI] Image analysis failed:", repr(e))
        return None, {
            "status": "error",
            "error_type": type(e).__name__,
            "message": str(e),
        }


# Wire inside `with gr.Blocks(...) as demo:` alongside existing video `/analyze`:
#   image_input = gr.File(label="Upload image", type="filepath", file_types=IMAGE_EXTENSIONS)
#   image_crop = gr.Checkbox(label="Crop to detected face", value=True)
#   image_button = gr.Button("Analyze Image")
#   image_button.click(
#       analyze_image,
#       inputs=[image_input, image_crop],
#       outputs=[label, details],
#       api_name="analyze_image",
#       concurrency_limit=1,
#   )
