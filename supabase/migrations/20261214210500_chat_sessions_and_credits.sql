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
