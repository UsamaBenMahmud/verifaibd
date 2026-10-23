# AGENTS.md

- Media verification goes through `runVerification` in `src/lib/receipts.server.ts` (used by `/api/analyze-image` and `/v1/verify`); it must never persist uploaded media — only hash, verdict, score, model version and timestamps. Why: process-and-delete is the product's core privacy promise.
- Receipts are signed with Ed25519 over the exact `signed_payload` string built by `canonicalPayload` in `src/lib/receiptCrypto.ts`; the key is derived from the `RECEIPT_SIGNING_SEED` secret and published at `/.well-known/verifai-keys.json`. Why: browsers verify the signature with WebCrypto, so the payload format must stay stable.
- Receipt, consent and API-usage tables are service-role only; reads go through server functions in `src/lib/trust.functions.ts`. Why: they hold delete-token hashes and usage data that must not be publicly queryable.
- API rate-limit numbers live in `src/lib/apiLimits.ts` and are covered by `src/lib/__tests__/trust.test.ts`. Why: one source of truth for docs and enforcement.
- Sign-in exists only for the `/developers` console; the public demo stays login-free.
- Unbuilt features are labeled "Planned"; never present invented metrics or capabilities.
