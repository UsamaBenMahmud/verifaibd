import { describe, it, expect } from "vitest";
import { normalizeSpaceOutput, verdictFor } from "../report";
import { isOverWebLimit, WEB_LIMIT_PER_HOUR, WEB_MAX_BYTES, WEB_MAX_SECONDS } from "../apiLimits";

describe("Space output normalizer", () => {
  it("parses the Space's text output and keeps only returned fields", () => {
    const r = normalizeSpaceOutput({ data: ["Result: REAL\nFake Probability: 0.2535\nFrames: 50\n"] }, "m");
    expect(r).toEqual({ verdict: "real", score: 0.2535, model_version: "m", frames_analyzed: 50, space_verdict_text: "REAL" });
    expect(r).not.toHaveProperty("signals");
    expect(r).not.toHaveProperty("frame_scores");
  });
  it("keeps optional JSON fields only when present", () => {
    const r = normalizeSpaceOutput({ score: 0.9, frame_scores: [{ t: 1, p_fake: 0.8 }], signals: { visual: 0.7 } }, "m")!;
    expect(r.verdict).toBe("fake");
    expect(r.frame_scores).toEqual([{ t: 1, p_fake: 0.8 }]);
    expect(r.signals).toEqual({ visual: 0.7 });
  });
  it("returns null when the Space gives no probability", () => {
    expect(normalizeSpaceOutput({ data: ["something went wrong"] }, "m")).toBeNull();
  });
  it("uses 0.4–0.6 as the uncertain band", () => {
    expect(verdictFor(0.6)).toBe("fake");
    expect(verdictFor(0.5)).toBe("uncertain");
    expect(verdictFor(0.4)).toBe("real");
  });
});

describe("web analysis limits", () => {
  it("allows 5 analyses per hour per visitor", () => {
    expect(WEB_LIMIT_PER_HOUR).toBe(5);
    expect(isOverWebLimit(4)).toBe(false);
    expect(isOverWebLimit(5)).toBe(true);
  });
  it("caps uploads at 25 MB and 30 seconds", () => {
    expect(WEB_MAX_BYTES).toBe(25 * 1024 * 1024);
    expect(WEB_MAX_SECONDS).toBe(30);
  });
});
