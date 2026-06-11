import { createFileRoute, Link } from "@tanstack/react-router";
import { Search } from "lucide-react";
import { WaitlistForm } from "@/components/marketing/WaitlistForm";

export const Route = createFileRoute("/extension")({
  head: () => ({
    meta: [
      { title: "VerifAI Browser Extension — Right-click to Verify" },
      { name: "description", content: "Right-click any video on Facebook, YouTube, or X. Get an instant trust score from VerifAI." },
      { property: "og:title", content: "VerifAI in Your Browser" },
      { property: "og:description", content: "Right-click any video. Get an instant trust score in 6 seconds." },
    ],
  }),
  component: ExtensionPage,
});

const STEPS = [
  { icon: "🧩", title: "Install the Extension", text: "Add VerifAI to Chrome or Firefox in one click" },
  { icon: "🖱️", title: "Right-Click Any Video", text: "Works on Facebook, YouTube, X, WhatsApp Web, Telegram Web" },
  { icon: "⚡", title: "Get Instant Verdict", text: "Trust score appears as an overlay in 6 seconds — no need to leave the page" },
];

function ExtensionPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <header className="text-center mb-12">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">VerifAI in Your Browser</h1>
        <p className="mt-2 text-xl font-bangla text-cyan/90">আপনার ব্রাউজারে VerifAI</p>
        <p className="mt-4 text-muted-foreground max-w-2xl mx-auto">
          Right-click any video on Facebook, YouTube, or X. Get an instant trust score.
        </p>
      </header>

      {/* Browser mockup */}
      <div className="max-w-3xl mx-auto rounded-xl border border-cyan/30 bg-[#0B1019] overflow-hidden shadow-[0_0_60px_-20px_rgba(0,212,255,0.5)]">
        <div className="flex items-center gap-2 px-4 py-3 border-b border-[color:var(--border)] bg-[#161B22]">
          <span className="h-3 w-3 rounded-full bg-red-500" />
          <span className="h-3 w-3 rounded-full bg-yellow-500" />
          <span className="h-3 w-3 rounded-full bg-green-500" />
          <div className="ml-4 flex-1 rounded-md bg-[#0B1019] border border-[color:var(--border)] px-3 py-1.5 text-xs font-mono text-muted-foreground">
            🔒 facebook.com/watch?v=abc123
          </div>
        </div>
        <div className="relative p-6">
          <div className="flex h-56 items-center justify-center rounded-lg border border-dashed border-cyan/20 bg-[#0F1620] text-sm text-muted-foreground">
            [Video Thumbnail]
          </div>
          {/* Context menu */}
          <div className="absolute right-12 top-24 w-64 rounded-md border border-[color:var(--border)] bg-[#161B22] shadow-2xl overflow-hidden">
            <div className="px-3 py-2 text-xs text-muted-foreground hover:bg-white/5">Open video in new tab</div>
            <div className="px-3 py-2 text-xs text-muted-foreground hover:bg-white/5">Copy video URL</div>
            <div className="px-3 py-2 text-xs text-muted-foreground hover:bg-white/5">Save video as...</div>
            <div className="flex items-center gap-2 px-3 py-2 text-xs font-semibold text-cyan bg-cyan/10 border-l-2 border-cyan">
              <Search className="h-3.5 w-3.5" /> Verify with VerifAI
            </div>
          </div>
          {/* Verdict popup */}
          <div className="absolute right-12 bottom-6 rounded-md border border-danger/50 bg-[#1A0F15] px-4 py-3 shadow-2xl">
            <div className="flex items-center gap-2 text-danger font-semibold text-sm">
              ⚠️ FAKE — 94% confidence
            </div>
            <div className="mt-1 text-xs font-mono text-muted-foreground">Trust Score: 6/100</div>
          </div>
        </div>
      </div>

      {/* How it works */}
      <section className="mt-16">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-center">How it works</h2>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          {STEPS.map((s, i) => (
            <div key={i} className="rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6 text-center">
              <div className="text-4xl">{s.icon}</div>
              <div className="mt-3 text-xs font-mono uppercase tracking-widest text-cyan">Step {i + 1}</div>
              <h3 className="mt-2 font-display text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Waitlist */}
      <section className="mt-16 rounded-xl border border-cyan/30 bg-[#161B22] p-8 text-center">
        <h2 className="font-display text-2xl sm:text-3xl font-bold">🚀 Coming Soon — Join the Waitlist</h2>
        <p className="mt-2 text-muted-foreground">Be the first to know when the extension launches.</p>
        <div className="mt-6">
          <WaitlistForm source="extension" />
        </div>
        <p className="mt-6 text-xs font-mono text-muted-foreground">🎉 1,247 people already on the waitlist</p>
      </section>

      <div className="mt-12 text-center">
        <Link to="/" className="text-sm text-cyan hover:underline">← Back to Home</Link>
      </div>
    </main>
  );
}
