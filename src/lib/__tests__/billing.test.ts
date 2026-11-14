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
