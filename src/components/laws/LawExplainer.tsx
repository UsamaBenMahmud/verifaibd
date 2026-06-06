import { useState } from "react";
import { Scale, Sparkles, ExternalLink, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { explainLaw, type Source } from "@/lib/aiAssist.functions";
import { useLang, t } from "@/lib/i18n";

function isOfficial(url: string) {
  return /\.gov\.bd\b/i.test(url) || /bdlaws\.minlaw\.gov\.bd/i.test(url);
}
function hostOf(url: string) {
  try { return new URL(url).host.replace(/^www\./, ""); } catch { return url; }
}

function renderWithCitations(text: string, sources: Source[]) {
  const parts = text.split(/(\[\d+\])/g);
  return parts.map((p, i) => {
    const m = p.match(/^\[(\d+)\]$/);
    if (m) {
      const n = Number(m[1]);
      const src = sources[n - 1];
      if (!src) return <span key={i}>{p}</span>;
      return (
        <a
          key={i}
          href={`#law-src-${n}`}
          onClick={(e) => { e.preventDefault(); document.getElementById(`law-src-${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
          className="inline-block align-super text-[10px] font-mono font-bold text-cyan border border-cyan/40 rounded px-1 mx-0.5 hover:bg-cyan/15"
          title={src.title}
        >
          {n}
        </a>
      );
    }
    return <span key={i}>{p}</span>;
  });
}

export function LawExplainer() {
  const { lang } = useLang();
  const ask = useServerFn(explainLaw);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<{ answer: string; sources: Source[] } | null>(null);

  const run = async () => {
    if (q.trim().length < 3) return toast.error(lang === "bn" ? "একটি প্রশ্ন লিখুন" : "Type a question");
    setBusy(true);
    setOut(null);
    try {
      const res = await ask({ data: { question: q.trim() } });
      setOut(res);
    } catch (e: any) {
      toast.error(e?.message ?? "Could not get answer");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="glass-strong rounded-2xl p-6 mt-10 border border-cyan/40">
      <div className="flex items-center gap-2 text-cyan flex-wrap">
        <Scale className="h-5 w-5" />
        <h2 className="font-display text-xl font-bold">{t("Ask the AI Law Explainer", "AI আইন ব্যাখ্যাকারক", lang)}</h2>
        <span className="ml-1 inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-cyan/80 border border-cyan/40 rounded px-2 py-0.5">
          <Sparkles className="h-3 w-3" /> Gemini · cited sources
        </span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {t("Ask in Bangla or English. Answers cite official Bangladesh legal sources you can verify.", "বাংলা বা ইংরেজিতে জিজ্ঞাসা করুন। উত্তরে যাচাইযোগ্য সরকারি উৎস উদ্ধৃত হবে।", lang)}
      </p>
      <div className="mt-4 flex flex-col sm:flex-row gap-2">
        <input
          value={q}
          onChange={(e) => setQ(e.target.value.slice(0, 600))}
          placeholder={lang === "bn" ? "যেমন: ডিপফেক বানানোর শাস্তি কী?" : "e.g. What is the punishment for making a deepfake?"}
          className="flex-1 rounded-md bg-[color:var(--bg-deep)] border border-[color:var(--border)] px-3 py-2 text-sm focus:border-cyan focus:ring-2 focus:ring-cyan/30 outline-none"
          onKeyDown={(e) => { if (e.key === "Enter") void run(); }}
        />
        <button onClick={run} disabled={busy} className="rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan disabled:opacity-50">
          {busy ? "Thinking…" : t("Ask", "জিজ্ঞাসা", lang)}
        </button>
      </div>

      {out && (
        <div className="mt-5 space-y-4">
          <div className="rounded-xl border border-cyan/30 bg-cyan/5 p-4 text-sm whitespace-pre-wrap leading-relaxed">
            {renderWithCitations(out.answer, out.sources)}
          </div>
          {out.sources.length > 0 && (
            <div>
              <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Sources</div>
              <ol className="grid sm:grid-cols-2 gap-2">
                {out.sources.map((s, i) => (
                  <li key={i} id={`law-src-${i + 1}`}>
                    <a href={s.url} target="_blank" rel="noreferrer" className="flex items-start gap-2 rounded-lg border border-[color:var(--border)] p-3 hover:border-cyan/40 hover:bg-cyan/5 transition">
                      <span className="text-[10px] font-mono font-bold text-cyan border border-cyan/40 rounded px-1.5 py-0.5 shrink-0 mt-0.5">{i + 1}</span>
                      <div className="flex-1 min-w-0">
                        <div className="text-sm font-semibold truncate flex items-center gap-1">
                          {s.title}
                          <ExternalLink className="h-3 w-3 opacity-50 shrink-0" />
                        </div>
                        <div className="text-[11px] font-mono text-muted-foreground mt-0.5 flex items-center gap-1.5">
                          {hostOf(s.url)}
                          {isOfficial(s.url) && (
                            <span className="inline-flex items-center gap-1 text-safe border border-safe/40 rounded px-1.5 py-0.5">
                              <ShieldCheck className="h-3 w-3" /> Verified
                            </span>
                          )}
                        </div>
                      </div>
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
