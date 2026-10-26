# Put video analysis on the homepage + new 3D visual

## 1. Analyze video right on the homepage (main part)
- The homepage hero becomes the analyzer: headline on the left, upload box on the right (drag and drop, file picker, "Use a sample clip", consent tick, Analyze button).
- Progress (5 steps, timer, Cancel/Retry) and the full report appear right below the hero, so you never leave the page.
- `/analyze` stays working with the same tool (old links keep working).
- On phones the upload box sits directly under the headline.

## 2. New 3D visual (same motion, different shape)
- Replace the split point-cloud face with a new design: a glowing wireframe head made of connected points inside a rotating "scanner cage" of rings, with a laser plane sweeping top to bottom and a few frames floating around it that flicker red (fake) or settle violet (real).
- Keep the same feel you like: slow auto-rotation, tilt following the mouse, scan sweep and glitch pulses.
- Moves down into its own "How detection works" band so the analyzer gets the hero spot.

## 3. Fixes and upgrades
- Check every page (Home, Analyze, Report, Trust, Developers, Model) in English and বাংলা for broken text, missing translations, layout overflow and light-theme contrast; fix what's found.
- Analyzer upgrades:
  - Paste a video link option shown as "Planned" (not faked).
  - Video preview thumbnail + duration shown before analyzing.
  - "Recent analyses on this device" list (stored only in your browser, links to their reports).
  - Clear friendly message when the model is waking up, with an automatic retry countdown.
- Keep all honesty rules: only real model output, unbuilt items labeled Planned.

## Technical details
- Extract the analyzer UI from `src/routes/analyze.tsx` into `src/components/analyze/Analyzer.tsx`; use it in both `index.tsx` hero and `/analyze`.
- New `src/components/home/ScannerScene.tsx` (R3F, client-only), replaces `DeepfakeScene` usage; reuse the existing motion logic (delta-based rotation, pointer parallax).
- Recent analyses in localStorage, read in `useEffect` to avoid hydration mismatch.
- Verify with a real sample upload from the homepage via Playwright, plus desktop/mobile screenshots of the 3D scene.
