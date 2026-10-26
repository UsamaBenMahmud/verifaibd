# AGENTS.md

- Media verification goes through `runVerification` in `src/lib/receipts.server.ts` (used by `/api/analyze-image`, `/v1/analyze` and its alias `/v1/verify`); it runs on TanStack server routes, not Supabase Edge Functions, and the media stays in memory; it must never persist uploaded media — only hash, verdict, score, model version and timestamps. Why: process-and-delete is the product's core privacy promise.
- Receipts are signed with Ed25519 over the exact `signed_payload` string built by `canonicalPayload` in `src/lib/receiptCrypto.ts`; the key is derived from the `RECEIPT_SIGNING_SEED` secret and published at `/.well-known/verifai-keys.json`. Why: browsers verify the signature with WebCrypto, so the payload format must stay stable.
- Receipt, consent and API-usage tables are service-role only; reads go through server functions in `src/lib/trust.functions.ts`. Why: they hold delete-token hashes and usage data that must not be publicly queryable.
- Space output is mapped by `normalizeSpaceOutput` in `src/lib/report.ts`; report blocks render only fields it returns. Why: the report must never show data the model did not produce.
- API and web rate-limit/upload-limit numbers, the shared upload error message and the receipt verdict bands live in `src/lib/apiLimits.ts` and are covered by `src/lib/__tests__/trust.test.ts`. Why: one source of truth for docs and enforcement.
- Sign-in exists only for the `/developers` console; the public Analyze page stays login-free.
- Brand colors are tokens in `src/styles.css`; the legacy `cyan` utility name maps to the primary accent, and `real`/`fake`/`uncertain` are reserved for verdicts. Why: one palette swap point.
- Unbuilt features are labeled "Planned"; never present invented metrics or capabilities.
- `/v1/analyze` and `/v1/verify` share `src/lib/apiHandler.server.ts`; sandbox keys (`vfai_test_…`) are issued per visitor by `/api/sandbox-key`, stored hashed in `sandbox_keys` and expire. Why: no shared public key that anyone can exhaust.
- Security headers (CSP etc.) are added in `src/server.ts`; new external hosts the browser calls must be added to its CSP. Why: one place for response hardening.
- Every route sets `staticData.sitemap`; `/sitemap.xml` is derived from the router. Why: sitemap stays in sync with pages.
- Server logs must never include IPs, emails or file names — log short error messages only.
- Pilot leads, human-review tickets, impact stats and status history go through `src/lib/pilot.functions.ts`; shared rules (form schema, 20-analysis "Pilot phase" threshold, badge HTML) live in `src/lib/pilot.ts` and are covered by `src/lib/__tests__/pilot.test.ts`. Why: public pages only ever see aggregated totals.
- Model uptime comes from `health_checks`, written hourly by pg_cron calling `/api/public/health-tick` (deduped to one row per 5 min). Why: the status page shows only stored, real checks.
- `/admin/leads` checks `is_admin` server-side on every call; the page itself is noindex and client-only.
- The browser extension source lives in `extension/` and ships as `public/verifai-extension.zip`; rebuild the zip after editing it. It calls `/v1/analyze` with the user's own API key. Why: no separate backend path for the extension.
