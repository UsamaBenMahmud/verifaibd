// POST /api/chat — Multilingual AI chat + tool routing + in-memory HF video verification.
// Operates safely without Lovable Cloud DB auth (no DB writes, no real credit deductions).
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import { WEB_MAX_BYTES } from "@/lib/apiLimits";
import { analyzeChatImageInMemory } from "@/lib/chat/imageForensics.server";
import { callExplainableVideoEndpoint } from "@/lib/chat/explainableVideo.server";
import { ChatImageValidationError, normalizeImageMimeType } from "@/lib/chat/imageForensics";
import {
  isChatImageProductionEnabled,
  runProductionChatImagePipeline,
  type ProductionChatImageDeps,
} from "@/lib/chat/imageProduction.server";
import { checkModelStatusLive } from "@/lib/mcp/services.server";
import { routeChatMessage } from "@/lib/chat/toolRouter";
import {
  ChatVideoValidationError,
  verifyChatVideoInMemory,
} from "@/lib/chat/videoDetection.server";

const chatBodySchema = z
  .object({
    message: z.string().trim().min(1).max(2000),
    languagePreference: z.enum(["auto", "en", "bn", "banglish"]).optional(),
    history: z
      .array(
        z
          .object({
            role: z.enum(["user", "assistant"]),
            text: z.string().max(2000),
            lang: z.enum(["en", "bn", "banglish"]).optional(),
            toolId: z.string().max(80).optional(),
          })
          .strict(),
      )
      .max(12)
      .optional(),
    sessionContext: z
      .object({
        lastLanguage: z.enum(["en", "bn", "banglish"]).optional(),
        lastToolId: z.string().max(80).optional(),
        lastVideoVerdict: z.enum(["LIKELY_FAKE", "LIKELY_REAL", "UNCERTAIN"]).optional(),
        lastFakeProbability: z.number().min(0).max(1).optional(),
        lastTrustScore: z.number().min(0).max(100).optional(),
        lastImageAssessment: z
          .enum(["LIKELY_AI_GENERATED", "LIKELY_HUMAN_CAPTURED", "UNCERTAIN", "INCONCLUSIVE"])
          .optional(),
        lastImageAiProbability: z.number().min(0).max(1).nullable().optional(),
        lastImageManipulationProbability: z.number().min(0).max(1).nullable().optional(),
        lastImageFaceStatus: z
          .enum([
            "detected_fake",
            "detected_real",
            "uncertain",
            "no_face_or_inconclusive",
            "not_evaluated",
          ])
          .optional(),
        lastImageModelId: z.string().max(120).optional(),
        lastImageInferenceStatus: z
          .enum([
            "completed",
            "model_loading",
            "auth_required",
            "quota_or_payment_required",
            "upstream_unavailable",
            "inconclusive_input",
            "ambiguous_output",
          ])
          .optional(),
        lastQuote: z
          .object({
            height: z.number().int().min(1).max(10000),
            seconds: z.number().positive().max(3600),
            credits: z.number().int().min(0),
          })
          .strict()
          .optional(),
      })
      .strict()
      .optional(),
  })
  .strict();

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json" },
  });
}

function positiveNum(v: FormDataEntryValue | null): number | undefined {
  const n = Number(v ?? NaN);
  return Number.isFinite(n) && n > 0 ? n : undefined;
}

function isImageMultipartRequest(mediaKind: FormDataEntryValue | null, file: File): boolean {
  if (typeof mediaKind === "string") {
    const normKind = mediaKind.trim().toLowerCase();
    if (normKind === "image") return true;
    if (normKind === "video") return false;
  }
  const mime = normalizeImageMimeType(file.type || "");
  if (mime.startsWith("image/")) return true;
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  return ["jpg", "jpeg", "png", "webp"].includes(ext);
}

export async function handleChatImageUpload(
  request: Request,
  form: FormData,
  fileEntry: File,
  opts?: {
    productionMode?: boolean;
    productionDeps?: ProductionChatImageDeps;
  },
): Promise<Response> {
  const productionEnabled = opts?.productionMode ?? isChatImageProductionEnabled();
  if (productionEnabled) {
    const rawJobId = form.get("job_id");
    const rawConfirmed = form.get("confirmed_cost");
    const parsedConfirmed =
      rawConfirmed === null || rawConfirmed === "" ? null : Number(rawConfirmed);
    return runProductionChatImagePipeline(
      {
        request,
        file: fileEntry,
        jobId: typeof rawJobId === "string" ? rawJobId : null,
        confirmedCost:
          parsedConfirmed !== null && Number.isFinite(parsedConfirmed) ? parsedConfirmed : null,
      },
      opts?.productionDeps,
    );
  }

  try {
    const result = await analyzeChatImageInMemory({ file: fileEntry });
    return json({ kind: "image_analysis", ...result }, 200);
  } catch (err) {
    if (err instanceof ChatImageValidationError) {
      return json({ error: err.message }, err.status);
    }
    console.error("Chat image forensics failed");
    return json({ error: "Image forensics analysis failed." }, 502);
  }
}

export const Route = createFileRoute("/api/chat")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204 }),
      POST: async ({ request }) => {
        const contentType = (request.headers.get("content-type") ?? "").toLowerCase();

        if (contentType.includes("multipart/form-data")) {
          const contentLength = Number(request.headers.get("content-length") ?? "NaN");
          const maxMultipartEnvelopeBytes = WEB_MAX_BYTES + 512 * 1024;
          if (Number.isFinite(contentLength) && contentLength > maxMultipartEnvelopeBytes) {
            return json({ error: "Upload payload exceeds maximum supported media limit." }, 413);
          }

          let form: FormData;
          let fileEntry: FormDataEntryValue | null;
          let mediaKind: FormDataEntryValue | null;
          try {
            form = await request.formData();
            fileEntry = form.get("file");
            mediaKind = form.get("media_kind");
          } catch {
            return json({ error: "Invalid multipart form payload." }, 400);
          }

          if (!(fileEntry instanceof File)) {
            return json({ error: "Missing 'file' upload." }, 400);
          }

          if (isImageMultipartRequest(mediaKind, fileEntry)) {
            return handleChatImageUpload(request, form, fileEntry);
          }

          try {
            const result = await verifyChatVideoInMemory({
              file: fileEntry,
              width: positiveNum(form.get("video_width")),
              height: positiveNum(form.get("video_height")),
              seconds: positiveNum(form.get("video_seconds")),
            });
            const experimentalEnabled =
              process.env.VITE_EXPERIMENTAL_EXPLAINABLE_FORENSICS === "true" ||
              process.env.EXPERIMENTAL_EXPLAINABLE_FORENSICS === "true";
            const explainable = experimentalEnabled
              ? await callExplainableVideoEndpoint(fileEntry)
              : undefined;
            return json({ kind: "video_analysis", ...result, explainable }, 200);
          } catch (err) {
            if (err instanceof ChatVideoValidationError) {
              return json({ error: err.message }, err.status);
            }
            const msg = err instanceof Error ? err.message : "Verification error";
            console.error("Chat video verification failed");
            if (msg.startsWith("HF_LOADING:")) {
              return json(
                { error: "Hugging Face model is waking up — please retry in ~60s." },
                503,
              );
            }
            if (msg.startsWith("HF_")) {
              return json(
                { error: "Hugging Face model is temporarily unavailable. Please retry shortly." },
                503,
              );
            }
            return json({ error: "Video verification failed." }, 502);
          }
        }

        let raw: unknown;
        try {
          raw = await request.json();
        } catch {
          return json({ error: "Invalid JSON body." }, 400);
        }

        const parsed = chatBodySchema.safeParse(raw);
        if (!parsed.success) {
          return json({ error: "Invalid chat message payload." }, 400);
        }

        try {
          const response = await routeChatMessage(
            {
              message: parsed.data.message,
              languagePreference: parsed.data.languagePreference,
              history: parsed.data.history,
              sessionContext: parsed.data.sessionContext,
            },
            {
              checkModelStatus: checkModelStatusLive,
            },
          );
          return json(response, 200);
        } catch {
          console.error("Chat route failed");
          return json({ error: "Could not process chat request." }, 500);
        }
      },
    },
  },
});
