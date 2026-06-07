## Fix: AI Image Check shows identical percentages

### What's actually wrong

Sightengine's `genai` model **already returns** per-generator scores under `type.ai_generators` (verified against current docs — same API call, no upgrade or extra cost). Two bugs in `src/lib/imageAi.functions.ts` are hiding that:

1. **Synthesized fallback** — when `ai_generators` is missing OR all matched scores resolve to 0, `extractGenerators` invents a fixed distribution (Midjourney 35%, SD 25%, DALL‑E 12%…) scaled by the overall score. Result: bars look near-identical for every image, and the banner % is the only thing that ever changes.
2. **Stale catalog** — Sightengine now returns 17+ generators (GPT, Imagen, Kling, Nano Banana, Qwen, Recraft, Reve, Seedream, Higgsfield, Z‑image, Grok Imagine, StyleGAN, etc.). Our catalog only knows 8. Real scores for the missing ones are silently dropped.
3. **Banner rounding** — when Sightengine returns `0.001` (typical for real photos), `Math.round(0.001 * 100)` = `0`, so every authentic image displays as "0%" → looks identical even when scores actually differ (e.g. 0.001 vs 0.008).

### Changes (one file only)

**`src/lib/imageAi.functions.ts`**

- Expand `GENERATOR_CATALOG` to match Sightengine's current list:
  DALL‑E, GPT (OpenAI), Midjourney, Stable Diffusion, Flux, Firefly, Ideogram, Imagen (Google), Nano Banana (Google), Kling, Seedream, Qwen, Recraft, Reve, Higgsfield, Grok Imagine, StyleGAN, Z‑image, Other. Each with the exact alias Sightengine returns (snake_case keys: `dalle`, `gpt`, `midjourney`, `stable_diffusion`, `flux`, `firefly`, `ideogram`, `imagen`, `nano_banana`, `kling`, `seedream`, `qwen`, `recraft`, `reve`, `higgsfield`, `grok_imagine`, `gan`, `z_image`, `other`).
- **Delete the synthesized fallback** in `extractGenerators`. If `type.ai_generators` is missing, return an empty array — the UI already conditionally renders the breakdown only when `verdict === "ai"`, and we'll also hide it when the array is empty.
- Iterate `Object.entries(type.ai_generators)` directly (instead of looping the catalog and looking up aliases), so any new generator Sightengine adds in the future still appears, mapped to a label via the catalog or shown with a humanized fallback label.
- Switch banner confidence to **1‑decimal precision**: `Math.round(score * 1000) / 10` so `0.001` shows as `0.1%` not `0%`. Update `confidencePct` field to a `number` that can be fractional, and update the UI formatter accordingly.
- Add a brief `console.log` of `{ overall, topGenerator, topScore }` inside the handler so future debugging is one server-log fetch away (no PII; safe).

**`src/routes/detect-image-ai.tsx`** (minimal touch)

- Where confidence is rendered, change `{result.confidencePct}%` → `{result.confidencePct.toFixed(1)}%`.
- Render the generator breakdown only when `result.generators.length > 0` (in addition to the existing `verdict === "ai"` check).

### Out of scope

No UI redesign, no new secrets, no other pages touched. `explainAiImage` (Gemini) unchanged. Plan card on homepage unchanged.

### Verification

1. Upload a real photo → banner shows a small fractional % (e.g. `0.1%`), verdict "Authentic", no breakdown shown.
2. Upload a known Midjourney/DALL‑E image → banner shows high %, breakdown lists real per‑model scores with the correct top generator highlighted.
3. Try two different AI images → top generator and bar distribution differ between them.
