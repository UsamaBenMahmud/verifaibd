import { useState } from "react";
import { Bot, Sparkles, Phone, ExternalLink, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { getVictimGuidance, type Guidance, type Source } from "@/lib/aiAssist.functions";
import { useLang, t } from "@/lib/i18n";

function isOfficial(url: string) {
  return /\.gov\.bd\b/i.test(url) || /bdlaws\.minlaw\.gov\.bd/i.test(url);
}
function hostOf(url: string) {
  try { return new URL(url).host.replace(/^www\./, ""); } catch { return url; }
}
function withCitations(text: string, sources: Source[]) {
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
          href={`#help-src-${n}`}
          onClick={(e) => { e.preventDefault(); document.getElementById(`help-src-${n}`)?.scrollIntoView({ behavior: "smooth", block: "center" }); }}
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

export function AiAssistant() {
  const { lang } = useLang();
  const ask = useServerFn(getVictimGuidance);
  const [situation, setSituation] = useState("");
  const [country, setCountry] = useState("Bangladesh");
  const [busy, setBusy] = useState(false);
  const [out, setOut] = useState<Guidance | null>(null);

  const run = async () => {
    if (situation.trim().length < 5) return toast.error(lang === "bn" ? "অন্তত ৫ অক্ষর লিখুন" : "Describe your situation");
    setBusy(true);
    try {
      const res = await ask({ data: { situation: situation.trim(), country } });
      setOut(res);
    } catch (e: any) {
      toast.error(e?.message ?? "Assistant failed");
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="glass-strong rounded-2xl p-6 border border-cyan/40">
      <div className="flex items-center gap-2 text-cyan flex-wrap">
        <Bot className="h-5 w-5" />
        <h2 className="font-display text-xl font-bold">{t("AI Victim Support Assistant", "AI ভুক্তভোগী সহায়ক", lang)}</h2>
        <span className="ml-1 inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-cyan/80 border border-cyan/40 rounded px-2 py-0.5">
          <Sparkles className="h-3 w-3" /> Gemini · cited sources
        </span>
      </div>
      <p className="mt-2 text-sm text-muted-foreground">
        {t(
          "Describe what happened in your own words. The assistant returns immediate steps, legal options, hotlines, and verifiable official sources.",
          "নিজের ভাষায় বলুন কী হয়েছে। সহকারী তাৎক্ষণিক পদক্ষেপ, আইনি বিকল্প, হটলাইন ও যাচাইযোগ্য সরকারি উৎস দেবে।",
          lang,
        )}
      </p>
      <div className="mt-4 grid sm:grid-cols-[1fr,180px] gap-3">
        <textarea
          value={situation}
          onChange={(e) => setSituation(e.target.value.slice(0, 1500))}
          rows={4}
          placeholder={t("Example: A deepfake video of me is circulating on Facebook…", "উদাহরণ: আমার একটি ডিপফেক ভিডিও Facebook-এ ছড়িয়ে পড়েছে…", lang)}
          className="rounded-md bg-[color:var(--bg-deep)] border border-[color:var(--border)] px-3 py-2 text-sm focus:border-cyan focus:ring-2 focus:ring-cyan/30 outline-none resize-none"
        />
        <div className="space-y-2">
          <select value={country} onChange={(e) => setCountry(e.target.value)} className="w-full rounded-md bg-[color:var(--bg-deep)] border border-[color:var(--border)] px-3 py-2 text-sm">
            <option>Bangladesh</option>
            <option>India</option>
            <option>USA</option>
            <option>UK</option>
            <option>Other</option>
          </select>
          <button onClick={run} disabled={busy} className="w-full inline-flex items-center justify-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan disabled:opacity-50">
            {busy ? "Thinking…" : t("Get Guidance", "পরামর্শ নিন", lang)}
          </button>
        </div>
      </div>

      {out && (
        <>
          <div className="mt-5 grid md:grid-cols-2 gap-4 text-sm">
            <div className="rounded-xl border border-cyan/30 bg-cyan/5 p-4">
              <h3 className="font-display font-semibold text-cyan mb-2">{t("Immediate steps", "তাৎক্ষণিক পদক্ষেপ", lang)}</h3>
              <ol className="space-y-2 list-decimal list-inside">
                {out.immediate_steps.map((s, i) => <li key={i}>{withCitations(s, out.sources)}</li>)}
              </ol>
            </div>
            <div className="rounded-xl border border-violet/30 bg-violet/5 p-4">
              <h3 className="font-display font-semibold text-violet mb-2">{t("Legal options", "আইনি বিকল্প", lang)}</h3>
              <ul className="space-y-2 list-disc list-inside">
                {out.legal_options.map((s, i) => <li key={i}>{withCitations(s, out.sources)}</li>)}
              </ul>
            </div>
            <div className="rounded-xl border border-danger/40 bg-danger/5 p-4">
              <h3 className="font-display font-semibold text-danger mb-2 flex items-center gap-2"><Phone className="h-4 w-4" /> {t("Contacts", "যোগাযোগ", lang)}</h3>
              <ul className="space-y-2">
                {out.contacts.map((c, i) => (
                  <li key={i}><span className="font-semibold">{c.name}:</span> <span className="font-mono text-danger">{c.number}</span>{c.note && <span className="block text-xs text-muted-foreground">{c.note}</span>}</li>
                ))}
              </ul>
            </div>
            <div className="rounded-xl border border-safe/30 bg-safe/5 p-4">
              <h3 className="font-display font-semibold text-safe mb-2">{t("Evidence tips", "প্রমাণ সংরক্ষণ", lang)}</h3>
              <ul className="space-y-2 list-disc list-inside">
                {out.evidence_tips.map((s, i) => <li key={i}>{withCitations(s, out.sources)}</li>)}
              </ul>
            </div>
          </div>

          {out.sources.length > 0 && (
            <div className="mt-5">
              <div className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground mb-2">Sources</div>
              <ol className="grid sm:grid-cols-2 gap-2">
                {out.sources.map((s, i) => (
                  <li key={i} id={`help-src-${i + 1}`}>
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
        </>
      )}
    </section>
  );
}
