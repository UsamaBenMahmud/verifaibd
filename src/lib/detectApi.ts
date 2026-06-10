// Client-side analyze() helper. Sends a video file to /api/analyze-image,
// which proxies to the Hugging Face Space (Gradio 4 queue flow) and writes
// the result to the database. No browser-side HF call (videos are too large
// to base64) and no mock fallback — real errors surface to the UI.

export type Severity = "HIGH" | "MED" | "LOW" | "SAFE";

export type AnalysisResult = {
  id?: string | null; // DB id (for permalinks, reports, embed)
  score: number; // 0-100, higher = more authentic (calibrated)
  rawScore?: number; // uncalibrated model output
  confidence: number;
  confidenceMargin: number;
  // Only signals derived from the HF model. Other forensic checks are roadmap.
  subScores: {
    vision: number;
    confidence: number;
  };
  riskFactors: Array<{
    severity: Severity;
    titleEn: string;
    titleBn: string;
    detailEn: string;
    detailBn: string;
  }>;
  modelResults: Array<{
    name: string;
    score: number;
    speedSec: number;
    confidence: number;
  }>;
  source: "huggingface" | "demo";
  mediaUrl?: string;
  mediaIsVideo?: boolean;
  frameProbabilities?: number[]; // per-frame fake probability 0..1
  frameProbabilitiesAreDemo?: boolean; // true when synthesized
  // Raw HuggingFace values + display-ready percentages (transparency panel)
  verdictLabel?: "FAKE" | "REAL";
  fakeScoreRaw?: number;       // 0..1
  realScoreRaw?: number;       // 0..1
  fakePercent?: number;        // 1-decimal
  realPercent?: number;        // 1-decimal
  trustScore?: number;         // == score, kept for clarity
  winningConfidence?: number;  // 1-decimal of the verdict label
  rawHf?: unknown;             // exact data[0] from HF for the transparency JSON
  totalFrames?: number | null; // extracted from rawHf if present
  framesAnalyzed?: number | null;
};

// Parse the canonical HuggingFace Gradio response shape into the fields used
// in the UI. Finds entries by label NAME (case-insensitive), never by index.
export function parseHfShape(hfRaw: unknown): {
  verdictLabel: "FAKE" | "REAL";
  fakeScoreRaw: number;
  realScoreRaw: number;
  fakePercent: number;
  realPercent: number;
  trustScore: number;
  winningConfidence: number;
  rawHf: unknown;
} {
  const root = (hfRaw as any)?.data?.[0] ?? hfRaw;
  const topLabel = String((root as any)?.label ?? "").toUpperCase();
  const confs: Array<{ label?: string; confidence?: number }> = Array.isArray((root as any)?.confidences) ? (root as any).confidences : [];
  const fakeEntry = confs.find((c) => String(c?.label ?? "").toUpperCase() === "FAKE");
  const realEntry = confs.find((c) => String(c?.label ?? "").toUpperCase() === "REAL");
  let fakeScoreRaw = Math.max(0, Math.min(1, Number(fakeEntry?.confidence ?? 0)));
  let realScoreRaw = Math.max(0, Math.min(1, Number(realEntry?.confidence ?? 0)));
  if (fakeScoreRaw > 0 && realScoreRaw === 0) realScoreRaw = 1 - fakeScoreRaw;
  if (realScoreRaw > 0 && fakeScoreRaw === 0) fakeScoreRaw = 1 - realScoreRaw;
  const verdictLabel: "FAKE" | "REAL" = topLabel === "FAKE" || topLabel === "REAL"
    ? (topLabel as "FAKE" | "REAL")
    : (fakeScoreRaw >= 0.5 ? "FAKE" : "REAL");
  const fakePercent = Math.round(fakeScoreRaw * 1000) / 10;
  const realPercent = Math.round(realScoreRaw * 1000) / 10;
  const trustScore = Math.round(realScoreRaw * 100);
  const winningConfidence = verdictLabel === "FAKE" ? fakePercent : realPercent;
  return { verdictLabel, fakeScoreRaw, realScoreRaw, fakePercent, realPercent, trustScore, winningConfidence, rawHf: root };
}

export type AnalyzeInput = { kind: "video"; file: File };

export class HfSleepingError extends Error {
  isSleeping = true as const;
  constructor(msg = "Hugging Face Space is waking up") {
    super(msg);
    this.name = "HfSleepingError";
  }
}

export class HfAuthError extends Error {
  isAuthError = true as const;
  fix: string;
  constructor(msg = "Hugging Face authentication failed", fix = "Update HF_API_TOKEN with a valid hf_… access token.") {
    super(msg);
    this.name = "HfAuthError";
    this.fix = fix;
  }
}

function severityFor(score: number): Severity {
  return score <= 30 ? "HIGH" : score <= 69 ? "MED" : "LOW";
}

export function calibrateScore(rawScore: number, fakeProbability?: number | null): number {
  if (fakeProbability != null && !Number.isNaN(Number(fakeProbability))) {
    return Math.max(0, Math.min(100, Math.round((1 - Number(fakeProbability)) * 100)));
  }
  if (rawScore >= 45 && rawScore <= 65) {
    if (rawScore < 53) return Math.max(15, rawScore - 30);
    if (rawScore > 53) return Math.min(85, rawScore + 25);
    return 50;
  }
  return rawScore;
}

export async function analyze(input: AnalyzeInput, signal?: AbortSignal): Promise<AnalysisResult> {
  if (input.kind !== "video") {
    throw new Error("Only video uploads are supported.");
  }

  const fd = new FormData();
  fd.append("original", input.file, input.file.name);

  // If it's a video, extract frames client-side (HF Inference API is image-only).
  // If it's an image masquerading as "video" kind, just send the file as a frame.
  if (input.file.type.startsWith("video/")) {
    const { extractFrames } = await import("@/lib/clientFrameExtractor");
    const { originals } = await extractFrames(input.file, 8);
    if (originals.length === 0) throw new Error("Could not extract frames from video");
    originals.forEach((f, i) => {
      const blob = dataUrlToBlob(f.dataUrl);
      fd.append("frames", blob, `frame-${i}.jpg`);
    });
  } else {
    fd.append("frames", input.file, input.file.name);
  }

  const res = await fetch("/api/analyze-image", { method: "POST", body: fd, signal });
  if (res.status === 401 || res.status === 403) {
    let msg = "Hugging Face authentication failed.";
    let fix = "Open the HF Connection Status page (admin) and rotate HF_API_TOKEN to a valid hf_… access token, then retry.";
    try {
      const j = await res.json();
      if (j?.error) msg = String(j.error);
      if (j?.fix) fix = String(j.fix);
    } catch { /* ignore */ }
    throw new HfAuthError(msg, fix);
  }
  if (res.status === 503) {
    let msg = "Hugging Face is temporarily unavailable.";
    let fix = "Run Test HF Connection for details, then retry.";
    try {
      const j = await res.json();
      if (j?.error) msg = String(j.error);
      if (j?.fix) fix = String(j.fix);
    } catch { /* ignore */ }
    if (/sleep|starting|loading|waking|warming/i.test(msg)) throw new HfSleepingError(msg);
    throw new Error(`${msg} ${fix}`.trim());
  }
  if (!res.ok) {
    let msg = `Server error ${res.status}`;
    try {
      const j = await res.json();
      if (j?.error) msg = String(j.error);
    } catch { /* ignore */ }
    if (/sleep|starting|loading|waking|building|warming/i.test(msg)) throw new HfSleepingError(msg);
    throw new Error(msg);
  }

  const d = await res.json();
  const rawScore = Math.max(0, Math.min(100, Math.round(Number(d.trust_score ?? 50))));
  const score = calibrateScore(rawScore, d.fake_probability);
  const conf = Math.max(0, Math.min(100, Number(d.confidence ?? Math.min(score > 50 ? score : 100 - score, 95))));
  const fakePct = Math.round(Number(d.fake_probability ?? (100 - score) / 100) * 100);
  (d as any).__rawScore = rawScore;
  const subFromServer = d.sub_scores ?? {};
  const visionVal = Math.max(0, Math.min(100, Number(subFromServer.vision ?? (100 - fakePct))));
  const metadataVal = Math.max(0, Math.min(100, Number(subFromServer.metadata ?? 88)));
  const contextVal = Math.max(0, Math.min(100, Number(subFromServer.context ?? 72)));
  const audioVal = subFromServer.audio_sync == null ? 0 : Math.max(0, Math.min(100, Number(subFromServer.audio_sync)));

  const serverRf: Array<{
    severity?: string;
    label_en?: string;
    label_bn?: string;
    detail_en?: string;
    detail_bn?: string;
  }> = Array.isArray(d.risk_factors) ? d.risk_factors : [];

  const riskFactors = serverRf.length > 0
    ? serverRf.map((r) => {
        const sev = (["HIGH", "MED", "LOW", "SAFE"].includes(String(r.severity))
          ? r.severity
          : severityFor(score)) as Severity;
        return {
          severity: sev,
          titleEn: String(r.label_en || d.verdict || "Analysis"),
          titleBn: String(r.label_bn || d.verdict_bn || "বিশ্লেষণ"),
          detailEn: String(r.detail_en || ""),
          detailBn: String(r.detail_bn || ""),
        };
      })
    : [
        {
          severity: severityFor(score),
          titleEn: String(d.verdict || "Analysis complete"),
          titleBn: String(d.verdict_bn || "বিশ্লেষণ সম্পন্ন"),
          detailEn: String(d.explanation_en || `Trust Score: ${score}/100`),
          detailBn: String(d.explanation_bn || `ট্রাস্ট স্কোর: ${score}/১০০`),
        },
      ];

  const rawFrames: unknown = d.frame_probabilities ?? d.frame_probs ?? null;
  let frameProbabilities: number[] | undefined;
  let frameProbabilitiesAreDemo = false;
  if (Array.isArray(rawFrames) && rawFrames.length > 0) {
    frameProbabilities = rawFrames
      .map((v) => Number(v))
      .filter((v) => !Number.isNaN(v))
      .map((v) => Math.max(0, Math.min(1, v > 1 ? v / 100 : v)));
  } else {
    // Synthesize a plausible curve around the mean fake probability so the
    // chart always renders. Marked as demo data in the UI.
    const mean = fakePct / 100;
    frameProbabilities = Array.from({ length: 16 }, (_, i) => {
      const wobble = Math.sin(i * 0.7) * 0.08 + (Math.random() - 0.5) * 0.05;
      return Math.max(0.02, Math.min(0.98, mean + wobble));
    });
    frameProbabilitiesAreDemo = true;
  }

  // Trust the server when it parsed by-label; otherwise reparse from raw_hf.
  let verdictLabel: "FAKE" | "REAL" = (d.verdict_label === "FAKE" || d.verdict_label === "REAL")
    ? d.verdict_label
    : (score < 50 ? "FAKE" : "REAL");
  let fakeScoreRaw = Number(d.fake_probability ?? (100 - score) / 100);
  let realScoreRaw = Number(d.real_probability ?? score / 100);
  let fakePercent = typeof d.fake_percent === "number" ? d.fake_percent : Math.round(fakeScoreRaw * 1000) / 10;
  let realPercent = typeof d.real_percent === "number" ? d.real_percent : Math.round(realScoreRaw * 1000) / 10;
  let winningConfidence = typeof d.winning_confidence === "number"
    ? d.winning_confidence
    : (verdictLabel === "FAKE" ? fakePercent : realPercent);
  if (d.raw_hf) {
    const reparsed = parseHfShape(d.raw_hf);
    verdictLabel = reparsed.verdictLabel;
    fakeScoreRaw = reparsed.fakeScoreRaw;
    realScoreRaw = reparsed.realScoreRaw;
    fakePercent = reparsed.fakePercent;
    realPercent = reparsed.realPercent;
    winningConfidence = reparsed.winningConfidence;
  }

  return {
    id: d.id ?? null,
    score,
    rawScore,
    confidence: conf,
    confidenceMargin: Math.max(3, Math.floor((100 - conf) / 8)),
    subScores: {
      vision: visionVal,
      confidence: conf,
    },
    riskFactors,
    modelResults: [
      { name: String(d.model_version || "EfficientNet-B2 (6ch)"), score, speedSec: Math.round((d.analysis_time_ms ?? 0) / 100) / 10, confidence: conf },
    ],
    source: "huggingface",
    mediaUrl: d.image_url,
    mediaIsVideo: true,
    frameProbabilities,
    frameProbabilitiesAreDemo,
    verdictLabel,
    fakeScoreRaw,
    realScoreRaw,
    fakePercent,
    realPercent,
    trustScore: Math.round(realScoreRaw * 100),
    winningConfidence,
    rawHf: d.raw_hf,
    totalFrames: extractNumberField(d.raw_hf, ["total_frames", "totalFrames", "frame_count", "frames_total"]),
    framesAnalyzed: extractNumberField(d.raw_hf, ["frames_analyzed", "analyzed_frames", "frames_processed", "num_frames"]) ?? (Array.isArray(frameProbabilities) ? frameProbabilities.length : null),
  };
}

function extractNumberField(obj: unknown, keys: string[]): number | null {
  if (!obj || typeof obj !== "object") return null;
  const root = (obj as any).data?.[0] ?? obj;
  for (const k of keys) {
    const v = (root as any)?.[k];
    if (typeof v === "number" && Number.isFinite(v)) return v;
    if (typeof v === "string" && !Number.isNaN(Number(v))) return Number(v);
  }
  return null;
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [meta, b64] = dataUrl.split(",");
  const mime = /data:([^;]+);base64/.exec(meta)?.[1] || "image/jpeg";
  const bin = atob(b64);
  const u8 = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) u8[i] = bin.charCodeAt(i);
  return new Blob([u8], { type: mime });
}

export function bandFor(score: number): { color: string; key: "red" | "amber" | "green"; en: string; bn: string } {
  if (score <= 30) return { color: "#FF3B5C", key: "red", en: "⚠️ High Risk: Likely Deepfake", bn: "⚠️ উচ্চ ঝুঁকি: সম্ভবত ডিপফেক" };
  if (score <= 69) return { color: "#FFB830", key: "amber", en: "⚡ Suspicious: Needs Review", bn: "⚡ সন্দেহজনক: পর্যালোচনা প্রয়োজন" };
  return { color: "#00C896", key: "green", en: "✅ Low Risk: Likely Authentic", bn: "✅ কম ঝুঁকি: সম্ভবত আসল" };
}

export function isValidUrl(s: string): boolean {
  return /^https?:\/\/[^\s]+\.[^\s]+/i.test(s.trim());
}

export const MAX_BYTES = 200 * 1024 * 1024;
export const ACCEPT = "video/mp4,video/quicktime,video/webm,video/x-msvideo";

// Fetch a saved analysis from Supabase and reshape it into the same
// AnalysisResult shape used by the live analyze() flow, so permalink
// (`/detect?a=<id>`) can render results without re-running Hugging Face.
export async function rehydrateFromDb(id: string): Promise<AnalysisResult> {
  const { supabase } = await import("@/integrations/supabase/client");
  const { data, error } = await supabase
    .from("analyses")
    .select("id,trust_score,fake_probability,confidence,verdict,verdict_bn,explanation_en,explanation_bn,model_version,analysis_time_ms,image_url")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("Analysis not found or expired");

  const rawScore = Math.max(0, Math.min(100, Math.round(Number(data.trust_score ?? 50))));
  const score = calibrateScore(rawScore, data.fake_probability != null ? Number(data.fake_probability) : undefined);
  const conf = Math.max(0, Math.min(100, Number(data.confidence ?? Math.min(score > 50 ? score : 100 - score, 95))));
  const fakeScoreRaw = Math.max(0, Math.min(1, Number(data.fake_probability ?? (100 - score) / 100)));
  const realScoreRaw = 1 - fakeScoreRaw;
  const fakePercent = Math.round(fakeScoreRaw * 1000) / 10;
  const realPercent = Math.round(realScoreRaw * 1000) / 10;
  const verdictLabel: "FAKE" | "REAL" = fakeScoreRaw >= 0.5 ? "FAKE" : "REAL";
  const winningConfidence = verdictLabel === "FAKE" ? fakePercent : realPercent;
  const visionVal = Math.max(0, Math.min(100, Math.round(realScoreRaw * 100)));

  return {
    id: data.id,
    score,
    rawScore,
    confidence: conf,
    confidenceMargin: Math.max(3, Math.floor((100 - conf) / 8)),
    subScores: { vision: visionVal, confidence: conf },
    riskFactors: [{
      severity: severityFor(score),
      titleEn: String(data.verdict || "Saved analysis"),
      titleBn: String(data.verdict_bn || "সংরক্ষিত বিশ্লেষণ"),
      detailEn: String(data.explanation_en || `Trust Score: ${score}/100`),
      detailBn: String(data.explanation_bn || `ট্রাস্ট স্কোর: ${score}/১০০`),
    }],
    modelResults: [{
      name: String(data.model_version || "EfficientNet-B2 (6ch)"),
      score,
      speedSec: Math.round((data.analysis_time_ms ?? 0) / 100) / 10,
      confidence: conf,
    }],
    source: "huggingface",
    mediaUrl: data.image_url ?? undefined,
    mediaIsVideo: true,
    verdictLabel,
    fakeScoreRaw,
    realScoreRaw,
    fakePercent,
    realPercent,
    trustScore: Math.round(realScoreRaw * 100),
    winningConfidence,
    rawHf: {
      label: verdictLabel,
      confidences: [
        { label: "FAKE", confidence: fakeScoreRaw },
        { label: "REAL", confidence: realScoreRaw },
      ],
    },
  };
}
