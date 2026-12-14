// Server-only in-memory video verification for `/api/chat`.
// Uses VerifAI's own Hugging Face Space (`classifyViaSpace` -> aahsann/verifai-deepfake-detector),
// never the Kaggle showcase model, and performs zero DB writes or real credit deductions.
import {
  ALLOWED_VIDEO_TYPE,
  TYPE_MESSAGE,
  UPLOAD_LIMIT_MESSAGE,
  WEB_MAX_BYTES,
  WEB_MAX_SECONDS,
  receiptVerdict,
} from "@/lib/apiLimits";
import { classifyViaSpace, HF_MODEL } from "@/lib/pipeline.server";
import { sha256Hex } from "@/lib/receiptCrypto";
import { normalizeSpaceOutput, verdictFor, type Report } from "@/lib/report";
import { DEFAULT_PRICING } from "@/lib/pricingEngine";
import { estimateChatTaskCredits } from "./creditsArchitecture";
import type { ChatVideoAnalysisPayload } from "./types";

export interface ChatVideoDetectionDeps {
  classify: (file: File) => Promise<{ fake: number; real: number; raw: unknown }>;
}

const DEFAULT_DEPS: ChatVideoDetectionDeps = {
  classify: classifyViaSpace,
};

export class ChatVideoValidationError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function normalizeVideoMimeType(rawType: string): string {
  return rawType.split(";")[0].trim().toLowerCase();
}

export async function verifyChatVideoInMemory(
  input: {
    file: File;
    width?: number;
    height?: number;
    seconds?: number;
  },
  deps: ChatVideoDetectionDeps = DEFAULT_DEPS,
): Promise<ChatVideoAnalysisPayload> {
  let file: File | null = input.file;

  if (file.size <= 0) {
    throw new ChatVideoValidationError(400, "Empty video file.");
  }
  if (file.size > WEB_MAX_BYTES) {
    throw new ChatVideoValidationError(413, UPLOAD_LIMIT_MESSAGE.en);
  }
  const baseMime = normalizeVideoMimeType(file.type || "");
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  if (
    (baseMime && !ALLOWED_VIDEO_TYPE.test(baseMime)) ||
    (!baseMime && !["mp4", "mov", "webm"].includes(ext))
  ) {
    throw new ChatVideoValidationError(415, TYPE_MESSAGE.en);
  }

  const seconds = Math.min(
    WEB_MAX_SECONDS,
    Number.isFinite(input.seconds) && (input.seconds ?? 0) > 0 ? Number(input.seconds) : 10,
  );
  const width =
    Number.isFinite(input.width) && (input.width ?? 0) > 0 ? Math.round(Number(input.width)) : 1280;
  const height =
    Number.isFinite(input.height) && (input.height ?? 0) > 0
      ? Math.round(Number(input.height))
      : 720;

  let mediaSha = "";
  let spaceResult: { fake: number; real: number; raw: unknown };
  let processingMs = 0;
  let deletedAt: string;

  try {
    mediaSha = await sha256Hex(new Uint8Array(await file.arrayBuffer()));
    const t0 = Date.now();
    spaceResult = await deps.classify(file);
    processingMs = Date.now() - t0;
  } finally {
    // Process-and-delete: drop our reference to uploaded media immediately.
    file = null;
    deletedAt = new Date().toISOString();
  }

  const fake = Math.max(0, Math.min(1, spaceResult.fake));
  const score = Number(fake.toFixed(4));
  const realScore = Number((1 - score).toFixed(4));
  const trustScore = Math.round((1 - score) * 100);
  const verdict = receiptVerdict(score);

  const report: Report = normalizeSpaceOutput(spaceResult.raw, HF_MODEL) ?? {
    verdict: verdictFor(score),
    score,
    model_version: HF_MODEL,
  };
  report.processing_ms = processingMs;

  const quoteRes = estimateChatTaskCredits(
    { kind: "video", width, height, seconds, bytes: input.file.size },
    DEFAULT_PRICING,
  );

  const pctFake = (score * 100).toFixed(1);
  const labelEn =
    verdict === "LIKELY_FAKE"
      ? "Likely Fake"
      : verdict === "LIKELY_REAL"
        ? "Likely Real"
        : "Uncertain";
  const labelBn =
    verdict === "LIKELY_FAKE"
      ? "সম্ভবত ভুয়া (ডিপফেক)"
      : verdict === "LIKELY_REAL"
        ? "সম্ভবত আসল"
        : "অনিশ্চিত";
  const labelBanglish =
    verdict === "LIKELY_FAKE"
      ? "Shombhoboto Fake (Deepfake)"
      : verdict === "LIKELY_REAL"
        ? "Shombhoboto Asol (Real)"
        : "Onishchit (Uncertain)";

  return {
    verdict,
    trust_score: trustScore,
    fake_probability: score,
    real_probability: realScore,
    media_sha256: mediaSha,
    model_version: HF_MODEL,
    processing_ms: processingMs,
    media_deleted_at: deletedAt,
    report,
    summary: {
      en: `${labelEn} — Fake probability ${pctFake}%, Trust Score ${trustScore}/100 (Hugging Face model ${HF_MODEL}). Automated screening estimate, not standalone proof.`,
      bn: `${labelBn} — ভুয়া হওয়ার সম্ভাবনা ${pctFake}%, ট্রাস্ট স্কোর ${trustScore}/১০০ (Hugging Face মডেল ${HF_MODEL})। এটি একটি স্বয়ংক্রিয় যাচাই অনুমান, চূড়ান্ত প্রমাণ নয়।`,
      banglish: `${labelBanglish} — Fake probability ${pctFake}%, Trust Score ${trustScore}/100 (Hugging Face model ${HF_MODEL}). Eta automated screening estimate, final proof na.`,
    },
    credit_preview: {
      mode: "demo_preview",
      estimated_credits: quoteRes.ok ? quoteRes.credits : 1,
      detail: quoteRes.detail,
      real_credits_deducted: 0,
    },
    persisted_to_db: false,
  };
}
