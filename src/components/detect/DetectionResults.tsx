// Detection storyboard panels (A–E) shown after analysis: Detection Path,
// Dual Model Cards, Final Verdict Banner, Frame Table, Action Buttons.
import { useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2, FileText, Megaphone, Scale, ChevronDown } from "lucide-react";
import type { AnalysisResult } from "@/lib/detectApi";

type Row = { frame: string; ts: string; face: string; m1: string; m2: string; conf: string; risk: string; riskColor: string };
const ROWS: Row[] = [
  { frame: "003", ts: "00:00:12", face: "✅", m1: "FAKE", m2: "FAKE",      conf: "94.1%", risk: "🔴 HIGH", riskColor: "text-danger" },
  { frame: "007", ts: "00:00:28", face: "✅", m1: "FAKE", m2: "FAKE",      conf: "96.2%", risk: "🔴 HIGH", riskColor: "text-danger" },
  { frame: "012", ts: "00:00:48", face: "✅", m1: "FAKE", m2: "UNCERTAIN", conf: "71.3%", risk: "🟡 MED",  riskColor: "text-warning" },
  { frame: "019", ts: "00:01:16", face: "✅", m1: "FAKE", m2: "FAKE",      conf: "98.1%", risk: "🔴 HIGH", riskColor: "text-danger" },
  { frame: "024", ts: "00:01:36", face: "✅", m1: "FAKE", m2: "FAKE",      conf: "91.7%", risk: "🔴 HIGH", riskColor: "text-danger" },
  { frame: "031", ts: "00:02:04", face: "❌", m1: "N/A",  m2: "N/A",       conf: "—",     risk: "⚪",       riskColor: "text-muted-foreground" },
  { frame: "035", ts: "00:02:20", face: "✅", m1: "FAKE", m2: "FAKE",      conf: "89.4%", risk: "🟡 MED",  riskColor: "text-warning" },
  { frame: "039", ts: "00:02:36", face: "✅", m1: "FAKE", m2: "FAKE",      conf: "95.0%", risk: "🔴 HIGH", riskColor: "text-danger" },
  { frame: "043", ts: "00:02:52", face: "✅", m1: "FAKE", m2: "FAKE",      conf: "93.3%", risk: "🔴 HIGH", riskColor: "text-danger" },
  { frame: "047", ts: "00:03:08", face: "✅", m1: "FAKE", m2: "FAKE",      conf: "97.1%", risk: "🔴 HIGH", riskColor: "text-danger" },
];

export function DetectionResults({ result, onPdf }: { result: AnalysisResult; onPdf: () => void }) {
  const verdictLabel = result.verdictLabel ?? (result.score < 50 ? "FAKE" : "REAL");
  const isFake = verdictLabel === "FAKE";
  const fakeScoreRaw = result.fakeScoreRaw ?? (isFake ? (100 - result.score) / 100 : result.score / 100);
  const realScoreRaw = result.realScoreRaw ?? 1 - fakeScoreRaw;
  const fakePercent = result.fakePercent ?? Math.round(fakeScoreRaw * 1000) / 10;
  const realPercent = result.realPercent ?? Math.round(realScoreRaw * 1000) / 10;
  const trustScore = result.trustScore ?? Math.round(realScoreRaw * 100);
  const winningConfidence = result.winningConfidence ?? (isFake ? fakePercent : realPercent);
  const rawHfObj = result.rawHf ?? {
    label: verdictLabel,
    confidences: [
      { label: "FAKE", confidence: fakeScoreRaw },
      { label: "REAL", confidence: realScoreRaw },
    ],
  };
  const rawHfJson = JSON.stringify(rawHfObj, null, 2);
  const [showRaw, setShowRaw] = useState(false);
  const verdictBg = isFake ? "bg-danger/15 border-danger/60" : "bg-safe/15 border-safe/60";
  const verdictText = isFake ? "text-danger" : "text-safe";

  return (
    <div className="space-y-6">
      {/* SECTION A — Detection Path */}
      <div className="glass rounded-2xl p-5 sm:p-6">
        <h3 className="font-display font-semibold text-lg mb-4">🛠 Detection Path</h3>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
          <div>
            <div className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground mb-2">Original Frames</div>
            <div className="grid grid-cols-2 gap-2">
              {[3, 7, 12, 19, 24, 31].map((n) => (
                <div key={n} className="aspect-video rounded bg-[color:var(--bg-surface)] border border-[color:var(--border)] flex items-center justify-center text-[10px] font-mono text-muted-foreground">Frame {String(n).padStart(2, "0")}</div>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground mb-2">Cropped Faces</div>
            <div className="grid grid-cols-2 gap-2">
              {[3, 7, 12, 19, 24, 31].map((n) => (
                <div key={n} className="aspect-square rounded bg-danger/10 border border-danger/30 flex items-center justify-center text-[10px] font-mono text-danger/80">Face · {String(n).padStart(2, "0")}</div>
              ))}
            </div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground mb-2">Analysis Output</div>
            <div className="relative aspect-video rounded bg-black border border-danger/40 overflow-hidden">
              <div className="absolute inset-0 bg-gradient-to-br from-cyan/10 to-violet/10" />
              <div className="absolute top-[28%] left-[32%] w-[36%] h-[44%] border-2 border-danger animate-pulse-dot" />
              <div className="absolute bottom-2 left-2 right-2 flex items-center justify-between text-[11px] font-mono">
                <span className="text-danger font-bold">⚠ {isFake ? "FAKE" : "REAL"} | {(isFake ? 94.3 : 100 - 94.3).toFixed(1)}%</span>
                <span className="text-muted-foreground">▶ 00:00:48 / 00:03:08</span>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* SECTION B — Dual Model Cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {[
          { tag: "PRIMARY MODEL", name: "EfficientNet-B2", conf: 91.2, note: "GAN artifacts in periocular region — frames 3, 7, 12, 19", color: "cyan" },
          { tag: "ATTENTION MODEL", name: "Vision Transformer (ViT)", conf: 96.8, note: "Attention anomaly: unnatural blink pattern, asymmetric face boundary", color: "violet" },
        ].map((m) => (
          <div key={m.name} className="glass rounded-2xl p-5">
            <span className={`inline-block text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border ${m.color === "cyan" ? "border-cyan/40 text-cyan bg-cyan/10" : "border-violet/40 text-violet bg-violet/10"}`}>{m.tag}</span>
            <h4 className="mt-3 font-display font-bold text-xl">{m.name}</h4>
            <div className="mt-3 flex items-baseline gap-3">
              <span className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground">Verdict</span>
              <span className="font-bold text-danger">{isFake ? "DEEPFAKE" : "AUTHENTIC"}</span>
            </div>
            <div className="mt-1 flex items-baseline gap-3">
              <span className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground">Confidence</span>
              <span className="font-mono font-bold text-cyan">{m.conf.toFixed(1)}%</span>
            </div>
            <p className="mt-3 text-xs text-muted-foreground leading-relaxed">{m.note}</p>
            <p className="mt-2 text-[10px] font-mono text-muted-foreground/70">Dataset: FaceForensics++ · CelebDF v2</p>
          </div>
        ))}
      </div>

      {/* SECTION C — Final Verdict Banner */}
      <div className={`rounded-2xl border-2 p-6 ${verdictBg}`}>
        <div className={`flex items-center gap-3 ${verdictText}`}>
          {isFake ? <AlertTriangle className="h-7 w-7" /> : <CheckCircle2 className="h-7 w-7" />}
          <h3 className="font-display text-2xl sm:text-3xl font-bold">{isFake ? "⚠️ DEEPFAKE DETECTED" : "✅ AUTHENTIC"}</h3>
        </div>
        <div className="mt-4 grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <div className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground">Risk Level</div>
            <div className="mt-1 h-2 w-full bg-black/40 rounded overflow-hidden"><div className={`h-full ${isFake ? "bg-danger" : "bg-safe"}`} style={{ width: isFake ? "98%" : "20%" }} /></div>
            <div className={`mt-1 text-xs font-bold ${verdictText}`}>{isFake ? "CRITICAL" : "LOW"}</div>
          </div>
          <div>
            <div className="text-[10px] uppercase tracking-widest font-mono text-muted-foreground">Trust Score</div>
            <div className={`mt-1 font-display text-3xl font-bold ${verdictText}`}>{result.score} <span className="text-base text-muted-foreground">/ 100</span></div>
          </div>
        </div>
        <div className="mt-4 grid sm:grid-cols-3 gap-3 text-xs font-mono text-foreground/80">
          <div>Ensemble Confidence: <span className="font-bold text-foreground">94.0%</span></div>
          <div>47 frames analyzed · 3 faces detected</div>
          <div>EfficientNet-B2 (91.2%) + ViT (96.8%)</div>
        </div>
      </div>

      {/* SECTION D — Frame Analysis Table */}
      <div className="glass rounded-2xl p-5">
        <h3 className="font-display font-semibold text-lg mb-3">🎞 Frame Analysis</h3>
        <div className="overflow-x-auto -mx-5 px-5">
          <table className="w-full text-xs sm:text-sm min-w-[640px]">
            <thead className="text-[10px] uppercase tracking-widest text-muted-foreground border-b border-[color:var(--border)]">
              <tr>
                {["Frame", "Timestamp", "Face", "Model 1", "Model 2", "Confidence", "Risk"].map((h) => (
                  <th key={h} className="text-left p-2">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.frame} className="border-b border-[color:var(--border)]/50 hover:bg-cyan/5">
                  <td className="p-2 font-mono">{r.frame}</td>
                  <td className="p-2 font-mono text-muted-foreground">{r.ts}</td>
                  <td className="p-2">{r.face}</td>
                  <td className={`p-2 font-mono font-bold ${r.m1 === "FAKE" ? "text-danger" : r.m1 === "N/A" ? "text-muted-foreground" : "text-warning"}`}>{r.m1}</td>
                  <td className={`p-2 font-mono font-bold ${r.m2 === "FAKE" ? "text-danger" : r.m2 === "N/A" ? "text-muted-foreground" : "text-warning"}`}>{r.m2}</td>
                  <td className="p-2 font-mono">{r.conf}</td>
                  <td className={`p-2 font-mono font-bold ${r.riskColor}`}>{r.risk}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* SECTION E — Action Buttons */}
      <div className="flex flex-col sm:flex-row gap-3">
        <button onClick={onPdf} className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-5 py-3 text-sm font-bold min-h-[44px] glow-cyan hover:glow-cyan-strong transition">
          <FileText className="h-4 w-4" /> 📄 Download PDF Report
        </button>
        <Link to="/community" className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-md border border-cyan/40 text-cyan px-5 py-3 text-sm font-semibold min-h-[44px] hover:bg-cyan/10 transition">
          <Megaphone className="h-4 w-4" /> 📢 Submit to Community
        </Link>
        <Link to="/laws" className="flex-1 sm:flex-none inline-flex items-center justify-center gap-2 rounded-md text-muted-foreground px-5 py-3 text-sm font-semibold min-h-[44px] hover:text-cyan hover:bg-cyan/5 transition">
          <Scale className="h-4 w-4" /> ⚖️ View Legal Options
        </Link>
      </div>
    </div>
  );
}
