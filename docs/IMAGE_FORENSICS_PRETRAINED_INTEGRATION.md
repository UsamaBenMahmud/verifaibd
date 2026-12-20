# VerifAI — Pretrained Image Forensics Integration Plan & Implementation

**Status:** Deployment-prepared locally (`VERIFAI_IMAGE_PRODUCTION_MODE=false`, 0 real credits charged). Not deployed yet.

---

## 1. Selected Pretrained Models & License Comparison

| Candidate | Task | Weight File Size | License & Weight Terms | Free HF CPU (2 vCPU / 16 GB) Feasibility | Decision |
|---|---|---|---|---|---|
| `Ateeqq/ai-vs-human-image-detector` | AI-generated vs human screening | `354.4 MB` (`model.safetensors`, SigLIP2) | **`Apache-2.0`** (commercial allowed) | Excellent (fast CPU inference, standard `transformers`) | **Selected (Primary AI-Gen)** |
| `prithivMLmods/Deep-Fake-Detector-v2-Model` | Deepfake / facial & synthetic manipulation screening | `327.3 MB` (`model.safetensors`, ViT-Base) | **`Apache-2.0`** (commercial allowed) | Excellent (~`681.7 MB` combined with `Ateeqq`) | **Selected (Manipulation Screening)** |
| `abacusai/Smaug-AI-Image-Detector` | AI-generated image detection | `836.9 MB` (`embeddinggemma-2` base) | Card `apache-2.0`, base `google/embeddinggemma-2` subject to Gemma Terms of Use | Heavy on free CPU; Gemma base weight terms add restriction | Documented alternative |
| `mjkwon2021/CAT-Net` v2 | Image splicing localization | `>1 GB` combined (HRNet-W48 + DCT stream) | Unspecified root license; MS COCO/RAISE dataset terms | Incompatible (legacy Python 3.6 / PyTorch 1.1–1.5 + `jpegio` C-extension, slow CPU inference) | Deferred (needs GPU container) |
| `Organika/sdxl-detector` | SDXL AI detection | `331.4 MB` (Swin) | **`cc-by-nc-3.0`** | Fast, **rejected due to non-commercial license** | Rejected |

---

## 2. Independent Inference Space Architecture (`hf-space-image-forensics/`)

- `hf-space-image-forensics/app.py`: FastAPI CPU inference server (`GET /health`, `POST /analyze-image`) using lazy loading, `torch.inference_mode()`, 10 MB upload cap, JPEG/PNG/WebP header & dimension validation (`32..10000`), optional `VERIFAI_IMAGE_SPACE_SECRET` auth, and strict `BytesIO` memory cleanup.
- Keeps VerifAI's video Space (`aahsann/verifai-deepfake-detector`) completely untouched and independent.
- Never merges AI-generated probability and manipulation probability; explicitly reports `disagreement` and `localization.supported = false` (never fabricating neural segmentation masks).

---

## 3. VerifAI Chat Integration

- **Backend (`src/lib/chat/imageForensics.server.ts`):** `createFastApiImageSpaceAdapter()` calls `${VERIFAI_IMAGE_SPACE_URL}/analyze-image`; returns `INCONCLUSIVE` when `VERIFAI_IMAGE_SPACE_URL` is unset or upstream fails.
- **4-Verdict Report (`src/lib/chat/types.ts`, `ChatImageReportCard.tsx`):** Supports `LIKELY_AUTHENTIC`, `LIKELY_AI_GENERATED`, `POSSIBLE_MANIPULATION`, and `INCONCLUSIVE`, plus model disagreement banner, face manipulation assessment, EXIF/XMP/C2PA metadata indicators, confidence, and limitations.
- **Heatmap Integrity:** The browser `<canvas>` 8×8 Laplacian energy overlay in `ChatImageUploader.tsx` / `ChatImageReportCard.tsx` is explicitly labeled as a client-side spatial high-frequency variance overlay (`localization.supported = false`), never as a neural segmentation mask.

---

## 4. Benchmark & Limitations Disclosure

- **Local CPU Benchmark:** Not executed locally because Python/PyTorch is not installed in this Windows workspace (`C:` drive `ENOSPC`). Actual CPU latency and RAM usage must be measured inside the deployed Hugging Face Free CPU Docker Space (`/health` + `/analyze-image` `processing_ms`).
- **Remaining Limitations:** Whole-image classifiers (`SigLIP2` + `ViT-Base`) do not output pixel-level localization masks; partial inpainting/copy-move splicing can yield lower confidence or `INCONCLUSIVE`; free HF CPU Spaces sleep after inactivity (`503` cold starts).

---

## 5. Manual Deployment Instructions (When Approved)

1. Create a new **Docker** Hugging Face Space (Free CPU Basic) and push `hf-space-image-forensics/` (`app.py`, `requirements.txt`, `Dockerfile`, `README.md`).
2. Optionally set `VERIFAI_IMAGE_SPACE_SECRET` in HF Space secrets and Vercel secrets.
3. Set `VERIFAI_IMAGE_SPACE_URL=https://<your-space>.hf.space` in Vercel (`verifaibd`), keeping `VERIFAI_IMAGE_PRODUCTION_MODE=false` until live real-world evaluation passes.
