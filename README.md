# VerifAI Trust Hub

Build a full-stack deepfake detection web app called "VerifAI" — Bangla-first AI trust infrastructure for Bangladesh and South Asia. React + Vite + TailwindCSS, dark-mode only throughout.

════════════════════════════
BRAND & COLOR SYSTEM
════════════════════════════
CSS variables to use everywhere:
--bg-deep: #060B1E
--bg-surface: #0F1629
--bg-card: #141B2D
--accent-cyan: #00E5FF
--accent-violet: #7B2FFF
--danger: #FF3B5C
--safe: #00C896
--warning: #FFB830
--text-primary: #F0F4FF
--text-muted: #8899BB
--border: rgba(0,229,255,0.12)

Typography:
- Headings: 'Syne' (Google Fonts, bold, ultra-wide tracking)
- Body: 'DM Sans' (clean, modern)
- Bangla text: 'Hind Siliguri' (Google Fonts)
- Mono/code: 'JetBrains Mono'

Design language: Cyberpunk forensics lab. Dark navy space. Cyan data-pulse accents. Glassmorphism cards (backdrop-blur-md, bg-white/5, border border-white/10). Glowing cyan buttons. NO purple gradients on white. NO Inter font.

════════════════════════════
NAVBAR (sticky, glassmorphism)
════════════════════════════
Left: VerifAI logo — cyan pulsing dot + "VerifAI" in Syne bold white
Center links: Home · Detect · Dashboard · Laws · Help · Technical Docs · Admin
Right: 🇧🇩/🇬🇧 language toggle + Login button (cyan outline)

════════════════════════════
PAGE 1: LANDING PAGE (/)
════════════════════════════
HERO:
- Full-width dark section. Animated subtle grid overlay (CSS).
- Headline (Syne, 72px): "Detect Deepfakes in 6 Seconds"
- Bangla subheadline (Hind Siliguri, 28px, cyan): "৬ সেকেন্ডে ডিপফেক শনাক্ত করুন"
- Body text: "Bangladesh's first AI-native deepfake detection platform. Built for journalists, fact-checkers, and 60 million citizens."
- Two CTA buttons: [Analyze a Video →] (cyan filled) | [View Live Demo] (ghost)
- Animated scanning reticle / face outline with red detection boxes pulsing (CSS animation)

LIVE THREAT TICKER (below hero, full width):
- Dark bar with red pulsing dot: "🔴 LIVE — 47 deepfakes detected today · 3 trending in Bangladesh · Last detected: 2 min ago"
- Auto-scrolling marquee animation

STATS ROW (4 cards, horizontal):
[🎯 85% Accuracy] [⚡ <6s Analysis] [💰 <৳2 Per Scan] [🌐 Bangla + English]
Each card: glassmorphism, cyan number large, white label below

HOW IT WORKS (4 steps, horizontal flow with connecting arrows):
1. [Upload Icon] Upload Video/Image/URL
2. [Brain Icon] 4 AI Agents Analyze in Parallel
3. [Chart Icon] Trust Score Generated (0–100)
4. [Language Icon] Bangla + English Explanation

WHO IT'S FOR (3 cards):
- 📰 Journalists — "Verify before you publish. In 6 seconds."
- 🔍 Fact-Checkers — "Bulk API for organizations like Rumor Scanner BD"
- 👥 Citizens — "Forward a suspicious WhatsApp video. Get truth back."

LIVE DETECTION FEED (public, scrollable):
Title: "Recent Verified Deepfakes (Last 24 Hours)"
Table rows with: Thumbnail placeholder | Category | Trust Score badge (red/amber) | Detected At | Source Domain credibility score
Show 5 dummy rows of realistic Bangladeshi context data

FEATURE HIGHLIGHTS (2x3 grid of feature cards):
1. 🧠 Multi-Agent AI — "Vision + Metadata + Knowledge Graph + LLM Reasoning fire in parallel"
2. 🕸️ Source Credibility Graph — "Neo4j-powered graph traces every claim back to its origin"
3. 📊 Confidence Intervals — "Never '100% fake.' Always shows ±uncertainty range"
4. 🔒 Privacy-First — "Your uploads auto-delete in 24 hours. No face database stored."
5. 📄 Legal PDF Reports — "One-click evidence chain export for law enforcement"
6. 🤖 Telegram Bot — "Citizens report suspicious videos directly via Telegram"

FOOTER:
"VerifAI — Build Locally. Lead Globally." | Phase 1: MVP ✅ | Phase 2: API + Telegram Bot | Phase 3: Browser Extension | Phase 4: South Asia
Links: GitHub · API Docs · Privacy Policy (BD + GDPR) · Terms of Service
"Built for The Infinity AI BuildFest 2026 · Track 5: InfoTech"

════════════════════════════
PAGE 2: DETECT (/detect)
════════════════════════════
HEADER: "Analyze Content" | Bangla toggle top-right

UPLOAD ZONE (large, centered):
- Dashed border box (cyan), drag-and-drop
- Icon + "Drop video, image, or paste URL here"
- Accepts: MP4, AVI, MOV, JPG, PNG, WEBP, URLs
- Below: [📷 Use Live Camera] [📎 Upload File] [🔗 Paste URL]
- Small note: "Your upload is encrypted and auto-deleted in 24 hours. We never store your face."

ANALYSIS LOADING STATE (show after upload, before results):
Title: "VerifAI is analyzing..."
4 step progress indicators in a row, each animating to "complete" sequentially:
[🔬 Vision Agent — Scanning face artifacts...] → complete ✓
[📋 Metadata Agent — Checking EXIF & watermarks...] → complete ✓
[🕸️ Context Agent — Searching knowledge graph...] → complete ✓
[🤖 Reasoning Agent — Generating Bangla explanation...] → complete ✓
Progress bar below. Time counter: "3.2s elapsed..."

RESULTS PANEL (show after analysis — use realistic dummy data):
Top: Trust Score — large circular gauge, animated fill
- Score: 12/100
- Color: RED (danger zone)
- Label: "⚠️ উচ্চ সম্ভাবনা: ডিপফেক (Likely Deepfake)"
- Confidence interval: "Confidence: 94.2% ± 3.1%"

Sub-scores row (4 mini bars):
[Vision: 89% suspicious] [Metadata: No C2PA credentials] [Context: 7 similar known deepfakes] [Audio Sync: Mismatch detected]

Face Heatmap Panel:
- Placeholder image with red/orange overlay on lower face region
- Label: "Manipulation detected: Lip region (89% probability), Jaw boundary (71% probability)"

AGENT TRANSPARENCY PANEL (collapsible, "How did we reach this score?"):
Shows each agent's reasoning step-by-step:
- Vision Agent: "EfficientNet-B4 detected frequency anomalies in 3 facial regions. Xception cross-validation: AGREE."
- Metadata Agent: "No SynthID watermark. C2PA credentials absent. EXIF creation timestamp inconsistent with upload date."
- Context Agent: "Matched 7 similar deepfakes in knowledge graph. Original source domain credibility score: 8/100."
- Reasoning Agent: Claude's output block

Bangla Explanation Box (cyan-bordered card):
"এই ভিডিওতে ঠোঁটের নড়াচড়া এবং অডিও সিঙ্কে অসঙ্গতি রয়েছে। মুখের নিচের অংশে frequency anomaly শনাক্ত করা হয়েছে। উৎস ডোমেইনের বিশ্বাসযোগ্যতা স্কোর মাত্র ৮/১০০।"

English Explanation Box:
"The video shows lip movement inconsistent with audio track. Frequency anomalies detected in lower face region. Source domain credibility score: 8/100. Pattern matches 7 known disinformation campaigns."

SOURCE CREDIBILITY GRAPH (D3 force-directed graph placeholder):
Interactive node graph: [Video Source] → [Domain: bdnews-fake.xyz] → [Credibility: 8/100] → [Known campaigns: 7]
Show as a visual card with placeholder SVG graph

SIMILAR KNOWN DEEPFAKES (3 cards):
Each: thumbnail placeholder | similarity % | date | category | "View Evidence →" link

ACTION BUTTONS ROW:
[📄 Download PDF Report] [🔗 Copy Share Link] [🚩 Report to Authorities] [📡 Embed Trust Badge]

Trust Badge Embed (expandable code block):
<iframe src="https://verifai.app/badge/[analysis-id]" ...></iframe>
Copy button next to it

Telegram CTA banner:
"🤖 Report suspicious videos via Telegram: @VerifAIBot — Forward any video and get results in 6 seconds"

════════════════════════════
PAGE 3: PUBLIC DASHBOARD (/dashboard)
════════════════════════════
HEADER: "Live Threat Intelligence Dashboard"
Subtext: "Real-time deepfake detection data for Bangladesh and South Asia"

STATS BAR (5 cards):
[📊 247 Analyzed Today] [🔴 89 Deepfakes Detected] [📈 36% Detection Rate] [⚡ 4.2s Avg Speed] [💰 ৳1.84 Avg Cost]

CHARTS SECTION (2-column):
Left: Line chart (ECharts) — "Deepfakes Detected Per Day (Last 30 Days)" with cyan line
Right: Stacked bar — "Category Breakdown: Political / Harassment / Commercial / Unknown"

TRENDING DEEPFAKES TABLE:
Columns: Thumbnail | Category | Trust Score | Source Domain | First Seen | Status | Actions
10 rows of realistic dummy data. Sortable columns. Search bar above. Filter by category dropdown.

CATEGORY CARDS (4 horizontal):
[🏛️ Political — 34%] [👤 Harassment/NCII — 28%] [📢 Commercial Fraud — 22%] [❓ Unclassified — 16%]

KNOWLEDGE GRAPH PREVIEW:
Full-width D3 force graph showing interconnected sources, claims, and evidence. Zoomable. Click nodes to expand.

════════════════════════════
PAGE 4: ADMIN DASHBOARD (/admin)
════════════════════════════
Sidebar layout. Sidebar links:
- 📊 Overview
- 🔬 All Analyses
- 👥 Users
- 🤖 Agent Performance
- 💰 Cost & Usage
- 🚩 Flagged Reports
- 🔑 API Keys
- ⚙️ Settings

OVERVIEW TAB (default):
Top row KPI cards:
[Total Analyses: 1,247] [Deepfakes: 451 (36%)] [Authentic: 796 (64%)] [Avg Latency: 4.2s] [Cost Today: $4.21] [Active Users: 89]

Charts:
- Analyses per hour (last 24h) — area chart, cyan fill
- Agent performance comparison (bar chart) — Vision vs Metadata vs Context vs Reasoning accuracy
- Cost per analysis trend — target line at BDT 2

ANALYSES TABLE TAB:
Full data table: ID | User | Content Type | Trust Score | Result | All 4 Agent Scores | Duration | Cost (BDT) | Timestamp | Actions (View / Delete / Export PDF)
Search, filter, sort, pagination. Each row expandable to show full agent reasoning.

USERS TAB:
Table: User ID (hashed) | Role | Analyses Run | Plan | Joined | Last Active | Actions
Roles: citizen / journalist / admin / api-user

AGENT PERFORMANCE TAB:
4 cards (one per agent) with: accuracy %, avg latency, error rate, last 100 runs chart

FLAGGED REPORTS TAB:
Reports needing human review (Trust Score < 20 on public figures). Queue with: content preview, agent scores, "Confirm Deepfake" / "Mark as Authentic" / "Escalate" buttons

API KEYS TAB:
Generate/revoke API keys. Per-key usage stats. Rate limit settings.

════════════════════════════
PAGE 5: TECHNICAL DOCUMENTATION (/docs)
════════════════════════════
LAYOUT: Full-width header, then a horizontal scrollable tab bar with 10 buttons, then content area below.

HEADER:
Title: "Technical Documentation"
Subtitle: "VerifAI — Bangla-First Deepfake Detection Infrastructure"
Badges: [v1.0.0] [BuildFest 2026] [Track 5: InfoTech] [Open Methodology]

TAB BAR (horizontal, pill-style tabs, scrollable):
[📑 Presentation] [📋 PRD] [🏗️ Architecture] [🗄️ Database] [🔌 APIs] [🌊 Data Flow] [🔐 Auth & RBAC] [⚡ Edge Functions] [🛣️ Routes] [🛠️ Tech Stack] [🗺️ Roadmap]

--- TAB: PRESENTATION ---
Slide deck viewer — 8 slide cards in a 2-column grid, each a dark card with slide number and title:
Slide 1: "The Problem — 60M Users, Zero Protection"
Slide 2: "Meet VerifAI — Bangla-First Detection"
Slide 3: "Live Demo — Trust Score in Action"
Slide 4: "4-Agent AI Architecture"
Slide 5: "Data Strategy & Knowledge Graph"
Slide 6: "Ethical Safeguards & Privacy"
Slide 7: "KPIs & Accuracy Targets"
Slide 8: "Roadmap — Build Locally, Lead Globally"
Each card has a "Full Screen" icon. Add a "Download PDF Deck" button at top.

--- TAB: PRD ---
Product Requirements Document rendered as structured sections:
## Problem Statement | ## Target Users (table) | ## Core Features (priority table: P0/P1/P2) | ## Success Metrics | ## Out of Scope
Use real content from the architecture. Show as readable prose + tables. Cyan section headers.

--- TAB: ARCHITECTURE ---
System Architecture diagram rendered as a vertical stack of layered boxes (CSS, not image):
[User Interaction Layer — Lovable + React] 
↓ 
[Application Logic Layer — Supabase Edge Functions]
↓
[AI Intelligence Layer — 4 Multi-Agents via MCP]
  ├── Vision Agent (EfficientNet-B4)
  ├── Metadata Agent (EXIF + C2PA + SynthID)
  ├── Context Agent (PGVector + Neo4j RAG)
  └── Fusion Agent → Trust Score
↓
[Knowledge Retrieval Layer — PGVector + Neo4j]
↓
[Data Infrastructure — Supabase Postgres + Cloudflare R2]
↓
[Automation Layer — Firecrawl + n8n + Telegram Bot]
↓
[Deployment — Vercel + Supabase + Cloudflare]
Each layer is a glassmorphism card with cyan border-left accent.

--- TAB: DATABASE ---
Show schema as styled tables:
Table: analyses — id, user_id, content_url, trust_score, vision_score, metadata_score, context_score, bangla_explanation, en_explanation, created_at, auto_delete_at, status
Table: users — id, email, role, plan, created_at, analyses_count
Table: sources — id, domain, credibility_score, known_campaigns, last_checked
Table: deepfake_embeddings — id, content_hash, embedding (vector 1536), category, verified_at
Table: audit_logs — id, user_id_hash, action, analysis_id, timestamp
Add: "RLS enabled on all tables" badge. "pgvector extension: enabled" badge.

--- TAB: APIS ---
REST API reference rendered as code blocks with method badges:
POST /api/analyze — Upload content for analysis (show request + response JSON)
GET /api/analysis/{id} — Get analysis result
GET /api/feed — Public deepfake feed (paginated)
POST /api/watchlist — Add journalist watchlist keyword
GET /api/stats — Platform statistics
POST /api/report — Report a deepfake to authorities

Each endpoint: method badge (green POST / blue GET), endpoint path, description, request body (JSON code block), response example (JSON code block).
Add: "API Playground" button that opens a modal with a live API tester.

--- TAB: DATA FLOW ---
Render as a horizontal flowchart using CSS boxes and arrows:
User Upload → [File Validation + Virus Scan] → [Cloudflare R2 (temp)] → [Edge Function Orchestrator] → [4 Agents in parallel] → [Fusion: Weighted Score] → [LLM: Bangla Explanation] → [Store to Postgres] → [Return Result] → [Auto-delete R2 in 24h]
Each step: dark card with icon and label. Arrows between. Color code: cyan for data, violet for AI processing, red for deletion.

--- TAB: AUTH & RBAC ---
Auth flow diagram (CSS):
[User] → [Supabase GoTrue] → [JWT Token] → [Edge Function validates] → [RLS Policy checks role] → [Data returned]

Roles table:
| Role | Permissions |
|---|---|
| citizen | Upload, view own analyses |
| journalist | Bulk API, watchlist, PDF export |
| admin | All + user management, model config |
| api_user | API key auth, rate limited |

RLS policy examples shown as SQL code blocks.

--- TAB: EDGE FUNCTIONS ---
List all Supabase Edge Functions as cards:
1. analyze-content — Orchestrates 4-agent pipeline. Trigger: POST /api/analyze
2. auto-delete-media — Deletes R2 objects after 24h. Trigger: Cron (hourly)
3. embed-content — Generates and stores PGVector embeddings. Trigger: After analysis insert
4. watchlist-notify — Checks new deepfakes against journalist watchlists. Trigger: DB webhook
5. export-pdf-report — Generates legal evidence PDF. Trigger: POST /api/export
6. api-key-auth — Validates API keys for external callers. Trigger: All /api/* routes
Each card: function name, trigger type, description, estimated runtime.

--- TAB: ROUTES ---
Full route table rendered as a styled table:
| Route | Type | Auth | Description |
| / | Public | None | Landing page |
| /detect | Public | Optional | Detection tool |
| /dashboard | Public | None | Live threat feed |
| /admin | Private | Admin only | Admin dashboard |
| /docs | Public | None | This page |
| /laws | Public | None | Cyber laws by country |
| /help | Public | None | Support + crisis hotlines |
| /login | Public | None | Auth |
| /signup | Public | None | Register |
| /api/analyze | API | JWT or API Key | Submit analysis |
| /api/feed | API | None | Public deepfake feed |
| /api/report | API | JWT | Report content |

--- TAB: TECH STACK ---
Render as categorized cards (3-column grid):
[Frontend: Lovable, React, Vite, TailwindCSS, Recharts, D3.js]
[AI/LLM: Claude 3.5 Sonnet, Gemini 2.0, Ollama/Llama 3.1]
[Vision ML: EfficientNet-B4, Xception, HuggingFace ViT]
[Backend: Supabase, PostgreSQL, Supabase Edge Functions]
[Vector DB: pgvector (inside Supabase)]
[Graph DB: Neo4j AuraDB]
[Object Storage: Cloudflare R2]
[Cache: Upstash Redis]
[Scraping: Firecrawl, Playwright, yt-dlp]
[Orchestration: MCP (Model Context Protocol), n8n]
[Deployment: Vercel, Cloudflare CDN]
[Observability: Grafana, Prometheus, OpenTelemetry]
Each category: glassmorphism card, cyan category header, tags for each tool (pill badges, dark bg with cyan border).
Show: "92% Open Source" progress bar at top.

--- TAB: ROADMAP ---
Horizontal timeline (4 phases):
Phase 1 (BuildFest 2026 — NOW): Web MVP · 4-agent pipeline · Bangla + English · Public dashboard · ≥85% accuracy [STATUS: IN PROGRESS — cyan badge]
Phase 2 (Q3 2026): Public REST API · Newsroom dashboard · Telegram bot · Bulk URL verification [STATUS: PLANNED — violet badge]
Phase 3 (Q4 2026): Browser extension · Mobile app (React Native) · Offline mode (Ollama) · Watchlist alerts [STATUS: PLANNED]
Phase 4 (2027): Hindi + Urdu + Tamil · South Asia expansion · Government partnerships · Open-source model release [STATUS: FUTURE — muted badge]
Each phase: large card with phase number, timeline, features list with checkboxes, status badge.

════════════════════════════
PAGE 6: CYBER LAWS (/laws)
════════════════════════════
Country tabs: 🇧🇩 Bangladesh · 🇺🇸 USA · 🇬🇧 UK · 🇮🇳 India
Each: Law name, year, description, penalties, "File Complaint →" external button (cyan outline)
Bangladesh tab: Digital Security Act 2018, Personal Data Protection Act 2023, Pornography Control Act 2012
Crisis banner at top: "Victim of deepfake harassment? → /help"

════════════════════════════
PAGE 7: HELP & SUPPORT (/help)
════════════════════════════
Step guide: "I found a deepfake of me — what do I do?"
5 steps with numbered circles:
1. 🔍 Analyze it on VerifAI — get your evidence report
2. 📸 Screenshot everything — URLs, accounts, timestamps
3. 📄 Download the PDF legal report from VerifAI
4. 🚔 File a complaint (links to BD Cyber Crime Unit, National Emergency Service 999)
5. 💬 Reach out to support organizations

Crisis hotlines card (red border):
🇧🇩 Women Helpline: 109 | Emergency: 999 | Cyber Crime Unit: 02-9512382
Mental health note: "You are not alone. Deepfake abuse is a crime, not your fault."

FAQ accordion (5 questions about how VerifAI works, privacy, accuracy)

════════════════════════════
AUTH PAGES (/login, /signup)
════════════════════════════
Centered dark card, 480px wide, full-height page with grid background
VerifAI logo at top of card
Email + password fields (cyan focus ring, dark background)
Login: [Login with Email] + [Continue with Google] (OAuth)
Signup: adds "Role" dropdown: Citizen / Journalist / Researcher / Organization
"Powered by Supabase Auth" badge at bottom of card
Link between login/signup pages

════════════════════════════
GLOBAL REQUIREMENTS
════════════════════════════
- All pages: dark, consistent color system, glassmorphism cards
- Mobile responsive (hamburger nav on mobile)
- Bangla/English toggle persists across pages (localStorage)
- Smooth page transitions
- Loading skeletons on data tables
- Toast notifications for actions (copy, download, etc.)
- No lorem ipsum anywhere — all content is deepfake/Bangladesh context-specific
- Console.log removed in production
- All buttons have hover states (slight glow/lift)
- Cyan glow on primary CTA buttons (box-shadow: 0 0 20px rgba(0,229,255,0.3))

This project was built with [Lovable](https://lovable.dev).

**Live app**: https://verifaibd.lovable.app

## Build with Lovable

Continue developing this project in the [Lovable editor](https://lovable.dev/projects/8ef053f4-5cfc-4ec9-bf2e-d17f42cd09de).

- **Ship faster**: describe what you want to build and Lovable handles the code.
- **Stay in sync**: every change made in Lovable is committed straight to this repository.
- **Full ownership**: this code is yours. Push to `main` on GitHub and your changes sync back into Lovable, ready for your next prompt.

## Development

Prefer working locally? You need Node.js and npm — [install with nvm](https://github.com/nvm-sh/nvm#installing-and-updating).

```sh
git clone <this-repository-url>
cd <repository-name>
npm i
npm run dev
```
