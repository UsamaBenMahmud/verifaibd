
## Goal
Wire `/detect` to the real HuggingFace "fuse" deepfake model through a new Supabase Edge Function, overhaul the detect UI with a 5-stage animated pipeline + frame-probability Recharts BarChart + Gemini forensic explanation, and correct accuracy/dataset/model/cost claims sitewide. Add an 8-card Future Roadmap section to the home page and refresh dashboard stat cards.

Dark navy `#0A192F` + electric blue `#00D4FF`, all existing Bangla preserved, no working feature removed.

---

## Part 1 — Real HF integration on `/detect`

### A. New Edge Function `supabase/functions/analyze-video/index.ts`
- Accepts either `multipart/form-data` (file) or `application/json { url }`.
- File path: read Blob, base64-encode, POST to `${HF_SPACE_URL}/run/predict` with `{ data: [{ name, data: "data:video/mp4;base64,..." }] }`.
- URL path: server-side `fetch(url)`; if `content-type` is not `video/*`, return the "social URL not supported" error from the spec; otherwise base64 + same HF POST.
- 30s `AbortController` timeout; on timeout/5xx return `{ success: false, error: "Model is loading…", fallback: true }`.
- Parse HF Gradio response → normalize to the exact shape in the spec (`verdict`, `confidence`, `fake_score`, `real_score`, `frame_probabilities`, `frames_analyzed`, `processing_time_ms`, `source: "huggingface_fuse_model"`).
- CORS headers; `verify_jwt = false` (citizen-facing).
- Secrets: `HF_SPACE_URL` (new — will prompt user). `GEMINI_API_KEY` already present.

### B. New Edge Function `supabase/functions/forensic-explain/index.ts`
- POST `{ verdict, confidence, frame_probabilities }` → calls Gemini 2.0 Flash with the bilingual prompt from the spec → returns `{ bangla, english }`. Falls back to local templated text on Gemini failure.

### C. `/detect` UI rebuild (`src/routes/detect.tsx`)
Keep existing imports/route shell; replace the body with:

1. **Top tabs**: 🎬 VIDEO (active flow) · 🖼️ IMAGE (link to `/detect-image-ai`) · 🔊 AUDIO ("Coming Soon — Voice clone detection. চলছে…").
2. **Video input** sub-tabs:
   - 📁 Upload File: drag-drop zone, MP4/MOV/WebM/AVI ≤200MB, privacy line.
   - 🔗 Paste URL: input + supported/unsupported hint list.
   - Three sample buttons → trigger demo mode.
   - Full-width gradient `Analyze Video` button (52px).
3. **Animated 5-stage pipeline** (`PipelineStages.tsx` new component): Upload → Frame Sampling (animated counter) → Feature Extraction → Dual Encoder → Aggregation. ~5s total. Real API call fires in parallel with animation; results wait for `Promise.all([apiPromise, animationPromise])`.
4. **Results panel** (new `DetectResults.tsx`):
   - **A. Verdict banner** — red/green/amber gradient by score, bilingual headline, trust score, confidence bar, frames analyzed, processing time. Yellow "⚡ Demo Mode" badge when applicable.
   - **B. Frame chart** — Recharts `BarChart` with per-bar color (red >70 / amber 40–70 / green <40), dashed `ReferenceLine` at 70% labeled "Fake threshold".
   - **C. Pipeline diagram** — flexbox boxes with `→` arrows, two parallel branches (RGB+Laplacian, Encoder 1+Encoder 2), trained-on caption.
   - **D. Gemini forensic explanation** — left-blue-border card, two paragraphs (Bangla + English), typing cursor while streaming. Demo mode uses the hardcoded spec text.
   - **E. Actions** — Download PDF (extend existing `generatePdf.ts`), Submit to Community, View Legal Options.

### D. Client API helper `src/lib/analyzeVideoApi.ts`
Single `analyzeVideo({ file?, url? })` that calls the edge function via `supabase.functions.invoke` and returns the normalized shape (or demo data when `demo: true`).

---

## Part 2 — Sitewide copy/info corrections
Targeted search-replace edits, no layout changes:

- `src/routes/index.tsx`:
  - Title/hero `"6 Seconds"` → `"in Seconds"`; meta title updated.
  - Stat `85%` → `95%`, `<6s` stays but tooltip "(warm) / ~60s cold start", `<৳2` card replaced with the dual-cost layout (🇧🇩 ~৳0.50 + 🌍 ~$0.004 + footnote).
  - "How It Works" step 2 description rewritten per spec.
  - "ML + LLM pipeline" description → "Dual EfficientNet-B2 encoders with gated feature fusion feed Gemini AI".
  - 2-dataset block replaced with **4 dataset cards** (FaceForensics++, Celeb-DF v2, DFDC, DiffusionFace) per spec.
  - Add `† Demo data` footnote under any seeded counter.
- `src/routes/help.tsx`, `src/routes/docs.tsx`, `src/lib/aiAssist.functions.ts`, `src/lib/generatePdf.ts`, `src/lib/detectApi.ts`, `src/lib/scoringData.ts`: every `EfficientNet-B0` / `85%` / `ensemble (... B0 + ResNet + ViT)` → `EfficientNet-B2 · Dual Encoder` / `95%` / dual-encoder phrasing. Bangla strings retained; only model name/percentage swapped.
- Detect page badge `HF EfficientNet-B0` → `EfficientNet-B2 · Dual Encoder`.

---

## Part 3 — Future Roadmap section (home)
New component `src/components/home/FutureRoadmap.tsx`, inserted in `src/routes/index.tsx` between "Built for trust" and `<Footer/>`.
- Title + bilingual subtitle.
- 2×4 grid (desktop) / 1-col (mobile) of 8 cards: Audio Deepfake, Multilingual, Browser Extension, Telegram Bot, Diffusion Upgrade, Newsroom API, On-Device, Federated Learning — copy verbatim from spec.
- Card surface `#161B22`, hover: 1px cyan border + `translateY(-4px)` + shadow.
- Status badge top-right, status-colored icon circle.

---

## Part 4 — Dashboard stat updates
`src/routes/dashboard.tsx`:
- `85%` → `95%` (Detection Accuracy).
- `<6s` → `~6–60s` with tooltip "6s warm / ~60s first request (free tier cold start)".
- `৳1.84` → `৳0.50 / $0.004` dual currency.
- Append new card: 🗂️ `4` / "Training Datasets" / "FF++ · Celeb-DF v2 · DFDC · DiffusionFace".

---

## Technical notes
- Recharts already in deps — no new packages.
- Edge functions use `Deno.serve`; HF call uses `fetch` with `AbortController(30000)`.
- Demo button path: `runDemo()` skips fetch, plays pipeline, returns spec's hardcoded `frame_probabilities` + Gemini text.
- All API keys server-side; frontend only ever calls `supabase.functions.invoke('analyze-video' | 'forensic-explain')`.
- Tag any static/seeded number with `† Demo data` footnote.
- PDF report extended with frame table + Gemini text + hotlines (109/999/02-9512382).

## Secrets to add
`HF_SPACE_URL` = `https://aahsann-4-teachers-fuse-deepfake-detector.hf.space` — I'll prompt via `add_secret` once you switch to build mode.

## Out of scope
- No new npm packages.
- No redesign of nav, community, docs, admin, or auth pages.
- No removal of existing detect history/permalink behavior — old `detectApi.ts` left in place for legacy `/detect/$id` permalinks; new flow uses the new client helper.
