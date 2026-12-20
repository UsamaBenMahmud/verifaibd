# VerifAI Final Database & Edge Function Deployment Package (Review Only)

**Status:** Prepared locally for manual review (`feature/chat-mcp-video-detection`). **NOT applied, deployed, committed, or pushed.**  
**Target Lovable Cloud Project ID:** `obnyfzjqdqpuugbqphmj` (`supabase/config.toml`)

---

## 1. Consolidated Additive SQL Bundle & Execution Order

All five additive SQL migrations are consolidated in exact dependency order inside:
- **[`supabase/deployment/consolidated_additive_migrations.sql`](../supabase/deployment/consolidated_additive_migrations.sql)** *(wrapped in `BEGIN; ... COMMIT;` for atomic SQL Editor execution; kept outside `supabase/migrations/` so Supabase CLI does not execute migrations twice)*

Execution order (must run sequentially if applied individually):

| Step | Source Migration File | Dependencies Required Before Running |
| --- | --- | --- |
| **1** | `supabase/migrations/20261214170000_mcp_user_scoped_rpcs.sql` | Existing `public.account_flags`, `public.is_admin(uuid)`, `public.credit_balance(uuid)`, `public.credit_breakdown(uuid)`, `public.app_settings`, `public.verification_receipts` |
| **2** | `supabase/migrations/20261214210000_harden_auth_and_owner_admin.sql` | Existing `auth.users` and `public.profiles` (`id, email, display_name, full_name, role, is_admin, updated_at`) |
| **3** | `supabase/migrations/20261214210500_chat_sessions_and_credits.sql` | Step 1/existing tables + `auth.users(id)`, `public.verification_receipts(id)`, `public.credit_ledger`, `public.reserve_credits(uuid, int, text)`, `public.consume_credits(text, text)`, `public.refund_credits(text)`, `public.credit_balance(uuid)` |
| **4** | `supabase/migrations/20261214214000_restrict_credit_balance_rpc.sql` | Existing `public.credit_allocations`, `public.is_admin(uuid)`; preserves Step 1 (`mcp_my_credit_summary()` uses `auth.uid()`) and Step 3 (`service_role` calls) |
| **5** | `supabase/migrations/20261214223500_image_forensics_production.sql` | Existing `auth.users(id)`, `public.verification_receipts(id)`, `public.credit_ledger`, `public.refund_credits(text)` |

---

## 2. Lovable Cloud Schema Compatibility Check

Verified against `src/integrations/supabase/types.ts` and historical migrations (`supabase/migrations/202605*–202606*`, `drizzle/migrations/0000–0009`):
- **`public.profiles`:** Uses existing columns (`id`, `email`, `display_name`, `full_name`, `role`, `is_admin`, `updated_at`); `'citizen'` and `'admin'` satisfy the original `profiles_role_check` constraint (`citizen | journalist | researcher | organization | admin`).
- **`public.credit_ledger`, `credit_allocations`, `credit_draws`:** Never alters ledger schemas or triggers (`credit_ledger_allocate()`). Bundle keys (`chat:bundle:<user_id>:<bundle>:<client_msg_id>`) and image keys (`chat:image:<user_id>:<job_id>`) pair with `:refund` (`7` characters), preserving the `left(NEW.idempotency_key, length(NEW.idempotency_key) - 7)` allocation-restore logic in `0008_credit_allocations_and_pricing.sql`.
- **`public.verification_receipts`:** `chat_persist_image_receipt_and_report` supplies all `NOT NULL` columns (`id`, `media_sha256`, `verdict`, `score`, `model_version`, `signature`, `key_id`, `signed_payload`, `source='chat_image'`) cleanly; `verification_receipts.source` has no `CHECK` constraint blocking `'chat_image'`.
- **Legacy `int` vs `integer`:** `reserve_credits(uuid, integer, text)` matches Postgres `int4` (`reserve_credits(uuid, int, text)`).
- **Triggers on `public.profiles`:** Replaces `prevent_role_change()` cleanly in-place so any pre-existing `profiles_prevent_role_change` or `prevent_role_change_trg` enforces the hardened check (`session_user = 'authenticator'` + `pg_trigger_depth() >= 2` for `grant_owner_admin()`).

---

## 3. Complete Inventory of Database Objects Created or Replaced

### Tables Created (6 new tables — zero existing tables altered)
1. `public.chat_sessions` (`20261214210500`) — RLS enabled; `SELECT/INSERT/UPDATE/DELETE` granted to `authenticated`, `ALL` to `service_role`.
2. `public.chat_messages` (`20261214210500`) — RLS enabled; `SELECT/INSERT/DELETE` granted to `authenticated`, `ALL` to `service_role`; partial unique index `idx_chat_messages_client_dedup`.
3. `public.chat_usage_counters` (`20261214210500`) — RLS enabled; `SELECT` granted to `authenticated`, `ALL` to `service_role`.
4. `public.chat_question_events` (`20261214210500`) — RLS enabled; `service_role` only (`reservation_key text UNIQUE`).
5. `public.chat_rate_limit_events` (`20261214223500`) — RLS enabled; `service_role` only (index `idx_chat_rate_limit_user_scope_time`).
6. `public.image_forensic_reports` (`20261214223500`) — RLS enabled; `SELECT/INSERT/DELETE` granted to `authenticated`, `ALL` to `service_role`; unique `(user_id, job_id)` index `idx_image_forensic_reports_user_job`; `CHECK` constraints forbidding `data:image/` strings and raw byte storage.

### Functions Created or Replaced (15 RPCs & Trigger Functions)
- **MCP user-scoped RPCs (`20261214170000`, `SECURITY DEFINER`, `SET search_path = public`, `EXECUTE` -> `authenticated` only):**
  - `public.mcp_my_account_status()`
  - `public.mcp_my_credit_summary()`
  - `public.mcp_get_approved_pricing_rules()`
  - `public.mcp_get_my_receipt(uuid)` *(omits `delete_token_hash`)*
- **Auth & Owner-Admin triggers (`20261214210000`, `SECURITY DEFINER`, `SET search_path = public`, `REVOKE ALL FROM PUBLIC, anon, authenticated`):**
  - `public.handle_new_user()` *(replaces historical version)*
  - `public.prevent_role_change()` *(replaces historical version)*
  - `public.grant_owner_admin()` *(replaces `0009`, sets verified owner email to `usamabenmahmud.math@gmail.com`)*
- **Chat Billing RPCs (`20261214210500`, `SECURITY DEFINER`, `SET search_path = public`, `EXECUTE` -> `service_role` only):**
  - `public.chat_register_ordinary_question(uuid, uuid, uuid, boolean)`
  - `public.chat_finalize_ordinary_question(uuid, uuid, text, text)`
  - `public.chat_refund_reserved_video(text)`
  - Defensive grant re-locks on existing `reserve_credits`, `consume_credits`, `refund_credits` (`TO service_role` only)
- **Balance Privacy RPCs (`20261214214000`, `SECURITY DEFINER`, `SET search_path = public`, `EXECUTE` -> `authenticated, service_role`):**
  - `public.credit_balance(uuid)` *(replaces `0008`: restricts `authenticated` strictly to `auth.uid()`)*
  - `public.admin_get_credit_balance(uuid)` *(new explicit admin/service path)*
- **Image Forensics Production RPCs (`20261214223500`, `SECURITY DEFINER`, `SET search_path = public`):**
  - `public.check_chat_image_rate_limit(integer, integer)` *(`EXECUTE` -> `authenticated, service_role`)*
  - `public.chat_refund_reserved_image(text, uuid)` *(`EXECUTE` -> `service_role` only)*
  - `public.chat_persist_image_receipt_and_report(...)` *(`EXECUTE` -> `service_role` only)*

### Triggers Replaced (3 triggers)
1. `on_auth_user_created` on `auth.users` (`AFTER INSERT` -> `public.handle_new_user()`)
2. `prevent_role_change_trg` on `public.profiles` (`BEFORE UPDATE` -> `public.prevent_role_change()`)
3. `on_owner_confirmed` on `auth.users` (`AFTER INSERT OR UPDATE OF email_confirmed_at, email` -> `public.grant_owner_admin()`)

### RLS Policies & Column Privileges Created or Replaced
- **`public.profiles` (`20261214210000`):**
  - `REVOKE UPDATE (role, is_admin, email) ON public.profiles FROM anon, authenticated;`
  - Replaced `"users can insert own profile"` (`INSERT` -> `auth.uid() = id AND COALESCE(is_admin, false) = false AND role = 'citizen'`)
  - Replaced `"users can update own profile"` (`UPDATE` -> `auth.uid() = id` + equality checks on `role`, `is_admin`, `email`)
- **`public.chat_sessions` (`20261214210500`):** `"own chat sessions select"`, `"own chat sessions insert"`, `"own chat sessions update"`, `"own chat sessions delete"`
- **`public.chat_messages` (`20261214210500`):** `"own chat messages select"`, `"own chat messages insert"` (verifies session ownership), `"own chat messages delete"`
- **`public.chat_usage_counters` (`20261214210500`):** `"own chat usage select"`
- **`public.chat_question_events` & `public.chat_rate_limit_events`:** RLS enabled with zero `authenticated`/`anon` policies (`service_role` only)
- **`public.image_forensic_reports` (`20261214223500`):** `"own image reports select"`, `"own image reports insert"` (verifies linked `verification_receipts.user_id = auth.uid()`), `"own image reports delete"`

---

## 4. Safe Rollback Instructions

### Pre-Execution Transaction Rollback
Run pre/post checks using the read-only script [`supabase/verification/verify_lovable_cloud_schema.sql`](../supabase/verification/verify_lovable_cloud_schema.sql). Because the consolidated script runs inside `BEGIN; ... COMMIT;`, any SQL error aborts automatically with zero partial changes.

### Targeted Post-Apply Rollback (New Objects Only — Non-Destructive to Historical Data)
If reverting only the newly introduced tables/functions (assuming no production chat/image history needs retention):

```sql
BEGIN;

-- 1. Drop new image & chat production RPCs
DROP FUNCTION IF EXISTS public.chat_persist_image_receipt_and_report(
  uuid, uuid, text, text, numeric, numeric, numeric, text, text, integer, integer, integer, jsonb, jsonb, timestamptz, jsonb
);
DROP FUNCTION IF EXISTS public.chat_refund_reserved_image(text, uuid);
DROP FUNCTION IF EXISTS public.check_chat_image_rate_limit(integer, integer);
DROP FUNCTION IF EXISTS public.admin_get_credit_balance(uuid);
DROP FUNCTION IF EXISTS public.chat_refund_reserved_video(text);
DROP FUNCTION IF EXISTS public.chat_finalize_ordinary_question(uuid, uuid, text, text);
DROP FUNCTION IF EXISTS public.chat_register_ordinary_question(uuid, uuid, uuid, boolean);
DROP FUNCTION IF EXISTS public.mcp_get_my_receipt(uuid);
DROP FUNCTION IF EXISTS public.mcp_get_approved_pricing_rules();
DROP FUNCTION IF EXISTS public.mcp_my_credit_summary();
DROP FUNCTION IF EXISTS public.mcp_my_account_status();

-- 2. Drop new additive tables (does NOT touch profiles, credit_ledger, or verification_receipts)
DROP TABLE IF EXISTS public.image_forensic_reports;
DROP TABLE IF EXISTS public.chat_rate_limit_events;
DROP TABLE IF EXISTS public.chat_question_events;
DROP TABLE IF EXISTS public.chat_usage_counters;
DROP TABLE IF EXISTS public.chat_messages;
DROP TABLE IF EXISTS public.chat_sessions;

-- 3. Optional: restore public.credit_balance(uuid) to 0008 definition (ONLY if needed)
-- CREATE OR REPLACE FUNCTION public.credit_balance(_user uuid) RETURNS integer
-- LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
--   SELECT COALESCE(SUM(remaining_amount),0)::int FROM public.credit_allocations
--   WHERE user_id = _user AND (expires_at IS NULL OR expires_at > now())
-- $$;

COMMIT;
```

> **Important Security Warning on Rolling Back `20261214210000`:** Do **not** blindly revert `handle_new_user()`, `prevent_role_change()`, or `"users can insert own profile"` to `20260526200330` unless replacing them with equally strict `'citizen'`/`is_admin=false` guards, as earlier historical definitions trusted `raw_user_meta_data->>'role'`.

---

## 5. Edge Functions Deployment Preparation

Both Edge Functions live in self-contained folders (importing only `npm:@supabase/supabase-js@2` and local `./security.ts`) and are configured in `supabase/config.toml` under `project_id = "obnyfzjqdqpuugbqphmj"`:

| Edge Function | Files | `verify_jwt` Setting & Reason | Max Body |
| --- | --- | --- | --- |
| **`mcp-bridge`** | `supabase/functions/mcp-bridge/index.ts`, `security.ts` | `false` — enforces custom SHA-256 `x-api-key` (`vfai_live_*`) verification, suspended check, and per-key rate limit | `4 KB` |
| **`chat-billing`** | `supabase/functions/chat-billing/index.ts`, `security.ts` | `false` — allows CORS `OPTIONS`; enforces strict `Authorization: Bearer <jwt>` via `supabaseAdmin.auth.getUser(token)`, `account_flags`, and `is_admin` | `32 KB` |

Manual deployment commands (for owner when approved — **do not run now**):
```bash
supabase link --project-ref obnyfzjqdqpuugbqphmj
supabase functions deploy mcp-bridge --no-verify-jwt
supabase functions deploy chat-billing --no-verify-jwt
```

---

## 6. Final Secrets & Environment Checklist

| Runtime | Secret / Variable Name | Required? | Purpose |
| --- | --- | --- | --- |
| **Lovable Cloud Edge Functions** (`mcp-bridge`, `chat-billing`) | `SUPABASE_URL` | Auto-injected | Project API URL |
| **Lovable Cloud Edge Functions** | `SUPABASE_SECRET_KEYS` / `SUPABASE_SECRET_KEY` / `SUPABASE_SERVICE_ROLE_KEY` | Auto-injected | Server-side privileged DB/RPC calls (`resolveSupabaseServiceKey` supports all formats) |
| **App Server / Cloudflare Worker** (`wrangler` / hosting env) | `SUPABASE_URL` / `VITE_SUPABASE_URL` | Required | Supabase endpoint URL |
| **App Server / Cloudflare Worker** | `SUPABASE_PUBLISHABLE_KEY` / `VITE_SUPABASE_PUBLISHABLE_KEY` | Required | Publishable key for user-scoped JWT clients (`SUPABASE_SERVICE_ROLE_KEY` **not** required on Worker) |
| **App Server / Cloudflare Worker** | `HF_API_TOKEN` *(or `HF_TOKEN`)* | Required for live HF inference | Authenticates video HF Space + Hugging Face Serverless Inference image classifier (`Ateeqq/ai-vs-human-image-detector`) |
| **App Server / Cloudflare Worker** | `RECEIPT_SIGNING_SEED` | Required for signed receipts | Ed25519 signing seed (`/.well-known/verifai-keys.json` + `/api/analyze-image` + chat image receipts) |
| **App Server / Cloudflare Worker** | `VERIFAI_IMAGE_PRODUCTION_MODE` | Keep unset/`false` until deployed; set `"true"` after deploy | Gates live JWT auth, DB rate limits, persistence, signed receipts, and real image credit billing on `/api/chat` |
| **App Server / Cloudflare Worker** | `VERIFAI_IMAGE_FORENSICS_PRESET` | Optional (`ateeqq_siglip` default) | Allows switching between Apache-2.0 `ateeqq_siglip` and `prithiv_vit` without code edits |

---

## 7. Preservation Guarantee for Existing Users, Balances & Receipts

Verified across all 5 SQL files and `consolidated_additive_migrations.sql`:
- **Existing Users (`auth.users`, `public.profiles`):** Zero `DELETE`, `TRUNCATE`, or `UPDATE` statements touch existing `profiles` rows; existing confirmed accounts keep their current roles and records cleanly.
- **Existing Credit Balances (`credit_ledger`, `credit_allocations`, `credit_draws`):** Zero historical rows modified; `0005` / `0008` triggers and balance sums remain untouched, while `VERIFAI_IMAGE_PRODUCTION_MODE` stays off by default so demo chat deducts `0` real credits until approved.
- **Historical Receipts (`verification_receipts`):** Zero existing receipts modified or deleted; read-only verification before and after migration can be run safely with [`supabase/verification/verify_lovable_cloud_schema.sql`](../supabase/verification/verify_lovable_cloud_schema.sql).
