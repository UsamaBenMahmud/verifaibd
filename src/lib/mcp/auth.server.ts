import { canAnalyze } from "@/lib/analysisAccess";
import { sha256Hex } from "@/lib/receiptCrypto";
import {
  callMcpEdgeBridge,
  createEdgeBridgeMcpDeps,
  createUserScopedMcpDeps,
  type EdgeBridgeCallOptions,
} from "./services.server";
import {
  asMcpRpcClient,
  createUserScopedSupabaseClient,
  type McpRpcClient,
} from "./supabaseConfig.server";
import type { McpAuthContext, VerifAiMcpDeps } from "./types";

export type McpAuthErrorStatus = 401 | 403 | 429 | 503;

export type McpAuthResult =
  { ok: true; context: McpAuthContext } | { ok: false; status: McpAuthErrorStatus; error: string };

export type McpAuthWithDepsResult =
  | { ok: true; context: McpAuthContext; mcpDeps?: VerifAiMcpDeps }
  | { ok: false; status: McpAuthErrorStatus; error: string };

export interface McpAuthDeps {
  /** Legacy test-friendly hook: resolves userId for a Bearer JWT. */
  getUserByJwt?: (token: string) => Promise<string | null>;
  /** Legacy test-friendly hook: looks up a SHA-256 hashed API key. */
  lookupApiKey?: (
    keyHash: string,
  ) => Promise<{ id: string; user_id: string | null; revoked_at: string | null } | null>;
  /** Legacy test-friendly hook: checks whether userId is suspended. */
  isSuspended?: (userId: string) => Promise<boolean>;
  /** Request-scoped JWT verifier returning userId, suspension status, and RPC client. */
  verifyJwtRequest?: (
    token: string,
  ) => Promise<
    | { ok: true; userId: string; suspended: boolean; rpcClient: McpRpcClient }
    | { ok: false; status: McpAuthErrorStatus; error: string }
  >;
  /** External API-key verifier (defaults to Lovable Cloud `mcp-bridge` Edge Function). */
  verifyApiKeyRequest?: (
    apiKey: string,
  ) => Promise<
    | { ok: true; userId: string; apiKeyId: string }
    | { ok: false; status: McpAuthErrorStatus; error: string }
  >;
  edgeBridgeOpts?: EdgeBridgeCallOptions;
}

async function defaultVerifyJwtRequest(
  token: string,
): Promise<
  | { ok: true; userId: string; suspended: boolean; rpcClient: McpRpcClient }
  | { ok: false; status: McpAuthErrorStatus; error: string }
> {
  const userSupabase = createUserScopedSupabaseClient(token);
  const { data, error } = await userSupabase.auth.getUser(token);
  const userId = data?.user?.id ?? null;
  if (error || !canAnalyze(userId)) {
    return { ok: false, status: 401, error: "Invalid or expired session token." };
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

  return {
    ok: true,
    userId,
    suspended: record.suspended === true,
    rpcClient,
  };
}

async function defaultVerifyApiKeyRequest(
  apiKey: string,
  opts?: EdgeBridgeCallOptions,
): Promise<
  | { ok: true; userId: string; apiKeyId: string }
  | { ok: false; status: McpAuthErrorStatus; error: string }
> {
  const res = await callMcpEdgeBridge<{
    ok?: boolean;
    user_id?: string;
    api_key_id?: string;
  }>(apiKey, { action: "auth_check" }, opts);

  if (res.status === 401 || res.status === 403 || res.status === 429) {
    return { ok: false, status: res.status, error: res.error ?? "Authentication failed." };
  }
  if (
    res.status !== 200 ||
    !res.data?.ok ||
    !canAnalyze(res.data.user_id ?? null) ||
    !res.data.api_key_id
  ) {
    return { ok: false, status: 503, error: "Authentication service temporarily unavailable." };
  }

  return {
    ok: true,
    userId: res.data.user_id as string,
    apiKeyId: res.data.api_key_id,
  };
}

/**
 * Authenticates an MCP request using either a VerifAI live API key (`x-api-key`)
 * via Lovable Cloud's `mcp-bridge` Edge Function or a Supabase user JWT
 * (`Authorization: Bearer <token>`) via a request-scoped publishable-key client.
 * Never depends on a local SUPABASE_SERVICE_ROLE_KEY.
 */
export async function authenticateMcpRequestWithDeps(
  request: Request,
  deps?: McpAuthDeps,
): Promise<McpAuthWithDepsResult> {
  const apiKey = (request.headers.get("x-api-key") ?? "").trim();
  const authorization = (request.headers.get("authorization") ?? "").trim();

  if (!apiKey && !authorization) {
    return {
      ok: false,
      status: 401,
      error: "Authentication required. Provide Authorization: Bearer <jwt> or x-api-key.",
    };
  }

  if (apiKey) {
    if (apiKey.length > 100) {
      return { ok: false, status: 401, error: "Invalid API key." };
    }
    if (apiKey.startsWith("vfai_test_")) {
      return {
        ok: false,
        status: 401,
        error: "Sandbox API keys are retired. Sign in and use a live API key.",
      };
    }
    if (!apiKey.startsWith("vfai_live_")) {
      return { ok: false, status: 401, error: "Invalid API key." };
    }

    if (deps?.lookupApiKey) {
      const hash = await sha256Hex(new TextEncoder().encode(apiKey));
      const keyRecord = await deps.lookupApiKey(hash);
      if (!keyRecord || keyRecord.revoked_at || !canAnalyze(keyRecord.user_id)) {
        return { ok: false, status: 401, error: "Invalid or revoked API key." };
      }
      if (deps.isSuspended && (await deps.isSuspended(keyRecord.user_id))) {
        return { ok: false, status: 403, error: "Account suspended." };
      }
      return {
        ok: true,
        context: {
          userId: keyRecord.user_id,
          authType: "api_key",
          apiKeyId: keyRecord.id,
        },
        mcpDeps: createEdgeBridgeMcpDeps(apiKey, deps.edgeBridgeOpts),
      };
    }

    const verified = deps?.verifyApiKeyRequest
      ? await deps.verifyApiKeyRequest(apiKey)
      : await defaultVerifyApiKeyRequest(apiKey, deps?.edgeBridgeOpts);

    if (!verified.ok) {
      return verified;
    }

    return {
      ok: true,
      context: {
        userId: verified.userId,
        authType: "api_key",
        apiKeyId: verified.apiKeyId,
      },
      mcpDeps: createEdgeBridgeMcpDeps(apiKey, deps?.edgeBridgeOpts),
    };
  }

  const token = /^Bearer\s+(.+)$/i.exec(authorization)?.[1]?.trim();
  if (!token) {
    return { ok: false, status: 401, error: "Invalid Authorization header." };
  }

  if (deps?.getUserByJwt) {
    const userId = await deps.getUserByJwt(token);
    if (!canAnalyze(userId)) {
      return { ok: false, status: 401, error: "Invalid or expired session token." };
    }
    if (deps.isSuspended && (await deps.isSuspended(userId))) {
      return { ok: false, status: 403, error: "Account suspended." };
    }
    return {
      ok: true,
      context: {
        userId,
        authType: "supabase_jwt",
        apiKeyId: null,
      },
    };
  }

  const verified = deps?.verifyJwtRequest
    ? await deps.verifyJwtRequest(token)
    : await defaultVerifyJwtRequest(token);

  if (!verified.ok) {
    return verified;
  }
  if (verified.suspended) {
    return { ok: false, status: 403, error: "Account suspended." };
  }

  return {
    ok: true,
    context: {
      userId: verified.userId,
      authType: "supabase_jwt",
      apiKeyId: null,
    },
    mcpDeps: createUserScopedMcpDeps(verified.rpcClient),
  };
}

export async function authenticateMcpRequest(
  request: Request,
  deps?: McpAuthDeps,
): Promise<McpAuthResult> {
  const res = await authenticateMcpRequestWithDeps(request, deps);
  if (!res.ok) return res;
  return { ok: true, context: res.context };
}
