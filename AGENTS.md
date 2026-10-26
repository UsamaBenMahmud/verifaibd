# AGENTS.md

- Media verification goes through `runVerification` in `src/lib/receipts.server.ts` (used by `/api/analyze-image`, `/v1/analyze` and its alias `/v1/verify`); it runs on TanStack server routes, not Supabase Edge Functions, and the media stays in memory; it must never persist uploaded media — only hash, verdict, score, model version and timestamps. Why: process-and-delete is the product's core privacy promise.
- Receipts are signed with Ed25519 over the exact `signed_payload` string built by `canonicalPayload` in `src/lib/receiptCrypto.ts`; the key is derived from the `RECEIPT_SIGNING_SEED` secret and published at `/.well-known/verifai-keys.json`. Why: browsers verify the signature with WebCrypto, so the payload format must stay stable.
- Receipt, consent and API-usage tables are service-role only; reads go through server functions in `src/lib/trust.functions.ts`. Why: they hold delete-token hashes and usage data that must not be publicly queryable.
- Space output is mapped by `normalizeSpaceOutput` in `src/lib/report.ts`; report blocks render only fields it returns. Why: the report must never show data the model did not produce.
- API and web rate-limit/upload-limit numbers live in `src/lib/apiLimits.ts` and are covered by `src/lib/__tests__/trust.test.ts`. Why: one source of truth for docs and enforcement.
- Sign-in exists only for the `/developers` console; the public Analyze page stays login-free.
- Brand colors are tokens in `src/styles.css`; the legacy `cyan` utility name maps to the primary accent, and `real`/`fake`/`uncertain` are reserved for verdicts. Why: one palette swap point.
- Unbuilt features are labeled "Planned"; never present invented metrics or capabilities.
