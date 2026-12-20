import { UPLOAD_LIMIT_MESSAGE, WEB_MAX_BYTES, WEB_MAX_SECONDS } from "@/lib/apiLimits";
import { UNLIMITED_BALANCE } from "@/lib/credits";
import { HF_MODEL, HF_SPACE_BASE } from "@/lib/pipeline.server";
import { DEFAULT_PRICING, quote, type PricingRules } from "@/lib/pricingEngine";
import { getSupabasePublicConfig, type McpRpcClient } from "./supabaseConfig.server";
import type {
  McpCreditBalance,
  McpCreditBreakdownItem,
  McpModelStatus,
  McpQuoteResult,
  McpReceiptRecord,
  McpVideoQuoteInput,
  VerifAiMcpDeps,
} from "./types";

const SAFE_RECEIPT_KEYS = [
  "id",
  "media_sha256",
  "verdict",
  "score",
  "model_version",
  "created_at",
  "analyzed_at",
  "media_deleted_at",
  "signed_at",
  "source",
  "report",
  "signature",
  "key_id",
  "signed_payload",
] as const;

export function pickSafeReceiptRecord(raw: unknown): McpReceiptRecord | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  if (typeof src.id !== "string" || typeof src.media_sha256 !== "string") return null;

  const clean: Record<string, unknown> = {};
  for (const key of SAFE_RECEIPT_KEYS) {
    clean[key] = key in src ? src[key] : null;
  }
  return clean as unknown as McpReceiptRecord;
}

function normalizeCreditBalance(raw: unknown): McpCreditBalance {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Invalid credit summary response.");
  }
  const obj = raw as Record<string, unknown>;
  const unlimited = obj.unlimited === true;
  if (unlimited) {
    return { unlimited: true, balance: UNLIMITED_BALANCE, breakdown: [] };
  }
  const balance = Math.max(0, Number(obj.balance ?? 0));
  const rawBreakdown = Array.isArray(obj.breakdown) ? obj.breakdown : [];
  const breakdown: McpCreditBreakdownItem[] = rawBreakdown
    .filter((item): item is Record<string, unknown> => !!item && typeof item === "object")
    .map((item) => ({
      source: String(item.source ?? "unknown"),
      remaining: Math.max(0, Number(item.remaining ?? 0)),
      next_expiry: typeof item.next_expiry === "string" ? item.next_expiry : null,
    }));
  return { unlimited: false, balance, breakdown };
}

function mergePricingRules(raw: unknown): PricingRules {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return DEFAULT_PRICING;
  }
  return { ...DEFAULT_PRICING, ...(raw as Partial<PricingRules>) };
}

function computeVideoQuote(
  input: McpVideoQuoteInput,
  rules: PricingRules,
  bal: McpCreditBalance,
): McpQuoteResult {
  const limits = { max_bytes: WEB_MAX_BYTES, max_seconds: WEB_MAX_SECONDS };
  const bytes = input.bytes ?? 1;
  if (input.seconds > WEB_MAX_SECONDS || bytes > WEB_MAX_BYTES) {
    return {
      ok: false,
      error: "LIMIT_EXCEEDED",
      detail: UPLOAD_LIMIT_MESSAGE.en,
      limits,
    };
  }
  const q = quote(rules, {
    kind: "video",
    width: input.width,
    height: input.height,
    seconds: input.seconds,
    bytes,
  });
  if (!q.ok) {
    return { ok: false, error: q.error, detail: q.detail, limits };
  }
  return {
    ok: true,
    credits: q.credits,
    detail: q.detail,
    limits,
    current_balance: bal.balance,
    unlimited: bal.unlimited,
    sufficient_credits: bal.unlimited || bal.balance >= q.credits,
  };
}

export async function checkModelStatusLive(): Promise<McpModelStatus> {
  let status: "online" | "waking" | "offline" = "offline";
  try {
    const res = await fetch(`${HF_SPACE_BASE}/gradio_api/info`, {
      signal: AbortSignal.timeout(8000),
    });
    if (res.ok) status = "online";
    else if (res.status === 502 || res.status === 503 || res.status === 504) status = "waking";
  } catch (e) {
    status = e instanceof Error && e.name === "TimeoutError" ? "waking" : "offline";
  }
  return {
    status,
    model: HF_MODEL,
    space_url: HF_SPACE_BASE,
    checked_at: new Date().toISOString(),
  };
}

/**
 * Request-scoped MCP service implementation for JWT-authenticated callers
 * (both `/api/mcp` and internal `/api/chat`). Uses `auth.uid()`-locked RPCs
 * with the caller's own Supabase JWT and publishable key only.
 */
export function createUserScopedMcpDeps(rpcClient: McpRpcClient): VerifAiMcpDeps {
  const getCreditBalance = async (_userId: string): Promise<McpCreditBalance> => {
    const { data, error } = await rpcClient.rpc("mcp_my_credit_summary");
    if (error) {
      throw new Error("Could not load credit summary.");
    }
    return normalizeCreditBalance(data);
  };

  const quoteVideoAnalysis = async (
    userId: string,
    input: McpVideoQuoteInput,
  ): Promise<McpQuoteResult> => {
    const limits = { max_bytes: WEB_MAX_BYTES, max_seconds: WEB_MAX_SECONDS };
    const bytes = input.bytes ?? 1;
    if (input.seconds > WEB_MAX_SECONDS || bytes > WEB_MAX_BYTES) {
      return {
        ok: false,
        error: "LIMIT_EXCEEDED",
        detail: UPLOAD_LIMIT_MESSAGE.en,
        limits,
      };
    }
    const [rulesRes, bal] = await Promise.all([
      rpcClient.rpc("mcp_get_approved_pricing_rules"),
      getCreditBalance(userId),
    ]);
    if (rulesRes.error) {
      throw new Error("Could not load pricing rules.");
    }
    const rules = mergePricingRules(rulesRes.data);
    return computeVideoQuote(input, rules, bal);
  };

  const getVerificationReceipt = async (
    _userId: string,
    receiptId: string,
  ): Promise<McpReceiptRecord | null> => {
    const { data, error } = await rpcClient.rpc("mcp_get_my_receipt", {
      _receipt_id: receiptId,
    });
    if (error) {
      throw new Error("Could not load verification receipt.");
    }
    return pickSafeReceiptRecord(data);
  };

  return {
    checkModelStatus: checkModelStatusLive,
    getCreditBalance,
    quoteVideoAnalysis,
    getVerificationReceipt,
  };
}

export type EdgeBridgeCallOptions = {
  edgeBaseUrl?: string;
  publishableKey?: string;
  fetchFn?: typeof fetch;
};

export async function callMcpEdgeBridge<T>(
  apiKey: string,
  body: Record<string, unknown>,
  opts?: EdgeBridgeCallOptions,
): Promise<{ status: number; data: T | null; error?: string }> {
  const cfg =
    opts?.edgeBaseUrl && opts?.publishableKey
      ? { url: opts.edgeBaseUrl.replace(/\/+$/, ""), publishableKey: opts.publishableKey }
      : getSupabasePublicConfig();
  const fetchImpl = opts?.fetchFn ?? fetch;

  const res = await fetchImpl(`${cfg.url}/functions/v1/mcp-bridge`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: cfg.publishableKey,
      "x-api-key": apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10_000),
  });

  const parsed = (await res.json().catch(() => null)) as Record<string, unknown> | null;
  if (!res.ok) {
    const msg = typeof parsed?.error === "string" ? parsed.error : "MCP bridge request failed.";
    return { status: res.status, data: null, error: msg };
  }
  return { status: res.status, data: parsed as T };
}

/**
 * Request-scoped MCP service implementation for external `x-api-key` callers.
 * Delegates privileged API-key-scoped reads to Lovable Cloud's `mcp-bridge`
 * Edge Function so `SUPABASE_SERVICE_ROLE_KEY` never leaves Lovable Cloud.
 */
export function createEdgeBridgeMcpDeps(
  apiKey: string,
  opts?: EdgeBridgeCallOptions,
): VerifAiMcpDeps {
  const getCreditBalance = async (_userId: string): Promise<McpCreditBalance> => {
    const res = await callMcpEdgeBridge<unknown>(apiKey, { action: "credit_balance" }, opts);
    if (res.status !== 200 || !res.data) {
      throw new Error(res.error ?? "Could not load credit summary.");
    }
    return normalizeCreditBalance(res.data);
  };

  const quoteVideoAnalysis = async (
    _userId: string,
    input: McpVideoQuoteInput,
  ): Promise<McpQuoteResult> => {
    const limits = { max_bytes: WEB_MAX_BYTES, max_seconds: WEB_MAX_SECONDS };
    const bytes = input.bytes ?? 1;
    if (input.seconds > WEB_MAX_SECONDS || bytes > WEB_MAX_BYTES) {
      return {
        ok: false,
        error: "LIMIT_EXCEEDED",
        detail: UPLOAD_LIMIT_MESSAGE.en,
        limits,
      };
    }
    const res = await callMcpEdgeBridge<{
      pricing_rules?: unknown;
      credit_summary?: unknown;
    }>(apiKey, { action: "quote_context" }, opts);
    if (res.status !== 200 || !res.data) {
      throw new Error(res.error ?? "Could not load quote context.");
    }
    const rules = mergePricingRules(res.data.pricing_rules);
    const bal = normalizeCreditBalance(res.data.credit_summary);
    return computeVideoQuote(input, rules, bal);
  };

  const getVerificationReceipt = async (
    _userId: string,
    receiptId: string,
  ): Promise<McpReceiptRecord | null> => {
    const res = await callMcpEdgeBridge<{ receipt?: unknown }>(
      apiKey,
      { action: "get_receipt", receipt_id: receiptId },
      opts,
    );
    if (res.status === 404) return null;
    if (res.status !== 200 || !res.data) {
      throw new Error(res.error ?? "Could not load verification receipt.");
    }
    return pickSafeReceiptRecord(res.data.receipt);
  };

  return {
    checkModelStatus: checkModelStatusLive,
    getCreditBalance,
    quoteVideoAnalysis,
    getVerificationReceipt,
  };
}
