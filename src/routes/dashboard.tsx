import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useMemo, useState } from "react";
import { LineChart, Line, PieChart, Pie, Cell, XAxis, YAxis, Tooltip, ResponsiveContainer, Legend } from "recharts";
import { Search } from "lucide-react";
import { trendingDeepfakes, dailyDetections } from "@/lib/mockData";
import { useLang } from "@/lib/i18n";
import { NewsFeed } from "@/components/dashboard/NewsFeed";

export const Route = createFileRoute("/dashboard")({
  head: () => ({ meta: [
    { title: "Live Threat Dashboard — VerifAI" },
    { name: "description", content: "Real-time deepfake detection data for Bangladesh and South Asia." },
    { property: "og:title", content: "VerifAI Live Threat Dashboard" },
    { property: "og:description", content: "Trending deepfakes, category breakdown, and source credibility graph." },
  ]}),
  component: Dashboard,
});

const TICKER_TEXT = "🔴 LIVE: Biden voice clone NH robocalls  |  Taylor Swift deepfake floods X  |  HK worker loses $25M in AI call scam  |  South Korea deepfake Telegram crisis  |  Bangladesh MP video confirmed fake  |  Zelensky fake surrender video  |  🔴 LIVE";

const CATEGORY_PIE = [
  { name: "Political", value: 34, color: "#FF3860" },
  { name: "Harassment/NCII", value: 28, color: "#FF6B35" },
  { name: "Commercial Fraud", value: 22, color: "#FFB800" },
  { name: "Unclassified", value: 16, color: "#8B949E" },
];

const INITIAL_ACTIVITY = [
  { id: "VAI-2026-0851", icon: "🔴", type: "Political video", pct: 94, loc: "Dhaka", t: "2 min ago" },
  { id: "VAI-2026-0850", icon: "🟡", type: "Commercial image", pct: 67, loc: "Chittagong", t: "4 min ago" },
  { id: "VAI-2026-0849", icon: "🔴", type: "Voice clone audio", pct: 91, loc: "Sylhet", t: "7 min ago" },
  { id: "VAI-2026-0848", icon: "🟢", type: "News clip", pct: 12, loc: "Rajshahi", t: "11 min ago" },
  { id: "VAI-2026-0847", icon: "🔴", type: "NCII image", pct: 98, loc: "Dhaka", t: "14 min ago" },
  { id: "VAI-2026-0846", icon: "🟡", type: "Sports clip", pct: 54, loc: "Khulna", t: "19 min ago" },
  { id: "VAI-2026-0845", icon: "🔴", type: "Political speech", pct: 87, loc: "Dhaka", t: "23 min ago" },
  { id: "VAI-2026-0844", icon: "🟢", type: "Press briefing", pct: 8, loc: "Dhaka", t: "31 min ago" },
];

const INCIDENT_DOTS = [
  { name: "Bangladesh", code: "BD", count: 89, lat: 23.8, lng: 90.4 },
  { name: "USA", code: "US", count: 412, lat: 37.1, lng: -95.7 },
  { name: "South Korea", code: "KR", count: 178, lat: 37.5, lng: 127.0 },
  { name: "India", code: "IN", count: 234, lat: 20.5, lng: 78.9 },
  { name: "UK", code: "UK", count: 97, lat: 55.3, lng: -3.4 },
  { name: "Germany", code: "DE", count: 63, lat: 51.1, lng: 10.4 },
];

function Dashboard() {
  const { lang } = useLang();
  const [q, setQ] = useState("");
  const [cat, setCat] = useState<string>("All");
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 30_000);
    return () => clearInterval(id);
  }, []);
  const rows = useMemo(() => trendingDeepfakes.filter(r =>
    (cat === "All" || r.category === cat) &&
    (q === "" || (lang === "bn" ? r.titleBn : r.title).toLowerCase().includes(q.toLowerCase()) || r.source.includes(q))
  ), [q, cat, lang]);

  return (
    <>
      {/* News ticker */}
      <div className="w-full overflow-hidden border-y border-cyan/30 py-2" style={{ background: "#0A192F" }}>
        <div className="whitespace-nowrap animate-scroll-x text-cyan text-sm font-mono">{TICKER_TEXT}</div>
      </div>

      <div className="mx-auto max-w-7xl px-4 sm:px-6 py-10">
        <div className="mb-8">
          <h1 className="font-display text-3xl sm:text-4xl font-bold flex items-center gap-3">
            <span className="inline-flex items-center gap-1.5 text-[11px] uppercase font-mono tracking-widest text-safe border border-safe/40 rounded-full px-2.5 py-1">
              <span className="h-2 w-2 rounded-full bg-safe animate-pulse-green" /> Live
            </span>
            Live Threat Intelligence Dashboard
          </h1>
          <p className="text-sm text-muted-foreground mt-2 font-mono">
            Last refreshed: {now.toLocaleTimeString()} · Auto-updates every 30s
          </p>
        </div>

        {/* Top stats */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-3 mb-8">
          {[
            { n: "247", l: "Analyzed Today", icon: "📊", c: "text-cyan" },
            { n: "89", l: "Deepfakes Detected", icon: "🔴", c: "text-danger" },
            { n: "95%", l: "Model Accuracy", icon: "🎯", c: "text-warning" },
            { n: "~6–60s", l: "Time to Verdict", icon: "⚡", c: "text-cyan" },
            { n: "৳0.50 / $0.004", l: "Avg Cost / Scan", icon: "💰", c: "text-safe" },
          ].map((s) => (
            <div key={s.l} className="glass rounded-xl p-4">
              <div className="text-lg">{s.icon}</div>
              <div className={`font-display text-xl font-bold ${s.c}`}>{s.n}</div>
              <div className="text-[11px] uppercase tracking-widest text-muted-foreground">{s.l}</div>
            </div>
          ))}
        </div>
        <div className="-mt-6 mb-6 text-[10px] text-muted-foreground">† Demo data — live metrics coming with public API</div>

        {/* Charts row */}
        <div className="grid lg:grid-cols-2 gap-4 mb-8">
          <div className="glass rounded-xl p-5">
            <h3 className="font-display font-semibold mb-3">Deepfakes Detected Per Day (Last 30 Days)</h3>
            <ResponsiveContainer width="100%" height={260}>
              <LineChart data={dailyDetections} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <XAxis dataKey="day" tick={{ fill: "#8899BB", fontSize: 10 }} interval={4} />
                <YAxis tick={{ fill: "#8899BB", fontSize: 10 }} />
                <Tooltip contentStyle={{ background: "#0A192F", border: "1px solid #00D4FF", borderRadius: 8, color: "#F0F4FF" }} />
                <Line type="monotone" dataKey="detected" stroke="#00D4FF" strokeWidth={2.5} dot={false} activeDot={{ r: 5, fill: "#00D4FF" }} />
              </LineChart>
            </ResponsiveContainer>
          </div>
          <div className="glass rounded-xl p-5">
            <h3 className="font-display font-semibold mb-3">Category Breakdown</h3>
            <ResponsiveContainer width="100%" height={260}>
              <PieChart>
                <Pie data={CATEGORY_PIE} dataKey="value" nameKey="name" innerRadius={60} outerRadius={95} paddingAngle={2}>
                  {CATEGORY_PIE.map((e) => <Cell key={e.name} fill={e.color} stroke="#0A192F" strokeWidth={2} />)}
                </Pie>
                <Tooltip contentStyle={{ background: "#0A192F", border: "1px solid #00D4FF", borderRadius: 8, color: "#F0F4FF" }} formatter={(v: number, n: string) => [`${v}%`, n]} />
                <Legend
                  verticalAlign="bottom"
                  iconType="circle"
                  wrapperStyle={{ fontSize: 11, color: "#F0F4FF" }}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Live Activity ticker */}
        <LiveActivityTicker />

        {/* Trending table */}
        <div className="glass rounded-xl mt-8">
          <div className="p-4 flex flex-wrap items-center gap-3 border-b border-[color:var(--border)]">
            <h3 className="font-display font-semibold mr-auto">Trending Deepfakes</h3>
            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search..." className="bg-[color:var(--bg-surface)] border border-[color:var(--border)] rounded-md pl-8 pr-3 py-2 text-sm focus:border-cyan outline-none" />
            </div>
            <select value={cat} onChange={(e) => setCat(e.target.value)} className="bg-[color:var(--bg-surface)] border border-[color:var(--border)] rounded-md px-3 py-2 text-sm focus:border-cyan outline-none">
              {["All", "Political", "Harassment", "Commercial", "Unknown"].map(c => <option key={c}>{c}</option>)}
            </select>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[color:var(--bg-surface)]/60 text-xs uppercase tracking-widest text-muted-foreground">
                <tr><th className="text-left px-4 py-3">Content</th><th className="text-left px-4 py-3">Category</th><th className="text-left px-4 py-3">Trust</th><th className="text-left px-4 py-3 hidden md:table-cell">Source</th><th className="text-left px-4 py-3 hidden md:table-cell">First Seen</th><th className="text-left px-4 py-3">Status</th></tr>
              </thead>
              <tbody>
                {rows.map(r => (
                  <tr key={r.id} className="border-t border-[color:var(--border)] hover:bg-cyan/5">
                    <td className="px-4 py-3"><div className="flex items-center gap-3"><div className="h-9 w-12 rounded bg-gradient-to-br from-cyan/20 to-violet/20 border border-cyan/30 shrink-0" /><div className="min-w-0"><div className="truncate max-w-[240px]">{lang === "bn" ? r.titleBn : r.title}</div><div className="text-xs text-muted-foreground font-mono">{r.id}</div></div></div></td>
                    <td className="px-4 py-3"><span className="text-xs px-2 py-1 rounded border border-[color:var(--border)]">{r.category}</span></td>
                    <td className="px-4 py-3"><span className={`text-xs font-bold px-2 py-1 rounded ${r.trustScore < 30 ? "bg-danger/15 text-danger" : r.trustScore < 60 ? "bg-warning/15 text-warning" : "bg-safe/15 text-safe"}`}>{r.trustScore}/100</span></td>
                    <td className="px-4 py-3 hidden md:table-cell font-mono text-xs">{r.source}</td>
                    <td className="px-4 py-3 hidden md:table-cell text-muted-foreground">{r.detectedAt}</td>
                    <td className="px-4 py-3"><span className={`text-xs ${r.status === "Authentic" ? "text-safe" : r.status === "Pending Review" ? "text-warning" : "text-danger"}`}>{r.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <NewsFeed />

        {/* Global Threat Map */}
        <GlobalThreatMap />

        {/* Knowledge Graph */}
        <KnowledgeGraph />
      </div>
    </>
  );
}

type ActivityItem = { id: string; icon: string; type: string; pct: number; loc: string; t: string; flash?: boolean };

function LiveActivityTicker() {
  const [items, setItems] = useState<ActivityItem[]>(INITIAL_ACTIVITY);

  // Auto-rotate every 3s (move first to end)
  useEffect(() => {
    const id = setInterval(() => {
      setItems((cur) => {
        if (cur.length < 2) return cur;
        const [first, ...rest] = cur;
        return [...rest, first];
      });
    }, 3000);
    return () => clearInterval(id);
  }, []);

  // Every 45s, prepend a generated new item with flash
  useEffect(() => {
    const id = setInterval(() => {
      const types = ["Political video", "Commercial image", "Voice clone audio", "News clip", "NCII image", "Sports clip"];
      const locs = ["Dhaka", "Chittagong", "Sylhet", "Rajshahi", "Khulna", "Barisal"];
      const pct = Math.floor(Math.random() * 100);
      const icon = pct > 80 ? "🔴" : pct > 40 ? "🟡" : "🟢";
      const seq = Math.floor(852 + Math.random() * 200);
      const newItem: ActivityItem = {
        id: `VAI-2026-${String(seq).padStart(4, "0")}`,
        icon,
        type: types[Math.floor(Math.random() * types.length)],
        pct,
        loc: locs[Math.floor(Math.random() * locs.length)],
        t: "just now",
        flash: true,
      };
      setItems((cur) => [newItem, ...cur].slice(0, 12));
      setTimeout(() => {
        setItems((cur) => cur.map((x) => x.id === newItem.id ? { ...x, flash: false } : x));
      }, 1600);
    }, 45_000);
    return () => clearInterval(id);
  }, []);

  return (
    <div className="glass rounded-xl p-5">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h3 className="font-display font-semibold flex items-center gap-2">
          <span className="inline-block h-2 w-2 rounded-full bg-safe animate-pulse-green" /> Live AI Activity
        </h3>
        <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">auto-refresh · ticker</span>
      </div>
      <ul className="space-y-2 max-h-[420px] overflow-hidden">
        {items.map((it) => (
          <li
            key={it.id}
            className={`flex items-center gap-3 rounded-lg border border-[color:var(--border)] px-3 py-2.5 text-sm transition ${it.flash ? "animate-flash-highlight border-warning/60" : ""}`}
          >
            <span className="text-base">{it.icon}</span>
            <span className="font-mono text-xs text-cyan shrink-0">{it.id}</span>
            <span className="hidden sm:inline text-muted-foreground">·</span>
            <span className="truncate">{it.type}</span>
            <span className="hidden sm:inline text-muted-foreground">·</span>
            <span className={`font-mono ${it.pct > 80 ? "text-danger" : it.pct > 40 ? "text-warning" : "text-safe"}`}>{it.pct}% fake</span>
            <span className="hidden md:inline text-muted-foreground">·</span>
            <span className="hidden md:inline text-muted-foreground">{it.loc}</span>
            <span className="ml-auto text-[11px] font-mono text-muted-foreground">{it.t}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function GlobalThreatMap() {
  // Simple equirectangular projection into a 720x360 viewBox.
  const W = 720, H = 360;
  const project = (lat: number, lng: number) => ({
    x: ((lng + 180) / 360) * W,
    y: ((90 - lat) / 180) * H,
  });
  return (
    <div className="glass rounded-xl p-5 mt-8">
      <h3 className="font-display font-semibold mb-4">🌍 Global Deepfake Incidents — Last 7 Days</h3>
      <div className="relative w-full" style={{ background: "#0A192F", border: "1px solid rgba(0,212,255,0.2)", borderRadius: 12 }}>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto">
          {/* graticule */}
          {Array.from({ length: 7 }).map((_, i) => (
            <line key={`v${i}`} x1={(i + 1) * W / 8} y1="0" x2={(i + 1) * W / 8} y2={H} stroke="rgba(0,212,255,0.06)" strokeWidth="1" />
          ))}
          {Array.from({ length: 5 }).map((_, i) => (
            <line key={`h${i}`} x1="0" y1={(i + 1) * H / 6} x2={W} y2={(i + 1) * H / 6} stroke="rgba(0,212,255,0.06)" strokeWidth="1" />
          ))}
          {/* stylized continent blobs */}
          <g fill="rgba(0,212,255,0.10)" stroke="rgba(0,212,255,0.3)" strokeWidth="0.8">
            {/* North America */}
            <path d="M80,70 q40,-30 110,-20 q40,5 50,40 q-10,40 -30,55 q-30,20 -70,15 q-40,-5 -60,-30 z" />
            {/* South America */}
            <path d="M210,180 q20,-10 35,10 q15,25 5,60 q-10,40 -30,55 q-20,5 -25,-25 q-5,-50 15,-100 z" />
            {/* Europe */}
            <path d="M345,75 q30,-15 60,-5 q25,10 20,35 q-5,20 -35,25 q-30,5 -50,-15 q-15,-20 5,-40 z" />
            {/* Africa */}
            <path d="M360,140 q35,-10 60,10 q20,25 10,75 q-15,55 -40,65 q-25,-5 -35,-40 q-15,-55 5,-110 z" />
            {/* Asia */}
            <path d="M440,60 q70,-20 140,5 q40,15 50,55 q5,40 -25,65 q-50,30 -110,10 q-50,-15 -65,-55 q-10,-40 10,-80 z" />
            {/* Oceania */}
            <path d="M580,220 q25,-5 50,10 q15,15 0,30 q-25,15 -50,5 q-15,-15 0,-45 z" />
          </g>
          {/* Incident dots */}
          {INCIDENT_DOTS.map((d) => {
            const p = project(d.lat, d.lng);
            return (
              <g key={d.code}>
                <circle cx={p.x} cy={p.y} r="9" fill="rgba(255,56,96,0.18)">
                  <animate attributeName="r" values="9;18;9" dur="2s" repeatCount="indefinite" />
                  <animate attributeName="opacity" values="0.6;0;0.6" dur="2s" repeatCount="indefinite" />
                </circle>
                <circle cx={p.x} cy={p.y} r="4.5" fill="#FF3860" stroke="#fff" strokeWidth="0.8">
                  <title>{`${d.name}: ${d.count} incidents`}</title>
                </circle>
                <text x={p.x + 8} y={p.y - 8} fontSize="9" fill="#F0F4FF" fontFamily="JetBrains Mono, monospace">
                  {d.code}: {d.count}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="mt-3 text-xs text-center text-muted-foreground font-mono">67 countries affected · 4,231 incidents this month</p>
    </div>
  );
}

function KnowledgeGraph() {
  // Center claim + 4 sources + 8 evidence nodes
  const W = 800, H = 360;
  const cx = W / 2, cy = H / 2;
  const sources = [
    { label: "BBC", x: 200, y: 110 },
    { label: "Reuters", x: 200, y: 250 },
    { label: "Prothom Alo", x: 600, y: 110 },
    { label: "AP News", x: 600, y: 250 },
  ];
  return (
    <div className="glass rounded-xl p-5 mt-8">
      <h3 className="font-display font-semibold mb-4">Knowledge Graph Preview</h3>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-72">
        {/* edges center -> sources */}
        {sources.map((s, i) => (
          <line key={`c${i}`} x1={cx} y1={cy} x2={s.x} y2={s.y} stroke="rgba(0,212,255,0.4)" strokeWidth="1.2" />
        ))}
        {/* edges source -> evidence */}
        {sources.map((s, i) => {
          const e1 = { x: s.x < cx ? s.x - 110 : s.x + 110, y: s.y - 35 };
          const e2 = { x: s.x < cx ? s.x - 110 : s.x + 110, y: s.y + 35 };
          return (
            <g key={`s${i}`}>
              <line x1={s.x} y1={s.y} x2={e1.x} y2={e1.y} stroke="rgba(0,212,255,0.25)" strokeWidth="1" />
              <line x1={s.x} y1={s.y} x2={e2.x} y2={e2.y} stroke="rgba(0,212,255,0.25)" strokeWidth="1" />
              <g>
                <circle cx={e1.x} cy={e1.y} r="14" fill="rgba(139,148,158,0.15)" stroke="rgba(139,148,158,0.5)" strokeWidth="1" />
                <text x={e1.x} y={e1.y + 3} textAnchor="middle" fontSize="9" fill="#F0F4FF">Video</text>
                <circle cx={e2.x} cy={e2.y} r="14" fill="rgba(139,148,158,0.15)" stroke="rgba(139,148,158,0.5)" strokeWidth="1" />
                <text x={e2.x} y={e2.y + 3} textAnchor="middle" fontSize="9" fill="#F0F4FF">Article</text>
              </g>
            </g>
          );
        })}
        {/* sources */}
        {sources.map((s) => (
          <g key={s.label}>
            <circle cx={s.x} cy={s.y} r="26" fill="#0A192F" stroke="#00D4FF" strokeWidth="1.5" />
            <text x={s.x} y={s.y + 4} textAnchor="middle" fontSize="10" fill="#F0F4FF" fontWeight="600">{s.label}</text>
          </g>
        ))}
        {/* center */}
        <circle cx={cx} cy={cy} r="42" fill="#00D4FF" opacity="0.18" />
        <circle cx={cx} cy={cy} r="34" fill="#00D4FF" opacity="0.35" stroke="#00D4FF" strokeWidth="1.5" />
        <text x={cx} y={cy - 2} textAnchor="middle" fontSize="11" fill="#0A192F" fontWeight="700">VerifAI</text>
        <text x={cx} y={cy + 12} textAnchor="middle" fontSize="11" fill="#0A192F" fontWeight="700">Claim</text>
      </svg>
      <p className="text-xs text-center text-muted-foreground mt-2">Knowledge Graph — source credibility mapping</p>
    </div>
  );
}
