// Shared handler for POST /v1/analyze and its alias /v1/verify.
import { runVerification } from "@/lib/receipts.server";
import { API_MAX_BYTES, ALLOWED_VIDEO_TYPE, UPLOAD_LIMIT_MESSAGE, TYPE_MESSAGE, isOverLimit, limitFor, isSandboxKeyExpired } from "@/lib/apiLimits";

export const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-api-key, idempotency-key",
  "Access-Control-Expose-Headers": "X-Credits-Remaining, X-Credits-Cost",
};
const json = (b: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(b, null, 2), { status, headers: { "Content-Type": "application/json", ...CORS, ...extra } });

export const optionsHandler = async () => new Response(null, { status: 204, headers: CORS });

export async function analyzeApiHandler({ request }: { request: Request }) {
  const apiKey = (request.headers.get("x-api-key") ?? "").trim();
  if (!apiKey || apiKey.length > 100) return json({ error: "Missing x-api-key header" }, 401);
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { sha256Hex } = await import("@/lib/receiptCrypto");
  const hash = await sha256Hex(new TextEncoder().encode(apiKey));

  const isSandbox = apiKey.startsWith("vfai_test_");
  let keyId: string | null = null;
  let ownerId: string | null = null;
  let sandboxId: string | null = null;
  if (isSandbox) {
    const { data: s } = await supabaseAdmin.from("sandbox_keys").select("id,expires_at").eq("key_hash", hash).maybeSingle();
    if (!s) return json({ error: "Invalid sandbox key" }, 401);
    if (isSandboxKeyExpired(s.expires_at)) return json({ error: "Sandbox key expired. Create a new one on the Developers page." }, 401);
    sandboxId = s.id;
  } else {
    const { data: k } = await supabaseAdmin.from("api_keys").select("id,revoked_at,user_id").eq("key_hash", hash).maybeSingle();
    if (!k || k.revoked_at) return json({ error: "Invalid or revoked API key" }, 401);
    keyId = k.id;
    ownerId = k.user_id;
  }

  const since = new Date(Date.now() - 3600_000).toISOString();
  let q = supabaseAdmin.from("api_usage").select("id", { count: "exact", head: true }).gte("created_at", since);
  q = isSandbox ? q.eq("sandbox_key_id", sandboxId!) : q.eq("key_id", keyId!);
  const { count } = await q;
  if (isOverLimit(count ?? 0, isSandbox)) {
    return json({ error: `Rate limit reached (${limitFor(isSandbox)} requests per hour)` }, 429, { "Retry-After": "3600" });
  }

  let file: FormDataEntryValue | null = null;
  let form: FormData | null = null;
  try {
    form = await request.formData();
    file = form.get("file");
  } catch {
    return json({ error: "Send multipart/form-data with a 'file' field" }, 400);
  }
  if (!(file instanceof File)) return json({ error: "Missing 'file' field" }, 400);
  if (file.size > API_MAX_BYTES) return json({ error: UPLOAD_LIMIT_MESSAGE.en }, 413);
  if (file.type && !ALLOWED_VIDEO_TYPE.test(file.type)) return json({ error: TYPE_MESSAGE.en }, 415);

  await supabaseAdmin.from("api_usage").insert({ key_id: keyId, is_sandbox: isSandbox, sandbox_key_id: sandboxId });

  const run = (ref?: { userId: string }) => runVerification({ file: file as File, source: isSandbox ? "sandbox" : "api", withExplanation: false, userId: ref?.userId ?? null, apiKeyId: keyId });
  try {
    let out: Awaited<ReturnType<typeof runVerification>>;
    const extra: Record<string, string> = {};
    if (ownerId) {
      // Live keys draw from the owner's balance: reserve → analyze → consume, refund on failure.
      const { withCredits } = await import("@/lib/credits");
      const { rpcCaller, afterAnalysis, isUnlimited } = await import("@/lib/credits.server");
      const { quoteUpload, isSuspended } = await import("@/lib/pricing.server");
      if (await isSuspended(ownerId)) return json({ error: "Account suspended" }, 403);
      const q = await quoteUpload(file as File, form);
      if (!q.ok) return json({ error: q.detail, code: q.error }, 422);
      const cost = q.credits;
      const max = Number(form?.get("max_credits") ?? NaN);
      if (Number.isFinite(max) && max < cost) return json({ error: `This file costs ${cost} credits, above max_credits.`, code: "PRICE_CHANGED", credits: cost }, 409, { "X-Credits-Cost": String(cost) });
      const idem = (request.headers.get("idempotency-key") ?? "").slice(0, 80);
      const r = await withCredits(await rpcCaller(), { userId: ownerId, unlimited: await isUnlimited(ownerId), amount: cost, key: idem ? `api:${ownerId}:${idem}` : `api:${crypto.randomUUID()}` }, async () => {
        const o = await run({ userId: ownerId! });
        return { value: o, ref: o.receipt_id };
      });
      out = r.value;
      extra["X-Credits-Remaining"] = String(r.remaining);
      extra["X-Credits-Cost"] = String(cost);
      afterAnalysis(ownerId, out.receipt_id, out.verdict, out.score, r.remaining).catch(() => console.error("[credits] post-analysis hook failed"));
    } else {
      out = await run();
    }
    const origin = new URL(request.url).origin;
    return json({
      verdict: out.verdict,
      score: out.score,
      model_version: out.model_version,
      receipt_id: out.receipt_id,
      receipt_url: `${origin}/report/${out.receipt_id}`,
      report: out.analysis.report,
    }, 200, extra);
  } catch (err) {
    const m = err instanceof Error ? err.message : String(err);
    if (m === "INSUFFICIENT_CREDITS") return json({ error: "Out of credits. Add credits on your account page to keep using the API." }, 402, { "X-Credits-Remaining": "0" });
    console.error("[v1/analyze]", m.slice(0, 200));
    if (m.startsWith("HF_")) return json({ error: "Model temporarily unavailable, retry in ~60s. No credits were charged." }, 503);
    return json({ error: "Verification failed. No credits were charged." }, 502);
  }
}
