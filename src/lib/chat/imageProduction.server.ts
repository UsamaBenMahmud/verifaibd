// Server-only production integration layer for authenticated `/api/chat` image forensics.
// Prepares Supabase JWT auth, DB-backed rate limiting, `chat-billing` credit reservation &
// reserve-only refund protection, Ed25519 receipt signing, and metadata-only report persistence.
// Real credit deductions remain DISABLED until `VERIFAI_IMAGE_PRODUCTION_MODE === "true"`.
import { canAnalyze } from "@/lib/analysisAccess";
import {
  asMcpRpcClient,
  createUserScopedSupabaseClient,
  getSupabasePublicConfig,
  type McpRpcClient,
} from "@/lib/mcp/supabaseConfig.server";
import { DEFAULT_PRICING, quote } from "@/lib/pricingEngine";
import {
  ChatImageValidationError,
  detectImageFormatFromBytes,
  FORMAT_TO_MIME,
  IMAGE_MAX_BYTES,
  IMAGE_MAX_DIMENSION,
  IMAGE_MAX_MB,
  IMAGE_MIN_DIMENSION,
  normalizeImageMimeType,
  parseImageDimensions,
} from "./imageForensics";
import { analyzeChatImageInMemory, type ChatImageForensicsDeps } from "./imageForensics.server";
import { signImageVerificationReceipt } from "./imageReceipt.server";
import type { ChatImageAnalysisPayload, ChatImageReceiptSummary } from "./types";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const CHAT_IMAGE_RATE_LIMIT_MAX = 20;
export const CHAT_IMAGE_RATE_LIMIT_WINDOW_SECONDS = 3600;

export function isChatImageProductionEnabled(): boolean {
  return (process.env.VERIFAI_IMAGE_PRODUCTION_MODE ?? "").trim().toLowerCase() === "true";
}

export function extractBearerJwt(authorizationHeader: string | null): string | null {
  const raw = (authorizationHeader ?? "").trim();
  const match = /^Bearer\s+(.+)$/i.exec(raw);
  const token = match?.[1]?.trim() ?? "";
  return token.length > 0 && token.length <= 4096 ? token : null;
}

export type ChatImageAuthResult =
  | { ok: true; userId: string; unlimited?: boolean; accessToken: string; rpcClient: McpRpcClient }
  | { ok: false; status: 401 | 403 | 503; error: string };

export interface ChatImageAuthDeps {
  verifyJwt?: (token: string) => Promise<ChatImageAuthResult>;
}

async function defaultVerifyJwt(token: string): Promise<ChatImageAuthResult> {
  let userSupabase: ReturnType<typeof createUserScopedSupabaseClient>;
  try {
    userSupabase = createUserScopedSupabaseClient(token);
  } catch {
    return { ok: false, status: 503, error: "Supabase authentication is not configured." };
  }

  const { data, error } = await userSupabase.auth.getUser(token);
  const userId = data?.user?.id ?? null;
  if (error || !canAnalyze(userId)) {
    return { ok: false, status: 401, error: "Authentication required. Please sign in again." };
  }

  const rpcClient = asMcpRpcClient(userSupabase);
  const statusRes = await rpcClient.rpc("mcp_my_account_status");
  if (statusRes.error || !statusRes.data || typeof statusRes.data !== "object") {
    return { ok: false, status: 503, error: "Account verification temporarily unavailable." };
  }

  const record = statusRes.data as Record<string, unknown>;
  if (typeof record.user_id === "string" && record.user_id !== userId) {
    return { ok: false, status: 401, error: "Session mismatch." };
  }
  if (record.suspended === true) {
    return { ok: false, status: 403, error: "Account suspended." };
  }

  return {
    ok: true,
    userId,
    unlimited: record.unlimited === true,
    accessToken: token,
    rpcClient,
  };
}

export async function authenticateChatImageRequest(
  request: Request,
  deps?: ChatImageAuthDeps,
): Promise<ChatImageAuthResult> {
  const token = extractBearerJwt(request.headers.get("authorization"));
  if (!token) {
    return { ok: false, status: 401, error: "Authentication required." };
  }
  return deps?.verifyJwt ? deps.verifyJwt(token) : defaultVerifyJwt(token);
}

export type ChatImageRateLimitOutcome =
  | { ok: true; remaining: number }
  | { ok: false; status: 429 | 503; error: string; retryAfterSeconds?: number };

export async function checkDbBackedChatImageRateLimit(
  rpcClient: McpRpcClient,
): Promise<ChatImageRateLimitOutcome> {
  // Server-controlled limit & window live inside `public.check_chat_image_rate_limit()`.
  // Never pass caller-supplied limit parameters over RPC.
  const res = await rpcClient.rpc("check_chat_image_rate_limit");
  if (res.error || !res.data || typeof res.data !== "object") {
    return { ok: false, status: 503, error: "Rate limit check unavailable." };
  }

  const row = res.data as Record<string, unknown>;
  const serverLimit =
    typeof row.limit === "number" && Number.isFinite(row.limit) && row.limit > 0
      ? Math.floor(row.limit)
      : CHAT_IMAGE_RATE_LIMIT_MAX;

  if (row.allowed !== true) {
    const retryAfter =
      typeof row.retry_after_seconds === "number" && row.retry_after_seconds > 0
        ? row.retry_after_seconds
        : CHAT_IMAGE_RATE_LIMIT_WINDOW_SECONDS;
    return {
      ok: false,
      status: 429,
      error: `Image forensics rate limit exceeded (${serverLimit} requests/hour).`,
      retryAfterSeconds: retryAfter,
    };
  }

  return {
    ok: true,
    remaining: typeof row.remaining === "number" ? row.remaining : 0,
  };
}

export interface ChatBillingClient {
  reserveImage: (
    accessToken: string,
    input: { job_id: string; width: number; height: number; bytes: number; confirmed_cost: number },
  ) => Promise<
    | { ok: true; cost: number; remaining: number; unlimited: boolean }
    | { ok: false; status: number; error: string; code?: string; credits?: number }
  >;
  finalizeImage: (
    accessToken: string,
    input: { job_id: string; outcome: "consume" | "refund"; receipt_id?: string },
  ) => Promise<
    | { ok: true; remaining: number; refunded?: boolean }
    | { ok: false; status: number; error: string }
  >;
  recordImageReport: (
    accessToken: string,
    input: {
      job_id: string;
      payload: ChatImageAnalysisPayload;
      receipt: ChatImageReceiptSummary | null;
    },
  ) => Promise<
    | { ok: true; report_id: string | null; receipt_id: string | null }
    | { ok: false; status: number; error: string }
  >;
}

export function createEdgeChatBillingClient(fetchFn: typeof fetch = fetch): ChatBillingClient {
  const invoke = async <T>(accessToken: string, payload: Record<string, unknown>) => {
    const { url, publishableKey } = getSupabasePublicConfig();
    const res = await fetchFn(`${url}/functions/v1/chat-billing`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        apikey: publishableKey,
        Authorization: `Bearer ${accessToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json().catch(() => ({}))) as T & {
      error?: string;
      code?: string;
      credits?: number;
    };
    return { status: res.status, data };
  };

  return {
    async reserveImage(accessToken, input) {
      const { status, data } = await invoke<{
        ok?: boolean;
        cost?: number;
        remaining?: number;
        unlimited?: boolean;
      }>(accessToken, {
        action: "task_image_reserve",
        ...input,
      });
      if (status !== 200 || !data.ok) {
        return {
          ok: false,
          status,
          error: data.error ?? "Could not reserve credits.",
          code: data.code,
          credits: data.credits,
        };
      }
      return {
        ok: true,
        cost: Number(data.cost ?? 0),
        remaining: Number(data.remaining ?? 0),
        unlimited: Boolean(data.unlimited),
      };
    },

    async finalizeImage(accessToken, input) {
      const { status, data } = await invoke<{
        ok?: boolean;
        remaining?: number;
        refunded?: boolean;
      }>(accessToken, {
        action: "task_image_finalize",
        ...input,
      });
      if (status !== 200 || !data.ok) {
        return { ok: false, status, error: data.error ?? "Could not finalize credits." };
      }
      return {
        ok: true,
        remaining: Number(data.remaining ?? 0),
        refunded: data.refunded,
      };
    },

    async recordImageReport(accessToken, { job_id, payload, receipt }) {
      const { status, data } = await invoke<{
        ok?: boolean;
        report_id?: string | null;
        receipt_id?: string | null;
      }>(accessToken, {
        action: "record_image_report",
        job_id,
        media_sha256: payload.media_sha256,
        authenticity_assessment: payload.authenticity_assessment,
        ai_generated_probability: payload.ai_generated_probability,
        human_probability: payload.human_probability,
        confidence: payload.confidence,
        format: payload.format,
        mime_type: payload.mime_type,
        width: payload.width,
        height: payload.height,
        bytes: payload.bytes,
        manipulation_indicators: payload.manipulation_indicators,
        model_info: payload.model_info,
        media_deleted_at: payload.media_deleted_at,
        receipt,
      });
      if (status !== 200 || !data.ok) {
        return { ok: false, status, error: data.error ?? "Could not save report." };
      }
      return {
        ok: true,
        report_id: data.report_id ?? null,
        receipt_id: data.receipt_id ?? null,
      };
    },
  };
}

export async function prevalidateChatImageForBilling(file: File): Promise<{
  width: number;
  height: number;
  bytes: number;
  quotedCredits: number;
  detail: string;
}> {
  if (file.size <= 0) {
    throw new ChatImageValidationError(400, "Empty image file.");
  }
  if (file.size > IMAGE_MAX_BYTES) {
    throw new ChatImageValidationError(
      413,
      `Image too large. Maximum size is ${IMAGE_MAX_MB} MB (JPEG, PNG, or WebP).`,
    );
  }
  const declaredMime = normalizeImageMimeType(file.type || "");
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

  const headerSlice = new Uint8Array(
    await file.slice(0, Math.min(file.size, 262_144)).arrayBuffer(),
  );
  const format = detectImageFormatFromBytes(headerSlice);
  if (!format) {
    throw new ChatImageValidationError(
      415,
      "Invalid or corrupted image header. Only genuine JPEG, PNG, or WebP files are accepted.",
    );
  }
  const expectedMime = FORMAT_TO_MIME[format];
  if (
    declaredMime &&
    declaredMime !== expectedMime &&
    !(declaredMime === "image/jpg" && expectedMime === "image/jpeg")
  ) {
    throw new ChatImageValidationError(
      415,
      `Uploaded file content (${expectedMime}) does not match declared MIME type (${declaredMime}).`,
    );
  }

  const dims = parseImageDimensions(headerSlice, format);
  if (!dims) {
    throw new ChatImageValidationError(422, "Could not read image dimensions from file header.");
  }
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

  const q = quote(DEFAULT_PRICING, {
    kind: "image",
    width: dims.width,
    height: dims.height,
    bytes: file.size,
  });
  if (!q.ok) {
    throw new ChatImageValidationError(422, q.detail);
  }

  return {
    width: dims.width,
    height: dims.height,
    bytes: file.size,
    quotedCredits: q.credits,
    detail: q.detail,
  };
}

export interface ProductionChatImageDeps {
  auth?: ChatImageAuthDeps;
  billing?: ChatBillingClient;
  forensics?: ChatImageForensicsDeps;
  signingSeed?: string;
}

export async function runProductionChatImagePipeline(
  input: {
    request: Request;
    file: File;
    jobId?: string | null;
    confirmedCost?: number | null;
  },
  deps?: ProductionChatImageDeps,
): Promise<Response> {
  // 1. Authenticate caller via Supabase Bearer JWT + suspension check.
  const authRes = await authenticateChatImageRequest(input.request, deps?.auth);
  if (!authRes.ok) {
    return new Response(JSON.stringify({ error: authRes.error }), {
      status: authRes.status,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 2. DB-backed sliding-window rate limiting with server-controlled bounds (no in-memory maps).
  const rl = await checkDbBackedChatImageRateLimit(authRes.rpcClient);
  if (!rl.ok) {
    return new Response(JSON.stringify({ error: rl.error }), {
      status: rl.status,
      headers: {
        "Content-Type": "application/json",
        ...(rl.retryAfterSeconds ? { "Retry-After": String(rl.retryAfterSeconds) } : {}),
      },
    });
  }

  // 3. Validate image format/size/dimensions/aspect ratio before touching credits.
  let meta: Awaited<ReturnType<typeof prevalidateChatImageForBilling>>;
  try {
    meta = await prevalidateChatImageForBilling(input.file);
  } catch (err) {
    if (err instanceof ChatImageValidationError) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: err.status,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ error: "Invalid image upload." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 4. Require explicit job_id (for idempotency) & confirmed_cost cap.
  const jobId = (input.jobId ?? "").trim();
  if (!UUID_RE.test(jobId)) {
    return new Response(JSON.stringify({ error: "Valid job_id UUID is required." }), {
      status: 400,
      headers: { "Content-Type": "application/json" },
    });
  }
  const confirmedCost = input.confirmedCost;
  if (!authRes.unlimited) {
    if (confirmedCost === null || confirmedCost === undefined || !Number.isFinite(confirmedCost)) {
      return new Response(
        JSON.stringify({
          error: `Please confirm credit cost (${meta.quotedCredits} credits) before upload.`,
          code: "PRICE_CONFIRMATION_REQUIRED",
          credits: meta.quotedCredits,
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      );
    }
    if (confirmedCost < meta.quotedCredits) {
      return new Response(
        JSON.stringify({
          error: `Image analysis costs ${meta.quotedCredits} credits, above confirmed cost.`,
          code: "PRICE_CHANGED",
          credits: meta.quotedCredits,
        }),
        { status: 409, headers: { "Content-Type": "application/json" } },
      );
    }
  }

  const billing = deps?.billing ?? createEdgeChatBillingClient();

  // 5. Reserve credits atomically on Lovable Cloud before inference.
  const reserveRes = await billing.reserveImage(authRes.accessToken, {
    job_id: jobId,
    width: meta.width,
    height: meta.height,
    bytes: meta.bytes,
    confirmed_cost:
      confirmedCost !== null && confirmedCost !== undefined && Number.isFinite(confirmedCost)
        ? Math.floor(confirmedCost)
        : 0,
  });
  if (!reserveRes.ok) {
    return new Response(
      JSON.stringify({
        error: reserveRes.error,
        ...(reserveRes.code ? { code: reserveRes.code } : {}),
        ...(reserveRes.credits !== undefined ? { credits: reserveRes.credits } : {}),
      }),
      { status: reserveRes.status, headers: { "Content-Type": "application/json" } },
    );
  }

  const safeRefund = async () => {
    try {
      await billing.finalizeImage(authRes.accessToken, {
        job_id: jobId,
        outcome: "refund",
      });
    } catch {
      console.error("[chat-image] Failed to refund unconsumed reservation");
    }
  };

  // 6. Run in-memory process-and-delete image analysis.
  let payload: ChatImageAnalysisPayload;
  try {
    payload = await analyzeChatImageInMemory({ file: input.file }, deps?.forensics);
  } catch (err) {
    await safeRefund();
    if (err instanceof ChatImageValidationError) {
      return new Response(JSON.stringify({ error: err.message }), {
        status: err.status,
        headers: { "Content-Type": "application/json" },
      });
    }
    return new Response(JSON.stringify({ error: "Image forensics analysis failed." }), {
      status: 502,
      headers: { "Content-Type": "application/json" },
    });
  }

  // 7. Never charge or sign a receipt when model inference failed or returned INCONCLUSIVE.
  if (
    payload.authenticity_assessment === "INCONCLUSIVE" ||
    payload.model_info.inference_status !== "completed"
  ) {
    const fin = await billing.finalizeImage(authRes.accessToken, {
      job_id: jobId,
      outcome: "refund",
    });
    return new Response(
      JSON.stringify({
        kind: "image_analysis",
        ...payload,
        persisted_to_db: false,
        receipt: null,
        credits_remaining: fin.ok ? fin.remaining : reserveRes.remaining,
        credit_preview: {
          mode: "live_enforced",
          estimated_credits: reserveRes.cost,
          detail: meta.detail,
          real_credits_deducted: 0,
        },
      }),
      { status: 200, headers: { "Content-Type": "application/json" } },
    );
  }

  // 8. Sign Ed25519 verification receipt (metadata + SHA-256 only; never stores raw image bytes).
  const receipt = await signImageVerificationReceipt({
    mediaSha256: payload.media_sha256,
    assessment: payload.authenticity_assessment,
    aiProbability: payload.ai_generated_probability,
    modelVersion: payload.model_info.model_id,
    analyzedAt: payload.media_deleted_at,
    seed: deps?.signingSeed,
  });

  // 9. Persist metadata-only report + signed receipt, then consume reservation.
  const persisted = await billing.recordImageReport(authRes.accessToken, {
    job_id: jobId,
    payload,
    receipt,
  });
  if (!persisted.ok) {
    await safeRefund();
    return new Response(JSON.stringify({ error: "Could not record verification report." }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  const consumed = await billing.finalizeImage(authRes.accessToken, {
    job_id: jobId,
    outcome: "consume",
    ...(persisted.receipt_id ? { receipt_id: persisted.receipt_id } : {}),
  });
  if (!consumed.ok) {
    await safeRefund();
    return new Response(JSON.stringify({ error: "Could not finalize credit charge." }), {
      status: 503,
      headers: { "Content-Type": "application/json" },
    });
  }

  return new Response(
    JSON.stringify({
      kind: "image_analysis",
      ...payload,
      persisted_to_db: true,
      report_id: persisted.report_id,
      receipt,
      credits_remaining: consumed.remaining,
      credit_preview: {
        mode: "live_enforced",
        estimated_credits: reserveRes.cost,
        detail: meta.detail,
        real_credits_deducted: reserveRes.unlimited ? 0 : reserveRes.cost,
      },
    }),
    { status: 200, headers: { "Content-Type": "application/json" } },
  );
}
