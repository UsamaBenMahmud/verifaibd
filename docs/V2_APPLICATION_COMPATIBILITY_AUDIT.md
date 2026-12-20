# VerifAI V2 Application Compatibility Audit (`ysneikxgxrgibapajuur`)

**Status:** Static & codebase audit complete. Existing uncommitted application files were preserved untouched.  
**Reference Schema:** [`supabase/deployment/fresh_bootstrap_v2.sql`](../supabase/deployment/fresh_bootstrap_v2.sql)

This document lists every frontend query, server function, API route, and Edge Function interaction against `fresh_bootstrap_v2.sql` and identifies exact changes required **before** live deployment without weakening V2 security controls.

---

## 1. Breaking Incompatibilities Requiring Code Changes Before Enabling V2 in Production

### 1.1 `check_chat_image_rate_limit` Signature Mismatch (FIXED IN CODE)
- **File & Line:** `src/lib/chat/imageProduction.server.ts:104-137` (`checkDbBackedChatImageRateLimit`)
- **Resolution Applied:** Updated `checkDbBackedChatImageRateLimit` to call `rpcClient.rpc("check_chat_image_rate_limit")` with **zero arguments**, removed caller-supplied `maxRequests` / `windowSeconds` overrides from `ProductionChatImageDeps`, and added regression tests in `src/lib/__tests__/imageForensicsProduction.test.ts` verifying zero-argument RPC invocation and server-returned limit handling against `fresh_bootstrap_v2.sql`.

### 1.2 `supabase/config.toml` Project Target Updated (FIXED IN CONFIG)
- **File & Line:** `supabase/config.toml:1`
- **Resolution Applied:** Updated `project_id = "ysneikxgxrgibapajuur"` so Supabase CLI targets the new project when Edge Function deployment is approved.

---

## 2. Behavioral Differences & Required Wiring for Future/Pending Features

### 2.1 `chat_messages` Persistence (`role = 'assistant'`, `tool_calls`, `tool_results`, `receipt_id`)
- **Affected Files:** `src/components/chat/ChatWorkspace.tsx` (currently `localStorage` demo mode `verifai_chat_demo_session_v1`), `src/routes/api/chat.ts`
- **V2 Policy:** Authenticated browser clients can `INSERT` **only** rows where `role = 'user' AND tool_calls IS NULL AND tool_results IS NULL AND receipt_id IS NULL AND credit_event_key IS NULL`, and cannot `UPDATE` `chat_messages`.
- **Compatibility Impact:**
  - Current demo `/chat` does **not** write to `chat_messages` yet, so nothing breaks today.
  - When persisting real chat history in `/chat`, browser client code MUST only insert `role = 'user'` rows (or let server routes handle both); assistant replies, tool metadata, verification receipts, and billing keys MUST be inserted server-side via `service_role` calling `public.chat_persist_assistant_message(...)` or direct `service_role` table insert.

### 2.2 `image_forensic_reports` Direct Client Insert Blocked
- **Affected Files:** `src/lib/chat/imageProduction.server.ts`, `supabase/functions/chat-billing/index.ts`
- **V2 Policy:** `INSERT` and `UPDATE` on `image_forensic_reports` are revoked from `authenticated` (only `SELECT` and `DELETE` remain for owners).
- **Compatibility Impact:** Fully compatible with the existing production pipeline because `imageProduction.server.ts` calls `chat-billing` (`action: "record_image_report"`) -> `supabaseAdmin.rpc("chat_persist_image_receipt_and_report", ...)` under `service_role`. Future UI code reading history must use `SELECT` on `image_forensic_reports` and never attempt direct client `.insert(...)`.

### 2.3 `community_posts` & `increment_community_support(post_id)`
- **Affected Files:** None currently active in `src/routes/` (verified by codebase search). Table and RPC exist in `src/integrations/supabase/types.ts`.
- **V2 Policy:**
  - `SELECT` on `community_posts` is granted only on columns `(id, username_anon, body, tags, support_count, created_at)` — `user_id` is withheld to protect anonymity. Any future frontend query **must** list explicit safe columns instead of `.select("*")` (or use a view without `user_id`).
  - `INSERT` requires `authenticated` (`user_id = auth.uid()` and `support_count = 0`).
  - `increment_community_support(post_id uuid)` requires an authenticated JWT (`auth.uid() IS NOT NULL`) and allows at most one support per user per post (`community_post_supports`). Anonymous visitors cannot increment counts.

### 2.4 `analyses`, `public_analyses`, and `public_feed`
- **Affected Files:** None currently active in `src/routes/` (`Analyzer.tsx` / `/api/analyze-image` / `/v1/analyze` write to `verification_receipts`, not `analyses`). Table and views exist in `src/integrations/supabase/types.ts`.
- **V2 Policy:**
  - Direct access to `public.analyses` is revoked for `anon`, and authenticated users can only read/insert their own rows (`auth.uid() = user_id`).
  - Public consumers **must** query `public.public_analyses` or `public.public_feed` (which now safely project anonymized verdict rows via `get_public_analyses()` / `get_public_feed()` instead of failing `security_invoker` RLS on `analyses`).

### 2.5 `profiles` Direct Client Mutations
- **Affected Files:** `src/lib/admin.functions.ts:72` (uses `supabaseAdmin`), `src/components/SignIn.tsx`, `src/components/AuthPage.tsx`, `src/components/account/AccountSettings.tsx`
- **V2 Policy:** `anon` has zero access to `profiles`. Signed-in users can read/update only their own non-privileged columns (`display_name`, `full_name`, `organization`); `role`, `is_admin`, `email`, and `id` cannot be modified via browser JWTs. Admins read all profiles via non-recursive `is_admin(auth.uid())`.
- **Compatibility Impact:** 100% compatible with current code. Any future profile editor UI must not include `email`, `role`, or `is_admin` in client `.update({...})` payloads.

### 2.6 `is_admin(_user_id)` Anti-Enumeration Guard
- **Affected Files:**
  - `src/lib/admin.functions.ts:8` (`ctx.supabase.rpc("is_admin", { _user_id: ctx.userId })` -> passes `auth.uid()` -> returns `true`/`false`)
  - `src/lib/pilot.functions.ts:61` (`ctx.supabase.rpc("is_admin", { _user_id: ctx.userId })` -> passes `auth.uid()`)
  - `src/lib/admin.functions.ts:82,94`, `src/lib/credits.server.ts:88`, `supabase/functions/chat-billing/index.ts:111`, `supabase/functions/mcp-bridge/index.ts:145` (all use `supabaseAdmin` / `service_role`)
- **Compatibility Impact:** 100% compatible. Non-`service_role` callers passing another user's UUID receive `false` cleanly.

### 2.7 Organization Billing (`org_purchase`, `org_fund`, `org_grant`)
- **Affected Files:** `src/routes/api/public/payments/webhook.ts:40`, `src/lib/teams.functions.ts:61,70`, `src/components/account/Teams.tsx:46-58`
- **V2 Policy:** `org_purchase` now requires `_amount > 0`, existing team in `org_teams`, and `_actor` verified as `org_teams.owner_id` or an `'owner'`/`'admin'` in `org_members`.
- **Compatibility Impact:** Compatible with `Teams.tsx` (`canManageTeam(tm.role)` controls team purchase UI) and `webhook.ts` (`credits <= 0` returns early; `userId` and `teamId` passed from Paddle `customData`). Edge case to ensure in future team checkout UI: never allow a plain `'member'` to start a `teamId` checkout because `org_purchase` will reject `'member'` actors (`FORBIDDEN_TEAM_PURCHASE`).

### 2.8 Credit Billing (`reserve_credits`, `consume_credits`, `refund_credits`, `credit_balance`)
- **Affected Files:** `src/lib/credits.ts`, `src/lib/credits.server.ts`, `src/lib/account.functions.ts`, `src/lib/admin.functions.ts`, `src/lib/pricing.functions.ts`, `src/routes/api/analyze-image.ts`, `src/lib/apiHandler.server.ts`, `supabase/functions/chat-billing/index.ts`, `supabase/functions/mcp-bridge/index.ts`
- **V2 Policy:**
  - `refund_credits(_key)` now refunds **only** `reason = 'reserve'` rows (never `'usage'`).
  - `consume_credits(_key, _ref)` skips conversion if `_key || ':refund'` exists.
  - `reserve_credits` prevents duplicate reservations on identical `_key`.
  - `credit_balance(_user)` restricts `authenticated` callers to `auth.uid()`; server paths use `supabaseAdmin` (`service_role`).
- **Compatibility Impact:** 100% compatible with `withCredits`, `chat-billing`, `/api/analyze-image`, and `/v1/analyze` because refunds are only triggered on task failures before `consume_credits`. Admin testing bypass (`is_admin` / `isUnlimited`) remains intact.

### 2.9 Environment Variables & TypeScript Schema Types
- **Server Runtime (`src/integrations/supabase/client.server.ts`):** Requires `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` for TanStack server functions and API routes (`account`, `admin`, `pilot`, `trust`, `teams`, `payments/webhook`, `analyze-image`, `v1/analyze`).
- **Generated Types (`src/integrations/supabase/types.ts`):** Still reflects the pre-2026-12 schema (35 tables, 2 views, 14 functions). After applying `fresh_bootstrap_v2.sql` to `ysneikxgxrgibapajuur`, regenerate `src/integrations/supabase/types.ts` so `chat_sessions`, `chat_messages`, `chat_usage_counters`, `chat_question_events`, `chat_rate_limit_events`, `image_forensic_reports`, `community_post_supports`, and new RPCs are typed without `asMcpRpcClient` casts.
- **Test Suites Reading Historical Migrations:**
  - `src/lib/__tests__/dbIntegration.test.ts` and `src/lib/__tests__/imageForensicsProduction.test.ts` read the historical `20261214*` migration files directly. Leave historical migrations untouched and add V2 checks only if adding dedicated V2 migration tests later.

---

## 3. Pre-Deployment Action Checklist

1. [x] Update `checkDbBackedChatImageRateLimit` in [imageProduction.server.ts](file:///d:/verifaibd/src/lib/chat/imageProduction.server.ts#L104-L137) to invoke `check_chat_image_rate_limit` with 0 arguments (and align unit tests in `src/lib/__tests__/imageForensicsProduction.test.ts`).
2. [ ] Execute [`fresh_bootstrap_v2.sql`](../supabase/deployment/fresh_bootstrap_v2.sql) in Supabase SQL Editor for `ysneikxgxrgibapajuur` after approval.
3. [ ] Run [`verify_lovable_cloud_schema.sql`](../supabase/verification/verify_lovable_cloud_schema.sql) and verify all RLS, column grants, triggers, and RPC permissions.
4. [x] Update [`supabase/config.toml`](../supabase/config.toml) (`project_id = "ysneikxgxrgibapajuur"`). *(Pending approval to set Edge Function + server secrets and deploy Edge Functions.)*
5. [ ] Regenerate `src/integrations/supabase/types.ts` against `ysneikxgxrgibapajuur`.
6. [ ] Sign up and verify email for `usamabenmahmud.math@gmail.com` to trigger `on_owner_confirmed`.
