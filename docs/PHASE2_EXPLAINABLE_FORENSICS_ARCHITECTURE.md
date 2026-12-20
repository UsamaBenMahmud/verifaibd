# VerifAI Phase 2 — Explainable Image & Video Forensics Architecture

**Branch:** `feature/explainable-media-forensics` (branched from `main` `c8dd740`)  
**Status:** Phase 1–5 Architecture & Prototype Prepared (No production deployment, no DB changes, `VERIFAI_IMAGE_PRODUCTION_MODE=false`).

---

## Phase 1 — Localization Model Selection & License Matrix

| Candidate | Task | Checkpoint / Size | Verified License | CPU & 512 MB Feasibility | Decision |
|---|---|---|---|---|---|
| **`juhenes/ngiml`** (`CASIA2-EffNet-42.pt`) | Pixel-level forgery localization (splicing / copy-move) | **`104.7 MiB`** (`110 MB`) | **`Apache-2.0`** (commercial allowed) | **Feasible** — EfficientNet backbone, CPU-compatible, ONNX-exportable | **Selected (Primary CPU Localization)** |
| `mjkwon2021/CAT-Net` | Splicing & DCT compression localization | `>1 GB` (HRNet-W48 + DCT) | Unspecified root license + MS COCO/RAISE terms | Infeasible — legacy Python 3.6 / PyTorch 1.1–1.5 + `jpegio`, >512 MB | Deferred (GPU container) |
| `mjkwon2021/SAFIRE` | Forgery localization & partitioning | Hundreds of MB to GBs (SAM ViT) | **`CC BY-NC 4.0`** (Non-Commercial) | Rejected — **non-commercial license** + heavy SAM ViT | Rejected |
| `AntonNuzhdin/FUSED` | Diffusion AI inpainting localization | GB-scale MoE + semantic backbone | Academic release | Infeasible on Free 512 MB CPU | Deferred (GPU container) |

---

## Phase 4 — Chat Integration Controls (`ChatImageReportCard.tsx`)

- **Strict Separation:** Neural localization masks (`localization.supported = true`, `heatmap_png_data_url`, `binary_mask_png_data_url`, `regions`, `estimated_suspicious_area_pct`) are rendered separately from the client-side spatial Laplacian variance overlay (`heatmap`).
- **Interactive Controls:** Original image view, Neural Localization Heatmap toggle, Binary Mask toggle, Opacity slider (`0%–100%`), Suspicious Region selection (highlighting normalized bounding boxes), Estimated Suspicious Area (`%`), and Model Provenance / Limitations.

---

## Phase 5 — Video Localization Architecture (Additive, Not Deployed)

Preserves `aahsann/verifai-deepfake-detector` (`/analyze`) unchanged. Future additive pipeline:
1. **Timestamped Frame Extraction:** Sample frames at fixed FPS with `(frame_idx, timestamp_ms)` metadata.
2. **Overlapping Clip-Level Inference:** Sliding temporal windows (e.g., 16-frame clips with 50% overlap) producing per-window `fake_probability(t_start, t_end)`.
3. **Face Detection & Tracking:** Track face bounding boxes across frames (`track_id`, `bbox_norm`) so temporal scores bind to tracked subjects.
4. **Temporal Suspicion Timeline:** Render clickable suspicious segments `(t_start, t_end, score)` rather than inferring timestamps from a single whole-video score.
5. **Selected-Frame Spatial Localization:** Run `juhenes/ngiml` on user-selected or peak-suspicion keyframes with explicit model attribution (`Video: aahsann/verifai-deepfake-detector` vs `Spatial: juhenes/ngiml`).
