## Live `/docs` — Pitch Deck + Tech Whitepaper + Scheduled Visibility

Upgrade the existing `/docs` page into a YC-style pitch deck + live technical whitepaper with admin-controlled visibility windows and a Team section.

### 1. Database (one migration)

**New table `docs_config`** (single-row, admin-managed):
- `id` (singleton uuid), `is_enabled` (bool, default true)
- `starts_at` timestamptz (default `2026-06-10 00:00+06`)
- `ends_at` timestamptz (default `2026-06-14 23:59+06`)
- `schedule_enabled` bool (default true) — if false, only `is_enabled` matters
- `unavailable_message` text
- `updated_at`, `updated_by`
- RLS: `SELECT` public; `ALL` admin-only via `is_admin(auth.uid())`

**New table `team_members`**:
- `id`, `full_name`, `role`, `email`, `avatar_url`, `bio`, `social_links` jsonb, `sort_order` int, `is_active` bool
- RLS: `SELECT` public (active only); `ALL` admin

**New table `docs_sections`** (optional content overrides for admin WYSIWYG):
- `id`, `section_key` (unique: e.g. `problem`, `solution`, `vision`), `title`, `body_md`, `is_published`, `updated_at`
- RLS: public read published; admin write

Seed: insert default `docs_config` row + initial team_members from current README + section defaults.

Storage: reuse existing public `presentations` bucket for team avatars (path `team/<uuid>.jpg`) or add a small `team-avatars` public bucket.

### 2. Access control gating

In `src/routes/docs.tsx`:
- Fetch `docs_config` on mount.
- If `is_enabled === false` OR (`schedule_enabled` && now is outside `[starts_at, ends_at]`) AND user is not admin → render a clean "Documentation Unavailable" 403 view with the configured message and next window.
- Admins always bypass the gate (and see a small "Preview mode — hidden from public" banner).

### 3. New `/docs` IA (tabs)

Replace current tab list with two-tier nav:

**Pitch Deck (YC-style):** Problem · Solution · Why Now · Demo · Market · Business Model · Traction · Competition · Unique Advantage · Go-To-Market · **Team** · Vision

**Technical:** Product Overview · Feature Matrix (live) · Architecture (Mermaid) · Data Flow (Mermaid) · Tech Stack · API Docs · Data Layer · AI Layer · Roadmap · Performance · Security · Analytics · Changelog

Sticky left sidebar on desktop with section anchors + global search (client-side fuzzy match over section titles/body). Mobile: collapsible top nav.

### 4. Team section (mandatory)

- Grid of uniform cards (square avatar, rounded, consistent frame, name, role, email mailto link).
- Auto-fallback avatar (initials on gradient) when `avatar_url` is null.
- Admin tab in `/admin` → Team: add/edit/remove members, upload avatar (auto-cropped to square via CSS `object-cover` + 1:1 aspect ratio).

### 5. Live data integration

- **Feature Matrix**: derive from runtime — count rows in `analyses`, `analysis_reports`, `presentations`; show "Live" badges with last-updated timestamp.
- **Analytics tab**: total analyses, % flagged fake, reports open/resolved (Supabase aggregate queries with RLS-safe admin-only deeper stats).
- **Changelog**: read from a static `CHANGELOG.md` import or `docs_sections` rows with `section_key` like `changelog-v1.0.0`.

### 6. Admin panel additions (in existing `/admin`)

New tabs:
- **Docs Visibility**: toggle `is_enabled`, schedule pickers (start/end datetime), preview link, "Reset to default window" button.
- **Team**: CRUD members with avatar upload + drag-reorder (sort_order).
- **Sections** (optional, ship behind a small "Edit content" toggle): textarea/markdown editor per `section_key`, save draft / publish.

### 7. Export & share

- "Download PDF" → reuse `html2canvas` + `jsPDF` to snapshot the deck section by section.
- "Copy share link" → `/docs` (and `/docs?section=team` deep link via hash anchors).
- Markdown export: concatenate `docs_sections` bodies into a single `.md` download.

### 8. Performance

- Lazy-load Mermaid (`@/lib/mermaid` dynamic import) and PDF viewer.
- Cache `docs_config` + team in React state with a single fetch on mount.
- Sticky nav uses `IntersectionObserver` for active-section highlight.

### Files

**New:** `src/routes/docs.tsx` (rewritten), `src/components/docs/PitchDeck.tsx`, `src/components/docs/TechnicalDocs.tsx`, `src/components/docs/TeamGrid.tsx`, `src/components/docs/DocsSidebar.tsx`, `src/components/docs/Unavailable.tsx`, `src/components/admin/DocsVisibilityTab.tsx`, `src/components/admin/TeamTab.tsx`, `src/lib/docsConfig.ts`.

**Modified:** `src/routes/admin.tsx` (add tabs), `src/lib/generatePdf.ts` (deck export helper).

**Migration:** `docs_config`, `team_members`, `docs_sections` + RLS + GRANTs + seed row.

### Questions before I build

1. **Team roster** — give me the list (name, role, email, optional avatar URL) or should I seed placeholders you fill via admin?
2. **Section content** — do you want me to draft default copy for all 12 pitch deck sections (Problem/Solution/Market/etc.) based on what's in the codebase, or leave them as editable empty shells?
3. **Sections editor** — full WYSIWYG (heavier, needs a library like Tiptap) or simple Markdown textarea (lighter, ships today)? Recommend Markdown for speed.
4. **Default schedule** — confirm June 10 → June 14 in **Asia/Dhaka (UTC+6)**?
