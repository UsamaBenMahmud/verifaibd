// Clean /detect results — verdict banner, confidence bars, raw HF JSON,
// live Gemini explanation, action buttons. Every value comes from parseHfShape().
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, AlertCircle, FileText, Megaphone, Scale, Copy, Bot, Sparkles } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import type { AnalysisResult } from "@/lib/detectApi";
import { explainVerdict } from "@/lib/aiAssist.functions";

export function DetectionResults({ result, onPdf }: { result: AnalysisResult; onPdf: () => void }) {
  const verdictLabel = result.verdictLabel;
  const hasVerdict = verdictLabel === "FAKE" || verdictLabel === "REAL";
  const isFake = verdictLabel === "FAKE";

  const fakeScoreRaw = Math.max(0, Math.min(1, result.fakeScoreRaw ?? 0));
  const realScoreRaw = Math.max(0, Math.min(1, result.realScoreRaw ?? 0));
  const fakePercent = result.fakePercent ?? Math.round(fakeScoreRaw * 1000) / 10;
  const realPercent = result.realPercent ?? Math.round(realScoreRaw * 1000) / 10;
  const trustScore = result.trustScore ?? Math.round(realScoreRaw * 100);

  const rawHfObj = result.rawHf ?? {
    label: verdictLabel ?? "UNKNOWN",
    confidences: [
      { label: "FAKE", confidence: fakeScoreRaw },
      { label: "REAL", confidence: realScoreRaw },
    ],
  };
  const rawHfJson = JSON.stringify(rawHfObj, null, 2);

  // Animate bars from 0 → final width on mount
  const [animate, setAnimate] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setAnimate(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const copyRaw = async () => {
    try {
      await navigator.clipboard.writeText(rawHfJson);
      toast.success("Raw JSON copied");
    } catch {
      toast.error("Copy failed");
    }
  };

  // ---- Banner styling ----
  const bannerStyle = !hasVerdict
    ? { background: "#FFB800", color: "#1a1300" }
    : isFake
      ? { background: "linear-gradient(135deg, #FF3860, #8B0000)", color: "white" }
      : { background: "linear-gradient(135deg, #00C853, #004D20)", color: "white" };

  return (
    <div className="space-y-6">
      {/* A. VERDICT BANNER */}
      <div className="rounded-2xl p-6 sm:p-8 shadow-xl" style={bannerStyle}>
        <div className="flex items-center gap-3">
          {!hasVerdict ? (
            <AlertCircle className="h-8 w-8" />
          ) : isFake ? (
            <AlertTriangle className="h-8 w-8" />
          ) : (
            <CheckCircle2 className="h-8 w-8" />
          )}
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold leading-tight">
              {!hasVerdict ? "⚠️ ANALYSIS INCONCLUSIVE" : isFake ? "⚠️ DEEPFAKE DETECTED" : "✅ LIKELY AUTHENTIC"}
            </h2>
            <p className="font-bangla text-sm sm:text-base opacity-90 mt-0.5">
              {!hasVerdict ? "বিশ্লেষণ অসম্পূর্ণ" : isFake ? "এই ভিডিওটি ডিপফেক" : "সম্ভবত বাস্তব ভিডিও"}
            </p>
          </div>
        </div>

        {hasVerdict && (
          <>
            <div className="mt-6 grid sm:grid-cols-2 gap-4">
              <div className="rounded-lg bg-black/25 p-4">
                <div className="text-[10px] uppercase tracking-widest font-mono opacity-80">Fake Confidence</div>
                <div className="mt-1 font-display text-3xl font-bold">{fakePercent.toFixed(1)}<span className="text-base opacity-70">%</span></div>
              </div>
              <div className="rounded-lg bg-black/25 p-4">
                <div className="text-[10px] uppercase tracking-widest font-mono opacity-80">Real Confidence</div>
                <div className="mt-1 font-display text-3xl font-bold">{realPercent.toFixed(1)}<span className="text-base opacity-70">%</span></div>
              </div>
            </div>

            <div className="mt-5">
              <div className="flex items-baseline justify-between text-xs font-mono mb-1.5">
                <span className="inline-flex items-center gap-1.5">
                  Authenticity Trust Score: <span className="font-bold">{trustScore} / 100</span>
                  <span title="0 = certainly fake · 100 = certainly real" className="cursor-help opacity-80">ℹ️</span>
                </span>
              </div>
              <div className="h-2.5 w-full rounded overflow-hidden bg-black/40">
                <div
                  className="h-full transition-all duration-700 ease-out"
                  style={{
                    width: animate ? `${realScoreRaw * 100}%` : "0%",
                    background: isFake ? "#FF3860" : "#00C853",
                  }}
                />
              </div>
            </div>
          </>
        )}

        {!hasVerdict && (
          <p className="mt-4 text-sm opacity-90">The model did not return a usable verdict. Try the upload again, or inspect the raw response below.</p>
        )}
      </div>

      {/* A2. AT-A-GLANCE STATS */}
      <div className="glass rounded-2xl p-5 sm:p-6">
        <h3 className="font-display font-semibold text-lg mb-4">Analysis Summary</h3>
        <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
          <Stat label="Verdict" value={hasVerdict ? verdictLabel : "—"} accent={isFake ? "#FF3860" : "#00C853"} />
          <Stat label="Fake %" value={hasVerdict ? `${fakePercent.toFixed(1)}%` : "—"} accent="#FF3860" />
          <Stat label="Real %" value={hasVerdict ? `${realPercent.toFixed(1)}%` : "—"} accent="#00C853" />
          <Stat label="Total Frames" value={result.totalFrames != null ? String(result.totalFrames) : "—"} />
          <Stat label="Frames Analyzed" value={result.framesAnalyzed != null ? String(result.framesAnalyzed) : "—"} />
        </div>
      </div>

      {/* B. CONFIDENCE BREAKDOWN */}
      {hasVerdict && (
        <div className="glass rounded-2xl p-5 sm:p-6">
          <h3 className="font-display font-semibold text-lg mb-4">Model Confidence Breakdown</h3>

          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs font-mono mb-1.5">
                <span style={{ color: "#FF3860" }}>Fake</span>
                <span className="font-bold" style={{ color: "#FF3860" }}>{fakePercent.toFixed(1)}%</span>
              </div>
              <div className="h-3 w-full rounded overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                <div
                  className="h-full transition-all duration-[800ms] ease-out"
                  style={{ width: animate ? `${fakeScoreRaw * 100}%` : "0%", background: "#FF3860" }}
                />
              </div>
            </div>
            <div>
              <div className="flex justify-between text-xs font-mono mb-1.5">
                <span style={{ color: "#00C853" }}>Real</span>
                <span className="font-bold" style={{ color: "#00C853" }}>{realPercent.toFixed(1)}%</span>
              </div>
              <div className="h-3 w-full rounded overflow-hidden" style={{ background: "rgba(255,255,255,0.06)" }}>
                <div
                  className="h-full transition-all duration-[800ms] ease-out"
                  style={{ width: animate ? `${realScoreRaw * 100}%` : "0%", background: "#00C853" }}
                />
              </div>
            </div>
          </div>
        </div>
      )}

      {/* C. RAW HF TRANSPARENCY */}
      <div className="glass rounded-2xl p-5 sm:p-6">
        <div className="flex items-start justify-between gap-3 flex-wrap mb-1">
          <div>
            <h3 className="font-display font-semibold text-lg">📡 Raw HuggingFace Model Output</h3>
            <p className="text-xs text-muted-foreground mt-0.5">Unmodified response from the AI model — what you see matches exactly.</p>
          </div>
          <button
            onClick={copyRaw}
            className="inline-flex items-center gap-1.5 rounded-md border border-cyan/40 px-3 py-1.5 text-xs font-mono text-cyan hover:bg-cyan/10 transition"
          >
            <Copy className="h-3.5 w-3.5" /> Copy Raw JSON
          </button>
        </div>
        <pre
          className="mt-3 rounded-md p-4 text-[11px] sm:text-xs font-mono leading-relaxed overflow-x-auto"
          style={{ background: "#0A192F", color: "#00D4FF", border: "1px solid #1f2a44" }}
        >
{rawHfJson}
        </pre>
        <p className="mt-3 text-[11px] text-muted-foreground leading-relaxed">
          VerifAI displays these values directly. Percentage = confidence × 100. Trust Score = Real confidence × 100.
        </p>
      </div>

      {/* D. GEMINI EXPLANATION */}
      {hasVerdict && (
        <GeminiExplanation
          verdict={verdictLabel as "FAKE" | "REAL"}
          fakePercent={fakePercent}
          realPercent={realPercent}
          trustScore={trustScore}
        />
      )}

      {/* E. ACTIONS */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button
          onClick={onPdf}
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-5 py-3 text-sm font-bold min-h-[44px] glow-cyan hover:glow-cyan-strong transition"
        >
          <FileText className="h-4 w-4" /> 📄 Download PDF Report
        </button>
        <Link
          to="/community"
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-md border border-cyan/40 text-cyan px-5 py-3 text-sm font-semibold min-h-[44px] hover:bg-cyan/10 transition"
        >
          <Megaphone className="h-4 w-4" /> 📢 Submit to Community
        </Link>
        <Link
          to="/laws"
          className="flex-1 inline-flex items-center justify-center gap-2 rounded-md border border-cyan/40 text-cyan px-5 py-3 text-sm font-semibold min-h-[44px] hover:bg-cyan/10 transition"
        >
          <Scale className="h-4 w-4" /> ⚖️ View Legal Options
        </Link>
      </div>
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: string }) {
  return (
    <div className="rounded-lg p-3" style={{ background: "rgba(255,255,255,0.04)", border: "1px solid rgba(255,255,255,0.06)" }}>
      <div className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground">{label}</div>
      <div className="mt-1 font-display font-bold text-lg sm:text-xl truncate" style={accent ? { color: accent } : undefined}>{value}</div>
    </div>
  );
}

function GeminiExplanation({
  verdict,
  fakePercent,
  realPercent,
  trustScore,
}: {
  verdict: "FAKE" | "REAL";
  fakePercent: number;
  realPercent: number;
  trustScore: number;
}) {
  const ask = useServerFn(explainVerdict);
  const [bn, setBn] = useState("");
  const [en, setEn] = useState("");
  const [busy, setBusy] = useState(true);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    let cancel = false;
    setBusy(true);
    setErr(null);
    ask({ data: { verdict, fakePercent, realPercent, trustScore } })
      .then((r: { bn: string; en: string }) => {
        if (cancel) return;
        setBn(r.bn);
        setEn(r.en);
      })
      .catch((e: any) => {
        if (!cancel) setErr(e?.message ?? "AI explanation unavailable. See raw data above.");
      })
      .finally(() => {
        if (!cancel) setBusy(false);
      });
    return () => {
      cancel = true;
    };
  }, [ask, verdict, fakePercent, realPercent, trustScore]);

  return (
    <div
      className="rounded-2xl p-5 sm:p-6"
      style={{
        background: "#0A192F",
        borderLeft: "4px solid #00D4FF",
        border: "1px solid rgba(0,212,255,0.25)",
        borderLeftWidth: "4px",
      }}
    >
      <div className="flex items-center gap-2 flex-wrap">
        <Bot className="h-5 w-5" style={{ color: "#00D4FF" }} />
        <h3 className="font-display font-bold text-lg">🤖 AI Forensic Explanation</h3>
        <span
          className="inline-flex items-center gap-1 text-[10px] font-mono uppercase tracking-widest rounded px-2 py-0.5"
          style={{ color: "#00D4FF", border: "1px solid rgba(0,212,255,0.4)" }}
        >
          <Sparkles className="h-3 w-3" /> Powered by Google Gemini
        </span>
      </div>

      {busy && (
        <div className="mt-4 font-mono text-sm" style={{ color: "#00D4FF" }}>
          <span className="animate-pulse">Generating…</span>
          <span className="inline-block w-1.5 h-4 ml-1 align-middle animate-pulse" style={{ background: "#00D4FF" }} />
        </div>
      )}

      {!busy && err && (
        <p className="mt-4 text-sm text-muted-foreground">AI explanation unavailable. See raw data above.</p>
      )}

      {!busy && !err && (
        <div className="mt-4 grid md:grid-cols-2 gap-4">
          <div className="rounded-lg p-4" style={{ background: "rgba(0,212,255,0.06)" }}>
            <div className="text-[10px] uppercase tracking-widest font-mono mb-2" style={{ color: "#00D4FF" }}>🇧🇩 বাংলা</div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap font-bangla">{bn}</p>
          </div>
          <div className="rounded-lg p-4" style={{ background: "rgba(255,255,255,0.04)" }}>
            <div className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground mb-2">🇬🇧 English</div>
            <p className="text-sm leading-relaxed whitespace-pre-wrap">{en}</p>
          </div>
        </div>
      )}
    </div>
  );
}
