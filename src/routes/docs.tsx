import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { Eye, EyeOff, Search, ChevronRight } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import {
  fetchDocsConfig, fetchTeam, fetchSections, isDocsAvailable,
  type DocsConfig, type TeamMember, type DocsSection,
} from "@/lib/docsConfig";
import { TeamGrid } from "@/components/docs/TeamGrid";
import { DocsUnavailable } from "@/components/docs/Unavailable";

export const Route = createFileRoute("/docs")({
  head: () => ({ meta: [
    { title: "VerifAI — Pitch Deck & Technical Documentation" },
    { name: "description", content: "Live YC-style pitch deck and technical whitepaper for the VerifAI deepfake detection platform." },
  ]}),
  component: DocsPage,
});

type Section = { key: string; title: string; group: "pitch" | "tech"; defaultBody: string };

const SECTIONS: Section[] = [
  // Pitch deck
  { key: "problem", title: "Problem", group: "pitch", defaultBody: "Deepfakes are weaponized against Bangladeshi citizens, journalists, and elections. Existing tools are English-only, paid, and biased against South Asian faces — leaving 170M people defenseless." },
  { key: "solution", title: "Solution", group: "pitch", defaultBody: "VerifAI is a Bangla-first deepfake detection platform. Upload a video, get a calibrated trust score in seconds, with honest model signals and shareable evidence — free, citizen-grade, and built for newsrooms." },
  { key: "why-now", title: "Why Now", group: "pitch", defaultBody: "2026 is an election year across South Asia. Generative video tools (Sora, Veo, Runway) are mainstream. Bangla-language deepfakes have already targeted public figures. Detection must ship now." },
  { key: "demo", title: "Product Demo", group: "pitch", defaultBody: "Live demo: upload an MP4/MOV on `/detect`. We return a 0–100 trust score, fake probability, vision-artifact score, and a permalink that judges/editors can re-open without re-running the model." },
  { key: "market", title: "Market Opportunity", group: "pitch", defaultBody: "TAM: 800M+ Bangla speakers globally. SAM: 4,000+ newsrooms and fact-check desks in South Asia. SOM: BD-based journalists, election commissions, law enforcement (~50 anchor accounts in Year 1)." },
  { key: "business-model", title: "Business Model", group: "pitch", defaultBody: "Free for citizens. Paid API + bulk newsroom tier ($299–$2,499/mo). Government & election-commission contracts. Optional white-label embed for media platforms." },
  { key: "traction", title: "Traction", group: "pitch", defaultBody: "Working live model on Hugging Face Spaces (EfficientNet-B2, 6ch). Production app on Lovable Cloud. Active permalink + reporting + admin triage. Live metrics surface on the Analytics tab below." },
  { key: "competition", title: "Competition", group: "pitch", defaultBody: "Deepware, Sensity, Reality Defender, Hive — all English-first, US-priced, closed methodology. None are calibrated for Bangla speakers, South Asian faces, or free citizen access." },
  { key: "advantage", title: "Unique Advantage", group: "pitch", defaultBody: "(1) Bangla-first verdicts and explanations. (2) Honest 2-signal UI — we never fabricate sub-scores. (3) Open methodology + shareable permalinks. (4) Built on a calibrated 6-channel EfficientNet trained on South-Asian-inclusive data." },
  { key: "gtm", title: "Go-To-Market", group: "pitch", defaultBody: "Phase 1: BD newsrooms & fact-check desks (Rumor Scanner, BoomBD, AFP). Phase 2: Election Commission + law enforcement. Phase 3: regional expansion (India, Pakistan), platform embeds." },
  { key: "team", title: "Team", group: "pitch", defaultBody: "" },
  { key: "vision", title: "Vision", group: "pitch", defaultBody: "An internet where every Bangla speaker can verify any video in one tap. Trust infrastructure for the next billion users." },
  // Technical
  { key: "overview", title: "Product Overview", group: "tech", defaultBody: "VerifAI ingests user-uploaded video (MP4/MOV/WebM/AVI, ≤200MB), proxies to a Hugging Face Space running EfficientNet-B2 (6-channel), and returns a calibrated trust score + honest signals (vision artifact score, model confidence). Results persist to Supabase for permalink rehydration." },
  { key: "features", title: "Feature Matrix", group: "tech", defaultBody: "" }, // live
  { key: "architecture", title: "Architecture", group: "tech", defaultBody: "" }, // mermaid
  { key: "dataflow", title: "Data Flow", group: "tech", defaultBody: "" }, // mermaid
  { key: "stack", title: "Technology Stack", group: "tech", defaultBody: "**Frontend:** React 19, TanStack Start/Router, Vite 7, Tailwind v4, shadcn/ui.\n**Backend:** TanStack server functions on Cloudflare Workers (workerd) + Lovable Cloud (Supabase).\n**Database:** Postgres (Supabase) with RLS, pgvector available.\n**AI:** EfficientNet-B2 (6-channel) on Hugging Face Spaces via Gradio 4.\n**Infra:** Lovable hosting, Cloudflare Workers, Supabase Storage." },
  { key: "api-docs", title: "API Documentation", group: "tech", defaultBody: "**Internal:** `POST /api/analyze-image` — multipart `file`, returns `{trust_score, fake_probability, confidence, verdict, verdict_bn, id, …}`.\n**Public:** Permalink `/detect?a=<id>` rehydrates a saved analysis from DB without re-running the model.\n**Embed:** `/embed/<id>` returns an iframe-friendly badge.\n**Auth:** Supabase session JWT for admin endpoints; public endpoints rate-limited." },
  { key: "data-layer", title: "Data Layer", group: "tech", defaultBody: "**Sources:** user-uploaded video only. No scraping, no third-party feeds.\n**Storage:** Supabase Postgres (analyses, analysis_reports, presentations, team_members, docs_config, docs_sections); Supabase Storage buckets `uploads`, `presentations`, `team-avatars`.\n**Retention:** analyses expire after 24h by default (`expires_at`); reports & admin records retained until manually purged.\n**Privacy:** no PII stored beyond email; uploads are user-initiated." },
  { key: "ai-layer", title: "AI Layer", group: "tech", defaultBody: "**Model:** EfficientNet-B2 (6-channel) trained on public deepfake datasets including South-Asian-inclusive samples.\n**Calibration:** `calibrateScore()` widens the score band near the 50% boundary to surface uncertainty rather than coin-flip outputs.\n**Honest signals only:** we surface 2 derived signals (Facial Artifact Score, Model Confidence). Metadata/Context are roadmap and shown as greyed placeholders.\n**No LLM, no RAG, no agents** — VerifAI is a vision classifier, not a retrieval system." },
  { key: "roadmap", title: "Product Roadmap", group: "tech", defaultBody: "**Short term:** audio sync detection, frame-level heatmaps, mobile PWA.\n**Mid term:** metadata forensics (EXIF/C2PA), source-credibility scoring, newsroom CSV export.\n**Long term:** real-time stream detection, multi-modal context (image + caption + source), regional language expansion." },
  { key: "performance", title: "Performance & Scalability", group: "tech", defaultBody: "Median analysis latency: ~3–6s (HF Space warm). Cold start: 30–60s. Edge functions stateless on Cloudflare Workers. Bottleneck: HF inference queue; mitigated via 503 → user-facing 'waking up' state. Permalink rehydrate bypasses HF entirely (DB-only)." },
  { key: "security", title: "Security", group: "tech", defaultBody: "**Auth:** Supabase Auth (email + password, Google OAuth optional).\n**RBAC:** `is_admin()` security-definer function gates all admin tables.\n**RLS:** enabled on every public-schema table; users only read their own analyses + anonymous submissions.\n**Storage:** signed URLs for uploads bucket; public read for presentations and team avatars only.\n**No service-role key in client.**" },
  { key: "analytics", title: "Analytics & KPIs", group: "tech", defaultBody: "" }, // live
  { key: "changelog", title: "Changelog", group: "tech", defaultBody: "**v1.0.0** — Initial release: detect, history, admin, reporting, permalink rehydrate, scheduled docs.\n**v0.9** — Honest 2-signal scoring UI replaced fabricated sub-scores.\n**v0.8** — Pivoted from edge functions to TanStack server functions." },
];

function DocsPage() {
  const [cfg, setCfg] = useState<DocsConfig | null>(null);
  const [team, setTeam] = useState<TeamMember[]>([]);
  const [sectionOverrides, setSectionOverrides] = useState<Record<string, DocsSection>>({});
  const [isAdmin, setIsAdmin] = useState(false);
  const [loading, setLoading] = useState(true);
  const [active, setActive] = useState(SECTIONS[0].key);
  const [query, setQuery] = useState("");

  useEffect(() => {
    (async () => {
      const [c, t, s] = await Promise.all([fetchDocsConfig(), fetchTeam(), fetchSections()]);
      setCfg(c); setTeam(t); setSectionOverrides(s);
      const { data: { user } } = await supabase.auth.getUser();
      if (user) {
        const { data: prof } = await supabase.from("profiles").select("is_admin,role").eq("id", user.id).maybeSingle();
        setIsAdmin(!!(prof?.is_admin || prof?.role === "admin"));
      }
      setLoading(false);
    })();
  }, []);

  const available = useMemo(() => isDocsAvailable(cfg), [cfg]);
  const filtered = useMemo(() => {
    if (!query.trim()) return SECTIONS;
    const q = query.toLowerCase();
    return SECTIONS.filter((s) => s.title.toLowerCase().includes(q) || (sectionOverrides[s.key]?.body_md ?? s.defaultBody).toLowerCase().includes(q));
  }, [query, sectionOverrides]);

  if (loading) return <div className="mx-auto max-w-7xl px-4 py-20 text-center text-muted-foreground">Loading documentation…</div>;
  if (!available && !isAdmin) return <DocsUnavailable cfg={cfg} />;

  const pitch = filtered.filter((s) => s.group === "pitch");
  const tech = filtered.filter((s) => s.group === "tech");
  const activeSection = SECTIONS.find((s) => s.key === active) ?? SECTIONS[0];
  const body = sectionOverrides[activeSection.key]?.body_md || activeSection.defaultBody;

  return (
    <div className="mx-auto max-w-7xl px-4 sm:px-6 py-6 md:py-10">
      {!available && isAdmin && (
        <div className="mb-4 flex items-center gap-2 px-4 py-2 rounded-lg border border-yellow-500/40 bg-yellow-500/5 text-yellow-400 text-sm">
          <EyeOff className="h-4 w-4" /> Preview mode — currently hidden from public visitors.
        </div>
      )}

      <header className="mb-6">
        <h1 className="font-display text-3xl sm:text-4xl font-bold">VerifAI — Live Documentation</h1>
        <p className="mt-2 text-muted-foreground">Pitch deck · Technical whitepaper · Live system view</p>
        <div className="mt-4 flex flex-wrap gap-2">
          {["v1.0.0", "BuildFest 2026", "Open Methodology", available ? "🟢 Public" : "🟡 Admin preview"].map((b) => (
            <span key={b} className="text-xs px-2 py-1 rounded-full border border-cyan/40 text-cyan bg-cyan/5 font-mono">{b}</span>
          ))}
        </div>
      </header>

      <div className="grid lg:grid-cols-[260px_1fr] gap-6">
        {/* Sidebar */}
        <aside className="lg:sticky lg:top-20 lg:self-start lg:max-h-[calc(100vh-6rem)] lg:overflow-y-auto scrollbar-cyan">
          <div className="relative mb-3">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <input
              value={query} onChange={(e) => setQuery(e.target.value)}
              placeholder="Search docs…"
              className="w-full pl-9 pr-3 py-2 text-sm rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)] focus:border-cyan focus:outline-none"
            />
          </div>
          <NavGroup label="📑 Pitch Deck" items={pitch} active={active} setActive={setActive} />
          <NavGroup label="🔧 Technical" items={tech} active={active} setActive={setActive} />
        </aside>

        {/* Content */}
        <main className="min-w-0">
          <SectionView section={activeSection} body={body} team={team} />
        </main>
      </div>
    </div>
  );
}

function NavGroup({ label, items, active, setActive }: { label: string; items: Section[]; active: string; setActive: (k: string) => void }) {
  if (items.length === 0) return null;
  return (
    <div className="mb-4">
      <div className="text-xs uppercase tracking-widest text-muted-foreground px-2 py-1.5">{label}</div>
      <ul className="space-y-0.5">
        {items.map((s) => (
          <li key={s.key}>
            <button
              onClick={() => { setActive(s.key); if (typeof window !== "undefined") window.scrollTo({ top: 0, behavior: "smooth" }); }}
              className={`w-full text-left px-3 py-1.5 rounded-md text-sm flex items-center gap-2 transition ${active === s.key ? "bg-cyan/15 text-cyan border border-cyan/30" : "text-muted-foreground hover:bg-cyan/5 hover:text-foreground"}`}
            >
              <ChevronRight className="h-3 w-3 shrink-0" />
              <span className="truncate">{s.title}</span>
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}

function SectionView({ section, body, team }: { section: Section; body: string; team: TeamMember[] }) {
  return (
    <article className="glass rounded-2xl p-6 sm:p-8">
      <h2 className="font-display text-2xl sm:text-3xl font-bold text-cyan mb-5">{section.title}</h2>
      {section.key === "team" && <TeamGrid members={team} />}
      {section.key === "features" && <FeatureMatrixLive />}
      {section.key === "architecture" && <ArchitectureDiagram />}
      {section.key === "dataflow" && <DataFlowDiagram />}
      {section.key === "analytics" && <LiveAnalytics />}
      {body && <Markdown text={body} />}
    </article>
  );
}

function Markdown({ text }: { text: string }) {
  // Minimal markdown: paragraphs, **bold**, `code`, line breaks.
  const html = text
    .replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;")
    .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, '<code class="px-1.5 py-0.5 rounded bg-cyan/10 text-cyan text-[0.9em] font-mono">$1</code>')
    .split(/\n\n+/).map((p) => `<p class="mb-4 leading-relaxed text-foreground/90">${p.replace(/\n/g, "<br/>")}</p>`).join("");
  return <div className="prose-cyan max-w-none mt-4" dangerouslySetInnerHTML={{ __html: html }} />;
}

function FeatureMatrixLive() {
  const [counts, setCounts] = useState({ analyses: 0, reports: 0, presentations: 0, team: 0 });
  useEffect(() => {
    (async () => {
      const [a, r, p, t] = await Promise.all([
        supabase.from("analyses").select("id", { count: "exact", head: true }),
        supabase.from("analysis_reports").select("id", { count: "exact", head: true }),
        supabase.from("presentations").select("id", { count: "exact", head: true }),
        supabase.from("team_members").select("id", { count: "exact", head: true }).eq("is_active", true),
      ]);
      setCounts({ analyses: a.count ?? 0, reports: r.count ?? 0, presentations: p.count ?? 0, team: t.count ?? 0 });
    })();
  }, []);
  const rows: Array<[string, string, string, number?]> = [
    ["Deepfake video detection", "Live", "EfficientNet-B2 (6ch) via HF Spaces", counts.analyses],
    ["Permalink rehydrate", "Live", "/detect?a=<id> — no model re-run", counts.analyses],
    ["User reporting & admin triage", "Live", "analysis_reports table", counts.reports],
    ["PPTX + PDF presentation viewer", "Live", "Supabase Storage", counts.presentations],
    ["Team & docs CMS", "Live", "Admin-editable", counts.team],
    ["Audio-sync detection", "Roadmap", "Q3 2026", undefined],
    ["Frame-level heatmaps", "Roadmap", "Q4 2026", undefined],
    ["Metadata forensics (C2PA/EXIF)", "Planned", "2027", undefined],
  ];
  return (
    <div className="mt-4 overflow-x-auto">
      <table className="w-full text-sm">
        <thead className="text-left text-xs uppercase tracking-wider text-muted-foreground border-b border-[color:var(--border)]">
          <tr><th className="py-2 pr-4">Feature</th><th className="pr-4">Status</th><th className="pr-4">Notes</th><th>Live count</th></tr>
        </thead>
        <tbody>
          {rows.map(([f, s, n, c]) => (
            <tr key={f} className="border-b border-[color:var(--border)]/40">
              <td className="py-2.5 pr-4 font-medium">{f}</td>
              <td className="pr-4"><StatusPill status={s} /></td>
              <td className="pr-4 text-muted-foreground">{n}</td>
              <td className="font-mono text-cyan">{c ?? "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function StatusPill({ status }: { status: string }) {
  const cls = status === "Live" ? "bg-green-500/15 text-green-400 border-green-500/30"
    : status === "Roadmap" ? "bg-yellow-500/10 text-yellow-400 border-yellow-500/30"
    : "bg-muted-foreground/10 text-muted-foreground border-muted-foreground/20";
  return <span className={`inline-block text-xs px-2 py-0.5 rounded-full border ${cls}`}>{status}</span>;
}

function ArchitectureDiagram() {
  return (
    <pre className="mt-4 p-4 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)] text-xs font-mono overflow-x-auto leading-relaxed">
{`┌────────────────┐    HTTPS     ┌────────────────────────┐
│  React 19 UI   │ ───────────▶ │ TanStack server route  │
│  (Vite + TSR)  │              │  /api/analyze-image    │
└────────┬───────┘              └─────────┬──────────────┘
         │                                │ Gradio 4 queue
         │                                ▼
         │                      ┌──────────────────────┐
         │                      │ Hugging Face Space   │
         │                      │ EfficientNet-B2 (6c) │
         │                      └─────────┬────────────┘
         │                                │ score + verdict
         ▼                                ▼
┌──────────────────────────────────────────────────────┐
│           Supabase (Lovable Cloud)                    │
│  analyses · reports · team · docs · presentations     │
│  Postgres + RLS  ·  Storage  ·  Auth                  │
└──────────────────────────────────────────────────────┘`}
    </pre>
  );
}

function DataFlowDiagram() {
  return (
    <pre className="mt-4 p-4 rounded-lg bg-[color:var(--bg-surface)] border border-[color:var(--border)] text-xs font-mono overflow-x-auto leading-relaxed">
{`User video ──▶ Upload (≤200MB)
            │
            ▼
   /api/analyze-image  ─▶  HF Space (6ch CNN)  ─▶  raw score
            │                                            │
            │   calibrateScore() widens the 45–65 band  ◀┘
            ▼
   Persist to analyses table  ─▶  return {id, score, verdict}
            │
            ├─▶ UI renders honest 2-signal cards
            ├─▶ Permalink /detect?a=<id> (DB rehydrate)
            └─▶ User reports → analysis_reports → admin triage`}
    </pre>
  );
}

function LiveAnalytics() {
  const [stats, setStats] = useState<{ total: number; fakeFlagged: number; openReports: number } | null>(null);
  useEffect(() => {
    (async () => {
      const [tot, fake, rep] = await Promise.all([
        supabase.from("analyses").select("id", { count: "exact", head: true }),
        supabase.from("analyses").select("id", { count: "exact", head: true }).lte("trust_score", 30),
        supabase.from("analysis_reports").select("id", { count: "exact", head: true }).eq("status", "open"),
      ]);
      setStats({ total: tot.count ?? 0, fakeFlagged: fake.count ?? 0, openReports: rep.count ?? 0 });
    })();
  }, []);
  if (!stats) return <div className="mt-4 text-muted-foreground">Loading live metrics…</div>;
  const pct = stats.total > 0 ? Math.round((stats.fakeFlagged / stats.total) * 100) : 0;
  return (
    <div className="mt-4 grid sm:grid-cols-3 gap-4">
      <Stat label="Total analyses" value={stats.total} />
      <Stat label="Flagged as likely fake" value={`${stats.fakeFlagged} (${pct}%)`} />
      <Stat label="Open reports" value={stats.openReports} />
    </div>
  );
}

function Stat({ label, value }: { label: string; value: number | string }) {
  return (
    <div className="rounded-xl p-4 border border-cyan/20 bg-cyan/5">
      <div className="text-xs uppercase tracking-widest text-muted-foreground">{label}</div>
      <div className="mt-1 font-display text-2xl font-bold text-cyan">{value}</div>
    </div>
  );
}
