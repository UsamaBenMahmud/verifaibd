import { describe, it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";
import { quoteUpload } from "../pricing.server";
import { DEFAULT_PRICING } from "../pricingEngine";
import { probeMedia } from "../mediaProbe";

// A WebM header with a 640×360 video track and no Duration element.
const webm = new Uint8Array([0x1a,0x45,0xdf,0xa3,0x80,0x18,0x53,0x80,0x67,0x8f,0x16,0x54,0xae,0x6b,0x8a,0xae,0x88,0xe0,0x86,0xb0,0x82,0x02,0x80,0xba,0x82,0x01,0x68]);
const file = () => new File([webm], "clip.webm", { type: "video/webm" });
const form = (fields: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(fields)) f.set(k, v);
  return f;
};

describe("extension upload pricing", () => {
  it("detects dimensions when MP4 metadata is beyond the initial header window", async () => {
    const source = new Uint8Array(readFileSync("public/samples/sample-interview.mp4"));
    const boxes: Uint8Array[] = [];
    for (let offset = 0; offset + 8 <= source.length;) {
      const size = new DataView(source.buffer, source.byteOffset + offset, 4).getUint32(0);
      if (size < 8 || offset + size > source.length) break;
      boxes.push(source.slice(offset, offset + size));
      offset += size;
    }
    const typeOf = (box: Uint8Array) => String.fromCharCode(...box.slice(4, 8));
    const ftyp = boxes.find((box) => typeOf(box) === "ftyp");
    const moov = boxes.find((box) => typeOf(box) === "moov");
    expect(ftyp).toBeDefined();
    expect(moov).toBeDefined();
    if (!ftyp || !moov) throw new Error("Sample MP4 is missing required metadata boxes");

    const padding = new Uint8Array(4 * 1024 * 1024 + 8);
    new DataView(padding.buffer).setUint32(0, padding.length);
    padding.set([0x66, 0x72, 0x65, 0x65], 4); // free box
    const parts = [ftyp, padding, moov, ...boxes.filter((box) => box !== ftyp && box !== moov)].map((part) => {
      const copy = new Uint8Array(part.byteLength);
      copy.set(part);
      return copy.buffer;
    });
    const delayed = new File(parts, "delayed-metadata.mp4", { type: "video/mp4" });
    expect(probeMedia(new Uint8Array(await delayed.slice(0, 4 * 1024 * 1024).arrayBuffer()))).toBeNull();
    const q = await quoteUpload(delayed, null, DEFAULT_PRICING);
    expect(q.ok && q.credits).toBe(1);
    expect(q.media?.width).toBe(640);
    expect(q.media?.height).toBe(360);
  });

  it("a five-second durationless 720p-or-less recording costs 1, not 3", async () => {
    expect(probeMedia(webm)?.seconds).toBeUndefined();
    const q = await quoteUpload(file(), form({ video_seconds: "5", video_width: "640", video_height: "360" }), DEFAULT_PRICING);
    expect(q.ok && q.credits).toBe(1);
  });
  it("a converted small image costs 1, not the 30-second video charge", async () => {
    const q = await quoteUpload(file(), form({ media_kind: "image", image_width: "1600", image_height: "1200", image_bytes: "100000" }), DEFAULT_PRICING);
    expect(q.ok && q.credits).toBe(1);
  });
  it("uses original megapixels rather than the scaled clip dimensions", async () => {
    const q = await quoteUpload(file(), form({ media_kind: "image", image_width: "4000", image_height: "3000", image_bytes: "100000" }), DEFAULT_PRICING);
    expect(q.ok && q.credits).toBe(3);
  });
  it("background forwards original image metadata and a zero-cost preflight cap", async () => {
    let listener: (msg: unknown, sender: unknown, reply: (r: unknown) => void) => void = () => {};
    let sent: FormData | undefined;
    runInNewContext(readFileSync("extension/background.js", "utf8"), {
      chrome: {
        runtime: { onMessage: { addListener: (fn: typeof listener) => { listener = fn; } }, onInstalled: { addListener() {} } },
        tabs: { onUpdated: { addListener() {} } }, contextMenus: { onClicked: { addListener() {} } },
        storage: { local: { get: async () => ({ key: "test-key" }) } },
      },
      Uint8Array, FormData, File, atob, Number,
      fetch: async (_url: string, init: RequestInit) => {
        sent = init.body as FormData;
        return Response.json({ code: "PRICE_CHANGED", credits: 1 }, { status: 409 });
      },
    });
    const reply = await new Promise((resolve) => listener({ type: "analyze", b64: btoa(String.fromCharCode(...webm)), media: { media_kind: "image", image_width: 1600, image_height: 1200, image_bytes: 100000 } }, {}, resolve));
    expect(sent?.get("max_credits")).toBe("0");
    expect(sent?.get("image_width")).toBe("1600");
    expect(sent?.get("image_height")).toBe("1200");
    expect(sent?.get("image_bytes")).toBe("100000");
    expect(sent?.get("media_kind")).toBe("image");
    expect(reply).toEqual({ ok: true, d: { code: "PRICE_CHANGED", credits: 1 } });
  });
});