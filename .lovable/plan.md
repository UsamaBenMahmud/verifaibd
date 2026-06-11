## Overview

Add 5 new pages (Quiz, Pricing, Extension, Telegram Bot, Identity Protection), a homepage teaser section, and a reorganized footer with a "Product" column. No existing pages, detection logic, or navbar structure change — only additive work. All new pages follow the dark navy `#0A192F` + electric blue `#00D4FF` theme and ship with Bangla subtitles under English titles, consistent with the current bilingual pattern.

## Scope rules

- **Do NOT touch**: `src/routes/detect.tsx`, `src/routes/detect-image-ai.tsx`, `src/lib/analyzeVideoApi.ts`, `src/routes/api/*`, any Supabase function in `supabase/functions/*`, or `src/integrations/supabase/*` autogen files.
- **Navbar**: add ONE new link — "Quiz" — between Community and Laws in both `desktopLinks` and `drawerLinks` in `src/components/nav/Navbar.tsx`. Add `nav.quiz` to `src/lib/i18n.tsx`. No structural change.
- **Footer**: extend `src/components/nav/Footer.tsx` with a new "Product" column. Existing columns stay intact.
- **Homepage**: insert one new section ("Beyond Detection") between "Recent Verified Deepfakes" and "Impact & KPIs" in `src/routes/index.tsx`. Surrounding sections are untouched.

## New files

### Routes
1. `src/routes/quiz.tsx` — Spot the Deepfake game (8 hardcoded Qs, score tracker, end screen, share-to-clipboard).
2. `src/routes/pricing.tsx` — 3-tier pricing cards (Citizen / Pro / Enterprise) + FAQ accordion + API snippet card.
3. `src/routes/extension.tsx` — Browser extension landing + mock browser chrome + waitlist form.
4. `src/routes/telegram-bot.tsx` — Telegram bot landing + mock chat UI + waitlist form.
5. `src/routes/protect.tsx` — Identity protection landing + 3-step explainer + privacy card + waitlist form.

Each route file uses `createFileRoute("/<path>")`, has its own `head()` with route-specific title/description/og:title/og:description (no shared homepage metadata, no og:image at root), and renders inside the standard root layout.

### Components
6. `src/components/quiz/QuizGame.tsx` — game state machine, question card, result reveal, end screen.
7. `src/data/quizQuestions.ts` — the 8 questions (id, label, answer: "REAL" | "AI", explanation EN, explanation BN).
8. `src/components/home/BeyondDetection.tsx` — 4-card teaser grid (Quiz / Extension / Bot / Protect) for homepage.
9. `src/components/marketing/WaitlistForm.tsx` — shared email + button + sonner toast; used by /extension, /telegram-bot, /protect. Accepts a `source` prop ("extension" | "telegram" | "protect").

### i18n
10. Extend `src/lib/i18n.tsx` STRINGS with new keys: `nav.quiz`, plus titles/subtitles for each new page and the homepage "Beyond Detection" section. Bangla strings come from the brief verbatim.

## Edits to existing files

- `src/components/nav/Navbar.tsx` — add `{ to: "/quiz", key: "nav.quiz" }` to `desktopLinks` (after community) and `drawerLinks`. No other change.
- `src/components/nav/Footer.tsx` — add "Product" column with links: Detect, AI Image Check, Quiz, Browser Extension, Telegram Bot, Identity Protection, Pricing. Existing columns preserved.
- `src/routes/index.tsx` — import and render `<BeyondDetection />` between the existing "Recent Verified Deepfakes" block and the "Impact & KPIs" block. No other change.
- `src/lib/i18n.tsx` — add new translation keys (Bangla strings as specified in the brief).

## Waitlist storage

Default: client-only — show sonner success toast, no backend write. This avoids a Supabase migration on a "no breaking changes" pass. If you want persistence I can add an `extension_waitlist` / `telegram_waitlist` / `protect_waitlist` table (or a unified `feature_waitlist` with a `source` column) with proper RLS + GRANTs in a follow-up step. Ask if you'd like this included now.

## Technical details

- **Quiz state**: local React state in `QuizGame.tsx` — `currentIndex`, `score`, `answered`, `selected`. No persistence between sessions. "Play Again" resets state.
- **Share score**: `navigator.clipboard.writeText(...)` + sonner toast confirmation. Fallback: prompt with text.
- **Image placeholders**: labeled grey boxes (`bg-muted` with centered "[Image/Video Thumbnail]" caption) — no real assets generated to keep this additive-only.
- **Pricing FAQ**: use existing `@/components/ui/accordion`.
- **Mock browser chrome (/extension)**: pure CSS — rounded card with traffic-light dots, fake URL pill, content area, absolute-positioned context-menu div with the highlighted "Verify with VerifAI" row.
- **Mock Telegram chat (/telegram-bot)**: dark card with header row + two message bubbles (right-aligned user, left-aligned bot) using existing tailwind tokens.
- **Cards**: reuse `Card` from `@/components/ui/card` with `bg-[#161B22]` surface and `hover:-translate-y-1 hover:border-cyan transition` for the lift effect.
- **Badges**: "Live Now" = `bg-[#00C853]/15 text-[#00C853] border-[#00C853]/40`; "Coming Soon" = amber `#FFB800`; "Early Access" = violet token already in theme.
- **Bilingual pattern**: every page title rendered as `<h1>English</h1>` with `<p class="font-bangla">Bangla</p>` underneath, matching the homepage convention.
- **Mobile**: all CTAs and quiz answer buttons min-height 48px; cards stack 1-column under `md`.

## Out of scope (will not be done)

- Real quiz images/video thumbnails (placeholders only — replace later with assets).
- Waitlist persistence (toast-only unless you confirm Supabase storage).
- Email sending on waitlist signup.
- Stripe / Paddle wiring for the Pro tier — "Start Pro Trial" links to `/login` per the brief.
- Real browser extension code or Telegram bot — landing pages only.

## Verification

After implementation: load `/quiz`, `/pricing`, `/extension`, `/telegram-bot`, `/protect` in preview; play through quiz once; submit a waitlist form; confirm Navbar shows the new "Quiz" link, homepage shows the "Beyond Detection" section, and footer shows the new "Product" column. Confirm `/detect` and `/detect-image-ai` are visually and functionally unchanged.
