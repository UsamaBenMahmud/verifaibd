# VerifAI Final Pre-Deployment Security Review (`ysneikxgxrgibapajuur`)

**Review Date:** 2026-12-15 (Updated after Final V2 Hardening Pass)  
**Target Supabase Project:** `ysneikxgxrgibapajuur` (`https://ysneikxgxrgibapajuur.supabase.co`)  
**Files Reviewed & Hardened:**
1. [`supabase/deployment/fresh_bootstrap_v2.sql`](../supabase/deployment/fresh_bootstrap_v2.sql)
2. [`docs/FRESH_DATABASE_BOOTSTRAP_PLAN_v2.md`](./FRESH_DATABASE_BOOTSTRAP_PLAN_v2.md)
3. [`docs/V2_APPLICATION_COMPATIBILITY_AUDIT.md`](./V2_APPLICATION_COMPATIBILITY_AUDIT.md)
4. [`supabase/verification/verify_lovable_cloud_schema.sql`](../supabase/verification/verify_lovable_cloud_schema.sql)

**Execution Notice:** All checks were static SQL/code audits and local automated builds/tests. **No SQL was executed against live PostgreSQL**, no Edge Functions were deployed, and live PostgreSQL runtime behavior remains unverified until staging execution on empty `ysneikxgxrgibapajuur`.

---

## Overall Verdict: **READY FOR STAGING**

All **CRITICAL** and **HIGH** security findings — plus all SQL/code compatibility and defense-in-depth hardening items identified in the pre-deployment review — are **RESOLVED**. Remaining open items are operational environment/execution steps intentionally deferred until your approval (`[MEDIUM-01]` live staging SQL run, `[MEDIUM-02]` production hosting/CI env vars, `[MEDIUM-03]` post-bootstrap `types.ts` regeneration).

---

## 1. Static SQL & Schema Inventory Verification

Verified directly against [`supabase/deployment/fresh_bootstrap_v2.sql`](../supabase/deployment/fresh_bootstrap_v2.sql) after final hardening edits:
- **Transaction Framing:** Single `BEGIN; ... COMMIT;` block (`STARTS_WITH_BEGIN=True`, `ENDS_WITH_COMMIT=True`).
- **Lexical Balance:** `33` balanced `$$` dollar-quote pairs, `0` unmatched parentheses (`PAREN_DIFF=0` outside string literals and comments).
- **Object Counts Verified:**
  - **42** `public` tables (`42/42` have `ENABLE ROW LEVEL SECURITY`)
  - **2** `public` views (`public_analyses`, `public_feed`, both `WITH (security_invoker = true)`)
  - **3** `storage.buckets` entries (`uploads` private, `presentations` public, `team-avatars` public)
  - **33** functions / RPCs (`32` `SECURITY DEFINER` with `SET search_path = public` + `1` `SECURITY INVOKER` `docs_publicly_available()`; `33/33` have `REVOKE ALL ON FUNCTION ... FROM PUBLIC`; zero `PUBLIC` `EXECUTE` grants)
  - **5** triggers (`on_auth_user_created`, `on_owner_confirmed` on `auth.users`; `prevent_role_change_trg` on `profiles`; `credit_ledger_allocate` on `credit_ledger`; `trg_prevent_community_post_tampering` on `community_posts`)
  - **60** unique RLS policies across `public` tables and `storage.objects`
  - **31** explicit `CREATE [UNIQUE] INDEX` statements
- **Existing Data Preservation:** Zero `DROP TABLE` or `TRUNCATE` statements. Only one `DELETE` exists inside `check_chat_image_rate_limit()` to purge expired sliding-window entries (`scope = 'chat_image' AND created_at < v_cutoff`) for `auth.uid()`. Zero existing user, profile, receipt, or credit ledger data is modified or deleted.

---

## 2. Resolved Findings (Hardening Pass Complete)

1. **[HIGH-01 — RESOLVED] Full Read-Only Verification Coverage (`verify_lovable_cloud_schema.sql`):**
   - Extended [`supabase/verification/verify_lovable_cloud_schema.sql`](../supabase/verification/verify_lovable_cloud_schema.sql) to audit all **42** `public` tables, **2** public views (`public_analyses`, `public_feed`), **33** functions (`SECURITY DEFINER`, `search_path`, definitions, `EXECUTE` grants), **5** triggers, **60** RLS policies (`public` + `storage.objects`), column privileges (`profiles`, `analyses`, `community_posts`, `api_keys`), table/view grants, `pg_catalog.pg_indexes`, **3** storage buckets, and summary object-count sanity checks. Verified strictly read-only (`SELECT` only) by Vitest (`dbIntegration.test.ts`).

2. **[MEDIUM-04a — RESOLVED] `reserve_credits()` Cross-User Idempotency Key Isolation:**
   - Updated `public.reserve_credits(_user, _amount, _key)` in [`fresh_bootstrap_v2.sql`](../supabase/deployment/fresh_bootstrap_v2.sql) to verify `v_existing.user_id = _user` both pre-insert and post-`INSERT ... ON CONFLICT (idempotency_key) DO NOTHING`, raising `IDEMPOTENCY_KEY_OWNER_MISMATCH` (`42501`) if another user's key is supplied. Same-user retries remain idempotent.

3. **[MEDIUM-04b — RESOLVED] `chat_persist_image_receipt_and_report()` Receipt Ownership Guard:**
   - Updated `public.chat_persist_image_receipt_and_report(...)` in [`fresh_bootstrap_v2.sql`](../supabase/deployment/fresh_bootstrap_v2.sql) to require a valid non-null receipt UUID whenever a `_receipt` object is provided and assert `vr.user_id = _user_id` both before and after `INSERT ... ON CONFLICT (id) DO NOTHING`, raising `RECEIPT_OWNERSHIP_MISMATCH` (`42501`) on collision or cross-user ownership mismatch. Covered by new regression tests in `src/lib/__tests__/imageForensicsProduction.test.ts`.

4. **[MEDIUM-04c — RESOLVED] Admin Policies & Restricted Column Alignment:**
   - `public.analyses`: Revoked `INSERT, UPDATE` on `(admin_notes, reviewed_by, reviewed_at, hf_latency_ms, claude_latency_ms)` from `PUBLIC, anon, authenticated` and locked `"authenticated submit own analysis"` `WITH CHECK` (`COALESCE(human_verdict, 'unreviewed') = 'unreviewed' AND COALESCE(source_credibility_score, 50) = 50 AND admin_notes IS NULL AND reviewed_by IS NULL AND reviewed_at IS NULL`) so users cannot inject forged moderation verdicts into `public_feed`.
   - `public.analysis_reports`: Locked `"Users submit own reports"` `WITH CHECK` to `status = 'open'`.
   - `public.api_keys`: Revoked `UPDATE` on `(id, user_id, key_prefix, key_hash, created_at)` from `PUBLIC, anon, authenticated` so owners can only revoke or rename keys without rewriting hashes or owners.
   - `public.community_posts`: Replaced misleading `"Admins manage community posts"` (`FOR ALL`) with explicit `GRANT INSERT, DELETE ON public.community_posts TO authenticated` + `"Admins delete community posts"` (`FOR DELETE TO authenticated`), aligning table privileges with RLS policies.

---

## 3. Remaining Unresolved Findings

### CRITICAL / HIGH
- **None remaining.**

### MEDIUM
1. **[MEDIUM-01 — OPEN UNTIL STAGING RUN] Live PostgreSQL Runtime Compatibility Pending:**
   - Static SQL validation cannot verify Supabase-managed `auth.users` trigger / `storage.objects` policy permissions until executed once inside empty staging project `ysneikxgxrgibapajuur`.
2. **[MEDIUM-02 — OPEN UNTIL SWITCHOVER] Tracked `.env` vs Production Environment Variables:**
   - Tracked `.env` still references `obnyfzjqdqpuugbqphmj` (left untouched per instructions; local builds override via `.env.local`, verified `.output/` contains `0` refs to `obnyfzjqdqpuugbqphmj` and `2` to `ysneikxgxrgibapajuur`). CI/hosting must inject `ysneikxgxrgibapajuur` variables at deploy time.
3. **[MEDIUM-03 — OPEN UNTIL POST-BOOTSTRAP] `types.ts` Lag & `SUPABASE_SERVICE_ROLE_KEY` Server Requirement:**
   - `src/integrations/supabase/types.ts` remains intentionally un-regenerated until live SQL executes; SSR server routes require `SUPABASE_SERVICE_ROLE_KEY`, and `VERIFAI_IMAGE_PRODUCTION_MODE` remains disabled by default until approved.

### LOW
1. **[LOW-01]** `mcp-bridge` rate limiter uses an in-memory per-isolate sliding window (`120/min`).
2. **[LOW-02]** `CREATE POLICY` statements omit `DROP POLICY IF EXISTS` (safe inside `BEGIN; ... COMMIT;` on empty `ysneikxgxrgibapajuur`).
3. **[LOW-03]** Optional `pg_cron` / `pg_net` extensions remain manual Dashboard activation for scheduled `/api/public/health-tick` and `/api/public/webhook-tick`.
4. **[LOW-04]** Repo-wide `eslint .` reports pre-existing CRLF `prettier/prettier` issues in untouched files; all modified V2 files pass cleanly.

---

## 4. Test & Verification Results (Latest Pass)

- **Vitest (`.\node_modules\.bin\vitest.cmd run`):** **14/14 test files passed, 124/124 tests passed** (`EXIT=0`).
- **TypeScript (`.\node_modules\.bin\tsc.cmd --noEmit`):** **Passed** (`EXIT=0`).
- **ESLint on modified V2 TS files (`imageProduction.server.ts`, `imageForensicsProduction.test.ts`, `dbIntegration.test.ts`):** **Passed** (`EXIT=0`, 0 errors, 0 warnings).
- **Production Build (`npm.cmd run build`):** **Passed** (`EXIT=0`).
- **Secret Scan (`secret-scan.mjs`):** **Passed** (`EXIT=0` across 754 commits and working tree).
- **Historical Migrations & Existing Work:** Historical `drizzle/migrations/*` and `supabase/migrations/*` files untouched; all existing uncommitted work preserved.
