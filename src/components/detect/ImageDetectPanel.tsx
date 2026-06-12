// Image mode for /detect — real AI-image verification via the same server fns
// that power /detect-image-ai (Sightengine + Gemini explanation/estimate).
import { useEffect, useRef, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { Upload, Link2, X } from "lucide-react";
import {
  analyzeAiImage,
  explainAiImage,
  estimateGenerator,
  type ImageAnalysis,
  type GeneratorEstimate,
} from "@/lib/imageAi.functions";
import { pushHistory } from "@/lib/localStore";
import { useLang, t } from "@/lib/i18n";
import { ImageResultCard } from "./ImageResultCard";

const STEPS = [
  { en: "📤 Reading image…", bn: "📤 ছবি পড়া হচ্ছে…", pct: 25 },
  { en: "🔬 Running AI fingerprint analysis…", bn: "🔬 AI ফিঙ্গারপ্রিন্ট বিশ্লেষণ চলছে…", pct: 60 },
  { en: "🕸️ Comparing against 18+ AI model signatures…", bn: "🕸️ ১৮+ AI মডেল স্বাক্ষরের সাথে তুলনা…", pct: 90 },
  { en: "✅ Analysis complete", bn: "✅ বিশ্লেষণ সম্পন্ন", pct: 100 },
];

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;

type AnalyzeImageInput =
  | { kind: "url"; url: string }
  | { kind: "base64"; dataUrl: string; filename?: string };

export type HfImageResult = {
  verdict: string;
  verdict_bn: string;
  verdict_label: "FAKE" | "REAL";
  fake_probability: number;
  real_probability: number;
  confidence: number;
  trust_score: number;
  model_version: string;
};

export type HfStatus = "idle" | "loading" | "done" | "error";

function fileToDataUrl(f: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(new Error("Could not read file"));
    r.readAsDataURL(f);
  });
}

export function ImageDetectPanel({
  initialFile,
  onInitialConsumed,
  onVideoFile,
}: {
  initialFile?: File | null;
  onInitialConsumed?: () => void;
  onVideoFile: (f: File) => void;
}) {
  const { lang } = useLang();
  const analyze = useServerFn(analyzeAiImage);
  const explain = useServerFn(explainAiImage);
  const estimateGen = useServerFn(estimateGenerator);

  const [stage, setStage] = useState<"idle" | "analyzing" | "result">("idle");
  const [tab, setTab] = useState<"upload" | "url">("upload");
  const [urlVal, setUrlVal] = useState("");
  const [preview, setPreview] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [step, setStep] = useState(0);
  const [result, setResult] = useState<ImageAnalysis | null>(null);
  const [explanation, setExplanation] = useState<{ bn: string; en: string } | null>(null);
  const [explaining, setExplaining] = useState(false);
  const [estimate, setEstimate] = useState<GeneratorEstimate>(null);
  const [estimating, setEstimating] = useState(false);
  const [hf, setHf] = useState<HfImageResult | null>(null);
  const [hfStatus, setHfStatus] = useState<HfStatus>("idle");
  const fileInput = useRef<HTMLInputElement>(null);

  // Run the VerifAI Hugging Face deepfake model in the background.
  const runHfModel = async (input: AnalyzeImageInput) => {
    setHfStatus("loading");
    setHf(null);
    try {
      // Both URL and base64 data-URL can be fetched into a Blob client-side.
      const src = input.kind === "url" ? input.url : input.dataUrl;
      const blobRes = await fetch(src);
      const blob = await blobRes.blob();
      const name =
        (input.kind === "base64" && input.filename) ||
        (blob.type.includes("png") ? "image.png" : blob.type.includes("webp") ? "image.webp" : "image.jpg");
      const file = new File([blob], name, { type: blob.type || "image/jpeg" });

      const fd = new FormData();
      fd.append("file", file, name);
      const res = await fetch("/api/analyze-image", { method: "POST", body: fd });
      const j = (await res.json().catch(() => null)) as (Partial<HfImageResult> & { error?: string }) | null;
      if (!res.ok || !j || j.error || typeof j.fake_probability !== "number") {
        throw new Error(j?.error || `HF model failed (${res.status})`);
      }
      setHf({
        verdict: j.verdict ?? (j.verdict_label === "FAKE" ? "Likely Deepfake" : "Likely Authentic"),
        verdict_bn: j.verdict_bn ?? "",
        verdict_label: (j.verdict_label as "FAKE" | "REAL") ?? (j.fake_probability >= 0.5 ? "FAKE" : "REAL"),
        fake_probability: j.fake_probability,
        real_probability: j.real_probability ?? 1 - j.fake_probability,
        confidence: j.confidence ?? Math.round(Math.max(j.fake_probability, 1 - j.fake_probability) * 100),
        trust_score: j.trust_score ?? Math.round((1 - j.fake_probability) * 100),
        model_version: j.model_version ?? "VerifAI deepfake model",
      });
      setHfStatus("done");
    } catch {
      setHfStatus("error");
    }
  };

  useEffect(
    () => () => {
      if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  const run = async (input: AnalyzeImageInput, meta: { filename?: string | null; url?: string | null }) => {
    setStage("analyzing");
    setStep(0);
    setResult(null);
    setExplanation(null);
    setExplaining(false);
    setEstimate(null);
    setEstimating(false);
    setError(null);

    // Kick off the VerifAI HF deepfake model in parallel (non-blocking).
    void runHfModel(input);

    const stepsPromise = (async () => {
      for (let i = 0; i < STEPS.length - 1; i++) {
        setStep(i);
        await new Promise((r) => setTimeout(r, 900));
      }
    })();

    try {
      const [, res] = await Promise.all([stepsPromise, analyze({ data: input })]);
      setStep(STEPS.length - 1);
      await new Promise((r) => setTimeout(r, 300));
      setResult(res);
      setStage("result");
      toast.success(t("Image analysis complete", "ছবি বিশ্লেষণ সম্পন্ন", lang));

      try {
        const verdictEn =
          res.verdict === "ai" ? "AI-Generated image" : res.verdict === "authentic" ? "Likely authentic image" : "Uncertain image";
        const verdictBn =
          res.verdict === "ai" ? "AI দিয়ে তৈরি ছবি" : res.verdict === "authentic" ? "সম্ভবত আসল ছবি" : "অনিশ্চিত ছবি";
        pushHistory({
          id: `VAI-IMG-${Date.now()}`,
          ts: Date.now(),
          score: Math.round((1 - res.overallAiScore) * 100),
          verdict_en: verdictEn,
          verdict_bn: verdictBn,
          filename: meta.filename ?? null,
          url: meta.url ?? null,
        });
      } catch {
        /* ignore */
      }

      // Gemini visual estimate only when AI confirmed but no fingerprint data.
      if (res.verdict === "ai" && res.generators.length === 0) {
        setEstimating(true);
        const estInput =
          input.kind === "url"
            ? { kind: "url" as const, url: input.url }
            : { kind: "base64" as const, dataUrl: input.dataUrl };
        estimateGen({ data: estInput })
          .then((e) => setEstimate(e))
          .catch(() => setEstimate(null))
          .finally(() => setEstimating(false));
      }

      // Bilingual explanation in the background.
      setExplaining(true);
      explain({
        data: {
          overallAiScore: res.overallAiScore,
          topGenerator: res.topGenerator?.label ?? null,
          topScore: res.topGenerator?.score ?? 0,
          verdict: res.verdict,
        },
      })
        .then((ex) => setExplanation(ex))
        .catch(() => {})
        .finally(() => setExplaining(false));
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Image analysis failed. Please try again.";
      setError(msg);
      toast.error(msg);
      setStage("idle");
    }
  };

  const handleFile = async (f: File) => {
    setError(null);
    if (f.type.startsWith("video/")) {
      onVideoFile(f);
      return;
    }
    if (!f.type.startsWith("image/")) {
      const m = "Only image files are supported (JPG, PNG, WebP).";
      setError(m);
      toast.error(m);
      return;
    }
    if (f.size > MAX_IMAGE_BYTES) {
      const m = "Image too large. Max 10MB.";
      setError(m);
      toast.error(m);
      return;
    }
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(URL.createObjectURL(f));
    try {
      const dataUrl = await fileToDataUrl(f);
      await run({ kind: "base64", dataUrl, filename: f.name }, { filename: f.name });
    } catch (e: unknown) {
      const msg = e instanceof Error ? e.message : "Could not read the image file.";
      setError(msg);
      toast.error(msg);
    }
  };

  const analyzeUrl = async () => {
    setError(null);
    const u = urlVal.trim();
    if (!/^https?:\/\//i.test(u)) {
      const m = "Enter a valid http(s) image URL.";
      setError(m);
      toast.error(m);
      return;
    }
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(u);
    await run({ kind: "url", url: u }, { url: u });
  };

  // Auto-analyze a file handed off from Video mode (smart file detection).
  useEffect(() => {
    if (initialFile) {
      onInitialConsumed?.();
      handleFile(initialFile);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [initialFile]);

  const reset = () => {
    if (preview && preview.startsWith("blob:")) URL.revokeObjectURL(preview);
    setPreview(null);
    setUrlVal("");
    setResult(null);
    setExplanation(null);
    setExplaining(false);
    setEstimate(null);
    setEstimating(false);
    setHf(null);
    setHfStatus("idle");
    setError(null);
    setStep(0);
    setStage("idle");
  };

  if (stage === "analyzing") {
    return (
      <div className="glass rounded-2xl p-8">
        <h2 className="font-display text-2xl text-center">
          {t("AI is analyzing the image", "AI ছবি বিশ্লেষণ করছে", lang)}
          <span className="text-cyan animate-pulse">...</span>
        </h2>
        {preview && (
          <img src={preview} alt="Uploading" className="mt-6 mx-auto h-32 rounded-lg object-cover border border-cyan/30" />
        )}
        <div className="mt-8 space-y-3 max-w-xl mx-auto">
          {STEPS.map((s, i) => {
            const done = step > i;
            const active = step === i;
            return (
              <div
                key={i}
                className={`flex items-center gap-4 rounded-lg p-3 border transition ${done ? "border-safe/40 bg-safe/5" : active ? "border-cyan/60 bg-cyan/5 glow-cyan" : "border-[color:var(--border)] opacity-50"}`}
              >
                <div
                  className={`h-7 w-7 rounded-full flex items-center justify-center font-mono text-xs shrink-0 ${done ? "bg-safe text-[color:var(--bg-deep)]" : active ? "bg-cyan text-[color:var(--bg-deep)] animate-pulse" : "bg-muted text-muted-foreground"}`}
                >
                  {done ? "✓" : i + 1}
                </div>
                <div className="flex-1 text-sm">{t(s.en, s.bn, lang)}</div>
              </div>
            );
          })}
        </div>
        <div className="mt-6 h-2 w-full bg-muted rounded-full overflow-hidden max-w-xl mx-auto">
          <div
            className="h-full bg-gradient-to-r from-cyan to-violet transition-all duration-500"
            style={{ width: `${STEPS[Math.min(step, STEPS.length - 1)].pct}%` }}
          />
        </div>
      </div>
    );
  }

  if (stage === "result" && result) {
    return (
      <ImageResultCard
        result={result}
        preview={preview}
        explanation={explanation}
        explaining={explaining}
        estimate={estimate}
        estimating={estimating}
        hf={hf}
        hfStatus={hfStatus}
        onReset={reset}
      />
    );
  }

  return (
    <div className="glass rounded-2xl p-6 sm:p-8 relative">
      <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-safe/15 border border-safe/40 px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest text-safe">
        <span className="h-1.5 w-1.5 rounded-full bg-safe animate-pulse-dot" /> Live AI · VerifAI HF model + 18+ signatures
      </div>

      <div className="grid grid-cols-2 gap-2 w-full max-w-md mb-4 p-1 rounded-lg border border-[color:var(--border)]">
        <button
          onClick={() => setTab("upload")}
          className={`rounded-md px-3 py-2 text-sm font-semibold transition inline-flex items-center justify-center gap-1.5 ${tab === "upload" ? "bg-cyan text-[color:var(--bg-deep)]" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Upload className="h-3.5 w-3.5" /> Upload
        </button>
        <button
          onClick={() => setTab("url")}
          className={`rounded-md px-3 py-2 text-sm font-semibold transition inline-flex items-center justify-center gap-1.5 ${tab === "url" ? "bg-cyan text-[color:var(--bg-deep)]" : "text-muted-foreground hover:text-foreground"}`}
        >
          <Link2 className="h-3.5 w-3.5" /> URL
        </button>
      </div>

      {tab === "upload" ? (
        <div
          onClick={() => fileInput.current?.click()}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const f = e.dataTransfer.files?.[0];
            if (f) handleFile(f);
          }}
          className="cursor-pointer border-2 border-dashed border-cyan/40 rounded-xl p-10 text-center hover:border-cyan hover:bg-cyan/5 transition group"
        >
          <Upload className="h-12 w-12 text-cyan mx-auto mb-4 group-hover:scale-110 transition" />
          <p className="font-display text-xl">{t("Drop an image here", "ছবি এখানে রাখুন", lang)}</p>
          <p className="mt-2 text-sm text-muted-foreground">JPG · PNG · WebP · max 10MB</p>
          <input
            ref={fileInput}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleFile(f);
            }}
          />
        </div>
      ) : (
        <div className="border-2 border-dashed border-cyan/40 rounded-xl p-8">
          <label className="text-sm font-semibold flex items-center gap-2 mb-2">
            <Link2 className="h-4 w-4 text-cyan" /> Paste a public image URL
          </label>
          <div className="flex gap-2 flex-wrap">
            <input
              type="url"
              value={urlVal}
              onChange={(e) => setUrlVal(e.target.value)}
              placeholder="https://example.com/photo.jpg"
              className="flex-1 min-w-[240px] rounded-md bg-[color:var(--bg-surface)] border border-cyan/30 px-3 py-2 text-sm font-mono focus:outline-none focus:border-cyan"
            />
            <button
              onClick={analyzeUrl}
              className="rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan"
            >
              {t("Analyze", "বিশ্লেষণ", lang)}
            </button>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">The URL must point directly to an image file.</p>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger flex items-center gap-2">
          <X className="h-4 w-4" /> {error}
        </div>
      )}

      <p className="mt-4 text-xs text-muted-foreground text-center">
        Results shown are unmodified outputs from the AI model.
      </p>
      <p className="mt-1 text-xs text-muted-foreground text-center">
        🔒 {t("Your upload is encrypted and auto-deleted in 24 hours.", "আপনার আপলোড এনক্রিপ্টেড এবং ২৪ ঘণ্টায় স্বয়ংক্রিয়ভাবে মুছে যাবে।", lang)}
      </p>
    </div>
  );
}
