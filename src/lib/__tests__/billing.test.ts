import { describe, it, expect } from "vitest";
import { creditsForItems, canManageTeam, CREDITS_PER_PRICE } from "@/lib/billing";

describe("billing", () => {
  it("Pilot plan adds 100 credits", () => expect(CREDITS_PER_PRICE.pilot_monthly).toBe(100));
  it("credit pack adds 100 credits per unit", () => expect(creditsForItems([{ priceId: "credits_100_once", quantity: 3 }])).toBe(300));
  it("unknown prices grant nothing", () => expect(creditsForItems([{ priceId: "other", quantity: 5 }])).toBe(0));
  it("only owners and admins manage teams", () => {
    expect(canManageTeam("owner")).toBe(true); expect(canManageTeam("admin")).toBe(true); expect(canManageTeam("member")).toBe(false);
  });
});

import { grantFor, PLANS, PACKS } from "../billing";
describe("SaaS plans and packs", () => {
  it("Plus = 100, Pro = 450 monthly credits", () => {
    expect(CREDITS_PER_PRICE.plus_monthly).toBe(100);
    expect(CREDITS_PER_PRICE.pro_monthly).toBe(450);
  });
  it("packs 50/150/350 at ৳199/499/999", () => {
    expect(PACKS.map((p) => [p.credits, p.bdt])).toEqual([[50, 199], [150, 499], [350, 999]]);
    expect(PLANS.map((p) => p.bdt)).toEqual([299, 999]);
  });
  it("subscription credits keyed per period and expire at period end", () => {
    const a = grantFor("sandbox", { id: "txn_1", subscriptionId: "sub_1", periodStart: "2026-11-01", periodEnd: "2026-12-01" }, ["plus_monthly"]);
    const b = grantFor("sandbox", { id: "txn_2", subscriptionId: "sub_1", periodStart: "2026-11-01", periodEnd: "2026-12-01" }, ["plus_monthly"]);
    expect(a.key).toBe(b.key);
    expect(a).toMatchObject({ source: "subscription", expiresAt: "2026-12-01" });
  });
  it("packs never expire", () => {
    expect(grantFor("live", { id: "txn_9" }, ["credits_50_once"])).toEqual({ key: "paddle:live:txn_9", source: "purchased", expiresAt: null });
  });
});
