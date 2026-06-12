# Show the Detected AI Generator Model Accurately

## Problem found

Server logs from a real analysis show:

```text
[analyzeAiImage] { overall: 0.99, verdict: "ai", topGenerator: null, generatorCount: 0 }
```

The image was correctly flagged as 99% AI, but Sightengine's response contained **no `ai_generators` breakdown**, so the "Which AI model created this?" section has nothing real to show. Per Sightengine's docs, per-generator scores should be included in the `genai` response — we need to find out why they're missing for your account and fix the display.

## Plan

### 1. Diagnose the live API response
- Add full-response debug logging (the entire `type` object) in `analyzeAiImage`.
- Run a real test against Sightengine with a known AI-generated image and inspect the raw response.
- Try request variations if needed (POST vs GET, parameter order) to confirm whether per-generator scores are available on your Sightengine plan, or require an account upgrade/activation.

### 2. Make the displayed result accurate (whatever the API returns)
- **If generator scores arrive:** show them as now, but improve accuracy of presentation:
  - Show the "Most likely: <Model>" badge directly in the verdict banner (currently buried in the list).
  - Only label a generator "Most Likely" when its score is meaningfully high (e.g. >30%), avoiding false attribution.
  - Hide near-zero generators (<1%) behind a "Show all 18 models" toggle so the top match stands out.
- **If generator scores are absent:** never imply attribution. Show an honest "Generator identified: Not available — the detector confirmed AI generation but could not fingerprint a specific model" card (bilingual), instead of silently hiding the section.

### 3. AI second-opinion fallback (only when Sightengine gives no breakdown)
- Add a Lovable AI (Gemini vision) call that examines the image and estimates the likely generator family (Midjourney / DALL·E / Stable Diffusion / Flux / Nano Banana / GAN), clearly labeled as **"AI visual estimate"** with a confidence caveat — never presented as a confirmed fingerprint.

### 4. Verify
- Run end-to-end tests with an AI-generated image and a real photo; confirm logs and on-screen attribution match the raw API data.

## Technical details
- Files: `src/lib/imageAi.functions.ts` (logging, optional Gemini fallback server fn), `src/routes/detect-image-ai.tsx` (banner badge, threshold logic, "not available" card, show-all toggle).
- Gemini fallback uses the existing Lovable AI gateway pattern already used elsewhere in the project — no new keys needed.
- No changes to other detection features, theme, or navigation.
