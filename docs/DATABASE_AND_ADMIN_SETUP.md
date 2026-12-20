# VerifAI Chat, MCP & Lovable Cloud Database Integration Guide

This document describes the deployment and verification steps required on the **Lovable Cloud owner account** (Project ID: `obnyfzjqdqpuugbqphmj`) once you are ready to connect persistent chat history, real credit billing, and external MCP API keys.

> **Important:** Do **not** hardcode admin passwords or put `SUPABASE_SERVICE_ROLE_KEY` into tracked `.env*` files or frontend `VITE_*` variables.

---

## 1. SQL Migrations to Apply (In Order)

Apply the following additive migrations inside Lovable Cloud SQL Editor (without modifying historical migrations or deleting existing users):

1. `supabase/migrations/20261214170000_mcp_user_scoped_rpcs.sql`
   - Adds `auth.uid()`-locked `SECURITY DEFINER` read RPCs:
     - `mcp_my_account_status()`
     - `mcp_my_credit_summary()`
     - `mcp_get_approved_pricing_rules()`
     - `mcp_get_my_receipt(_receipt_id uuid)` *(strictly excludes `delete_token_hash`)*
2. `supabase/migrations/20261214210000_harden_auth_and_owner_admin.sql`
   - Hardens `handle_new_user()` so signups always receive `role = 'citizen'` and `is_admin = false` (ignoring `raw_user_meta_data->>'role'`).
   - Locks `profiles` `INSERT`/`UPDATE` policies and `prevent_role_change_trg` so users cannot promote themselves.
   - Updates `grant_owner_admin()` so **only** `usamabenmahmud.math@gmail.com` receives `is_admin = true, role = 'admin'` **after email confirmation** (`email_confirmed_at IS NOT NULL`).
3. `supabase/migrations/20261214210500_chat_sessions_and_credits.sql`
   - Creates `chat_sessions` and `chat_messages` with strict `auth.uid() = user_id` RLS and `UNIQUE (user_id, client_message_id)` retry deduplication.
   - Creates `chat_usage_counters` (user `SELECT` only; `service_role` writes only) plus `chat_register_ordinary_question` and `chat_finalize_ordinary_question` to charge **2 credits on every 10th ordinary user question** (assistant responses are never counted) using existing `reserve_credits`, `consume_credits`, and `refund_credits`.

---

## 2. Lovable Cloud Edge Functions to Deploy

Deploy both functions from `supabase/functions/` to Lovable Cloud (`obnyfzjqdqpuugbqphmj`):

1. **`mcp-bridge`** (`supabase/functions/mcp-bridge/`)
   - Authenticates external `x-api-key` (`vfai_live_*`) MCP requests via SHA-256 hash lookup using Lovable Cloud's injected `SUPABASE_SECRET_KEYS` / `SUPABASE_SERVICE_ROLE_KEY`.
2. **`chat-billing`** (`supabase/functions/chat-billing/`)
   - Authenticates caller `Authorization: Bearer <jwt>` via `supabaseAdmin.auth.getUser(token)`.
   - Handles `claim_welcome`, `ordinary_question_reserve` / `ordinary_question_finalize` (2 credits per 10th user question), and `task_video_reserve` / `task_video_finalize` (using approved `app_settings.pricing_rules`), skipping ledger deductions for verified admins (`is_admin`).

---

## 3. Single Admin Account Setup Procedure (Zero Hardcoded Passwords)

1. Confirm `20261214210000_harden_auth_and_owner_admin.sql` is applied on Lovable Cloud.
2. Open `/signup` on VerifAI and register using `usamabenmahmud.math@gmail.com` with a strong password chosen at signup time (or Google OAuth).
3. Complete email verification (if email confirmation is enabled).
4. Once `auth.users.email_confirmed_at` is populated, `on_owner_confirmed` (`grant_owner_admin()`) automatically sets `is_admin = true` and `role = 'admin'` on `public.profiles` for `usamabenmahmud.math@gmail.com`.
5. If `usamabenmahmud.math@gmail.com` already existed and was confirmed *before* applying the migration, run this one-time check in Lovable Cloud SQL Editor:
   ```sql
   UPDATE auth.users
      SET email_confirmed_at = COALESCE(email_confirmed_at, now())
    WHERE lower(email) = 'usamabenmahmud.math@gmail.com';
   ```
   (Or promote explicitly in SQL Editor after verifying `email_confirmed_at IS NOT NULL`.)
6. Verify in SQL Editor / `/dashboard` / `/admin` that `public.is_admin('<admin-user-uuid>')` returns `true`, and approve `app_settings` (`key = 'pricing_rules'`) in `/admin`.

---

## 4. Normal User Registration Flow

1. Users register via `/signup` (email/password or Google OAuth).
2. `handle_new_user()` creates `public.profiles` with `role = 'citizen'` and `is_admin = false`.
3. Calling `chat-billing` (`action: "claim_welcome"`) grants `welcome_credits` once (`welcome:<user_id>`) for confirmed non-disposable accounts.

---

## 5. Deferred Historical User Reset Procedure (Owner Approval Only)

Do **not** run during setup unless the Lovable project owner explicitly approves clearing old test users:

1. Preserve `app_settings`, `docs_config`, `docs_sections`, `presentations`, `team_members`, and `changelog_entries`.
2. Export/back up any needed records in Lovable Cloud.
3. Delete non-admin users via Supabase Auth Admin API (`auth.admin.deleteUser(id)`), excluding `usamabenmahmud.math@gmail.com`.
