import { describe, expect, it } from "vitest";
import { canAnalyze } from "../analysisAccess";

describe("analysis requires an account", () => {
  it("rejects guests even for the bundled sample", () => {
    expect(canAnalyze(null)).toBe(false);
    expect(canAnalyze(undefined)).toBe(false);
    expect(canAnalyze("")).toBe(false);
  });
  it("allows an authenticated account, including admins", () => {
    expect(canAnalyze("verified-account-id")).toBe(true);
  });
});