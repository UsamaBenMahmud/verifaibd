# Image Upload & Verification in the Detect Section

## What happens now
- `/detect` only accepts video files — uploading an image shows the error "Only video files are supported".
- A fully working AI image verifier already exists (Sightengine + Gemini explanation) but only on the separate `/detect-image-ai` page.

## What will change

### 1. Image / Video mode on the Detect page
- Add a clear **🎬 Video / 🖼️ Image** mode switch at the top of `/detect` (reuse the existing ModeTabs styling).
- Page title and helper text update per mode (bilingual EN/BN), e.g. "Analyze Image — upload a photo to verify if it's AI-generated or real."

### 2. Image mode — real verification, not a preview notice
- **Upload tab:** drag & drop or pick JPG / PNG / WebP (max 10MB), with image thumbnail preview.
- **URL tab:** paste a public image URL and analyze directly.
- Runs the real image model already built in `src/lib/imageAi.functions.ts`:
  - AI-generated score + verdict (AI / Authentic / Uncertain) with confidence
  - Generator attribution when available, plus the Gemini "visual estimate" fallback
  - Bilingual (Bangla + English) explanation
- Result card shows verdict banner, confidence bar, explanation, and a "Try the full Image Detector" link to `/detect-image-ai` for the detailed breakdown and PDF report.
- Saves to local history just like video analyses.

### 3. Smart file detection
- If a user drops an **image** while in Video mode (or vice versa), automatically switch to the right mode and analyze it — no more dead-end error message.

### 4. Video flow untouched
- The existing video deepfake pipeline, camera recorder, HF health check, and results UI stay exactly as they are.

## Technical details
- `src/routes/detect.tsx` — add mode state, image upload/URL handlers (base64 conversion, validation), image analyzing + result stages calling `analyzeAiImage` / `explainAiImage` / `estimateGenerator` server fns.
- New `src/components/detect/ImageResultCard.tsx` — compact verdict UI reusing the patterns from `/detect-image-ai`.
- `src/components/detect/ModeTabs.tsx` — trimmed to Video/Image (the "preview notice" component is removed since image mode is now real).
- No backend/database changes needed — server functions and secrets already exist.
