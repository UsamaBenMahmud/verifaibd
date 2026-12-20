import { useEffect, useRef, useState } from "react";
import { Image as ImageIcon, Loader2, ShieldCheck, Upload, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ALLOWED_IMAGE_MIME_TYPES,
  detectImageFormatFromBytes,
  IMAGE_MAX_BYTES,
  IMAGE_MAX_MB,
  normalizeImageMimeType,
  parseImageDimensions,
} from "@/lib/chat/imageForensics";
import type { ChatImageAnalysisPayload, ChatLanguage } from "@/lib/chat/types";
import { DEFAULT_PRICING, quote } from "@/lib/pricingEngine";

const IMAGE_ACCEPT = "image/jpeg,image/png,image/webp,.jpg,.jpeg,.png,.webp";

function tr(lang: ChatLanguage, en: string, bn: string, banglish: string): string {
  if (lang === "bn") return bn;
  if (lang === "banglish") return banglish;
  return en;
}

async function computeSpatialHeatmap(file: File): Promise<ChatImageAnalysisPayload["heatmap"]> {
  if (typeof window === "undefined" || typeof createImageBitmap !== "function") {
    return null;
  }
  try {
    const bmp = await createImageBitmap(file);
    const w = 80;
    const h = 80;
    const canvas = document.createElement("canvas");
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bmp.close();
      return null;
    }
    ctx.drawImage(bmp, 0, 0, w, h);
    bmp.close();
    const { data } = ctx.getImageData(0, 0, w, h);

    // Grayscale luminance + Laplacian high-frequency variance over an 8x8 block grid
    const gray = new Float32Array(w * h);
    for (let i = 0; i < w * h; i++) {
      const p = i * 4;
      gray[i] = 0.299 * data[p] + 0.587 * data[p + 1] + 0.114 * data[p + 2];
    }

    const rows = 8;
    const cols = 8;
    const rawCells: number[] = [];
    let maxVal = 1e-6;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        let sum = 0;
        let count = 0;
        for (let y = r * 10 + 1; y < (r + 1) * 10 - 1; y++) {
          for (let x = c * 10 + 1; x < (c + 1) * 10 - 1; x++) {
            const idx = y * w + x;
            const lap = Math.abs(
              4 * gray[idx] - gray[idx - 1] - gray[idx + 1] - gray[idx - w] - gray[idx + w],
            );
            sum += lap;
            count++;
          }
        }
        const mean = count > 0 ? sum / count : 0;
        if (mean > maxVal) maxVal = mean;
        rawCells.push(mean);
      }
    }

    return {
      rows,
      cols,
      cells: rawCells.map((v) => Number((v / maxVal).toFixed(3))),
      method: "spatial_laplacian_energy",
      disclaimer_en:
        "Client-side spatial high-frequency variance overlay (not a neural pixel segmentation mask).",
      disclaimer_bn:
        "ব্রাউজার মেমরিতে গণনাকৃত স্প্যাশিয়াল হাই-ফ্রিকোয়েন্সি ভ্যারিয়েন্স ওভারলে (এটি নিউরাল পিক্সেল মাস্ক নয়)।",
    };
  } catch {
    return null;
  }
}

export function ChatImageUploader({
  lang,
  modelId = "aahsann/verifai-deepfake-detector",
  license = "VerifAI Checkpoint",
  disabled,
  comingSoon = false,
  onResult,
}: {
  lang: ChatLanguage;
  modelId?: string;
  license?: string;
  disabled?: boolean;
  comingSoon?: boolean;
  onResult: (
    payload: ChatImageAnalysisPayload,
    fileName: string,
    uploaderLang: ChatLanguage,
    previewUrl?: string,
  ) => void;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const abortRef = useRef<AbortController | null>(null);
  const [file, setFile] = useState<File | null>(null);
  const [jobId, setJobId] = useState<string | null>(null);
  const [dims, setDims] = useState<{ width: number; height: number } | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [drag, setDrag] = useState(false);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      abortRef.current?.abort();
    };
  }, []);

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
      setDims(null);
      setError(
        tr(
          lang,
          "The selected image file is empty (0 bytes).",
          "নির্বাচিত ছবি ফাইলটি খালি (০ বাইট)।",
          "Select kora chobi-ta empty (0 bytes).",
        ),
      );
      return;
    }
    if (picked.size > IMAGE_MAX_BYTES) {
      setFile(null);
      setDims(null);
      setError(
        tr(
          lang,
          `Image too large. Maximum size is ${IMAGE_MAX_MB} MB (JPEG, PNG, or WebP).`,
          `ছবিটি খুব বড়। সর্বোচ্চ সীমা ${IMAGE_MAX_MB} MB (JPEG, PNG বা WebP)।`,
          `Chobi-ta beshi boro. Max size ${IMAGE_MAX_MB} MB (JPEG, PNG ba WebP).`,
        ),
      );
      return;
    }

    const mime = normalizeImageMimeType(picked.type || "");
    const allowedSet = new Set<string>([...ALLOWED_IMAGE_MIME_TYPES, "image/jpg"]);
    if (mime && !allowedSet.has(mime)) {
      setFile(null);
      setDims(null);
      setError(
        tr(
          lang,
          "Only JPEG, PNG, and WebP images are supported.",
          "শুধু JPEG, PNG ও WebP ছবি গ্রহণযোগ্য।",
          "Shudhu JPEG, PNG ar WebP chobi support kore.",
        ),
      );
      return;
    }

    try {
      // Inspect only the leading header slice for client format + dimension preview (avoids full RAM buffer).
      const headerSlice = picked.slice(0, Math.min(picked.size, 262_144));
      const bytes = new Uint8Array(await headerSlice.arrayBuffer());
      const fmt = detectImageFormatFromBytes(bytes);
      if (!fmt) {
        setFile(null);
        setDims(null);
        setError(
          tr(
            lang,
            "Invalid or corrupted JPEG/PNG/WebP header.",
            "ছবিটির হেডার সঠিক নয় বা ফাইলটি নষ্ট।",
            "Valid JPEG, PNG ba WebP file header pawa jayni.",
          ),
        );
        return;
      }
      const parsed = parseImageDimensions(bytes, fmt);
      setDims(parsed);
      setJobId(crypto.randomUUID());
      setFile(picked);
    } catch {
      setFile(null);
      setDims(null);
      setError(
        tr(
          lang,
          "Could not read the selected image.",
          "নির্বাচিত ছবিটি পড়া যায়নি।",
          "Chobi-ta read kora jayni.",
        ),
      );
    }
  };

  const taskEstimate =
    file && dims
      ? quote(DEFAULT_PRICING, {
          kind: "image",
          width: dims.width,
          height: dims.height,
          bytes: file.size,
        })
      : null;

  const analyze = async () => {
    if (comingSoon) {
      setError(
        tr(
          lang,
          "Image Deepfake Detection is coming soon.",
          "ইমেজ ডিপফেক ডিটেকশন শীঘ্রই আসছে। (Image Deepfake Detection is coming soon.)",
          "Image Deepfake Detection shighroi asche. (Image Deepfake Detection is coming soon.)",
        ),
      );
      return;
    }
    if (!file || running || disabled) return;
    setError(null);
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;

    try {
      const form = new FormData();
      form.append("file", file, file.name);
      form.append("media_kind", "image");
      form.append("job_id", jobId ?? crypto.randomUUID());
      if (taskEstimate?.ok) {
        form.append("confirmed_cost", String(taskEstimate.credits));
      }

      const headers: Record<string, string> = {};
      try {
        const { supabase } = await import("@/integrations/supabase/client");
        const { data } = await supabase.auth.getSession();
        const accessToken = data?.session?.access_token;
        if (accessToken) {
          headers.Authorization = `Bearer ${accessToken}`;
        }
      } catch {
        // Anonymous local demo mode when Supabase client env/session is absent
      }

      const res = await fetch("/api/chat", {
        method: "POST",
        headers,
        body: form,
        signal: controller.signal,
      });

      const body = (await res.json().catch(() => ({}))) as Partial<ChatImageAnalysisPayload> & {
        error?: string;
        kind?: string;
      };
      if (!res.ok) {
        throw new Error(body.error || `Image analysis failed (HTTP ${res.status})`);
      }

      const heatmap = await computeSpatialHeatmap(file);
      const reportPreviewUrl =
        typeof URL !== "undefined" && typeof URL.createObjectURL === "function"
          ? URL.createObjectURL(file)
          : undefined;
      onResult(
        {
          ...(body as ChatImageAnalysisPayload),
          ...(heatmap ? { heatmap } : {}),
        },
        file.name,
        lang,
        reportPreviewUrl,
      );
      setFile(null);
      setJobId(null);
      setDims(null);
      if (inputRef.current) inputRef.current.value = "";
    } catch (err) {
      if (err instanceof DOMException && err.name === "AbortError") {
        setError(
          tr(
            lang,
            "Image analysis cancelled.",
            "ছবি বিশ্লেষণ বাতিল করা হয়েছে।",
            "Image analysis cancel kora hoyeche.",
          ),
        );
      } else {
        setError(err instanceof Error ? err.message : "Image analysis failed");
      }
    } finally {
      abortRef.current = null;
      setRunning(false);
    }
  };

  const cancel = () => {
    abortRef.current?.abort();
    abortRef.current = null;
    setRunning(false);
  };

  return (
    <div className="mt-3 rounded-2xl border border-border bg-bg-surface/70 p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-mono text-cyan">
          <ImageIcon className="h-4 w-4 shrink-0" aria-hidden />
          <span>
            {tr(lang, "In-Chat Image Forensics", "চ্যাটে ইমেজ ফরেনসিক্স", "In-Chat Image Forensics")}
          </span>
        </div>
        <span className="rounded-full border border-border px-2 py-0.5 text-[11px] font-mono text-muted-foreground">
          {modelId} · {license}
        </span>
      </div>

      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          const dropped = e.dataTransfer.files[0];
          if (dropped) void selectFile(dropped);
        }}
        className={`rounded-xl border border-dashed p-4 text-center transition ${
          drag ? "border-cyan bg-cyan/5" : "border-border bg-background/40"
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept={IMAGE_ACCEPT}
          aria-label={tr(
            lang,
            "Choose image file (JPEG, PNG, or WebP)",
            "ছবি নির্বাচন করুন (JPEG, PNG বা WebP)",
            "Chobi select korun (JPEG, PNG ba WebP)",
          )}
          className="sr-only"
          onChange={(e) => {
            const picked = e.target.files?.[0];
            if (picked) void selectFile(picked);
          }}
        />

        {!file ? (
          <div className="space-y-2">
            <Upload className="h-5 w-5 mx-auto text-muted-foreground" aria-hidden />
            <p className="text-xs text-muted-foreground">
              {tr(
                lang,
                `Drop JPEG, PNG, or WebP photo here (max ${IMAGE_MAX_MB} MB)`,
                `JPEG, PNG বা WebP ছবি এখানে দিন (সর্বোচ্চ ${IMAGE_MAX_MB} MB)`,
                `JPEG, PNG ba WebP chobi ekhane din (max ${IMAGE_MAX_MB} MB)`,
              )}
            </p>
            <div className="flex flex-wrap justify-center gap-2">
              <Button
                type="button"
                size="sm"
                variant="outline"
                disabled={disabled || running}
                onClick={() => inputRef.current?.click()}
              >
                {tr(lang, "Choose Photo", "ছবি বাছুন", "Chobi Select Korun")}
              </Button>
            </div>
          </div>
        ) : (
          <div className="space-y-3 text-left">
            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-mono font-semibold truncate">{file.name}</div>
                <div className="text-[11px] font-mono text-muted-foreground">
                  {(file.size / 1024 / 1024).toFixed(2)} MB
                  {dims ? ` · ${dims.width}×${dims.height}` : ""}
                </div>
              </div>
              <Button
                type="button"
                size="icon"
                variant="ghost"
                disabled={running}
                onClick={() => {
                  setFile(null);
                  setJobId(null);
                  setDims(null);
                  setError(null);
                  if (inputRef.current) inputRef.current.value = "";
                }}
                aria-label="Remove image"
              >
                <X className="h-4 w-4" />
              </Button>
            </div>

            {previewUrl && (
              <img
                src={previewUrl}
                alt={file.name}
                className="w-full max-h-48 rounded-lg object-contain bg-black/50"
              />
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] font-mono">
              <span className="text-muted-foreground inline-flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-real" aria-hidden />
                {tr(
                  lang,
                  "Separate pipeline · Deleted immediately after check",
                  "আলাদা পাইপলাইন · যাচাইয়ের পর সাথে সাথে মুছে ফেলা হয়",
                  "Separate pipeline · Check-er por delete hoye jay",
                )}
              </span>
              {taskEstimate?.ok && (
                <span className="text-highlight">
                  {tr(
                    lang,
                    `Preview cost: ${taskEstimate.credits} cr (0 deducted)`,
                    `প্রিভিউ খরচ: ${taskEstimate.credits} ক্রেডিট (০ কাটা হবে)`,
                    `Preview cost: ${taskEstimate.credits} cr (0 deducted)`,
                  )}
                </span>
              )}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button
                type="button"
                size="sm"
                disabled={disabled || running || comingSoon}
                onClick={() => void analyze()}
              >
                {running ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 mr-1.5 animate-spin" />
                    {tr(lang, "Analyzing Image…", "ছবি বিশ্লেষণ চলছে…", "Image analysis cholche…")}
                  </>
                ) : (
                  tr(lang, "Analyze Image", "ছবি যাচাই করুন", "Chobi Check Korun")
                )}
              </Button>

              {running && (
                <Button type="button" size="sm" variant="outline" onClick={cancel}>
                  {tr(lang, "Cancel", "বাতিল", "Cancel")}
                </Button>
              )}
            </div>
          </div>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-xl border border-fake/40 bg-fake/10 px-3 py-2 text-xs text-fake"
        >
          {error}
        </div>
      )}
    </div>
  );
}
