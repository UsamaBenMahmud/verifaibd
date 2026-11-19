import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { Upload, X, RotateCw, Film, CheckCircle2, Loader2 } from "lucide-react";
import { toast } from "sonner";
import { useServerFn } from "@tanstack/react-start";
import { useLang, t } from "@/lib/i18n";
import { recordConsent, deleteReceipt, getReceipt } from "@/lib/trust.functions";
import { ACCEPT, AnalyzeError, analyzeVideo, validateVideo, imageToClip, readMeta, IMAGE_TYPES, IMAGE_MAX_BYTES, type AnalyzeResponse, type MediaMeta } from "@/lib/analyzeClient";
import { getPricingRules, getWallet } from "@/lib/pricing.functions";
import type { PricingRules } from "@/lib/pricingEngine";
import { supabase } from "@/integrations/supabase/client";
import { CostPanel, LoginPrompt, estimateFor } from "./CostPanel";
import { RecentAnalyses, saveRecent } from "./RecentAnalyses";
import { ReportView, type ReceiptRow } from "@/components/report/ReportView";
import { Button } from "@/components/ui/button";


const SAMPLE_URL = "/samples/sample-interview.mp4";
const STEPS = [
  { en: "Uploading", bn: "আপলোড হচ্ছে" },
  { en: "Waking up the model (free Spaces can take up to 60 s)", bn: "মডেল চালু হচ্ছে (ফ্রি Space-এ ৬০ সেকেন্ড পর্যন্ত লাগতে পারে)" },
  { en: "Extracting frames", bn: "ফ্রেম বের করা হচ্ছে" },
  { en: "Analyzing", bn: "বিশ্লেষণ হচ্ছে" },
  { en: "Building report", bn: "রিপোর্ট তৈরি হচ্ছে" },
];

type Stage = "idle" | "running" | "done" | "error";

export function Analyzer({ showTitle = true, mode = "all" }: { showTitle?: boolean; mode?: "all" | "image" }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const consent = useServerFn(recordConsent);
  const loadReceipt = useServerFn(getReceipt);
  const removeReceipt = useServerFn(deleteReceipt);

  const [agreed, setAgreed] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [step, setStep] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const [err, setErr] = useState<{ msg: string; retry: boolean } | null>(null);
  const [resp, setResp] = useState<AnalyzeResponse | null>(null);
  const [receipt, setReceipt] = useState<ReceiptRow | null>(null);
  const [deleted, setDeleted] = useState(false);
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState<{ url: string; dur: number | null } | null>(null);
  const [countdown, setCountdown] = useState<number | null>(null);
  const [recentKey, setRecentKey] = useState(0);
  useEffect(() => {
    if (!file) { setPreview(null); return; }
    const url = URL.createObjectURL(file);
    const v = document.createElement("video");
    v.preload = "metadata"; v.src = url;
    setPreview({ url, dur: null });
    v.onloadedmetadata = () => setPreview({ url, dur: isFinite(v.duration) ? v.duration : null });
    return () => URL.revokeObjectURL(url);
  }, [file]);
  const [meta, setMeta] = useState<MediaMeta | null>(null);
  const [rules, setRules] = useState<PricingRules | null>(null);
  const [signedIn, setSignedIn] = useState(false);
  const [balance, setBalance] = useState<number | null>(null);
  const [serverCost, setServerCost] = useState<number | null>(null);
  const [loginOpen, setLoginOpen] = useState(false);
  const jobId = useRef<string>("");
  const fetchRules = useServerFn(getPricingRules), fetchWallet = useServerFn(getWallet);
  const refreshWallet = () => fetchWallet().then((w) => setBalance(w.balance)).catch(() => setBalance(null));
  useEffect(() => {
    fetchRules().then(setRules).catch(() => null);
    supabase.auth.getSession().then(({ data }) => { setSignedIn(!!data.session); if (data.session) refreshWallet(); });
    const { data } = supabase.auth.onAuthStateChange((_e, s) => { setSignedIn(!!s); if (s) { setLoginOpen(false); refreshWallet(); } else setBalance(null); });
    return () => data.subscription.unsubscribe();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const abort = useRef<AbortController | null>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => { abort.current?.abort(); timers.current.forEach(clearTimeout); }, []);

  const pick = async (f: File) => {
    if (!signedIn) { setLoginOpen(true); return; }
    setErr(null); setServerCost(null); jobId.current = crypto.randomUUID();
    try { setMeta(await readMeta(f)); } catch { setMeta(null); }
    if (mode === "image" && !IMAGE_TYPES.includes(f.type)) { setErr({ msg: L("Choose a JPG, PNG or WebP image.", "JPG, PNG বা WebP ছবি বাছুন।"), retry: false }); return; }
    if (IMAGE_TYPES.includes(f.type)) {
      if (f.size > IMAGE_MAX_BYTES) { setErr({ msg: L("Image too large. The limit is 10 MB.", "ছবিটি খুব বড়। সীমা ১০ MB।"), retry: false }); return; }
      try { setErr({ msg: L("Preparing image for the model…", "মডেলের জন্য ছবি প্রস্তুত হচ্ছে…"), retry: false }); f = await imageToClip(f); setErr(null); }
      catch { setErr({ msg: L("This browser could not prepare the image. Try Chrome or Edge.", "এই ব্রাউজারে ছবি প্রস্তুত করা যায়নি। Chrome বা Edge ব্যবহার করুন।"), retry: false }); return; }
    }
    const v = await validateVideo(f);
    if (v) { setErr({ msg: L(v.en, v.bn), retry: false }); setFile(null); return; }
    setFile(f);
  };

  const useSample = async () => {
    if (!signedIn) { setLoginOpen(true); return; }
    try {
      const b = await (await fetch(SAMPLE_URL)).blob();
      await pick(new File([b], "sample-interview.mp4", { type: "video/mp4" }));
    } catch { setErr({ msg: L("Could not load the sample clip.", "নমুনা ক্লিপ লোড করা যায়নি।"), retry: false }); }
  };

  const clearTimers = () => { timers.current.forEach(clearTimeout); timers.current = []; };

  const run = async () => {
    if (!signedIn) { setLoginOpen(true); return; }
    if (!file || !agreed) return;
    setCountdown(null);
    setErr(null); setResp(null); setReceipt(null); setDeleted(false);
    setStage("running"); setStep(0); setElapsed(0);
    const ctrl = new AbortController();
    abort.current = ctrl;
    const t0 = Date.now();
    const tick = setInterval(() => setElapsed((Date.now() - t0) / 1000), 200);
    // The server call is one request; we advance the stepper when each phase has realistically begun.
    const hardTimeout = setTimeout(() => ctrl.abort("timeout"), 180_000);
    try {
      const c = await consent({ data: { language: lang } });
      // Upload phase ends when the request body is sent; then the Space wakes / processes.
      timers.current.push(setTimeout(() => setStep(1), Math.min(1500, 200 + file.size / 20000)));
      timers.current.push(setTimeout(() => setStep(2), 6000));
      timers.current.push(setTimeout(() => setStep(3), 10000));
      const out = await analyzeVideo(file, c.id, ctrl.signal, { meta: meta ?? undefined, confirmedCost: signedIn ? (cost ?? 0) : undefined, jobId: jobId.current });
      setServerCost(null);
      if (signedIn) refreshWallet();
      clearTimers();
      setStep(4);
      const r = await loadReceipt({ data: { id: out.receipt_id } });
      setResp(out);
      setReceipt(r as unknown as ReceiptRow);
      setStage("done");
      saveRecent({ id: out.receipt_id, name: file.name, verdict: String((r as { verdict?: string })?.verdict ?? ""), at: Date.now() });
      setRecentKey((k) => k + 1);
      toast.success(L("Report ready", "রিপোর্ট প্রস্তুত"));
    } catch (e) {
      clearTimers();
      if (e instanceof AnalyzeError && e.kind === "login") { setLoginOpen(true); setStage("idle"); return; }
      if (e instanceof AnalyzeError && e.kind === "price" && e.credits) { setServerCost(e.credits); setStage("idle"); return; }
      const kind = e instanceof AnalyzeError ? e.kind : ctrl.signal.aborted ? (ctrl.signal.reason === "timeout" ? "timeout" : "cancelled") : "server";
      const msgs: Record<string, [string, string, boolean]> = {
        cancelled: ["Analysis cancelled.", "বিশ্লেষণ বাতিল করা হয়েছে।", true],
        waking: ["The model is still waking up. Please wait about a minute and retry.", "মডেল এখনও চালু হচ্ছে। প্রায় এক মিনিট অপেক্ষা করে আবার চেষ্টা করুন।", true],
        timeout: ["The model took too long to respond. Please retry.", "মডেল সাড়া দিতে বেশি সময় নিয়েছে। আবার চেষ্টা করুন।", true],
        rate: ["You reached the limit of 5 analyses per hour. Please try later.", "ঘণ্টায় ৫টি বিশ্লেষণের সীমা পূর্ণ হয়েছে। পরে চেষ্টা করুন।", false],
        credits: ["Insufficient credits. Buy credits or upgrade your plan on Pricing.", "পর্যাপ্ত ক্রেডিট নেই। মূল্য পাতায় ক্রেডিট কিনুন বা প্ল্যান আপগ্রেড করুন।", false],
        network: ["Connection problem. Check your internet and retry.", "সংযোগ সমস্যা। ইন্টারনেট দেখে আবার চেষ্টা করুন।", true],
        invalid: [e instanceof Error ? e.message : "Invalid file.", "ফাইলটি গ্রহণযোগ্য নয়।", false],
        server: ["Analysis failed on the server. Please retry.", "সার্ভারে বিশ্লেষণ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।", true],
      };
      const [en, bn, retry] = msgs[kind] ?? msgs.server;
      setErr({ msg: L(en, bn), retry });
      setStage("error");
      if (kind === "waking") setCountdown(45);
    } finally {
      clearInterval(tick);
      clearTimeout(hardTimeout);
      abort.current = null;
    }
  };

  const cancel = () => abort.current?.abort("cancel");
  useEffect(() => {
    if (countdown === null) return;
    if (countdown <= 0) { setCountdown(null); void run(); return; }
    const id = setTimeout(() => setCountdown((c) => (c === null ? null : c - 1)), 1000);
    return () => clearTimeout(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [countdown]);
  const reset = () => { setStage("idle"); setFile(null); setMeta(null); setServerCost(null); setResp(null); setReceipt(null); setErr(null); };

  const q = estimateFor(rules, meta);
  const cost = serverCost ?? (q?.ok ? q.credits : null);
  // Missing browser-side dimensions are recoverable: the server probes the
  // uploaded file and will ask for confirmation if its measured price differs.
  const priceBlocked = !!q && !q.ok && q.error !== "BAD_MEDIA";
  const short = signedIn && balance !== null && cost !== null && balance < cost;
  const canRun = !signedIn || (!!file && agreed && stage !== "running" && !priceBlocked && !short);
  const verifyLabel = !signedIn ? L("Sign in to analyze", "বিশ্লেষণ করতে সাইন ইন করুন") : balance !== null && balance >= 999999 ? L("Verify Now — Free (admin)", "এখনই যাচাই — ফ্রি (অ্যাডমিন)") : cost !== null ? L(`Verify Now — ${cost} Credits`, `এখনই যাচাই — ${cost} ক্রেডিট`) : mode === "image" ? L("Analyze image", "ছবি বিশ্লেষণ") : L("Analyze video", "ভিডিও বিশ্লেষণ");

  return (
    <div id="analyzer" className="scroll-mt-24">
      <LoginPrompt open={loginOpen} onClose={() => setLoginOpen(false)} />
      {showTitle && <>
      <h1 className="font-display text-3xl sm:text-4xl font-bold">{mode === "image" ? L("Analyze an image", "ছবি বিশ্লেষণ") : L("Analyze a video", "ভিডিও বিশ্লেষণ")}</h1>
      <p className="mt-2 text-muted-foreground max-w-2xl">{L("Runs our model on Hugging Face. You get an automated estimate, not proof.", "Hugging Face-এ আমাদের মডেল চালায়। আপনি একটি স্বয়ংক্রিয় অনুমান পাবেন, প্রমাণ নয়।")}</p>
      </>}

      {(stage === "idle" || stage === "error") && (
        <div className="mt-8 grid gap-4 lg:grid-cols-[1.4fr_1fr]">
          <div
            onDragOver={(e) => { e.preventDefault(); setDrag(true); }}
            onDragLeave={() => setDrag(false)}
            onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) pick(f); }}
            className={`surface scan-grid rounded-2xl border-2 border-dashed p-8 sm:p-12 text-center transition ${drag ? "border-primary bg-accent" : "border-border"}`}
          >
            <Upload className="mx-auto h-10 w-10 text-highlight" aria-hidden />
            <p className="mt-4 font-display text-xl">{mode === "image" ? L("Drag and drop an image", "ছবি টেনে আনুন") : L("Drag and drop a video or image", "ভিডিও বা ছবি টেনে আনুন")}</p>
            <p className="mt-1 text-sm text-muted-foreground">MP4 · MOV · WebM · {L("max 25 MB, 30 s", "সর্বোচ্চ ২৫ MB, ৩০ সেকেন্ড")} · JPG · PNG · WebP {L("up to 10 MB", "১০ MB পর্যন্ত")}</p>
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              <Button onClick={() => signedIn ? input.current?.click() : setLoginOpen(true)} className="btn-primary">{L("Choose file", "ফাইল বাছুন")}</Button>
              {mode !== "image" && <button onClick={useSample} className="btn-secondary"><Film className="h-4 w-4" />{L("Use a sample clip", "নমুনা ক্লিপ ব্যবহার করুন")}</button>}
            </div>
            {!signedIn && <p className="mt-4 text-sm text-muted-foreground">{L("Sign in or register before any analysis, including the sample clip.", "নমুনা ক্লিপসহ যেকোনো বিশ্লেষণের আগে সাইন ইন বা নিবন্ধন করুন।")}</p>}
            <input ref={input} type="file" accept={mode === "image" ? IMAGE_TYPES.join(",") : ACCEPT} className="sr-only" aria-label="Choose a video or image file" tabIndex={-1} onChange={(e) => { const f = e.target.files?.[0]; if (f) pick(f); e.target.value = ""; }} />
            {preview && (
              <div className="mt-6 mx-auto max-w-xs overflow-hidden rounded-xl border border-border">
                <video src={preview.url} muted playsInline controls className="w-full max-h-40 bg-muted" />
                <div className="px-3 py-1.5 text-xs text-muted-foreground font-mono">{preview.dur !== null ? `${preview.dur.toFixed(1)} s` : "…"}</div>
              </div>
            )}
            {file && (
              <div className="mt-3 inline-flex items-center gap-3 rounded-xl bg-muted px-4 py-2 text-sm">
                <CheckCircle2 className="h-4 w-4 text-real" aria-hidden />
                <span className="truncate max-w-[200px]">{file.name}</span>
                <span className="text-muted-foreground">{(file.size / 1024 / 1024).toFixed(2)} MB</span>
                <button onClick={() => { setFile(null); setMeta(null); }} aria-label={L("Remove file", "ফাইল সরান")}><X className="h-4 w-4" /></button>
              </div>
            )}
            <p className="mt-4 text-[11px] text-muted-foreground">{L("Sample: Novara Media interview excerpt, CC BY 3.0 via Wikimedia Commons.", "নমুনা: Novara Media সাক্ষাৎকারের অংশ, CC BY 3.0, Wikimedia Commons।")}</p>
          </div>

          <div className="surface rounded-2xl p-6 flex flex-col">
            <h2 className="font-display font-semibold">{L("Before you upload", "আপলোডের আগে")}</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground">
              <li><b className="text-foreground">{L("Analyzed:", "বিশ্লেষণ:")}</b> {L("the faces in the video you choose.", "আপনার বাছাই করা ভিডিওর মুখ।")}</li>
              <li><b className="text-foreground">{L("Deleted:", "মুছে ফেলা:")}</b> {L("the media, right after analysis.", "বিশ্লেষণের পরপরই মিডিয়া।")}</li>
              <li><b className="text-foreground">{L("Kept:", "রাখা হয়:")}</b> {L("only the file hash, verdict and report.", "শুধু ফাইল হ্যাশ, ফলাফল ও রিপোর্ট।")}</li>
            </ul>
            <label className="mt-4 flex items-start gap-3 text-sm cursor-pointer">
              <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} className="mt-0.5 h-4 w-4 accent-[color:var(--primary)]" />
              <span>{L("I agree to this analysis.", "আমি এই বিশ্লেষণে সম্মতি দিচ্ছি।")} <Link to="/trust" className="underline">{L("Trust Center", "ট্রাস্ট সেন্টার")}</Link></span>
            </label>
            {file && meta && <CostPanel meta={meta} rules={rules} balance={balance} signedIn={signedIn} serverCost={serverCost} />}
            <Button onClick={run} disabled={!canRun} className="btn-primary mt-6 hidden md:inline-flex">{verifyLabel}</Button>
            <p className="mt-3 text-xs text-muted-foreground">{L("Each check uses credits based on the file's length and resolution. Failed checks are refunded.", "প্রতিটি যাচাইয়ে ফাইলের দৈর্ঘ্য ও রেজোলিউশন অনুযায়ী ক্রেডিট লাগে। ব্যর্থ যাচাইয়ে ফেরত হয়।")} <Link to="/dashboard" className="underline">{L("Dashboard", "ড্যাশবোর্ড")}</Link></p>
            {!agreed && file && <p className="mt-2 text-xs text-muted-foreground">{L("Tick the consent box to continue.", "চালিয়ে যেতে সম্মতির ঘরে টিক দিন।")}</p>}
          </div>
        </div>
      )}

      <div aria-live="assertive">
        {err && (
          <div className="mt-4 rounded-2xl border border-fake/50 p-4 flex flex-wrap items-center gap-3 text-sm">
            <X className="h-4 w-4 text-fake" aria-hidden /> <span className="flex-1">{err.msg}{countdown !== null && <> {L(`Retrying automatically in ${countdown} s.`, `${countdown} সেকেন্ডে নিজে থেকে আবার চেষ্টা হবে।`)}</>}</span>
            {err.retry && file && agreed && <button onClick={run} className="btn-secondary"><RotateCw className="h-4 w-4" />{L("Retry", "আবার চেষ্টা")}</button>}
          </div>
        )}
      </div>

      {stage === "running" && (
        <div className="mt-8 glass rounded-2xl p-6 sm:p-8">
          <div className="flex items-center justify-between gap-3">
            <h2 className="font-display text-xl font-semibold">{L("Analyzing your video", "আপনার ভিডিও বিশ্লেষণ হচ্ছে")}</h2>
            <span className="font-mono text-sm text-muted-foreground" aria-label="elapsed">{elapsed.toFixed(0)} s</span>
          </div>
          <ol className="mt-6 space-y-2" aria-live="polite">
            {STEPS.map((s, i) => (
              <li key={s.en} className={`flex items-center gap-3 rounded-xl border p-3 text-sm ${i < step ? "border-real/40" : i === step ? "border-primary" : "border-border opacity-50"}`}>
                {i < step ? <CheckCircle2 className="h-5 w-5 text-real" aria-hidden /> : i === step ? <Loader2 className="h-5 w-5 animate-spin text-highlight" aria-hidden /> : <span className="h-5 w-5 rounded-full border border-border" aria-hidden />}
                {L(s.en, s.bn)}
              </li>
            ))}
          </ol>
          <div className="mt-6 space-y-2" aria-hidden><div className="skeleton h-4 w-2/3" /><div className="skeleton h-4 w-1/2" /></div>
          <button onClick={cancel} className="btn-secondary mt-6">{L("Cancel", "বাতিল")}</button>
        </div>
      )}

      {stage === "done" && receipt && (
        <div className="mt-8 space-y-4">
          <ReportView receipt={receipt} rawHf={resp?.raw_hf} />
          <div className="flex flex-wrap gap-3">
            <Link to="/report/$id" params={{ id: receipt.id }} className="btn-secondary">{L("Open shareable report", "শেয়ারযোগ্য রিপোর্ট খুলুন")}</Link>
            {resp?.delete_token && !deleted && (
              <button className="btn-secondary text-fake" onClick={async () => {
                try { const token = resp?.delete_token; if (!token) return; await removeReceipt({ data: { id: receipt.id, token } }); setDeleted(true); toast.success(L("Report deleted", "রিপোর্ট মুছে ফেলা হয়েছে")); }
                catch { toast.error(L("Could not delete", "মোছা যায়নি")); }
              }}>{L("Delete my report", "আমার রিপোর্ট মুছুন")}</button>
            )}
            <button onClick={reset} className="btn-secondary">{L("Analyze another", "আরেকটি বিশ্লেষণ")}</button>
          </div>
          {deleted && <p className="text-sm text-muted-foreground">{L("Deleted. Nothing about this check remains on our servers.", "মুছে ফেলা হয়েছে। এই যাচাইয়ের কিছুই আমাদের সার্ভারে নেই।")}</p>}
        </div>
      )}

      {stage !== "running" && <RecentAnalyses key={recentKey} />}

      {/* Mobile bottom action bar */}
      {(stage === "idle" || stage === "error" || stage === "running") && (
        <div className="md:hidden fixed inset-x-0 bottom-0 z-30 glass border-t border-border p-3 flex gap-2">
          {stage === "running"
            ? <button onClick={cancel} className="btn-secondary flex-1">{L("Cancel", "বাতিল")} · {elapsed.toFixed(0)} s</button>
            : <Button onClick={run} disabled={!canRun} className="btn-primary flex-1">{!signedIn ? verifyLabel : !file ? L("Choose a file first", "আগে ফাইল বাছুন") : !agreed ? L("Give consent to continue", "চালাতে সম্মতি দিন") : verifyLabel}</Button>}
        </div>
      )}
    </div>
  );
}
