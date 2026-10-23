// /detect results: verdict, confidence bars, bilingual explanation, raw model output.
import { useEffect, useState } from "react";
import { AlertTriangle, CheckCircle2, AlertCircle, FileText, Copy, Bot } from "lucide-react";
import { toast } from "sonner";
import type { AnalysisResult } from "@/lib/detectApi";
import { useLang, t } from "@/lib/i18n";

export function DetectionResults({ result, onPdf }: { result: AnalysisResult; onPdf: () => void }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const verdictLabel = result.verdictLabel;
  const hasVerdict = verdictLabel === "FAKE" || verdictLabel === "REAL";
  const isFake = verdictLabel === "FAKE";
  const fakeRaw = Math.max(0, Math.min(1, result.fakeScoreRaw ?? 0));
  const realRaw = Math.max(0, Math.min(1, result.realScoreRaw ?? 0));
  const fakePercent = result.fakePercent ?? Math.round(fakeRaw * 1000) / 10;
  const realPercent = result.realPercent ?? Math.round(realRaw * 1000) / 10;
  const trustScore = result.trustScore ?? Math.round(realRaw * 100);
  const rawJson = JSON.stringify(result.rawHf ?? {}, null, 2);

  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const tone = !hasVerdict ? "border-warning/50 bg-warning/10" : isFake ? "border-danger/50 bg-danger/10" : "border-cyan/50 bg-cyan/10";
  const bar = isFake ? "bg-danger" : "bg-cyan";

  return (
    <div className="space-y-6">
      <div className={`rounded-2xl border p-6 sm:p-8 ${tone}`}>
        <div className="flex items-center gap-3">
          {!hasVerdict ? <AlertCircle className="h-8 w-8 text-warning" /> : isFake ? <AlertTriangle className="h-8 w-8 text-danger" /> : <CheckCircle2 className="h-8 w-8 text-cyan" />}
          <div>
            <h2 className={`font-display text-2xl sm:text-3xl font-bold ${isFake ? "text-danger" : ""}`}>
              {!hasVerdict ? L("Analysis inconclusive", "বিশ্লেষণ অসম্পূর্ণ") : isFake ? L("Likely deepfake", "সম্ভবত ডিপফেক") : L("Likely authentic", "সম্ভবত আসল")}
            </h2>
          </div>
        </div>
        {hasVerdict && (
          <>
            <div className="mt-6 grid sm:grid-cols-2 gap-4">
              <div className="rounded-lg bg-background/50 p-4">
                <div className="text-xs uppercase tracking-widest font-mono text-muted-foreground">{L("Fake confidence", "ভুয়া আস্থা")}</div>
                <div className="mt-1 font-display text-3xl font-bold">{fakePercent.toFixed(1)}%</div>
              </div>
              <div className="rounded-lg bg-background/50 p-4">
                <div className="text-xs uppercase tracking-widest font-mono text-muted-foreground">{L("Real confidence", "আসল আস্থা")}</div>
                <div className="mt-1 font-display text-3xl font-bold">{realPercent.toFixed(1)}%</div>
              </div>
            </div>
            <div className="mt-5">
              <div className="text-xs font-mono mb-1.5">{L("Trust score", "ট্রাস্ট স্কোর")}: <b>{trustScore} / 100</b> <span className="text-muted-foreground">({L("0 = certainly fake · 100 = certainly real", "০ = নিশ্চিত ভুয়া · ১০০ = নিশ্চিত আসল")})</span></div>
              <div className="h-2.5 w-full rounded bg-muted overflow-hidden">
                <div className={`h-full ${bar} transition-all duration-700 ease-out motion-reduce:transition-none`} style={{ width: animate ? `${realRaw * 100}%` : "0%" }} />
              </div>
            </div>
          </>
        )}
      </div>

      {hasVerdict && (
        <div className="glass rounded-2xl p-6 border-l-4 border-l-cyan">
          <div className="flex items-center gap-2 flex-wrap">
            <Bot className="h-5 w-5 text-cyan" />
            <h3 className="font-display font-bold text-lg">{L("Explanation", "ব্যাখ্যা")}</h3>
            <span className="text-xs font-mono text-muted-foreground">{L("Written by Google Gemini (via Lovable AI) from the score above", "উপরের স্কোর থেকে Google Gemini (Lovable AI-এর মাধ্যমে) লিখেছে")}</span>
          </div>
          {result.explanationEn || result.explanationBn ? (
            <div className="mt-4 grid md:grid-cols-2 gap-4">
              <div className="rounded-lg p-4 bg-muted"><div className="text-xs font-mono text-cyan mb-2">বাংলা</div><p className="text-sm leading-relaxed whitespace-pre-wrap font-bangla">{result.explanationBn}</p></div>
              <div className="rounded-lg p-4 bg-muted"><div className="text-xs font-mono text-muted-foreground mb-2">English</div><p className="text-sm leading-relaxed whitespace-pre-wrap">{result.explanationEn}</p></div>
            </div>
          ) : (
            <p className="mt-4 text-sm text-muted-foreground">{L("Explanation unavailable right now. The verdict above is the model's raw output.", "এখন ব্যাখ্যা পাওয়া যাচ্ছে না। উপরের ফলাফল মডেলের সরাসরি আউটপুট।")}</p>
          )}
        </div>
      )}

      <details className="glass rounded-2xl p-6">
        <summary className="cursor-pointer font-display font-semibold">{L("Raw model output", "মডেলের সরাসরি আউটপুট")}</summary>
        <pre className="mt-3 rounded-md p-4 text-xs font-mono overflow-x-auto bg-muted text-cyan">{rawJson}</pre>
        <button onClick={async () => { try { await navigator.clipboard.writeText(rawJson); toast.success("Copied"); } catch { toast.error("Copy failed"); } }} className="mt-3 inline-flex items-center gap-1.5 rounded-md border border-cyan/40 px-3 py-1.5 text-xs text-cyan">
          <Copy className="h-3.5 w-3.5" /> {L("Copy JSON", "JSON কপি")}
        </button>
      </details>

      <button onClick={onPdf} className="w-full inline-flex items-center justify-center gap-2 rounded-md border border-cyan/50 text-cyan px-5 py-3 text-sm font-semibold min-h-[44px] hover:bg-cyan/10">
        <FileText className="h-4 w-4" /> {L("Download PDF report", "PDF রিপোর্ট ডাউনলোড")}
      </button>
    </div>
  );
}
