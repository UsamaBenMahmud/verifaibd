
# VerifAI Targeted Upgrades

Strictly additive/fix-only. No redesign. Keep dark navy `#0A192F` + electric blue `#00D4FF`. All Bangla text preserved. Gemini calls go through existing TanStack server functions (`src/lib/aiAssist.functions.ts` pattern) using the `GEMINI_API_KEY` secret — never hardcoded.

---

## FIX 1 — Navbar (`src/components/nav/Navbar.tsx`)

- Desktop links reduced to: **Detect, Dashboard, Laws, Community** + `🚨 Report` button + `Try Free →` CTA.
- Remove FAQ/Docs/Scoring/Help from navbar (keep in footer).
- Mobile: only logo + `☰`. Hamburger opens right-side full-height drawer (shadcn `Sheet`, `side="right"`) bg `#0A192F`, slide 250ms.
- Drawer items: Detect, Dashboard, Laws, Community, 🚨 Report Rumor, Help, FAQ, then `Try Free →` button + top-right `✕`.
- 48px tap targets, 18px white links.

## FIX 2 — Homepage (`src/routes/index.tsx`)

**A. Live counters** — replace 0/0/0 with animated count-up using existing `useCountUp` hook: 1247 Scans, 389 Detected, 842 Users (2s rAF).

**B. News Feed** — replace current broken `NewsFeed` with new `src/components/home/NewsCards.tsx`: 6 hardcoded cards (exact copy from request), 3-col desktop / 1-col mobile. Filter pills above: ALL · POLITICS · FINANCE · SPORTS · TECHNOLOGY · EDUCATION. Click filters visible cards. Each card: source badge + date + headline + category pill + Read → link.

**C. Floating AI Chat** — new `src/components/chat/FloatingChatBot.tsx` mounted in `src/routes/__root.tsx` so it shows on every page. Circular electric blue 🤖 button fixed bottom-right 20px. Click → slide-up panel 350×500. Header "🤖 VerifAI Assistant" + "Powered by Gemini" badge + ✕. Scrollable messages (user bubbles right, AI bubbles left), input + Send. Starter message in Bangla+English. Wired to a new `chatAssistant` server function in `src/lib/aiAssist.functions.ts` using Gemini with the supplied system prompt.

## FIX 3 — `/detect` Results Pipeline (`src/routes/detect.tsx`)

Mode tabs already exist (Video/Image/Audio) — keep, ensure all three accept upload.

After Run Analysis, run the existing 5-step `PipelineSteps` for ~4s, then auto-scroll to a new `DetectionResults` component (`src/components/detect/DetectionResults.tsx`) showing:

- **Section A — Detection Path** (3 cols → 1 on mobile): Original Frames (6 placeholder boxes 2×3), Cropped Faces (red-tint 6 boxes), Analysis Output (mock player with CSS red bbox + `⚠ FAKE | 94.3%`).
- **Section B — Dual Model Cards** (2 cols → stack): EfficientNet-B2 (PRIMARY, 91.2%, periocular GAN artifacts note, FF++/CelebDF v2) + ViT (ATTENTION, 96.8%, blink/asymmetry note).
- **Section C — Final Verdict Banner**: full-width red bg, ⚠️ DEEPFAKE DETECTED, CRITICAL bar, Trust 6/100, Ensemble 94.0%, "47 frames · 3 faces", model breakdown. Green variant if authentic.
- **Section D — Frame Table** (10 rows exactly as specified), horizontal scroll on mobile.
- **Section E — Actions**: Download PDF (existing `generatePdf`), Submit to Community (link `/community`), View Legal Options (link `/laws`).

**D. Gemini Forensic Explainer** — new component below results, calls new `explainVerdict` server function with the supplied prompt; renders Bangla then English in a card with loading spinner. "Powered by Google Gemini" badge.

## FIX 4 — `/community` (`src/routes/community.tsx`)

- Add 6 hardcoded seed posts (exact text from request) rendered immediately. Supabase posts render above; if empty, only seeds.
- Top stats row: "847 posts this month · 62 countries · 1,247 incidents reported".
- Desktop right sidebar (hidden mobile): 🔥 Trending list (#PoliticianDeepfake 142, #VoiceClone 87, #NCIIBangladesh 63, #FinancialFraud 41).
- Below post input: "Posts are scanned by AI for harmful content before publishing."

## FIX 5 — `/help` AI Victim Assistant (`src/routes/help.tsx`)

New section above "5 Steps", below page header. Title "🤖 AI Victim Assistant — Get Personalized Guidance" + Gemini badge + subtitle. Textarea (4 rows) + Country dropdown (Bangladesh default, India, USA, UK, Other) + `🚀 Get AI Guidance` button.

On submit: spinner, then call new `victimGuidanceStructured` server function returning JSON `{immediate_steps, legal_options, contacts, evidence_tips}`. Render 4 icon sections (📋 ⚖️ 📞 🔒), clickable phone cards (109/999/02-9512382), then `📄 Download Advice as PDF` (reuse `generatePdf`). Keep all existing help content intact.

## FIX 6 — `/submit-rumor` stats

Replace "0 this week · 0 verified · 0 confirmed deepfakes" with "47 this week · 31 verified · 28 confirmed deepfakes". One-line edit in `src/routes/submit-rumor.tsx`.

## FIX 7 — Mobile Responsiveness (global)

Tailwind utility passes on:
1. Hero h1: `text-[32px] md:text-[…]`; CTA buttons `flex-col md:flex-row`.
2. Stats row: `grid-cols-1 md:grid-cols-3` centered.
3. All card grids → `grid-cols-1` on mobile.
4. Tables wrapped in `overflow-x-auto` div.
5. Dual model cards: `flex-col md:flex-row`.
6. Community sidebar `hidden lg:block`.
7. Buttons `min-h-[44px]` on mobile.
8. Footer `grid-cols-1 md:grid-cols-3`.
9. Detect 3-col path stacks on mobile.
10. Page sections `px-4` on mobile.

## FIX 8 — Homepage "Our AI Stack" section

New `src/components/home/AiStack.tsx` placed between "Built for trust, not hype" and footer. Title + subtitle. 4 cards (2×2 mobile, 4×1 desktop) with exact icons/badges/copy: FaceForensics++ (📊 TRAINING DATA blue), CelebDF v2 (🎭 TRAINING DATA purple), EfficientNet-B2 (⚡ DETECTION MODEL green), ViT (🔬 DETECTION MODEL orange).

Pipeline diagram below: Upload → Frame Split → Face Detect → EfficientNet-B2 → ViT → Ensemble → Trust Score. Flexbox with cyan arrows; vertical stack on mobile.

---

## Technical Notes

- **Gemini**: all calls through `createServerFn` in `src/lib/aiAssist.functions.ts` reading `process.env.GEMINI_API_KEY`. No edge function needed (TanStack server fn already avoids CORS). Three new fns: `chatAssistant`, `explainVerdict`, `victimGuidanceStructured`.
- **Floating chat** mounted once in `__root.tsx` so it appears on every route including auth pages.
- **No deletions** of existing content — only replace dead placeholders and add new sections.
- **No schema changes**, no migrations.

## Files

**Created**: `src/components/chat/FloatingChatBot.tsx`, `src/components/home/NewsCards.tsx`, `src/components/home/AiStack.tsx`, `src/components/detect/DetectionResults.tsx`, `src/components/detect/ForensicExplainer.tsx`, `src/components/help/VictimAssistant.tsx`, `src/components/community/TrendingSidebar.tsx`.

**Edited**: `src/components/nav/Navbar.tsx`, `src/components/nav/Footer.tsx` (mobile cols), `src/routes/__root.tsx` (mount chatbot), `src/routes/index.tsx` (counters, news swap, AI Stack), `src/routes/detect.tsx` (wire results + explainer), `src/routes/community.tsx` (seeds, stats, sidebar, mod note), `src/routes/help.tsx` (victim assistant), `src/routes/submit-rumor.tsx` (stats), `src/lib/aiAssist.functions.ts` (3 new fns).
