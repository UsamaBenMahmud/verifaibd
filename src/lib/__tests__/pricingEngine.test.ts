import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { quote, DEFAULT_PRICING as R } from "../pricingEngine";
import { probeMedia } from "../mediaProbe";

const v = (w: number, h: number, s: number, mb = 1) => quote(R, { kind: "video", width: w, height: h, seconds: s, bytes: mb * 1048576 });
const img = (w: number, h: number, mb = 1) => quote(R, { kind: "image", width: w, height: h, bytes: mb * 1048576 });
const c = (q: ReturnType<typeof quote>) => (q.ok ? q.credits : q.error);

describe("video pricing", () => {
  it("8 s 720p = 1", () => expect(c(v(1280, 720, 8))).toBe(1));
  it("20 s 720p = 2", () => expect(c(v(1280, 720, 20))).toBe(2));
  it("20 s 1080p = 4", () => expect(c(v(1920, 1080, 20))).toBe(4));
  it("30 s 1080p = 6", () => expect(c(v(1920, 1080, 30))).toBe(6));
  it("480p uses multiplier 1", () => expect(c(v(854, 480, 30))).toBe(3));
  it("portrait 1080x1920 counts as 1080p", () => expect(c(v(1080, 1920, 10))).toBe(2));
  it("4K rejected while unsupported", () => expect(c(v(3840, 2160, 10))).toBe("UNSUPPORTED_RESOLUTION"));
  it("surcharge only when enabled", () => {
    expect(c(v(1280, 720, 10, 20))).toBe(1);
    expect(c(quote({ ...R, video_surcharge_enabled: true }, { kind: "video", width: 1280, height: 720, seconds: 10, bytes: 20 * 1048576 }))).toBe(2);
  });
});

describe("image pricing", () => {
  it("up to 2 MP = 1", () => expect(c(img(1600, 1200))).toBe(1));
  it("2-8 MP = 2", () => expect(c(img(3000, 2000))).toBe(2));
  it("above 8 MP = 3", () => expect(c(img(4000, 3000))).toBe(3));
  it("standard 9:16 not surcharged", () => expect(c(img(1080, 1920))).toBe(2));
  it("extreme aspect rejected", () => expect(c(img(5000, 500))).toBe("EXTREME_ASPECT"));
  it("image surcharge over 5 MB when enabled", () => expect(c(quote({ ...R, image_surcharge_enabled: true }, { kind: "image", width: 1000, height: 1000, bytes: 6 * 1048576 }))).toBe(2));
});

describe("media probe", () => {
  it("reads the sample mp4", () => {
    const p = probeMedia(new Uint8Array(readFileSync("public/samples/sample-interview.mp4")));
    expect(p?.width).toBeGreaterThan(0);
    expect(p?.seconds).toBeGreaterThan(0);
  });
  it("reads a PNG header", () => {
    const b = new Uint8Array(32); b.set([0x89, 0x50, 0x4e, 0x47]); b.set([0, 0, 2, 0], 16); b.set([0, 0, 1, 0], 20);
    expect(probeMedia(b)).toEqual({ width: 512, height: 256 });
  });
});
