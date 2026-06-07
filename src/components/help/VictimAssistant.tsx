// AI Victim Assistant — Gemini-structured guidance with bilingual UI.
import { useState } from "react";
import { Bot, Sparkles, Loader2, Rocket, Phone, ListChecks, Scale, ShieldCheck, FileDown } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getVictimGuidance, type Guidance } from "@/lib/aiAssist.functions";
import jsPDF from "jspdf";

const COUNTRIES = ["Bangladesh", "India", "USA", "UK", "Other"];

export function VictimAssistant() {
  const ask = useServerFn(getVictimGuidance);
  const [situation, setSituation] = useState("");
  const [country, setCountry] = useState("Bangladesh");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Guidance | null>(null);

  const run = async () => {
    if (situation.trim().length < 5) return toast.error("Please describe your situation (at least 5 characters)");
    setBusy(true);
    setOut(null);
    try {
      await new Promise((r) => setTimeout(r, 600));
      const res = await ask({ data: { situation: situation.trim(), country } });
      setOut(res);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not generate guidance");
    } finally {
      setBusy(false);
    }
  };

  const downloadPdf = () => {
    if (!out) return;
    try {
      const doc = new jsPDF({ unit: "pt", format: "a4" });
      const pw = doc.internal.pageSize.getWidth();
      let y = 60;
      doc.setFontSize(20); doc.setTextColor(0, 212, 255);
      doc.text("VerifAI — AI Victim Guidance", 40, y); y += 30;
      doc.setFontSize(10); doc.setTextColor(120, 120, 130);
      doc.text(`Country: ${country} · Generated: ${new Date().toLocaleString()}`, 40, y); y += 24;

      const section = (title: string, items: string[]) => {
        doc.setFontSize(13); doc.setTextColor(20, 20, 30); doc.text(title, 40, y); y += 18;
        doc.setFontSize(10); doc.setTextColor(60, 60, 70);
        items.forEach((it) => {
          const lines = doc.splitTextToSize("• " + it, pw - 80);
          lines.forEach((l: string) => { doc.text(l, 50, y); y += 14; });
        });
        y += 8;
        if (y > 760) { doc.addPage(); y = 60; }
      };

      section("Immediate Steps", out.immediate_steps);
      section("Legal Options", out.legal_options);
      section("Who to Contact", out.contacts.map((c) => `${c.name} — ${c.number}${c.note ? ` (${c.note})` : ""}`));
      section("Preserve Evidence", out.evidence_tips);
      doc.save(`verifai-guidance-${Date.now()}.pdf`);
      toast.success("PDF downloaded");
    } catch (e: any) {
      toast.error(e?.message ?? "PDF generation failed");
    }
  };

  return (
    <section className="glass-strong rounded-2xl p-5 sm:p-6 border border-cyan/40">
      <div className="flex items-center gap-2 flex-wrap">
        <Bot className="h-5 w-5 text-cyan" />
        <h2 className="font-display text-xl sm:text-2xl font-bold">🤖 AI Victim Assistant — Get Personalized Guidance</h2>
        <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-cyan border border-cyan/40 rounded px-2 py-0.5">
          <Sparkles className="h-3 w-3" /> Powered by Google Gemini
        </span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        Describe what happened — our AI gives you exact next steps in Bangla or English.
      </p>

      <textarea
        value={situation}
        onChange={(e) => setSituation(e.target.value.slice(0, 1500))}
        rows={4}
        placeholder="আপনার সমস্যা লিখুন / Describe your situation..."
        className="mt-4 w-full rounded-md bg-[color:var(--bg-deep)] border border-[color:var(--border)] px-3 py-2 text-sm focus:border-cyan focus:ring-2 focus:ring-cyan/30 outline-none resize-none"
      />
      <div className="mt-3 flex flex-col sm:flex-row gap-2">
        <select
          value={country}
          onChange={(e) => setCountry(e.target.value)}
          className="rounded-md bg-[color:var(--bg-deep)] border border-[color:var(--border)] px-3 py-2 text-sm focus:border-cyan outline-none min-h-[44px]"
        >
          {COUNTRIES.map((c) => <option key={c} value={c}>{c}</option>)}
        </select>
        <button
          onClick={run}
          disabled={busy}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-5 py-2.5 text-sm font-bold min-h-[44px] glow-cyan disabled:opacity-50"
        >
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Rocket className="h-4 w-4" />}
          {busy ? "Generating…" : "🚀 Get AI Guidance"}
        </button>
      </div>

      {out && (
        <div className="mt-6 space-y-4">
          <Block icon={<ListChecks className="h-5 w-5 text-cyan" />} title="📋 Immediate Steps">
            <ol className="list-decimal pl-5 space-y-1.5 text-sm">
              {out.immediate_steps.map((s, i) => <li key={i}>{s}</li>)}
            </ol>
          </Block>
          <Block icon={<Scale className="h-5 w-5 text-cyan" />} title="⚖️ Legal Options">
            <ul className="list-disc pl-5 space-y-1.5 text-sm">
              {out.legal_options.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </Block>
          <Block icon={<Phone className="h-5 w-5 text-cyan" />} title="📞 Who to Contact">
            <div className="grid sm:grid-cols-3 gap-2">
              {out.contacts.map((c, i) => (
                <a
                  key={i}
                  href={`tel:${c.number.replace(/[^\d+]/g, "")}`}
                  className="rounded-lg border border-cyan/30 bg-cyan/5 p-3 hover:border-cyan hover:bg-cyan/10 transition block"
                >
                  <div className="text-xs uppercase tracking-widest text-muted-foreground">{c.name}</div>
                  <div className="font-mono font-bold text-cyan text-lg">{c.number}</div>
                  {c.note && <div className="text-[11px] text-muted-foreground mt-1">{c.note}</div>}
                </a>
              ))}
            </div>
          </Block>
          <Block icon={<ShieldCheck className="h-5 w-5 text-cyan" />} title="🔒 Preserve Evidence">
            <ul className="list-disc pl-5 space-y-1.5 text-sm">
              {out.evidence_tips.map((s, i) => <li key={i}>{s}</li>)}
            </ul>
          </Block>

          <button
            onClick={downloadPdf}
            className="inline-flex items-center gap-2 rounded-md border border-cyan/40 text-cyan px-4 py-2.5 text-sm font-semibold min-h-[44px] hover:bg-cyan/10 transition"
          >
            <FileDown className="h-4 w-4" /> 📄 Download Advice as PDF
          </button>
        </div>
      )}
    </section>
  );
}

function Block({ icon, title, children }: { icon: React.ReactNode; title: string; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[color:var(--border)] p-4">
      <div className="flex items-center gap-2 mb-3">
        {icon}
        <h4 className="font-display font-bold text-base">{title}</h4>
      </div>
      {children}
    </div>
  );
}
