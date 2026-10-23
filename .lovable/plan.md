# VerifAI — Congress rewrite (CivicSphere AI · TrustID track)

Implements the uploaded brief in one pass. VerifAI name, dark navy/cyan look, EN|বাং toggle, and the existing detection backend all stay.

## Pages kept
- `/` — a single home page with these sections in order: Hero, Problem, How It Works, Results, Limitations & Roadmap, Model & Team (each has an anchor for the navbar)
- `/detect` — the cleaned-up demo
- The Hero badge reads "International AI Builders Congress · CivicSphere AI · TrustID track"

## Removed
Routes: detect-image-ai, dashboard, community, quiz, laws, docs, submit-rumor, history, admin, hf-status, pricing, faq, help, extension, telegram-bot, protect, login, signup, forgot/reset-password, scoring, watchlist, embed.$id.
Components that only those pages use: admin, auth, community, dashboard, docs, help, laws, marketing, quiz, scoring, home/* (except whatever we reuse), LiveStatsBar, DemoBanner, ShortcutsHelp, FloatingChatBot, NewsTicker/News, Marquee, UserMenu, AdminSessionTimer, CameraModal/CameraRecorder, ReportDialog, Image panels/ModeTabs.
Unused server functions (news, activity, recentDeepfakes, rumorStats, imageAi, sightengine probe) and the quiz images are deleted too. Unused packages get removed.

## Content
All copy comes from the brief, word for word: the problem cards (no numbers), the distillation flow diagram, the result stat cards with an AUC-by-dataset bar chart, the efficiency cards and footnote, limitations (Celeb-DF 70.37%, WildDeepfake 49.28%), a plain roadmap list, and the team (Team JUSTNova, JUST). Every one of the four places that link to the model ("View Model on Kaggle" / "Kaggle-এ মডেল দেখুন") opens the Kaggle URL in a new tab with noopener noreferrer. All Bangla strings go into the existing i18n system.

## Navbar / Footer
- Navbar: Logo, Overview, How it works, Results, Limitations, Demo, EN|বাং, Kaggle button. There is also a mobile menu.
- Footer: "VerifAI · Team JUSTNova · International AI Builders Congress", the Kaggle link, and "Previously built for Infinity AI BuildFest 2026".

## /detect
- Works without signing in. It keeps file upload, video URL, sample clips, the trust score with its confidence range, and the bilingual explanation.
- Removed: camera mode, image tab, history saving, extra settings, and the HF test button.
- Prototype label under the title, exactly as written in the brief (the backend still runs the Hugging Face Space, not the Kaggle model).
- The page names only the LLM the explanation step actually calls. I check this in code first and remove any other model name.
- The anonymous path gets checked: if analysis saves or calls are blocked for signed-out users, only that function is opened up, and the existing rate limit stays.

## Honesty / SEO
- Remove "Bangladesh's first", "6 seconds", MIT, 847 landmarks, 15+ tools, 50+ countries, 1,000+ hours, costs/KPIs, 95/92.1/94.3%.
- Root and route titles: "VerifAI | Deepfake Detection" with a matching description and OG/Twitter tags.
- Cyan is the only accent color. Coral is used only for a Fake verdict.

## Technical details
- Delete route files; routeTree regenerates. Grep for every `to="/..."` to make sure no broken links remain.
- `__root.tsx`: drop DemoBanner, ShortcutsHelp, FloatingChatBot, and the auth invalidation listener.
- Rewrite `index.tsx`, `Navbar.tsx`, and `Footer.tsx`. Use a simple CSS bar chart (no new dependency).
- Prune `i18n.tsx` keys and add the new ones.
- Verify with build logs plus a Playwright pass at 1280px and 390px across home and /detect, including a signed-out analysis.
- Afterwards, report back the list of what was removed and what changed.
