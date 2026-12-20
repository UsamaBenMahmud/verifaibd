// Server-only Ed25519 verification receipt signing for chat image forensics.
// Mirrors `src/lib/receipts.server.ts` key derivation (`RECEIPT_SIGNING_SEED`) and
// `canonicalPayload` format from `src/lib/receiptCrypto.ts` so `/.well-known/verifai-keys.json`
// verifies chat image receipts cleanly with WebCrypto.
import { b64url, canonicalPayload, sha256Hex } from "@/lib/receiptCrypto";
import type { ImageAuthenticityAssessment } from "./imageForensics";
import type { ChatImageReceiptSummary } from "./types";

const PKCS8_PREFIX = new Uint8Array([
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20,
]);

export function mapImageAssessmentToReceiptVerdict(
  assessment: ImageAuthenticityAssessment,
): "LIKELY_FAKE" | "LIKELY_REAL" | "UNCERTAIN" | null {
  if (assessment === "LIKELY_AI_GENERATED") return "LIKELY_FAKE";
  if (assessment === "LIKELY_HUMAN_CAPTURED") return "LIKELY_REAL";
  if (assessment === "UNCERTAIN") return "UNCERTAIN";
  return null;
}

export async function deriveEd25519ReceiptKeyPair(seedSecret: string) {
  const seed = new Uint8Array(
    await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seedSecret)),
  );
  const pkcs8 = new Uint8Array(PKCS8_PREFIX.length + 32);
  pkcs8.set(PKCS8_PREFIX);
  pkcs8.set(seed, PKCS8_PREFIX.length);
  const privateKey = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, true, [
    "sign",
  ]);
  const jwk = (await crypto.subtle.exportKey("jwk", privateKey)) as JsonWebKey;
  const x = jwk.x;
  if (!x) throw new Error("Receipt signing public key unavailable");
  const kidHash = await sha256Hex(new TextEncoder().encode(x));
  const keyId = `vfai-ed25519-${kidHash.slice(0, 12)}`;
  return { privateKey, keyId, publicX: x };
}

export async function signImageVerificationReceipt(input: {
  mediaSha256: string;
  assessment: ImageAuthenticityAssessment;
  aiProbability: number | null;
  modelVersion: string;
  analyzedAt: string;
  seed?: string;
}): Promise<ChatImageReceiptSummary | null> {
  const verdict = mapImageAssessmentToReceiptVerdict(input.assessment);
  if (!verdict || input.aiProbability === null || !Number.isFinite(input.aiProbability)) {
    return null;
  }

  const seed = (input.seed ?? process.env.RECEIPT_SIGNING_SEED ?? "").trim();
  if (!seed) {
    return null;
  }

  const { privateKey, keyId } = await deriveEd25519ReceiptKeyPair(seed);
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const score = Number(Math.max(0, Math.min(1, input.aiProbability)).toFixed(4));
  const payload = canonicalPayload({
    id,
    media_sha256: input.mediaSha256,
    verdict,
    score,
    model_version: input.modelVersion,
    created_at: createdAt,
    key_id: keyId,
  });

  const sig = new Uint8Array(
    await crypto.subtle.sign({ name: "Ed25519" }, privateKey, new TextEncoder().encode(payload)),
  );
  const signedAt = new Date().toISOString();

  return {
    id,
    verdict,
    score,
    model_version: input.modelVersion,
    created_at: createdAt,
    analyzed_at: input.analyzedAt,
    signed_at: signedAt,
    signature: b64url(sig),
    key_id: keyId,
    signed_payload: payload,
  };
}
