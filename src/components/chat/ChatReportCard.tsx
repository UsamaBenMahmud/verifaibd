import { ShieldCheck } from "lucide-react";
import type { ChatLanguage, ChatVideoAnalysisPayload } from "@/lib/chat/types";

function tr(lang: ChatLanguage, en: string, bn: string, banglish: string): string {
  if (lang === "bn") return bn;
  if (lang === "banglish") return banglish;
  return en;
}

const VERDICT_STYLE = {
  LIKELY_FAKE: {
    en: "Likely Fake",
    bn: "সম্ভবত ভুয়া",
    banglish: "Shombhoboto Fake",
    cls: "border-fake/50 text-fake bg-fake/10",
    barCls: "bg-fake",
  },
  LIKELY_REAL: {
    en: "Likely Real",
    bn: "সম্ভবত আসল",
    banglish: "Shombhoboto Asol",
    cls: "border-real/50 text-real bg-real/10",
    barCls: "bg-real",
  },
  UNCERTAIN: {
    en: "Uncertain",
    bn: "অনিশ্চিত",
    banglish: "Onishchit",
    cls: "border-uncertain/50 text-uncertain bg-uncertain/10",
    barCls: "bg-uncertain",
  },
} as const;

export function ChatReportCard({
  result,
  fileName,
  lang,
}: {
  result: ChatVideoAnalysisPayload;
  fileName?: string;
  lang: ChatLanguage;
}) {
  const badge = VERDICT_STYLE[result.verdict];
  const rep = result.report;
  const confidencePct = Math.round(
    (result.verdict === "LIKELY_FAKE"
      ? result.fake_probability
      : result.verdict === "LIKELY_REAL"
        ? result.real_probability
        : Math.max(result.fake_probability, result.real_probability)) * 100,
  );

  const metrics: Array<[string, string]> = [
    [tr(lang, "Trust Score", "ট্রাস্ট স্কোর", "Trust Score"), `${result.trust_score}/100`],
    [
      tr(lang, "Fake Prob.", "ভুয়া সম্ভাবনা", "Fake Prob."),
      `${(result.fake_probability * 100).toFixed(1)}%`,
    ],
    [
      tr(lang, "Real Prob.", "আসল সম্ভাবনা", "Real Prob."),
      `${(result.real_probability * 100).toFixed(1)}%`,
    ],
    [
      tr(lang, "Processing", "প্রসেসিং", "Processing"),
      `${(result.processing_ms / 1000).toFixed(2)}s`,
    ],
  ];

  if (rep.frames_analyzed !== undefined) {
    metrics.push([tr(lang, "Frames", "ফ্রেম", "Frames"), String(rep.frames_analyzed)]);
  }
  if (rep.resolution) {
    metrics.push([tr(lang, "Resolution", "রেজোলিউশন", "Resolution"), rep.resolution]);
  }
  if (rep.duration_s !== undefined) {
    metrics.push([tr(lang, "Duration", "দৈর্ঘ্য", "Duration"), `${rep.duration_s.toFixed(1)}s`]);
  }
  if (rep.fps !== undefined) {
    metrics.push(["FPS", String(rep.fps)]);
  }
  if (rep.audio_used !== undefined) {
    metrics.push([
      tr(lang, "Audio branch", "অডিও শাখা", "Audio branch"),
      rep.audio_used ? tr(lang, "Yes", "হ্যাঁ", "Yes") : tr(lang, "No", "না", "No"),
    ]);
  }

  return (
    <div className="mt-3 rounded-2xl border border-border bg-bg-surface/80 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${badge.cls}`}>
            {tr(lang, badge.en, badge.bn, badge.banglish)}
          </span>
          {fileName && (
            <span className="text-xs font-mono text-muted-foreground truncate max-w-[200px]">
              {fileName}
            </span>
          )}
        </div>
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-mono text-cyan">
          {result.model_version}
        </span>
      </div>

      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px] font-mono text-muted-foreground">
          <span>{tr(lang, "Model Confidence", "মডেল আত্মবিশ্বাস", "Model Confidence")}</span>
          <span>{confidencePct}%</span>
        </div>
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <div
            className={`h-full transition-all ${badge.barCls}`}
            style={{ width: `${Math.max(4, Math.min(100, confidencePct))}%` }}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {metrics.map(([label, val]) => (
          <div key={label} className="rounded-xl border border-border bg-background/50 px-3 py-2">
            <div className="text-[11px] text-muted-foreground">{label}</div>
            <div className="font-mono text-sm font-semibold text-foreground">{val}</div>
          </div>
        ))}
      </div>

      {rep.signals && (
        <div className="flex flex-wrap gap-2 text-xs">
          {Object.entries(rep.signals).map(([k, val]) =>
            val === undefined ? null : (
              <span
                key={k}
                className="rounded-lg border border-border bg-background/50 px-2.5 py-1 font-mono"
              >
                {k}: {(val * 100).toFixed(1)}%
              </span>
            ),
          )}
        </div>
      )}

      {rep.space_note && (
        <p className="text-xs text-muted-foreground border-l-2 border-cyan pl-2.5">
          {rep.space_note}
        </p>
      )}

      <div className="rounded-xl border border-border bg-background/40 px-3 py-2 text-[11px] font-mono text-muted-foreground space-y-1">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1 text-real">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
            {tr(
              lang,
              "Media deleted from memory",
              "মিডিয়া মেমরি থেকে মুছে ফেলা হয়েছে",
              "Media memory theke delete hoyeche",
            )}
          </span>
          <span>
            {tr(
              lang,
              `Preview cost: ${result.credit_preview.estimated_credits} credit(s) · 0 deducted`,
              `প্রিভিউ খরচ: ${result.credit_preview.estimated_credits} ক্রেডিট · ০ কাটা হয়েছে`,
              `Preview cost: ${result.credit_preview.estimated_credits} credit · 0 deducted`,
            )}
          </span>
        </div>
        <div className="truncate">SHA-256: {result.media_sha256}</div>
      </div>
    </div>
  );
}
