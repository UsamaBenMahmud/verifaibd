import { describe, it, expect } from "vitest";
import { impactFromCounts, badgeHtml, pilotSchema, IMPACT_MIN_ANALYSES } from "@/lib/pilot";

describe("impact stats", () => {
  it("hides the section with no analyses", () => {
    expect(impactFromCounts({ fake: 0, real: 0, uncertain: 0 })).toEqual({ phase: "none" });
  });
  it("shows Pilot phase below 20 analyses", () => {
    expect(IMPACT_MIN_ANALYSES).toBe(20);
    expect(impactFromCounts({ fake: 10, real: 9, uncertain: 0 })).toMatchObject({ phase: "pilot", total: 19 });
  });
  it("shows numbers at 20 analyses", () => {
    expect(impactFromCounts({ fake: 10, real: 8, uncertain: 2 })).toMatchObject({ phase: "live", total: 20 });
  });
});

describe("embed badge", () => {
  it("states verdict, date and that it is an estimate", () => {
    const h = badgeHtml({ url: "https://x/report/1", verdict: "uncertain", date: "2026-10-26T10:00:00Z" });
    expect(h).toContain("Uncertain");
    expect(h).toContain("2026-10-26");
    expect(h).toContain("Automated estimate, not proof");
  });
});

describe("pilot form", () => {
  const ok = { name: "A", organization: "B", org_type: "ngo", use_case: "Check viral clips", email: "a@b.co", consent: true };
  it("accepts a valid lead", () => expect(pilotSchema.safeParse(ok).success).toBe(true));
  it("rejects without consent", () => expect(pilotSchema.safeParse({ ...ok, consent: false }).success).toBe(false));
  it("rejects a bad email", () => expect(pilotSchema.safeParse({ ...ok, email: "nope" }).success).toBe(false));
});
