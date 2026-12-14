// VerifAI — mcp-bridge Edge Function
// Privileged Lovable Cloud bridge for external `vfai_live_*` API-key MCP calls.
// verify_jwt = false is used solely because this function verifies `x-api-key`
// via SHA-256 hash lookup and never accepts caller-supplied user IDs.

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  createSlidingWindowLimiter,
  pickSafeReceipt,
  resolveSupabaseServiceKey,
  SAFE_RECEIPT_COLUMNS,
  sha256Hex,
  validateApiKeyHeader,
  validateBridgePayload,
} from "./security.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-api-key",
};

const MAX_BODY_BYTES = 4096;
const RATE_LIMIT_PER_MINUTE = 120;
const rateLimiter = createSlidingWindowLimiter({
  maxRequests: RATE_LIMIT_PER_MINUTE,
  windowMs: 60_000,
});

function jsonResponse(
  body: unknown,
  status = 200,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      ...CORS_HEADERS,
      "Content-Type": "application/json",
      ...extraHeaders,
    },
  });
}

Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }
  if (req.method !== "POST") {
    return jsonResponse({ error: "Method not allowed." }, 405, { Allow: "POST, OPTIONS" });
  }

  const keyCheck = validateApiKeyHeader(req.headers.get("x-api-key"));
  if (!keyCheck.ok) {
    return jsonResponse({ error: keyCheck.error }, keyCheck.status);
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").trim();
  const serviceKey = resolveSupabaseServiceKey((name) => Deno.env.get(name));
  if (!supabaseUrl || !serviceKey) {
    console.error("[mcp-bridge] Missing server configuration");
    return jsonResponse({ error: "Service configuration unavailable." }, 503);
  }

  let rawBodyText = "";
  try {
    rawBodyText = await req.text();
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }
  if (rawBodyText.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: "Request body too large." }, 413);
  }

  let parsedBody: unknown;
  try {
    parsedBody = rawBodyText ? JSON.parse(rawBodyText) : null;
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400);
  }

  const payloadCheck = validateBridgePayload(parsedBody);
  if (!payloadCheck.ok) {
    return jsonResponse({ error: payloadCheck.error }, payloadCheck.status);
  }

  try {
    const supabaseAdmin = createClient(supabaseUrl, serviceKey, {
      auth: {
        storage: undefined,
        persistSession: false,
        autoRefreshToken: false,
      },
    });

    const keyHash = await sha256Hex(keyCheck.apiKey);
    const { data: keyRecord, error: keyErr } = await supabaseAdmin
      .from("api_keys")
      .select("id,user_id,revoked_at")
      .eq("key_hash", keyHash)
      .maybeSingle();

    if (keyErr) {
      console.error("[mcp-bridge] API key lookup failed");
      return jsonResponse({ error: "Authentication service unavailable." }, 503);
    }

    if (!keyRecord || keyRecord.revoked_at || !keyRecord.user_id) {
      return jsonResponse({ error: "Invalid or revoked API key." }, 401);
    }

    const rate = rateLimiter.check(keyRecord.id);
    if (!rate.allowed) {
      return jsonResponse({ error: "Rate limit exceeded. Retry in ~60 seconds." }, 429, {
        "Retry-After": "60",
      });
    }

    const { data: flagData, error: flagErr } = await supabaseAdmin
      .from("account_flags")
      .select("suspended_at")
      .eq("user_id", keyRecord.user_id)
      .maybeSingle();

    if (flagErr) {
      console.error("[mcp-bridge] Account status check failed");
      return jsonResponse({ error: "Account verification unavailable." }, 503);
    }
    if (flagData?.suspended_at) {
      return jsonResponse({ error: "Account suspended." }, 403);
    }

    const userId = keyRecord.user_id as string;
    const { payload } = payloadCheck;

    if (payload.action === "auth_check") {
      return jsonResponse({
        ok: true,
        user_id: userId,
        api_key_id: keyRecord.id,
      });
    }

    const loadCreditSummary = async () => {
      const adminRes = await supabaseAdmin.rpc("is_admin", { _user_id: userId });
      if (adminRes.data === true) {
        return { unlimited: true, balance: 999999, breakdown: [] };
      }
      const [balRes, breakdownRes] = await Promise.all([
        supabaseAdmin.rpc("credit_balance", { _user: userId }),
        supabaseAdmin.rpc("credit_breakdown", { _user: userId }),
      ]);
      if (balRes.error || breakdownRes.error) {
        throw new Error("CREDIT_LOOKUP_FAILED");
      }
      return {
        unlimited: false,
        balance: Math.max(0, Number(balRes.data ?? 0)),
        breakdown: Array.isArray(breakdownRes.data) ? breakdownRes.data : [],
      };
    };

    if (payload.action === "credit_balance") {
      const summary = await loadCreditSummary();
      return jsonResponse(summary);
    }

    if (payload.action === "quote_context") {
      const [settingRes, creditSummary] = await Promise.all([
        supabaseAdmin
          .from("app_settings")
          .select("value,status")
          .eq("key", "pricing_rules")
          .maybeSingle(),
        loadCreditSummary(),
      ]);
      const pricingRules =
        settingRes.data && String(settingRes.data.status ?? "").toLowerCase() === "approved"
          ? settingRes.data.value
          : null;
      return jsonResponse({
        pricing_rules: pricingRules,
        credit_summary: creditSummary,
      });
    }

    if (payload.action === "get_receipt") {
      const { data: row, error: recErr } = await supabaseAdmin
        .from("verification_receipts")
        .select(SAFE_RECEIPT_COLUMNS)
        .eq("id", payload.receipt_id)
        .eq("user_id", userId)
        .maybeSingle();

      if (recErr) {
        console.error("[mcp-bridge] Receipt lookup failed");
        return jsonResponse({ error: "Could not load verification receipt." }, 503);
      }

      const safeReceipt = pickSafeReceipt(row);
      if (!safeReceipt) {
        return jsonResponse({ error: "Receipt not found or access denied." }, 404);
      }

      return jsonResponse({ receipt: safeReceipt });
    }

    return jsonResponse({ error: "Unsupported action." }, 400);
  } catch {
    console.error("[mcp-bridge] Request failed");
    return jsonResponse({ error: "Internal server error." }, 500);
  }
});
