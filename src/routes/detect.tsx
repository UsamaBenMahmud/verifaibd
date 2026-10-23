import { createFileRoute, useSearch } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Upload, Link2, X, RotateCw } from "lucide-react";
import { toast } from "sonner";
import { useLang, t } from "@/lib/i18n";
import { analyze, isValidUrl, MAX_BYTES, ACCEPT, type AnalysisResult } from "@/lib/detectApi";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { recordConsent, deleteReceipt } from "@/lib/trust.functions";
import { PrivacyLedger } from "@/components/detect/PrivacyLedger";
import { pageHead } from "@/lib/seo";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { generateAnalysisPDF } from "@/lib/generatePdf";
import { DetectionResults } from "@/components/detect/DetectionResults";


export const Route = createFileRoute("/detect")({
  validateSearch: (s: Record<string, unknown>): { url?: string; a?: string } => ({
    url: typeof s.url === "string" ? s.url : undefined,
    a: typeof s.a === "string" ? s.a : undefined,
  }),
  head: () => pageHead("Demo | VerifAI", "Try the VerifAI prototype with consent: upload a video, get a verdict and a signed receipt. The media is deleted after analysis."),
  component: DetectPage,
});

type Stage = "idle" | "analyzing" | "results" | "wakingUp" | "authError";
const mode = "video" as const;

const STEPS = [
  { en: "Recording consent", bn: "সম্মতি রেকর্ড হচ্ছে", pct: 10 },
  { en: "Hashing and sending to the model", bn: "হ্যাশ করে মডেলে পাঠানো হচ্ছে", pct: 30 },
  { en: "Running detection model", bn: "ডিটেকশন মডেল চলছে", pct: 60 },
  { en: "Deleting media", bn: "মিডিয়া মুছে ফেলা হচ্ছে", pct: 80 },
  { en: "Signing receipt and writing explanation", bn: "রসিদ স্বাক্ষর ও ব্যাখ্যা লেখা হচ্ছে", pct: 95 },
  { en: "Done", bn: "সম্পন্ন", pct: 100 },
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
  const fileInput = useRef<HTMLInputElement>(null);
  const [agreed, setAgreed] = useState(false);
  const consent = useServerFn(recordConsent);
  const removeReceipt = useServerFn(deleteReceipt);
  const [deleted, setDeleted] = useState(false);

  useEffect(() => {
    const fromParam = search?.url;
    const pending = typeof window !== "undefined" ? localStorage.getItem("verifai_pending_url") : null;
    const u = fromParam || pending;
    if (u) {
      setPrefillUrl(u);
      if (pending && typeof window !== "undefined") localStorage.removeItem("verifai_pending_url");
    }
  }, [search?.url]);


  const reset = () => {
    if (preview) URL.revokeObjectURL(preview);
    setStage("idle");
    setStep(0);
    setElapsed(0);
    setPreview(null);
    setFileMeta(null);
    setError(null);
    setResult(null);
    setDeleted(false);
  };

  const startAnalysis = async (file: File) => {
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
      const c = await consent({ data: { language: lang } });
      const res = await analyze({ kind: "video", file, consentId: c.id });
      setStep(5);
      await new Promise((r) => setTimeout(r, 300));
      setResult(res);
      setStage("results");
      toast.success("Analysis complete");
    } catch (e: any) {
      const isAuth = e?.name === "HfAuthError" || e?.isAuthError;
      const isSleeping = e?.name === "HfSleepingError" || e?.isSleeping;
      if (isAuth) {
        
        setError(e?.message || "Hugging Face authentication failed.");
        toast.error("Model temporarily unavailable");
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
    if (!agreed) {
      const m = t("Please tick the consent box first.", "আগে সম্মতির ঘরে টিক দিন।", lang);
      setError(m);
      toast.error(m);
      return;
    }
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
    await startAnalysis(f);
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




      {mode === "video" && stage === "idle" && (
        <div className="glass rounded-2xl p-6 sm:p-8 relative">
          <div className="mb-4 inline-flex items-center gap-1.5 rounded-full bg-cyan/10 border border-cyan/40 px-2.5 py-1 text-[10px] font-mono uppercase tracking-widest text-cyan">
            <span className="h-1.5 w-1.5 rounded-full bg-cyan" /> Prototype · Live model
          </div>

          <fieldset className="mb-6 rounded-xl border border-cyan/30 bg-cyan/5 p-5">
            <legend className="px-2 font-display font-semibold">{t("Before you upload", "আপলোডের আগে", lang)}</legend>
            <ul className="grid gap-2 sm:grid-cols-2 text-sm">
              <li><b>{t("What is analyzed:", "কী বিশ্লেষণ হয়:", lang)}</b> {t("the video you choose, to detect face manipulation.", "আপনার বাছাই করা ভিডিও, মুখ বিকৃতি শনাক্ত করতে।", lang)}</li>
              <li><b>{t("Deletion:", "মুছে ফেলা:", lang)}</b> {t("the media is deleted right after analysis.", "বিশ্লেষণের পরপরই মিডিয়া মুছে ফেলা হয়।", lang)}</li>
              <li><b>{t("What we keep:", "কী রাখা হয়:", lang)}</b> {t("only a SHA-256 hash and the verdict.", "শুধু একটি SHA-256 হ্যাশ ও ফলাফল।", lang)}</li>
              <li><b>{t("No face database:", "মুখের ডেটাবেস নেই:", lang)}</b> {t("we never build one.", "আমরা কখনো তৈরি করি না।", lang)}</li>
            </ul>
            <label className="mt-4 flex items-start gap-3 text-sm cursor-pointer">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[color:var(--accent-cyan)]" />
              <span>{t("I agree to this analysis.", "আমি এই বিশ্লেষণে সম্মতি দিচ্ছি।", lang)} <Link to="/trust" className="text-cyan underline">{t("Trust Center", "ট্রাস্ট সেন্টার", lang)}</Link></span>
            </label>
          </fieldset>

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
                role="button" tabIndex={0} aria-disabled={!agreed} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.current?.click(); } }} className={`cursor-pointer border-2 border-dashed border-cyan/40 rounded-xl p-10 text-center hover:border-cyan hover:bg-cyan/5 transition group ${agreed ? "" : "opacity-60"}`}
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
                  <button onClick={fetchUrl} disabled={urlBusy || !agreed} className="rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold glow-cyan disabled:opacity-50">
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
            {t("Results shown are unmodified outputs from the AI model.", "ফলাফল AI মডেলের অপরিবর্তিত আউটপুট।", lang)}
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
        <div className="glass rounded-2xl p-8 text-center">
          <h2 className="font-display text-2xl">{t("The model is temporarily unavailable", "মডেলটি সাময়িকভাবে অনুপলব্ধ", lang)}</h2>
          <p className="mt-2 text-sm text-muted-foreground">{t("Please try again in a few minutes.", "কয়েক মিনিট পরে আবার চেষ্টা করুন।", lang)}</p>
          <button onClick={reset} className="mt-6 inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-bold">
            <RotateCw className="h-4 w-4" /> {t("Start over", "আবার শুরু করুন", lang)}
          </button>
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
            <div className="h-full bg-cyan transition-all duration-500" style={{ width: `${STEPS[Math.min(step, STEPS.length - 1)].pct}%` }} />
          </div>
          <div className="mt-3 text-center text-xs font-mono text-muted-foreground">{elapsed.toFixed(1)}s elapsed...</div>
        </div>
      )}

      {mode === "video" && stage === "results" && result && (
        <div className="space-y-6">
          <DetectionResults result={result} onPdf={downloadPDF} />
          {result.ledger && (
            <div className="glass rounded-2xl p-6 space-y-4">
              <h3 className="font-display font-semibold text-lg">{t("Privacy ledger", "প্রাইভেসি লেজার", lang)}</h3>
              <PrivacyLedger ledger={result.ledger} />
              {result.receiptId && !deleted && (
                <div className="flex flex-wrap gap-3">
                  <Link to="/verify/$id" params={{ id: result.receiptId }} className="rounded-md bg-cyan text-[color:var(--bg-deep)] px-4 py-2 text-sm font-semibold">{t("Open signed receipt", "স্বাক্ষরিত রসিদ খুলুন", lang)}</Link>
                  {result.deleteToken && (
                    <button
                      onClick={async () => {
                        try { await removeReceipt({ data: { id: result.receiptId!, token: result.deleteToken! } }); setDeleted(true); toast.success(t("Receipt deleted", "রসিদ মুছে ফেলা হয়েছে", lang)); }
                        catch { toast.error(t("Could not delete receipt", "রসিদ মোছা যায়নি", lang)); }
                      }}
                      className="rounded-md border border-danger/50 text-danger px-4 py-2 text-sm"
                    >{t("Delete my receipt", "আমার রসিদ মুছুন", lang)}</button>
                  )}
                </div>
              )}
              {deleted && <p className="text-sm text-muted-foreground">{t("Your receipt has been deleted. Nothing about this check remains on our servers.", "আপনার রসিদ মুছে ফেলা হয়েছে। এই যাচাইয়ের কিছুই আমাদের সার্ভারে নেই।", lang)}</p>}
            </div>
          )}
          <div className="text-center pt-2">
            <button onClick={reset} className="text-sm text-cyan hover:underline">← {t("Analyze another", "আরেকটি বিশ্লেষণ", lang)}</button>
          </div>
        </div>
      )}
    </div>
  );
}
