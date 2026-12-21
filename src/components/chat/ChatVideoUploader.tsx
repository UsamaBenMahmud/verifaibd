import { useEffect, useRef, useState } from "react";
import { Film, Loader2, ShieldCheck, Upload, X } from "lucide-react";
import { readMeta, validateVideo, type MediaMeta } from "@/lib/analyzeClient";
import type { ExplainableVideoAnalysis } from "@/lib/chat/videoTemporal";
import { TYPE_MESSAGE, WEB_MAX_BYTES, WEB_MAX_SECONDS } from "@/lib/apiLimits";
import { estimateChatTaskCredits } from "@/lib/chat/creditsArchitecture";
import type { ChatLanguage, ChatVideoAnalysisPayload } from "@/lib/chat/types";
import { HF_SPACE_ID } from "@/lib/links";
import { Button } from "@/components/ui/button";

const SAMPLE_URL = "/samples/sample-interview.mp4";
const VIDEO_ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm";
const BASE_ALLOWED_MIMES = new Set(["video/mp4", "video/quicktime", "video/webm"]);

function tr(lang: ChatLanguage, en: string, bn: string, banglish: string): string {
  if (lang === "bn") return bn;
  if (lang === "banglish") return banglish;
  return en;
}

export function ChatVideoUploader({
  lang,
  disabled,
  onResult,
}: {
  lang: ChatLanguage;
  disabled?: boolean;
  onResult: (
    payload: ChatVideoAnalysisPayload,
    fileName: string,
    uploaderLang: ChatLanguage,
    videoUrl?: string,
    explainable?: ExplainableVideoAnalysis,
  ) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [meta, setMeta] = useState<MediaMeta | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [running, setRunning] = useState(false);
  const [stage, setStage] = useState<"idle" | "uploading" | "inferring">("idle");
  const [elapsed, setElapsed] = useState(0);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const selectFile = async (picked: File) => {
    setError(null);
    if (picked.size <= 0) {
      setFile(null);
      setMeta(null);
      setError(
        tr(
          lang,
          "The selected video file is empty (0 bytes).",
          "নির্বাচিত ভিডিও ফাইলটি খালি (০ বাইট)।",
          "Select kora video file-ta empty (0 bytes).",
        ),
      );
      return;
    }

    const baseMime = (picked.type || "").split(";")[0].trim().toLowerCase();
    const ext = picked.name.toLowerCase().split(".").pop() ?? "";
    if (baseMime && !BASE_ALLOWED_MIMES.has(baseMime) && !["mp4", "mov", "webm"].includes(ext)) {
      setFile(null);
      setMeta(null);
      setError(lang === "bn" ? TYPE_MESSAGE.bn : TYPE_MESSAGE.en);
      return;
    }

    // Normalize codec-parameterized WebM types (e.g., `video/webm;codecs=vp8`) for validation
    const normalizedFile =
      baseMime && baseMime !== picked.type
        ? new File([picked], picked.name, { type: baseMime })
        : picked;

    const validationErr = await validateVideo(normalizedFile);
    if (validationErr) {
      setFile(null);
      setMeta(null);
      setError(lang === "bn" ? validationErr.bn : validationErr.en);
      return;
    }

    try {
      setMeta(await readMeta(picked));
    } catch {
      setMeta(null);
    }
    setFile(picked);
  };

  const loadSample = async () => {
    setError(null);
    try {
      const res = await fetch(SAMPLE_URL);
      if (!res.ok) throw new Error("Sample unavailable");
      const blob = await res.blob();
      await selectFile(new File([blob], "sample-interview.mp4", { type: "video/mp4" }));
    } catch {
      setError(
        tr(
          lang,
          "Could not load sample clip.",
          "নমুনা ক্লিপ লোড করা যায়নি।",
          "Sample clip load kora jayni.",
        ),
      );
    }
  };

  const taskEstimate = file
    ? estimateChatTaskCredits({
        kind: "video",
        width: meta?.width || 1280,
        height: meta?.height || 720,
        seconds: Math.min(WEB_MAX_SECONDS, meta?.seconds || 10),
        bytes: file.size,
      })
    : null;

  const cancelUpload = () => {
    abortRef.current?.abort();
  };

  const analyze = async () => {
    if (!file || running || disabled) return;
    setRunning(true);
    setStage("uploading");
    setError(null);
    setElapsed(0);
    const t0 = Date.now();
    const timer = setInterval(() => {
      const sec = (Date.now() - t0) / 1000;
      setElapsed(sec);
      if (sec >= 0.8) setStage("inferring");
    }, 200);
    const ctrl = new AbortController();
    abortRef.current = ctrl;
    const timeout = setTimeout(() => ctrl.abort(), 180_000);

    try {
      const fd = new FormData();
      fd.append("file", file, file.name);
      if (meta?.width) fd.append("video_width", String(meta.width));
      if (meta?.height) fd.append("video_height", String(meta.height));
      if (meta?.seconds) fd.append("video_seconds", String(meta.seconds));

      const res = await fetch("/api/chat", {
        method: "POST",
        body: fd,
        signal: ctrl.signal,
      });
      const body = (await res.json().catch(() => ({}))) as Record<string, unknown>;
      if (!res.ok) {
        throw new Error(
          typeof body.error === "string" ? body.error : `Verification failed (${res.status})`,
        );
      }
      const videoUrl = URL.createObjectURL(file);
      onResult(
        body as unknown as ChatVideoAnalysisPayload,
        file.name,
        lang,
        videoUrl,
        body.explainable as ExplainableVideoAnalysis | undefined,
      );
      setFile(null);
      setMeta(null);
    } catch (err) {
      if (ctrl.signal.aborted) {
        setError(
          tr(
            lang,
            "Upload cancelled or timed out while waiting for Hugging Face.",
            "আপলোড বাতিল হয়েছে অথবা Hugging Face Space-এর সময় শেষ হয়েছে।",
            "Upload cancel hoyeche ba Hugging Face Space response korte timeout hoyeche.",
          ),
        );
      } else {
        setError(err instanceof Error ? err.message : "Verification failed.");
      }
    } finally {
      clearInterval(timer);
      clearTimeout(timeout);
      abortRef.current = null;
      setRunning(false);
      setStage("idle");
    }
  };

  const progressWidth = stage === "uploading" ? 42 : stage === "inferring" ? 82 : 0;

  return (
    <div className="mt-3 rounded-2xl border border-border bg-bg-surface/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-mono text-cyan">
          <Film className="h-4 w-4" aria-hidden />
          <span>
            {tr(
              lang,
              `HF Detector: ${HF_SPACE_ID}`,
              `HF ডিটেক্টর: ${HF_SPACE_ID}`,
              `HF Detector: ${HF_SPACE_ID}`,
            )}
          </span>
        </div>
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
          {Math.round(WEB_MAX_BYTES / (1024 * 1024))} MB · {WEB_MAX_SECONDS}s max
        </span>
      </div>

      {!file ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDrag(true);
          }}
          onDragLeave={() => setDrag(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDrag(false);
            const dropped = e.dataTransfer.files?.[0];
            if (dropped) void selectFile(dropped);
          }}
          className={`rounded-xl border border-dashed p-5 text-center transition ${
            drag ? "border-cyan bg-primary/10" : "border-border hover:border-cyan/60"
          }`}
        >
          <input
            ref={inputRef}
            type="file"
            accept={VIDEO_ACCEPT}
            className="hidden"
            aria-label="Choose video file"
            onChange={(e) => {
              const picked = e.target.files?.[0];
              if (picked) void selectFile(picked);
              e.target.value = "";
            }}
          />
          <Upload className="mx-auto h-6 w-6 text-cyan" aria-hidden />
          <p className="mt-2 text-sm font-medium">
            {tr(
              lang,
              "Drop a video here or choose a file (MP4, MOV, WebM)",
              "এখানে ভিডিও ড্রপ করুন বা ফাইল নির্বাচন করুন (MP4, MOV, WebM)",
              "Ekhane video drop korun ba file select korun (MP4, MOV, WebM)",
            )}
          </p>
          <div className="mt-3 flex flex-wrap justify-center gap-2">
            <Button
              type="button"
              size="sm"
              onClick={() => inputRef.current?.click()}
              disabled={running || disabled}
            >
              {tr(lang, "Choose Video", "ভিডিও বাছুন", "Video Choose Korun")}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => void loadSample()}
              disabled={running || disabled}
            >
              {tr(lang, "Use Sample Clip", "নমুনা ক্লিপ ব্যবহার", "Sample Clip Use Korun")}
            </Button>
          </div>
        </div>
      ) : (
        <div className="space-y-3">
          {previewUrl && (
            <video
              src={previewUrl}
              controls
              muted
              playsInline
              className="w-full max-h-52 rounded-xl border border-border bg-black/50 object-contain"
            />
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="min-w-0">
              <p className="truncate font-medium text-foreground">{file.name}</p>
              <p className="font-mono text-muted-foreground">
                {(file.size / (1024 * 1024)).toFixed(2)} MB
                {meta?.width && meta?.height ? ` · ${meta.width}×${meta.height}` : ""}
                {meta?.seconds ? ` · ${meta.seconds.toFixed(1)}s` : ""}
              </p>
            </div>
            {!running && (
              <Button
                type="button"
                size="sm"
                variant="ghost"
                onClick={() => {
                  setFile(null);
                  setMeta(null);
                  setError(null);
                }}
                aria-label="Remove selected video"
              >
                <X className="h-4 w-4" />
              </Button>
            )}
          </div>

          {taskEstimate && (
            <div className="rounded-xl border border-border bg-background/60 px-3 py-2 text-xs flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {tr(lang, "Task pricing preview:", "টাস্ক প্রাইসিং প্রিভিউ:", "Task pricing preview:")}{" "}
                <strong className="font-mono text-foreground">
                  {taskEstimate.ok ? `${taskEstimate.credits} credit(s)` : taskEstimate.detail}
                </strong>
              </span>
              <span className="font-mono text-[11px] text-highlight">
                {tr(
                  lang,
                  "Demo mode · 0 real credits charged",
                  "ডেমো মোড · ০ আসল ক্রেডিট কাটা হবে",
                  "Demo mode · 0 real credit kata hobe",
                )}
              </span>
            </div>
          )}

          {running && (
            <div className="space-y-1.5" aria-live="polite">
              <div className="h-1.5 w-full rounded-full bg-muted overflow-hidden">
                <div
                  className="h-full bg-primary transition-all duration-300"
                  style={{ width: `${progressWidth}%` }}
                />
              </div>
              <p className="text-[11px] font-mono text-muted-foreground">
                {stage === "uploading"
                  ? tr(
                      lang,
                      "Sending video in memory…",
                      "মেমরিতে ভিডিও পাঠানো হচ্ছে…",
                      "Memory-te video pathano hocche…",
                    )
                  : tr(
                      lang,
                      `Running Hugging Face inference (${elapsed.toFixed(1)}s)…`,
                      `Hugging Face যাচাই চলছে (${elapsed.toFixed(1)}s)…`,
                      `Hugging Face inference cholche (${elapsed.toFixed(1)}s)…`,
                    )}
              </p>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="inline-flex items-center gap-1.5 text-[11px] text-muted-foreground">
              <ShieldCheck className="h-3.5 w-3.5 text-real" aria-hidden />
              {tr(
                lang,
                "Processed in memory and deleted immediately. Never uses Kaggle showcase.",
                "মেমরিতে প্রসেস করে সাথে সাথেই মুছে ফেলা হয়। Kaggle শোকেস ব্যবহার হয় না।",
                "Memory-te check kore sathe sathei delete hoy. Kaggle showcase use hoy na.",
              )}
            </p>
            <div className="flex items-center gap-2">
              {running && (
                <Button type="button" size="sm" variant="outline" onClick={cancelUpload}>
                  {tr(lang, "Cancel", "বাতিল", "Cancel")}
                </Button>
              )}
              <Button
                type="button"
                size="sm"
                onClick={() => void analyze()}
                disabled={running || disabled}
              >
                {running ? (
                  <>
                    <Loader2 className="mr-1.5 h-3.5 w-3.5 animate-spin" />
                    {tr(
                      lang,
                      `Checking (${elapsed.toFixed(1)}s)…`,
                      `যাচাই হচ্ছে (${elapsed.toFixed(1)}s)…`,
                      `Checking (${elapsed.toFixed(1)}s)…`,
                    )}
                  </>
                ) : (
                  tr(lang, "Verify Video", "ভিডিও যাচাই করুন", "Video Verify Korun")
                )}
              </Button>
            </div>
          </div>
        </div>
      )}

      {error && (
        <p
          role="alert"
          className="rounded-xl border border-fake/40 bg-fake/10 px-3 py-2 text-xs text-fake"
        >
          {error}
        </p>
      )}
    </div>
  );
}
