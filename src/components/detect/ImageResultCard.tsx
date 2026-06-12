// Verdict card for image analysis on /detect — powered exclusively by the
// VerifAI Hugging Face deepfake model.
import { RotateCw, Cpu } from "lucide-react";
import type { HfImageResult } from "./ImageDetectPanel";
import { useLang, t } from "@/lib/i18n";

export function ImageResultCard({
  hf,
  preview,
  onReset,
}: {
  hf: HfImageResult;
  preview: string | null;
  onReset: () => void;
}) {
  const { lang } = useLang();
  const isFake = hf.verdict_label === "FAKE";
  const fakePct = Math.round(hf.fake_probability * 100);
  const realPct = Math.round(hf.real_probability * 100);

  const bannerCls = isFake
    ? "border-danger/40 bg-danger/10 text-danger"
    : "border-safe/40 bg-safe/10 text-safe";

  return (
    <div className="glass rounded-2xl p-6 sm:p-8 space-y-5">
      {/* Verdict banner */}
      <div className={`rounded-xl border p-4 flex items-center gap-4 ${bannerCls}`}>
        <span className="text-3xl">{isFake ? "🚨" : "✅"}</span>
        <div className="flex-1 min-w-0">
          <div className="font-display text-xl sm:text-2xl font-bold">
            {lang === "bn" && hf.verdict_bn ? hf.verdict_bn : hf.verdict}
          </div>
          <div className="text-xs opacity-90 mt-0.5">
            {t("Confidence", "আত্মবিশ্বাস", lang)}: {hf.confidence}%
          </div>
        </div>
        {preview && (
          <img src={preview} alt="Analyzed" className="h-16 w-16 rounded-lg object-cover border border-[color:var(--border)] shrink-0" />
        )}
      </div>

      {/* Model card */}
      <div className="rounded-lg border border-violet/30 bg-violet/5 p-4 space-y-4">
        <div className="flex items-center justify-between gap-2 flex-wrap">
          <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground inline-flex items-center gap-1.5">
            <Cpu className="h-3.5 w-3.5 text-violet" />
            {t("VerifAI deepfake model", "VerifAI ডিপফেক মডেল", lang)}
          </div>
          <span className="text-[10px] font-mono text-muted-foreground/70 truncate max-w-[220px]">{hf.model_version}</span>
        </div>

        <div>
          <div className="flex justify-between text-xs font-mono text-muted-foreground mb-1">
            <span>{t("Fake probability", "ফেক সম্ভাবনা", lang)}</span>
            <span>{fakePct}%</span>
          </div>
          <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
            <div
              className={`h-full ${isFake ? "bg-danger" : "bg-safe"} transition-all duration-700`}
              style={{ width: `${fakePct}%` }}
            />
          </div>
        </div>

        <div>
          <div className="flex justify-between text-xs font-mono text-muted-foreground mb-1">
            <span>{t("Real probability", "আসল সম্ভাবনা", lang)}</span>
            <span>{realPct}%</span>
          </div>
          <div className="h-2.5 w-full bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-cyan transition-all duration-700" style={{ width: `${realPct}%` }} />
          </div>
        </div>

        <div className="flex justify-between text-xs font-mono text-muted-foreground">
          <span>{t("Trust score", "ট্রাস্ট স্কোর", lang)}</span>
          <span className={hf.trust_score >= 50 ? "text-safe" : "text-danger"}>{hf.trust_score}/100</span>
        </div>
      </div>

      {/* What this means */}
      <div className="rounded-lg border border-[color:var(--border)] p-4">
        <div className="text-xs font-mono uppercase tracking-widest text-muted-foreground mb-2">
          {t("What this means", "এর অর্থ কী", lang)}
        </div>
        {isFake ? (
          <div className="space-y-2 text-sm">
            <p style={{ fontFamily: "var(--font-bangla)" }}>
              আমাদের মডেল এই ছবিতে ডিপফেক/AI-ম্যানিপুলেশনের স্বাক্ষর শনাক্ত করেছে ({fakePct}%)। আসল ছবি হিসেবে শেয়ার করবেন না।
            </p>
            <p className="text-muted-foreground">
              Do not share this image as a real photograph. If it is being used to spread misinformation, report it to the platform and the Cyber Crime Unit (02-9512382) or call 999.
            </p>
          </div>
        ) : (
          <div className="space-y-2 text-sm">
            <p style={{ fontFamily: "var(--font-bangla)" }}>
              আমাদের মডেল কোনো উল্লেখযোগ্য ডিপফেক স্বাক্ষর পায়নি (আসল সম্ভাবনা {realPct}%)। তবুও শেয়ারের আগে উৎস যাচাই করুন।
            </p>
            <p className="text-muted-foreground">
              The image appears authentic, but always cross-check the source and date with a reverse image search before sharing as news.
            </p>
          </div>
        )}
      </div>

      {/* Actions */}
      <div className="flex flex-wrap items-center gap-3 pt-1">
        <button
          onClick={onReset}
          className="inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan"
        >
          <RotateCw className="h-4 w-4" /> {t("Analyze another", "আরেকটি বিশ্লেষণ", lang)}
        </button>
      </div>
    </div>
  );
}
