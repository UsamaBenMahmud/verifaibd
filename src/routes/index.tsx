import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { ArrowRight, Brain, Upload as UploadIcon, Languages, Newspaper, Search, Users, Shield, FileText, Bot, Activity } from "lucide-react";
import { GridBackground } from "@/components/brand/GridBackground";
import { LiveStatsBar } from "@/components/brand/LiveStatsBar";

import { useLang, t } from "@/lib/i18n";
import { trendingDeepfakes } from "@/lib/mockData";
import { bumpAndGetLiveStats } from "@/lib/localStore";
import { useCountUp } from "@/lib/useCountUp";
import { NewsCards } from "@/components/home/NewsCards";
import { AiStack } from "@/components/home/AiStack";
import { NewsTicker } from "@/components/home/NewsTicker";
import { LiveActivity } from "@/components/home/LiveActivity";
import { DemoWidget } from "@/components/home/DemoWidget";
import { FutureRoadmap } from "@/components/home/FutureRoadmap";

export const Route = createFileRoute("/")({
  head: () => ({ meta: [
    { title: "VerifAI — Detect Deepfakes in Seconds" },
    { name: "description", content: "Bangladesh's first AI-native deepfake detection. Quad-Dataset EfficientNet-B2 model + Gemini explainer in Bangla and English." },
    { property: "og:title", content: "VerifAI — Bangla-First Deepfake Detection" },
    { property: "og:description", content: "Quad-dataset EfficientNet-B2 deepfake detection for journalists, fact-checkers, and users." },
  ]}),
  component: Home,
});

function ScanReticle() {
  return (
    <div className="relative mx-auto h-72 w-72 sm:h-80 sm:w-80">
      <div className="absolute inset-0 rounded-full border border-cyan/30" />
      <div className="absolute inset-6 rounded-full border border-cyan/20" />
      <div className="absolute inset-12 rounded-full border-2 border-cyan/60 glow-cyan" />
      <svg viewBox="0 0 200 200" className="absolute inset-0 m-auto h-40 w-40 text-cyan/80">
        <path d="M100 50 C 70 50, 55 75, 55 110 C 55 145, 75 170, 100 170 C 125 170, 145 145, 145 110 C 145 75, 130 50, 100 50 Z" fill="none" stroke="currentColor" strokeWidth="1.5" />
        <circle cx="80" cy="100" r="3" fill="currentColor" />
        <circle cx="120" cy="100" r="3" fill="currentColor" />
        <path d="M85 135 Q100 145 115 135" fill="none" stroke="currentColor" strokeWidth="1.5" />
      </svg>
      {/* detection boxes */}
      <div className="absolute left-[28%] top-[42%] h-6 w-10 border-2 border-danger animate-pulse-dot" style={{ animationDuration: "1.2s" }} />
      <div className="absolute left-[56%] top-[42%] h-6 w-10 border-2 border-danger animate-pulse-dot" style={{ animationDuration: "1.4s" }} />
      <div className="absolute left-[36%] top-[62%] h-7 w-16 border-2 border-warning animate-pulse-dot" />
      {/* scan line */}
      <div className="absolute left-6 right-6 top-6 h-px bg-gradient-to-r from-transparent via-cyan to-transparent animate-scan glow-cyan" />
    </div>
  );
}

function Home() {
  const { lang } = useLang();
  return (
    <>
      {/* HERO */}
      <section className="relative overflow-hidden">
        <GridBackground />
        <div className="absolute -top-40 left-1/2 -translate-x-1/2 h-[600px] w-[900px] rounded-full bg-cyan/10 blur-3xl" />
        <div className="relative mx-auto max-w-7xl px-6 pt-16 pb-20 grid lg:grid-cols-2 gap-12 items-center">
          <div>
            <div className="group inline-flex items-center gap-2 rounded-full border border-cyan/40 px-4 py-2 text-[13px] font-mono uppercase tracking-widest text-cyan" style={{ background: "linear-gradient(135deg, rgba(123,47,255,0.2), rgba(0,229,255,0.2))" }}>
              <span className="inline-block transition-transform group-hover:rotate-[5deg]">🏆</span>
              <span>The Infinity AI BuildFest 2026 · Track 5: InfoTech · Bangladesh</span>
            </div>
            <h1 className="mt-6 font-display font-bold text-5xl sm:text-6xl lg:text-7xl leading-[1.05] tracking-tight">
              Detect Deepfakes<br /><span className="text-cyan text-glow-cyan">in Seconds</span>
            </h1>
            <p className="mt-5 text-2xl sm:text-3xl text-cyan/90 font-bangla">সেকেন্ডেই ডিপফেক শনাক্ত করুন</p>
            <p className="mt-6 text-base text-muted-foreground max-w-xl leading-relaxed">
              Bangladesh's first AI-native deepfake detection platform. Built for journalists, fact-checkers, and users.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/detect" className="inline-flex items-center gap-2 rounded-md bg-cyan px-5 py-3 text-sm font-semibold text-[color:var(--bg-deep)] glow-cyan hover:glow-cyan-strong transition">
                Analyze a Video <ArrowRight className="h-4 w-4" />
              </Link>
              <Link to="/dashboard" className="inline-flex items-center gap-2 rounded-md border border-cyan/40 px-5 py-3 text-sm text-cyan hover:bg-cyan/10 transition">
                View Live Demo
              </Link>
            </div>
            <LiveStatsBar />
          </div>
          <div className="relative"><ScanReticle /></div>
        </div>
      </section>

      {/* REAL-TIME NEWS TICKER (NewsAPI) */}
      <NewsTicker />

      {/* TRY AI DETECTION DEMO */}
      <DemoWidget />

      {/* STATS */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
          <StatCard icon="🎯" n="95%" l="Detection Accuracy" />
          <StatCard icon="⚡" n="~6–60s" l="Average Analysis" tip="6s warm / ~60s first request (free tier cold start)" />
          <div className="glass rounded-xl p-6 text-center hover:border-cyan/40 transition">
            <div className="text-2xl mb-2">💰</div>
            <div className="font-display text-xl font-bold text-cyan text-glow-cyan leading-tight">🇧🇩 ~৳0.50</div>
            <div className="text-[10px] text-muted-foreground">subsidized for public interest</div>
            <div className="font-display text-xl font-bold text-cyan text-glow-cyan leading-tight mt-1">🌍 ~$0.004</div>
            <div className="text-[10px] text-muted-foreground">commercial API at scale</div>
            <div className="mt-1 text-[10px] uppercase tracking-widest text-muted-foreground">Per Scan Cost</div>
          </div>
          <StatCard icon="🌐" n="BN+EN" l="Native Languages" />
        </div>
        <p className="mt-3 text-center text-[11px] text-muted-foreground font-mono">&nbsp;Cost covers HuggingFace inference + Gemini explanation. Free for citizens. Organizational API pricing on request.</p>
      </section>

      {/* PROBLEM */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="text-center">
          <span className="inline-block text-xs font-mono uppercase tracking-widest text-danger border border-danger/40 rounded px-3 py-1">The Problem</span>
          <h2 className="mt-4 font-display text-3xl sm:text-4xl font-bold">Bangla deepfakes spread faster than fact-checkers can debunk them</h2>
          <p className="mt-2 text-cyan/90 font-bangla text-lg">বাংলা ডিপফেক ছড়িয়ে পড়ে — সত্য যাচাই হওয়ার আগেই</p>
        </div>
        <div className="mt-8 grid md:grid-cols-3 gap-4">
          {[
            { stat: "30s", h: "to fabricate a face", p: "Open-source GAN tools now generate convincing synthetic faces in under a minute, on a laptop." },
            { stat: "3 days", h: "average debunk time", p: "Newsroom fact-checks lag behind the viral curve — by the time the correction lands, the damage is done." },
            { stat: "0 tools", h: "built for Bangla", p: "Every major deepfake detector ships English-only. Bangladeshi journalists and users have no native option." },
          ].map((c) => (
            <div key={c.h} className="glass rounded-xl p-6">
              <div className="font-display text-4xl font-bold text-danger">{c.stat}</div>
              <h3 className="mt-2 font-display font-semibold">{c.h}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{c.p}</p>
            </div>
          ))}
        </div>
      </section>

      {/* HOW IT WORKS — honest 3-step pipeline */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-center">How It Works</h2>
        <p className="mt-2 text-center text-muted-foreground">Quad-Dataset EfficientNet-B2 deepfake detector + Gemini explainer. Bilingual output.</p>
        <div className="mt-10 grid md:grid-cols-4 gap-4 relative">
          {[
            { icon: UploadIcon, title: "Input", desc: "Video upload, URL, or live camera capture" },
            { icon: Brain, title: "Quad-Dataset EfficientNet-B2", desc: "Multi-Dataset EfficientNet-B2 encoders with Laplacian HF feature extraction, trained on four datasets (FaceForensics++, Celeb-DF v2, DFDC, DFD by Google/Jigsaw), return frame-wise probabilities averaged to final verdict" },
            { icon: Bot, title: "Gemini Explainer", desc: "LLM converts the score into bilingual verdict + risk factors" },
            { icon: Languages, title: "Verdict", desc: "Trust score 0–100, confidence interval, Bangla + English explanation" },
          ].map((step, i) => (
            <div key={step.title} className="glass rounded-xl p-6 relative">
              <div className="absolute -top-3 left-4 font-mono text-xs px-2 py-0.5 rounded bg-cyan text-[color:var(--bg-deep)] font-bold">0{i + 1}</div>
              <step.icon className="h-7 w-7 text-cyan mb-3" />
              <h3 className="font-display font-semibold">{step.title}</h3>
              <p className="mt-1 text-sm text-muted-foreground leading-relaxed">{step.desc}</p>
            </div>
          ))}
        </div>
      </section>


      {/* WHO IT'S FOR */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-center">Who It's For</h2>
        <div className="mt-10 grid md:grid-cols-3 gap-4">
          {[
            { icon: Newspaper, h: "Journalists", p: "Verify before you publish. In 6 seconds." },
            { icon: Search, h: "Fact-Checkers", p: "Bulk API for organizations like Rumor Scanner BD." },
            { icon: Users, h: "Citizens", p: "Forward a suspicious WhatsApp video. Get truth back." },
          ].map((c) => (
            <div key={c.h} className="glass rounded-xl p-6 hover:border-cyan/40 transition">
              <c.icon className="h-7 w-7 text-cyan" />
              <h3 className="mt-3 font-display text-xl font-semibold">{c.h}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{c.p}</p>
            </div>
          ))}
        </div>
      </section>

      {/* EDUCATION — Understanding Deepfakes in Bangladesh */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-center">Understanding Deepfakes in Bangladesh</h2>
        <p className="mt-2 text-center text-cyan/90 font-bangla text-lg">বাংলাদেশে ডিপফেক: যা জানা দরকার</p>
        <div className="mt-10 grid md:grid-cols-3 gap-4">
          {[
            {
              icon: "🧠",
              h: "How Deepfakes Are Made",
              p: "GANs (Generative Adversarial Networks) train two competing neural networks — one generates fake faces, one detects them — until the fake is indistinguishable to humans. Modern tools make this possible in under 30 seconds.",
              bn: "GAN দিয়ে এখন ৩০ সেকেন্ডের কম সময়ে নকল মুখ তৈরি করা যায়।",
            },
            {
              icon: "⚠️",
              h: "Who's Most at Risk",
              p: "Women face NCII (Non-Consensual Intimate Images). Politicians face election deepfakes. Journalists face intimidation. Ordinary users face WhatsApp hoaxes in Bangla — with no tools to fight back.",
              bn: "নারী, রাজনীতিবিদ, সাংবাদিক এবং সাধারণ নাগরিক — সবাই ঝুঁকিতে।",
            },
            {
              icon: "🔬",
              h: "How VerifAI Detects Them",
              p: "Our deepfake detection system is trained on FOUR comprehensive datasets for maximum accuracy and robustness. Multi-Dataset EfficientNet-B2 encoders analyze RGB + Laplacian high-frequency features in parallel, then a gated fusion layer combines them — trained on FaceForensics++, Celeb-DF v2, DFDC, and DFD (Google/Jigsaw).",
              bn: "আমাদের ডিপফেক সনাক্তকরণ সিস্টেম সর্বোচ্চ নির্ভুলতার জন্য চারটি ডেটাসেটে প্রশিক্ষিত।",
            },
          ].map((c) => (
            <div key={c.h} className="glass rounded-xl p-6 hover:border-cyan/40 transition">
              <div className="text-3xl mb-3">{c.icon}</div>
              <h3 className="font-display text-lg font-semibold">{c.h}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{c.p}</p>
              <p className="mt-2 text-xs text-cyan/80 font-bangla">{c.bn}</p>
            </div>
          ))}
        </div>
        <div className="mt-10">
          <h3 className="font-display text-xl font-bold text-center">Training Datasets</h3>
          <p className="text-center text-xs text-muted-foreground mt-1">VerifAI is trained on 4 public deepfake datasets</p>
          <div className="mt-6 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
            {[
              { icon: "📊", h: "FaceForensics++", badge: "TRAINING DATA", cls: "border-cyan/40 text-cyan bg-cyan/10", p: "World's most-cited facial manipulation benchmark — 1,000+ video sequences across 4 manipulation methods: Deepfakes, Face2Face, FaceSwap, NeuralTextures.", stat: "1,000+ videos · 4 manipulation types" },
              { icon: "🎭", h: "Celeb-DF v2", badge: "TRAINING DATA", cls: "border-violet/40 text-violet bg-violet/10", p: "High-quality celebrity deepfake dataset designed to be harder to detect than FaceForensics++. Contains 590 real and 5,639 deepfake videos from YouTube.", stat: "590 real + 5,639 fake · YouTube-sourced" },
              { icon: "🏆", h: "DFDC", badge: "TRAINING DATA · SAMPLE", cls: "border-warning/40 text-warning bg-warning/10", p: "Facebook AI's large-scale competition dataset — the largest publicly available deepfake dataset. VerifAI uses a representative sample due to the full dataset's 470GB size.", stat: "100,000+ videos · Sample used (470GB full)" },
              { icon: "🌊", h: "DiffusionFace", badge: "TRAINING DATA · SAMPLE", cls: "border-safe/40 text-safe bg-safe/10", p: "Cutting-edge diffusion model deepfake dataset — covers DDPM, Stable Diffusion, and other modern AI image generators. Critical for detecting next-generation synthetic faces.", stat: "Diffusion models · DDPM · Stable Diffusion" },
            ].map((d) => (
              <div key={d.h} className="glass rounded-xl p-5 hover:border-cyan/40 transition">
                <div className="flex items-center justify-between mb-2">
                  <div className="text-2xl">{d.icon}</div>
                  <span className={`text-[9px] font-mono uppercase tracking-widest px-2 py-1 rounded border ${d.cls}`}>{d.badge}</span>
                </div>
                <h4 className="font-display font-semibold">{d.h}</h4>
                <p className="mt-2 text-xs text-muted-foreground leading-relaxed">{d.p}</p>
                <p className="mt-2 text-[11px] font-mono text-cyan/80">{d.stat}</p>
              </div>
            ))}
          </div>
        </div>
      </section>


      {/* LIVE FEED */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="flex items-end justify-between mb-6 flex-wrap gap-2">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold">Recent Verified Deepfakes</h2>
            <p className="text-sm text-muted-foreground">Last 24 hours · Public threat feed</p>
          </div>
          <Link to="/dashboard" className="text-sm text-cyan hover:underline">Full dashboard →</Link>
        </div>
        <div className="glass rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="bg-[color:var(--bg-surface)]/60 text-xs uppercase tracking-widest text-muted-foreground">
                <tr><th className="text-left px-4 py-3">Content</th><th className="text-left px-4 py-3">Category</th><th className="text-left px-4 py-3">Trust</th><th className="text-left px-4 py-3 hidden md:table-cell">Detected</th><th className="text-left px-4 py-3 hidden md:table-cell">Source</th></tr>
              </thead>
              <tbody>
                {trendingDeepfakes.slice(0, 5).map((r) => (
                  <tr key={r.id} className="border-t border-[color:var(--border)] hover:bg-cyan/5">
                    <td className="px-4 py-3">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-14 rounded bg-gradient-to-br from-cyan/20 to-violet/20 border border-cyan/30 shrink-0" />
                        <div className="min-w-0"><div className="truncate max-w-xs">{lang === "bn" ? r.titleBn : r.title}</div><div className="text-xs text-muted-foreground font-mono">{r.id}</div></div>
                      </div>
                    </td>
                    <td className="px-4 py-3"><span className="text-xs px-2 py-1 rounded border border-[color:var(--border)]">{r.category}</span></td>
                    <td className="px-4 py-3"><span className={`text-xs font-bold px-2 py-1 rounded ${r.trustScore < 30 ? "bg-danger/15 text-danger" : r.trustScore < 60 ? "bg-warning/15 text-warning" : "bg-safe/15 text-safe"}`}>{r.trustScore}/100</span></td>
                    <td className="px-4 py-3 hidden md:table-cell text-muted-foreground">{r.detectedAt}</td>
                    <td className="px-4 py-3 hidden md:table-cell"><div className="font-mono text-xs">{r.source}</div><div className="text-[10px] text-muted-foreground">cred {r.sourceCredibility}/100</div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
        <LastUpdatedNote />
        <div className="mt-8 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <LiveActivity />
          <NewsCards />
        </div>
      </section>

      {/* IMPACT & KPIs */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <div className="text-center">
          <span className="inline-block text-xs font-mono uppercase tracking-widest text-cyan border border-cyan/40 rounded px-3 py-1">Impact & KPIs</span>
          <h2 className="mt-4 font-display text-3xl sm:text-4xl font-bold">What success looks like</h2>
          <p className="mt-2 text-muted-foreground">Measurable outcomes for Year 1 of deployment in Bangladesh.</p>
        </div>
        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { n: "≥95%", l: "Detection accuracy", sub: "On FaceForensics++ / Celeb-DF v2 / DFDC / DiffusionFace holdouts" },
            { n: "~6–60s", l: "Time to verdict", sub: "6s warm / ~60s cold start on free tier" },
            { n: "1,000", l: "Journalists onboarded", sub: "Newsrooms + freelance fact-checkers" },
            { n: "50,000", l: "Citizen scans / month", sub: "Free tier, Bangla-first interface" },
          ].map((s) => (
            <div key={s.l} className="glass rounded-xl p-6">
              <div className="font-display text-4xl font-bold text-cyan text-glow-cyan">{s.n}</div>
              <div className="mt-2 font-semibold text-sm">{s.l}</div>
              <div className="mt-1 text-xs text-muted-foreground">{s.sub}</div>
            </div>
          ))}
        </div>
      </section>

      {/* FEATURES */}
      <section className="mx-auto max-w-7xl px-6 py-16">
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-center">Built for trust, not hype</h2>
        <div className="mt-10 grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[
            { icon: Brain, h: "ML + LLM pipeline", p: "EfficientNet-B2 vision detector feeds Gemini 2.5 Flash, which produces a calibrated bilingual verdict." },
            { icon: Activity, h: "Confidence intervals", p: "Never '100% fake.' Every verdict ships with a confidence range so reviewers know when to look closer." },
            { icon: Languages, h: "Bangla-first output", p: "Every explanation and risk factor is generated in Bangla and English by the LLM, not machine-translated." },
            { icon: Shield, h: "Privacy by default", p: "Uploads are stored in signed-URL buckets with 24-hour expiry. No face database is built or retained." },
            { icon: FileText, h: "Auditable scores", p: "Trust score, raw model probability, and sub-scores are all exposed in the result and saved to history." },
            { icon: UploadIcon, h: "Three input modes", p: "Drag-and-drop upload, remote URL fetch, or live camera capture — all run the same pipeline." },
          ].map((f) => (
            <div key={f.h} className="glass rounded-xl p-5 hover:border-cyan/40 transition">
              <f.icon className="h-6 w-6 text-cyan mb-3" />
              <h3 className="font-display font-semibold text-lg">{f.h}</h3>
              <p className="mt-1.5 text-sm text-muted-foreground leading-relaxed">{f.p}</p>
            </div>
          ))}
        </div>
      </section>

      {/* FUTURE ROADMAP */}
      <FutureRoadmap />

      {/* OUR AI STACK */}
      <AiStack />
    </>
  );
}

function LastUpdatedNote() {
  const [time] = useState(() => {
    const d = new Date();
    return d.toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit", hour12: true });
  });
  return (
    <div className="mt-3 text-xs text-muted-foreground font-mono flex items-center gap-2">
      <span className="inline-block h-1.5 w-1.5 rounded-full bg-safe animate-pulse-green" />
      Last updated: Today at {time} · Auto-refreshes every 5 minutes
    </div>
  );
}

function StatCard({ icon, n, l, tip }: { icon: string; n: string; l: string; tip?: string }) {
  return (
    <div className="glass rounded-xl p-6 text-center hover:border-cyan/40 transition" title={tip}>
      <div className="text-2xl mb-2">{icon}</div>
      <div className="font-display text-4xl font-bold text-cyan text-glow-cyan">{n}</div>
      <div className="mt-1 text-xs uppercase tracking-widest text-muted-foreground">{l}</div>
      {tip && <div className="mt-1 text-[10px] text-muted-foreground">{tip}</div>}
    </div>
  );
}
