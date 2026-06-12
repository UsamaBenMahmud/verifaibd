// Compact verdict card for image analysis on /detect.
// Full breakdown (all 18+ generators, PDF report) lives at /detect-image-ai.
import { Link } from "@tanstack/react-router";
import { Loader2, Sparkles, RotateCw, ArrowRight, Cpu } from "lucide-react";
import type { ImageAnalysis, GeneratorEstimate } from "@/lib/imageAi.functions";
import type { HfImageResult, HfStatus } from "./ImageDetectPanel";
import { useLang, t } from "@/lib/i18n";

const META: Record<ImageAnalysis["verdict"], { emoji: string; en: string; bn: string; cls: string; bar: string }> = {
  ai: { emoji: "🤖", en: "AI-Generated", bn: "AI দিয়ে তৈরি", cls: "border-danger/40 bg-danger/10 text-danger", bar: "bg-danger" },
  authentic: { emoji: "✅", en: "Likely Authentic", bn: "সম্ভবত আসল", cls: "border-safe/40 bg-safe/10 text-safe", bar: "bg-safe" },
  uncertain: { emoji: "⚠️", en: "Uncertain", bn: "অনিশ্চিত", cls: "border-warning/40 bg-warning/10 text-warning", bar: "bg-warning" },
};

const CONF_LABEL: Record<"high" | "medium" | "low", { en: string; bn: string }> = {
  high: { en: "High confidence", bn: "উচ্চ আত্মবিশ্বাস" },
  medium: { en: "Medium confidence", bn: "মাঝারি আত্মবিশ্বাস" },
  low: { en: "Low confidence", bn: "কম আত্মবিশ্বাস" },
};

export function ImageResultCard({
  result,
  preview,
  explanation,
  explaining,
  estimate,
  estimating,
  hf,
  hfStatus,
  onReset,
}: {
  result: ImageAnalysis;
  preview: string | null;
  explanation: { bn: string; en: string } | null;
  explaining: boolean;
  estimate: GeneratorEstimate;
  estimating: boolean;
  hf: HfImageResult | null;
  hfStatus: HfStatus;
  onReset: () => void;
}) {
  const { lang } = useLang();
  const m = META[result.verdict];
  const aiPct = Math.round(result.overallAiScore * 100);

  return (
    <div className="glass rounded-2xl p-6 sm:p-8 space-y-5">
      {/* Verdict banner */}
      <div className={`rounded-xl border p-4 flex items-center gap-4 ${m.cls}`}>
        <span className="text-3xl">{m.emoji}</span>
        <div className="flex-1 min-w-0">
          <div className="font-display text-xl sm:text-2xl font-bold">{t(m.en, m.bn, lang)}</div>
          <div className="text-xs opacity-90 mt-0.5">
            {t("Confidence", "আত্মবিশ্বাস", lang)}: {result.confidencePct}%
          </div>
        </div>
        {preview && (
          <img src={preview} alt="Analyzed" className="h-16 w-16 rounded-lg object-cover border border-[color:var(--border)] shrink-0" />
        )}
      </div>

      {/* AI score bar */}
      <div>
        <div className="flex justify-between text-xs font-mono text-muted-foreground mb-1.5">
          <span>{t("AI-generation score", "AI-জেনারেশন স্কোর", lang)}</span>
          <span>{aiPct}%</span>
        </div>
        <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
          <div className={`h-full ${m.bar} transition-all duration-700`} style={{ width: `${aiPct}%` }} />
        </div>
      </div>

      {/* VerifAI Hugging Face deepfake model */}
      <div className="rounded-lg border border-violet/30 bg-violet/5 p-4">
        <div className="flex items-center justify-between mb-2 gap-2 flex-wrap">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-violet" />
            {t("VerifAI deepfake model", "VerifAI ডিপফেক মডেল", lang)}
          </div>
          {hf && (
            <span className="text-[10px] font-mono text-muted-foreground/70 truncate max-w-[200px]">{hf.model_version}</span>
          )}
        </div>
        {hfStatus === "loading" ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-violet" />
            {t("Running our deepfake model… (may take ~20s)", "আমাদের ডিপফেক মডেল চলছে… (~২০ সেকেন্ড লাগতে পারে)", lang)}
          </div>
        ) : hf ? (
          <div className="space-y-2">
            <div className="text-sm">
              <span className="mr-1">{hf.verdict_label === "FAKE" ? "🚨" : "✅"}</span>
              <span className={`font-semibold ${hf.verdict_label === "FAKE" ? "text-danger" : "text-safe"}`}>
                {lang === "bn" && hf.verdict_bn ? hf.verdict_bn : hf.verdict}
              </span>{" "}
              <span className="text-muted-foreground">
                — {hf.confidence}% {t("confidence", "আত্মবিশ্বাস", lang)}
              </span>
            </div>
            <div>
              <div className="flex justify-between text-xs font-mono text-muted-foreground mb-1">
                <span>{t("Fake probability", "ফেক সম্ভাবনা", lang)}</span>
                <span>{Math.round(hf.fake_probability * 100)}%</span>
              </div>
              <div className="h-2 w-full bg-muted rounded-full overflow-hidden">
                <div
                  className={`h-full ${hf.verdict_label === "FAKE" ? "bg-danger" : "bg-safe"} transition-all duration-700`}
                  style={{ width: `${Math.round(hf.fake_probability * 100)}%` }}
                />
              </div>
            </div>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t(
              "Deepfake model check unavailable for this image (the model may be waking up — try again).",
              "এই ছবির জন্য ডিপফেক মডেল চেক পাওয়া যায়নি (মডেল চালু হচ্ছে — আবার চেষ্টা করুন)।",
              lang,
            )}
          </p>
        )}
      </div>


      {/* Generator attribution */}
      {result.verdict === "ai" && (
        <div className="rounded-lg border border-[color:var(--border)] p-4">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
            {t("Which AI model?", "কোন AI মডেল?", lang)}
          </div>
          {result.topGenerator ? (
            <div className="text-sm">
              <span className="font-semibold text-cyan">{result.topGenerator.label}</span>{" "}
              <span className="text-muted-foreground">
                — {Math.round(result.topGenerator.score * 100)}% {t("signature match", "স্বাক্ষর মিল", lang)}
              </span>
            </div>
          ) : estimating ? (
            <div className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin text-cyan" />
              {t("Running AI visual estimate…", "AI ভিজ্যুয়াল অনুমান চলছে…", lang)}
            </div>
          ) : estimate && estimate.id !== "unknown" ? (
            <div className="space-y-1.5">
              <div className="text-sm">
                <span className="mr-1">{estimate.emoji}</span>
                <span className="font-semibold text-cyan">{estimate.label}</span>{" "}
                <span className="text-[10px] font-mono uppercase tracking-wider rounded border border-warning/40 text-warning px-1.5 py-0.5 ml-1">
                  <Sparkles className="inline h-3 w-3 mr-0.5 -mt-0.5" />
                  {t("AI visual estimate", "AI ভিজ্যুয়াল অনুমান", lang)} · {t(CONF_LABEL[estimate.confidence].en, CONF_LABEL[estimate.confidence].bn, lang)}
                </span>
              </div>
              <p className="text-xs text-muted-foreground">{lang === "bn" ? estimate.reasonBn : estimate.reasonEn}</p>
              <p className="text-[10px] text-muted-foreground/70">
                {t("Visual estimate only — not a confirmed fingerprint.", "শুধুমাত্র ভিজ্যুয়াল অনুমান — নিশ্চিত ফিঙ্গারপ্রিন্ট নয়।", lang)}
              </p>
            </div>
          ) : (
            <p className="text-sm text-muted-foreground">
              {t(
                "Not available — AI generation confirmed, but no specific model could be fingerprinted.",
                "পাওয়া যায়নি — AI জেনারেশন নিশ্চিত, কিন্তু নির্দিষ্ট মডেল শনাক্ত করা যায়নি।",
                lang,
              )}
            </p>
          )}
        </div>
      )}

      {/* Bilingual explanation */}
      <div className="rounded-lg border border-[color:var(--border)] p-4">
        <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
          {t("What this means", "এর অর্থ কী", lang)}
        </div>
        {explaining ? (
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin text-cyan" />
            {t("Generating explanation…", "ব্যাখ্যা তৈরি হচ্ছে…", lang)}
          </div>
        ) : explanation ? (
          <div className="space-y-2 text-sm">
            <p style={{ fontFamily: "var(--font-bangla)" }}>{explanation.bn}</p>
            <p className="text-muted-foreground">{explanation.en}</p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            {t("Explanation unavailable.", "ব্যাখ্যা পাওয়া যায়নি।", lang)}
          </p>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <Link
          to="/detect-image-ai"
          className="inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan"
        >
          {t("Full Image Detector", "সম্পূর্ণ ছবি ডিটেক্টর", lang)} <ArrowRight className="h-4 w-4" />
        </Link>
        <button
          onClick={onReset}
          className="inline-flex items-center gap-2 rounded-md border border-[color:var(--border)] px-4 py-2 text-sm hover:bg-muted"
        >
          <RotateCw className="h-4 w-4" /> {t("Analyze another", "আরেকটি বিশ্লেষণ", lang)}
        </button>
      </div>
    </div>
  );
}
