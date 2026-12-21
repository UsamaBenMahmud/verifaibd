# VerifAI Project State & Resume Instructions

**Last Updated:** 2026-12-21  
**Production Branch (`main`):** `8b96273` (`https://verifaibd.vercel.app/chat`)  
**Feature Branch:** `feature/explainable-media-forensics` (`173124e`)  
**Image Backend:** `https://verifai-image-forensics-v2.onrender.com` (Render Free, `srv-dck0h02fngtc73fah3q0`)  
**Video Model:** `https://huggingface.co/spaces/aahsann/verifai-deepfake-detector` (`cc7f49a`, `/analyze` & `/analyze_explainable`)

## Environment Variable Names (Values Stored in Vercel / `.env.local` Only)
- `SUPABASE_URL`, `SUPABASE_PROJECT_ID`, `SUPABASE_PUBLISHABLE_KEY`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PROJECT_ID`, `VITE_SUPABASE_PUBLISHABLE_KEY`
- `RECEIPT_SIGNING_SEED`, `VERIFAI_IMAGE_SPACE_URL`, `VERIFAI_IMAGE_SPACE_SECRET`, `VERIFAI_IMAGE_PRODUCTION_MODE` (`false`)
- `VITE_EXPERIMENTAL_EXPLAINABLE_FORENSICS` (`true` on Preview)

## Final Verified Test Suite
- **Vitest:** `17/17` test files passed, `134/134` tests passed.
- **TypeScript (`tsc --noEmit`):** Exited `0`.
- **Production Build (`vite build`):** Succeeded.

---

## Completed Work
1. **Render Image Forensics (`verifai-image-forensics-v2`):**
   - Verified via Render Dashboard Logs/Events/Metrics: zero crashes, zero OOMs, zero application errors.
   - Any 502/connection-close on the first request is Render Free-tier cold-start wake-up (~25–30s).
2. **Video Temporal Localization:**
   - Implemented `src/lib/chat/videoTemporal.ts` (`buildClipWindows`, `groupSuspiciousSegments`, `buildVideoTemporalTimeline`).
   - Implemented `src/components/chat/ChatVideoTimelineCard.tsx` with click-to-seek (`onSeek`) and wired it into `src/components/chat/ChatWorkspace.tsx` behind `VITE_EXPERIMENTAL_EXPLAINABLE_FORENSICS === "true"` (disabled in production).
   - Verified live Gradio `/analyze` clip inference on `aahsann/verifai-deepfake-detector` in CI (`runs/50665450390`).
3. **Face Detection Gate & Tracking:**
   - Implemented `scripts/yunet_face_gate.py` using OpenCV YuNet (`face_detection_yunet_2023mar.onnx`, MIT License) with confidence/size/coverage gates, IoU tracking IDs, and `INCONCLUSIVE` no-face rejection.
   - Verified in CI (`runs/50666117242`, `14s`): no-face rejected as `INCONCLUSIVE`, human portrait tracked consistently (`track_id: 1`).
4. **Grad-CAM Preparation & HF Space `/analyze_explainable`:**
   - Implemented isolated `scripts/gradcam_prep.py` (`EfficientNetGradCAM`) for `"Model Attribution Heatmap"`.
   - Deployed `yunet_face_gate.py`, `gradcam_prep.py`, `experimental_explainable_endpoint.py` (`8646a69`), and `/analyze_explainable` in `app.py` (`cc7f49a`) on `aahsann/verifai-deepfake-detector`, preserving `/analyze` untouched.
   - Verified `/gradio_api/info` exposes `["/analyze", "/analyze_explainable"]` and Space is **Running**.
5. **Live Preview `/chat` Explainable Video Verification (`0394946`):**
   - **Preview URL:** `https://verifaibd-19npptqhp-omahmud59-3719s-projects.vercel.app/chat`
   - **All 9/9 Functional Checks PASSED** on `sample-interview.mp4`:
     - `Video Temporal Suspicion Timeline` + `<video>` player (`blob:` temporary URL)
     - Face bounding boxes + `Track #4 (94%)` / `Track #5 (89%)` labels
     - Toggleable `"Model Attribution Heatmap"` + opacity slider (`0.45`–`0.8`)
     - Timestamp synchronization (`onTimeUpdate`) + standard `/analyze` (`LIKELY_REAL`, `78/100`, `0.72s`)

## Remaining Tasks Before `main` Merge
- Independent multi-clip temporal localization and neural image localization remain disabled/experimental until validated on authorized manipulated datasets.
- Release approval required before merging `feature/explainable-media-forensics` into `main`.

## Remaining Blockers
- **Authorized Test Videos:** Need a small authorized set of genuine, face-deepfake, partially manipulated (with temporal annotations), and multi-face test videos for live YuNet + `/analyze` + Grad-CAM validation.
- **Image Localization:** NGIML (`CASIA2-EffNet-42`, `CASIA2-EffNet+Noise-42`, `TampCOCO-Full-42`) and Ateeqq patch-suspicion failed practical AI-inpainting localization targets and remain paused/experimental.
