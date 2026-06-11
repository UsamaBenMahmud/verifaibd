import { createFileRoute, Link } from "@tanstack/react-router";
import { Lock } from "lucide-react";
import { WaitlistForm } from "@/components/marketing/WaitlistForm";

export const Route = createFileRoute("/protect")({
  head: () => ({
    meta: [
      { title: "Protect Your Face From Deepfakes — VerifAI" },
      { name: "description", content: "Get alerted if your likeness is used in a deepfake. For journalists, public figures, and anyone at risk." },
      { property: "og:title", content: "Protect Your Face From Deepfakes" },
      { property: "og:description", content: "Early warning when your face appears in a deepfake submitted to VerifAI." },
    ],
  }),
  component: ProtectPage,
});

const STEPS = [
  { icon: "📸", title: "Upload a Reference Photo", text: "A clear photo of your face. Encrypted and never shared." },
  { icon: "🔍", title: "We Monitor Submissions", text: "When users submit videos for detection, we check for facial similarity matches against your reference (with your consent)." },
  { icon: "🔔", title: "Get Alerted Instantly", text: "If a match is found, you receive an email/SMS alert with the trust score and a direct link to take action." },
];

const WHO = [
  { icon: "👩‍💼", title: "Public Figures & Politicians", text: "Election season deepfakes target candidates daily." },
  { icon: "📰", title: "Journalists", text: "Intimidation through fabricated videos is a growing tactic against the press." },
  { icon: "🛡️", title: "NCII Survivors", text: "If you've been targeted before, get early warning if it happens again." },
];

function ProtectPage() {
  return (
    <main className="mx-auto max-w-6xl px-6 py-12">
      <header className="text-center mb-12">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">Protect Your Face From Deepfakes</h1>
        <p className="mt-2 text-xl font-bangla text-cyan/90">ডিপফেক থেকে নিজের মুখ সুরক্ষিত করুন</p>
        <p className="mt-4 text-muted-foreground max-w-2xl mx-auto">
          For journalists, public figures, and anyone at risk — get alerted if your likeness is used in a deepfake.
        </p>
      </header>

      {/* How it works */}
      <section>
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-center">How it works</h2>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          {STEPS.map((s, i) => (
            <div key={i} className="rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6 text-center">
              <div className="text-4xl">{s.icon}</div>
              <div className="mt-3 text-xs font-mono uppercase tracking-widest text-cyan">Step {i + 1}</div>
              <h3 className="mt-2 font-display text-lg font-semibold">{s.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{s.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Who this is for */}
      <section className="mt-16">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-center">Who this is for</h2>
        <div className="mt-8 grid grid-cols-1 md:grid-cols-3 gap-4">
          {WHO.map((w, i) => (
            <div key={i} className="rounded-xl border border-[color:var(--border)] bg-[#161B22] p-6">
              <div className="text-3xl">{w.icon}</div>
              <h3 className="mt-3 font-display text-lg font-semibold">{w.title}</h3>
              <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{w.text}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Privacy */}
      <section className="mt-16 max-w-3xl mx-auto rounded-xl border border-cyan/40 bg-cyan/5 p-6">
        <div className="flex items-center gap-2 text-cyan font-display text-xl font-semibold">
          <Lock className="h-5 w-5" /> 🔒 Privacy First
        </div>
        <p className="mt-3 text-sm text-foreground/90 leading-relaxed">
          Your reference photo is encrypted, never shown to other users, and used only for similarity matching.
          You can delete it anytime. We do not build a public face database. Matching happens on-device/server-side only —
          no data is sold or shared with third parties.
        </p>
      </section>

      {/* CTA */}
      <section className="mt-16 rounded-xl border border-cyan/30 bg-[#161B22] p-8 text-center">
        <h2 className="font-display text-2xl sm:text-3xl font-bold">🛡️ Coming Soon</h2>
        <p className="mt-2 text-muted-foreground">Join early access and we'll reach out when enrollment opens.</p>
        <div className="mt-6">
          <WaitlistForm source="protect" buttonLabel="Join Early Access" />
        </div>
      </section>

      <div className="mt-12 text-center">
        <Link to="/" className="text-sm text-cyan hover:underline">← Back to Home</Link>
      </div>
    </main>
  );
}
