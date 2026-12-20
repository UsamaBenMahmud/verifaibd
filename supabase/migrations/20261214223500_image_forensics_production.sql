-- Additive Image Forensics Production Integration Migration (DRAFT — DO NOT APPLY UNAPPROVED)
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
