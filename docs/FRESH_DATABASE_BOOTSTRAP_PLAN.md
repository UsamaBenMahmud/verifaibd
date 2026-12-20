# VerifAI Fresh-Database Bootstrap Plan (`ysneikxgxrgibapajuur`)

**Status:** Prepared locally for review. **NOT executed, deployed, committed, or pushed.**  
**Target Supabase Project ID:** `ysneikxgxrgibapajuur` (`https://ysneikxgxrgibapajuur.supabase.co`)  
**Complete Bootstrap SQL File:** [`supabase/deployment/fresh_bootstrap.sql`](../supabase/deployment/fresh_bootstrap.sql)

---

## 1. Migration Audit & Fixes Applied in the Fresh Bootstrap

Audited all **10** `drizzle/migrations/*.sql` files (`0000`–`0009`) and all **31** `supabase/migrations/*.sql` files (`20260522`–`20261214223500`):
- **Why Drizzle + Supabase migrations had to be unified:** The old database combined **both** `supabase/migrations/` (profiles, analyses, docs, presentations, storage, community, waitlist, MCP, chat) and `drizzle/migrations/` (verification_receipts, credit_ledger, credit_allocations, credit_draws, account_flags, app_settings, subscriptions, api_keys, org_teams). Running only `supabase/migrations/` on a new empty Supabase project would leave 22 tables/functions missing.
- **Deduplication & Legacy Bug Cleanup in `fresh_bootstrap.sql`:**
  1. Collapsed overlapping/superseded historical edits into single final definitions inside `BEGIN; ... COMMIT;`.
  2. Removed old admin backdoors (`omahmud59@gmail.com` from `20260526202844`, `usamabenmahmud@gmail.com` from `0009`), ensuring **only** email-confirmed `usamabenmahmud.math@gmail.com` receives owner-admin privileges via `grant_owner_admin()`.
  3. Omitted `UPDATE auth.users SET email_confirmed_at = now()` (`20260527092107`) so new user verification remains strict.
  4. Avoided putting optional `CREATE EXTENSION pg_cron / pg_net / vector` inside the core transaction (enable `pg_cron` and `pg_net` separately in Supabase Dashboard → Extensions if hourly `/api/public/health-tick` or `/api/public/webhook-tick` cron jobs are configured).
  5. Preserved approved initial settings in `app_settings` (`credit_rules`, `referral`, `cost`, `pricing_rules` with `status = 'approved'`) so pricing & MCP RPCs work out of the box.

---

## 2. Strict 7-Phase Execution Order & Object Inventory

| Phase | Schema Scope | Objects Created |
| --- | --- | --- |
| **Phase 1** | Core Profiles & Auth Hardening | `profiles`; functions `is_admin(uuid)`, `handle_new_user()`, `prevent_role_change()`, `grant_owner_admin()`; triggers `on_auth_user_created`, `prevent_role_change_trg`, `on_owner_confirmed`; column `REVOKE UPDATE (role, is_admin, email)` & strict RLS policies |
| **Phase 2** | Receipts, Consent, Analyses & Views | `consent_records`, `verification_receipts`, `report_feedback`, `analysis_rate_limits`, `analyses`, `analysis_reports`, `submission_links`; views `public_analyses`, `public_feed` (`security_invoker`) |
| **Phase 3** | Settings, Credits, Billing, Orgs & API | `app_settings`, `credit_ledger`, `credit_allocations`, `credit_draws`, `account_flags`, `api_keys`, `sandbox_keys`, `api_usage`, `referrals`, `subscriptions`, `org_teams`, `org_members`, `org_ledger`, `webhooks`, `webhook_deliveries`, `abuse_flags`, `changelog_entries`; trigger `credit_ledger_allocate`; RPCs `credit_balance`, `admin_get_credit_balance`, `reserve_credits`, `consume_credits`, `refund_credits`, `grant_credits`, `grant_credits_src`, `credit_breakdown`, `org_balance`, `org_fund`, `org_grant`, `org_purchase` |
| **Phase 4** | Pilots, Docs, Community & Storage | `pilot_waitlist`, `impact_applications`, `review_requests`, `health_checks`, `feature_waitlist`, `presentations`, `docs_config`, `team_members`, `docs_sections`, `community_posts`; functions `docs_publicly_available()`, `increment_community_support(uuid)`; storage buckets `uploads`, `presentations`, `team-avatars` + tightened policies |
| **Phase 5** | MCP User-Scoped RPCs | `mcp_my_account_status()`, `mcp_my_credit_summary()`, `mcp_get_approved_pricing_rules()`, `mcp_get_my_receipt(uuid)` (`authenticated` only, excludes `delete_token_hash`) |
| **Phase 6** | Chat Persistence & Bundle Billing | `chat_sessions`, `chat_messages`, `chat_usage_counters`, `chat_question_events`; RPCs `chat_register_ordinary_question`, `chat_finalize_ordinary_question`, `chat_refund_reserved_video` (`service_role` only) |
| **Phase 7** | Image Forensics Persistence & Rate Limit | `chat_rate_limit_events`, `image_forensic_reports`; RPCs `check_chat_image_rate_limit` (`authenticated, service_role`), `chat_refund_reserved_image`, `chat_persist_image_receipt_and_report` (`service_role` only) |

Total covered in [`fresh_bootstrap.sql`](../supabase/deployment/fresh_bootstrap.sql): **41 tables**, **2 views**, **3 storage buckets**, **29 functions**, **4 triggers** (`on_auth_user_created`, `prevent_role_change_trg`, `on_owner_confirmed`, `credit_ledger_allocate`), and **58 strict RLS policies** across application and storage tables.

---

## 3. Security & Privilege Guarantees

- **Normal Signup Protection:** `handle_new_user()` hardcodes `role = 'citizen'` and `is_admin = false`, ignoring `raw_user_meta_data->>'role'`. `users can insert own profile` enforces the same values.
- **No Self-Promotion:** `REVOKE UPDATE (role, is_admin, email)` on `public.profiles`, RLS `WITH CHECK` equality guards, and `prevent_role_change_trg` (blocking PostgREST `authenticator` sessions and requiring `pg_trigger_depth() >= 2` for owner promotion) prevent any user from elevating role/admin status.
- **Confirmed Single Owner-Admin:** `grant_owner_admin()` elevates `role = 'admin', is_admin = true` **only** when `NEW.email_confirmed_at IS NOT NULL` AND `lower(COALESCE(NEW.email, '')) = 'usamabenmahmud.math@gmail.com'`.
- **Balance Privacy & Reserve-Only Refunds:** `credit_balance(uuid)` restricts `authenticated` callers to `auth.uid()`; `refund_credits`, `chat_refund_reserved_video`, and `chat_refund_reserved_image` are `service_role`-only, and the chat refund guards reject refunds on already-consumed (`'usage'`) or duplicate keys.
- **Zero Raw Media Storage:** `image_forensic_reports` stores hashes, dimensions, assessments, and bounded JSON metadata only (`CHECK` constraints forbid `data:image/` payloads).

---

## 4. Approval & Manual Rollout Sequence (Do Not Execute Unapproved)

1. **Pre-Run Verification & Execute Bootstrap:**
   - Open Supabase SQL Editor for project `ysneikxgxrgibapajuur`.
   - Paste and execute [`supabase/deployment/fresh_bootstrap.sql`](../supabase/deployment/fresh_bootstrap.sql).
2. **Post-Run Verification (Read-Only):**
   - Run [`supabase/verification/verify_lovable_cloud_schema.sql`](../supabase/verification/verify_lovable_cloud_schema.sql) in SQL Editor to inspect all tables, RLS enabled flags, policies, column grants, triggers, `SECURITY DEFINER` definitions, and `EXECUTE` privileges.
   - *(Optional)* Enable `pg_cron` and `pg_net` in Supabase Dashboard → Extensions if using scheduled uptime/webhook jobs.
3. **Edge Function Linking & Deployment (When Approved):**
   - Note: `supabase/config.toml` still points to `obnyfzjqdqpuugbqphmj` until explicitly approved for switchover.
   - Link to `ysneikxgxrgibapajuur` (`supabase link --project-ref ysneikxgxrgibapajuur`) and deploy `mcp-bridge` and `chat-billing` with `--no-verify-jwt` (each handler validates its own `x-api-key` or Bearer JWT).
4. **Owner Account Bootstrap:**
   - Register via normal auth UI with `usamabenmahmud.math@gmail.com` and complete email confirmation; `on_owner_confirmed` will automatically promote the account to `role = 'admin', is_admin = true` with zero hardcoded passwords.
5. **Server Secrets (Hosting / Worker Environment):**
   - Configure `HF_API_TOKEN`, `RECEIPT_SIGNING_SEED`, and keep `VERIFAI_IMAGE_PRODUCTION_MODE` disabled until ready to enable live charges on `/api/chat`.
