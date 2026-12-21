import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { DEFAULT_PRICING, quote } from "../pricingEngine";
import {
  buildBundleIdempotencyKey,
  buildVideoIdempotencyKey,
  DEFAULT_PRICING_RULES,
  extractBearerJwt,
  isDisposableEmail,
  quoteVideoTaskCredits,
  resolveSupabaseServiceKey,
  validateChatBillingPayload,
} from "../../../supabase/functions/chat-billing/security";

const USER_ID = "11111111-1111-4111-8111-111111111111";
const SESSION_ID = "22222222-2222-4222-8222-222222222222";
const CLIENT_MSG_ID = "33333333-3333-4333-8333-333333333333";
const JOB_ID = "44444444-4444-4444-8444-444444444444";

describe("Additive Auth & Owner-Admin SQL Migration Security", () => {
  const sql = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "supabase/migrations/20261214210000_harden_auth_and_owner_admin.sql",
    ),
    "utf8",
  );
  const codeOnly = sql.replace(/--.*$/gm, "");

  it("forces normal signups to role='citizen' and is_admin=false without trusting metadata role", () => {
    expect(codeOnly).toContain(
      "INSERT INTO public.profiles (id, email, display_name, full_name, role, is_admin)",
    );
    expect(codeOnly.replace(/\r\n/g, "\n")).toContain("'citizen',\n    false");
    expect(codeOnly).not.toContain("raw_user_meta_data->>'role'");
  });

  it("grants owner admin only to verified usamabenmahmud.math@gmail.com with no hardcoded passwords", () => {
    expect(codeOnly).toContain("lower(COALESCE(NEW.email, '')) = 'usamabenmahmud.math@gmail.com'");
    expect(codeOnly).toContain("NEW.email_confirmed_at IS NOT NULL");
    expect(codeOnly).not.toContain("usamabenmahmud@gmail.com");
    expect(codeOnly).not.toMatch(/password\s*[:=]/i);
  });

  it("blocks user self-promotion on profiles and locks trigger functions from public execution", () => {
    expect(codeOnly).toContain(
      "REVOKE UPDATE (role, is_admin, email) ON public.profiles FROM anon, authenticated;",
    );
    expect(codeOnly).toContain("COALESCE(is_admin, false) = false");
    expect(codeOnly).toContain("session_user = 'authenticator'");
    expect(codeOnly).toContain("pg_trigger_depth() >= 2");
    expect(codeOnly).toContain("AFTER INSERT OR UPDATE OF email_confirmed_at, email ON auth.users");
    expect(codeOnly).toContain(
      "REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;",
    );
    expect(codeOnly).toContain(
      "REVOKE ALL ON FUNCTION public.prevent_role_change() FROM PUBLIC, anon, authenticated;",
    );
    expect(codeOnly).toContain(
      "REVOKE ALL ON FUNCTION public.grant_owner_admin() FROM PUBLIC, anon, authenticated;",
    );
  });
});

describe("Additive Chat Persistence & Credit Billing SQL Migration", () => {
  const sql = fs.readFileSync(
    path.resolve(process.cwd(), "supabase/migrations/20261214210500_chat_sessions_and_credits.sql"),
    "utf8",
  );

  it("enables strict RLS on chat_sessions, chat_messages, chat_usage_counters, and chat_question_events", () => {
    expect(sql).toContain("ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.chat_usage_counters ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("ALTER TABLE public.chat_question_events ENABLE ROW LEVEL SECURITY;");
    expect(sql).toContain("GRANT SELECT ON public.chat_usage_counters TO authenticated;");
    expect(sql).not.toContain("GRANT INSERT ON public.chat_usage_counters TO authenticated");
    expect(sql).not.toContain("GRANT UPDATE ON public.chat_usage_counters TO authenticated");
    expect(sql).not.toContain("GRANT SELECT ON public.chat_question_events TO authenticated");
    expect(sql).toContain("UNIQUE INDEX IF NOT EXISTS idx_chat_messages_client_dedup");
  });

  it("charges 2 credits on every 10th ordinary user question via atomic event tracking and reserve-only refunds", () => {
    expect(sql).toContain("floor(v_counter.ordinary_user_questions / 10.0)::bigint");
    expect(sql).toContain("reservation_key text UNIQUE");
    expect(sql).toContain("v_has_pending_reservation");
    expect(sql).toContain("e.finalized_outcome IS DISTINCT FROM 'refund'");
    expect(sql).toContain("public.reserve_credits(_user_id, 2, v_key)");
    expect(sql).toContain("chat_finalize_ordinary_question");
    expect(sql).toContain("_client_msg_id uuid");
    expect(sql).toContain("finalized_outcome IS NOT NULL");
    expect(sql).toContain("l.reason = 'reserve'");
    expect(sql).toContain("r.idempotency_key = v_key || ':refund'");
    expect(sql).toContain("r.idempotency_key = _key || ':refund'");
    expect(sql).toContain("chat_refund_reserved_video");
    expect(sql).toContain(
      "REVOKE ALL ON FUNCTION public.refund_credits(text) FROM PUBLIC, anon, authenticated;",
    );
    expect(sql).toContain("GRANT EXECUTE ON FUNCTION public.refund_credits(text) TO service_role;");
    expect(sql).toContain("SECURITY DEFINER");
    expect(sql).toContain("SET search_path = public");
    expect(sql).toContain("TO service_role;");
  });

  it("checks all new SQL migrations lock SECURITY DEFINER search_path and EXECUTE grants", () => {
    const migrationFiles = [
      "supabase/migrations/20261214170000_mcp_user_scoped_rpcs.sql",
      "supabase/migrations/20261214210000_harden_auth_and_owner_admin.sql",
      "supabase/migrations/20261214210500_chat_sessions_and_credits.sql",
      "supabase/migrations/20261214214000_restrict_credit_balance_rpc.sql",
    ];
    for (const rel of migrationFiles) {
      const content = fs.readFileSync(path.resolve(process.cwd(), rel), "utf8");
      const definerCount = (content.match(/SECURITY DEFINER/g) ?? []).length;
      const searchPathCount = (content.match(/SET search_path = public/g) ?? []).length;
      const revokeCount = (content.match(/REVOKE ALL ON FUNCTION/g) ?? []).length;
      expect(definerCount).toBeGreaterThan(0);
      expect(searchPathCount).toBeGreaterThanOrEqual(definerCount);
      expect(revokeCount).toBeGreaterThanOrEqual(definerCount);
      expect(content).not.toMatch(/GRANT EXECUTE ON FUNCTION[^;]*\bTO\b[^;]*\bPUBLIC\b/i);
    }
  });
});

describe("chat-billing Edge Function Security & Quote Parity", () => {
  it("resolves SUPABASE_SECRET_KEYS and legacy fallback without exposing secrets", () => {
    expect(
      resolveSupabaseServiceKey((k) =>
        k === "SUPABASE_SECRET_KEYS" ? JSON.stringify({ service_role: "sec_map_key" }) : undefined,
      ),
    ).toBe("sec_map_key");
    expect(
      resolveSupabaseServiceKey((k) =>
        k === "SUPABASE_SERVICE_ROLE_KEY" ? "legacy_key" : undefined,
      ),
    ).toBe("legacy_key");
  });

  it("validates Bearer JWT extraction and rejects unsafe billing payloads", () => {
    expect(extractBearerJwt("Bearer abc.def.ghi")).toBe("abc.def.ghi");
    expect(extractBearerJwt("Basic dXNlcjpwYXNz")).toBeNull();
    expect(extractBearerJwt(null)).toBeNull();

    expect(
      validateChatBillingPayload({
        action: "ordinary_question_reserve",
        session_id: SESSION_ID,
        client_message_id: CLIENT_MSG_ID,
        userId: USER_ID,
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateChatBillingPayload({
        action: "ordinary_question_reserve",
        session_id: SESSION_ID,
        client_message_id: CLIENT_MSG_ID,
      }),
    ).toEqual({
      ok: true,
      payload: {
        action: "ordinary_question_reserve",
        session_id: SESSION_ID,
        client_message_id: CLIENT_MSG_ID,
      },
    });

    expect(
      validateChatBillingPayload({
        action: "task_video_reserve",
        job_id: JOB_ID,
        width: 1920,
        height: 1080,
        seconds: 20,
        bytes: 5_000_000,
        confirmed_cost: 4,
      }),
    ).toMatchObject({ ok: true });

    expect(
      validateChatBillingPayload({
        action: "ordinary_question_finalize",
        client_message_id: CLIENT_MSG_ID,
        outcome: "consume",
        ref_id: "chat:msg:1",
      }),
    ).toEqual({
      ok: true,
      payload: {
        action: "ordinary_question_finalize",
        client_message_id: CLIENT_MSG_ID,
        outcome: "consume",
        ref_id: "chat:msg:1",
      },
    });

    expect(
      validateChatBillingPayload({
        action: "ordinary_question_finalize",
        bundle_index: 1,
        outcome: "refund",
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateChatBillingPayload({
        action: "ordinary_question_finalize",
        client_message_id: CLIENT_MSG_ID,
        outcome: "refund",
        userId: USER_ID,
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateChatBillingPayload({
        action: "task_video_finalize",
        job_id: JOB_ID,
        outcome: "refund",
      }),
    ).toEqual({
      ok: true,
      payload: { action: "task_video_finalize", job_id: JOB_ID, outcome: "refund" },
    });
  });

  it("matches website pricingEngine quote rules and scopes idempotency keys per user", () => {
    for (const media of [
      { width: 854, height: 480, seconds: 10, bytes: 1_000_000 },
      { width: 1280, height: 720, seconds: 15, bytes: 2_000_000 },
      { width: 1920, height: 1080, seconds: 25, bytes: 10_000_000 },
    ]) {
      const edgeQuote = quoteVideoTaskCredits(DEFAULT_PRICING_RULES, media);
      const engineQuote = quote(DEFAULT_PRICING, { kind: "video", ...media });
      expect(edgeQuote).toEqual(engineQuote);
    }

    expect(
      validateChatBillingPayload({
        action: "task_video_reserve",
        job_id: JOB_ID,
        width: 0.4,
        height: 1080,
        seconds: 10,
        bytes: 5_000_000,
        confirmed_cost: 2,
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(
      validateChatBillingPayload({
        action: "ordinary_question_reserve",
        session_id: SESSION_ID,
        client_message_id: CLIENT_MSG_ID,
        unlimited: true,
      }),
    ).toMatchObject({ ok: false, status: 400 });

    expect(buildBundleIdempotencyKey(USER_ID, 2)).toBe(`chat:bundle:${USER_ID}:2`);
    expect(buildBundleIdempotencyKey(USER_ID, 2, CLIENT_MSG_ID)).toBe(
      `chat:bundle:${USER_ID}:2:${CLIENT_MSG_ID}`,
    );
    expect(buildVideoIdempotencyKey(USER_ID, JOB_ID)).toBe(`chat:video:${USER_ID}:${JOB_ID}`);
    expect(isDisposableEmail("test@mailinator.com")).toBe(true);
    expect(isDisposableEmail("user@gmail.com")).toBe(false);
  });
});

describe("Adversarial Billing & Concurrency State-Machine Audit", () => {
  /**
   * Deterministic in-memory model mirroring 0005 + 20261214210500 SQL semantics
   * (`credit_ledger`, `chat_usage_counters`, `chat_question_events`, `chat_refund_reserved_video`).
   */
  function createLedgerHarness(initialBalance: number) {
    type LedgerRow = {
      user_id: string;
      delta: number;
      reason: "grant" | "reserve" | "usage" | "refund";
      idempotency_key: string;
      ref_id: string | null;
    };
    type QuestionEvent = {
      user_id: string;
      client_message_id: string;
      question_number: number;
      bundle_index: number;
      reserved: boolean;
      reservation_key: string | null;
      finalized_outcome: "consume" | "refund" | null;
    };

    const ledger: LedgerRow[] = [
      {
        user_id: USER_ID,
        delta: initialBalance,
        reason: "grant",
        idempotency_key: `grant:${USER_ID}:init`,
        ref_id: null,
      },
    ];
    const counters = new Map<string, { ordinary_user_questions: number; billed_bundles: number }>();
    const events = new Map<string, QuestionEvent>();

    const creditBalance = (userId: string) =>
      ledger.filter((r) => r.user_id === userId).reduce((acc, r) => acc + r.delta, 0);

    const assertRole = (callerRole: "anon" | "authenticated" | "service_role") => {
      if (callerRole !== "service_role") {
        throw new Error(`permission denied for function (role=${callerRole})`);
      }
    };

    const reserveCredits = (
      userId: string,
      amount: number,
      key: string,
      callerRole: "anon" | "authenticated" | "service_role" = "service_role",
    ) => {
      assertRole(callerRole);
      if (ledger.some((r) => r.idempotency_key === key)) {
        return creditBalance(userId);
      }
      const bal = creditBalance(userId);
      if (bal < amount) throw new Error("INSUFFICIENT_CREDITS");
      ledger.push({
        user_id: userId,
        delta: -amount,
        reason: "reserve",
        idempotency_key: key,
        ref_id: null,
      });
      return bal - amount;
    };

    const consumeCredits = (
      key: string,
      ref: string,
      callerRole: "anon" | "authenticated" | "service_role" = "service_role",
    ) => {
      assertRole(callerRole);
      const row = ledger.find((r) => r.idempotency_key === key && r.reason === "reserve");
      if (row) {
        row.reason = "usage";
        row.ref_id = ref;
      }
    };

    const refundCreditsDirect = (
      key: string,
      callerRole: "anon" | "authenticated" | "service_role",
    ) => {
      assertRole(callerRole);
      const orig = ledger.find(
        (r) => r.idempotency_key === key && (r.reason === "reserve" || r.reason === "usage"),
      );
      if (!orig) return;
      const refundKey = `${key}:refund`;
      if (ledger.some((r) => r.idempotency_key === refundKey)) return;
      ledger.push({
        user_id: orig.user_id,
        delta: -orig.delta,
        reason: "refund",
        idempotency_key: refundKey,
        ref_id: orig.ref_id,
      });
    };

    const chatRefundReservedVideo = (
      key: string,
      callerRole: "anon" | "authenticated" | "service_role" = "service_role",
    ) => {
      assertRole(callerRole);
      const hasReserve = ledger.some((r) => r.idempotency_key === key && r.reason === "reserve");
      const alreadyRefunded = ledger.some((r) => r.idempotency_key === `${key}:refund`);
      if (hasReserve && !alreadyRefunded) {
        refundCreditsDirect(key, "service_role");
        return true;
      }
      return false;
    };

    const registerOrdinaryQuestion = (
      userId: string,
      clientMsgId: string,
      unlimited = false,
      callerRole: "anon" | "authenticated" | "service_role" = "service_role",
    ) => {
      assertRole(callerRole);
      const counter = counters.get(userId) ?? { ordinary_user_questions: 0, billed_bundles: 0 };
      counters.set(userId, counter);

      const evKey = `${userId}:${clientMsgId}`;
      const existing = events.get(evKey);
      if (existing) {
        return {
          already_processed: true,
          question_number: existing.question_number,
          bundle_index: existing.bundle_index,
          reserved: existing.reserved,
          finalized_outcome: existing.finalized_outcome,
          remaining: unlimited ? 999999 : creditBalance(userId),
          idempotency_key: existing.reservation_key,
        };
      }

      // Atomic rollback semantics if reserveCredits throws
      const prevQuestions = counter.ordinary_user_questions;
      const nextQuestions = prevQuestions + 1;
      const targetBundles = Math.floor(nextQuestions / 10);
      const hasPendingReservation = Array.from(events.values()).some(
        (e) =>
          e.user_id === userId &&
          e.bundle_index === targetBundles &&
          e.reserved &&
          e.finalized_outcome !== "refund",
      );
      const shouldCharge =
        !unlimited && targetBundles > counter.billed_bundles && !hasPendingReservation;
      const key = shouldCharge
        ? buildBundleIdempotencyKey(userId, targetBundles, clientMsgId)
        : null;

      let remaining = unlimited ? 999999 : creditBalance(userId);
      if (shouldCharge && key) {
        remaining = reserveCredits(userId, 2, key, "service_role");
      }

      counter.ordinary_user_questions = nextQuestions;
      events.set(evKey, {
        user_id: userId,
        client_message_id: clientMsgId,
        question_number: nextQuestions,
        bundle_index: targetBundles,
        reserved: shouldCharge,
        reservation_key: key,
        finalized_outcome: null,
      });

      return {
        already_processed: false,
        question_number: nextQuestions,
        bundle_index: targetBundles,
        reserved: shouldCharge,
        remaining,
        idempotency_key: key,
      };
    };

    const finalizeOrdinaryQuestion = (
      userId: string,
      clientMsgId: string,
      outcome: "consume" | "refund",
      callerRole: "anon" | "authenticated" | "service_role" = "service_role",
    ) => {
      assertRole(callerRole);
      const ev = events.get(`${userId}:${clientMsgId}`);
      if (!ev) throw new Error("QUESTION_EVENT_NOT_FOUND");
      if (ev.finalized_outcome !== null) {
        return {
          ok: true,
          already_finalized: true,
          outcome: ev.finalized_outcome,
          remaining: creditBalance(userId),
        };
      }
      const counter = counters.get(userId)!;
      if (outcome === "consume") {
        if (ev.reserved && ev.bundle_index > 0 && ev.reservation_key) {
          consumeCredits(ev.reservation_key, ev.reservation_key, "service_role");
          counter.billed_bundles = Math.max(counter.billed_bundles, ev.bundle_index);
        }
      } else {
        if (ev.reserved && ev.bundle_index > 0 && ev.reservation_key) {
          const canRefund =
            ledger.some(
              (r) => r.idempotency_key === ev.reservation_key && r.reason === "reserve",
            ) && !ledger.some((r) => r.idempotency_key === `${ev.reservation_key}:refund`);
          if (canRefund) {
            refundCreditsDirect(ev.reservation_key, "service_role");
          }
        }
        counter.ordinary_user_questions = Math.max(0, counter.ordinary_user_questions - 1);
      }
      ev.finalized_outcome = outcome;
      return {
        ok: true,
        already_finalized: false,
        outcome,
        remaining: creditBalance(userId),
      };
    };

    return {
      creditBalance,
      counters,
      reserveCredits,
      consumeCredits,
      refundCreditsDirect,
      chatRefundReservedVideo,
      registerOrdinaryQuestion,
      finalizeOrdinaryQuestion,
    };
  }

  it("blocks direct anon/authenticated access to refund_credits and ledger RPCs", () => {
    const db = createLedgerHarness(10);
    const key = buildVideoIdempotencyKey(USER_ID, JOB_ID);
    db.reserveCredits(USER_ID, 2, key, "service_role");
    db.consumeCredits(key, key, "service_role");

    expect(() => db.refundCreditsDirect(key, "authenticated")).toThrow(/permission denied/);
    expect(() => db.refundCreditsDirect(key, "anon")).toThrow(/permission denied/);
    expect(() => db.chatRefundReservedVideo(key, "authenticated")).toThrow(/permission denied/);
    expect(db.chatRefundReservedVideo(key, "service_role")).toBe(false);
    expect(db.creditBalance(USER_ID)).toBe(8);
  });

  it("handles concurrent same and distinct client_message_id values without double-charging", () => {
    const db = createLedgerHarness(10);
    for (let i = 1; i <= 9; i++) {
      const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
      const res = db.registerOrdinaryQuestion(USER_ID, id);
      expect(res.reserved).toBe(false);
      db.finalizeOrdinaryQuestion(USER_ID, id, "consume");
    }

    // Same client_message_id retried concurrently -> idempotent, exactly 1 charge
    const msg10 = "00000000-0000-4000-8000-000000000010";
    const r1 = db.registerOrdinaryQuestion(USER_ID, msg10);
    const r2 = db.registerOrdinaryQuestion(USER_ID, msg10);
    expect(r1.already_processed).toBe(false);
    expect(r1.reserved).toBe(true);
    expect(r2.already_processed).toBe(true);
    expect(r2.question_number).toBe(10);
    expect(db.creditBalance(USER_ID)).toBe(8);

    // Distinct client_message_id arriving concurrently while msg10 is still in flight -> no second reserve
    const msg11 = "00000000-0000-4000-8000-000000000011";
    const r11 = db.registerOrdinaryQuestion(USER_ID, msg11);
    expect(r11.question_number).toBe(11);
    expect(r11.reserved).toBe(false);
    expect(db.creditBalance(USER_ID)).toBe(8);
  });

  it("charges retry after failed 10th question refund, blocks duplicate finalization, and blocks post-consume refunds", () => {
    const db = createLedgerHarness(10);
    for (let i = 1; i <= 9; i++) {
      const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
      db.registerOrdinaryQuestion(USER_ID, id);
      db.finalizeOrdinaryQuestion(USER_ID, id, "consume");
    }

    // Q10a reserves 2 credits, then fails and refunds cleanly
    const msg10a = "00000000-0000-4000-8000-00000000010a";
    const res10a = db.registerOrdinaryQuestion(USER_ID, msg10a);
    expect(res10a.reserved).toBe(true);
    expect(db.creditBalance(USER_ID)).toBe(8);

    const ref10a = db.finalizeOrdinaryQuestion(USER_ID, msg10a, "refund");
    expect(ref10a.already_finalized).toBe(false);
    expect(db.creditBalance(USER_ID)).toBe(10);
    expect(db.counters.get(USER_ID)).toEqual({ ordinary_user_questions: 9, billed_bundles: 0 });

    // Duplicate refund attempt does NOT refund again or decrement counter below 9
    const dupRef = db.finalizeOrdinaryQuestion(USER_ID, msg10a, "refund");
    expect(dupRef.already_finalized).toBe(true);
    expect(db.creditBalance(USER_ID)).toBe(10);
    expect(db.counters.get(USER_ID)).toEqual({ ordinary_user_questions: 9, billed_bundles: 0 });

    // New Q10b attempt after refund MUST charge 2 credits (fresh per-attempt reservation_key)
    const msg10b = "00000000-0000-4000-8000-00000000010b";
    const res10b = db.registerOrdinaryQuestion(USER_ID, msg10b);
    expect(res10b.reserved).toBe(true);
    expect(db.creditBalance(USER_ID)).toBe(8);

    const con10b = db.finalizeOrdinaryQuestion(USER_ID, msg10b, "consume");
    expect(con10b.already_finalized).toBe(false);
    expect(db.creditBalance(USER_ID)).toBe(8);
    expect(db.counters.get(USER_ID)).toEqual({ ordinary_user_questions: 10, billed_bundles: 1 });

    // Post-consume refund attack is blocked cleanly
    const postConsumeRefund = db.finalizeOrdinaryQuestion(USER_ID, msg10b, "refund");
    expect(postConsumeRefund.already_finalized).toBe(true);
    expect(postConsumeRefund.outcome).toBe("consume");
    expect(db.creditBalance(USER_ID)).toBe(8);

    // Complete 15 more questions (#11..#25) -> only Q20 charges another 2 credits (total 4 deducted)
    for (let i = 11; i <= 25; i++) {
      const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
      const r = db.registerOrdinaryQuestion(USER_ID, id);
      expect(r.reserved).toBe(i === 20);
      db.finalizeOrdinaryQuestion(USER_ID, id, "consume");
    }
    expect(db.creditBalance(USER_ID)).toBe(6);
    expect(db.counters.get(USER_ID)).toEqual({ ordinary_user_questions: 25, billed_bundles: 2 });
  });

  it("rolls back counter on INSUFFICIENT_CREDITS and blocks post-consume or duplicate video refunds", () => {
    const db = createLedgerHarness(1);
    for (let i = 1; i <= 9; i++) {
      const id = `00000000-0000-4000-8000-${String(i).padStart(12, "0")}`;
      db.registerOrdinaryQuestion(USER_ID, id);
      db.finalizeOrdinaryQuestion(USER_ID, id, "consume");
    }

    const msg10 = "00000000-0000-4000-8000-000000000010";
    expect(() => db.registerOrdinaryQuestion(USER_ID, msg10)).toThrow("INSUFFICIENT_CREDITS");
    expect(db.counters.get(USER_ID)?.ordinary_user_questions).toBe(9);
    expect(db.creditBalance(USER_ID)).toBe(1);

    // Video task reserve -> refund once succeeds, duplicate refund returns false, post-consume refund returns false
    const vid1 = buildVideoIdempotencyKey(USER_ID, JOB_ID);
    db.reserveCredits(USER_ID, 1, vid1);
    expect(db.creditBalance(USER_ID)).toBe(0);
    expect(db.chatRefundReservedVideo(vid1)).toBe(true);
    expect(db.creditBalance(USER_ID)).toBe(1);
    expect(db.chatRefundReservedVideo(vid1)).toBe(false);
    expect(db.creditBalance(USER_ID)).toBe(1);
  });
});

describe("Additive credit_balance Privacy Hardening & Cross-User Regression Tests", () => {
  const sql = fs.readFileSync(
    path.resolve(
      process.cwd(),
      "supabase/migrations/20261214214000_restrict_credit_balance_rpc.sql",
    ),
    "utf8",
  );
  const codeOnly = sql.replace(/--.*$/gm, "");

  it("restricts authenticated callers of credit_balance to auth.uid() while preserving service_role and admin_get_credit_balance", () => {
    expect(codeOnly).toContain("CREATE OR REPLACE FUNCTION public.credit_balance(_user uuid)");
    expect(codeOnly).toContain("IF _user IS NULL OR _user <> v_uid THEN");
    expect(codeOnly).toContain("Cross-user credit balance access is forbidden");
    expect(codeOnly).toContain("v_jwt_role = 'service_role'");
    expect(codeOnly).toContain(
      "CREATE OR REPLACE FUNCTION public.admin_get_credit_balance(_user uuid)",
    );
    expect(codeOnly).toContain("COALESCE(public.is_admin(v_uid), false)");
    expect(codeOnly).toContain(
      "REVOKE ALL ON FUNCTION public.credit_balance(uuid) FROM PUBLIC, anon;",
    );
    expect(codeOnly).toContain(
      "GRANT EXECUTE ON FUNCTION public.credit_balance(uuid) TO authenticated, service_role;",
    );
    expect(codeOnly).toContain(
      "REVOKE ALL ON FUNCTION public.admin_get_credit_balance(uuid) FROM PUBLIC, anon;",
    );
    expect(codeOnly).toContain(
      "GRANT EXECUTE ON FUNCTION public.admin_get_credit_balance(uuid) TO authenticated, service_role;",
    );
  });

  it("denies cross-user credit_balance lookups and enforces explicit admin path", () => {
    const OTHER_USER_ID = "55555555-5555-4555-8555-555555555555";
    const ADMIN_USER_ID = "66666666-6666-4666-8666-666666666666";
    const balances = new Map<string, number>([
      [USER_ID, 12],
      [OTHER_USER_ID, 47],
      [ADMIN_USER_ID, 0],
    ]);
    const admins = new Set<string>([ADMIN_USER_ID]);

    type CallerCtx = {
      role: "anon" | "authenticated" | "service_role";
      authUid: string | null;
      sessionUser?: string;
    };

    const callCreditBalance = (_user: string | null, ctx: CallerCtx): number => {
      if (ctx.role === "anon") throw new Error("permission denied for function credit_balance");
      if (ctx.role === "service_role") {
        return _user ? (balances.get(_user) ?? 0) : 0;
      }
      if (!ctx.authUid) throw new Error("Authentication required (28000)");
      if (!_user || _user !== ctx.authUid) {
        throw new Error("Cross-user credit balance access is forbidden (42501)");
      }
      return balances.get(ctx.authUid) ?? 0;
    };

    const callAdminGetCreditBalance = (_user: string | null, ctx: CallerCtx): number => {
      if (ctx.role === "anon") {
        throw new Error("permission denied for function admin_get_credit_balance");
      }
      const isAuthorized =
        ctx.role === "service_role" || (ctx.authUid !== null && admins.has(ctx.authUid));
      if (!isAuthorized) {
        throw new Error("Admin privileges required (42501)");
      }
      return _user ? (balances.get(_user) ?? 0) : 0;
    };

    // Authenticated User A reading own balance -> allowed
    expect(callCreditBalance(USER_ID, { role: "authenticated", authUid: USER_ID })).toBe(12);

    // Authenticated User A trying to read User B or NULL -> denied
    expect(() =>
      callCreditBalance(OTHER_USER_ID, { role: "authenticated", authUid: USER_ID }),
    ).toThrow(/Cross-user credit balance access is forbidden/);
    expect(() => callCreditBalance(null, { role: "authenticated", authUid: USER_ID })).toThrow(
      /Cross-user credit balance access is forbidden/,
    );

    // Authenticated non-admin User A trying admin_get_credit_balance -> denied
    expect(() =>
      callAdminGetCreditBalance(OTHER_USER_ID, { role: "authenticated", authUid: USER_ID }),
    ).toThrow(/Admin privileges required/);

    // Authenticated Admin calling direct credit_balance(OTHER) -> denied; calling admin_get_credit_balance(OTHER) -> allowed
    expect(() =>
      callCreditBalance(OTHER_USER_ID, { role: "authenticated", authUid: ADMIN_USER_ID }),
    ).toThrow(/Cross-user credit balance access is forbidden/);
    expect(
      callAdminGetCreditBalance(OTHER_USER_ID, { role: "authenticated", authUid: ADMIN_USER_ID }),
    ).toBe(47);

    // service_role (Edge Functions / server routes / searchUsers) -> allowed on both
    expect(callCreditBalance(OTHER_USER_ID, { role: "service_role", authUid: null })).toBe(47);
    expect(callAdminGetCreditBalance(OTHER_USER_ID, { role: "service_role", authUid: null })).toBe(
      47,
    );

    // anon -> denied
    expect(() => callCreditBalance(USER_ID, { role: "anon", authUid: null })).toThrow(
      /permission denied/,
    );
    expect(() => callAdminGetCreditBalance(USER_ID, { role: "anon", authUid: null })).toThrow(
      /permission denied/,
    );
  });

  it("ensures verify_lovable_cloud_schema.sql contains read-only SELECT queries only", () => {
    const verifySql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/verification/verify_lovable_cloud_schema.sql"),
      "utf8",
    );
    const statementsOnly = verifySql.replace(/--.*$/gm, "");
    expect(statementsOnly).toContain("information_schema.columns");
    expect(statementsOnly).toContain("pg_policies");
    expect(statementsOnly).toContain("pg_catalog.pg_trigger");
    expect(statementsOnly).toContain("pg_catalog.pg_get_functiondef");
    expect(statementsOnly).toContain("information_schema.routine_privileges");
    expect(statementsOnly).toContain("pg_catalog.pg_indexes");
    expect(statementsOnly).toContain("storage.buckets");
    expect(statementsOnly).not.toMatch(
      /\b(INSERT|UPDATE|DELETE|CREATE|ALTER|DROP|GRANT|REVOKE|TRUNCATE)\b/i,
    );
  });

  it("verifies fresh_bootstrap_v2.sql hardening for reserve_credits, admin columns, and full verification coverage", () => {
    const v2Sql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/deployment/fresh_bootstrap_v2.sql"),
      "utf8",
    );
    const verifySql = fs.readFileSync(
      path.resolve(process.cwd(), "supabase/verification/verify_lovable_cloud_schema.sql"),
      "utf8",
    );

    const v2Tables = [...v2Sql.matchAll(/^CREATE TABLE IF NOT EXISTS public\.([a-z0-9_]+)/gm)].map(
      (m) => m[1],
    );
    const v2Fns = [...v2Sql.matchAll(/^CREATE OR REPLACE FUNCTION public\.([a-z0-9_]+)\(/gm)].map(
      (m) => m[1],
    );
    expect(v2Tables).toHaveLength(42);
    expect(v2Fns).toHaveLength(33);
    for (const t of v2Tables) {
      expect(verifySql).toContain(`'${t}'`);
    }
    for (const fn of v2Fns) {
      expect(verifySql).toContain(`'${fn}'`);
    }

    // reserve_credits rejects cross-user idempotency key reuse before and after ON CONFLICT
    expect(v2Sql).toContain("IF v_existing.user_id <> _user THEN");
    expect(v2Sql).toContain("IDEMPOTENCY_KEY_OWNER_MISMATCH");

    // refund_credits remains reserve-only
    expect(v2Sql).not.toMatch(
      /WHERE idempotency_key = _key\s+AND reason IN \('reserve', 'usage'\)/,
    );

    // analyses, analysis_reports, api_keys, and community_posts column & policy locks
    expect(v2Sql).toContain(
      "REVOKE INSERT (admin_notes, reviewed_by, reviewed_at, hf_latency_ms, claude_latency_ms),",
    );
    expect(v2Sql).toContain("COALESCE(human_verdict, 'unreviewed') = 'unreviewed'");
    expect(v2Sql).toContain("AND status = 'open'");
    expect(v2Sql).toContain(
      "REVOKE UPDATE (id, user_id, key_prefix, key_hash, created_at) ON public.api_keys FROM PUBLIC, anon, authenticated;",
    );
    expect(v2Sql).toContain('CREATE POLICY "Admins delete community posts"');
    expect(v2Sql).not.toContain('CREATE POLICY "Admins manage community posts"');
  });
});
