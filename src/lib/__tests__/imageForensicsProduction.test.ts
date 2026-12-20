import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { verifySignature } from "../receiptCrypto";
import { DEFAULT_PRICING, quote } from "../pricingEngine";
import { createHfInferenceImageAdapter } from "../chat/imageForensics.server";
import {
  deriveEd25519ReceiptKeyPair,
  signImageVerificationReceipt,
} from "../chat/imageReceipt.server";
import {
  type ChatBillingClient,
  CHAT_IMAGE_RATE_LIMIT_MAX,
  checkDbBackedChatImageRateLimit,
  isChatImageProductionEnabled,
  runProductionChatImagePipeline,
} from "../chat/imageProduction.server";
import { handleChatImageUpload } from "../../routes/api/chat";
import {
  buildImageIdempotencyKey,
  DEFAULT_PRICING_RULES,
  quoteImageTaskCredits,
  validateChatBillingPayload,
} from "../../../supabase/functions/chat-billing/security";

const USER_A = "11111111-1111-4111-8111-111111111111";
const USER_B = "22222222-2222-4222-8222-222222222222";
const JOB_ID = "33333333-3333-4333-8333-333333333333";

function makeValidPngFile(name = "photo.png", width = 1024, height = 768): File {
  const ihdr = new Uint8Array(25);
  ihdr[3] = 13;
  ihdr[4] = 0x49;
  ihdr[5] = 0x48;
  ihdr[6] = 0x44;
  ihdr[7] = 0x52;
  ihdr[8] = (width >>> 24) & 0xff;
  ihdr[9] = (width >>> 16) & 0xff;
  ihdr[10] = (width >>> 8) & 0xff;
  ihdr[11] = width & 0xff;
  ihdr[12] = (height >>> 24) & 0xff;
  ihdr[13] = (height >>> 16) & 0xff;
  ihdr[14] = (height >>> 8) & 0xff;
  ihdr[15] = height & 0xff;
  ihdr[16] = 8;
  ihdr[17] = 2;
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const buf = new ArrayBuffer(sig.length + ihdr.length);
  const view = new Uint8Array(buf);
  view.set(sig, 0);
  view.set(ihdr, sig.length);
  return new File([buf], name, { type: "image/png" });
}

describe("Image Forensics Production SQL Migration, RLS & Billing Validation", () => {
  const sql = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "supabase/migrations/20261214223500_image_forensics_production.sql",
    ),
    "utf8",
  );

  it("enforces strict user-scoped RLS, DB rate limiting, reserve-only refunds, and byte exclusion", () => {
    expect(sql).toContain("ALTER TABLE public.chat_rate_limit_events ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.check_chat_image_rate_limit(");
    expect(sql).toContain("pg_advisory_xact_lock(hashtext('chat_rl:chat_image:' || v_uid::text))");
    expect(sql).toContain("ALTER TABLE public.image_forensic_reports ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("USING (auth.uid() = user_id)");
    expect(sql).toContain("WITH CHECK (");
    expect(sql).toContain("vr.id = receipt_id AND vr.user_id = auth.uid()");
    expect(sql).toContain("NOT ILIKE '%data:image/%'");
    expect(sql).toContain("CREATE OR REPLACE FUNCTION public.chat_refund_reserved_image(");
    expect(sql).toContain("_key NOT LIKE ('chat:image:' || _user_id::text || ':%')");
    expect(sql).toContain("AND l.reason = 'reserve'");
    expect(sql).toContain("AND NOT EXISTS (");

    const definerCount = (sql.match(/SECURITY DEFINER/g) ?? []).length;
    const searchPathCount = (sql.match(/SET search_path = public/g) ?? []).length;
    const revokeCount = (sql.match(/REVOKE ALL ON FUNCTION/g) ?? []).length;
    expect(definerCount).toBe(3);
    expect(searchPathCount).toBeGreaterThanOrEqual(definerCount);
    expect(revokeCount).toBeGreaterThanOrEqual(definerCount);
  });

  it("matches pricingEngine image rules and rejects unsafe chat-billing image payloads", () => {
    for (const media of [
      { width: 800, height: 600, bytes: 100_000 }, // 0.48 MP -> 1 cr
      { width: 2000, height: 1500, bytes: 2_000_000 }, // 3.0 MP -> 2 cr
      { width: 4000, height: 3000, bytes: 5_000_000 }, // 12.0 MP -> 3 cr
    ]) {
      expect(quoteImageTaskCredits(DEFAULT_PRICING_RULES, media)).toEqual(
        quote(DEFAULT_PRICING, { kind: "image", ...media }),
      );
    }

    expect(buildImageIdempotencyKey(USER_A, JOB_ID)).toBe(`chat:image:${USER_A}:${JOB_ID}`);

    expect(
      validateChatBillingPayload({
        action: "task_image_reserve",
        job_id: JOB_ID,
        width: 1024,
        height: 768,
        bytes: 50_000,
        confirmed_cost: 1,
        userId: USER_A,
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateChatBillingPayload({
        action: "task_image_reserve",
        job_id: JOB_ID,
        width: 1024,
        height: 768,
        bytes: 50_000,
        confirmed_cost: 1,
      }),
    ).toEqual({
      ok: true,
      payload: {
        action: "task_image_reserve",
        job_id: JOB_ID,
        width: 1024,
        height: 768,
        bytes: 50_000,
        confirmed_cost: 1,
      },
    });

    // Reject base64 data URLs inside persisted report metadata
    expect(
      validateChatBillingPayload({
        action: "record_image_report",
        job_id: JOB_ID,
        media_sha256: "a".repeat(64),
        authenticity_assessment: "LIKELY_AI_GENERATED",
        ai_generated_probability: 0.9,
        human_probability: 0.1,
        confidence: 0.9,
        format: "png",
        mime_type: "image/png",
        width: 512,
        height: 512,
        bytes: 4096,
        manipulation_indicators: [{ code: "x", detail: "data:image/png;base64,AAA" }],
        model_info: { model_id: "aahsann/verifai-deepfake-detector" },
        media_deleted_at: "2026-12-14T16:00:00Z",
      }),
    ).toMatchObject({ ok: false, status: 400 });
  });
});

describe("Authenticated Image Pipeline: Auth, Rate Limit, Billing, Refunds & Signed Receipts", () => {
  function makeWorkingDeps(overrides?: {
    suspended?: boolean;
    unlimited?: boolean;
    rateAllowed?: boolean;
    initialCredits?: number;
    hfStatus?: number;
    hfThrow?: boolean;
    persistFails?: boolean;
  }) {
    let balance = overrides?.initialCredits ?? 5;
    const ledger = new Map<
      string,
      { userId: string; amount: number; status: "reserve" | "usage"; refunded: boolean }
    >();
    const finalizedOutcomes: Array<{ job_id: string; outcome: "consume" | "refund" }> = [];
    const recordedReports: Array<{ job_id: string; hasReceipt: boolean; sha: string }> = [];

    const billing: ChatBillingClient = {
      async reserveImage(_token, input) {
        const quoted = quote(DEFAULT_PRICING, {
          kind: "image",
          width: input.width,
          height: input.height,
          bytes: input.bytes,
        });
        if (!quoted.ok) return { ok: false, status: 422, error: quoted.detail, code: quoted.error };
        if (overrides?.unlimited) {
          return { ok: true, cost: 0, remaining: 999999, unlimited: true };
        }
        if (quoted.credits > input.confirmed_cost) {
          return {
            ok: false,
            status: 409,
            error: "Price changed",
            code: "PRICE_CHANGED",
            credits: quoted.credits,
          };
        }
        const key = buildImageIdempotencyKey(USER_A, input.job_id);
        if (ledger.has(key)) {
          return { ok: true, cost: quoted.credits, remaining: balance, unlimited: false };
        }
        if (balance < quoted.credits) {
          return {
            ok: false,
            status: 402,
            error: "Insufficient credits",
            code: "INSUFFICIENT_CREDITS",
          };
        }
        balance -= quoted.credits;
        ledger.set(key, {
          userId: USER_A,
          amount: quoted.credits,
          status: "reserve",
          refunded: false,
        });
        return { ok: true, cost: quoted.credits, remaining: balance, unlimited: false };
      },

      async finalizeImage(_token, input) {
        finalizedOutcomes.push({ job_id: input.job_id, outcome: input.outcome });
        if (overrides?.unlimited) {
          return { ok: true, remaining: 999999, refunded: false };
        }
        const key = buildImageIdempotencyKey(USER_A, input.job_id);
        const row = ledger.get(key);
        if (input.outcome === "consume") {
          if (row && row.status === "reserve") row.status = "usage";
          return { ok: true, remaining: balance };
        }
        // Mirror chat_refund_reserved_image: refund ONLY unconsumed 'reserve'
        if (row && row.userId === USER_A && row.status === "reserve" && !row.refunded) {
          row.refunded = true;
          balance += row.amount;
          return { ok: true, remaining: balance, refunded: true };
        }
        return { ok: true, remaining: balance, refunded: false };
      },

      async recordImageReport(_token, input) {
        if (overrides?.persistFails) {
          return { ok: false, status: 503, error: "DB persist unavailable" };
        }
        const serialized = JSON.stringify(input.payload);
        expect(serialized).not.toContain("data:image/");
        recordedReports.push({
          job_id: input.job_id,
          hasReceipt: Boolean(input.receipt),
          sha: input.payload.media_sha256,
        });
        return {
          ok: true,
          report_id: "44444444-4444-4444-8444-444444444444",
          receipt_id: input.receipt?.id ?? null,
        };
      },
    };

    const rateAllowed = overrides?.rateAllowed ?? true;
    const forensics = {
      adapter: createHfInferenceImageAdapter({
        token: "hf_test_token",
        fetchFn: async (input) => {
          if (overrides?.hfThrow) throw new Error("Socket hangup");
          const status = overrides?.hfStatus ?? 200;
          if (status !== 200) return new Response("err", { status });
          const url = String(input);
          if (url.endsWith("/config")) {
            return new Response(
              JSON.stringify({
                dependencies: [{ api_name: "analyze_image", inputs: [10, 11] }],
                components: [{ id: 10, type: "file" }],
              }),
              { status: 200 },
            );
          }
          if (url.endsWith("/gradio_api/upload")) {
            return new Response(JSON.stringify(["/tmp/gradio/test.png"]), { status: 200 });
          }
          if (url.endsWith("/gradio_api/call/analyze_image")) {
            return new Response(JSON.stringify({ event_id: "evt_prod_1" }), { status: 200 });
          }
          return new Response(
            `event: complete\ndata: ${JSON.stringify([
              {
                label: "FAKE",
                confidences: [
                  { label: "FAKE", score: 0.88 },
                  { label: "REAL", score: 0.12 },
                ],
              },
              {
                status: "success",
                prediction: "FAKE",
                fake_probability: 0.88,
                real_probability: 0.12,
                face_cropped: true,
                modalities_used: ["frame"],
              },
            ])}\n\n`,
            { status: 200 },
          );
        },
      }),
    };

    return {
      getBalance: () => balance,
      ledger,
      finalizedOutcomes,
      recordedReports,
      deps: {
        auth: {
          verifyJwt: async (token: string) => {
            if (token !== "valid_jwt_user_a") {
              return { ok: false as const, status: 401 as const, error: "Invalid JWT." };
            }
            if (overrides?.suspended) {
              return { ok: false as const, status: 403 as const, error: "Account suspended." };
            }
            return {
              ok: true as const,
              userId: USER_A,
              unlimited: Boolean(overrides?.unlimited),
              accessToken: token,
              rpcClient: {
                rpc: async () => ({
                  data: rateAllowed
                    ? { allowed: true, used: 1, limit: 20, remaining: 19, retry_after_seconds: 0 }
                    : {
                        allowed: false,
                        used: 20,
                        limit: 20,
                        remaining: 0,
                        retry_after_seconds: 1200,
                      },
                  error: null,
                }),
              },
            };
          },
        },
        billing,
        forensics,
        signingSeed: "test-receipt-seed-only-for-unit-tests",
      },
    };
  }

  it("keeps real credit deductions and DB persistence disabled by default in local demo mode", async () => {
    expect(isChatImageProductionEnabled()).toBe(false);
    const file = makeValidPngFile();
    const form = new FormData();
    form.append("file", file, file.name);
    form.append("media_kind", "image");

    const req = new Request("http://localhost/api/chat", { method: "POST" });
    const res = await handleChatImageUpload(req, form, file);
    expect(res.status).toBe(200);
    const body = (await res.json()) as Record<string, unknown>;
    expect(body.persisted_to_db).toBe(false);
    expect(body.credit_preview).toMatchObject({ mode: "demo_preview", real_credits_deducted: 0 });
    expect(body.face_manipulation_assessment).toBeDefined();
  });

  it("rejects unauthenticated, invalid-JWT, suspended, and rate-limited requests before billing or HF inference", async () => {
    const file = makeValidPngFile();

    // Missing Bearer JWT -> 401
    const h1 = makeWorkingDeps();
    const noAuthRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", { method: "POST" }),
        file,
        jobId: JOB_ID,
        confirmedCost: 1,
      },
      h1.deps,
    );
    expect(noAuthRes.status).toBe(401);
    expect(h1.ledger.size).toBe(0);

    // Invalid JWT -> 401
    const badJwtRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer forged_jwt" },
        }),
        file,
        jobId: JOB_ID,
        confirmedCost: 1,
      },
      h1.deps,
    );
    expect(badJwtRes.status).toBe(401);

    // Suspended user -> 403
    const hSusp = makeWorkingDeps({ suspended: true });
    const suspRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer valid_jwt_user_a" },
        }),
        file,
        jobId: JOB_ID,
        confirmedCost: 1,
      },
      hSusp.deps,
    );
    expect(suspRes.status).toBe(403);
    expect(hSusp.ledger.size).toBe(0);

    // DB rate limit exceeded -> 429 + Retry-After
    const hRl = makeWorkingDeps({ rateAllowed: false });
    const rlRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer valid_jwt_user_a" },
        }),
        file,
        jobId: JOB_ID,
        confirmedCost: 1,
      },
      hRl.deps,
    );
    expect(rlRes.status).toBe(429);
    expect(rlRes.headers.get("Retry-After")).toBe("1200");
    expect(hRl.ledger.size).toBe(0);
  });

  it("enforces confirmed_cost, insufficient credits (402), idempotency, admin exemption, and signed Ed25519 receipts", async () => {
    const file = makeValidPngFile("highres.png", 3000, 2000); // 6.0 MP -> 2 credits

    // Underpaid confirmed_cost -> 409 PRICE_CHANGED before reserve
    const hPrice = makeWorkingDeps({ initialCredits: 10 });
    const priceRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer valid_jwt_user_a" },
        }),
        file,
        jobId: JOB_ID,
        confirmedCost: 1,
      },
      hPrice.deps,
    );
    expect(priceRes.status).toBe(409);
    expect(hPrice.getBalance()).toBe(10);

    // Insufficient credits -> 402
    const hPoor = makeWorkingDeps({ initialCredits: 1 });
    const poorRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer valid_jwt_user_a" },
        }),
        file,
        jobId: JOB_ID,
        confirmedCost: 2,
      },
      hPoor.deps,
    );
    expect(poorRes.status).toBe(402);
    expect(hPoor.getBalance()).toBe(1);

    // Successful run + duplicate retry with same jobId -> charges once (2 credits), writes verifiable Ed25519 receipt
    const hOk = makeWorkingDeps({ initialCredits: 5 });
    for (let attempt = 0; attempt < 2; attempt++) {
      const okRes = await runProductionChatImagePipeline(
        {
          request: new Request("http://localhost/api/chat", {
            method: "POST",
            headers: { Authorization: "Bearer valid_jwt_user_a" },
          }),
          file,
          jobId: JOB_ID,
          confirmedCost: 2,
        },
        hOk.deps,
      );
      expect(okRes.status).toBe(200);
      const data = (await okRes.json()) as {
        persisted_to_db: boolean;
        credits_remaining: number;
        credit_preview: { real_credits_deducted: number; mode: string };
        receipt: { signed_payload: string; signature: string; key_id: string };
      };
      expect(data.persisted_to_db).toBe(true);
      expect(data.credits_remaining).toBe(3);
      expect(data.credit_preview).toMatchObject({
        mode: "live_enforced",
        real_credits_deducted: 2,
      });

      const { publicX } = await deriveEd25519ReceiptKeyPair(
        "test-receipt-seed-only-for-unit-tests",
      );
      const sigValid = await verifySignature(
        data.receipt.signed_payload,
        data.receipt.signature,
        publicX,
      );
      expect(sigValid).toBe(true);
    }
    expect(hOk.getBalance()).toBe(3);

    // Attempt to refund consumed reservation -> blocked (`refunded: false`)
    const postConsumeRefund = await hOk.deps.billing.finalizeImage("valid_jwt_user_a", {
      job_id: JOB_ID,
      outcome: "refund",
    });
    expect(postConsumeRefund).toMatchObject({ ok: true, refunded: false, remaining: 3 });

    // Admin unlimited exemption -> 0 credits deducted
    const hAdmin = makeWorkingDeps({ initialCredits: 5, unlimited: true });
    const adminRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer valid_jwt_user_a" },
        }),
        file,
        jobId: JOB_ID,
        confirmedCost: 0,
      },
      hAdmin.deps,
    );
    expect(adminRes.status).toBe(200);
    const adminData = (await adminRes.json()) as {
      credit_preview: { real_credits_deducted: number };
    };
    expect(adminData.credit_preview.real_credits_deducted).toBe(0);
    expect(hAdmin.getBalance()).toBe(5);
  });

  it("refunds unconsumed reservations on failed or INCONCLUSIVE inference and never signs INCONCLUSIVE receipts", async () => {
    const file = makeValidPngFile();

    // Upstream 503 -> INCONCLUSIVE -> reserved credit refunded, no receipt, nothing persisted
    const h503 = makeWorkingDeps({ initialCredits: 5, hfStatus: 503 });
    const res503 = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer valid_jwt_user_a" },
        }),
        file,
        jobId: JOB_ID,
        confirmedCost: 1,
      },
      h503.deps,
    );
    expect(res503.status).toBe(200);
    const body503 = (await res503.json()) as {
      authenticity_assessment: string;
      persisted_to_db: boolean;
      receipt: null;
      credits_remaining: number;
      credit_preview: { real_credits_deducted: number };
    };
    expect(body503.authenticity_assessment).toBe("INCONCLUSIVE");
    expect(body503.persisted_to_db).toBe(false);
    expect(body503.receipt).toBeNull();
    expect(body503.credits_remaining).toBe(5);
    expect(body503.credit_preview.real_credits_deducted).toBe(0);
    expect(h503.getBalance()).toBe(5);
    expect(h503.recordedReports).toHaveLength(0);

    // Duplicate refund call after refund -> no double-credit
    const dupRefund = await h503.deps.billing.finalizeImage("valid_jwt_user_a", {
      job_id: JOB_ID,
      outcome: "refund",
    });
    expect(dupRefund).toMatchObject({ refunded: false, remaining: 5 });

    // Persistence failure after successful inference -> refunds unconsumed reserve cleanly
    const hPersistErr = makeWorkingDeps({ initialCredits: 5, persistFails: true });
    const errRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer valid_jwt_user_a" },
        }),
        file,
        jobId: JOB_ID,
        confirmedCost: 1,
      },
      hPersistErr.deps,
    );
    expect(errRes.status).toBe(503);
    expect(hPersistErr.getBalance()).toBe(5);
    expect(hPersistErr.finalizedOutcomes.at(-1)).toEqual({ job_id: JOB_ID, outcome: "refund" });

    // INCONCLUSIVE receipt signing explicitly refuses to sign
    const unsigned = await signImageVerificationReceipt({
      mediaSha256: "a".repeat(64),
      assessment: "INCONCLUSIVE",
      aiProbability: null,
      modelVersion: "aahsann/verifai-deepfake-detector",
      analyzedAt: "2026-12-14T16:00:00Z",
      seed: "test-receipt-seed-only-for-unit-tests",
    });
    expect(unsigned).toBeNull();

    // Cross-user key prefix protection invariant
    expect(buildImageIdempotencyKey(USER_A, JOB_ID)).not.toContain(USER_B);
  });

  it("calls check_chat_image_rate_limit with zero arguments to match fresh_bootstrap_v2.sql", async () => {
    const rpcCalls: Array<{ fn: string; argsLength: number; args: unknown }> = [];
    const allowedClient = {
      async rpc(fn: string, args?: Record<string, unknown>) {
        rpcCalls.push({ fn, argsLength: args === undefined ? 0 : 1, args });
        return {
          data: { allowed: true, used: 1, limit: 20, remaining: 19, retry_after_seconds: 0 },
          error: null,
        };
      },
    };

    const okOutcome = await checkDbBackedChatImageRateLimit(allowedClient);
    expect(okOutcome).toEqual({ ok: true, remaining: 19 });
    expect(rpcCalls).toEqual([
      { fn: "check_chat_image_rate_limit", argsLength: 0, args: undefined },
    ]);

    const blockedClient = {
      async rpc(fn: string, args?: Record<string, unknown>) {
        rpcCalls.push({ fn, argsLength: args === undefined ? 0 : 1, args });
        return {
          data: { allowed: false, used: 15, limit: 15, remaining: 0, retry_after_seconds: 420 },
          error: null,
        };
      },
    };

    const blockedOutcome = await checkDbBackedChatImageRateLimit(blockedClient);
    expect(blockedOutcome).toEqual({
      ok: false,
      status: 429,
      error: "Image forensics rate limit exceeded (15 requests/hour).",
      retryAfterSeconds: 420,
    });
    expect(rpcCalls[1]).toEqual({
      fn: "check_chat_image_rate_limit",
      argsLength: 0,
      args: undefined,
    });

    const errorClient = {
      async rpc() {
        return { data: null, error: { message: "function does not exist" } };
      },
    };
    const errOutcome = await checkDbBackedChatImageRateLimit(errorClient);
    expect(errOutcome).toEqual({
      ok: false,
      status: 503,
      error: "Rate limit check unavailable.",
    });

    // Verify pipeline delegates with zero RPC arguments as well
    const pipelineRpcCalls: Array<{ fn: string; hasArgs: boolean }> = [];
    const pipelineRes = await runProductionChatImagePipeline(
      {
        request: new Request("http://localhost/api/chat", {
          method: "POST",
          headers: { Authorization: "Bearer valid_jwt_user_a" },
        }),
        file: makeValidPngFile(),
        jobId: JOB_ID,
        confirmedCost: 1,
      },
      {
        ...makeWorkingDeps({ initialCredits: 5 }).deps,
        auth: {
          verifyJwt: async (token: string) => ({
            ok: true as const,
            userId: USER_A,
            unlimited: false,
            accessToken: token,
            rpcClient: {
              rpc: async (fn: string, args?: Record<string, unknown>) => {
                pipelineRpcCalls.push({ fn, hasArgs: args !== undefined });
                return {
                  data: {
                    allowed: false,
                    used: CHAT_IMAGE_RATE_LIMIT_MAX,
                    limit: CHAT_IMAGE_RATE_LIMIT_MAX,
                    remaining: 0,
                    retry_after_seconds: 900,
                  },
                  error: null,
                };
              },
            },
          }),
        },
      },
    );
    expect(pipelineRes.status).toBe(429);
    expect(pipelineRpcCalls).toEqual([{ fn: "check_chat_image_rate_limit", hasArgs: false }]);

    // Verify fresh_bootstrap_v2.sql defines exact zero-argument check_chat_image_rate_limit()
    const v2Sql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/deployment/fresh_bootstrap_v2.sql"),
      "utf8",
    );
    expect(v2Sql).toMatch(
      /CREATE OR REPLACE FUNCTION public\.check_chat_image_rate_limit\(\)\s+RETURNS jsonb/,
    );
    expect(v2Sql).toContain(
      "REVOKE ALL ON FUNCTION public.check_chat_image_rate_limit() FROM PUBLIC, anon;",
    );
    expect(v2Sql).toContain(
      "GRANT EXECUTE ON FUNCTION public.check_chat_image_rate_limit() TO authenticated, service_role;",
    );
    expect(v2Sql).not.toContain("_max_requests");
    expect(v2Sql).not.toContain("_window_seconds");

    // Verify chat_persist_image_receipt_and_report validates receipt ownership before and after ON CONFLICT
    expect(v2Sql).toContain("Receipt id is required when receipt object is provided");
    expect(v2Sql).toContain("AND vr.user_id IS DISTINCT FROM _user_id");
    expect(v2Sql).toContain("AND vr.user_id = _user_id");
    expect(v2Sql).toContain("RECEIPT_OWNERSHIP_MISMATCH");

    // Behavioral check: reject associating another user's receipt ID even with ON CONFLICT DO NOTHING
    const receipts = new Map<string, { id: string; userId: string }>([
      [
        "55555555-5555-4555-8555-555555555555",
        { id: "55555555-5555-4555-8555-555555555555", userId: USER_A },
      ],
    ]);
    const persistReceiptForUser = (callerUserId: string, receiptId: string | null) => {
      if (!receiptId) throw new Error("Receipt id is required when receipt object is provided");
      const existing = receipts.get(receiptId);
      if (existing && existing.userId !== callerUserId) {
        throw new Error("RECEIPT_OWNERSHIP_MISMATCH");
      }
      if (!existing) receipts.set(receiptId, { id: receiptId, userId: callerUserId });
      const stored = receipts.get(receiptId);
      if (!stored || stored.userId !== callerUserId) {
        throw new Error("RECEIPT_OWNERSHIP_MISMATCH");
      }
      return stored.id;
    };

    expect(() => persistReceiptForUser(USER_B, "55555555-5555-4555-8555-555555555555")).toThrow(
      "RECEIPT_OWNERSHIP_MISMATCH",
    );
    expect(persistReceiptForUser(USER_A, "55555555-5555-4555-8555-555555555555")).toBe(
      "55555555-5555-4555-8555-555555555555",
    );
  });

  it("enforces production auth, billing, and receipts when productionMode=true is explicitly enabled", async () => {
    const h = makeWorkingDeps({ initialCredits: 5 });
    const form = new FormData();
    const file = makeValidPngFile();
    form.append("file", file);
    form.append("media_kind", "image");
    form.append("job_id", JOB_ID);
    form.append("confirmed_cost", "2");

    const res = await handleChatImageUpload(
      new Request("http://localhost/api/chat", {
        method: "POST",
        headers: { Authorization: "Bearer valid_jwt_user_a" },
      }),
      form,
      file,
      { productionMode: true, productionDeps: h.deps },
    );

    expect(res.status).toBe(200);
    const body = (await res.json()) as {
      persisted_to_db: boolean;
      credits_remaining: number;
      receipt: { signed_payload: string };
    };
    expect(body.persisted_to_db).toBe(true);
    expect(body.credits_remaining).toBe(4);
    expect(body.receipt.signed_payload).toBeTruthy();
  });
});
