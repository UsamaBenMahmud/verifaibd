import { describe, it, expect } from "vitest";
import { canonicalPayload, sha256Hex, b64url, verifySignature } from "../receiptCrypto";
import { isOverLimit, LIVE_LIMIT_PER_HOUR, SANDBOX_LIMIT_PER_HOUR } from "../apiLimits";

describe("receipts", () => {
  it("a signed receipt verifies, and a tampered one does not", async () => {
    const kp = (await crypto.subtle.generateKey({ name: "Ed25519" }, true, ["sign", "verify"])) as CryptoKeyPair;
    const x = ((await crypto.subtle.exportKey("jwk", kp.publicKey)) as JsonWebKey).x!;
    const payload = canonicalPayload({ id: "a", media_sha256: "h", verdict: "REAL", score: 0.25, model_version: "m", created_at: "t", key_id: "k" });
    const sig = b64url(new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, kp.privateKey, new TextEncoder().encode(payload))));
    expect(await verifySignature(payload, sig, x)).toBe(true);
    expect(await verifySignature(payload.replace("REAL", "FAKE"), sig, x)).toBe(false);
  });
  it("file hash matches only identical bytes", async () => {
    const a = await sha256Hex(new TextEncoder().encode("video-bytes"));
    expect(a).toBe(await sha256Hex(new TextEncoder().encode("video-bytes")));
    expect(a).not.toBe(await sha256Hex(new TextEncoder().encode("video-bytez")));
  });
});

describe("API rate limits", () => {
  it("live keys allow 30 per hour", () => {
    expect(LIVE_LIMIT_PER_HOUR).toBe(30);
    expect(isOverLimit(29, false)).toBe(false);
    expect(isOverLimit(30, false)).toBe(true);
  });
  it("sandbox key allows 10 per hour", () => {
    expect(SANDBOX_LIMIT_PER_HOUR).toBe(10);
    expect(isOverLimit(9, true)).toBe(false);
    expect(isOverLimit(10, true)).toBe(true);
  });
});
