// Server-only in-memory image forensics service using pluggable open-source adapters.
// Strictly separate from video detection (`videoDetection.server.ts`).
// Zero persistent media storage, zero DB writes, zero real credit deductions, zero fabricated scores.
import { DEFAULT_PRICING, quote } from "@/lib/pricingEngine";
import { HF_MODEL, HF_SPACE_BASE } from "@/lib/pipeline.server";
import { sha256Hex } from "@/lib/receiptCrypto";
import {
  ChatImageValidationError,
  detectImageFormatFromBytes,
  FORMAT_TO_MIME,
  IMAGE_MAX_BYTES,
  IMAGE_MAX_DIMENSION,
  IMAGE_MAX_MB,
  IMAGE_MIN_DIMENSION,
  type ImageForensicsModelInfo,
  inspectImageContainerSignals,
  mapImageClassificationScores,
  normalizeImageMimeType,
  parseImageDimensions,
  type SupportedImageFormat,
  type SupportedImageMime,
} from "./imageForensics";
import type { ChatImageAnalysisPayload, ChatImageForensicVerdict } from "./types";

export type UnifiedSpaceImageModelConfig = {
  id: string;
  modelId: string;
  provider: string;
  license: string;
  commercialUseAllowed: boolean;
  classificationScope: "face_deepfake_frame_branch";
  endpointUrl: string;
};

export const VERIFAI_UNIFIED_IMAGE_MODEL: UnifiedSpaceImageModelConfig = {
  id: "hf-space-verifai-frame",
  modelId: HF_MODEL,
  provider: `Hugging Face Space (${HF_MODEL})`,
  license: "VerifAI Research Checkpoint",
  commercialUseAllowed: false,
  classificationScope: "face_deepfake_frame_branch",
  endpointUrl: HF_SPACE_BASE,
};

export const DEFAULT_IMAGE_FORENSICS_MODEL = VERIFAI_UNIFIED_IMAGE_MODEL;

export type ImageAdapterClassificationResult =
  | {
      ok: true;
      scores: Array<{ label: string; score: number }>;
      manipulationProbability?: number | null;
      forensicVerdict?: ChatImageForensicVerdict;
      modelDisagreement?: boolean;
      localization?: { supported: boolean; reason: string };
    }
  | {
      ok: false;
      reason:
        | "model_loading"
        | "auth_required"
        | "quota_or_payment_required"
        | "inconclusive_input"
        | "upstream_unavailable";
      detail: string;
    };

export interface ImageForensicsModelAdapter {
  adapterId: string;
  modelId: string;
  provider: string;
  license: string;
  commercialUseAllowed: boolean;
  classificationScope:
    "face_deepfake_frame_branch" | "whole_image_ai_vs_human" | "whole_image_deepfake_vs_realism";
  classify: (
    bytes: Uint8Array,
    mimeType: string,
    meta: { width: number; height: number },
  ) => Promise<ImageAdapterClassificationResult>;
}

function resolveHfToken(): string | null {
  const raw = (process.env.HF_API_TOKEN ?? process.env.HF_TOKEN ?? "")
    .trim()
    .replace(/^Authorization:\s*/i, "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  return raw.startsWith("hf_") ? raw : null;
}

function parseSpaceImageOutputs(outputs: unknown[]): ImageAdapterClassificationResult {
  const details =
    outputs[1] && typeof outputs[1] === "object" ? (outputs[1] as Record<string, unknown>) : null;
  const labelObj =
    outputs[0] && typeof outputs[0] === "object" ? (outputs[0] as Record<string, unknown>) : null;

  if (details?.status === "inconclusive") {
    return {
      ok: false,
      reason: "inconclusive_input",
      detail:
        typeof details.message === "string" && details.message.trim()
          ? details.message
          : "No detectable face or insufficient visual signal for face deepfake screening; returning INCONCLUSIVE.",
    };
  }

  if (details?.status === "error" || details?.status === "model_unavailable") {
    return {
      ok: false,
      reason: "upstream_unavailable",
      detail:
        typeof details.message === "string" && details.message.trim()
          ? details.message
          : "VerifAI Space could not complete single-image analysis.",
    };
  }

  if (typeof details?.fake_probability === "number" && Number.isFinite(details.fake_probability)) {
    const fake = Math.max(0, Math.min(1, details.fake_probability));
    const real =
      typeof details.real_probability === "number" && Number.isFinite(details.real_probability)
        ? Math.max(0, Math.min(1, details.real_probability))
        : Number((1 - fake).toFixed(4));
    return {
      ok: true,
      scores: [
        { label: "FAKE", score: fake },
        { label: "REAL", score: real },
      ],
    };
  }

  if (Array.isArray(labelObj?.confidences)) {
    const scores: Array<{ label: string; score: number }> = [];
    for (const item of labelObj.confidences) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as { label?: unknown }).label === "string" &&
        typeof (item as { score?: unknown }).score === "number"
      ) {
        scores.push({
          label: (item as { label: string }).label,
          score: (item as { score: number }).score,
        });
      }
    }
    if (scores.length > 0) return { ok: true, scores };
  }

  if (labelObj && typeof labelObj.FAKE === "number" && typeof labelObj.REAL === "number") {
    return {
      ok: true,
      scores: [
        { label: "FAKE", score: labelObj.FAKE },
        { label: "REAL", score: labelObj.REAL },
      ],
    };
  }

  return {
    ok: false,
    reason: "upstream_unavailable",
    detail: "VerifAI Space /analyze_image returned no valid probability payload.",
  };
}

export function createVerifaiSpaceImageAdapter(config?: {
  spaceBaseUrl?: string;
  token?: string | null;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
  faceCrop?: boolean;
}): ImageForensicsModelAdapter {
  const model = VERIFAI_UNIFIED_IMAGE_MODEL;
  const fetchImpl = config?.fetchFn ?? fetch;
  const timeoutMs = config?.timeoutMs ?? 45_000;
  const spaceBase = (config?.spaceBaseUrl ?? model.endpointUrl).replace(/\/+$/, "");
  const faceCrop = config?.faceCrop ?? true;

  return {
    adapterId: model.id,
    modelId: model.modelId,
    provider: model.provider,
    license: model.license,
    commercialUseAllowed: model.commercialUseAllowed,
    classificationScope: model.classificationScope,
    async classify(bytes, mimeType) {
      const token = config?.token !== undefined ? config.token : resolveHfToken();
      const authHeaders: Record<string, string> = token ? { Authorization: `Bearer ${token}` } : {};

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        // 1. Inspect Space contract: only call /analyze_image (never fabricate from temporal /analyze)
        const configRes = await fetchImpl(`${spaceBase}/config`, {
          headers: authHeaders,
          signal: ctrl.signal,
        });
        if (configRes.status === 401 || configRes.status === 403) {
          return {
            ok: false,
            reason: "auth_required",
            detail: "Hugging Face Space rejected authentication.",
          };
        }
        if (configRes.status === 503 || configRes.status === 504) {
          return {
            ok: false,
            reason: "model_loading",
            detail: "VerifAI Hugging Face Space is waking up on cold start (HTTP 503/504).",
          };
        }
        if (!configRes.ok) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: `VerifAI Space /config returned HTTP ${configRes.status}.`,
          };
        }

        const spaceCfg = (await configRes.json().catch(() => null)) as {
          dependencies?: Array<{ api_name?: string; inputs?: number[] }>;
          components?: Array<{ id: number; type: string }>;
        } | null;

        const imageEndpoint = spaceCfg?.dependencies?.find((d) => d.api_name === "analyze_image");
        if (!imageEndpoint) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail:
              "VerifAI Space (aahsann/verifai-deepfake-detector) currently exposes only temporal video /analyze; single-image /analyze_image (frame branch) must be deployed to assess static images without temporal fabrication.",
          };
        }

        const firstComp = spaceCfg?.components?.find((c) => c.id === imageEndpoint.inputs?.[0]);
        const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
        const filename = `image.${ext}`;
        const copyBytes = new Uint8Array(bytes.length);
        copyBytes.set(bytes);
        const blob = new Blob([copyBytes.buffer], { type: mimeType });
        const form = new FormData();
        form.append("files", blob, filename);

        // 2. Upload image to Space /gradio_api/upload
        const uploadRes = await fetchImpl(`${spaceBase}/gradio_api/upload`, {
          method: "POST",
          headers: authHeaders,
          body: form,
          signal: ctrl.signal,
        });
        if (uploadRes.status === 503 || uploadRes.status === 504) {
          return {
            ok: false,
            reason: "model_loading",
            detail: "VerifAI Space is waking up during image upload (HTTP 503/504).",
          };
        }
        if (uploadRes.status === 401 || uploadRes.status === 403) {
          return {
            ok: false,
            reason: "auth_required",
            detail: "VerifAI Space rejected upload credentials.",
          };
        }
        if (!uploadRes.ok) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: `VerifAI Space upload failed (HTTP ${uploadRes.status}).`,
          };
        }

        const uploadedPaths = (await uploadRes.json().catch(() => null)) as unknown;
        const uploadedPath = Array.isArray(uploadedPaths)
          ? (uploadedPaths[0] as string)
          : (uploadedPaths as string);
        if (!uploadedPath || typeof uploadedPath !== "string") {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: "VerifAI Space returned an unexpected upload response.",
          };
        }

        const fileDescriptor = {
          path: uploadedPath,
          orig_name: filename,
          mime_type: mimeType,
          meta: { _type: "gradio.FileData" },
        };
        const firstArg = firstComp?.type === "image" ? fileDescriptor : fileDescriptor;

        // 3. Invoke /gradio_api/call/analyze_image
        const callRes = await fetchImpl(`${spaceBase}/gradio_api/call/analyze_image`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Accept: "application/json",
            ...authHeaders,
          },
          body: JSON.stringify({ data: [firstArg, faceCrop] }),
          signal: ctrl.signal,
        });
        if (callRes.status === 503 || callRes.status === 504) {
          return {
            ok: false,
            reason: "model_loading",
            detail: "VerifAI Space is waking up during inference call (HTTP 503/504).",
          };
        }
        if (!callRes.ok) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: `VerifAI Space /analyze_image call failed (HTTP ${callRes.status}).`,
          };
        }

        const callJson = (await callRes.json().catch(() => null)) as { event_id?: string } | null;
        if (!callJson?.event_id) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: "VerifAI Space did not return an event_id for /analyze_image.",
          };
        }

        // 4. Stream SSE result
        const streamRes = await fetchImpl(
          `${spaceBase}/gradio_api/call/analyze_image/${callJson.event_id}`,
          {
            method: "GET",
            headers: { Accept: "text/event-stream", ...authHeaders },
            signal: ctrl.signal,
          },
        );
        if (!streamRes.ok) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: `VerifAI Space /analyze_image stream failed (HTTP ${streamRes.status}).`,
          };
        }

        const sseText = await streamRes.text();
        let result: unknown = null;
        let errored: string | null = null;
        for (const block of sseText.split(/\n\n+/)) {
          const ev = /event:\s*(\w+)/.exec(block)?.[1];
          const dataLine = /data:\s*(.*)/.exec(block)?.[1];
          if (!ev || !dataLine) continue;
          if (ev === "complete") {
            try {
              result = JSON.parse(dataLine);
            } catch {
              result = dataLine;
            }
          } else if (ev === "error") {
            errored = dataLine;
          }
        }

        if (errored) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: `VerifAI Space /analyze_image error: ${errored.slice(0, 180)}`,
          };
        }
        if (result == null) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: "VerifAI Space /analyze_image returned no SSE result.",
          };
        }

        const outputs = Array.isArray(result) ? result : [result];
        return parseSpaceImageOutputs(outputs);
      } catch {
        return {
          ok: false,
          reason: "upstream_unavailable",
          detail: "Network error or timeout while reaching VerifAI Hugging Face Space.",
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export function createFastApiImageSpaceAdapter(config?: {
  spaceUrl?: string;
  sharedSecret?: string;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}): ImageForensicsModelAdapter {
  const spaceUrl = (config?.spaceUrl ?? process.env.VERIFAI_IMAGE_SPACE_URL ?? "")
    .trim()
    .replace(/\/+$/, "");
  const secret = (config?.sharedSecret ?? process.env.VERIFAI_IMAGE_SPACE_SECRET ?? "").trim();
  const fetchImpl = config?.fetchFn ?? fetch;
  const timeoutMs = config?.timeoutMs ?? 45_000;

  return {
    adapterId: "hf-space-fastapi-dual-apache2",
    modelId: "Ateeqq/ai-vs-human-image-detector + prithivMLmods/Deep-Fake-Detector-v2-Model",
    provider: "Hugging Face Space (FastAPI CPU)",
    license: "Apache-2.0",
    commercialUseAllowed: true,
    classificationScope: "whole_image_ai_vs_human",
    async classify(bytes, mimeType) {
      if (!spaceUrl) {
        return {
          ok: false,
          reason: "upstream_unavailable",
          detail:
            "VERIFAI_IMAGE_SPACE_URL is not configured; returning INCONCLUSIVE without fabricating scores.",
        };
      }
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const ext = mimeType === "image/png" ? "png" : mimeType === "image/webp" ? "webp" : "jpg";
        const copyBytes = new Uint8Array(bytes.length);
        copyBytes.set(bytes);
        const form = new FormData();
        form.append("file", new Blob([copyBytes.buffer], { type: mimeType }), `upload.${ext}`);
        const headers: Record<string, string> = {};
        if (secret) headers.Authorization = `Bearer ${secret}`;

        const postAnalyze = () =>
          fetchImpl(`${spaceUrl}/analyze-image`, {
            method: "POST",
            headers,
            body: form,
            signal: ctrl.signal,
          });

        let res = await postAnalyze();
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          await new Promise((r) => setTimeout(r, 2_000));
          res = await postAnalyze();
        }
        if (res.status === 401 || res.status === 403) {
          return {
            ok: false,
            reason: "auth_required",
            detail: "Image Forensics Space rejected authentication.",
          };
        }
        if (res.status === 502 || res.status === 503 || res.status === 504) {
          return {
            ok: false,
            reason: "model_loading",
            detail: "Image Forensics Space is waking up on cold start (HTTP 502/503/504).",
          };
        }
        if (!res.ok) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: `Image Forensics Space returned HTTP ${res.status}.`,
          };
        }
        const payload = (await res.json().catch(() => null)) as {
          status?: string;
          verdict?: ChatImageForensicVerdict;
          disagreement?: boolean;
          ai_generated?: { ai_probability?: number | null; human_probability?: number | null };
          manipulation_screening?: { manipulation_probability?: number | null };
          localization?: ChatImageAnalysisPayload["localization"];
        } | null;

        const aiP = payload?.ai_generated?.ai_probability;
        const humP = payload?.ai_generated?.human_probability;
        if (typeof aiP !== "number" || !Number.isFinite(aiP)) {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail: "Image Forensics Space returned no valid AI probability.",
          };
        }
        const clampedAi = Math.max(0, Math.min(1, aiP));
        const clampedHum =
          typeof humP === "number" && Number.isFinite(humP)
            ? Math.max(0, Math.min(1, humP))
            : Number((1 - clampedAi).toFixed(4));
        const manipRaw = payload?.manipulation_screening?.manipulation_probability;
        const manipP =
          typeof manipRaw === "number" && Number.isFinite(manipRaw)
            ? Math.max(0, Math.min(1, manipRaw))
            : null;

        return {
          ok: true,
          scores: [
            { label: "ai", score: clampedAi },
            { label: "hum", score: clampedHum },
          ],
          manipulationProbability: manipP,
          forensicVerdict: payload?.verdict,
          modelDisagreement: Boolean(payload?.disagreement),
          localization: {
            supported: Boolean(payload?.localization?.supported),
            reason:
              payload?.localization?.reason ??
              "Whole-image CPU classifiers do not produce neural pixel localization maps.",
          },
        };
      } catch {
        return {
          ok: false,
          reason: "upstream_unavailable",
          detail: "Network error or timeout while reaching Image Forensics Space.",
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export const HF_ROUTER_DUAL_MODELS = {
  aiGenerated: {
    modelId: "Ateeqq/ai-vs-human-image-detector",
    endpointUrl:
      "https://router.huggingface.co/hf-inference/models/Ateeqq/ai-vs-human-image-detector",
    license: "Apache-2.0",
  },
  manipulation: {
    modelId: "prithivMLmods/Deep-Fake-Detector-v2-Model",
    endpointUrl:
      "https://router.huggingface.co/hf-inference/models/prithivMLmods/Deep-Fake-Detector-v2-Model",
    license: "Apache-2.0",
  },
} as const;

type RouterSingleResult =
  | { ok: true; scores: Array<{ label: string; score: number }> }
  | {
      ok: false;
      reason:
        "model_loading" | "auth_required" | "quota_or_payment_required" | "upstream_unavailable";
      detail: string;
    };

async function callHfRouterSingleModel(input: {
  endpointUrl: string;
  modelId: string;
  bytes: Uint8Array;
  mimeType: string;
  token: string;
  fetchImpl: typeof fetch;
  signal: AbortSignal;
}): Promise<RouterSingleResult> {
  try {
    const bodyBuffer =
      input.bytes.byteOffset === 0 &&
      input.bytes.byteLength === input.bytes.buffer.byteLength &&
      input.bytes.buffer instanceof ArrayBuffer
        ? input.bytes.buffer
        : input.bytes.slice().buffer;
    const res = await input.fetchImpl(input.endpointUrl, {
      method: "POST",
      headers: {
        "Content-Type": input.mimeType,
        Accept: "application/json",
        Authorization: `Bearer ${input.token}`,
      },
      body: bodyBuffer,
      signal: input.signal,
    });

    if (res.status === 401 || res.status === 403) {
      return {
        ok: false,
        reason: "auth_required",
        detail: `${input.modelId}: Hugging Face Inference Router rejected HF_API_TOKEN (HTTP ${res.status}).`,
      };
    }
    if (res.status === 402) {
      return {
        ok: false,
        reason: "quota_or_payment_required",
        detail: `${input.modelId}: Free Hugging Face Inference quota exhausted (HTTP 402); returning INCONCLUSIVE without paid fallback.`,
      };
    }
    if (res.status === 429) {
      return {
        ok: false,
        reason: "upstream_unavailable",
        detail: `${input.modelId}: Hugging Face Inference Router rate-limited (HTTP 429).`,
      };
    }
    if (res.status === 503 || res.status === 504) {
      return {
        ok: false,
        reason: "model_loading",
        detail: `${input.modelId}: Model is waking up on Hugging Face Inference Router (HTTP ${res.status}).`,
      };
    }
    if (!res.ok) {
      return {
        ok: false,
        reason: "upstream_unavailable",
        detail: `${input.modelId}: Hugging Face Inference Router returned HTTP ${res.status}.`,
      };
    }

    const rawJson = (await res.json().catch(() => null)) as unknown;
    const scoreList = Array.isArray(rawJson)
      ? Array.isArray(rawJson[0])
        ? rawJson[0]
        : rawJson
      : null;
    if (!Array.isArray(scoreList) || scoreList.length === 0) {
      return {
        ok: false,
        reason: "upstream_unavailable",
        detail: `${input.modelId}: Unexpected empty response from Hugging Face Inference Router.`,
      };
    }

    const normalized: Array<{ label: string; score: number }> = [];
    for (const item of scoreList) {
      if (
        item &&
        typeof item === "object" &&
        typeof (item as { label?: unknown }).label === "string" &&
        typeof (item as { score?: unknown }).score === "number"
      ) {
        normalized.push({
          label: (item as { label: string }).label,
          score: (item as { score: number }).score,
        });
      }
    }
    if (normalized.length === 0) {
      return {
        ok: false,
        reason: "upstream_unavailable",
        detail: `${input.modelId}: Response contained no valid label/score pairs.`,
      };
    }
    return { ok: true, scores: normalized };
  } catch {
    return {
      ok: false,
      reason: "upstream_unavailable",
      detail: `${input.modelId}: Network error or timeout reaching Hugging Face Inference Router.`,
    };
  }
}

export function createHfRouterDualImageAdapter(config?: {
  token?: string | null;
  fetchFn?: typeof fetch;
  timeoutMs?: number;
}): ImageForensicsModelAdapter {
  const fetchImpl = config?.fetchFn ?? fetch;
  const timeoutMs = config?.timeoutMs ?? 45_000;

  return {
    adapterId: "hf-router-dual-apache2",
    modelId: `${HF_ROUTER_DUAL_MODELS.aiGenerated.modelId} + ${HF_ROUTER_DUAL_MODELS.manipulation.modelId}`,
    provider: "Hugging Face Inference Router (Free Tier)",
    license: "Apache-2.0",
    commercialUseAllowed: true,
    classificationScope: "whole_image_ai_vs_human",
    async classify(bytes, mimeType) {
      const token = config?.token !== undefined ? config.token : resolveHfToken();
      if (!token) {
        return {
          ok: false,
          reason: "auth_required",
          detail:
            "HF_API_TOKEN (or HF_TOKEN) is not configured on the server; returning INCONCLUSIVE without calling paid endpoints or fabricating scores.",
        };
      }

      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), timeoutMs);
      try {
        const [aiRes, manipRes] = await Promise.all([
          callHfRouterSingleModel({
            endpointUrl: HF_ROUTER_DUAL_MODELS.aiGenerated.endpointUrl,
            modelId: HF_ROUTER_DUAL_MODELS.aiGenerated.modelId,
            bytes,
            mimeType,
            token,
            fetchImpl,
            signal: ctrl.signal,
          }),
          callHfRouterSingleModel({
            endpointUrl: HF_ROUTER_DUAL_MODELS.manipulation.endpointUrl,
            modelId: HF_ROUTER_DUAL_MODELS.manipulation.modelId,
            bytes,
            mimeType,
            token,
            fetchImpl,
            signal: ctrl.signal,
          }),
        ]);

        if (!aiRes.ok) return aiRes;
        if (!manipRes.ok) return manipRes;

        const aiMapped = mapImageClassificationScores(aiRes.scores);
        const manipMapped = mapImageClassificationScores(manipRes.scores);
        if (aiMapped.status !== "mapped" || manipMapped.status !== "mapped") {
          return {
            ok: false,
            reason: "upstream_unavailable",
            detail:
              "One or both Hugging Face Router models returned unmappable labels; returning INCONCLUSIVE.",
          };
        }

        const aiProb = aiMapped.aiProbability!;
        const humProb = aiMapped.humanProbability!;
        const manipProb = manipMapped.aiProbability!;

        const disagreement =
          (aiProb >= 0.6 && manipProb <= 0.4) || (manipProb >= 0.6 && aiProb <= 0.4);

        let forensicVerdict: ChatImageForensicVerdict = "INCONCLUSIVE";
        if (aiProb >= 0.6) {
          forensicVerdict = "LIKELY_AI_GENERATED";
        } else if (manipProb >= 0.6) {
          forensicVerdict = "POSSIBLE_MANIPULATION";
        } else if (aiProb <= 0.4 && manipProb <= 0.4) {
          forensicVerdict = "LIKELY_AUTHENTIC";
        }

        return {
          ok: true,
          scores: [
            { label: "ai", score: aiProb },
            { label: "hum", score: humProb },
          ],
          manipulationProbability: manipProb,
          forensicVerdict,
          modelDisagreement: disagreement,
          localization: {
            supported: false,
            reason:
              "Hugging Face Inference Router runs whole-image classification only; neural pixel localization masks are not produced.",
          },
        };
      } finally {
        clearTimeout(timer);
      }
    },
  };
}

export const createHfInferenceImageAdapter = createVerifaiSpaceImageAdapter;

export interface ChatImageForensicsDeps {
  adapter: ImageForensicsModelAdapter;
}

export async function analyzeChatImageInMemory(
  input: { file: File },
  deps?: ChatImageForensicsDeps,
): Promise<ChatImageAnalysisPayload> {
  const defaultAdapter = (process.env.VERIFAI_IMAGE_SPACE_URL ?? "").trim()
    ? createFastApiImageSpaceAdapter()
    : createHfRouterDualImageAdapter();
  const adapter = deps?.adapter ?? defaultAdapter;

  let fileRef: File | null = input.file;
  if (fileRef.size <= 0) {
    throw new ChatImageValidationError(400, "Empty image file.");
  }
  if (fileRef.size > IMAGE_MAX_BYTES) {
    throw new ChatImageValidationError(
      413,
      `Image too large. Maximum size is ${IMAGE_MAX_MB} MB (JPEG, PNG, or WebP).`,
    );
  }

  const declaredMime = normalizeImageMimeType(fileRef.type || "");
  if (
    declaredMime &&
    declaredMime !== "image/jpeg" &&
    declaredMime !== "image/jpg" &&
    declaredMime !== "image/png" &&
    declaredMime !== "image/webp"
  ) {
    throw new ChatImageValidationError(
      415,
      "Unsupported image format. Only JPEG, PNG, and WebP photos are accepted.",
    );
  }

  let bytes: Uint8Array | null = null;
  let mediaSha = "";
  let processingMs = 0;
  let format: SupportedImageFormat | null = null;
  let mimeType: SupportedImageMime = "image/jpeg";
  let dims: { width: number; height: number } = { width: 0, height: 0 };
  let byteLength = 0;
  let containerSignals: ReturnType<typeof inspectImageContainerSignals>;
  let rawClassification: Awaited<ReturnType<ImageForensicsModelAdapter["classify"]>>;

  try {
    bytes = new Uint8Array(await fileRef.arrayBuffer());
    if (bytes.length === 0) {
      throw new ChatImageValidationError(400, "Empty image file.");
    }
    if (bytes.length > IMAGE_MAX_BYTES) {
      throw new ChatImageValidationError(
        413,
        `Image too large. Maximum size is ${IMAGE_MAX_MB} MB (JPEG, PNG, or WebP).`,
      );
    }

    format = detectImageFormatFromBytes(bytes);
    if (!format) {
      throw new ChatImageValidationError(
        415,
        "Invalid or corrupted image header. Only genuine JPEG, PNG, or WebP files are accepted.",
      );
    }

    mimeType = FORMAT_TO_MIME[format];
    if (
      declaredMime &&
      declaredMime !== mimeType &&
      !(declaredMime === "image/jpg" && mimeType === "image/jpeg")
    ) {
      throw new ChatImageValidationError(
        415,
        `Uploaded file content (${mimeType}) does not match declared MIME type (${declaredMime}).`,
      );
    }

    const parsedDims = parseImageDimensions(bytes, format);
    if (!parsedDims) {
      throw new ChatImageValidationError(422, "Could not read image dimensions from file header.");
    }
    dims = parsedDims;
    if (
      dims.width < IMAGE_MIN_DIMENSION ||
      dims.height < IMAGE_MIN_DIMENSION ||
      dims.width > IMAGE_MAX_DIMENSION ||
      dims.height > IMAGE_MAX_DIMENSION
    ) {
      throw new ChatImageValidationError(
        422,
        `Image dimensions must be between ${IMAGE_MIN_DIMENSION}×${IMAGE_MIN_DIMENSION} and ${IMAGE_MAX_DIMENSION}×${IMAGE_MAX_DIMENSION}.`,
      );
    }

    byteLength = bytes.length;
    mediaSha = await sha256Hex(bytes);
    containerSignals = inspectImageContainerSignals(bytes, format);
    const t0 = Date.now();
    rawClassification = await adapter.classify(bytes, mimeType, dims);
    processingMs = Date.now() - t0;
  } finally {
    // Process-and-delete: zero out byte view and drop references immediately.
    if (bytes) {
      bytes.fill(0);
    }
    bytes = null;
    fileRef = null;
  }

  const deletedAt = new Date().toISOString();

  let assessment: ChatImageAnalysisPayload["authenticity_assessment"] = "INCONCLUSIVE";
  let forensicVerdict: ChatImageForensicVerdict = "INCONCLUSIVE";
  let modelDisagreement = false;
  let aiProb: number | null = null;
  let manipProb: number | null = null;
  let humanProb: number | null = null;
  let confidence: number | null = null;
  let localization = {
    supported: false,
    reason: "Whole-image classification active; neural pixel segmentation mask is not produced.",
  };
  let inferenceStatus: ImageForensicsModelInfo["inference_status"] = "upstream_unavailable";
  const indicators = [...containerSignals.indicators];

  if (rawClassification.ok) {
    const mapped = mapImageClassificationScores(rawClassification.scores);
    if (mapped.status === "mapped") {
      assessment = mapped.assessment;
      aiProb = mapped.aiProbability;
      manipProb =
        rawClassification.manipulationProbability !== undefined
          ? rawClassification.manipulationProbability
          : mapped.aiProbability;
      humanProb = mapped.humanProbability;
      confidence = mapped.confidence;
      modelDisagreement = Boolean(rawClassification.modelDisagreement);
      if (
        !modelDisagreement &&
        aiProb !== null &&
        manipProb !== null &&
        ((aiProb >= 0.6 && manipProb <= 0.4) || (manipProb >= 0.6 && aiProb <= 0.4))
      ) {
        modelDisagreement = true;
      }
      if (modelDisagreement) {
        assessment = "INCONCLUSIVE";
        confidence = null;
      } else if (manipProb !== null && manipProb >= 0.6 && assessment === "LIKELY_HUMAN_CAPTURED") {
        assessment = "INCONCLUSIVE";
        confidence = null;
      }
      if (rawClassification.localization) {
        localization = rawClassification.localization;
      }
      if (rawClassification.forensicVerdict) {
        forensicVerdict = rawClassification.forensicVerdict;
      } else if (assessment === "LIKELY_AI_GENERATED") {
        forensicVerdict = "LIKELY_AI_GENERATED";
      } else if (manipProb !== null && manipProb >= 0.6) {
        forensicVerdict = "POSSIBLE_MANIPULATION";
      } else if (assessment === "LIKELY_HUMAN_CAPTURED") {
        forensicVerdict = "LIKELY_AUTHENTIC";
      } else {
        forensicVerdict = "INCONCLUSIVE";
      }
      inferenceStatus = "completed";
    } else {
      assessment = "INCONCLUSIVE";
      inferenceStatus = "ambiguous_output";
      indicators.unshift({
        code: "ambiguous_model_labels",
        label_en: "Classifier Labels Ambiguous",
        label_bn: "মডেলের লেবেল অস্পষ্ট",
        detail_en:
          "The model returned labels that could not be safely mapped to AI vs. human classes, so no score was guessed.",
        detail_bn:
          "মডেল থেকে স্পষ্ট AI বা মানব-ছবির লেবেল পাওয়া যায়নি, তাই কোনো অনুমাননির্ভর স্কোর দেখানো হয়নি।",
        severity: "warning",
        source: "model_classifier",
      });
    }
  } else {
    assessment = "INCONCLUSIVE";
    inferenceStatus = rawClassification.reason;
    indicators.unshift({
      code: `model_${rawClassification.reason}`,
      label_en: "Model Inference Unavailable (No Score Fabricated)",
      label_bn: "মডেল ইনফারেন্স অনুপলব্ধ (কোনো স্কোর বানানো হয়নি)",
      detail_en: rawClassification.detail,
      detail_bn: rawClassification.detail,
      severity: "warning",
      source: "model_classifier",
    });
  }

  const creditQuote = quote(DEFAULT_PRICING, {
    kind: "image",
    width: dims.width,
    height: dims.height,
    bytes: byteLength,
  });

  const limitationsEn = [
    "This runs the spatial frame branch (EfficientNet-B2 + LaplacianHF) of VerifAI's face-deepfake model without temporal video frames or audio.",
    "Designed to screen face manipulations/swaps when a clear face is detected; it does NOT claim to detect all non-face AI-generated art or diffusion images.",
    "Images without a detectable face or heavily compressed social-media photos may return INCONCLUSIVE or UNCERTAIN.",
    "Container metadata (EXIF/XMP/C2PA) is factual byte evidence only; missing EXIF does not prove manipulation.",
  ];
  const limitationsBn = [
    "এটি VerifAI-এর ফেস-ডিপফেক মডেলের স্প্যাশিয়াল ফ্রেম শাখা (EfficientNet-B2 + LaplacianHF) ব্যবহার করে — টেম্পোরাল ভিডিও বা অডিও ছাড়া।",
    "স্পষ্ট মুখমণ্ডল পাওয়া গেলে ফেস-সোয়্যাপ বা ম্যানিপুলেশন স্ক্রিন করে; এটি মুখবিহীন সব এআই-জেনারেটেড ছবি শনাক্ত করার দাবি করে না।",
    "মুখমণ্ডল শনাক্ত না হলে বা অতিরিক্ত কমপ্রেসড ছবিতে ফলাফল INCONCLUSIVE বা UNCERTAIN হতে পারে।",
    "EXIF/XMP/C2PA মেটাডেটা কেবল ফাইলের তথ্য নির্দেশ করে; EXIF না থাকা মানেই ছবিটি ভুয়া নয়।",
  ];

  const summary = buildSummaryText({
    assessment,
    aiProb,
    modelId: adapter.modelId,
    hasAiMeta: containerSignals.hasAiGeneratorMetadata,
    hasEditMeta: containerSignals.hasEditorMetadata,
    inferenceStatus,
  });

  const faceAssessment = buildFaceManipulationAssessment({
    assessment,
    inferenceStatus,
    aiProb,
  });

  return {
    authenticity_assessment: assessment,
    forensic_verdict: forensicVerdict,
    model_disagreement: modelDisagreement,
    ai_generated_probability: aiProb,
    manipulation_probability: manipProb,
    human_probability: humanProb,
    confidence,
    face_manipulation_assessment: faceAssessment,
    localization,
    format,
    mime_type: mimeType,
    width: dims.width,
    height: dims.height,
    bytes: byteLength,
    media_sha256: mediaSha,
    media_deleted_at: deletedAt,
    processing_ms: processingMs,
    manipulation_indicators: indicators,
    limitations: { en: limitationsEn, bn: limitationsBn },
    model_info: {
      provider: adapter.provider,
      adapter_id: adapter.adapterId,
      model_id: adapter.modelId,
      license: adapter.license,
      commercial_use_allowed: adapter.commercialUseAllowed,
      classification_scope: adapter.classificationScope,
      pixel_localization_supported: false,
      inference_status: inferenceStatus,
      latency_ms: processingMs,
    },
    summary,
    credit_preview: {
      mode: "demo_preview",
      estimated_credits: creditQuote.ok ? creditQuote.credits : null,
      detail: creditQuote.detail,
      real_credits_deducted: 0,
    },
    persisted_to_db: false,
  };
}

function buildFaceManipulationAssessment(input: {
  assessment: ChatImageAnalysisPayload["authenticity_assessment"];
  inferenceStatus: ImageForensicsModelInfo["inference_status"];
  aiProb: number | null;
}): ChatImageAnalysisPayload["face_manipulation_assessment"] {
  const pct = input.aiProb !== null ? `${(input.aiProb * 100).toFixed(1)}%` : "N/A";
  if (input.assessment === "INCONCLUSIVE") {
    if (input.inferenceStatus === "inconclusive_input") {
      return {
        status: "no_face_or_inconclusive",
        label_en: "No Face Detected / Inconclusive",
        label_bn: "মুখমণ্ডল পাওয়া যায়নি / অমীমাংসিত",
        detail_en:
          "No detectable face met the screening threshold; no face-manipulation score was fabricated.",
        detail_bn: "মুখমণ্ডল শনাক্ত না হওয়ায় ফেস-ম্যানিপুলেশন স্কোর তৈরি করা হয়নি।",
      };
    }
    return {
      status: "not_evaluated",
      label_en: "Face Screening Unavailable",
      label_bn: "ফেস স্ক্রিনিং অনুপলব্ধ",
      detail_en: `Frame-branch model did not run (${input.inferenceStatus}); container metadata signals only.`,
      detail_bn: `মডেল ইনফারেন্স সম্পন্ন হয়নি (${input.inferenceStatus}); কেবল মেটাডেটা যাচাই করা হয়েছে।`,
    };
  }
  if (input.assessment === "LIKELY_AI_GENERATED") {
    return {
      status: "detected_fake",
      label_en: "Face Manipulation / Swap Signals Detected",
      label_bn: "ফেস ম্যানিপুলেশন / সোয়্যাপ লক্ষণ শনাক্ত",
      detail_en: `Spatial frame branch scored ${pct} manipulation probability on the detected face region.`,
      detail_bn: `ফ্রেম-শাখায় মুখমণ্ডলে ${pct} ম্যানিপুলেশন সম্ভাবনা পাওয়া গেছে।`,
    };
  }
  if (input.assessment === "LIKELY_HUMAN_CAPTURED") {
    return {
      status: "detected_real",
      label_en: "No Strong Face Manipulation Detected",
      label_bn: "তীব্র ফেস ম্যানিপুলেশন পাওয়া যায়নি",
      detail_en: `Spatial frame branch scored ${pct} manipulation probability (low risk).`,
      detail_bn: `ফ্রেম-শাখায় ম্যানিপুলেশন সম্ভাবনা ${pct} (কম ঝুঁকি)।`,
    };
  }
  return {
    status: "uncertain",
    label_en: "Uncertain Face Screening",
    label_bn: "অনিশ্চিত ফেস স্ক্রিনিং",
    detail_en: `Score (${pct}) falls in the 40%–60% ambiguous band; manual review advised.`,
    detail_bn: `স্কোর (${pct}) ৪০%–৬০% অনিশ্চিত সীমায় রয়েছে; মানব যাচাই প্রস্তাবিত।`,
  };
}

function buildSummaryText(input: {
  assessment: ChatImageAnalysisPayload["authenticity_assessment"];
  aiProb: number | null;
  modelId: string;
  hasAiMeta: boolean;
  hasEditMeta: boolean;
  inferenceStatus: ImageForensicsModelInfo["inference_status"];
}): { en: string; bn: string; banglish: string } {
  const pct = input.aiProb !== null ? `${(input.aiProb * 100).toFixed(1)}%` : "N/A";
  const metaSuffixEn = input.hasAiMeta
    ? " Generator metadata signature found in container bytes."
    : input.hasEditMeta
      ? " Editing software metadata trace found in container bytes."
      : "";

  if (input.assessment === "INCONCLUSIVE") {
    return {
      en: `Inconclusive — Live model inference could not complete (${input.inferenceStatus}). Container metadata signals were inspected without fabricating any score.${metaSuffixEn}`,
      bn: `অমীমাংসিত (Inconclusive) — মডেল ইনফারেন্স সম্পন্ন হয়নি (${input.inferenceStatus})। কোনো স্কোর না বানিয়েই ফাইলের মেটাডেটা যাচাই করা হয়েছে।`,
      banglish: `Inconclusive — Model inference complete hoyni (${input.inferenceStatus}). Kono score fabricate na kore container metadata check kora hoyeche.`,
    };
  }

  if (input.assessment === "LIKELY_AI_GENERATED") {
    return {
      en: `Likely Deepfake / Face-Manipulated — Fake probability ${pct} (${input.modelId}).${metaSuffixEn} Automated spatial frame-branch screening estimate; pixel-level edit masks are not computed.`,
      bn: `সম্ভবত ডিপফেক / ম্যানিপুলেটেড — ভুয়া হওয়ার সম্ভাবনা ${pct} (${input.modelId})। এটি একটি স্বয়ংক্রিয় ফ্রেম-শাখা স্ক্রিনিং অনুমান, চূড়ান্ত প্রমাণ নয়।`,
      banglish: `Shombhoboto Deepfake / Manipulated — Fake probability ${pct} (${input.modelId}). Eta automated screening estimate, final proof na.`,
    };
  }

  if (input.assessment === "LIKELY_HUMAN_CAPTURED") {
    return {
      en: `Likely Authentic — Manipulation probability ${pct} (${input.modelId}).${metaSuffixEn} Note: subtle or non-facial edits may not be flagged by face-deepfake frame screening.`,
      bn: `সম্ভবত আসল — ম্যানিপুলেশন সম্ভাবনা ${pct} (${input.modelId})। তবে সূক্ষ্ম বা মুখ-বহির্ভূত পরিবর্তন ফ্রেম-শাখায় ধরা নাও পড়তে পারে।`,
      banglish: `Shombhoboto Authentic — Manipulation probability ${pct} (${input.modelId}). Tobe subtle ba non-face edit dhora na-o porte pare.`,
    };
  }

  return {
    en: `Uncertain — Manipulation probability ${pct} falls in the ambiguous 40%-60% band (${input.modelId}).${metaSuffixEn} Human forensic review recommended.`,
    bn: `অনিশ্চিত (Uncertain) — ম্যানিপুলেশন সম্ভাবনা ${pct} ৪০%-৬০% অনিশ্চিত সীমায় রয়েছে (${input.modelId})। মানব যাচাই প্রস্তাবিত।`,
    banglish: `Onishchit (Uncertain) — Manipulation probability ${pct} 40%-60% band-e ache (${input.modelId}). Human review recommended.`,
  };
}
