-- =============================================================================
-- VerifAI Consolidated Additive Database Deployment Package (REVIEW ONLY)
-- Source migrations (strict execution order):
--   1. 20261214170000_mcp_user_scoped_rpcs.sql
--   2. 20261214210000_harden_auth_and_owner_admin.sql
--   3. 20261214210500_chat_sessions_and_credits.sql
--   4. 20261214214000_restrict_credit_balance_rpc.sql
--   5. 20261214223500_image_forensics_production.sql
-- DO NOT run unapproved. Preserves existing users, balances, and receipts.
-- =============================================================================

BEGIN;

-- -----------------------------------------------------------------------------
-- PART: supabase/migrations/20261214170000_mcp_user_scoped_rpcs.sql
-- -----------------------------------------------------------------------------
-- Milestone 1.5: Narrowly scoped, auth.uid()-locked read RPCs for VerifAI MCP.
-- Enables JWT-authenticated MCP requests (and internal /api/chat) to use
-- SUPABASE_PUBLISHABLE_KEY + user JWT with zero local SUPABASE_SERVICE_ROLE_KEY,
-- while keeping verification_receipts (delete_token_hash) and arbitrary-user
-- credit functions protected from direct table/parameter access.

CREATE OR REPLACE FUNCTION public.mcp_my_account_status()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_suspended boolean := false;
  v_unlimited boolean := false;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT (af.suspended_at IS NOT NULL)
    INTO v_suspended
    FROM public.account_flags AS af
   WHERE af.user_id = v_uid
   LIMIT 1;

  v_unlimited := COALESCE(public.is_admin(v_uid), false);

  RETURN jsonb_build_object(
    'user_id', v_uid,
    'suspended', COALESCE(v_suspended, false),
    'unlimited', v_unlimited
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_my_account_status() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mcp_my_account_status() TO authenticated;

CREATE OR REPLACE FUNCTION public.mcp_my_credit_summary()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_unlimited boolean := false;
  v_balance integer := 0;
  v_breakdown jsonb := '[]'::jsonb;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  v_unlimited := COALESCE(public.is_admin(v_uid), false);
  IF v_unlimited THEN
    RETURN jsonb_build_object(
      'unlimited', true,
      'balance', 999999,
      'breakdown', '[]'::jsonb
    );
  END IF;

  v_balance := GREATEST(0, COALESCE(public.credit_balance(v_uid), 0));

  SELECT COALESCE(
           jsonb_agg(
             jsonb_build_object(
               'source', b.source,
               'remaining', b.remaining,
               'next_expiry', b.next_expiry
             )
           ),
           '[]'::jsonb
         )
    INTO v_breakdown
    FROM public.credit_breakdown(v_uid) AS b;

  RETURN jsonb_build_object(
    'unlimited', false,
    'balance', v_balance,
    'breakdown', v_breakdown
  );
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_my_credit_summary() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mcp_my_credit_summary() TO authenticated;

CREATE OR REPLACE FUNCTION public.mcp_get_approved_pricing_rules()
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_rules jsonb := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT s.value
    INTO v_rules
    FROM public.app_settings AS s
   WHERE s.key = 'pricing_rules'
     AND lower(s.status) = 'approved'
   ORDER BY s.updated_at DESC
   LIMIT 1;

  RETURN v_rules;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_get_approved_pricing_rules() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mcp_get_approved_pricing_rules() TO authenticated;

CREATE OR REPLACE FUNCTION public.mcp_get_my_receipt(_receipt_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_receipt jsonb := NULL;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF _receipt_id IS NULL THEN
    RETURN NULL;
  END IF;

  -- Strictly exclude delete_token_hash, consent_id, api_key_id, and user_id.
  SELECT jsonb_build_object(
           'id', vr.id,
           'media_sha256', vr.media_sha256,
           'verdict', vr.verdict,
           'score', vr.score,
           'model_version', vr.model_version,
           'created_at', vr.created_at,
           'analyzed_at', vr.analyzed_at,
           'media_deleted_at', vr.media_deleted_at,
           'signed_at', vr.signed_at,
           'source', vr.source,
           'report', vr.report,
           'signature', vr.signature,
           'key_id', vr.key_id,
           'signed_payload', vr.signed_payload
         )
    INTO v_receipt
    FROM public.verification_receipts AS vr
   WHERE vr.id = _receipt_id
     AND vr.user_id = v_uid
   LIMIT 1;

  RETURN v_receipt;
END;
$$;

REVOKE ALL ON FUNCTION public.mcp_get_my_receipt(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.mcp_get_my_receipt(uuid) TO authenticated;

-- -----------------------------------------------------------------------------
-- PART: supabase/migrations/20261214210000_harden_auth_and_owner_admin.sql
-- -----------------------------------------------------------------------------
-- Additive Auth & Owner-Admin Hardening Migration
-- Preserves existing users and historical migrations.
-- Fixes:
--   1) Blocks self-assigned admin role via signup raw_user_meta_data in handle_new_user().
--   2) Forces normal signup users to role='citizen' and is_admin=false.
--   3) Updates confirmed owner-admin email to usamabenmahmud.math@gmail.com (post email verification only).
--   4) Prevents users from changing their own role, is_admin, or email on public.profiles.

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, display_name, full_name, role, is_admin)
  VALUES (
    NEW.id,
    NEW.email,
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'display_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      split_part(COALESCE(NEW.email, ''), '@', 1)
    ),
    COALESCE(
      NULLIF(trim(NEW.raw_user_meta_data->>'full_name'), ''),
      NULLIF(trim(NEW.raw_user_meta_data->>'display_name'), ''),
      split_part(COALESCE(NEW.email, ''), '@', 1)
    ),
    'citizen',
    false
  )
  ON CONFLICT (id) DO NOTHING;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.prevent_role_change()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claims text := NULLIF(current_setting('request.jwt.claims', true), '');
  v_jwt_role text := NULL;
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role) OR (NEW.is_admin IS DISTINCT FROM OLD.is_admin) THEN
    IF current_setting('verifai.owner_admin_grant', true) = '1'
       AND pg_trigger_depth() >= 2
       AND COALESCE(session_user, '') <> 'authenticator' THEN
      RETURN NEW;
    END IF;

    IF v_claims IS NOT NULL THEN
      v_jwt_role := v_claims::jsonb->>'role';
    END IF;

    -- Allow direct SQL Editor / service_role changes; block authenticator (PostgREST) non-service roles.
    IF (v_jwt_role IS NOT NULL AND v_jwt_role <> 'service_role')
       OR (session_user = 'authenticator' AND COALESCE(v_jwt_role, '') <> 'service_role') THEN
      RAISE EXCEPTION 'Changing role or is_admin is not permitted';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_role_change() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS prevent_role_change_trg ON public.profiles;
CREATE TRIGGER prevent_role_change_trg
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.prevent_role_change();

-- Belt-and-suspenders: revoke direct column UPDATE and reinforce RLS checks.
REVOKE UPDATE (role, is_admin, email) ON public.profiles FROM anon, authenticated;

DROP POLICY IF EXISTS "users can insert own profile" ON public.profiles;
CREATE POLICY "users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(is_admin, false) = false
    AND role = 'citizen'
  );

DROP POLICY IF EXISTS "users can update own profile" ON public.profiles;
CREATE POLICY "users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND COALESCE(is_admin, false) = (SELECT COALESCE(p.is_admin, false) FROM public.profiles p WHERE p.id = auth.uid())
    AND email IS NOT DISTINCT FROM (SELECT p.email FROM public.profiles p WHERE p.id = auth.uid())
  );

-- Grant admin ONLY to the confirmed owner email after email verification (never hardcodes any password).
CREATE OR REPLACE FUNCTION public.grant_owner_admin()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.email_confirmed_at IS NOT NULL
     AND lower(COALESCE(NEW.email, '')) = 'usamabenmahmud.math@gmail.com' THEN
    PERFORM set_config('verifai.owner_admin_grant', '1', true);
    INSERT INTO public.profiles (id, email, role, is_admin)
    VALUES (NEW.id, NEW.email, 'admin', true)
    ON CONFLICT (id) DO UPDATE
      SET is_admin = true,
          role = 'admin',
          email = COALESCE(EXCLUDED.email, public.profiles.email),
          updated_at = now();
    PERFORM set_config('verifai.owner_admin_grant', '', true);
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.grant_owner_admin() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS on_owner_confirmed ON auth.users;
CREATE TRIGGER on_owner_confirmed
  AFTER INSERT OR UPDATE OF email_confirmed_at, email ON auth.users
  FOR EACH ROW EXECUTE FUNCTION public.grant_owner_admin();

-- -----------------------------------------------------------------------------
-- PART: supabase/migrations/20261214210500_chat_sessions_and_credits.sql
-- -----------------------------------------------------------------------------
-- Additive Chat Persistence & Database-Backed Credit Counters Migration
-- Preserves all existing credit_ledger, credit_allocations, credit_draws,
-- reserve_credits, consume_credits, refund_credits, and verification_receipts structures.

CREATE TABLE IF NOT EXISTS public.chat_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  title text NOT NULL DEFAULT 'New Chat' CHECK (char_length(title) BETWEEN 1 AND 160),
  language_preference text NOT NULL DEFAULT 'auto'
    CHECK (language_preference IN ('auto', 'en', 'bn', 'banglish')),
  last_context jsonb NOT NULL DEFAULT '{}'::jsonb,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_sessions_user_updated
  ON public.chat_sessions (user_id, updated_at DESC);

GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_sessions TO authenticated;
GRANT ALL ON public.chat_sessions TO service_role;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own chat sessions select" ON public.chat_sessions;
CREATE POLICY "own chat sessions select" ON public.chat_sessions
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own chat sessions insert" ON public.chat_sessions;
CREATE POLICY "own chat sessions insert" ON public.chat_sessions
  FOR INSERT TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "own chat sessions update" ON public.chat_sessions;
CREATE POLICY "own chat sessions update" ON public.chat_sessions
  FOR UPDATE TO authenticated
  USING (auth.uid() = user_id)
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "own chat sessions delete" ON public.chat_sessions;
CREATE POLICY "own chat sessions delete" ON public.chat_sessions
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.chat_messages (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id uuid NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_message_id uuid,
  role text NOT NULL CHECK (role IN ('user', 'assistant')),
  content text NOT NULL CHECK (char_length(content) BETWEEN 1 AND 12000),
  language text NOT NULL DEFAULT 'en' CHECK (language IN ('en', 'bn', 'banglish')),
  tool_calls jsonb,
  tool_results jsonb,
  receipt_id uuid REFERENCES public.verification_receipts(id) ON DELETE SET NULL,
  credit_event_key text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_messages_session_created
  ON public.chat_messages (session_id, created_at ASC);

CREATE UNIQUE INDEX IF NOT EXISTS idx_chat_messages_client_dedup
  ON public.chat_messages (user_id, client_message_id)
  WHERE client_message_id IS NOT NULL;

GRANT SELECT, INSERT, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own chat messages select" ON public.chat_messages;
CREATE POLICY "own chat messages select" ON public.chat_messages
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own chat messages insert" ON public.chat_messages;
CREATE POLICY "own chat messages insert" ON public.chat_messages
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND EXISTS (
      SELECT 1 FROM public.chat_sessions s
      WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  );

DROP POLICY IF EXISTS "own chat messages delete" ON public.chat_messages;
CREATE POLICY "own chat messages delete" ON public.chat_messages
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Per-user ordinary-question billing counter: service_role mutates only; users can only read own row.
CREATE TABLE IF NOT EXISTS public.chat_usage_counters (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  ordinary_user_questions bigint NOT NULL DEFAULT 0 CHECK (ordinary_user_questions >= 0),
  billed_bundles bigint NOT NULL DEFAULT 0 CHECK (billed_bundles >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.chat_usage_counters TO authenticated;
GRANT ALL ON public.chat_usage_counters TO service_role;
ALTER TABLE public.chat_usage_counters ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own chat usage select" ON public.chat_usage_counters;
CREATE POLICY "own chat usage select" ON public.chat_usage_counters
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Atomic idempotency & finalization state per ordinary user question (service_role only).
CREATE TABLE IF NOT EXISTS public.chat_question_events (
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  client_message_id uuid NOT NULL,
  session_id uuid NOT NULL REFERENCES public.chat_sessions(id) ON DELETE CASCADE,
  question_number bigint NOT NULL CHECK (question_number > 0),
  bundle_index bigint NOT NULL CHECK (bundle_index >= 0),
  reserved boolean NOT NULL DEFAULT false,
  reservation_key text UNIQUE,
  finalized_outcome text CHECK (finalized_outcome IN ('consume', 'refund')),
  created_at timestamptz NOT NULL DEFAULT now(),
  finalized_at timestamptz,
  PRIMARY KEY (user_id, client_message_id)
);

GRANT ALL ON public.chat_question_events TO service_role;
ALTER TABLE public.chat_question_events ENABLE ROW LEVEL SECURITY;

-- Atomically registers one ordinary user question and reserves 2 credits on every 10th question
-- (#10, #20, #30, ...) in one ACID transaction. Assistant responses never call this function.
-- Retries with the same _client_msg_id are strictly idempotent even before chat_messages is saved.
CREATE OR REPLACE FUNCTION public.chat_register_ordinary_question(
  _user_id uuid,
  _session_id uuid,
  _client_msg_id uuid,
  _unlimited boolean DEFAULT false
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_counter public.chat_usage_counters;
  v_existing public.chat_question_events;
  v_target_bundles bigint := 0;
  v_has_pending_reservation boolean := false;
  v_should_charge boolean := false;
  v_key text := NULL;
  v_remaining integer := NULL;
BEGIN
  IF _user_id IS NULL OR _session_id IS NULL OR _client_msg_id IS NULL THEN
    RAISE EXCEPTION 'Invalid arguments';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.chat_sessions s
    WHERE s.id = _session_id AND s.user_id = _user_id
  ) THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('chat_counter:' || _user_id::text));

  INSERT INTO public.chat_usage_counters (user_id, ordinary_user_questions, billed_bundles)
  VALUES (_user_id, 0, 0)
  ON CONFLICT (user_id) DO NOTHING;

  -- Strict idempotency on (user_id, client_message_id), even during in-flight retries.
  SELECT * INTO v_existing
    FROM public.chat_question_events e
   WHERE e.user_id = _user_id AND e.client_message_id = _client_msg_id;

  IF FOUND THEN
    v_remaining := CASE
      WHEN COALESCE(_unlimited, false) THEN 999999
      ELSE public.credit_balance(_user_id)
    END;
    RETURN jsonb_build_object(
      'already_processed', true,
      'question_number', v_existing.question_number,
      'bundle_index', v_existing.bundle_index,
      'reserved', v_existing.reserved,
      'finalized_outcome', v_existing.finalized_outcome,
      'amount', CASE WHEN v_existing.reserved THEN 2 ELSE 0 END,
      'remaining', v_remaining,
      'idempotency_key', v_existing.reservation_key
    );
  END IF;

  UPDATE public.chat_usage_counters
     SET ordinary_user_questions = ordinary_user_questions + 1,
         updated_at = now()
   WHERE user_id = _user_id
   RETURNING * INTO v_counter;

  v_target_bundles := floor(v_counter.ordinary_user_questions / 10.0)::bigint;
  v_has_pending_reservation := EXISTS (
    SELECT 1 FROM public.chat_question_events e
     WHERE e.user_id = _user_id
       AND e.bundle_index = v_target_bundles
       AND e.reserved = true
       AND e.finalized_outcome IS DISTINCT FROM 'refund'
  );
  v_should_charge := (NOT COALESCE(_unlimited, false))
    AND (v_target_bundles > v_counter.billed_bundles)
    AND (NOT v_has_pending_reservation);

  -- Per-attempt reservation key ensures a retry after a refunded bundle failure is still charged cleanly.
  IF v_should_charge THEN
    v_key := 'chat:bundle:' || _user_id::text || ':' || v_target_bundles::text || ':' || _client_msg_id::text;
    v_remaining := public.reserve_credits(_user_id, 2, v_key);
  ELSIF NOT COALESCE(_unlimited, false) THEN
    v_remaining := public.credit_balance(_user_id);
  ELSE
    v_remaining := 999999;
  END IF;

  INSERT INTO public.chat_question_events (
    user_id,
    client_message_id,
    session_id,
    question_number,
    bundle_index,
    reserved,
    reservation_key
  )
  VALUES (
    _user_id,
    _client_msg_id,
    _session_id,
    v_counter.ordinary_user_questions,
    v_target_bundles,
    v_should_charge,
    v_key
  );

  RETURN jsonb_build_object(
    'already_processed', false,
    'question_number', v_counter.ordinary_user_questions,
    'billed_bundles', v_counter.billed_bundles,
    'bundle_index', v_target_bundles,
    'reserved', v_should_charge,
    'amount', CASE WHEN v_should_charge THEN 2 ELSE 0 END,
    'remaining', v_remaining,
    'idempotency_key', v_key
  );
END;
$$;

-- Finalizes a registered ordinary-question event at most once.
-- Prevents post-consume refund abuse or repeated counter rollbacks.
CREATE OR REPLACE FUNCTION public.chat_finalize_ordinary_question(
  _user_id uuid,
  _client_msg_id uuid,
  _outcome text,
  _ref_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_event public.chat_question_events;
  v_key text;
  v_remaining integer := 0;
BEGIN
  IF _user_id IS NULL OR _client_msg_id IS NULL OR _outcome NOT IN ('consume', 'refund') THEN
    RAISE EXCEPTION 'Invalid arguments';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('chat_counter:' || _user_id::text));

  SELECT * INTO v_event
    FROM public.chat_question_events e
   WHERE e.user_id = _user_id AND e.client_message_id = _client_msg_id
   FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'QUESTION_EVENT_NOT_FOUND';
  END IF;

  -- Immutable finalization: cannot flip consume -> refund or double-rollback counter.
  IF v_event.finalized_outcome IS NOT NULL THEN
    v_remaining := public.credit_balance(_user_id);
    RETURN jsonb_build_object(
      'ok', true,
      'already_finalized', true,
      'outcome', v_event.finalized_outcome,
      'remaining', v_remaining
    );
  END IF;

  v_key := v_event.reservation_key;

  IF _outcome = 'consume' THEN
    IF v_event.reserved AND v_event.bundle_index > 0 AND v_key IS NOT NULL THEN
      PERFORM public.consume_credits(v_key, COALESCE(_ref_id, v_key));
      UPDATE public.chat_usage_counters
         SET billed_bundles = GREATEST(billed_bundles, v_event.bundle_index),
             updated_at = now()
       WHERE user_id = _user_id;
    END IF;
  ELSE
    IF v_event.reserved AND v_event.bundle_index > 0 AND v_key IS NOT NULL THEN
      -- Only refund if the ledger entry is still in unrefunded 'reserve' state (never after 'usage').
      IF EXISTS (
        SELECT 1 FROM public.credit_ledger l
         WHERE l.idempotency_key = v_key AND l.reason = 'reserve'
      ) AND NOT EXISTS (
        SELECT 1 FROM public.credit_ledger r
         WHERE r.idempotency_key = v_key || ':refund'
      ) THEN
        PERFORM public.refund_credits(v_key);
      END IF;
    END IF;
    UPDATE public.chat_usage_counters
       SET ordinary_user_questions = GREATEST(0, ordinary_user_questions - 1),
           updated_at = now()
     WHERE user_id = _user_id;
  END IF;

  UPDATE public.chat_question_events
     SET finalized_outcome = _outcome,
         finalized_at = now()
   WHERE user_id = _user_id AND client_message_id = _client_msg_id;

  v_remaining := public.credit_balance(_user_id);
  RETURN jsonb_build_object(
    'ok', true,
    'already_finalized', false,
    'outcome', _outcome,
    'remaining', v_remaining
  );
END;
$$;

-- Refunds a video task reservation ONLY while it is still in 'reserve' state (never after 'usage').
CREATE OR REPLACE FUNCTION public.chat_refund_reserved_video(_key text)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _key IS NULL OR _key NOT LIKE 'chat:video:%' THEN
    RAISE EXCEPTION 'Invalid video reservation key';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.credit_ledger l
     WHERE l.idempotency_key = _key AND l.reason = 'reserve'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.credit_ledger r
     WHERE r.idempotency_key = _key || ':refund'
  ) THEN
    PERFORM public.refund_credits(_key);
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.chat_register_ordinary_question(uuid, uuid, uuid, boolean)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_register_ordinary_question(uuid, uuid, uuid, boolean)
  TO service_role;

REVOKE ALL ON FUNCTION public.chat_finalize_ordinary_question(uuid, uuid, text, text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_finalize_ordinary_question(uuid, uuid, text, text)
  TO service_role;

REVOKE ALL ON FUNCTION public.chat_refund_reserved_video(text)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_refund_reserved_video(text)
  TO service_role;

-- Defense-in-depth: re-assert service_role-only EXECUTE on underlying ledger RPCs so direct RPC calls
-- from anon/authenticated can never bypass chat_finalize_ordinary_question / chat_refund_reserved_video.
REVOKE ALL ON FUNCTION public.reserve_credits(uuid, integer, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_credits(uuid, integer, text) TO service_role;
REVOKE ALL ON FUNCTION public.consume_credits(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_credits(text, text) TO service_role;
REVOKE ALL ON FUNCTION public.refund_credits(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.refund_credits(text) TO service_role;

-- -----------------------------------------------------------------------------
-- PART: supabase/migrations/20261214214000_restrict_credit_balance_rpc.sql
-- -----------------------------------------------------------------------------
-- Additive Privacy Hardening for public.credit_balance(uuid)
-- Preserves existing credit_ledger, credit_allocations, credit_draws data and historical migrations.
-- 1) Restricts authenticated PostgREST callers of public.credit_balance(_user) to their own auth.uid().
-- 2) Preserves service_role callers (Edge Functions, server routes, internal SQL RPCs).
-- 3) Adds explicit admin RPC public.admin_get_credit_balance(_user) gated by is_admin(auth.uid()) or service_role.

CREATE OR REPLACE FUNCTION public.credit_balance(_user uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claims text := NULLIF(current_setting('request.jwt.claims', true), '');
  v_jwt_role text := NULL;
  v_uid uuid := auth.uid();
BEGIN
  IF v_claims IS NOT NULL THEN
    v_jwt_role := v_claims::jsonb->>'role';
  END IF;

  -- Allow service_role calls and trusted direct database sessions (migrations/SQL editor without PostgREST JWT).
  IF v_jwt_role = 'service_role'
     OR (COALESCE(session_user, '') <> 'authenticator' AND v_jwt_role IS NULL) THEN
    RETURN (
      SELECT COALESCE(SUM(remaining_amount), 0)::int
        FROM public.credit_allocations
       WHERE user_id = _user
         AND (expires_at IS NULL OR expires_at > now())
    );
  END IF;

  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF _user IS NULL OR _user <> v_uid THEN
    RAISE EXCEPTION 'Cross-user credit balance access is forbidden' USING ERRCODE = '42501';
  END IF;

  RETURN (
    SELECT COALESCE(SUM(remaining_amount), 0)::int
      FROM public.credit_allocations
     WHERE user_id = v_uid
       AND (expires_at IS NULL OR expires_at > now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.credit_balance(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.credit_balance(uuid) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.admin_get_credit_balance(_user uuid)
RETURNS integer
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claims text := NULLIF(current_setting('request.jwt.claims', true), '');
  v_jwt_role text := NULL;
  v_uid uuid := auth.uid();
BEGIN
  IF v_claims IS NOT NULL THEN
    v_jwt_role := v_claims::jsonb->>'role';
  END IF;

  IF NOT (
    v_jwt_role = 'service_role'
    OR (COALESCE(session_user, '') <> 'authenticator' AND v_jwt_role IS NULL)
    OR (v_uid IS NOT NULL AND COALESCE(public.is_admin(v_uid), false))
  ) THEN
    RAISE EXCEPTION 'Admin privileges required' USING ERRCODE = '42501';
  END IF;

  IF _user IS NULL THEN
    RETURN 0;
  END IF;

  RETURN (
    SELECT COALESCE(SUM(remaining_amount), 0)::int
      FROM public.credit_allocations
     WHERE user_id = _user
       AND (expires_at IS NULL OR expires_at > now())
  );
END;
$$;

REVOKE ALL ON FUNCTION public.admin_get_credit_balance(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_get_credit_balance(uuid) TO authenticated, service_role;

-- -----------------------------------------------------------------------------
-- PART: supabase/migrations/20261214223500_image_forensics_production.sql
-- -----------------------------------------------------------------------------
-- Additive Image Forensics Production Integration Migration (DRAFT â€” DO NOT APPLY UNAPPROVED)
-- Preserves all historical migrations, credit_ledger triggers, and video detection structures.
-- Adds:
--   1) DB-backed sliding-window rate limiting (`chat_rate_limit_events` + `check_chat_image_rate_limit`).
--   2) User-scoped persistence for metadata-only image analysis reports (`image_forensic_reports`),
--      strictly forbidding original image bytes or base64 data URLs.
--   3) Reserve-only image credit refund guard (`chat_refund_reserved_image`) blocking post-consume refunds.
--   4) Atomic receipt + report persistence RPC (`chat_persist_image_receipt_and_report`).

CREATE TABLE IF NOT EXISTS public.chat_rate_limit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('chat_image', 'chat_video', 'chat_message')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_rate_limit_user_scope_time
  ON public.chat_rate_limit_events (user_id, scope, created_at DESC);

GRANT ALL ON public.chat_rate_limit_events TO service_role;
ALTER TABLE public.chat_rate_limit_events ENABLE ROW LEVEL SECURITY;

-- Production-safe DB sliding-window rate limiter callable via user-scoped JWT client (`auth.uid()`).
-- Never trusts caller-supplied user IDs and never stores raw IPs.
CREATE OR REPLACE FUNCTION public.check_chat_image_rate_limit(
  _max_requests integer DEFAULT 20,
  _window_seconds integer DEFAULT 3600
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_max integer := GREATEST(1, LEAST(COALESCE(_max_requests, 20), 500));
  v_window integer := GREATEST(60, LEAST(COALESCE(_window_seconds, 3600), 86400));
  v_cutoff timestamptz := now() - make_interval(secs => v_window);
  v_used integer := 0;
  v_oldest timestamptz;
  v_retry_after integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('chat_rl:chat_image:' || v_uid::text));

  DELETE FROM public.chat_rate_limit_events
   WHERE user_id = v_uid
     AND scope = 'chat_image'
     AND created_at < v_cutoff;

  SELECT count(*)::int, min(created_at)
    INTO v_used, v_oldest
    FROM public.chat_rate_limit_events
   WHERE user_id = v_uid
     AND scope = 'chat_image'
     AND created_at >= v_cutoff;

  IF v_used >= v_max THEN
    v_retry_after := GREATEST(
      1,
      ceil(EXTRACT(EPOCH FROM ((v_oldest + make_interval(secs => v_window)) - now())))::int
    );
    RETURN jsonb_build_object(
      'allowed', false,
      'used', v_used,
      'limit', v_max,
      'remaining', 0,
      'retry_after_seconds', v_retry_after
    );
  END IF;

  INSERT INTO public.chat_rate_limit_events (user_id, scope)
  VALUES (v_uid, 'chat_image');

  RETURN jsonb_build_object(
    'allowed', true,
    'used', v_used + 1,
    'limit', v_max,
    'remaining', GREATEST(0, v_max - (v_used + 1)),
    'retry_after_seconds', 0
  );
END;
$$;

REVOKE ALL ON FUNCTION public.check_chat_image_rate_limit(integer, integer)
  FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_chat_image_rate_limit(integer, integer)
  TO authenticated, service_role;

-- Metadata-only forensic reports (strict process-and-delete: NEVER stores original image bytes or data URLs).
CREATE TABLE IF NOT EXISTS public.image_forensic_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  job_id uuid NOT NULL,
  media_sha256 text NOT NULL CHECK (media_sha256 ~ '^[0-9a-f]{64}$'),
  authenticity_assessment text NOT NULL
    CHECK (authenticity_assessment IN ('LIKELY_AI_GENERATED', 'LIKELY_HUMAN_CAPTURED', 'UNCERTAIN', 'INCONCLUSIVE')),
  ai_generated_probability numeric CHECK (ai_generated_probability IS NULL OR (ai_generated_probability >= 0 AND ai_generated_probability <= 1)),
  human_probability numeric CHECK (human_probability IS NULL OR (human_probability >= 0 AND human_probability <= 1)),
  confidence numeric CHECK (confidence IS NULL OR (confidence >= 0 AND confidence <= 1)),
  format text NOT NULL CHECK (format IN ('jpeg', 'png', 'webp')),
  mime_type text NOT NULL CHECK (mime_type IN ('image/jpeg', 'image/png', 'image/webp')),
  width integer NOT NULL CHECK (width BETWEEN 32 AND 10000),
  height integer NOT NULL CHECK (height BETWEEN 32 AND 10000),
  bytes integer NOT NULL CHECK (bytes > 0 AND bytes <= 10485760),
  manipulation_indicators jsonb NOT NULL DEFAULT '[]'::jsonb
    CHECK (
      jsonb_typeof(manipulation_indicators) = 'array'
      AND length(manipulation_indicators::text) <= 16384
      AND manipulation_indicators::text NOT ILIKE '%data:image/%'
    ),
  model_info jsonb NOT NULL
    CHECK (
      jsonb_typeof(model_info) = 'object'
      AND length(model_info::text) <= 4096
      AND model_info::text NOT ILIKE '%data:image/%'
    ),
  receipt_id uuid REFERENCES public.verification_receipts(id) ON DELETE SET NULL,
  media_deleted_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE UNIQUE INDEX IF NOT EXISTS idx_image_forensic_reports_user_job
  ON public.image_forensic_reports (user_id, job_id);

CREATE INDEX IF NOT EXISTS idx_image_forensic_reports_user_created
  ON public.image_forensic_reports (user_id, created_at DESC);

GRANT SELECT, INSERT, DELETE ON public.image_forensic_reports TO authenticated;
GRANT ALL ON public.image_forensic_reports TO service_role;
ALTER TABLE public.image_forensic_reports ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "own image reports select" ON public.image_forensic_reports;
CREATE POLICY "own image reports select" ON public.image_forensic_reports
  FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "own image reports insert" ON public.image_forensic_reports;
CREATE POLICY "own image reports insert" ON public.image_forensic_reports
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND (
      receipt_id IS NULL
      OR EXISTS (
        SELECT 1 FROM public.verification_receipts vr
         WHERE vr.id = receipt_id AND vr.user_id = auth.uid()
      )
    )
  );

DROP POLICY IF EXISTS "own image reports delete" ON public.image_forensic_reports;
CREATE POLICY "own image reports delete" ON public.image_forensic_reports
  FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

-- Refunds an image task reservation ONLY while it belongs to _user_id and is in unrefunded 'reserve' state.
CREATE OR REPLACE FUNCTION public.chat_refund_reserved_image(
  _key text,
  _user_id uuid
)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _user_id IS NULL OR _key IS NULL OR _key NOT LIKE ('chat:image:' || _user_id::text || ':%') THEN
    RAISE EXCEPTION 'Invalid image reservation key or owner';
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.credit_ledger l
     WHERE l.idempotency_key = _key
       AND l.user_id = _user_id
       AND l.reason = 'reserve'
  ) AND NOT EXISTS (
    SELECT 1 FROM public.credit_ledger r
     WHERE r.idempotency_key = _key || ':refund'
  ) THEN
    PERFORM public.refund_credits(_key);
    RETURN true;
  END IF;

  RETURN false;
END;
$$;

REVOKE ALL ON FUNCTION public.chat_refund_reserved_image(text, uuid)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_refund_reserved_image(text, uuid)
  TO service_role;

-- Atomically persists an optional signed verification receipt and metadata-only image report.
-- Never stores original media bytes. Idempotent on (user_id, job_id).
CREATE OR REPLACE FUNCTION public.chat_persist_image_receipt_and_report(
  _user_id uuid,
  _job_id uuid,
  _media_sha256 text,
  _authenticity_assessment text,
  _ai_generated_probability numeric,
  _human_probability numeric,
  _confidence numeric,
  _format text,
  _mime_type text,
  _width integer,
  _height integer,
  _bytes integer,
  _manipulation_indicators jsonb,
  _model_info jsonb,
  _media_deleted_at timestamptz,
  _receipt jsonb DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_existing public.image_forensic_reports;
  v_receipt_id uuid := NULL;
  v_report_id uuid := NULL;
  v_model_version text := COALESCE(_model_info->>'model_id', 'unknown');
BEGIN
  IF _user_id IS NULL OR _job_id IS NULL THEN
    RAISE EXCEPTION 'Invalid user_id or job_id';
  END IF;

  IF _manipulation_indicators::text ILIKE '%data:image/%'
     OR _model_info::text ILIKE '%data:image/%' THEN
    RAISE EXCEPTION 'Raw image payloads are forbidden in persisted reports';
  END IF;

  SELECT * INTO v_existing
    FROM public.image_forensic_reports r
   WHERE r.user_id = _user_id AND r.job_id = _job_id;

  IF FOUND THEN
    RETURN jsonb_build_object(
      'already_persisted', true,
      'report_id', v_existing.id,
      'receipt_id', v_existing.receipt_id
    );
  END IF;

  IF _receipt IS NOT NULL AND jsonb_typeof(_receipt) = 'object' THEN
    v_receipt_id := (_receipt->>'id')::uuid;
    INSERT INTO public.verification_receipts (
      id,
      media_sha256,
      verdict,
      score,
      model_version,
      created_at,
      signature,
      key_id,
      signed_payload,
      analyzed_at,
      media_deleted_at,
      signed_at,
      source,
      delete_token_hash,
      report,
      user_id,
      api_key_id
    )
    VALUES (
      v_receipt_id,
      _media_sha256,
      _receipt->>'verdict',
      (_receipt->>'score')::numeric,
      COALESCE(_receipt->>'model_version', v_model_version),
      COALESCE((_receipt->>'created_at')::timestamptz, now()),
      _receipt->>'signature',
      _receipt->>'key_id',
      _receipt->>'signed_payload',
      COALESCE((_receipt->>'analyzed_at')::timestamptz, _media_deleted_at),
      _media_deleted_at,
      COALESCE((_receipt->>'signed_at')::timestamptz, now()),
      'chat_image',
      NULL,
      jsonb_build_object(
        'verdict',
        CASE
          WHEN (_receipt->>'verdict') = 'LIKELY_FAKE' THEN 'fake'
          WHEN (_receipt->>'verdict') = 'LIKELY_REAL' THEN 'real'
          ELSE 'uncertain'
        END,
        'score', (_receipt->>'score')::numeric,
        'model_version', COALESCE(_receipt->>'model_version', v_model_version),
        'resolution', (_width::text || 'x' || _height::text)
      ),
      _user_id,
      NULL
    )
    ON CONFLICT (id) DO NOTHING;
  END IF;

  INSERT INTO public.image_forensic_reports (
    user_id,
    job_id,
    media_sha256,
    authenticity_assessment,
    ai_generated_probability,
    human_probability,
    confidence,
    format,
    mime_type,
    width,
    height,
    bytes,
    manipulation_indicators,
    model_info,
    receipt_id,
    media_deleted_at
  )
  VALUES (
    _user_id,
    _job_id,
    _media_sha256,
    _authenticity_assessment,
    _ai_generated_probability,
    _human_probability,
    _confidence,
    _format,
    _mime_type,
    _width,
    _height,
    _bytes,
    COALESCE(_manipulation_indicators, '[]'::jsonb),
    _model_info,
    v_receipt_id,
    _media_deleted_at
  )
  ON CONFLICT (user_id, job_id) DO NOTHING
  RETURNING id INTO v_report_id;

  IF v_report_id IS NULL THEN
    SELECT id, receipt_id INTO v_report_id, v_receipt_id
      FROM public.image_forensic_reports
     WHERE user_id = _user_id AND job_id = _job_id;
  END IF;

  RETURN jsonb_build_object(
    'already_persisted', false,
    'report_id', v_report_id,
    'receipt_id', v_receipt_id
  );
END;
$$;

REVOKE ALL ON FUNCTION public.chat_persist_image_receipt_and_report(
  uuid, uuid, text, text, numeric, numeric, numeric, text, text, integer, integer, integer, jsonb, jsonb, timestamptz, jsonb
) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_persist_image_receipt_and_report(
  uuid, uuid, text, text, numeric, numeric, numeric, text, text, integer, integer, integer, jsonb, jsonb, timestamptz, jsonb
) TO service_role;

COMMIT;
