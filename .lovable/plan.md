## New page: /detect-image-ai (AI Image Detector)

A standalone route that lets users upload an image (or paste a URL), runs Sightengine's `genai` model to detect AI-generated images, breaks down likely generator (Midjourney / DALL-E / SD / Flux / Firefly / Ideogram / GAN / other), and uses Gemini to write a short bilingual (Bangla + English) explanation. Styling stays on-brand: dark navy `#0A192F` surface, electric blue `#00D4FF` accents, card surface `#161B22`, verdict colors red `#FF3860` / green `#00FF88` / amber `#FFB800`.

### 1. Backend (TanStack server functions, not Supabase Edge Functions)

`src/lib/imageAi.functions.ts` — two functions, both server-only, keys read inside `.handler()`:

- `analyzeAiImage` — input: `{ kind: "url", url: string } | { kind: "base64", dataUrl: string, filename?: string }`. Calls Sightengine `https://api.sightengine.com/1.0/check.json` with `models=genai`. For URL → GET with `url` param. For base64 → POST `multipart/form-data` with `media` (decoded from data URL). Reads `SIGHTENGINE_USER` / `SIGHTENGINE_SECRET` from `process.env`. Returns a normalized DTO:
  ```ts
  {
    overallAiScore: number,           // 0..1 from response.type.ai_generated
    verdict: "ai" | "authentic" | "uncertain",
    confidencePct: number,            // 0..100 shown on banner
    topGenerator: { id: string; label: string; score: number } | null,
    generators: Array<{ id: string; label: string; emoji: string; score: number }>, // sorted desc, padded with 0s so all 8 rows render
    raw: unknown,                     // for debug, not displayed
  }
  ```
  Sightengine returns per-generator scores under `type.ai_generators.*` (midjourney, dalle, stable_diffusion, flux, firefly, ideogram, gan, other). The function maps those keys → labels/emojis.

- `explainAiImage` — input: `{ overallAiScore: number; topGenerator: string | null; topScore: number; verdict: "ai"|"authentic"|"uncertain" }`. Calls Gemini (`GEMINI_API_KEY`, model `gemini-2.5-flash` to match existing `aiAssist.functions.ts`) with the prompt from the brief (one Bangla paragraph, one English paragraph, ≤80 words total, advice tuned to Bangladesh). Returns `{ bn: string; en: string }`.

Both functions return plain DTOs (no streams/Responses), so `createServerFn` is the right primitive.

### 2. New secrets needed

- `SIGHTENGINE_USER`
- `SIGHTENGINE_SECRET`

Will request via `secrets--add_secret` at the start of the build. `GEMINI_API_KEY` is already set.

### 3. Route file: `src/routes/detect-image-ai.tsx`

States: `idle → analyzing → result | error`. Single card (`max-w-[600px] mx-auto`) on dark navy.

- **Header**: title, English subtitle, Bangla subtitle, badge `Powered by Sightengine · Detects Midjourney, DALL-E, Stable Diffusion, Flux, Firefly & more`.
- **Upload card** (idle): shadcn `Tabs` with two tabs — `📁 Upload File`, `🔗 Paste URL`.
  - Upload tab: drag-and-drop zone (hooks into `onDragOver/onDrop` + hidden `<input type=file accept="image/jpeg,image/png,image/webp,image/gif">`). Validates ≤10MB. Shows 100×100 rounded thumbnail (object-URL), filename, formatted size.
  - URL tab: text input + inline `Analyze →`.
  - Below tabs: full-width `Analyze Image` button (52px, blue gradient, disabled until input ready), and privacy note.
- **Processing animation**: 3 steps with spinner → green check, ~0.8s/1.2s/1.0s using `setTimeout`. The server call runs in parallel; results only render after the last step resolves AND the fetch completes.
- **Result card** (replaces upload card with 0.4s fade-in):
  - **A. Verdict banner**: color from `verdict`. Includes confidence %, `Most likely created by:` line when AI, Bangla line per brief.
  - **B. Generator breakdown** (only when `verdict === "ai"`): 8 rows with emoji + label + CSS bar (`width: score*100%`). Top scorer = electric blue + ⭐ Most Likely badge; rest = muted grey.
  - **C. What this means**: 3 bullets, copy switches on AI vs authentic (uncertain reuses AI copy with a softer lead).
  - **D. Action buttons**: 
    - `Download Detection Report` → reuses existing `src/lib/generatePdf.ts` (jsPDF already in deps); embeds thumbnail, verdict, confidence, generator table.
    - `Report as Misinformation` → `<Link to="/submit-rumor" search={{ type: "ai-image" }}>`. Will add a small read of that search param in `submit-rumor.tsx` to preselect the type (single line change, no UI rework).
    - `Analyze Another Image` → resets state.
    - `Ask AI Assistant` → dispatches a `window` custom event `verifai:open-chat` that `FloatingChatBot` listens for (small addition to that component to open on event).
  - **E. Gemini explanation card**: dark surface, 2px left border in electric blue. Loading spinner while `explainAiImage` runs (kicked off as soon as the Sightengine result arrives). Renders Bangla paragraph, divider, English paragraph. Badge: `Powered by Gemini`.

All sections are mobile-responsive: card is `w-full` under `sm`, bars shrink text to `text-xs`, action buttons stack.

### 4. Navbar + mobile menu

Edit `src/components/nav/Navbar.tsx`: insert `{ to: "/detect-image-ai", label: "AI Image Check" }` between Detect and Dashboard in both the desktop link array and the mobile `Sheet` drawer list. No other navbar changes.

### 5. Homepage teaser (inside AI Stack section)

Edit `src/components/home/AiStack.tsx` to add a highlighted card at the top of that section:
- Title `🆕 AI Image Detector`
- English copy + Bangla copy from brief
- `Try AI Image Detector →` button → `<Link to="/detect-image-ai">`
- Uses existing card surface + electric-blue ring so it stands out without redesigning the section.

Nothing else on the homepage changes.

### 6. Route tree

`src/routeTree.gen.ts` is auto-generated by the TanStack Router plugin. New route file alone is enough — the file will regenerate on build/dev with `/detect-image-ai` registered.

### Files touched

Created:
- `src/routes/detect-image-ai.tsx`
- `src/lib/imageAi.functions.ts`
- `src/components/detect-image/UploadCard.tsx`
- `src/components/detect-image/ProcessingSteps.tsx`
- `src/components/detect-image/ResultPanel.tsx`
- `src/components/detect-image/GeneratorBars.tsx`
- `src/components/detect-image/GeminiExplanation.tsx`

Edited:
- `src/components/nav/Navbar.tsx` (one nav item, desktop + mobile)
- `src/components/home/AiStack.tsx` (add teaser card)
- `src/components/chat/FloatingChatBot.tsx` (listen for `verifai:open-chat` event)
- `src/routes/submit-rumor.tsx` (read `?type=ai-image` search param to preselect type)

### Out of scope (won't touch)

Existing colors, fonts, copy on other pages, `/detect` flow, community, help, laws, navbar styling beyond the new link, AI Stack visuals beyond adding one card.

### Verification before sign-off

- Hit `/detect-image-ai` in preview with a sample URL → verify processing animation → result card → Gemini paragraphs render.
- Verify navbar shows new link on desktop and inside the mobile drawer.
- Confirm `Report as Misinformation` lands on `/submit-rumor` with type preselected.
