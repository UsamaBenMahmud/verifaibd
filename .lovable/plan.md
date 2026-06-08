# 7 Targeted Fixes — VerifAI

Keep dark navy #0A192F + electric blue #00D4FF. Keep all Bangla. No new packages (Recharts already installed). Only modify what's listed; no redesign.

## Fix 1 — Unify Navbar (`src/components/nav/Navbar.tsx`)

The Navbar component is already imported by `__root.tsx`, so it already shows on every page. Changes:

- Desktop links → `Detect, AI Image Check, Dashboard, Community, Laws` (Community moved before Laws).
- Drawer links → same 5 + `🚨 Report Rumor` + `Try Free →` at the bottom (drop Docs/Scoring/Help from main nav; remove `Help` and `FAQ` from drawer top list — they stay in the footer only).
- Mobile top bar: keep logo + hamburger (already correct). Drop the inline language toggle from the mobile bar; move language toggle inside the drawer footer so the mobile top is logo + ☰ only.
- Verify nothing else imports a different navbar; `src/components/nav/Footer.tsx` already carries Docs/Scoring/Help (will confirm and add any missing).

## Fix 2 — Homepage (`src/routes/index.tsx`, `src/components/brand/LiveStatsBar.tsx`, `src/components/home/NewsCards.tsx`)

A. Stats counters: replace LiveStatsBar values with `useCountUp(1247)`, `useCountUp(389)`, `useCountUp(842)` over ~2000ms (the existing `useCountUp` hook already uses `requestAnimationFrame`); labels: Scans / Detected / Users.

B. News feed:
- Remove `<NewsFeed />` usage if present anywhere on home (home already uses `<NewsCards />`, good). Update `NewsCards.tsx` to render the exact 6 cards specified (BBC Biden, CNN HK, Guardian Swift, Reuters Korea, ESPN Messi, AP Zelensky) with proper dates, links, category badges, and `[Read →]` link. Filter pills: ALL | POLITICS | FINANCE | SPORTS | TECHNOLOGY (drop EDUCATION). 3-column responsive grid (already `md:grid-cols-2 lg:grid-cols-3`).

C. Recent Verified Deepfakes table: add small footer below table:
"Last updated: Today at HH:MM AM/PM · Auto-refreshes every 5 minutes" (compute time on mount with `new Date()`).

## Fix 3 — Dashboard (`src/routes/dashboard.tsx`)

A. Title row: add pulsing green `🟢 Live` dot beside H1 (CSS `animate-pulse-dot` already exists; ensure green variant). Add subtitle line with `useState(new Date())` + `setInterval(30000)` → "Last refreshed: HH:MM:SS · Auto-updates every 30s".

B. Replace the empty LineChart data import (`dailyDetections`) by either editing `src/lib/mockData.ts` to export the new 30-point array OR overriding inline. Use the 30 hardcoded values listed; chart line color `#00D4FF`, smooth (`type="monotone"`), no grid, dots on hover (`activeDot`). X-axis labels Day 1–Day 30.

C. Category Breakdown: replace plain percentage cards with Recharts `PieChart` (donut: `innerRadius=60 outerRadius=90`). Data: Political 34 #FF3860, Harassment/NCII 28 #FF6B35, Commercial 22 #FFB800, Unclassified 16 #8B949E. Legend with color dots below.

D. Live AI Activity: replace `<LiveActivity />` (or update it) with a hardcoded ticker of the 8 items. Auto-rotate (every 3s shift first→last). Every 45s prepend a new generated item with brief yellow-flash class (`animate-fade-in` + temporary `bg-yellow-500/20` removed after 1500ms).

E. Knowledge Graph: replace the existing SVG with the spec'd diagram — center "VerifAI Claim" (cyan), 4 source nodes BBC/Reuters/Prothom Alo/AP News, each with 2 evidence nodes (Video/Article). Label below.

F. Add new section "🌍 Global Deepfake Incidents — Last 7 Days":
- Inline simplified world map SVG (low-detail outline, hardcoded path data — keep small ~400 lines or load from `react-simple-maps` if not present; per "no new packages" I'll inline a basic continents-only path). Project lat/lng → x,y with simple equirectangular formula. 6 pulsing red dots with title tooltips. Footer "67 countries affected · 4,231 incidents this month".

G. News ticker bar at top of dashboard (below navbar, above title): full-width dark bar, electric blue text, `@keyframes scroll-x { from {translateX(100%)} to {translateX(-100%)} } animation: scroll-x 30s linear infinite`. Add keyframes to `src/styles.css`.

## Fix 4 — Community (`src/routes/community.tsx`)

- Initialize `posts` state with `SEED_POSTS` directly so feed renders instantly (no "Loading…").
- Keep the Supabase merge — prepend real posts when they arrive.
- Update seed tags to the spec: Post 1 `["Financial Fraud","Other"]`, Post 2 `["Political","Other"]`, Post 3 `["NCII","Harassment"]`, Post 4 `["Political","Other"]`, Post 5 `["Financial Fraud","Other"]`, Post 6 `["Other"]`.
- Trending tags: if `trending.length===0`, render hardcoded list `NCII (201) · Political (231) · Financial Fraud (128) · Harassment (89) · Other (156)` as clickable pills. Clicking sets a `tagFilter` state that filters the feed.
- Add stats bar below subtitle: "847 posts this month · 62 countries · 1,247 incidents shared".

## Fix 5 — /detect demo (`src/routes/detect.tsx`)

- Add "▶ Run Demo Analysis (No upload needed)" outlined-cyan button next to the upload box (idle stage).
- Wire it (and the existing sample links) to a new `runFullDemo()` that animates the existing 5-step pipeline (reuse `STEPS` with renamed labels in the demo branch) then sets a hardcoded `AnalysisResult` matching the spec (8/100 trust, dual model 91.2% / 96.8%, 47 frames). 
- Add a frame analysis table component below the existing `DetectionResults` when `result.source === "demo-full"`: 10 rows as specified.
- Hardcode the Gemini explanation card with the provided BN/EN paragraphs when in this demo mode (skip API).
- Keep existing actions bar (PDF/Submit/Legal).

## Fix 6 — /detect-image-ai demo (`src/routes/detect-image-ai.tsx`)

- Add "▶ Try Demo" outlined-cyan button below the Analyze Image button.
- On click: skip API. Run the 3-step animation, then set hardcoded `ImageAnalysis` with verdict `ai`, confidencePct 97, topGenerator Midjourney 0.89, generators list (Midjourney 89, DALL-E 4, SD 3, Flux 2, Firefly 1, GAN 1).
- Override `explanation` state with the hardcoded BN/EN paragraphs (don't call `explainAiImage`).
- "What this means" card already exists; ensure it renders the 3 bullets when in demo.

## Fix 7 — /submit-rumor (`src/routes/submit-rumor.tsx`)

Initialize `stats` state to `{ week: 47, total: 247, verified: 31, confirmed: 28 }` (instead of zeros). The existing server fetch already replaces with max(), so initial render shows the live numbers immediately.

## Cross-cutting

- Mobile responsive: all new sections use existing `grid` + `flex-wrap` patterns.
- Add `@keyframes scroll-x` and any new pulse keyframes to `src/styles.css`.
- No new npm packages. World map = inline SVG path data.
- Verify build after edits.
