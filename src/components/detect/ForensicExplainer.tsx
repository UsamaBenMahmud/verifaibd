// Gemini-powered bilingual forensic explanation for the verdict.
import { useEffect, useState } from "react";
import { Bot, Loader2, Sparkles } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { explainVerdict } from "@/lib/aiAssist.functions";

export function ForensicExplainer({ trust, m1, m2 }: { trust: number; m1: number; m2: number }) {
  const ask = useServerFn(explainVerdict);
  const [bn, setBn] = useState<string>("");
  const [en, setEn] = useState<string>("");
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    setBusy(true);
    ask({ data: { trust, m1, m2 } })
      .then((r: { bn: string; en: string }) => { if (!cancel) { setBn(r.bn); setEn(r.en); } })
      .catch((e: any) => { if (!cancel) setErr(e?.message ?? "Could not generate explanation"); })
      .finally(() => { if (!cancel) setBusy(false); });
    return () => { cancel = true; };
  }, [ask, trust, m1, m2]);

  return (
    <div className="glass-strong rounded-2xl p-5 sm:p-6 border border-cyan/40">
      <div className="flex items-center gap-2 flex-wrap">
        <Bot className="h-5 w-5 text-cyan" />
        <h3 className="font-display font-bold text-lg">🤖 AI Forensic Explanation</h3>
        <span className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest text-cyan border border-cyan/40 rounded px-2 py-0.5">
          <Sparkles className="h-3 w-3" /> Powered by Google Gemini
        </span>
      </div>
      {busy && (
        <div className="mt-4 flex items-center gap-2 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-cyan" /> Generating bilingual explanation…
        </div>
      )}
      {err && !busy && <p className="mt-4 text-sm text-danger">{err}</p>}
      {!busy && !err && (
        <div className="mt-4 grid md:grid-cols-2 gap-4">
          <div className="rounded-lg border border-cyan/20 bg-cyan/5 p-4">
            <div className="text-[10px] uppercase tracking-widest font-mono text-cyan mb-2">🇧🇩 বাংলা</div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap font-bangla">{bn}</p>
          </div>
          <div className="rounded-lg border border-[color:var(--border)] p-4">
            <div className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground mb-2">🇬🇧 English</div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{en}</p>
          </div>
        </div>
      )}
    </div>
  );
}
