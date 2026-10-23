import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Upload, Link2, X, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { useLang, t } from "@/lib/i18n";
import { analyze, isValidUrl, MAX_BYTES, ACCEPT, rehydrateFromDb, type AnalysisResult, type AnalyzeInput } from "@/lib/detectApi";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { generateAnalysisPDF } from "@/lib/generatePdf";
import { DetectionResults } from "@/components/detect/DetectionResults";


export const Route = createFileRoute("/detect")({
  validateSearch: (s: Record<string, unknown>) => ({
    url: typeof s.url === "string" ? s.url : undefined,
    a: typeof s.a === "string" ? s.a : undefined,
  }),
  head: () => ({
    meta: [
      { title: "Demo | VerifAI Deepfake Detection" },
      { name: "description", content: "Try the VerifAI prototype: upload a video and get a Real/Fake verdict with a Bangla + English explanation." },
      { property: "og:title", content: "Demo | VerifAI Deepfake Detection" },
      { property: "og:description", content: "Try the VerifAI prototype: upload a video and get a Real/Fake verdict with a Bangla + English explanation." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: DetectPage,
});

type Stage = "idle" | "analyzing" | "results" | "wakingUp" | "authError";
const mode = "video" as const;

const STEPS = [
  { en: "📤 Uploading video...", bn: "📤 ভিডিও আপলোড হচ্ছে...", pct: 15 },
  { en: "🔬 Vision Agent — Extracting frames...", bn: "🔬 ভিশন এজেন্ট — ফ্রেম এক্সট্রাকশন...", pct: 35 },
  { en: "🧠 Model Agent — Running EfficientNet-B2...", bn: "🧠 মডেল এজেন্ট — EfficientNet-B2 চলছে...", pct: 60 },
  { en: "🕸️ Knowledge Agent — Cross-checking patterns...", bn: "🕸️ জ্ঞান এজেন্ট — প্যাটার্ন যাচাই...", pct: 80 },
  { en: "🤖 Reasoning Agent — Generating explanation...", bn: "🤖 যুক্তি এজেন্ট — ব্যাখ্যা তৈরি হচ্ছে...", pct: 95 },
  { en: "✅ Analysis complete", bn: "✅ বিশ্লেষণ সম্পন্ন", pct: 100 },
];

function DetectPage() {
  const { lang } = useLang();
  const search = useSearch({ from: "/detect" });
  const [stage, setStage] = useState<Stage>("idle");
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [preview, setPreview] = useState<string | null>(null);
  const [fileMeta, setFileMeta] = useState<{ name: string; size: number; type: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AnalysisResult | null>(null);
  const [prefillUrl, setPrefillUrl] = useState<string | null>(null);
  const [inputTab, setInputTab] = useState<"upload" | "url">("upload");
  const [urlVal, setUrlVal] = useState("");
  const [urlBusy, setUrlBusy] = useState(false);
  const [authFix, setAuthFix] = useState<string | null>(null);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const fromParam = search?.url;
    const pending = typeof window !== "undefined" ? localStorage.getItem("verifai_pending_url") : null;
    const u = fromParam || pending;
    if (u) {
      setPrefillUrl(u);
      if (pending && typeof window !== "undefined") localStorage.removeItem("verifai_pending_url");
    }
  }, [search?.url]);

  useEffect(() => {
    const id = search?.a;
    if (!id) return;
    setStage("analyzing");
    setStep(5);
    rehydrateFromDb(id)
      .then((res) => {
        setResult(res);
        setStage("results");
        toast.success("Loaded saved analysis");
      })
      .catch((e: any) => {
        toast.error(e?.message || "Could not load analysis");
        setStage("idle");
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [search?.a]);

  const reset = () => {
    if (preview) URL.revokeObjectURL(preview);
    setStage("idle");
    setStep(0);
    setElapsed(0);
    setPreview(null);
    setFileMeta(null);
    setError(null);
    setResult(null);
  };

  const startAnalysis = async (input: AnalyzeInput) => {
    setStage("analyzing");
    setStep(0);
    setElapsed(0);
    setError(null);
    const t0 = Date.now();
    const ti = setInterval(() => setElapsed((Date.now() - t0) / 1000), 100);
    const stepTimers: ReturnType<typeof setTimeout>[] = [];
    [600, 1500, 3000, 5000, 7000].forEach((ms, i) => {
      stepTimers.push(setTimeout(() => setStep(i + 1), ms));
    });
    try {
      const res = await analyze(input);
      setStep(5);
      await new Promise((r) => setTimeout(r, 300));
      setResult(res);
      setStage("results");
      toast.success("Analysis complete");
    } catch (e: any) {
      const isAuth = e?.name === "HfAuthError" || e?.isAuthError;
      const isSleeping = e?.name === "HfSleepingError" || e?.isSleeping;
      if (isAuth) {
        setAuthFix(e?.fix || "Update HF_API_TOKEN to a valid hf_… token and retry.");
        setError(e?.message || "Hugging Face authentication failed.");
        toast.error("Hugging Face authentication failed");
        setStage("authError");
      } else {
        const msg = isSleeping
          ? "The AI model is waking up from sleep mode (HuggingFace free tier). This takes 30–60 seconds on first request. Please wait and try again."
          : e?.message?.includes("Failed to fetch")
            ? "Connection failed. Check your internet and try again."
            : e?.message || "Analysis failed. Please try again.";
        setError(msg);
        toast.error(isSleeping ? "Model is waking up — try again in ~30s" : msg);
        setStage(isSleeping ? "wakingUp" : "idle");
      }
    } finally {
      stepTimers.forEach(clearTimeout);
      clearInterval(ti);
    }
  };

  const handleFile = async (f: File) => {
    setError(null);
    if (f.size > MAX_BYTES) {
      const m = "File too large. Max 200MB.";
      setError(m);
      toast.error(m);
      return;
    }
    if (!f.type.startsWith("video/")) {
      const m = "Only video files are supported (MP4, MOV, WebM).";
      setError(m);
      toast.error(m);
      return;
    }
    if (preview) URL.revokeObjectURL(preview);
    setFileMeta({ name: f.name, size: f.size, type: f.type });
    setPreview(URL.createObjectURL(f));
    await startAnalysis({ kind: "video", file: f });
  };

  const fetchUrl = async () => {
    setError(null);
    const u = urlVal.trim();
    if (!isValidUrl(u)) {
      const m = "Enter a valid http(s) video URL.";
      setError(m);
      toast.error(m);
      return;
    }
    setUrlBusy(true);
    try {
      const r = await fetch(u);
      if (!r.ok) throw new Error(`Fetch failed: ${r.status}`);
      const blob = await r.blob();
      if (blob.size > MAX_BYTES) throw new Error("Remote file exceeds 200MB.");
      const type = blob.type.startsWith("video/") ? blob.type : "video/mp4";
      const name = u.split("/").pop()?.split("?")[0] || "remote-video.mp4";
      const file = new File([blob], name, { type });
      await handleFile(file);
    } catch (e: any) {
      const msg = e?.message?.includes("Failed to fetch")
        ? "Could not fetch URL (CORS or network). Download then upload instead."
        : e?.message || "URL fetch failed.";
      setError(msg);
      toast.error(msg);
    } finally {
      setUrlBusy(false);
    }
  };

  const downloadPDF = () => {
    if (!result) return;
    try {
      generateAnalysisPDF(result, result.id ?? null);
      toast.success("PDF report downloaded");
    } catch (e: any) {
      toast.error(e?.message || "PDF generation failed");
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 relative">
      <div className="flex items-end justify-between flex-wrap gap-3 mb-8">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold">
            {t("Analyze Video", "ভিডিও বিশ্লেষণ", lang)}
          </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("Upload a video to run the deepfake detection pipeline.", "ডিপফেক যাচাই পাইপলাইন চালাতে ভিডিও আপলোড করুন।", lang)}
          </p>
          <p className="mt-3 inline-block rounded-md border border-cyan/30 bg-cyan/5 px-3 py-1.5 text-xs text-cyan">
            {t("Prototype demo: runs our currently deployed model. The research model from our paper is on Kaggle.", "প্রোটোটাইপ ডেমো: আমাদের বর্তমানে চালু মডেল ব্যবহার করে। গবেষণাপত্রের মডেলটি Kaggle-এ আছে।", lang)}
          </p>
        </div>
      </div>

          </div>
          <button onClick={() => setHfHealth(null)} className="opacity-60 hover:opacity-100"><X className="h-3.5 w-3.5" /></button>
        </div>
      )}



      {mode === "video" && stage === "idle" && (
        <div className="glass rounded-2xl p-6 sm:p-8 relative">
          <div className="absolute top-4 right-4 inline-flex items-center gap-1.5 rounded-full bg-safe/15 border border-safe/40 px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest text-safe">
            <span className="h-1.5 w-1.5 rounded-full bg-safe animate-pulse-dot" /> Prototype · Live model
          </div>

          <Tabs value={inputTab} onValueChange={(v) => setInputTab(v as any)}>
            <TabsList className="grid grid-cols-2 w-full max-w-md mb-4">
              <TabsTrigger value="upload"><Upload className="h-3.5 w-3.5 mr-1.5" />Upload</TabsTrigger>
              <TabsTrigger value="url"><Link2 className="h-3.5 w-3.5 mr-1.5" />URL</TabsTrigger>
            </TabsList>

            <TabsContent value="upload">
              <div
                onClick={() => fileInput.current?.click()}
                onDragOver={(e) => e.preventDefault()}
                onDrop={(e) => { e.preventDefault(); const f = e.dataTransfer.files?.[0]; if (f) handleFile(f); }}
                className="cursor-pointer border-2 border-dashed border-cyan/40 rounded-xl p-10 text-center hover:border-cyan hover:bg-cyan/5 transition group"
              >
                <Upload className="h-12 w-12 text-cyan mx-auto mb-4 group-hover:scale-110 transition" />
                <p className="font-display text-xl">{t("Drop a video here", "ভিডিও এখানে রাখুন", lang)}</p>
                <p className="mt-2 text-sm text-muted-foreground">MP4 · MOV · WebM · max 200MB</p>
                {prefillUrl && <p className="mt-3 text-xs text-cyan font-mono break-all">📎 Pre-filled URL: {prefillUrl}</p>}
                <input ref={fileInput} type="file" accept={ACCEPT} className="hidden" onChange={(e) => { const f = e.target.files?.[0]; if (f) handleFile(f); }} />
              </div>
            </TabsContent>

            <TabsContent value="url">
              <div className="border-2 border-dashed border-cyan/40 rounded-xl p-8">
                <label className="text-sm font-semibold flex items-center gap-2 mb-2"><Link2 className="h-4 w-4 text-cyan" /> Paste a public video URL</label>
                <div className="flex gap-2 flex-wrap">
                  <input
                    type="url"
                    value={urlVal}
                    onChange={(e) => setUrlVal(e.target.value)}
                    placeholder="https://example.com/video.mp4"
                    className="flex-1 min-w-[240px] rounded-md bg-[color:var(--bg-surface)] border border-cyan/30 px-3 py-2 text-sm font-mono focus:outline-none focus:border-cyan"
                  />
                  <button onClick={fetchUrl} disabled={urlBusy} className="rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan disabled:opacity-50">
                    {urlBusy ? "Fetching…" : "Fetch & Analyze"}
                  </button>
                </div>
                <p className="mt-2 text-xs text-muted-foreground">Note: URL must allow CORS. Otherwise, download the file and use the Upload tab.</p>
              </div>
            </TabsContent>

          </Tabs>

          {error && (
            <div className="mt-4 rounded-md border border-danger/40 bg-danger/10 p-3 text-sm text-danger flex items-center gap-2">
              <X className="h-4 w-4" /> {error}
            </div>
          )}

          {fileMeta && (
            <div className="mt-4 flex items-center gap-3 rounded-md border border-cyan/30 bg-cyan/5 p-3">
              {preview && <video src={preview} className="h-12 w-20 rounded object-cover bg-black" muted />}
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium truncate">{fileMeta.name}</div>
                <div className="text-xs text-muted-foreground">{(fileMeta.size / 1024 / 1024).toFixed(2)} MB</div>
              </div>
              <span className="px-2 py-1 text-[10px] uppercase tracking-widest rounded bg-cyan/20 text-cyan font-mono">{fileMeta.type.split("/")[1]}</span>
            </div>
          )}

          <p className="mt-4 text-xs text-muted-foreground text-center">
            Results shown are unmodified outputs from the AI model.
          </p>
          <p className="mt-1 text-xs text-muted-foreground text-center">
            🔒 {t("Your upload is encrypted and auto-deleted in 24 hours.", "আপনার আপলোড এনক্রিপ্টেড এবং ২৪ ঘণ্টায় স্বয়ংক্রিয়ভাবে মুছে যাবে।", lang)}
          </p>

        </div>
      )}

      {mode === "video" && stage === "wakingUp" && (
        <div className="glass rounded-2xl p-8 text-center" style={{ borderLeft: "4px solid #FFB800" }}>
          <h2 className="font-display text-2xl">⏳ Model Loading</h2>
          <p className="mt-3 text-sm text-muted-foreground max-w-md mx-auto">
            The AI model is waking up from sleep mode (HuggingFace free tier). This takes 30–60 seconds on first request. Please wait and try again.
          </p>
          <button
            onClick={reset}
            className="mt-6 inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-5 py-2.5 text-sm font-bold glow-cyan"
          >
            <RotateCw className="h-4 w-4" /> Try Again
          </button>
        </div>
      )}

      {mode === "video" && stage === "authError" && (
        <div className="glass rounded-2xl p-8" style={{ borderLeft: "4px solid #FFB800" }}>
          <div className="flex items-start gap-4">
            <AlertTriangle className="h-8 w-8 text-warning shrink-0 mt-0.5" />
            <div className="flex-1 min-w-0">
              <h2 className="font-display text-2xl">Hugging Face authentication failed</h2>
              <p className="mt-2 text-sm text-muted-foreground">{error || "The HF_API_TOKEN was rejected by Hugging Face."}</p>

              <ol className="mt-5 space-y-3 text-sm">
                <li className="flex gap-3">
                  <span className="h-6 w-6 rounded-full bg-cyan/15 text-cyan font-mono text-xs flex items-center justify-center shrink-0">1</span>
                  <div>Open <a href="https://huggingface.co/settings/tokens" target="_blank" rel="noreferrer" className="text-cyan underline inline-flex items-center gap-1">Hugging Face → Settings → Access Tokens <ExternalLink className="h-3 w-3" /></a></div>
                </li>
                <li className="flex gap-3">
                  <span className="h-6 w-6 rounded-full bg-cyan/15 text-cyan font-mono text-xs flex items-center justify-center shrink-0">2</span>
                  <div>Create a new token (role <span className="font-mono">Read</span>, with "Make calls to Inference Providers" enabled). Copy the value — it starts with <code className="font-mono text-xs bg-muted px-1 rounded">hf_</code>.</div>
                </li>
                <li className="flex gap-3">
                  <span className="h-6 w-6 rounded-full bg-cyan/15 text-cyan font-mono text-xs flex items-center justify-center shrink-0">3</span>
                  <div>Update the <code className="font-mono text-xs bg-muted px-1 rounded">HF_API_TOKEN</code> secret with that value (no <span className="font-mono">Bearer</span>, no URL, no spaces).</div>
                </li>
                <li className="flex gap-3">
                  <span className="h-6 w-6 rounded-full bg-cyan/15 text-cyan font-mono text-xs flex items-center justify-center shrink-0">4</span>
                  <div>Click <span className="font-semibold">Test HF Connection</span> below — once it shows green, retry the upload.</div>
                </li>
              </ol>

              {authFix && (
                <div className="mt-4 rounded-md border border-warning/30 bg-warning/5 p-3 text-xs text-muted-foreground">
                  <span className="font-semibold text-warning">Server says:</span> {authFix}
                </div>
              )}

              <div className="mt-6 flex flex-wrap gap-2">
                <button onClick={testHfConnection} disabled={hfTesting} className="inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan disabled:opacity-50">
                  <Activity className={`h-4 w-4 ${hfTesting ? "animate-pulse" : ""}`} /> {hfTesting ? "Testing…" : "Test HF Connection"}
                </button>
                <Link to="/hf-status" className="inline-flex items-center gap-2 rounded-md border border-cyan/40 px-4 py-2 text-sm text-cyan hover:bg-cyan/10">
                  Open admin status page
                </Link>
                <button onClick={reset} className="inline-flex items-center gap-2 rounded-md border border-[color:var(--border)] px-4 py-2 text-sm hover:bg-muted">
                  <RotateCw className="h-4 w-4" /> Start over
                </button>
              </div>
            </div>
          </div>
        </div>
      )}



      {mode === "video" && stage === "analyzing" && (
        <div className="glass rounded-2xl p-8">
          <h2 className="font-display text-2xl text-center">
            {t("AI is analyzing", "AI বিশ্লেষণ করছে", lang)}<span className="text-cyan animate-pulse">...</span>
          </h2>
          <div className="mt-8 space-y-3">
            {STEPS.map((s, i) => {
              const done = step > i;
              const active = step === i;
              return (
                <div key={i} className={`flex items-center gap-4 rounded-lg p-3 border transition ${done ? "border-safe/40 bg-safe/5" : active ? "border-cyan/60 bg-cyan/5 glow-cyan" : "border-[color:var(--border)] opacity-50"}`}>
                  <div className={`h-7 w-7 rounded-full flex items-center justify-center font-mono text-xs shrink-0 ${done ? "bg-safe text-[color:var(--bg-deep)]" : active ? "bg-cyan text-[color:var(--bg-deep)] animate-pulse" : "bg-muted text-muted-foreground"}`}>{done ? "✓" : i + 1}</div>
                  <div className="flex-1 text-sm">{t(s.en, s.bn, lang)}</div>
                </div>
              );
            })}
          </div>
          <div className="mt-6 h-2 w-full bg-muted rounded-full overflow-hidden">
            <div className="h-full bg-gradient-to-r from-cyan to-violet transition-all duration-500" style={{ width: `${STEPS[Math.min(step, STEPS.length - 1)].pct}%` }} />
          </div>
          <div className="mt-3 text-center text-xs font-mono text-muted-foreground">{elapsed.toFixed(1)}s elapsed...</div>
        </div>
      )}

      {mode === "video" && stage === "results" && result && (
        <div className="space-y-6">
          <DetectionResults result={result} onPdf={downloadPDF} />
          <div className="text-center pt-2">
            <button onClick={reset} className="text-sm text-cyan hover:underline">← {t("Analyze another", "আরেকটি বিশ্লেষণ", lang)}</button>
          </div>
        </div>
      )}
    </div>
  );
}
