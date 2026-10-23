// Browser + server safe helpers for receipts (WebCrypto only).
export type ReceiptFields = {
  id: string;
  media_sha256: string;
  verdict: string;
  score: number;
  model_version: string;
  created_at: string;
  key_id: string;
};

/** Deterministic JSON: fixed key order. This exact string is what gets signed. */
export function canonicalPayload(r: ReceiptFields): string {
  return JSON.stringify({
    id: r.id,
    media_sha256: r.media_sha256,
    verdict: r.verdict,
    score: r.score,
    model_version: r.model_version,
    created_at: r.created_at,
    key_id: r.key_id,
  });
}

export async function sha256Hex(bytes: Uint8Array | ArrayBuffer): Promise<string> {
  const d = await crypto.subtle.digest("SHA-256", bytes as BufferSource);
  return Array.from(new Uint8Array(d)).map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function b64url(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(s: string): Uint8Array {
  const p = s.replace(/-/g, "+").replace(/_/g, "/") + "===".slice((s.length + 3) % 4);
  const bin = atob(p);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

export async function verifySignature(payload: string, signatureB64: string, publicX: string): Promise<boolean> {
  try {
    const key = await crypto.subtle.importKey("jwk", { kty: "OKP", crv: "Ed25519", x: publicX }, { name: "Ed25519" }, false, ["verify"]);
    return await crypto.subtle.verify({ name: "Ed25519" }, key, fromB64url(signatureB64) as BufferSource, new TextEncoder().encode(payload));
  } catch {
    return false;
  }
}
