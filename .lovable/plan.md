## Goal
Stop calling the HuggingFace Inference API (which doesn't host this Gradio model) and switch to the actual Gradio Space `https://aahsann-4-teachers-fuse-deepfake-detector.hf.space` using its two-step `/upload` → `/run/predict` flow. Keep all changes inside the server route + healthcheck (and a tiny frontend label tweak); no other UI changes.

Note: this app runs on TanStack Start, not Supabase Edge Functions. The equivalent of the "edge function" here is `src/routes/api/analyze-image.ts` (server route). I'll modify that file in place — same effect as the spec.

## Changes

### 1. `src/routes/api/analyze-image.ts` — replace upstream call
- Remove all `router.huggingface.co/hf-inference/models/...` usage and `verifyHfTokenBeforeUpload` (whoami check is meaningless for a Space).
- Replace `classifyFrame()` with a Space client:
  - `POST {SPACE}/upload` with `FormData{ files: <image blob> }` → returns `string[]` of server paths.
  - `POST {SPACE}/run/predict` with `{ data: [{ path, orig_name, name, meta:{_type:"gradio.FileData"} }] }`.
    - If 4xx, retry with `{ fn_index: 0, data: [path] }`.
  - Parse `data[0]` for `{ label, confidences:[{label,confidence}] }`, fallbacks for string / dict forms.
- Auth header: `Authorization: Bearer ${HF_API_TOKEN}` only if token is present (Space is public; token just helps with rate limits / keep-warm). Accept either `HF_API_TOKEN` (existing secret) or `HF_TOKEN`; do **not** hard-fail when missing.
- Keep current behaviour: still extract 8 frames client-side, call Space per frame, aggregate fake/real, save to `analyses`, return the same JSON shape (`raw_hf`, `verdict_label`, `fake_percent`, `real_percent`, `frame_probabilities`, etc.). UI keeps working untouched.
- Map upstream failures cleanly:
  - 503 / "loading" / "starting" → return 503 with `error: "Model Waking Up — HF Space is loading (free tier sleeps). Wait 30–60s and retry."`
  - 401/403 from Space (rare, only if token sent and bad) → 401 with fix hint.
  - Other → 502 with the upstream snippet for the Raw panel.

### 2. `src/routes/api/hf-healthcheck.ts` — point at the Space
- Drop the `whoami-v2` + router inference probe.
- New probe: `GET {SPACE}/` (HEAD/GET) and report `reachable | sleeping | error`. No more "model not supported by provider" message.
- Keep same JSON response shape so the existing HF Status page renders.

### 3. `src/lib/detectApi.ts` — tiny copy tweak only
- Update the 503 fallback message strings to say "HF Space is waking up" instead of "Hugging Face is temporarily unavailable" (so the Detect page's existing sleeping-state UI triggers reliably via the existing `/sleep|loading|waking/` regex — already matches, so this is a 1-line copy change at most).
- No structural changes; `parseHfShape` already handles `{label, confidences}` which is exactly what the Space returns.

### 4. Untouched (per "do not change any other page")
- `src/routes/detect.tsx`, `DetectionResults.tsx`, frame extractor, results display, raw-JSON panel — all already consume `raw_hf` / `verdict_label` / `fake_percent` / `real_percent` that the new server code keeps emitting. Verdict banner, confidence bars, and the existing "Raw HuggingFace Model Output" panel keep working with real data.

### 5. Secrets
- `HF_API_TOKEN` is already set in Lovable Cloud (visible in secrets list). I'll read it as the bearer when present. No new secret required. If you want me to additionally accept the name `HF_TOKEN`, the code will read both — but no action needed from you.

## Why this fixes the 500
The current code POSTs raw image bytes to `router.huggingface.co/hf-inference/models/aahsann/...`, which returns "model not supported by provider" because that model is a Gradio Space, not a hosted Inference API model. Switching to the Space's `/upload` + `/run/predict` is the path that actually serves this model.

## Out of scope
- No changes to other routes, components, the admin page, or the Supabase edge function `supabase/functions/analyze-video/` (unused on the TanStack path).
- No demo/mock fallback added — errors surface honestly as you requested.
