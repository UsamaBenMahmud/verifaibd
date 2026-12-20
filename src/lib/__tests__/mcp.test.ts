import fs from "node:fs";
import path from "node:path";
import { describe, it, expect } from "vitest";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { z } from "zod";
import { authenticateMcpRequest, type McpAuthDeps } from "../mcp/auth.server";
import { createVerifAiMcpServer } from "../mcp/server";
import { createMcpHttpHandler } from "../mcp/http.server";
import { createEdgeBridgeMcpDeps, createUserScopedMcpDeps } from "../mcp/services.server";
import type { McpRpcClient } from "../mcp/supabaseConfig.server";
import type { McpAuthContext, McpReceiptRecord, VerifAiMcpDeps } from "../mcp/types";
import { sha256Hex } from "../receiptCrypto";
import { quote, DEFAULT_PRICING } from "../pricingEngine";
import { UPLOAD_LIMIT_MESSAGE, WEB_MAX_BYTES, WEB_MAX_SECONDS } from "../apiLimits";
import {
  createSlidingWindowLimiter,
  pickSafeReceipt,
  resolveSupabaseServiceKey,
  validateApiKeyHeader,
  validateBridgePayload,
} from "../../../supabase/functions/mcp-bridge/security";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const RECEIPT_A = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const RECEIPT_B = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";

function makeReceipts(): Array<McpReceiptRecord & { user_id: string }> {
  return [
    {
      id: RECEIPT_A,
      user_id: USER_A,
      media_sha256: "sha-a",
      verdict: "LIKELY_REAL",
      score: 0.18,
      model_version: "aahsann/verifai-deepfake-detector",
      created_at: "2026-12-14T00:00:00Z",
      analyzed_at: "2026-12-14T00:00:01Z",
      media_deleted_at: "2026-12-14T00:00:01Z",
      signed_at: "2026-12-14T00:00:02Z",
      source: "web",
      report: { verdict: "real", score: 0.18, model_version: "aahsann/verifai-deepfake-detector" },
      signature: "sig-a",
      key_id: "vfai-ed25519-test",
      signed_payload: "payload-a",
    },
    {
      id: RECEIPT_B,
      user_id: USER_B,
      media_sha256: "sha-b",
      verdict: "LIKELY_FAKE",
      score: 0.91,
      model_version: "aahsann/verifai-deepfake-detector",
      created_at: "2026-12-14T00:05:00Z",
      analyzed_at: "2026-12-14T00:05:01Z",
      media_deleted_at: "2026-12-14T00:05:01Z",
      signed_at: "2026-12-14T00:05:02Z",
      source: "api",
      report: { verdict: "fake", score: 0.91, model_version: "aahsann/verifai-deepfake-detector" },
      signature: "sig-b",
      key_id: "vfai-ed25519-test",
      signed_payload: "payload-b",
    },
  ];
}

function makeFakeMcpDeps(balances: Record<string, number>): VerifAiMcpDeps {
  const receipts = makeReceipts();
  return {
    checkModelStatus: async () => ({
      status: "online",
      model: "aahsann/verifai-deepfake-detector",
      space_url: "https://aahsann-verifai-deepfake-detector.hf.space",
      checked_at: "2026-12-14T01:00:00Z",
    }),
    getCreditBalance: async (userId: string) => ({
      unlimited: false,
      balance: balances[userId] ?? 0,
      breakdown: [{ source: "purchased", remaining: balances[userId] ?? 0, next_expiry: null }],
    }),
    quoteVideoAnalysis: async (userId: string, input) => {
      const limits = { max_bytes: WEB_MAX_BYTES, max_seconds: WEB_MAX_SECONDS };
      const bytes = input.bytes ?? 1;
      if (input.seconds > WEB_MAX_SECONDS || bytes > WEB_MAX_BYTES) {
        return { ok: false, error: "LIMIT_EXCEEDED", detail: UPLOAD_LIMIT_MESSAGE.en, limits };
      }
      const q = quote(DEFAULT_PRICING, {
        kind: "video",
        width: input.width,
        height: input.height,
        seconds: input.seconds,
        bytes,
      });
      if (!q.ok) {
        return { ok: false, error: q.error, detail: q.detail, limits };
      }
      const balance = balances[userId] ?? 0;
      return {
        ok: true,
        credits: q.credits,
        detail: q.detail,
        limits,
        current_balance: balance,
        unlimited: false,
        sufficient_credits: balance >= q.credits,
      };
    },
    getVerificationReceipt: async (userId: string, receiptId: string) => {
      const row = receipts.find((r) => r.id === receiptId && r.user_id === userId);
      if (!row) return null;
      const { user_id: _ignored, ...safeReceipt } = row;
      return safeReceipt;
    },
  };
}

async function connectInMemoryClient(ctx: McpAuthContext, deps: VerifAiMcpDeps) {
  const server = createVerifAiMcpServer(ctx, deps);
  const client = new Client({ name: "test-client", version: "1.0.0" });
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await Promise.all([server.connect(serverTransport), client.connect(clientTransport)]);
  return {
    client,
    close: async () => {
      await Promise.allSettled([client.close(), server.close()]);
    },
  };
}

function parseTextJson(res: Awaited<ReturnType<Client["callTool"]>>) {
  const first = (res.content as Array<{ type: string; text?: string }>)[0];
  return JSON.parse(first.text ?? "{}");
}

describe("MCP authentication", () => {
  const LIVE_KEY = "vfai_live_test_secret_key_123456";
  const REVOKED_KEY = "vfai_live_revoked_key_123456";

  async function makeAuthDeps(opts?: { suspendedUsers?: string[] }): Promise<McpAuthDeps> {
    const liveHash = await sha256Hex(new TextEncoder().encode(LIVE_KEY));
    const revokedHash = await sha256Hex(new TextEncoder().encode(REVOKED_KEY));
    const suspended = new Set(opts?.suspendedUsers ?? []);
    return {
      getUserByJwt: async (token) => (token === "valid-jwt-user-a" ? USER_A : null),
      lookupApiKey: async (hash) => {
        if (hash === liveHash) return { id: "key-1", user_id: USER_A, revoked_at: null };
        if (hash === revokedHash)
          return { id: "key-2", user_id: USER_A, revoked_at: "2026-12-01T00:00:00Z" };
        return null;
      },
      isSuspended: async (uid) => suspended.has(uid),
    };
  }

  it("rejects unauthenticated requests", async () => {
    const deps = await makeAuthDeps();
    const res = await authenticateMcpRequest(new Request("https://verifai.test/api/mcp"), deps);
    expect(res).toMatchObject({ ok: false, status: 401 });
  });

  it("rejects retired sandbox keys", async () => {
    const deps = await makeAuthDeps();
    const res = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { "x-api-key": "vfai_test_legacy_sandbox" },
      }),
      deps,
    );
    expect(res).toMatchObject({ ok: false, status: 401 });
  });

  it("rejects revoked or unknown API keys", async () => {
    const deps = await makeAuthDeps();
    const revoked = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", { headers: { "x-api-key": REVOKED_KEY } }),
      deps,
    );
    const unknown = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { "x-api-key": "vfai_live_unknown" },
      }),
      deps,
    );
    expect(revoked).toMatchObject({ ok: false, status: 401 });
    expect(unknown).toMatchObject({ ok: false, status: 401 });
  });

  it("rejects invalid Supabase JWTs", async () => {
    const deps = await makeAuthDeps();
    const badBearer = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { Authorization: "Bearer expired-token" },
      }),
      deps,
    );
    const malformed = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { Authorization: "Basic dXNlcjpwYXNz" },
      }),
      deps,
    );
    expect(badBearer).toMatchObject({ ok: false, status: 401 });
    expect(malformed).toMatchObject({ ok: false, status: 401 });
  });

  it("rejects suspended accounts with 403", async () => {
    const deps = await makeAuthDeps({ suspendedUsers: [USER_A] });
    const res = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { Authorization: "Bearer valid-jwt-user-a" },
      }),
      deps,
    );
    expect(res).toMatchObject({ ok: false, status: 403 });
  });

  it("authenticates valid Supabase JWT and live API key on server", async () => {
    const deps = await makeAuthDeps();
    const jwtRes = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { Authorization: "Bearer valid-jwt-user-a" },
      }),
      deps,
    );
    expect(jwtRes).toEqual({
      ok: true,
      context: { userId: USER_A, authType: "supabase_jwt", apiKeyId: null },
    });

    const keyRes = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", { headers: { "x-api-key": LIVE_KEY } }),
      deps,
    );
    expect(keyRes).toEqual({
      ok: true,
      context: { userId: USER_A, authType: "api_key", apiKeyId: "key-1" },
    });
  });

  it("blocks unauthenticated HTTP calls and serves stateless MCP HTTP when authenticated", async () => {
    const authDeps = await makeAuthDeps();
    const mcpDeps = makeFakeMcpDeps({ [USER_A]: 12, [USER_B]: 3 });
    const http = createMcpHttpHandler({ authDeps, mcpDeps });

    const unauthPost = await http.post(
      new Request("https://verifai.test/api/mcp", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
      }),
    );
    expect(unauthPost.status).toBe(401);

    const unauthGet = await http.rejectStateless(
      new Request("https://verifai.test/api/mcp", { method: "GET" }),
    );
    expect(unauthGet.status).toBe(401);

    const authGet = await http.rejectStateless(
      new Request("https://verifai.test/api/mcp", {
        method: "GET",
        headers: { Authorization: "Bearer valid-jwt-user-a" },
      }),
    );
    expect(authGet.status).toBe(405);

    const authList = await http.post(
      new Request("https://verifai.test/api/mcp", {
        method: "POST",
        headers: {
          Authorization: "Bearer valid-jwt-user-a",
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
      }),
    );
    expect(authList.status).toBe(200);
    const listBody = (await authList.json()) as { result: { tools: Array<{ name: string }> } };
    expect(listBody.result.tools.map((t) => t.name).sort()).toEqual([
      "check_model_status",
      "get_credit_balance",
      "get_verification_receipt",
      "quote_video_analysis",
    ]);

    const authCall = await http.post(
      new Request("https://verifai.test/api/mcp", {
        method: "POST",
        headers: {
          "x-api-key": LIVE_KEY,
          "Content-Type": "application/json",
          Accept: "application/json, text/event-stream",
        },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 3,
          method: "tools/call",
          params: { name: "get_credit_balance", arguments: {} },
        }),
      }),
    );
    expect(authCall.status).toBe(200);
    const callBody = (await authCall.json()) as {
      result: { content: Array<{ type: string; text: string }> };
    };
    expect(JSON.parse(callBody.result.content[0].text)).toMatchObject({
      unlimited: false,
      balance: 12,
    });
  });
});

describe("MCP tools: receipt isolation, credits, quotes, and status", () => {
  it("denies cross-user receipt access and allows owner access", async () => {
    const deps = makeFakeMcpDeps({ [USER_A]: 5, [USER_B]: 9 });
    const { client, close } = await connectInMemoryClient(
      { userId: USER_A, authType: "supabase_jwt", apiKeyId: null },
      deps,
    );

    try {
      const own = await client.callTool({
        name: "get_verification_receipt",
        arguments: { receipt_id: RECEIPT_A },
      });
      expect(own.isError).toBeFalsy();
      expect(parseTextJson(own)).toMatchObject({
        id: RECEIPT_A,
        verdict: "LIKELY_REAL",
        media_sha256: "sha-a",
      });

      const otherUser = await client.callTool({
        name: "get_verification_receipt",
        arguments: { receipt_id: RECEIPT_B },
      });
      expect(otherUser.isError).toBe(true);
      expect(parseTextJson(otherUser)).toEqual({
        error: "NOT_FOUND",
        message: "Receipt not found or access denied.",
      });
    } finally {
      await close();
    }
  });

  it("never exposes userId parameter or allows LLM-supplied userId overrides", async () => {
    const deps = makeFakeMcpDeps({ [USER_A]: 4, [USER_B]: 99 });
    const { client, close } = await connectInMemoryClient(
      { userId: USER_A, authType: "supabase_jwt", apiKeyId: null },
      deps,
    );

    try {
      const listed = await client.listTools();
      for (const tool of listed.tools) {
        const props = Object.keys(
          (tool.inputSchema as { properties?: Record<string, unknown> }).properties ?? {},
        );
        expect(props).not.toContain("userId");
        expect(props).not.toContain("user_id");
      }

      const injectedBal = await client.callTool({
        name: "get_credit_balance",
        arguments: { userId: USER_B },
      });
      expect(injectedBal.isError).toBe(true);

      const injectedReceipt = await client.callTool({
        name: "get_verification_receipt",
        arguments: { receipt_id: RECEIPT_B, userId: USER_B },
      });
      expect(injectedReceipt.isError).toBe(true);
    } finally {
      await close();
    }
  });

  it("returns authenticated user's credit balance and accurate video quotes", async () => {
    const deps = makeFakeMcpDeps({ [USER_A]: 3 });
    const { client, close } = await connectInMemoryClient(
      { userId: USER_A, authType: "supabase_jwt", apiKeyId: null },
      deps,
    );

    try {
      const balRes = await client.callTool({ name: "get_credit_balance", arguments: {} });
      expect(balRes.isError).toBeFalsy();
      expect(parseTextJson(balRes)).toMatchObject({ unlimited: false, balance: 3 });

      const affordable = await client.callTool({
        name: "quote_video_analysis",
        arguments: { width: 1280, height: 720, seconds: 8 },
      });
      expect(affordable.isError).toBeFalsy();
      expect(parseTextJson(affordable)).toMatchObject({
        ok: true,
        credits: 1,
        current_balance: 3,
        sufficient_credits: true,
      });

      const tooExpensive = await client.callTool({
        name: "quote_video_analysis",
        arguments: { width: 1920, height: 1080, seconds: 30 },
      });
      expect(tooExpensive.isError).toBeFalsy();
      expect(parseTextJson(tooExpensive)).toMatchObject({
        ok: true,
        credits: 6,
        current_balance: 3,
        sufficient_credits: false,
      });

      const overDuration = await client.callTool({
        name: "quote_video_analysis",
        arguments: { width: 1280, height: 720, seconds: 45 },
      });
      expect(overDuration.isError).toBe(true);
      expect(parseTextJson(overDuration)).toMatchObject({
        ok: false,
        error: "LIMIT_EXCEEDED",
      });

      const status = await client.callTool({ name: "check_model_status", arguments: {} });
      expect(status.isError).toBeFalsy();
      expect(parseTextJson(status)).toMatchObject({
        status: "online",
        model: "aahsann/verifai-deepfake-detector",
      });
    } finally {
      await close();
    }
  });

  it("supports reusable registerExtraTools hook for future internal chat tools", async () => {
    const deps = makeFakeMcpDeps({ [USER_A]: 5 });
    const server = createVerifAiMcpServer({ userId: USER_A, authType: "supabase_jwt" }, deps, {
      registerExtraTools: (srv, ctx) => {
        srv.registerTool("internal_ping", { inputSchema: z.object({}).strict() }, async () => ({
          content: [{ type: "text", text: ctx.userId }],
        }));
      },
    });
    const client = new Client({ name: "internal-chat", version: "1.0.0" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(st), client.connect(ct)]);
    try {
      const res = await client.callTool({ name: "internal_ping", arguments: {} });
      expect((res.content as Array<{ text: string }>)[0].text).toBe(USER_A);
    } finally {
      await Promise.allSettled([client.close(), server.close()]);
    }
  });
});

describe("Lovable Cloud MCP user-scoped JWT, Edge bridge, and SQL security", () => {
  it("runs JWT-authenticated MCP requests without SUPABASE_SERVICE_ROLE_KEY", async () => {
    const prevServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const prevUrl = process.env.SUPABASE_URL;
    const prevPub = process.env.SUPABASE_PUBLISHABLE_KEY;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_PUBLISHABLE_KEY = "sb_publishable_test";

    try {
      const rpcCalls: Array<{ fn: string; args?: Record<string, unknown> }> = [];
      const receipts = makeReceipts();
      const userRpcFor = (uid: string): McpRpcClient => ({
        rpc: async (fn, args) => {
          rpcCalls.push({ fn, args });
          if (fn === "mcp_my_credit_summary") {
            return {
              data: {
                unlimited: false,
                balance: uid === USER_A ? 7 : 20,
                breakdown: [
                  { source: "welcome", remaining: uid === USER_A ? 7 : 20, next_expiry: null },
                ],
              },
              error: null,
            };
          }
          if (fn === "mcp_get_approved_pricing_rules") {
            return { data: DEFAULT_PRICING, error: null };
          }
          if (fn === "mcp_get_my_receipt") {
            const found = receipts.find((r) => r.id === args?._receipt_id && r.user_id === uid);
            if (!found) return { data: null, error: null };
            return {
              data: {
                ...found,
                delete_token_hash: "should-never-appear-in-mcp-output",
              },
              error: null,
            };
          }
          return { data: null, error: { message: "Unknown RPC" } };
        },
      });

      const http = createMcpHttpHandler({
        authDeps: {
          verifyJwtRequest: async (token) => {
            if (token === "jwt-user-a") {
              return { ok: true, userId: USER_A, suspended: false, rpcClient: userRpcFor(USER_A) };
            }
            if (token === "jwt-suspended") {
              return { ok: true, userId: USER_B, suspended: true, rpcClient: userRpcFor(USER_B) };
            }
            return { ok: false, status: 401, error: "Invalid or expired session token." };
          },
        },
      });

      const badJwt = await http.post(
        new Request("https://verifai.test/api/mcp", {
          method: "POST",
          headers: {
            Authorization: "Bearer invalid-jwt",
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 1, method: "tools/list", params: {} }),
        }),
      );
      expect(badJwt.status).toBe(401);

      const suspendedJwt = await http.post(
        new Request("https://verifai.test/api/mcp", {
          method: "POST",
          headers: {
            Authorization: "Bearer jwt-suspended",
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }),
        }),
      );
      expect(suspendedJwt.status).toBe(403);

      const balRes = await http.post(
        new Request("https://verifai.test/api/mcp", {
          method: "POST",
          headers: {
            Authorization: "Bearer jwt-user-a",
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 3,
            method: "tools/call",
            params: { name: "get_credit_balance", arguments: {} },
          }),
        }),
      );
      expect(balRes.status).toBe(200);
      const balBody = (await balRes.json()) as { result: { content: Array<{ text: string }> } };
      expect(JSON.parse(balBody.result.content[0].text)).toMatchObject({
        unlimited: false,
        balance: 7,
      });

      const ownReceiptRes = await http.post(
        new Request("https://verifai.test/api/mcp", {
          method: "POST",
          headers: {
            Authorization: "Bearer jwt-user-a",
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 4,
            method: "tools/call",
            params: { name: "get_verification_receipt", arguments: { receipt_id: RECEIPT_A } },
          }),
        }),
      );
      expect(ownReceiptRes.status).toBe(200);
      const ownReceiptBody = (await ownReceiptRes.json()) as {
        result: { content: Array<{ text: string }> };
      };
      const ownParsed = JSON.parse(ownReceiptBody.result.content[0].text) as Record<
        string,
        unknown
      >;
      expect(ownParsed.id).toBe(RECEIPT_A);
      expect(ownParsed).not.toHaveProperty("delete_token_hash");
      expect(ownParsed).not.toHaveProperty("user_id");

      const crossUserRes = await http.post(
        new Request("https://verifai.test/api/mcp", {
          method: "POST",
          headers: {
            Authorization: "Bearer jwt-user-a",
            "Content-Type": "application/json",
            Accept: "application/json, text/event-stream",
          },
          body: JSON.stringify({
            jsonrpc: "2.0",
            id: 5,
            method: "tools/call",
            params: { name: "get_verification_receipt", arguments: { receipt_id: RECEIPT_B } },
          }),
        }),
      );
      expect(crossUserRes.status).toBe(200);
      const crossUserBody = (await crossUserRes.json()) as {
        result: { isError?: boolean; content: Array<{ text: string }> };
      };
      expect(crossUserBody.result.isError).toBe(true);
      expect(JSON.parse(crossUserBody.result.content[0].text)).toEqual({
        error: "NOT_FOUND",
        message: "Receipt not found or access denied.",
      });

      expect(
        rpcCalls.every((c) => !("user_id" in (c.args ?? {})) && !("userId" in (c.args ?? {}))),
      ).toBe(true);
    } finally {
      if (prevServiceKey === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
      else process.env.SUPABASE_SERVICE_ROLE_KEY = prevServiceKey;
      if (prevUrl === undefined) delete process.env.SUPABASE_URL;
      else process.env.SUPABASE_URL = prevUrl;
      if (prevPub === undefined) delete process.env.SUPABASE_PUBLISHABLE_KEY;
      else process.env.SUPABASE_PUBLISHABLE_KEY = prevPub;
    }
  });

  it("rejects session mismatch or RPC failure in JWT verification (fail-closed)", async () => {
    const mismatch = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { Authorization: "Bearer valid-jwt" },
      }),
      {
        verifyJwtRequest: async () => ({
          ok: false,
          status: 401,
          error: "Session mismatch.",
        }),
      },
    );
    expect(mismatch).toMatchObject({ ok: false, status: 401 });

    const rpcFail = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { Authorization: "Bearer valid-jwt" },
      }),
      {
        verifyJwtRequest: async () => ({
          ok: false,
          status: 503,
          error: "Account verification temporarily unavailable.",
        }),
      },
    );
    expect(rpcFail).toMatchObject({ ok: false, status: 503 });

    const directDeps = createUserScopedMcpDeps({
      rpc: async () => ({ data: null, error: { message: "permission denied" } }),
    });
    await expect(directDeps.getCreditBalance(USER_A)).rejects.toThrow(
      "Could not load credit summary.",
    );
    await expect(directDeps.getVerificationReceipt(USER_A, RECEIPT_A)).rejects.toThrow(
      "Could not load verification receipt.",
    );
  });

  it("authenticates vfai_live_* keys via mcp-bridge and rejects revoked, non-live, or rate-limited keys", async () => {
    const seenPayloads: Array<Record<string, unknown>> = [];
    const seenHeaders: Array<Headers> = [];
    const REVOKED = "vfai_live_revoked_example_key";
    const VALID = "vfai_live_valid_example_key";

    const fakeFetch: typeof fetch = async (_input, init) => {
      const h = new Headers(init?.headers);
      seenHeaders.push(h);
      const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
      seenPayloads.push(body);
      const key = h.get("x-api-key");

      if (key === REVOKED) {
        return new Response(JSON.stringify({ error: "Invalid or revoked API key." }), {
          status: 401,
        });
      }
      if (key !== VALID) {
        return new Response(JSON.stringify({ error: "Invalid API key." }), { status: 401 });
      }
      if (body.action === "auth_check") {
        return new Response(
          JSON.stringify({ ok: true, user_id: USER_A, api_key_id: "key-live-1" }),
          {
            status: 200,
          },
        );
      }
      if (body.action === "credit_balance") {
        return new Response(JSON.stringify({ unlimited: false, balance: 15, breakdown: [] }), {
          status: 200,
        });
      }
      if (body.action === "get_receipt") {
        if (body.receipt_id === RECEIPT_B) {
          return new Response(JSON.stringify({ error: "Receipt not found or access denied." }), {
            status: 404,
          });
        }
        return new Response(
          JSON.stringify({
            receipt: {
              ...makeReceipts()[0],
              delete_token_hash: "leak-attempt",
              user_id: USER_A,
            },
          }),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({ error: "Unsupported action." }), { status: 400 });
    };

    const edgeOpts = {
      edgeBaseUrl: "https://example.supabase.co",
      publishableKey: "sb_publishable_test",
      fetchFn: fakeFetch,
    };

    const nonLive = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", {
        headers: { "x-api-key": "not_a_valid_prefix_key" },
      }),
      { edgeBridgeOpts: edgeOpts },
    );
    expect(nonLive).toMatchObject({ ok: false, status: 401 });

    const revoked = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", { headers: { "x-api-key": REVOKED } }),
      { edgeBridgeOpts: edgeOpts },
    );
    expect(revoked).toMatchObject({ ok: false, status: 401 });

    const validAuth = await authenticateMcpRequest(
      new Request("https://verifai.test/api/mcp", { headers: { "x-api-key": VALID } }),
      { edgeBridgeOpts: edgeOpts },
    );
    expect(validAuth).toMatchObject({
      ok: true,
      context: { userId: USER_A, authType: "api_key", apiKeyId: "key-live-1" },
    });

    const bridgeDeps = createEdgeBridgeMcpDeps(VALID, edgeOpts);
    const bal = await bridgeDeps.getCreditBalance(USER_A);
    expect(bal).toEqual({ unlimited: false, balance: 15, breakdown: [] });

    const own = await bridgeDeps.getVerificationReceipt(USER_A, RECEIPT_A);
    expect(own?.id).toBe(RECEIPT_A);
    expect(own).not.toHaveProperty("delete_token_hash");
    expect(own).not.toHaveProperty("user_id");

    const denied = await bridgeDeps.getVerificationReceipt(USER_A, RECEIPT_B);
    expect(denied).toBeNull();

    // Verify caller never transmits userId/user_id or service-role Authorization to mcp-bridge
    for (const payload of seenPayloads) {
      expect(payload).not.toHaveProperty("userId");
      expect(payload).not.toHaveProperty("user_id");
    }
    for (const hdrs of seenHeaders) {
      expect(hdrs.get("apikey")).toBe("sb_publishable_test");
      expect(hdrs.get("authorization")).toBeNull();
    }
  });

  it("enforces mcp-bridge secret resolution, payload validation, rate limits, and safe projection", () => {
    // SUPABASE_SECRET_KEYS JSON map format
    expect(
      resolveSupabaseServiceKey((k) =>
        k === "SUPABASE_SECRET_KEYS"
          ? JSON.stringify({ anon: "pub", service_role: "sec_from_map" })
          : undefined,
      ),
    ).toBe("sec_from_map");

    // SUPABASE_SECRET_KEYS JSON array format
    expect(
      resolveSupabaseServiceKey((k) =>
        k === "SUPABASE_SECRET_KEYS"
          ? JSON.stringify([{ role: "service_role", secret: "sec_from_arr" }])
          : undefined,
      ),
    ).toBe("sec_from_arr");

    // SUPABASE_SECRET_KEY fallback
    expect(
      resolveSupabaseServiceKey((k) =>
        k === "SUPABASE_SECRET_KEY" ? "sb_secret_single" : undefined,
      ),
    ).toBe("sb_secret_single");

    // Legacy SUPABASE_SERVICE_ROLE_KEY fallback
    expect(
      resolveSupabaseServiceKey((k) =>
        k === "SUPABASE_SERVICE_ROLE_KEY" ? "legacy_srv_key" : undefined,
      ),
    ).toBe("legacy_srv_key");

    // API key header validation
    expect(validateApiKeyHeader(null)).toMatchObject({ ok: false, status: 401 });
    expect(validateApiKeyHeader("vfai_test_retired")).toMatchObject({ ok: false, status: 401 });
    expect(validateApiKeyHeader("random_key")).toMatchObject({ ok: false, status: 401 });
    expect(validateApiKeyHeader("vfai_live_abc")).toEqual({ ok: true, apiKey: "vfai_live_abc" });

    // Payload validation rejects userId/user_id, unknown actions, extra keys, bad UUIDs
    expect(validateBridgePayload({ action: "credit_balance", userId: USER_B })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(validateBridgePayload({ action: "credit_balance", user_id: USER_B })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(validateBridgePayload({ action: "admin_grant" })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(validateBridgePayload({ action: "auth_check", extra: 1 })).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(
      validateBridgePayload({ action: "get_receipt", receipt_id: "not-a-uuid" }),
    ).toMatchObject({
      ok: false,
      status: 400,
    });
    expect(validateBridgePayload({ action: "get_receipt", receipt_id: RECEIPT_A })).toEqual({
      ok: true,
      payload: { action: "get_receipt", receipt_id: RECEIPT_A },
    });

    // Safe receipt projection drops delete_token_hash and user_id
    const projected = pickSafeReceipt({
      ...makeReceipts()[0],
      user_id: USER_A,
      delete_token_hash: "secret-hash",
    });
    expect(projected).not.toBeNull();
    expect(projected).not.toHaveProperty("delete_token_hash");
    expect(projected).not.toHaveProperty("user_id");

    // Sliding-window rate limiter enforces limit
    const limiter = createSlidingWindowLimiter({ maxRequests: 2, windowMs: 60_000 });
    expect(limiter.check("key-1", 1000).allowed).toBe(true);
    expect(limiter.check("key-1", 2000).allowed).toBe(true);
    expect(limiter.check("key-1", 3000).allowed).toBe(false);
    expect(limiter.check("key-2", 3000).allowed).toBe(true);
  });

  it("enforces SQL SECURITY DEFINER, fixed search_path, auth.uid() scoping, and privilege revocations", () => {
    const migrationPath = path.resolve(
      process.cwd(),
      "supabase/migrations/20261214170000_mcp_user_scoped_rpcs.sql",
    );
    const sql = fs.readFileSync(migrationPath, "utf8");

    for (const fnName of [
      "mcp_my_account_status()",
      "mcp_my_credit_summary()",
      "mcp_get_approved_pricing_rules()",
      "mcp_get_my_receipt(uuid)",
    ]) {
      expect(sql).toContain(`REVOKE ALL ON FUNCTION public.${fnName} FROM PUBLIC, anon;`);
      expect(sql).toContain(`GRANT EXECUTE ON FUNCTION public.${fnName} TO authenticated;`);
    }

    expect(sql.match(/SECURITY DEFINER/g)?.length).toBe(4);
    expect(sql.match(/SET search_path = public/g)?.length).toBe(4);
    expect(sql.match(/IF v_uid IS NULL THEN/g)?.length).toBe(4);
    expect(sql).toContain("vr.user_id = v_uid");
    const sqlWithoutComments = sql.replace(/--.*$/gm, "");
    expect(sqlWithoutComments).not.toMatch(/delete_token_hash/i);

    // Ensure MCP modules never import supabaseAdmin or reference SUPABASE_SERVICE_ROLE_KEY
    for (const file of [
      "src/lib/mcp/auth.server.ts",
      "src/lib/mcp/services.server.ts",
      "src/lib/mcp/http.server.ts",
      "src/lib/mcp/supabaseConfig.server.ts",
    ]) {
      const content = fs.readFileSync(path.resolve(process.cwd(), file), "utf8");
      const codeOnly = content.replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      expect(codeOnly).not.toContain("supabaseAdmin");
      expect(codeOnly).not.toContain("client.server");
      expect(codeOnly).not.toContain("SUPABASE_SERVICE_ROLE_KEY");
    }
  });
});
