// Server-only: Ed25519 receipt signing + the shared verify pipeline.
// The media file is held in memory only and dropped in a finally block;
// only its SHA-256, verdict, score, model version and timestamps are stored.
import { classifyViaSpace, generateBilingualExplanation, HF_MODEL } from "./pipeline.server";
import { canonicalPayload, sha256Hex, b64url } from "./receiptCrypto";
import { receiptVerdict } from "./apiLimits";
import { normalizeSpaceOutput, verdictFor, type Report } from "./report";

const PKCS8_PREFIX = new Uint8Array([0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04, 0x22, 0x04, 0x20]);

async function getKeys() {
  const seedSecret = process.env.RECEIPT_SIGNING_SEED;
  if (!seedSecret) throw new Error("RECEIPT_SIGNING_SEED not configured");
  const seed = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(seedSecret)));
  const pkcs8 = new Uint8Array(PKCS8_PREFIX.length + 32);
  pkcs8.set(PKCS8_PREFIX);
  pkcs8.set(seed, PKCS8_PREFIX.length);
  const privateKey = await crypto.subtle.importKey("pkcs8", pkcs8, { name: "Ed25519" }, true, ["sign"]);
  const jwk = (await crypto.subtle.exportKey("jwk", privateKey)) as JsonWebKey;
  const x = jwk.x;
  if (!x) throw new Error("Signing public key unavailable");
  const kidHash = await sha256Hex(new TextEncoder().encode(x));
  const keyId = `vfai-ed25519-${kidHash.slice(0, 12)}`;
  return { privateKey, publicJwk: { kty: "OKP", crv: "Ed25519", x, kid: keyId, alg: "EdDSA", use: "sig" }, keyId };
}

export async function publicKeySet() {
  const { publicJwk } = await getKeys();
  return { keys: [publicJwk] };
}

export type VerifyOutcome = {
  receipt_id: string;
  verdict: "LIKELY_FAKE" | "LIKELY_REAL" | "UNCERTAIN";
  score: number; // fake probability 0..1
  model_version: string;
  media_sha256: string;
  created_at: string;
  delete_token?: string;
  analysis: Record<string, unknown>;
};

export async function runVerification(opts: {
  file: File;
  consentId?: string | null;
  consentAt?: string | null;
  source: "web" | "api" | "sandbox";
  withExplanation: boolean;
  userId?: string | null;
  apiKeyId?: string | null;
}): Promise<VerifyOutcome> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  let file: File | null = opts.file;
  let mediaSha = "";
  let spaceResult: Awaited<ReturnType<typeof classifyViaSpace>>;
  let analyzedAt: string;
  let deletedAt: string;
  let processingMs = 0;
  try {
    mediaSha = await sha256Hex(new Uint8Array(await file.arrayBuffer()));
    const t0 = Date.now();
    spaceResult = await classifyViaSpace(file);
    processingMs = Date.now() - t0;
    analyzedAt = new Date().toISOString();
  } finally {
    // Process-and-delete: drop our only reference to the media, success or error.
    file = null;
    deletedAt = new Date().toISOString();
  }

  const fake = spaceResult.fake;
  const binary: "FAKE" | "REAL" = fake >= 0.5 ? "FAKE" : "REAL";
  const verdict = receiptVerdict(fake);
  const score = Number(fake.toFixed(4));

  const report: Report = normalizeSpaceOutput(spaceResult.raw, HF_MODEL) ?? { verdict: verdictFor(fake), score, model_version: HF_MODEL };
  report.processing_ms = processingMs;

  const { privateKey, keyId } = await getKeys();
  const id = crypto.randomUUID();
  const createdAt = new Date().toISOString();
  const payload = canonicalPayload({ id, media_sha256: mediaSha, verdict, score, model_version: HF_MODEL, created_at: createdAt, key_id: keyId });
  const sig = new Uint8Array(await crypto.subtle.sign({ name: "Ed25519" }, privateKey, new TextEncoder().encode(payload)));
  const signedAt = new Date().toISOString();

  let deleteToken: string | undefined;
  let deleteHash: string | null = null;
  if (opts.source === "web") {
    deleteToken = b64url(crypto.getRandomValues(new Uint8Array(24)));
    deleteHash = await sha256Hex(new TextEncoder().encode(deleteToken));
  }

  const { error } = await supabaseAdmin.from("verification_receipts").insert({
    id,
    media_sha256: mediaSha,
    verdict,
    score,
    model_version: HF_MODEL,
    created_at: createdAt,
    signature: b64url(sig),
    key_id: keyId,
    signed_payload: payload,
    consent_id: opts.consentId ?? null,
    consent_at: opts.consentAt ?? null,
    analyzed_at: analyzedAt,
    media_deleted_at: deletedAt,
    signed_at: signedAt,
    source: opts.source,
    delete_token_hash: deleteHash,
    report: report as never,
    user_id: opts.userId ?? null,
    api_key_id: opts.apiKeyId ?? null,
  });
  if (error) throw new Error(`Receipt save failed: ${error.message}`);

  const analysis: Record<string, unknown> = {
    id,
    trust_score: Math.round((1 - fake) * 100),
    fake_probability: score,
    real_probability: Number((1 - fake).toFixed(4)),
    verdict_label: binary,
    verdict: binary === "FAKE" ? "Likely Deepfake" : "Likely Authentic",
    verdict_bn: binary === "FAKE" ? "সম্ভবত ডিপফেক" : "সম্ভবত আসল",
    confidence: Math.round((binary === "FAKE" ? fake : 1 - fake) * 100),
    model_version: HF_MODEL,
    fake_percent: Math.round(fake * 1000) / 10,
    real_percent: Math.round((1 - fake) * 1000) / 10,
    raw_hf: { model: HF_MODEL, raw: spaceResult.raw, label: verdict, confidences: [{ label: "FAKE", confidence: fake }, { label: "REAL", confidence: 1 - fake }] },
    receipt_id: id,
    report,
    delete_token: deleteToken,
    ledger: { consent_at: opts.consentAt ?? null, analyzed_at: analyzedAt, media_deleted_at: deletedAt, signed_at: signedAt },
  };

  let report_explanation: { en: string; bn: string } | null = null;
  if (opts.withExplanation) {
    const key = process.env.LOVABLE_API_KEY;
    if (key) {
      try {
        const ai = await generateBilingualExplanation({
          trust_score: analysis.trust_score as number,
          fake_probability: score,
          real_probability: 1 - score,
          verdict: report.verdict === "uncertain" ? "Uncertain" : report.verdict === "fake" ? "Likely Fake" : "Likely Real",
          verdict_bn: report.verdict === "uncertain" ? "অনিশ্চিত" : report.verdict === "fake" ? "সম্ভবত ভুয়া" : "সম্ভবত আসল",
          verdict_label: binary,
          confidence: analysis.confidence as number,
          model_version: HF_MODEL,
        }, key, report);
        analysis.explanation_en = ai.en;
        analysis.explanation_bn = ai.bn;
        analysis.risk_factors = ai.risk_factors;
        report_explanation = { en: ai.en, bn: ai.bn };
      } catch (e) {
        console.error("[explain]", e instanceof Error ? e.message.slice(0, 200) : "error");
      }
    }
  }

  if (report_explanation) {
    await supabaseAdmin.from("verification_receipts").update({ report: { ...report, explanation: report_explanation } as never }).eq("id", id);
  }

  return { receipt_id: id, verdict, score, model_version: HF_MODEL, media_sha256: mediaSha, created_at: createdAt, delete_token: deleteToken, analysis };
}
