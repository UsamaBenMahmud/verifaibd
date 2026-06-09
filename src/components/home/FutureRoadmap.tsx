import { useLang, t } from "@/lib/i18n";

type Status = "In Development" | "Planned" | "Beta" | "Researching" | "Research" | "Future";

const STATUS_STYLES: Record<Status, { badge: string; ring: string }> = {
  "In Development": { badge: "bg-warning/20 text-warning border-warning/40", ring: "bg-warning/15 text-warning border-warning/40" },
  "Planned":        { badge: "bg-muted-foreground/10 text-muted-foreground border-[color:var(--border)]", ring: "bg-muted-foreground/10 text-muted-foreground border-[color:var(--border)]" },
  "Beta":           { badge: "bg-cyan/20 text-cyan border-cyan/40", ring: "bg-cyan/15 text-cyan border-cyan/40" },
  "Researching":    { badge: "bg-violet/20 text-violet border-violet/40", ring: "bg-violet/15 text-violet border-violet/40" },
  "Research":       { badge: "bg-violet/20 text-violet border-violet/40", ring: "bg-violet/15 text-violet border-violet/40" },
  "Future":         { badge: "bg-muted-foreground/10 text-muted-foreground border-[color:var(--border)]", ring: "bg-muted-foreground/10 text-muted-foreground border-[color:var(--border)]" },
};

type Card = { icon: string; title: string; status: Status; desc: string };

const CARDS: Card[] = [
  {
    icon: "🎙️", title: "Real-Time Audio Deepfake Detection", status: "In Development",
    desc: "Voice clone detection using mel-spectrogram analysis and prosody inconsistency scoring. Target: WhatsApp and phone call scam detection for Bangladesh's most common attack vector.",
  },
  {
    icon: "🌐", title: "Multilingual Deepfake Detection", status: "Planned",
    desc: "Extend Bangla-first approach to Hindi, Urdu, and Arabic — covering South Asia and the Middle East. Training on regional political deepfakes currently underrepresented in global datasets.",
  },
  {
    icon: "🧩", title: "Browser Extension", status: "Planned",
    desc: "One-click deepfake detection directly in Facebook, YouTube, Twitter/X, and WhatsApp Web. Right-click any video → 'Check with VerifAI' → instant verdict.",
  },
  {
    icon: "🤖", title: "Telegram Bot", status: "Beta",
    desc: "Forward any suspicious video to @VerifAI_bot on Telegram. Get a verdict in under 60 seconds. Built for Bangladesh's primary misinformation distribution channel.",
  },
  {
    icon: "🌊", title: "Diffusion Model Detection Upgrade", status: "Researching",
    desc: "As DALL-E 3, Midjourney v6, and Stable Diffusion XL generate increasingly photorealistic faces, our next model iteration will specifically target diffusion-generated synthetic identity images.",
  },
  {
    icon: "📡", title: "API for Newsrooms", status: "In Development",
    desc: "Bulk verification API for media organizations — Prothom Alo, Daily Star, Rumor Scanner BD, and others. Rate-limited free tier + paid organizational plans. Documentation at /docs.",
  },
  {
    icon: "📱", title: "On-Device Detection (Edge AI)", status: "Research",
    desc: "Run a lightweight quantized EfficientNet-B0 model directly on Android/iOS — no internet required. Critical for areas with limited connectivity across Bangladesh's rural regions.",
  },
  {
    icon: "🤝", title: "Federated Learning with Global Partners", status: "Future",
    desc: "Partner with fact-checking organizations globally to share deepfake signatures (not data) across borders. A federated model that gets smarter every time a new deepfake is detected anywhere in the network.",
  },
];

export function FutureRoadmap() {
  const { lang } = useLang();
  return (
    <section className="mx-auto max-w-7xl px-6 py-16">
      <div className="text-center">
        <span className="inline-block text-xs font-mono uppercase tracking-widest text-cyan border border-cyan/40 rounded px-3 py-1">Roadmap</span>
        <h2 className="mt-4 font-display text-3xl sm:text-4xl font-bold">What's Next — Future Roadmap</h2>
        <p className="mt-2 text-muted-foreground">{t("AI evolves. So do we. Here's what VerifAI is building next.", "AI এগিয়ে চলেছে। আমরাও। VerifAI-এর পরবর্তী পদক্ষেপ।", lang)}</p>
        <p className="mt-1 text-cyan/90 font-bangla">AI এগিয়ে চলেছে। আমরাও। VerifAI-এর পরবর্তী পদক্ষেপ।</p>
      </div>
      <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-4">
        {CARDS.map((c) => {
          const s = STATUS_STYLES[c.status];
          return (
            <div
              key={c.title}
              className="relative rounded-xl border border-[color:var(--border)] p-5 transition-all duration-200 hover:border-cyan hover:-translate-y-1 hover:shadow-[0_8px_30px_-12px_rgba(0,212,255,0.4)]"
              style={{ background: "#161B22" }}
            >
              <span className={`absolute top-3 right-3 text-[10px] font-mono uppercase tracking-widest px-2 py-1 rounded border ${s.badge}`}>{c.status}</span>
              <div className={`inline-grid place-items-center h-12 w-12 rounded-full border text-2xl ${s.ring}`}>{c.icon}</div>
              <h3 className="mt-4 font-display font-semibold text-lg pr-24">{c.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{c.desc}</p>
            </div>
          );
        })}
      </div>
      <p className="mt-6 text-center text-[11px] text-muted-foreground font-mono">† Roadmap items reflect 2026 planning — timelines may evolve.</p>
    </section>
  );
}
