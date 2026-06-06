# Homepage Real-Time AI & News Upgrade

Four additions wired to live data: NewsAPI ticker, Gemini answers with sources, Supabase activity feed, and an inline detection demo.

## 1. Real-time News Ticker (homepage)

- New component `src/components/home/NewsTicker.tsx`.
- Calls the existing `fetchDeepfakeNews` server fn (already real NewsAPI, 5-min cache).
- Renders a single-row horizontal marquee just under the hero: `[SOURCE · DATE] Headline →` separated by a cyan dot, paused on hover, each item links to the article.
- Shows publish date as `MMM D` (e.g. `Jun 5`) plus relative "2h ago" tooltip.
- Auto-refreshes every 5 minutes via `setInterval` + cache.
- Loading skeleton row while fetching; falls back silently to the 12 seed stories if NewsAPI fails (already handled server-side).

## 2. Gemini answers with source citations (/help and /laws)

- Update server fn `explainLaw` and `getVictimGuidance` in `src/lib/aiAssist.functions.ts`:
  - Change Gemini prompt to require a `sources` array: `[{title, url, type: "law"|"news"|"gov"}]`.
  - For `explainLaw`, switch to JSON mode and return `{ answer, sources, citations }` where `citations` are inline markers like `[1]`, `[2]` that map to `sources`.
  - For `getVictimGuidance`, add `sources` to the schema.
  - Curated fallback now also includes verified official sources: BD Cyber Security Act 2023 (bdlaws.minlaw.gov.bd), Pornography Control Act 2012, Women Helpline 109 page, BTRC, BD Police Cyber Crime Unit.
- Update `LawExplainer.tsx` and `AiAssistant.tsx`:
  - Render the answer with inline `[1]` superscripts that scroll to a "Sources" list below.
  - Sources list shows numbered cards: title, domain badge, external-link icon, opens in new tab.
  - "Verified" pill on official `.gov.bd` / `bdlaws.minlaw.gov.bd` links.

## 3. Live AI Activity feed (homepage)

- New server fn `getRecentActivity` in `src/lib/activity.functions.ts` (uses `supabaseAdmin`, public-safe projection only).
- Returns last 10 rows merged from:
  - `analyses` → `{ kind: "detection", content_type, trust_score, created_at }`
  - `community_posts` → `{ kind: "community_post", category, created_at }`
- New component `src/components/home/LiveActivity.tsx`:
  - Shows a vertical feed: icon + label (`Video analyzed — trust 49/100`, `Community post in Politics`) + relative timestamp ("3 min ago").
  - Color-codes trust score (red <30, amber <60, green ≥60).
  - Auto-refreshes every 30s via TanStack Query.
  - No user PII (only content_type, score, category, timestamp).
- Placed in a 2-col section: LiveActivity left, NewsFeed right (replaces current standalone NewsFeed on home).

## 4. "Try AI Detection Demo" widget (homepage)

- New component `src/components/home/DemoWidget.tsx` placed above the trending table.
- URL paste box + 3 one-click sample buttons (pre-filled known public sample URLs).
- On submit: navigates to `/detect?url=<encoded>` so the real existing pipeline runs (no duplicate detection logic).
- Inline preview card shows: URL host, "ready to analyze" state, "Run Analysis →" CTA.
- For a richer feel without leaving home: optional in-place "quick check" that calls the existing `/api/analyze-image` route with the URL and streams the same 5-step pipeline (`PipelineSteps` component already exists) followed by a compact result card (trust score gauge + 1-line verdict + "Open full report →" link).

## Technical Notes

- All new data reads are server-functions; no service-role key in client.
- News ticker uses CSS `@keyframes` translateX marquee (no JS scroll loop).
- Activity feed query: `select id, content_type, trust_score, created_at from analyses order by created_at desc limit 8` + similar for community_posts; merged + sorted in the handler.
- Citations: Gemini prompt updated to "Cite each factual claim with [n] markers and return a sources array of {title, url}. Only cite official BD government domains, established news outlets, or peer-reviewed sources."
- Demo widget reuses `analyze()` from `detectApi.ts` and `PipelineSteps.tsx` already built; no new detection backend.

## Files

Created:
- `src/components/home/NewsTicker.tsx`
- `src/components/home/LiveActivity.tsx`
- `src/components/home/DemoWidget.tsx`
- `src/lib/activity.functions.ts`

Edited:
- `src/lib/aiAssist.functions.ts` (add sources to both fns)
- `src/components/help/AiAssistant.tsx` (render citations + sources list)
- `src/components/laws/LawExplainer.tsx` (render citations + sources list)
- `src/routes/index.tsx` (mount ticker under hero, demo widget above trending, activity+news 2-col section)
