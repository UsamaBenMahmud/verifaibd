## Goal
Replace the current HF Space (Gradio) integration with the HuggingFace Inference API for `aahsann/4-teachers-fuse-deepfake-detector`, and display Real/Fake verdict with scores.

## Security note
The token you pasted (`hf_PmAkt…`) is now public — please **rotate it** in HuggingFace settings. I'll store the new one as a backend secret (`HF_API_TOKEN`), never in code.

## Changes

### 1. Secret
- Add `HF_API_TOKEN` via the secrets tool (you'll paste the rotated token).
- Keep/ignore the old `HF_SPACE_URL` (no longer used by the new path).

### 2. Server route — `src/routes/api/analyze-image.ts`
Rewrite the upstream call:
- Endpoint: `https://api-inference.huggingface.co/models/aahsann/4-teachers-fuse-deepfake-detector`
- Method: `POST`
- Headers: `Authorization: Bearer ${HF_API_TOKEN}`, `Content-Type: application/octet-stream`
- Body: raw image bytes (the Inference API for image-classification accepts raw binary; JSON base64 is unreliable for binary models).
- Handle 503 "model loading" with `estimated_time` retry (1 retry after wait, capped at ~20s).
- Parse response: array of `{ label, score }` → pick FAKE/REAL, compute `fake_score`, `real_score`, `confidence`.

### 3. Video handling
The Inference API endpoint is **image classification only** — it can't ingest a video file. Two options:
- **(A) Image-only mode now**: videos return a clear "extract a frame first" message. Frame extraction already exists client-side (`src/lib/clientFrameExtractor.ts`) — wire it so video uploads send the middle frame to the same endpoint and report a single-frame verdict.
- **(B) Multi-frame mode**: extract N frames client-side, call the API per frame, aggregate into `frame_probabilities[]`, `frames_analyzed`, average → verdict. Matches the existing UI (FrameGrid, FrameProbabilityChart, total/analyzed counts).

I recommend **(B)** since the UI already shows frame charts. Default N=8 frames.

### 4. Normalized result shape (unchanged, so UI keeps working)
```ts
{ success, verdict: "FAKE"|"REAL", confidence, fake_score, real_score,
  frame_probabilities, frames_analyzed, total_frames, processing_time_ms,
  source: "huggingface_inference_api" }
```

### 5. Cleanup
- Remove Gradio-specific code (upload → enqueue → SSE poll, spoofed Origin/Referer headers) from `src/routes/api/analyze-image.ts`.
- Leave `supabase/functions/analyze-video/index.ts` alone or delete (unused on TanStack path).
- `DetectionResults.tsx` already displays verdict + fake% + real% + frames — no changes needed.

## Questions before I build
1. Confirm **video mode**: multi-frame (B, recommended, 8 frames) or single-frame (A)?
2. Confirm you'll **rotate the leaked token** and paste the new one when I prompt for the `HF_API_TOKEN` secret.
