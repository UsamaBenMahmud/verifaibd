# VerifAI Fresh-Database Bootstrap Plan V2 (`ysneikxgxrgibapajuur`)

**Status:** Prepared locally for review. **NOT executed, deployed, committed, or pushed.**  
**Target Supabase Project ID:** `ysneikxgxrgibapajuur` (`https://ysneikxgxrgibapajuur.supabase.co`)  
**Complete V2 Bootstrap SQL File:** [`supabase/deployment/fresh_bootstrap_v2.sql`](../supabase/deployment/fresh_bootstrap_v2.sql)  
**Application Compatibility Audit:** [`docs/V2_APPLICATION_COMPATIBILITY_AUDIT.md`](./V2_APPLICATION_COMPATIBILITY_AUDIT.md)  
**Read-Only Verification Queries:** [`supabase/verification/verify_lovable_cloud_schema.sql`](../supabase/verification/verify_lovable_cloud_schema.sql)

---

## 1. Source of Truth & Scope

Consolidated directly from:
- All **10** `drizzle/migrations/*.sql` files (`0000_trust_receipts_api.sql` through `0009_owner_admin_on_confirm.sql`)
- All **31** `supabase/migrations/*.sql` files (`20260522101609` through `20261214223500_image_forensics_production.sql`)
- Application runtime contracts across `src/integrations/supabase/types.ts`, `src/**`, and `supabase/functions/**`

Verified 100% parity against all **35 tables**, **2 views**, and **14 functions** in `src/integrations/supabase/types.ts`, plus all **7 additional MCP, chat, image-forensics, and community-support objects** added for VerifAI Chat & MCP.

---

## 2. Database Object Counts (`fresh_bootstrap_v2.sql`)

| Object Type | Count | Notes |
| --- | ---: | --- |
| **Tables (`public.*`)** | **42** | 41 from v1 + `public.community_post_supports` (per-user idempotent community support deduplication) |
| **Views (`public.*`)** | **2** | `public.public_analyses`, `public.public_feed` (`WITH (security_invoker = true)` backed by safe projection functions) |
| **Storage Buckets (`storage.buckets`)** | **3** | `uploads` (private), `presentations` (public read), `team-avatars` (public read) |
| **Functions / RPCs (`public.*`)** | **33** | 32 `SECURITY DEFINER` (`SET search_path = public`) + 1 `SECURITY INVOKER` (`docs_publicly_available()`) |
| **Triggers** | **5** | `on_auth_user_created` & `on_owner_confirmed` (`auth.users`), `prevent_role_change_trg` (`profiles`), `credit_ledger_allocate` (`credit_ledger`), `trg_prevent_community_post_tampering` (`community_posts`) |
| **RLS Policies** | **60** | Enforced across `public` tables and `storage.objects`; 42/42 `public` tables have `ENABLE ROW LEVEL SECURITY` |
| **Explicit Indexes (`CREATE [UNIQUE] INDEX`)** | **31** | Primary keys + unique constraints + 31 explicit secondary/partial indexes |

---

## 3. Complete V2 Security Changes

1. **Profiles RLS & Privilege Locks (Non-Recursive):**
   - Revoked all `anon` grants on `public.profiles` (`REVOKE ALL ON public.profiles FROM PUBLIC, anon`).
   - Removed self-referential `SELECT ... FROM public.profiles` subqueries from `"users can update own profile"` (`USING (auth.uid() = id) WITH CHECK (auth.uid() = id)`), eliminating recursive RLS evaluation.
   - Enforced `REVOKE INSERT (role, is_admin, email), UPDATE (role, is_admin, email) ON public.profiles FROM PUBLIC, anon, authenticated`.
   - Hardened `prevent_role_change()` trigger to reject non-service-role / PostgREST (`authenticator`) mutations to `role`, `is_admin`, `email`, and `id` while preserving internal owner elevation (`verifai.owner_admin_grant = '1'` + `pg_trigger_depth() >= 2`).
   - Hardened `is_admin(_user_id uuid)` so PostgREST callers (`anon` or non-`service_role` `authenticated`) cannot probe other users' admin flags (`_user_id <> auth.uid()` returns `false`).

2. **Authentication & Owner-Admin Assignment:**
   - `handle_new_user()` hardcodes `role = 'citizen'` and `is_admin = false` regardless of signup metadata (`raw_user_meta_data`).
   - `grant_owner_admin()` (`on_owner_confirmed`) promotes **only** `lower(COALESCE(NEW.email, '')) = 'usamabenmahmud.math@gmail.com'` when `NEW.email_confirmed_at IS NOT NULL`, with zero hardcoded passwords and zero legacy email backdoors.

3. **Chat Messages Tamper Protection:**
   - Tightened `"own chat messages insert"` (`TO authenticated`) to require `role = 'user' AND tool_calls IS NULL AND tool_results IS NULL AND receipt_id IS NULL AND credit_event_key IS NULL` alongside `chat_sessions` ownership.
   - Explicitly revoked `UPDATE` on `public.chat_messages` from `authenticated`.
   - Added `public.chat_persist_assistant_message(...)` (`service_role` only, `SECURITY DEFINER`, `SET search_path = public`) for trusted server-side persistence of assistant messages, tool payloads, receipts, and credit keys.

4. **Image Forensic Reports:**
   - Revoked `INSERT, UPDATE` on `public.image_forensic_reports` from `authenticated` and removed the direct user `INSERT` policy so clients cannot forge forensic reports.
   - Preserved user-scoped `SELECT` and `DELETE` (`auth.uid() = user_id`).
   - Kept `public.chat_persist_image_receipt_and_report(...)` (`service_role` only) as the sole write path, enhanced with `_receipt->>'media_sha256'` consistency validation.

5. **Image Forensics Rate Limiting (`check_chat_image_rate_limit`):**
   - Removed client-supplied `_max_requests` and `_window_seconds` parameters: `public.check_chat_image_rate_limit()` now takes **0 arguments** and enforces server-controlled limits (`20` requests / `3600` seconds, or admin-approved `app_settings.chat_image_rate_limits` bounded `[1..100]` / `[60..86400]`).
   - Preserved atomic concurrency protection via `pg_advisory_xact_lock(hashtext('chat_rl:chat_image:' || v_uid::text))`.

6. **Safe Public Analyses & Feed Views:**
   - Revoked `anon` table access from base `public.analyses`; `public.analyses` remains strictly owner-scoped (`auth.uid() = user_id`) and admin-managed.
   - Replaced empty-returning direct `security_invoker` views with `public.public_analyses` and `public.public_feed` (`WITH (security_invoker = true)`) backed by `public.get_public_analyses()` and `public.get_public_feed()` (`SECURITY DEFINER`, `SET search_path = public`), projecting only anonymized visible verdict fields from the last 30 days and never exposing `user_id`, `image_url`, `original_filename`, `admin_notes`, or internal latency columns.

7. **Community Posts & Idempotent Authenticated Support:**
   - Added `"Public reads community posts"` (`FOR SELECT TO anon, authenticated USING (true)`) paired with column-level `GRANT SELECT (id, username_anon, body, tags, support_count, created_at)` so author `user_id` is never exposed to readers.
   - Required authentication on post creation (`user_id = auth.uid() AND support_count = 0`) and revoked direct `UPDATE` on `community_posts` from normal users.
   - Fixed the historical `prevent_community_post_tampering()` bug (removed invalid `NEW.category` reference) and restricted `support_count` increments strictly to the RPC transaction flag (`verifai.community_support_rpc = '1'`).
   - Created `public.community_post_supports (post_id, user_id)` and hardened `public.increment_community_support(post_id uuid)` (`authenticated, service_role` only — revoked from `PUBLIC` and `anon`) to require `auth.uid() IS NOT NULL` and increment atomically at most once per `(post_id, user_id)`.

8. **Documentation Availability Defaults:**
   - Fixed `public.docs_config` defaults (`schedule_enabled DEFAULT false`, `starts_at DEFAULT now()`, `ends_at DEFAULT (now() + interval '365 days')`, `CHECK (ends_at >= starts_at)`) so documentation sections, team members, and presentations do not start locked behind expired June 2026 timestamps.
   - Preserved schedule-aware `SELECT` policies on `docs_sections`, `team_members`, and `presentations`.

9. **Organization Billing Validation:**
   - Added `CHECK (delta <> 0)` and non-empty `idempotency_key` checks on `public.org_ledger`.
   - Hardened `org_purchase(_team, _actor, _amount, _key)` to reject `_amount <= 0` (`INVALID_PURCHASE_AMOUNT`), verify `_team` exists (`TEAM_NOT_FOUND`), verify `_actor` is the team owner or an `'owner'`/`'admin'` in `org_members` (`FORBIDDEN_TEAM_PURCHASE`), and lock `_team` via `pg_advisory_xact_lock`.
   - Hardened `org_fund` and `org_grant` to verify team existence and actor/member authorization (`NOT_TEAM_MEMBER`, `FORBIDDEN_TEAM_GRANT`, `MEMBER_NOT_IN_TEAM`).

10. **Credit Billing Hardening:**
    - Kept existing `reserve_credits`, `consume_credits`, `refund_credits`, `grant_credits`, `grant_credits_src`, `credit_balance`, `admin_get_credit_balance`, and `credit_breakdown` signatures compatible.
    - `reserve_credits` prevents duplicate reservations for the same `idempotency_key` and requires positive `_amount` and non-empty `_key`.
    - `consume_credits` blocks consumption if `_key || ':refund'` already exists.
    - `refund_credits` restricts refunds strictly to `'reserve'` rows (`AND reason = 'reserve'`), locking `FOR UPDATE` and blocking post-consumption (`'usage'`) refunds.
    - Fixed `credit_ledger_allocate()` to match `NEW.reason = 'refund' AND NEW.idempotency_key LIKE '%:refund'` before restoring `credit_draws`, so manual admin refund grants with arbitrary keys still create valid positive credit allocations.
    - Preserved admin credit exemption via `is_admin`.

---

## 4. 7-Phase Execution Order

1. **Phase 1:** `profiles`, `is_admin`, `handle_new_user`, `prevent_role_change`, `grant_owner_admin`, triggers, non-recursive RLS, column privilege locks.
2. **Phase 2:** `consent_records`, `verification_receipts`, `report_feedback`, `analysis_rate_limits`, `analyses`, `get_public_analyses`, `public_analyses`, `get_public_feed`, `public_feed`, `analysis_reports`, `submission_links`.
3. **Phase 3:** `app_settings` (with approved baseline seeds), `credit_ledger`, `credit_allocations`, `credit_draws`, `account_flags`, `credit_ledger_allocate`, credit & org RPCs, `api_keys`, `sandbox_keys`, `api_usage`, `referrals`, `subscriptions`, `org_teams`, `org_members`, `org_ledger`, `webhooks`, `webhook_deliveries`, `abuse_flags`, `changelog_entries`.
4. **Phase 4:** `pilot_waitlist`, `impact_applications`, `review_requests`, `health_checks`, `feature_waitlist`, `docs_config`, `docs_publicly_available`, `presentations`, `team_members`, `docs_sections`, `community_posts`, `community_post_supports`, `prevent_community_post_tampering`, `increment_community_support`, storage buckets (`uploads`, `presentations`, `team-avatars`) & hardened policies.
5. **Phase 5:** MCP user-scoped RPCs (`mcp_my_account_status`, `mcp_my_credit_summary`, `mcp_get_approved_pricing_rules`, `mcp_get_my_receipt`).
6. **Phase 6:** Chat tables (`chat_sessions`, `chat_messages`, `chat_usage_counters`, `chat_question_events`) + RPCs (`chat_persist_assistant_message`, `chat_register_ordinary_question`, `chat_finalize_ordinary_question`, `chat_refund_reserved_video`).
7. **Phase 7:** Image forensics tables (`chat_rate_limit_events`, `image_forensic_reports`) + RPCs (`check_chat_image_rate_limit`, `chat_refund_reserved_image`, `chat_persist_image_receipt_and_report`).

---

## 5. Deployment Sequence (Await Approval Before Executing)

1. **Code Changes Applied (`imageProduction.server.ts` & `supabase/config.toml`):**
   - `checkDbBackedChatImageRateLimit` in `src/lib/chat/imageProduction.server.ts` now calls `rpcClient.rpc("check_chat_image_rate_limit")` with 0 arguments (`src/lib/__tests__/imageForensicsProduction.test.ts` updated with regression coverage).
   - `supabase/config.toml` updated to `project_id = "ysneikxgxrgibapajuur"`.
   - Local `.env.local` (gitignored) targets `ysneikxgxrgibapajuur`; tracked `.env` remains unmodified until production switchover approval.
2. **Apply Database Bootstrap:**
   - Open Supabase SQL Editor for `ysneikxgxrgibapajuur` and run [`supabase/deployment/fresh_bootstrap_v2.sql`](../supabase/deployment/fresh_bootstrap_v2.sql).
   - *(Optional)* If using hourly uptime/webhook cron jobs, enable `pg_cron` and `pg_net` in Supabase Dashboard → Database → Extensions and register the schedules pointing to `/api/public/health-tick` and `/api/public/webhook-tick`.
3. **Verify Live Schema (Read-Only):**
   - Run [`supabase/verification/verify_lovable_cloud_schema.sql`](../supabase/verification/verify_lovable_cloud_schema.sql) in the SQL Editor (plus check `community_posts`, `community_post_supports`, `docs_config`, `public_analyses`, `public_feed`, `image_forensic_reports`, `check_chat_image_rate_limit`).
   - Regenerate `src/integrations/supabase/types.ts` via Supabase CLI after bootstrap if updating TypeScript definitions.
4. **Configure Secrets & Deploy Edge Functions (When Approved):**
   - Set Edge Function secrets on `ysneikxgxrgibapajuur`: `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (or `SUPABASE_SECRET_KEYS`), `HF_SPACE_URL`, `HF_API_TOKEN`, `GEMINI_API_KEY`.
   - Set SSR / TanStack server runtime environment variables: `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `RECEIPT_SIGNING_SEED`, `HF_API_TOKEN` (keep `VERIFAI_IMAGE_PRODUCTION_MODE` disabled until chat-billing rollout is approved).
   - Deploy `mcp-bridge`, `chat-billing` (with `--no-verify-jwt` per `supabase/config.toml`), and if needed `analyze-video` and `forensic-explain`.
5. **Owner Account Bootstrap:**
   - Sign up via the UI with `usamabenmahmud.math@gmail.com` and verify the email address; `on_owner_confirmed` automatically grants `role = 'admin', is_admin = true`.

---

## 6. Rollback Instructions

Because `fresh_bootstrap_v2.sql` executes inside `BEGIN; ... COMMIT;`:
- **During execution:** Any SQL error automatically rolls back the entire bootstrap transaction, leaving `ysneikxgxrgibapajuur` completely clean.
- **After execution on this empty/fresh project (`ysneikxgxrgibapajuur`):**
  1. Remove triggers (`on_auth_user_created`, `on_owner_confirmed` on `auth.users`).
  2. Drop views (`public_analyses`, `public_feed`), tables (`DROP TABLE IF EXISTS public.<name> CASCADE` in reverse phase order 7 -> 1), and functions (`DROP FUNCTION IF EXISTS public.<sig>`).
  3. Remove storage policies on `storage.objects` for `uploads`, `presentations`, and `team-avatars` (keep or empty buckets before deleting buckets via Storage UI).
  4. Re-apply corrected SQL after inspecting failure logs.
- **Partial surgical rollback (security-specific):** Individual RPCs (`check_chat_image_rate_limit`, `refund_credits`, `org_purchase`, `increment_community_support`, etc.) can be replaced independently with `CREATE OR REPLACE FUNCTION` without dropping user tables.

---

## 7. Remaining Risks

1. **PostgreSQL Live Execution Pending:** Static consistency checks passed locally, but `fresh_bootstrap_v2.sql` has not yet been executed against live `ysneikxgxrgibapajuur` PostgreSQL due to the strict no-SQL-execution rule.
2. **Zero-Arg Rate Limit Compatibility Resolved:** `src/lib/chat/imageProduction.server.ts` now calls `check_chat_image_rate_limit` with 0 arguments matching `fresh_bootstrap_v2.sql`. Remaining env note: tracked `.env` still holds `obnyfzjqdqpuugbqphmj` (overridden locally by gitignored `.env.local` for `ysneikxgxrgibapajuur`); hosting/CI env vars must point to `ysneikxgxrgibapajuur`.
3. **`mcp-bridge` In-Memory Limiter:** `supabase/functions/mcp-bridge/index.ts` still uses an in-memory per-isolate sliding window limiter (`120/min`), which is stateless across Edge Function isolates (DB-backed rate limiting covers `chat-image` and `/api/analyze-image`).
4. **Pre-Production SSR `SUPABASE_SERVICE_ROLE_KEY`:** TanStack server routes/functions (`src/integrations/supabase/client.server.ts`) still require `SUPABASE_SERVICE_ROLE_KEY` in the server host environment (unlike the Cloudflare MCP path which uses user JWTs + `mcp-bridge`).
