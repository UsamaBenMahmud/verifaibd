// POST /api/chat — Multilingual AI chat + tool routing + in-memory HF video verification.
// Operates safely without Lovable Cloud DB auth (no DB writes, no real credit deductions).
import { createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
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

export const Route = createFileRoute("/api/chat")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204 }),
      POST: async ({ request }) => {
        const contentType = (request.headers.get("content-type") ?? "").toLowerCase();

        if (contentType.includes("multipart/form-data")) {
          try {
            const form = await request.formData();
            const file = form.get("file");
            if (!(file instanceof File)) {
              return json({ error: "Missing 'file' video upload." }, 400);
            }
            const result = await verifyChatVideoInMemory({
              file,
              width: positiveNum(form.get("video_width")),
              height: positiveNum(form.get("video_height")),
              seconds: positiveNum(form.get("video_seconds")),
            });
            return json({ kind: "video_analysis", ...result }, 200);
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
