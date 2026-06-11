import { createFileRoute, Link } from "@tanstack/react-router";
import { WaitlistForm } from "@/components/marketing/WaitlistForm";

export const Route = createFileRoute("/telegram-bot")({
  head: () => ({
    meta: [
      { title: "VerifAI on Telegram — Forward & Verify in 60s" },
      { name: "description", content: "Forward any suspicious video to our Telegram bot. Get a verdict in 60 seconds — no website needed." },
      { property: "og:title", content: "VerifAI on Telegram" },
      { property: "og:description", content: "Forward a video, get a verdict in 60 seconds — Bangla or English." },
    ],
  }),
  component: TelegramPage,
});

const WHY = [
  {
    icon: "📱",
    title: "Where Misinformation Spreads",
    text: "Bangladesh's deepfakes spread fastest through Telegram and WhatsApp groups — not websites. We meet users where they are.",
  },
  {
    icon: "⚡",
    title: "No App, No Signup",
    text: "If you have Telegram, you have VerifAI. Forward, wait 60 seconds, get your answer.",
  },
  {
    icon: "🌐",
    title: "Bangla Native",
    text: "Full conversation in Bangla or English — bot detects your language automatically.",
  },
];

function TelegramPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <header className="text-center mb-12">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">VerifAI on Telegram</h1>
        <p className="mt-2 text-xl font-bangla text-cyan/90">টেলিগ্রামে VerifAI</p>
        <p className="mt-4 text-muted-foreground max-w-2xl mx-auto">
          Forward any suspicious video to our bot. Get a verdict in 60 seconds — no website needed.
        </p>
      </header>

      {/* Telegram mockup */}
      <div className="max-w-md mx-auto rounded-xl border border-cyan/30 bg-[#17212B] overflow-hidden shadow-[0_0_60px_-20px_rgba(0,212,255,0.5)]">
        <div className="flex items-center gap-3 px-4 py-3 border-b border-white/5 bg-[#2B5278]">
          <div className="h-9 w-9 rounded-full bg-cyan/20 grid place-items-center text-cyan font-bold">V</div>
          <div>
            <div className="text-sm font-semibold text-white">VerifAI Bot ✓</div>
            <div className="text-[10px] text-white/60 font-mono">bot</div>
          </div>
        </div>
        <div className="p-4 space-y-3 min-h-[360px]">
          {/* User bubble */}
          <div className="flex justify-end">
            <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-[#2B5278] px-4 py-2 text-sm text-white">
              <div className="text-xs italic text-white/60">[forwarded video]</div>
              <div className="mt-1">📹 deepfake-clip.mp4</div>
            </div>
          </div>
          {/* Bot bubble */}
          <div className="flex justify-start">
            <div className="max-w-[85%] rounded-2xl rounded-tl-sm bg-[#182533] border border-cyan/20 px-4 py-3 text-sm text-white">
              <div className="font-semibold">🔍 Analysis complete!</div>
              <div className="mt-3 font-semibold text-danger">⚠️ DEEPFAKE DETECTED</div>
              <div className="text-xs font-mono text-white/80">Trust Score: 6/100</div>
              <div className="text-xs font-mono text-white/80">Confidence: 94.3%</div>
              <div className="mt-3 font-bangla text-cyan/90 text-sm">
                এই ভিডিওটি ডিপফেক হতে পারে। সতর্ক থাকুন।
              </div>
              <div className="mt-3 text-xs text-cyan font-mono">📄 Full report: verifai.bd/r/abc123</div>
            </div>
          </div>
        </div>
      </div>

      {/* Why Telegram */}
      <section className="mt-16">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-center">Why Telegram</h2>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          {WHY.map((w, i) => (
            <div key={i} className="rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6">
              <div className="text-3xl">{w.icon}</div>
              <h3 className="mt-3 font-display text-lg font-semibold">{w.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{w.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* CTA */}
      <section className="mt-16 rounded-xl border border-cyan/30 bg-[#161B22] p-8 text-center">
        <h2 className="font-display text-2xl sm:text-3xl font-bold">🤖 Coming Soon</h2>
        <p className="mt-2 text-muted-foreground">Be the first to know when the bot launches.</p>
        <div className="mt-6">
          <WaitlistForm source="telegram" buttonLabel="Notify Me on Launch" />
        </div>
      </section>

      <div className="mt-12 text-center">
        <Link to="/" className="text-sm text-cyan hover:underline">← Back to Home</Link>
      </div>
    </main>
  );
}
