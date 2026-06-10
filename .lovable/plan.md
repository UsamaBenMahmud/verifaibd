# VerifAI BD — Bilingual + Quad-Dataset Upgrade

## Scope
Three coordinated changes:
1. Full EN ↔ বাং toggle in navbar with persistent translations
2. Codebase-wide "dual model" → "quad-dataset model" rename + copy fix
3. Dataset section redesign with real, accurate numbers

Current state: `src/lib/i18n.tsx` exists with a minimal `lang/setLang/toggle` context and a `t(en, bn, lang)` helper. Most strings across routes are hardcoded English. Datasets are rendered inline in `src/routes/index.tsx` ("Training Datasets" block) with only 4 short cards; admin/docs also mention "Dual EfficientNet-B2".

---

## 1. Bilingual System (EN | বাং)

### Translation registry
Extend `src/lib/i18n.tsx`:
- Add a typed `translations` object keyed by string ID, each `{ en, bn }`.
- Export `useT()` hook returning `(key) => string` bound to current `lang`.
- Keep existing `t(en, bn, lang)` helper for inline cases.
- On first load: if no `verifai-lang` in localStorage, detect `navigator.language`. If it starts with `bn`, default to `bn`; otherwise `en`. Persist.

Initial keys (extensible; covers the user's list):
- nav: `nav.home`, `nav.detection`, `nav.about`, `nav.research`
- hero: `hero.title`, `hero.subtitle`, `hero.uploadVideo`, `hero.learnMore`, `hero.analyzeNow`
- detect: `detect.uploadPrompt`, `detect.dragDrop`, `detect.orBrowse`, `detect.analyzing`, `detect.resultFake`, `detect.resultReal`, `detect.confidence`, `detect.fakeMsg`, `detect.realMsg`, `detect.warning`
- about: `about.model`, `about.dataset`, `about.accuracy`

### Navbar toggle
Edit `src/components/nav/Navbar.tsx`:
- Add a compact pill button "EN | বাং" that calls `toggle()` and highlights the active side.
- Keep current styling tokens (cyan/glass). Mobile-friendly tap target.

### Wire pages
Replace hardcoded strings in:
- `src/components/nav/Navbar.tsx` (nav links)
- `src/routes/index.tsx` (hero CTAs, key headings already partially bilingual — switch to keys)
- `src/routes/detect.tsx` (upload prompts, status, verdict labels)
- `src/components/detect/DetectionResults.tsx` (FAKE/REAL labels, warning banner, confidence label)

Other pages keep current bilingual inline copy; not in scope for this pass unless trivial.

---

## 2. "Dual Model" → "Quad-Dataset Model" Rename

Search & replace across `src/`:
- "Dual EfficientNet-B2" → "Quad-Dataset EfficientNet-B2"
- "dual model" / "Dual model" → "quad-dataset model" / "Quad-Dataset Model"
- "two datasets" / "2 datasets" → "four datasets" / "4 datasets"
- "Dual" used as a model qualifier → "Multi-Dataset"

Known occurrences to update (non-exhaustive — full grep pass during build):
- `src/routes/index.tsx`: hero subhead, "How It Works" step 2, "How VerifAI Detects Them" card
- `src/routes/docs.tsx`, `src/routes/admin.tsx`, `src/routes/scoring.tsx` if present
- `src/components/detect/PipelineSteps.tsx`, `ForensicExplainer.tsx`
- meta descriptions in route `head()` blocks

Replace the model-description paragraph (Education section card "How VerifAI Detects Them" and any docs copy) with:
> "Our deepfake detection system is trained on FOUR comprehensive datasets for maximum accuracy and robustness."
> বাংলা: "আমাদের ডিপফেক সনাক্তকরণ সিস্টেম সর্বোচ্চ নির্ভুলতার জন্য চারটি ডেটাসেটে প্রশিক্ষিত।"

Architecture detail (RGB + Laplacian dual-encoder) stays — only the dataset wording changes; rename "Dual EfficientNet-B2 encoders" phrase to "Multi-Dataset EfficientNet-B2 encoders" to avoid confusion with the new "quad-dataset" framing while preserving accuracy.

---

## 3. Dataset Section Redesign (real numbers)

Replace the current "Training Datasets" 4-card grid in `src/routes/index.tsx` with a richer section, extracted to `src/components/home/DatasetShowcase.tsx`.

### Data source
New file `src/lib/datasets.ts` exporting typed array:
```ts
{ id, name, nameBn, badge, badgeBn, icon, real, fake, total, unique[], uniqueBn[], partner }
```
With the four datasets and exact numbers the user provided. **Note:** the user's list replaces the previous "DiffusionFace" with "DFD (Google/Jigsaw)". Plan does the swap.

### Card design (per dataset)
- Header: icon + dataset name (EN/BN) + colored badge
- Three stat chips: Real (green), Fake (red), Total (cyan)
- Horizontal ratio bar: real vs fake (proportional widths, green/red)
- 2–3 bullet "key features" (manipulation methods, subjects, partner, prize pool, etc.) — bilingual
- Hover: cyan border glow (matches existing `glass` style)

### Combined stats strip (above cards)
Four KPI tiles:
- Total Training Videos: **142,451+**
- Total Fake Videos: **116,844+**
- Countries Represented: **50+**
- Combined Hours: **1,000+ hours**

All labels bilingual via the new translation system.

---

## Technical Notes

- No backend changes. No edge-function or schema work.
- No new dependencies.
- `src/lib/i18n.tsx` already provides the provider; only extending it.
- Default-language detection runs once on mount inside the existing `useEffect`.
- Build/typecheck after changes; the auto-build will catch any missed string sites.

## Out of scope (ask later if wanted)
- Translating every long-form paragraph on every route (will translate nav + hero + detect + dataset section; other pages keep current copy).
- Bengali fonts beyond the existing `font-bangla` class already in `src/styles.css`.
- Persisting language preference server-side.
