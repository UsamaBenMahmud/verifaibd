// VerifAI — chat-billing Edge Function
// Privileged Lovable Cloud ledger bridge for JWT-authenticated `/chat` billing.
// Enforces JWT verification via `supabaseAdmin.auth.getUser(token)`, never trusts
// caller-supplied user IDs, skips ledger charges for admins, and preserves
// `reserve_credits` / `consume_credits` / `refund_credits` idempotency and expiry.

import { createClient } from "npm:@supabase/supabase-js@2";
import {
  buildImageIdempotencyKey,
  buildVideoIdempotencyKey,
  DEFAULT_PRICING_RULES,
  extractBearerJwt,
  isDisposableEmail,
  type PricingRulesLike,
  quoteImageTaskCredits,
  quoteVideoTaskCredits,
  resolveSupabaseServiceKey,
  validateChatBillingPayload,
} from "./security.ts";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_BODY_BYTES = 32768;
const WELCOME_CUTOFF = "2026-11-18T00:00:00Z";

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

  const token = extractBearerJwt(req.headers.get("authorization"));
  if (!token) {
    return jsonResponse({ error: "Authentication required." }, 401);
  }

  const supabaseUrl = (Deno.env.get("SUPABASE_URL") ?? "").trim();
  const serviceKey = resolveSupabaseServiceKey((name) => Deno.env.get(name));
  if (!supabaseUrl || !serviceKey) {
    console.error("[chat-billing] Missing server configuration");
    return jsonResponse({ error: "Service configuration unavailable." }, 503);
  }

  let rawText = "";
  try {
    rawText = await req.text();
  } catch {
    return jsonResponse({ error: "Invalid request body." }, 400);
  }
  if (rawText.length > MAX_BODY_BYTES) {
    return jsonResponse({ error: "Request body too large." }, 413);
  }

  let parsedBody: unknown;
  try {
    parsedBody = rawText ? JSON.parse(rawText) : null;
  } catch {
    return jsonResponse({ error: "Invalid JSON body." }, 400);
  }

  const payloadCheck = validateChatBillingPayload(parsedBody);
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

    const { data: userData, error: userErr } = await supabaseAdmin.auth.getUser(token);
    const user = userData?.user;
    if (userErr || !user?.id) {
      return jsonResponse({ error: "Invalid or expired session token." }, 401);
    }

    const userId = user.id;

    const [{ data: flagData, error: flagErr }, { data: adminFlag, error: adminErr }] =
      await Promise.all([
        supabaseAdmin
          .from("account_flags")
          .select("suspended_at")
          .eq("user_id", userId)
          .maybeSingle(),
        supabaseAdmin.rpc("is_admin", { _user_id: userId }),
      ]);

    if (flagErr || adminErr) {
      console.error("[chat-billing] Account check failed");
      return jsonResponse({ error: "Account verification unavailable." }, 503);
    }
    if (flagData?.suspended_at) {
      return jsonResponse({ error: "Account suspended." }, 403);
    }

    const unlimited = adminFlag === true;
    const { payload } = payloadCheck;

    const loadPricingRules = async (): Promise<PricingRulesLike> => {
      const { data } = await supabaseAdmin
        .from("app_settings")
        .select("value,status")
        .eq("key", "pricing_rules")
        .maybeSingle();
      if (data && String(data.status ?? "").toLowerCase() === "approved" && data.value) {
        return { ...DEFAULT_PRICING_RULES, ...(data.value as Partial<PricingRulesLike>) };
      }
      return DEFAULT_PRICING_RULES;
    };

    if (payload.action === "claim_welcome") {
      const createdAtMs = Date.parse(user.created_at ?? "");
      if (
        !user.email_confirmed_at ||
        !Number.isFinite(createdAtMs) ||
        createdAtMs < Date.parse(WELCOME_CUTOFF)
      ) {
        return jsonResponse({ granted: false, reason: "ELIGIBILITY_NOT_MET" });
      }
      if (isDisposableEmail(user.email)) {
        return jsonResponse({ granted: false, reason: "DISPOSABLE_EMAIL_BLOCKED" });
      }
      const rules = await loadPricingRules();
      if (rules.welcome_credits <= 0) {
        return jsonResponse({ granted: false, reason: "ZERO_WELCOME_CONFIGURED" });
      }
      const { error: grantErr } = await supabaseAdmin.rpc("grant_credits_src", {
        _user: userId,
        _amount: rules.welcome_credits,
        _reason: "grant",
        _note: "welcome credits",
        _key: `welcome:${userId}`,
        _source: "welcome",
        _expires: null,
      });
      if (grantErr) {
        console.error("[chat-billing] Welcome grant failed");
        return jsonResponse({ error: "Could not grant welcome credits." }, 503);
      }
      const { data: bal } = await supabaseAdmin.rpc("credit_balance", { _user: userId });
      return jsonResponse({ granted: true, balance: Number(bal ?? 0) });
    }

    if (payload.action === "ordinary_question_reserve") {
      const { data, error } = await supabaseAdmin.rpc("chat_register_ordinary_question", {
        _user_id: userId,
        _session_id: payload.session_id,
        _client_msg_id: payload.client_message_id,
        _unlimited: unlimited,
      });
      if (error) {
        const msg = error.message ?? "";
        if (msg.includes("INSUFFICIENT_CREDITS")) {
          return jsonResponse(
            { error: "Insufficient credits for chat bundle.", code: "INSUFFICIENT_CREDITS" },
            402,
          );
        }
        if (msg.includes("SESSION_NOT_FOUND")) {
          return jsonResponse({ error: "Chat session not found." }, 404);
        }
        console.error("[chat-billing] Ordinary question reserve failed");
        return jsonResponse({ error: "Could not process message billing." }, 503);
      }
      return jsonResponse({ ok: true, unlimited, ...(data as Record<string, unknown>) });
    }

    if (payload.action === "ordinary_question_finalize") {
      const { data, error } = await supabaseAdmin.rpc("chat_finalize_ordinary_question", {
        _user_id: userId,
        _client_msg_id: payload.client_message_id,
        _outcome: payload.outcome,
        _ref_id: payload.ref_id ?? null,
      });
      if (error) {
        if ((error.message ?? "").includes("QUESTION_EVENT_NOT_FOUND")) {
          return jsonResponse({ error: "Question billing event not found." }, 404);
        }
        console.error("[chat-billing] Ordinary question finalize failed");
        return jsonResponse({ error: "Could not finalize message billing." }, 503);
      }
      const result = data as Record<string, unknown>;
      return jsonResponse({
        ...result,
        unlimited,
        ...(unlimited ? { remaining: 999999 } : {}),
      });
    }

    if (payload.action === "task_video_reserve") {
      const rules = await loadPricingRules();
      const q = quoteVideoTaskCredits(rules, {
        width: payload.width,
        height: payload.height,
        seconds: payload.seconds,
        bytes: payload.bytes,
      });
      if (!q.ok) {
        return jsonResponse({ error: q.detail, code: q.error }, 422);
      }
      if (unlimited) {
        return jsonResponse({
          ok: true,
          unlimited: true,
          cost: 0,
          remaining: 999999,
          idempotency_key: buildVideoIdempotencyKey(userId, payload.job_id),
        });
      }
      if (q.credits > payload.confirmed_cost) {
        return jsonResponse(
          {
            error: `This video costs ${q.credits} credits, above confirmed cost.`,
            code: "PRICE_CHANGED",
            credits: q.credits,
          },
          409,
        );
      }

      const key = buildVideoIdempotencyKey(userId, payload.job_id);
      const { data: rem, error: resErr } = await supabaseAdmin.rpc("reserve_credits", {
        _user: userId,
        _amount: q.credits,
        _key: key,
      });
      if (resErr) {
        if ((resErr.message ?? "").includes("INSUFFICIENT_CREDITS")) {
          return jsonResponse(
            { error: "Insufficient credits for video analysis.", code: "INSUFFICIENT_CREDITS" },
            402,
          );
        }
        console.error("[chat-billing] Task video reserve failed");
        return jsonResponse({ error: "Could not reserve credits." }, 503);
      }

      return jsonResponse({
        ok: true,
        unlimited: false,
        cost: q.credits,
        detail: q.detail,
        remaining: Number(rem ?? 0),
        idempotency_key: key,
      });
    }

    if (payload.action === "task_video_finalize") {
      if (unlimited) {
        return jsonResponse({ ok: true, unlimited: true, remaining: 999999 });
      }
      const key = buildVideoIdempotencyKey(userId, payload.job_id);
      let refunded: boolean | undefined;
      if (payload.outcome === "consume") {
        const { error: conErr } = await supabaseAdmin.rpc("consume_credits", {
          _key: key,
          _ref: payload.receipt_id ?? key,
        });
        if (conErr) {
          console.error("[chat-billing] Task video consume failed");
          return jsonResponse({ error: "Could not finalize credit consumption." }, 503);
        }
      } else {
        const { data: refData, error: refErr } = await supabaseAdmin.rpc(
          "chat_refund_reserved_video",
          {
            _key: key,
          },
        );
        if (refErr) {
          console.error("[chat-billing] Task video refund failed");
          return jsonResponse({ error: "Could not refund reserved credits." }, 503);
        }
        refunded = Boolean(refData);
      }
      const { data: bal } = await supabaseAdmin.rpc("credit_balance", { _user: userId });
      return jsonResponse({
        ok: true,
        unlimited: false,
        outcome: payload.outcome,
        ...(refunded !== undefined ? { refunded } : {}),
        remaining: Number(bal ?? 0),
      });
    }

    if (payload.action === "task_image_reserve") {
      const rules = await loadPricingRules();
      const q = quoteImageTaskCredits(rules, {
        width: payload.width,
        height: payload.height,
        bytes: payload.bytes,
      });
      if (!q.ok) {
        return jsonResponse({ error: q.detail, code: q.error }, 422);
      }
      const key = buildImageIdempotencyKey(userId, payload.job_id);
      if (unlimited) {
        return jsonResponse({
          ok: true,
          unlimited: true,
          cost: 0,
          remaining: 999999,
          idempotency_key: key,
        });
      }
      if (q.credits > payload.confirmed_cost) {
        return jsonResponse(
          {
            error: `This image costs ${q.credits} credits, above confirmed cost.`,
            code: "PRICE_CHANGED",
            credits: q.credits,
          },
          409,
        );
      }

      const { data: rem, error: resErr } = await supabaseAdmin.rpc("reserve_credits", {
        _user: userId,
        _amount: q.credits,
        _key: key,
      });
      if (resErr) {
        if ((resErr.message ?? "").includes("INSUFFICIENT_CREDITS")) {
          return jsonResponse(
            { error: "Insufficient credits for image forensics.", code: "INSUFFICIENT_CREDITS" },
            402,
          );
        }
        console.error("[chat-billing] Task image reserve failed");
        return jsonResponse({ error: "Could not reserve credits." }, 503);
      }

      return jsonResponse({
        ok: true,
        unlimited: false,
        cost: q.credits,
        detail: q.detail,
        remaining: Number(rem ?? 0),
        idempotency_key: key,
      });
    }

    if (payload.action === "task_image_finalize") {
      if (unlimited) {
        return jsonResponse({ ok: true, unlimited: true, remaining: 999999 });
      }
      const key = buildImageIdempotencyKey(userId, payload.job_id);
      let refunded: boolean | undefined;
      if (payload.outcome === "consume") {
        const { error: conErr } = await supabaseAdmin.rpc("consume_credits", {
          _key: key,
          _ref: payload.receipt_id ?? key,
        });
        if (conErr) {
          console.error("[chat-billing] Task image consume failed");
          return jsonResponse({ error: "Could not finalize credit consumption." }, 503);
        }
      } else {
        const { data: refData, error: refErr } = await supabaseAdmin.rpc(
          "chat_refund_reserved_image",
          {
            _key: key,
            _user_id: userId,
          },
        );
        if (refErr) {
          console.error("[chat-billing] Task image refund failed");
          return jsonResponse({ error: "Could not refund reserved credits." }, 503);
        }
        refunded = Boolean(refData);
      }
      const { data: bal } = await supabaseAdmin.rpc("credit_balance", { _user: userId });
      return jsonResponse({
        ok: true,
        unlimited: false,
        outcome: payload.outcome,
        ...(refunded !== undefined ? { refunded } : {}),
        remaining: Number(bal ?? 0),
      });
    }

    if (payload.action === "record_image_report") {
      const { data: persisted, error: persistErr } = await supabaseAdmin.rpc(
        "chat_persist_image_receipt_and_report",
        {
          _user_id: userId,
          _job_id: payload.job_id,
          _media_sha256: payload.media_sha256,
          _authenticity_assessment: payload.authenticity_assessment,
          _ai_generated_probability: payload.ai_generated_probability,
          _human_probability: payload.human_probability,
          _confidence: payload.confidence,
          _format: payload.format,
          _mime_type: payload.mime_type,
          _width: payload.width,
          _height: payload.height,
          _bytes: payload.bytes,
          _manipulation_indicators: payload.manipulation_indicators,
          _model_info: payload.model_info,
          _media_deleted_at: payload.media_deleted_at,
          _receipt: payload.receipt ?? null,
        },
      );
      if (persistErr) {
        console.error("[chat-billing] Persist image report failed");
        return jsonResponse({ error: "Could not save verification report." }, 503);
      }
      return jsonResponse({
        ok: true,
        ...(persisted as Record<string, unknown>),
      });
    }

    return jsonResponse({ error: "Unsupported action." }, 400);
  } catch {
    console.error("[chat-billing] Request failed");
    return jsonResponse({ error: "Internal server error." }, 500);
  }
});
