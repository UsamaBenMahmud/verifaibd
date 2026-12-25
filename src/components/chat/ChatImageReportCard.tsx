import { useState } from "react";
import { AlertTriangle, Cpu, Eye, Info, ShieldCheck } from "lucide-react";
import { SmoothHeatmapCanvas } from "./SmoothHeatmapCanvas";
import type { ChatImageAnalysisPayload, ChatLanguage } from "@/lib/chat/types";

function tr(lang: ChatLanguage, en: string, bn: string, banglish: string): string {
  if (lang === "bn") return bn;
  if (lang === "banglish") return banglish;
  return en;
}

const ASSESSMENT_STYLE = {
  LIKELY_AI_GENERATED: {
    en: "Likely Deepfake / Manipulated",
    bn: "সম্ভবত ডিপফেক / ম্যানিপুলেটেড",
    banglish: "Shombhoboto Deepfake / Manipulated",
    cls: "border-fake/50 text-fake bg-fake/10",
    barCls: "bg-fake",
  },
  LIKELY_HUMAN_CAPTURED: {
    en: "Likely Authentic",
    bn: "সম্ভবত আসল",
    banglish: "Shombhoboto Authentic",
    cls: "border-real/50 text-real bg-real/10",
    barCls: "bg-real",
  },
  UNCERTAIN: {
    en: "Uncertain",
    bn: "অনিশ্চিত",
    banglish: "Onishchit (Uncertain)",
    cls: "border-uncertain/50 text-uncertain bg-uncertain/10",
    barCls: "bg-uncertain",
  },
  INCONCLUSIVE: {
    en: "Inconclusive",
    bn: "অমীমাংসিত",
    banglish: "Inconclusive",
    cls: "border-highlight/50 text-highlight bg-highlight/10",
    barCls: "bg-highlight",
  },
} as const;

export function ChatImageReportCard({
  result,
  fileName,
  previewUrl,
  lang,
}: {
  result: ChatImageAnalysisPayload;
  fileName?: string;
  previewUrl?: string;
  lang: ChatLanguage;
}) {
  const [viewMode, setViewMode] = useState<"thermal" | "original" | "side-by-side">(
    result.heatmap ? "thermal" : "original",
  );
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.5);
  const badge = ASSESSMENT_STYLE[result.authenticity_assessment];
  const aiPct =
    result.ai_generated_probability !== null
      ? `${(result.ai_generated_probability * 100).toFixed(1)}%`
      : tr(lang, "Unavailable", "অনুপলব্ধ", "Unavailable");
  const manipPct =
    result.manipulation_probability !== null
      ? `${(result.manipulation_probability * 100).toFixed(1)}%`
      : tr(lang, "Unavailable", "অনুপলব্ধ", "Unavailable");
  const confidencePct = result.confidence !== null ? Math.round(result.confidence * 100) : null;
  const limList = lang === "bn" ? result.limitations.bn : result.limitations.en;
  const face = result.face_manipulation_assessment;

  return (
    <div className="mt-3 rounded-2xl border border-border bg-bg-surface/80 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
            {tr(lang, badge.en, badge.bn, badge.banglish)}
          </span>
          {result.forensic_verdict && (
            <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-mono text-foreground">
              {result.forensic_verdict}
            </span>
          )}
          {fileName && (
            <span className="text-xs font-mono text-muted-foreground truncate max-w-[200px]">
              {fileName}
            </span>
          )}
        </div>
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-mono text-cyan">
          {result.model_info.model_id} · {result.model_info.license}
        </span>
      </div>

      {result.model_disagreement && (
        <div className="rounded-xl border border-uncertain/40 bg-uncertain/10 px-3 py-2 text-xs text-uncertain">
          {tr(
            lang,
            "Model Disagreement: AI-generation and manipulation classifiers produced diverging signals. Both scores are shown separately without merging.",
            "মডেল দ্বিমত: এআই-জেনারেশন ও ম্যানিপুলেশন ক্লাসিফায়ার ভিন্ন সংকেত দিয়েছে। কোনো স্কোর একত্র না করেই আলাদা দেখানো হয়েছে।",
            "Model Disagreement: AI-gen ar manipulation model vinno signal diyeche. Alada bhabe dekhanor hoyeche.",
          )}
        </div>
      )}

      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
        <div className="rounded-xl border border-border bg-background/50 px-3 py-2">
          <div className="text-[11px] text-muted-foreground">
            {tr(lang, "AI-Gen Prob.", "এআই সম্ভাবনা", "AI-Gen Prob.")}
          </div>
          <div className="font-mono text-sm font-semibold text-foreground">{aiPct}</div>
        </div>
        <div className="rounded-xl border border-border bg-background/50 px-3 py-2">
          <div className="text-[11px] text-muted-foreground">
            {tr(lang, "Manipulation Prob.", "ম্যানিপুলেশন", "Manipulation")}
          </div>
          <div className="font-mono text-sm font-semibold text-foreground">{manipPct}</div>
        </div>
        <div className="rounded-xl border border-border bg-background/50 px-3 py-2">
          <div className="text-[11px] text-muted-foreground">
            {tr(lang, "Confidence", "আত্মবিশ্বাস", "Confidence")}
          </div>
          <div className="font-mono text-sm font-semibold text-foreground">
            {confidencePct !== null ? `${confidencePct}%` : tr(lang, "N/A", "প্রযোজ্য নয়", "N/A")}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-background/50 px-3 py-2">
          <div className="text-[11px] text-muted-foreground">
            {tr(lang, "Resolution", "রেজোলিউশন", "Resolution")}
          </div>
          <div className="font-mono text-sm font-semibold text-foreground">
            {result.width}×{result.height}
          </div>
        </div>
        <div className="rounded-xl border border-border bg-background/50 px-3 py-2">
          <div className="text-[11px] text-muted-foreground">
            {tr(lang, "Format", "ফরম্যাট", "Format")}
          </div>
          <div className="font-mono text-sm font-semibold text-foreground uppercase">
            {result.format}
          </div>
        </div>
      </div>

      {face && (
        <div className="rounded-xl border border-border bg-background/40 px-3 py-2 space-y-0.5">
          <div className="flex flex-wrap items-center justify-between gap-1 text-xs font-medium text-foreground">
            <span>
              {tr(
                lang,
                "Face Manipulation Assessment:",
                "ফেস ম্যানিপুলেশন মূল্যায়ন:",
                "Face Manipulation Assessment:",
              )}{" "}
              {lang === "bn" ? face.label_bn : face.label_en}
            </span>
          </div>
          <p className="text-[11px] text-muted-foreground">
            {lang === "bn" ? face.detail_bn : face.detail_en}
          </p>
        </div>
      )}

      {(previewUrl || result.heatmap) && (
        <div className="rounded-xl border border-border bg-background/40 p-3 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground">
            <span className="uppercase tracking-wider">
              {tr(
                lang,
                "Preview & Suspicious Region Heatmap",
                "প্রিভিউ ও সাসপিশাস রিজিয়ন হিটম্যাপ",
                "Preview & Suspicious Region Heatmap",
              )}
            </span>
            {result.heatmap && (
              <div className="flex flex-wrap gap-1">
                {(["original", "thermal", "side-by-side"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                      viewMode === mode
                        ? "border-cyan bg-cyan/15 text-cyan"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {mode === "original"
                      ? "Original Image"
                      : mode === "thermal"
                        ? "Thermal Heatmap"
                        : "Side-by-side"}
                  </button>
                ))}
              </div>
            )}
          </div>
          {viewMode === "side-by-side" && result.heatmap ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="relative overflow-hidden rounded-lg border border-border bg-background/60">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={fileName ?? "Original image"}
                    className="block h-auto w-full object-contain"
                  />
                ) : (
                  <div className="flex h-32 items-center justify-center text-[11px] text-muted-foreground">
                    Original
                  </div>
                )}
              </div>
              <div className="relative overflow-hidden rounded-lg border border-border bg-background/60">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={fileName ?? "Thermal overlay"}
                    className="block h-auto w-full object-contain"
                  />
                )}
                <SmoothHeatmapCanvas
                  cells={result.heatmap.cells}
                  rows={result.heatmap.rows}
                  cols={result.heatmap.cols}
                  opacity={heatmapOpacity}
                />
              </div>
            </div>
          ) : (
            <div className="relative mx-auto w-full max-w-[280px] overflow-hidden rounded-lg border border-border bg-background/60">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={fileName ?? "Uploaded forensic image preview"}
                  className="block h-auto w-full object-contain"
                />
              ) : (
                <div className="flex h-40 w-full items-center justify-center text-[11px] text-muted-foreground">
                  {tr(lang, "Session preview only", "সেশন প্রিভিউ", "Session preview")}
                </div>
              )}
              {viewMode === "thermal" && result.heatmap && (
                <SmoothHeatmapCanvas
                  cells={result.heatmap.cells}
                  rows={result.heatmap.rows}
                  cols={result.heatmap.cols}
                  opacity={heatmapOpacity}
                />
              )}
            </div>
          )}
          {result.heatmap && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span className="font-medium text-foreground">
                  Heuristic Thermal Spatial Variance — Not Proof of Manipulation
                </span>
                <label className="flex items-center gap-1.5">
                  Opacity
                  <input
                    type="range"
                    min={0.1}
                    max={0.9}
                    step={0.05}
                    value={heatmapOpacity}
                    onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                  />
                </label>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
                <span>LOW RESPONSE</span>
                <div
                  className="h-2 flex-1 rounded-full"
                  style={{
                    background:
                      "linear-gradient(90deg, #0d0829 0%, #1e40af 20%, #06b6d4 42%, #22c55e 58%, #eab308 75%, #ef4444 90%, #fffadc 100%)",
                  }}
                />
                <span>HIGH RESPONSE</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {lang === "bn" ? result.heatmap.disclaimer_bn : result.heatmap.disclaimer_en}
              </p>
            </div>
          )}
        </div>
      )}

      {confidencePct !== null && (
        <div className="space-y-1">
          <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
            <span>
              {tr(lang, "Classifier Confidence", "ক্লাসিফায়ার আত্মবিশ্বাস", "Classifier Confidence")}
            </span>
            <span>{confidencePct}%</span>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <div
              className={`h-full transition-all ${badge.barCls}`}
              style={{ width: `${Math.max(4, Math.min(100, confidencePct))}%` }}
            />
          </div>
        </div>
      )}

      <div className="space-y-1.5">
        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono text-muted-foreground">
          <span className="uppercase tracking-wider">
            {tr(
              lang,
              "Observed Container & Metadata Signals",
              "পর্যবেক্ষিত কন্টেইনার ও মেটাডেটা সংকেত",
              "Observed Container & Metadata Signals",
            )}
          </span>
          <span className="normal-case">
            {tr(
              lang,
              "Indicators only — not standalone proof of tampering",
              "কেবল সংকেত — এককভাবে পরিবর্তনের প্রমাণ নয়",
              "Sudhu signal — standalone proof na",
            )}
          </span>
        </div>
        <div className="space-y-1.5">
          {result.manipulation_indicators.map((ind) => (
            <div
              key={ind.code}
              className="rounded-xl border border-border bg-background/50 px-3 py-2 text-xs space-y-0.5"
            >
              <div className="flex items-center gap-1.5 font-medium text-foreground">
                {ind.severity === "warning" ? (
                  <AlertTriangle className="h-3.5 w-3.5 text-uncertain shrink-0" aria-hidden />
                ) : (
                  <Info className="h-3.5 w-3.5 text-cyan shrink-0" aria-hidden />
                )}
                <span>{lang === "bn" ? ind.label_bn : ind.label_en}</span>
              </div>
              <p className="text-muted-foreground leading-relaxed">
                {lang === "bn" ? ind.detail_bn : ind.detail_en}
              </p>
            </div>
          ))}
        </div>
      </div>

      <div className="rounded-xl border border-border bg-background/40 px-3 py-2 text-[11px] text-muted-foreground space-y-1">
        <div className="flex items-center gap-1.5 font-mono text-foreground">
          <Cpu className="h-3.5 w-3.5 text-cyan shrink-0" aria-hidden />
          <span>
            {result.model_info.provider} · {result.model_info.inference_status}
          </span>
        </div>
        <ul className="list-disc pl-4 space-y-0.5">
          {limList.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </div>

      <div className="rounded-xl border border-border bg-background/40 px-3 py-2 text-[11px] font-mono text-muted-foreground space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-real">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            {tr(
              lang,
              "Image deleted from memory",
              "ছবি মেমরি থেকে মুছে ফেলা হয়েছে",
              "Image memory theke delete hoyeche",
            )}
          </span>
          <span>
            {result.credit_preview.mode === "live_enforced"
              ? tr(
                  lang,
                  `Cost: ${result.credit_preview.real_credits_deducted} cr deducted`,
                  `খরচ: ${result.credit_preview.real_credits_deducted} ক্রেডিট কাটা হয়েছে`,
                  `Cost: ${result.credit_preview.real_credits_deducted} cr deducted`,
                )
              : tr(
                  lang,
                  `Preview cost: ${result.credit_preview.estimated_credits ?? "N/A"} cr · 0 deducted`,
                  `প্রিভিউ খরচ: ${result.credit_preview.estimated_credits ?? "N/A"} ক্রেডিট · ০ কাটা হয়েছে`,
                  `Preview cost: ${result.credit_preview.estimated_credits ?? "N/A"} cr · 0 deducted`,
                )}
          </span>
        </div>
        {result.receipt && (
          <div className="truncate text-cyan">
            Receipt {result.receipt.id} · {result.receipt.key_id}
          </div>
        )}
        <div className="truncate">SHA-256: {result.media_sha256}</div>
      </div>
    </div>
  );
}
