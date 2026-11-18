import { describe, it, expect } from "vitest";
import { analysisCost, DEFAULT_RULES, withCredits, webhookBackoffMs, referralAllowed, monthlyGrantKey, isLowBalance, grossMarginPct } from "../credits";

function fakeDb(start: number) {
  const ledger: { key: string; delta: number; reason: string }[] = [{ key: "seed", delta: start, reason: "grant" }];
  const bal = () => ledger.reduce((s, x) => s + x.delta, 0);
  const rpc = async (fn: string, a: Record<string, any>) => {
    if (fn === "reserve_credits") {
      if (bal() < a._amount) return { error: { message: "INSUFFICIENT_CREDITS" } };
      ledger.push({ key: a._key, delta: -a._amount, reason: "reserve" }); return { error: null, data: bal() };
    }
    if (fn === "consume_credits") { ledger.find((x) => x.key === a._key)!.reason = "usage"; return { error: null }; }
    if (fn === "refund_credits") { const r = ledger.find((x) => x.key === a._key)!; if (!ledger.some((x) => x.key === a._key + ":refund")) ledger.push({ key: a._key + ":refund", delta: -r.delta, reason: "refund" }); return { error: null }; }
    return { error: null };
  };
  return { rpc, bal };
}

describe("credits", () => {
  it("1 credit per analysis up to 30 seconds", () => {
    expect(analysisCost(DEFAULT_RULES, 30)).toBe(1);
    expect(analysisCost(DEFAULT_RULES, 31)).toBe(2);
    expect(analysisCost(DEFAULT_RULES, null)).toBe(1);
  });
  it("failed analysis refunds the credit", async () => {
    const db = fakeDb(5);
    await expect(withCredits(db.rpc, { userId: "u", amount: 1, key: "k1" }, async () => { throw new Error("HF_TIMEOUT"); })).rejects.toThrow("HF_TIMEOUT");
    expect(db.bal()).toBe(5);
  });
  it("successful analysis consumes the credit", async () => {
    const db = fakeDb(5);
    await withCredits(db.rpc, { userId: "u", amount: 1, key: "k2" }, async () => ({ value: 1, ref: "r" }));
    expect(db.bal()).toBe(4);
  });
  it("empty balance is rejected", async () => {
    const db = fakeDb(0);
    await expect(withCredits(db.rpc, { userId: "u", amount: 1, key: "k3" }, async () => ({ value: 1, ref: "r" }))).rejects.toThrow("INSUFFICIENT_CREDITS");
  });
  it("webhook backoff doubles from 1 minute", () => { expect(webhookBackoffMs(1)).toBe(60_000); expect(webhookBackoffMs(3)).toBe(240_000); });
  it("referral bonuses are capped", () => { expect(referralAllowed(9, { bonus: 5, max_bonuses_per_user: 10 })).toBe(true); expect(referralAllowed(10, { bonus: 5, max_bonuses_per_user: 10 })).toBe(false); });
  it("one monthly grant per month", () => { expect(monthlyGrantKey("u", new Date("2026-11-14T00:00:00Z"))).toBe("grant:u:2026-11"); });
  it("low balance at 20% of grant", () => { expect(isLowBalance(2, DEFAULT_RULES)).toBe(true); expect(isLowBalance(3, DEFAULT_RULES)).toBe(false); });
  it("margin hidden with no revenue", () => { expect(grossMarginPct(0, 1)).toBeNull(); expect(grossMarginPct(100, 25)).toBe(75); });
});

describe("admin unlimited credits", () => {
  it("never reserves or charges credits for admins", async () => {
    const calls: string[] = [];
    const rpc = async (fn: string) => { calls.push(fn); return { error: null, data: 0 }; };
    const r = await withCredits(rpc, { userId: "admin", amount: 50, key: "a1", unlimited: true }, async () => ({ value: "ok", ref: "r" }));
    expect(r.value).toBe("ok");
    expect(calls).toEqual([]);
  });
});
