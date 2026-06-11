import { Link } from "@tanstack/react-router";
import { ArrowRight } from "lucide-react";

type Card = {
  icon: string;
  title: string;
  text: string;
  badge: string;
  badgeCls: string;
  cta: string;
  to: "/quiz" | "/extension" | "/telegram-bot" | "/protect";
};

const CARDS: Card[] = [
  {
    icon: "🎮",
    title: "Spot the Deepfake",
    text: "Test your skills against 8 real cases. Can you tell AI from reality?",
    badge: "Live Now",
    badgeCls: "border-[#00C853]/40 bg-[#00C853]/15 text-[#00C853]",
    cta: "Play Now",
    to: "/quiz",
  },
  {
    icon: "🧩",
    title: "Browser Extension",
    text: "Verify videos on Facebook, YouTube, and X without leaving the page.",
    badge: "Coming Soon",
    badgeCls: "border-[#FFB800]/40 bg-[#FFB800]/15 text-[#FFB800]",
    cta: "Join Waitlist",
    to: "/extension",
  },
  {
    icon: "🤖",
    title: "Telegram Bot",
    text: "Forward suspicious videos directly. Get verdicts in your chat.",
    badge: "Coming Soon",
    badgeCls: "border-[#FFB800]/40 bg-[#FFB800]/15 text-[#FFB800]",
    cta: "Join Waitlist",
    to: "/telegram-bot",
  },
  {
    icon: "🛡️",
    title: "Identity Protection",
    text: "Get alerted if your face appears in a deepfake submitted to VerifAI.",
    badge: "Early Access",
    badgeCls: "border-violet/40 bg-violet/15 text-violet",
    cta: "Learn More",
    to: "/protect",
  },
];

export function BeyondDetection() {
  return (
    <section className="mx-auto max-w-7xl px-6 py-16">
      <div className="text-center">
        <span className="inline-block text-xs font-mono uppercase tracking-widest text-cyan border border-cyan/40 rounded px-3 py-1">
          Beyond Detection
        </span>
        <h2 className="mt-4 font-display text-3xl sm:text-4xl font-bold">Beyond Detection</h2>
        <p className="mt-2 font-bangla text-cyan/90">শুধু শনাক্তকরণ নয়</p>
        <p className="mt-3 text-muted-foreground">
          VerifAI is becoming a complete digital trust platform.
        </p>
      </div>

      <div className="mt-10 grid grid-cols-1 md:grid-cols-2 gap-4">
        {CARDS.map((c) => (
          <Link
            key={c.to}
            to={c.to}
            className="group block rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6 transition duration-200 hover:-translate-y-1 hover:border-cyan hover:shadow-[0_0_30px_-10px_rgba(0,212,255,0.5)]"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="text-4xl">{c.icon}</div>
              <span className={`text-[10px] font-mono uppercase tracking-widest rounded-full border px-2 py-1 ${c.badgeCls}`}>
                {c.badge}
              </span>
            </div>
            <h3 className="mt-4 font-display text-xl font-semibold">{c.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{c.text}</p>
            <div className="mt-4 inline-flex items-center gap-1.5 text-sm font-semibold text-cyan group-hover:gap-2.5 transition-all">
              {c.cta} <ArrowRight className="h-4 w-4" />
            </div>
          </Link>
        ))}
      </div>
    </section>
  );
}
