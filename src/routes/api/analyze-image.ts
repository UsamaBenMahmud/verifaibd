// POST /api/analyze-image — public demo endpoint.
// Process-and-delete: the uploaded video is hashed, sent to the model, and
// dropped from memory; only a signed receipt (hash + verdict) is stored.
import { createFileRoute } from "@tanstack/react-router";
import { runVerification } from "@/lib/receipts.server";
import { WEB_LIMIT_PER_HOUR, WEB_MAX_BYTES, ALLOWED_VIDEO_TYPE, UPLOAD_LIMIT_MESSAGE, TYPE_MESSAGE, isOverWebLimit } from "@/lib/apiLimits";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const UUID = /^[0-9a-f-]{36}$/i;

export const Route = createFileRoute("/api/analyze-image")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const form = await request.formData();
          const original = form.get("original") ?? form.get("file");
          if (!(original instanceof File)) return json({ error: "No file provided" }, 400);
          if (original.size > WEB_MAX_BYTES) return json({ error: UPLOAD_LIMIT_MESSAGE.en, error_bn: UPLOAD_LIMIT_MESSAGE.bn }, 413);
          if (original.type && !ALLOWED_VIDEO_TYPE.test(original.type)) return json({ error: TYPE_MESSAGE.en, error_bn: TYPE_MESSAGE.bn }, 415);
          const consentId = String(form.get("consent_id") ?? "");
          if (!UUID.test(consentId)) return json({ error: "Consent is required before analysis." }, 400);

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          let userId: string | null = null;
          const authorization = request.headers.get("authorization");
          if (authorization) {
            const token = /^Bearer\s+(.+)$/i.exec(authorization)?.[1];
            if (!token) return json({ error: "Please sign in again." }, 401);
            const { data, error } = await supabaseAdmin.auth.getUser(token);
            if (error || !data.user) return json({ error: "Please sign in again." }, 401);
            userId = data.user.id;
          }
          // Real analysis needs an account; guests may only run the public sample clip.
          const { sha256Hex: sha } = await import("@/lib/receiptCrypto");
          const { SAMPLE_SHA256, quoteUpload, isSuspended } = await import("@/lib/pricing.server");
          const isSample = !userId && original.size < 5 * 1024 * 1024 && (await sha(new Uint8Array(await original.arrayBuffer()))) === SAMPLE_SHA256;
          if (!userId && !isSample) return json({ error: "Create a free account to verify images and videos. Get 10 free credits.", code: "LOGIN_REQUIRED" }, 401);
          if (userId && (await isSuspended(userId))) return json({ error: "This account is suspended. Contact us if you think this is a mistake." }, 403);
          let cost = 0;
          if (userId) {
            const q = await quoteUpload(original, form);
            if (!q.ok) return json({ error: q.detail, code: q.error }, 422);
            cost = q.credits;
            const confirmed = Number(form.get("confirmed_cost") ?? NaN);
            if (!Number.isFinite(confirmed) || confirmed < cost) return json({ error: `This file costs ${cost} credits. Please confirm the new price.`, code: "PRICE_CHANGED", credits: cost }, 409);
          }
          const jobKey = /^[0-9a-f-]{36}$/i.test(String(form.get("job_id") ?? "")) ? `web:${form.get("job_id")}` : `web:${crypto.randomUUID()}`;
          const { data: consent } = await supabaseAdmin.from("consent_records").select("id,created_at").eq("id", consentId).maybeSingle();
          if (!consent) return json({ error: "Consent record not found." }, 400);

          // Rate limit: WEB_LIMIT_PER_HOUR analyses per visitor (salted IP hash, never the raw IP).
          const { sha256Hex } = await import("@/lib/receiptCrypto");
          const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
          const clientHash = await sha256Hex(new TextEncoder().encode(`${process.env.RECEIPT_SIGNING_SEED ?? ""}|${ip}`));
          const since = new Date(Date.now() - 3600_000).toISOString();
          const { count } = await supabaseAdmin.from("analysis_rate_limits").select("id", { count: "exact", head: true }).eq("client_hash", clientHash).gte("created_at", since);
          if (isOverWebLimit(count ?? 0)) return new Response(JSON.stringify({ error: `Limit reached: ${WEB_LIMIT_PER_HOUR} analyses per hour. Please try again later.` }), { status: 429, headers: { "Content-Type": "application/json", "Retry-After": "3600" } });
          await supabaseAdmin.from("analysis_rate_limits").insert({ client_hash: clientHash });

          const run = () => runVerification({
            file: original,
            consentId: consent.id,
            consentAt: consent.created_at,
            source: "web",
            withExplanation: true,
            userId,
          });
          let out: Awaited<ReturnType<typeof run>>;
          if (userId) {
            const { withCredits } = await import("@/lib/credits");
            const { rpcCaller, afterAnalysis, isUnlimited } = await import("@/lib/credits.server");
            const metered = await withCredits(await rpcCaller(), { userId, unlimited: await isUnlimited(userId), amount: cost, key: jobKey }, async () => {
              const value = await run();
              return { value, ref: value.receipt_id };
            });
            out = metered.value;
            out.analysis.credits_remaining = metered.remaining;
            out.analysis.credits_charged = metered.remaining >= 999999 ? 0 : cost;
            afterAnalysis(userId, out.receipt_id, out.verdict, out.score, metered.remaining).catch(() => console.error("Post-analysis notification failed"));
          } else out = await run();
          return json(out.analysis);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          if (message === "INSUFFICIENT_CREDITS") return json({ error: "Insufficient credits. Buy credits or upgrade your plan.", code: "INSUFFICIENT_CREDITS" }, 402);
          console.error("Analysis request failed");
          if (message.startsWith("HF_LOADING:")) return json({ error: "The model is waking up — please wait ~60s and try again." }, 503);
          if (message.startsWith("HF_UNAVAILABLE:")) return json({ error: message.replace("HF_UNAVAILABLE:", "") || "Model temporarily unavailable." }, 503);
          if (message.startsWith("HF_AUTH:")) return json({ error: "The model is temporarily unavailable." }, 401);
          return json({ error: "Analysis failed. Please try again." }, 502);
        }
      },
    },
  },
});
