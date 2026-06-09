## Goal

Make every percentage on `/detect` exactly match the HuggingFace model's raw output, and prove it to judges with a side-by-side transparency panel. No other behavior changes.

## Where the work happens

The live HF call goes through `src/routes/api/analyze-image.ts` (TanStack server route) — NOT the unused `supabase/functions/analyze-video` function. That's where the parser must change.

Display fixes go in `src/components/detect/DetectionResults.tsx`, `src/lib/detectApi.ts`, and `src/routes/detect.tsx` (demo path).

## Changes

### 1. `src/routes/api/analyze-image.ts` — single source of truth parser

Replace `parseVerdict()` with logic that:
- Reads `data[0].label` for the verdict (`"FAKE"` / `"REAL"`).
- Reads `data[0].confidences[]` and finds entries by `label` name (case-insensitive) — never by index. Falls back to the legacy regex parser only if `confidences` is absent (older / string-only HF responses).
- Computes `fake_score_raw` and `real_score_raw` as decimals 0–1.
- `trust_score = round(real_score_raw * 100)`.
- `winning_confidence = verdict === "FAKE" ? fake_pct : real_pct` (1-decimal).
- Captures `raw_hf_response` (the full `data[0]` object) and threads it through to the API response so the UI can render it verbatim.
- Logs `console.log("[analyze-image] frame_probabilities raw:", …)` once if present, so we can see the scale in server logs.

Add a new field on the JSON returned from the route: `raw_hf` (the raw `data[0]` object) and `winning_confidence`.

Keep `fake_probability`, `real_probability`, `trust_score`, `verdict` field names — DB schema unchanged.

### 2. `src/lib/detectApi.ts` — pass through new fields

Extend `AnalysisResult` with:
```
fakeScoreRaw: number   // 0..1
realScoreRaw: number   // 0..1
fakePercent: number    // 1 decimal
realPercent: number    // 1 decimal
trustScore: number     // 0..100 integer (== score, kept for clarity)
winningConfidence: number
verdictLabel: "FAKE" | "REAL"
rawHf?: unknown        // for transparency panel
```
Populate these from the server response (already-parsed) — no recomputation. `score` stays = `trustScore` so existing UI keeps working. Apply the same shape in `rehydrateFromDb`.

### 3. `src/components/detect/DetectionResults.tsx` — display + transparency panel

- Verdict banner headline → `result.verdictLabel` ("FAKE"/"REAL") instead of the current `score < 50` heuristic.
- Replace the hardcoded `"94.0%"` ensemble confidence with `winningConfidence`. Add a "Model Confidence" line with `${winningConfidence}%`.
- Trust Score row labelled "Authenticity Trust Score" with tooltip "0 = definitely fake, 100 = definitely real".
- Add two confidence bars (Fake red `#FF3860`, Real green `#00C853`) using `width: ${fakeScoreRaw*100}%` / `${realScoreRaw*100}%`.
- Add a new "📊 Model Output Transparency" card with two columns:
  - Left: pretty-printed JSON of `rawHf` in a dark `<pre>`.
  - Right: 4 rows (Verdict / Fake Confidence / Real Confidence / Trust Score) derived from parsed values.
  - Footnote text per spec.
- Add a collapsible "Show Raw API Response" toggle (closed by default) above the transparency panel, showing the same JSON — kept separate so judges can copy-paste.

The existing dual-model cards, frame table, and action buttons stay untouched (they're storyboard panels, not driven by HF output).

### 4. `src/routes/detect.tsx` — demo mode uses the same parser

Replace the hand-built `demo` object inside `runDemo` with a `demoHFResponse` literal matching the user's spec, then run it through a shared client helper `parseHfShape()` (small util added to `detectApi.ts`) that returns the same fields the server now sets. Three demo presets (fake / uncertain / authentic) each become a `demoHFResponse` with appropriate confidences. No string-hardcoded percentages.

### 5. `src/components/detect/FrameProbabilityChart.tsx` — verified

Already normalizes to 0–1 (`v > 1 ? v/100 : v` happens in `detectApi.ts` line 137) and displays `pct = p*100` with `[0,100]` Y-axis. No change needed — only confirm via the new server log whether HF sends decimals or percents, and the existing normalization handles both.

## Out of scope

- No DB migration.
- No changes to navigation, pipeline animation, forensic explainer, or other routes.
- No styling overhauls — only the values, bars, and the new transparency card.

## Verification

1. Upload a known-fake video → verdict banner says "FAKE", Model Confidence matches what HF UI shows, transparency panel JSON equals the raw API response.
2. Run each demo preset → identical fields populated (no hardcoded percent strings in DOM).
3. Server logs show `[analyze-image] frame_probabilities raw:` line so we can confirm scale.
