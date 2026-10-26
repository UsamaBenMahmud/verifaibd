// POST /v1/analyze — developer API. Header: x-api-key. Body: multipart "file".
import { createFileRoute } from "@tanstack/react-router";
import { runVerification } from "@/lib/receipts.server";
import { SANDBOX_KEY, isOverLimit, limitFor } from "@/lib/apiLimits";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, x-api-key",
};
const json = (b: unknown, status = 200, extra: Record<string, string> = {}) =>
  new Response(JSON.stringify(b, null, 2), { status, headers: { "Content-Type": "application/json", ...CORS, ...extra } });

export const Route = createFileRoute("/v1/analyze")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),
      POST: async ({ request }) => {
        const apiKey = (request.headers.get("x-api-key") ?? "").trim();
        if (!apiKey || apiKey.length > 100) return json({ error: "Missing x-api-key header" }, 401);
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sha256Hex } = await import("@/lib/receiptCrypto");

        const isSandbox = apiKey === SANDBOX_KEY;
        let keyId: string | null = null;
        if (!isSandbox) {
          const hash = await sha256Hex(new TextEncoder().encode(apiKey));
          const { data: k } = await supabaseAdmin.from("api_keys").select("id,revoked_at").eq("key_hash", hash).maybeSingle();
          if (!k || k.revoked_at) return json({ error: "Invalid or revoked API key" }, 401);
          keyId = k.id;
        }

        const since = new Date(Date.now() - 3600_000).toISOString();
        let q = supabaseAdmin.from("api_usage").select("id", { count: "exact", head: true }).gte("created_at", since);
        q = isSandbox ? q.eq("is_sandbox", true) : q.eq("key_id", keyId!);
        const { count } = await q;
        if (isOverLimit(count ?? 0, isSandbox)) {
          return json({ error: `Rate limit reached (${limitFor(isSandbox)} requests per hour)` }, 429, { "Retry-After": "3600" });
        }

        let file: FormDataEntryValue | null = null;
        try {
          file = (await request.formData()).get("file");
        } catch {
          return json({ error: "Send multipart/form-data with a 'file' field" }, 400);
        }
        if (!(file instanceof File)) return json({ error: "Missing 'file' field" }, 400);
        if (file.size > 50 * 1024 * 1024) return json({ error: "Max 50MB" }, 413);

        await supabaseAdmin.from("api_usage").insert({ key_id: keyId, is_sandbox: isSandbox });

        try {
          const out = await runVerification({ file, source: isSandbox ? "sandbox" : "api", withExplanation: false });
          const origin = new URL(request.url).origin;
          return json({
            verdict: out.verdict,
            score: out.score,
            model_version: out.model_version,
            receipt_id: out.receipt_id,
            receipt_url: `${origin}/report/${out.receipt_id}`,
            report: out.analysis.report,
          });
        } catch (err) {
          const m = err instanceof Error ? err.message : String(err);
          console.error("[v1/verify]", err);
          if (m.startsWith("HF_")) return json({ error: "Model temporarily unavailable, retry in ~60s" }, 503);
          return json({ error: "Verification failed" }, 502);
        }
      },
    },
  },
});
