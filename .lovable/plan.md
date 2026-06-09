## Goal

On `/detect`, the results view currently mixes real HuggingFace output with hardcoded frames, fake per-frame tables, demo bars, dual-model placeholders, sample buttons, and a Compare toggle. Remove everything fabricated. Rebuild the results around five honest sections fed entirely by `parseHfShape()` + a live Gemini call. Upload UI, navbar, footer, and other routes stay untouched.

## Changes

### 1. `src/components/detect/DetectionResults.tsx` — rewrite

Replace the entire file. Keep the export signature `DetectionResults({ result, onPdf })`. New body renders, in order:

- **A. Verdict banner** — gradient background by `verdictLabel`:
  - FAKE → `linear-gradient(135deg,#FF3860,#8B0000)` + "⚠️ DEEPFAKE DETECTED" / "এই ভিডিওটি ডিপফেক"
  - REAL → `linear-gradient(135deg,#00C853,#004D20)` + "✅ LIKELY AUTHENTIC" / "সম্ভবত বাস্তব ভিডিও"
  - missing/error → amber `#FFB800` + "⚠️ ANALYSIS INCONCLUSIVE"
  - Two stat columns: "Fake Confidence" = `fakePercent`%, "Real Confidence" = `realPercent`%. Trust score row "Authenticity Trust Score: {trustScore} / 100" with a bar `width: realScoreRaw*100%` and a ℹ️ tooltip "0 = certainly fake · 100 = certainly real".
- **B. Confidence breakdown** — two animated bars (CSS keyframe 0 → final width, 0.8s ease):
  - Fake (red `#FF3860`, width `fakeScoreRaw*100%`, value `fakePercent`%)
  - Real (green `#00C853`, width `realScoreRaw*100%`, value `realPercent`%)
  - Dark grey track.
- **C. Raw HF transparency panel** — always shown. Title "📡 Raw HuggingFace Model Output", subtitle, dark code block (`#0A192F` bg, `#9CDCFE` text, monospace) with `JSON.stringify(result.rawHf, null, 2)`. `[Copy Raw JSON]` button → `navigator.clipboard.writeText`. Footer line explaining percentage = confidence × 100, trust = real × 100.
- **D. Gemini explanation** — rendered via a new lightweight inline component (or refactored `ForensicExplainer`, see §3). Dark card with left border `#00D4FF`. Shows pulsing "Generating…" placeholder while loading; on failure shows `"AI explanation unavailable. See raw data above."`. No hardcoded text.
- **E. Action buttons row** — `📄 Download PDF Report` (calls `onPdf`), `📢 Submit to Community` (Link to `/community`), `⚖️ View Legal Options` (Link to `/laws`). Stack vertically below `md`.

Delete from this component: the 3-column Detection Path (frames/faces/analysis preview), Dual Model Cards (EfficientNet/ViT placeholders), Frame Analysis Table (ROWS const), Model Output Transparency duplicate table, and the old "Show Raw … toggle" (replaced by always-visible §C).

### 2. `src/routes/detect.tsx` — surgical cleanup of results path

Edits only in the `Results` function and a few top-level bits:

- Remove the floating "🎬 Demo Mode" button (lines 257-263), the `DemoModal`, `showDemo` state, `runDemo`, and the demo presets.
- Remove the "Compare Two Files" toggle, `compareMode`, `compareFiles`, `compareResults`, `runCompare`, `CompareResults` usage, and the compare upload grid.
- Change the upload-box badge from `Live AI · HF EfficientNet-B0` to `Live AI · Dual EfficientNet-B2 · HuggingFace`.
- Add a single grey caption under the upload box: "Results shown are unmodified outputs from the AI model."
- In `Results`: delete the `TrustGauge` header card, the 4-card sub-scores grid (Facial Artifact / Model Confidence / Metadata / Context), the Evidence panel, the heatmap SVG, `SpreadTimeline`, the "Compare All 3 Models" expander, the standalone `FrameProbabilityChart` block, the standalone `ForensicExplainer` block (moved into DetectionResults §D), the bottom Actions row (`Download PDF` / `Submit to Community` / `View Legal Options` / Copy share link / Embed snippet / CSV — these are duplicates; the new §E inside DetectionResults owns them). Keep `cardRef`, `downloadPDF`, `ReportDialog` mount. The results body becomes just `<DetectionResults result={result} onPdf={downloadPDF} />` wrapped in the existing `cardRef` div so PDF rendering still works.
- Keep the analyzing-stage pipeline animation exactly as is (it already only shows while the real API call is pending).
- Error state: when `analyze()` rejects with `HfSleepingError`, the existing toast/inline error is fine, but also render an inline "⏳ Model Loading — wakes from sleep, 30-60s, try again" card with a `[Try Again]` button (calls `reset()`) in place of the upload UI when `error && stage === "idle"`. No silent fallback to demo data (we already throw — just the message wording is tightened).

### 3. Gemini explanation wiring

Reuse `src/components/detect/ForensicExplainer.tsx` and `src/lib/aiAssist.functions.ts` (already calls Lovable AI Gateway / Gemini). Two changes:
- Update the server prompt in `explainVerdict` to the exact prompt from the spec (verdict, fake %, real %, trust score; Bangla paragraph ≤60 words; English paragraph ≤60 words with Cyber Crime Unit 02-9512382 + Cyber Security Act 2023 when FAKE).
- Update the explainer card chrome to match §D (dark card, left border `#00D4FF`, pulsing "Generating…" with blinking caret, failure fallback text). Render it from inside the new `DetectionResults` as §D so we don't need a separate component.

### 4. `src/lib/detectApi.ts` — minor

No structural change. Confirm `parseHfShape` and `rawHf` already flow through `analyze()` (they do). No edits expected unless §1/§2 surface a missing field.

### 5. PDF report (`src/lib/generatePdf.ts`) — verify

Confirm the PDF includes date/time, filename, verdict, fake %, real %, trust score, raw HF JSON, and the Gemini explanation. If anything's missing, add it; this is a small augment, not a rewrite. Hotlines `109 · 999 · 02-9512382` go in the footer.

## Out of scope

- Edge Function rewrite. The current `src/routes/api/analyze-image.ts` parser already finds confidences by label name and returns `raw_hf`, `verdict_label`, `fake_percent`, `real_percent`, `winning_confidence` — matches the user's `parseHFResponse` contract. No backend change needed. (`supabase/functions/analyze-video/index.ts` is unused on this flow and stays untouched.)
- Navbar, footer, upload box layout, camera/URL tabs.
- DB schema, history, embed route.

## Verification

1. Upload a real video → banner color/label, both percentages, trust bar, and §C JSON match HF response 1:1.
2. Inspect DOM: no occurrences of `Frame 03`, hardcoded `94.1%`, `Detection Path Viewer`, `Compare Two Files`, `Try: Politician`, or the floating Demo button.
3. Trigger HF sleep (or stub 503) → "⏳ Model Loading" card with Try Again, no fake numbers.
4. Gemini failure (kill `LOVABLE_API_KEY` locally) → §D shows fallback line, rest of UI unaffected.
5. PDF download contains all required fields including raw JSON + Gemini text.
