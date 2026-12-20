-- =============================================================================
-- VerifAI Complete Fresh-Database Bootstrap Package V2 (REVIEW ONLY — DO NOT AUTO-RUN)
-- Target Project ID: ysneikxgxrgibapajuur
-- Consolidated, deduplicated & security-hardened from:
--   - drizzle/migrations/0000..0009
--   - supabase/migrations/20260522..20261214223500
--   - Verified against src/integrations/supabase/types.ts, src/*, supabase/functions/*
--
-- V2 Security & Compatibility Guarantees:
--   - Non-recursive profiles RLS + column privilege locks + email tamper protection.
--   - Normal signups forced to role='citizen', is_admin=false.
--   - Owner-admin privileges restricted strictly to confirmed usamabenmahmud.math@gmail.com.
--   - Chat users may insert ONLY their own role='user' messages with NULL tool/receipt/billing fields.
--   - Image forensic reports reject direct user inserts (server-side RPC only).
--   - Image rate limiting enforces server-controlled bounds with 0 client limit parameters.
--   - public_analyses & public_feed return safe non-PII public projections cleanly.
--   - Community posts support public anonymized reads + authenticated, idempotent support counts.
--   - Documentation availability defaults start active instead of an expired June 2026 window.
--   - Organization billing rejects non-positive amounts and validates team ownership/membership.
--   - Credit billing blocks duplicate reservations and blocks refunds after consumption ('usage').
-- =============================================================================

BEGIN;

-- =============================================================================
-- PHASE 1: CORE PROFILES, HARDENED AUTH & OWNER-ADMIN TRIGGERS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.profiles (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  email text,
  display_name text,
  full_name text,
  organization text,
  role text NOT NULL DEFAULT 'citizen'
    CHECK (role IN ('citizen', 'journalist', 'researcher', 'organization', 'admin')),
  is_admin boolean NOT NULL DEFAULT false,
  analyses_count integer DEFAULT 0 CHECK (analyses_count IS NULL OR analyses_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

REVOKE ALL ON public.profiles FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.profiles TO authenticated;
GRANT ALL ON public.profiles TO service_role;
REVOKE INSERT (role, is_admin, email), UPDATE (role, is_admin, email) ON public.profiles FROM PUBLIC, anon, authenticated;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.is_admin(_user_id uuid)
RETURNS boolean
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
  IF _user_id IS NULL THEN
    RETURN false;
  END IF;

  IF v_claims IS NOT NULL THEN
    v_jwt_role := v_claims::jsonb->>'role';
  END IF;

  -- Prevent unauthenticated callers or authenticated users from probing other users' admin status.
  IF COALESCE(session_user, '') = 'authenticator'
     AND COALESCE(v_jwt_role, '') <> 'service_role' THEN
    IF v_uid IS NULL OR _user_id <> v_uid THEN
      RETURN false;
    END IF;
  END IF;

  RETURN EXISTS (
    SELECT 1 FROM public.profiles
     WHERE id = _user_id
       AND (is_admin = true OR role = 'admin')
  );
END;
$$;

REVOKE ALL ON FUNCTION public.is_admin(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin(uuid) TO anon, authenticated, service_role;

-- Non-recursive SELECT policies (self by auth.uid(), admins via SECURITY DEFINER helper).
CREATE POLICY "users can read own profile"
  ON public.profiles FOR SELECT TO authenticated
  USING (auth.uid() = id);

CREATE POLICY "Admins read all profiles"
  ON public.profiles FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

-- Self-insert allowed only as non-admin citizen; normal signup is handled by handle_new_user().
CREATE POLICY "users can insert own profile"
  ON public.profiles FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(is_admin, false) = false
    AND role = 'citizen'
  );

-- Non-recursive UPDATE policy: column REVOKE + prevent_role_change_trg lock role, is_admin, email, and id.
CREATE POLICY "users can update own profile"
  ON public.profiles FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (auth.uid() = id);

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
  IF (NEW.role IS DISTINCT FROM OLD.role)
     OR (NEW.is_admin IS DISTINCT FROM OLD.is_admin)
     OR (NEW.email IS DISTINCT FROM OLD.email)
     OR (NEW.id IS DISTINCT FROM OLD.id) THEN
    IF current_setting('verifai.owner_admin_grant', true) = '1'
       AND pg_trigger_depth() >= 2
       AND COALESCE(session_user, '') <> 'authenticator' THEN
      RETURN NEW;
    END IF;

    IF v_claims IS NOT NULL THEN
      v_jwt_role := v_claims::jsonb->>'role';
    END IF;

    IF (v_jwt_role IS NOT NULL AND v_jwt_role <> 'service_role')
       OR (session_user = 'authenticator' AND COALESCE(v_jwt_role, '') <> 'service_role') THEN
      RAISE EXCEPTION 'Changing role, is_admin, email, or id is not permitted';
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

-- =============================================================================
-- PHASE 2: VERIFICATION RECEIPTS, CONSENT, ANALYSES & SAFE PUBLIC VIEWS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL,
  retention_text text NOT NULL,
  language text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.consent_records FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.consent_records TO service_role;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.verification_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_sha256 text NOT NULL,
  verdict text NOT NULL,
  score numeric NOT NULL,
  model_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  signature text NOT NULL,
  key_id text NOT NULL,
  signed_payload text NOT NULL,
  consent_id uuid REFERENCES public.consent_records(id) ON DELETE SET NULL,
  consent_at timestamptz,
  analyzed_at timestamptz,
  media_deleted_at timestamptz,
  signed_at timestamptz,
  source text NOT NULL DEFAULT 'web',
  delete_token_hash text,
  report jsonb,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  api_key_id uuid
);

CREATE INDEX IF NOT EXISTS receipts_user_idx
  ON public.verification_receipts (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS receipts_created_idx
  ON public.verification_receipts (created_at DESC);

REVOKE ALL ON public.verification_receipts FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.verification_receipts TO service_role;
ALTER TABLE public.verification_receipts ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.report_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL REFERENCES public.verification_receipts(id) ON DELETE CASCADE,
  answer text NOT NULL CHECK (answer IN ('yes', 'no', 'not_sure')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS report_feedback_receipt_idx
  ON public.report_feedback (receipt_id);

REVOKE ALL ON public.report_feedback FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.report_feedback TO service_role;
ALTER TABLE public.report_feedback ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.analysis_rate_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS analysis_rate_limits_client_idx
  ON public.analysis_rate_limits (client_hash, created_at);

REVOKE ALL ON public.analysis_rate_limits FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.analysis_rate_limits TO service_role;
ALTER TABLE public.analysis_rate_limits ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.analyses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  image_url text NOT NULL,
  original_filename text,
  file_size_bytes integer,
  trust_score integer CHECK (trust_score BETWEEN 0 AND 100),
  fake_probability numeric(5, 4),
  real_probability numeric(5, 4),
  verdict text,
  verdict_bn text,
  confidence integer,
  model_version text,
  explanation_en text,
  explanation_bn text,
  analysis_time_ms integer,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL DEFAULT (now() + interval '24 hours'),
  content_type text DEFAULT 'image',
  is_visible boolean DEFAULT true,
  human_verdict text DEFAULT 'unreviewed',
  category text DEFAULT 'unclassified',
  source_domain text,
  source_credibility_score integer DEFAULT 50,
  admin_notes text,
  reviewed_by uuid,
  reviewed_at timestamptz,
  hf_latency_ms integer,
  claude_latency_ms integer
);

CREATE INDEX IF NOT EXISTS idx_analyses_created_at ON public.analyses (created_at DESC);
CREATE INDEX IF NOT EXISTS idx_analyses_user_id ON public.analyses (user_id);
CREATE INDEX IF NOT EXISTS idx_analyses_trust_score ON public.analyses (trust_score);
CREATE INDEX IF NOT EXISTS idx_analyses_visible ON public.analyses (is_visible) WHERE is_visible = true;

-- Base table is strictly private (owner/admin); anon has zero direct access to public.analyses.
REVOKE ALL ON public.analyses FROM PUBLIC, anon;
GRANT INSERT, UPDATE ON public.analyses TO authenticated;
GRANT ALL ON public.analyses TO service_role;
GRANT SELECT (
  id, user_id, image_url, original_filename, file_size_bytes,
  trust_score, fake_probability, real_probability, verdict, verdict_bn,
  confidence, model_version, explanation_en, explanation_bn,
  analysis_time_ms, created_at, expires_at, content_type, is_visible,
  human_verdict, category, source_domain, source_credibility_score
) ON public.analyses TO authenticated;
REVOKE INSERT (admin_notes, reviewed_by, reviewed_at, hf_latency_ms, claude_latency_ms),
  UPDATE (admin_notes, reviewed_by, reviewed_at, hf_latency_ms, claude_latency_ms)
  ON public.analyses FROM PUBLIC, anon, authenticated;
ALTER TABLE public.analyses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "users read own analyses"
  ON public.analyses FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "authenticated submit own analysis"
  ON public.analyses FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND COALESCE(human_verdict, 'unreviewed') = 'unreviewed'
    AND COALESCE(source_credibility_score, 50) = 50
    AND admin_notes IS NULL
    AND reviewed_by IS NULL
    AND reviewed_at IS NULL
  );

CREATE POLICY "Admins manage analyses"
  ON public.analyses FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- Safe column-filtered public projection helpers so security_invoker views return public records
-- without ever exposing user_id, image_url, original_filename, admin_notes, or latency internals.
CREATE OR REPLACE FUNCTION public.get_public_analyses()
RETURNS TABLE (
  id uuid,
  trust_score integer,
  verdict text,
  verdict_bn text,
  confidence integer,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT a.id, a.trust_score, a.verdict, a.verdict_bn, a.confidence, a.created_at
    FROM public.analyses a
   WHERE COALESCE(a.is_visible, true) = true
     AND a.created_at > now() - interval '30 days'
   ORDER BY a.created_at DESC
   LIMIT 100;
$$;

REVOKE ALL ON FUNCTION public.get_public_analyses() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_analyses() TO anon, authenticated, service_role;

CREATE OR REPLACE VIEW public.public_analyses
WITH (security_invoker = true) AS
SELECT id, trust_score, verdict, verdict_bn, confidence, created_at
  FROM public.get_public_analyses();

GRANT SELECT ON public.public_analyses TO anon, authenticated;

CREATE OR REPLACE FUNCTION public.get_public_feed()
RETURNS TABLE (
  id uuid,
  trust_score integer,
  verdict text,
  verdict_bn text,
  confidence integer,
  category text,
  source_domain text,
  source_credibility_score integer,
  human_verdict text,
  created_at timestamptz
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    a.id,
    a.trust_score,
    a.verdict,
    a.verdict_bn,
    a.confidence,
    a.category,
    a.source_domain,
    a.source_credibility_score,
    a.human_verdict,
    a.created_at
  FROM public.analyses a
  WHERE COALESCE(a.is_visible, true) = true
    AND a.created_at > now() - interval '30 days'
  ORDER BY a.created_at DESC
  LIMIT 200;
$$;

REVOKE ALL ON FUNCTION public.get_public_feed() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_feed() TO anon, authenticated, service_role;

CREATE OR REPLACE VIEW public.public_feed
WITH (security_invoker = true) AS
SELECT
  id,
  trust_score,
  verdict,
  verdict_bn,
  confidence,
  category,
  source_domain,
  source_credibility_score,
  human_verdict,
  created_at
FROM public.get_public_feed();

GRANT SELECT ON public.public_feed TO anon, authenticated;

CREATE TABLE IF NOT EXISTS public.analysis_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  analysis_id uuid NOT NULL REFERENCES public.analyses(id) ON DELETE CASCADE,
  reporter_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  reporter_email text,
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_analysis_reports_analysis_id ON public.analysis_reports (analysis_id);
CREATE INDEX IF NOT EXISTS idx_analysis_reports_created_at ON public.analysis_reports (created_at DESC);

REVOKE ALL ON public.analysis_reports FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.analysis_reports TO authenticated;
GRANT ALL ON public.analysis_reports TO service_role;
ALTER TABLE public.analysis_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users submit own reports"
  ON public.analysis_reports FOR INSERT TO authenticated
  WITH CHECK (
    reporter_id = auth.uid()
    AND status = 'open'
    AND char_length(reason) BETWEEN 1 AND 1000
  );

CREATE POLICY "Admins read reports"
  ON public.analysis_reports FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "Admins manage reports"
  ON public.analysis_reports FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "Admins delete reports"
  ON public.analysis_reports FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.submission_links (
  key text PRIMARY KEY,
  url text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.submission_links FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.submission_links TO authenticated;
GRANT ALL ON public.submission_links TO service_role;
ALTER TABLE public.submission_links ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins read submission links"
  ON public.submission_links FOR SELECT TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE POLICY "admins can insert submission links"
  ON public.submission_links FOR INSERT TO authenticated
  WITH CHECK (public.is_admin(auth.uid()));

CREATE POLICY "admins can update submission links"
  ON public.submission_links FOR UPDATE TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

INSERT INTO public.submission_links (key) VALUES
  ('youtube'), ('github'), ('demo'), ('figma'), ('huggingface'), ('api_docs'), ('n8n')
ON CONFLICT (key) DO NOTHING;

-- =============================================================================
-- PHASE 3: APP SETTINGS, CREDITS LEDGER, ALLOCATIONS, API KEYS, ORGS & BILLING
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'approved')),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.app_settings FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.app_settings TO authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;

CREATE POLICY "admins write settings"
  ON public.app_settings FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

INSERT INTO public.app_settings (key, value, status) VALUES
  ('credit_rules', '{"credits_per_analysis":1,"max_seconds":30,"free_monthly_grant":10,"low_balance_pct":20}', 'approved'),
  ('referral', '{"bonus":5,"max_bonuses_per_user":10}', 'approved'),
  ('cost', '{"cost_per_second_usd":0}', 'approved'),
  ('pricing_rules', '{"video_unit_seconds":10,"video_multipliers":{"480":1,"720":1,"1080":2},"video_max_height":1080,"video_surcharge_enabled":false,"video_surcharge_mb":15,"image_tiers_mp":[2,8],"image_tier_credits":[1,2,3],"image_surcharge_enabled":false,"image_surcharge_mb":5,"max_aspect_ratio":4,"welcome_credits":10}', 'approved')
ON CONFLICT (key) DO NOTHING;

CREATE TABLE IF NOT EXISTS public.credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  delta integer NOT NULL CHECK (delta <> 0),
  reason text NOT NULL CHECK (reason IN ('grant', 'purchase', 'usage', 'refund', 'expiry', 'adjustment', 'reserve')),
  ref_id text,
  note text,
  idempotency_key text NOT NULL UNIQUE CHECK (char_length(trim(idempotency_key)) > 0),
  source text,
  expires_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS credit_ledger_user_idx
  ON public.credit_ledger (user_id, created_at DESC);

REVOKE ALL ON public.credit_ledger FROM PUBLIC, anon;
GRANT SELECT ON public.credit_ledger TO authenticated;
GRANT ALL ON public.credit_ledger TO service_role;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own ledger"
  ON public.credit_ledger FOR SELECT TO authenticated
  USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.credit_allocations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  source text NOT NULL CHECK (source IN ('welcome', 'subscription', 'purchased', 'promo', 'legacy')),
  original_amount integer NOT NULL CHECK (original_amount > 0),
  remaining_amount integer NOT NULL CHECK (remaining_amount >= 0),
  issued_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz,
  ledger_id uuid UNIQUE REFERENCES public.credit_ledger(id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS credit_allocations_user_idx
  ON public.credit_allocations (user_id, expires_at);

REVOKE ALL ON public.credit_allocations FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.credit_allocations TO service_role;
ALTER TABLE public.credit_allocations ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.credit_draws (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ledger_id uuid NOT NULL REFERENCES public.credit_ledger(id) ON DELETE CASCADE,
  allocation_id uuid NOT NULL REFERENCES public.credit_allocations(id) ON DELETE CASCADE,
  amount integer NOT NULL CHECK (amount > 0)
);

CREATE INDEX IF NOT EXISTS credit_draws_ledger_idx ON public.credit_draws (ledger_id);

REVOKE ALL ON public.credit_draws FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.credit_draws TO service_role;
ALTER TABLE public.credit_draws ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.account_flags (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  suspended_at timestamptz,
  suspend_reason text,
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.account_flags FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.account_flags TO service_role;
ALTER TABLE public.account_flags ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.credit_ledger_allocate()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  need int;
  a record;
  take int;
  orig uuid;
BEGIN
  IF NEW.reason = 'refund' AND NEW.idempotency_key LIKE '%:refund' THEN
    SELECT id INTO orig
      FROM public.credit_ledger
     WHERE idempotency_key = left(NEW.idempotency_key, length(NEW.idempotency_key) - 7);
    IF orig IS NOT NULL THEN
      UPDATE public.credit_allocations c
         SET remaining_amount = c.remaining_amount + d.amount
        FROM public.credit_draws d
       WHERE d.ledger_id = orig AND d.allocation_id = c.id;
      RETURN NEW;
    END IF;
  END IF;

  IF NEW.delta > 0 THEN
    INSERT INTO public.credit_allocations (user_id, source, original_amount, remaining_amount, expires_at, ledger_id)
    VALUES (
      NEW.user_id,
      COALESCE(NEW.source, CASE WHEN NEW.reason = 'purchase' THEN 'purchased' ELSE 'promo' END),
      NEW.delta,
      NEW.delta,
      NEW.expires_at,
      NEW.id
    );
  ELSIF NEW.delta < 0 THEN
    need := -NEW.delta;
    FOR a IN
      SELECT id, remaining_amount
        FROM public.credit_allocations
       WHERE user_id = NEW.user_id
         AND remaining_amount > 0
         AND (expires_at IS NULL OR expires_at > now())
       ORDER BY expires_at ASC NULLS LAST, issued_at ASC
       FOR UPDATE
    LOOP
      EXIT WHEN need <= 0;
      take := LEAST(need, a.remaining_amount);
      UPDATE public.credit_allocations
         SET remaining_amount = remaining_amount - take
       WHERE id = a.id;
      INSERT INTO public.credit_draws (ledger_id, allocation_id, amount)
      VALUES (NEW.id, a.id, take);
      need := need - take;
    END LOOP;
    IF need > 0 THEN
      RAISE EXCEPTION 'INSUFFICIENT_CREDITS';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.credit_ledger_allocate() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS credit_ledger_allocate ON public.credit_ledger;
CREATE TRIGGER credit_ledger_allocate
  AFTER INSERT ON public.credit_ledger
  FOR EACH ROW EXECUTE FUNCTION public.credit_ledger_allocate();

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

CREATE OR REPLACE FUNCTION public.reserve_credits(_user uuid, _amount int, _key text)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  bal int;
  v_existing public.credit_ledger;
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'bad user'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'bad amount'; END IF;
  IF NULLIF(trim(_key), '') IS NULL THEN RAISE EXCEPTION 'bad idempotency key'; END IF;

  PERFORM pg_advisory_xact_lock(hashtext(_user::text));

  -- Prevent duplicate reservations for the same idempotency key and reject cross-user key reuse.
  SELECT * INTO v_existing
    FROM public.credit_ledger
   WHERE idempotency_key = _key;

  IF FOUND THEN
    IF v_existing.user_id <> _user THEN
      RAISE EXCEPTION 'IDEMPOTENCY_KEY_OWNER_MISMATCH' USING ERRCODE = '42501';
    END IF;
    RETURN public.credit_balance(_user);
  END IF;

  bal := public.credit_balance(_user);
  IF bal < _amount THEN
    RAISE EXCEPTION 'INSUFFICIENT_CREDITS';
  END IF;

  INSERT INTO public.credit_ledger (user_id, delta, reason, idempotency_key)
  VALUES (_user, -_amount, 'reserve', _key)
  ON CONFLICT (idempotency_key) DO NOTHING;

  SELECT * INTO v_existing
    FROM public.credit_ledger
   WHERE idempotency_key = _key;

  IF NOT FOUND OR v_existing.user_id <> _user THEN
    RAISE EXCEPTION 'IDEMPOTENCY_KEY_OWNER_MISMATCH' USING ERRCODE = '42501';
  END IF;

  RETURN public.credit_balance(_user);
END;
$$;

-- Consume converts an unrefunded reservation into usage; blocks double-consumption and post-refund consumption.
CREATE OR REPLACE FUNCTION public.consume_credits(_key text, _ref text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NULLIF(trim(_key), '') IS NULL THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.credit_ledger
     WHERE idempotency_key = _key || ':refund'
  ) THEN
    RETURN;
  END IF;

  UPDATE public.credit_ledger
     SET reason = 'usage',
         ref_id = _ref
   WHERE idempotency_key = _key
     AND reason = 'reserve';
END;
$$;

-- Reserve-only idempotent refund: never refunds an already-consumed ('usage') row.
CREATE OR REPLACE FUNCTION public.refund_credits(_key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  r public.credit_ledger;
BEGIN
  IF NULLIF(trim(_key), '') IS NULL THEN
    RETURN;
  END IF;

  SELECT * INTO r
    FROM public.credit_ledger
   WHERE idempotency_key = _key
     AND reason = 'reserve'
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN;
  END IF;

  IF EXISTS (
    SELECT 1 FROM public.credit_ledger
     WHERE idempotency_key = _key || ':refund'
  ) THEN
    RETURN;
  END IF;

  INSERT INTO public.credit_ledger (user_id, delta, reason, ref_id, idempotency_key)
  VALUES (r.user_id, -r.delta, 'refund', r.ref_id, _key || ':refund')
  ON CONFLICT (idempotency_key) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.grant_credits(_user uuid, _amount int, _reason text, _note text, _key text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'bad user'; END IF;
  IF _amount IS NULL OR _amount = 0 THEN RAISE EXCEPTION 'bad amount'; END IF;
  IF NULLIF(trim(_key), '') IS NULL THEN RAISE EXCEPTION 'bad idempotency key'; END IF;

  INSERT INTO public.credit_ledger (user_id, delta, reason, note, idempotency_key)
  VALUES (_user, _amount, _reason, _note, _key)
  ON CONFLICT (idempotency_key) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.grant_credits_src(
  _user uuid,
  _amount int,
  _reason text,
  _note text,
  _key text,
  _source text,
  _expires timestamptz
)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF _user IS NULL THEN RAISE EXCEPTION 'bad user'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'bad amount'; END IF;
  IF NULLIF(trim(_key), '') IS NULL THEN RAISE EXCEPTION 'bad idempotency key'; END IF;

  INSERT INTO public.credit_ledger (user_id, delta, reason, note, idempotency_key, source, expires_at)
  VALUES (_user, _amount, _reason, _note, _key, _source, _expires)
  ON CONFLICT (idempotency_key) DO NOTHING;
END;
$$;

CREATE OR REPLACE FUNCTION public.credit_breakdown(_user uuid)
RETURNS TABLE(source text, remaining integer, next_expiry timestamptz)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT source, SUM(remaining_amount)::int, MIN(expires_at)
    FROM public.credit_allocations
   WHERE user_id = _user
     AND remaining_amount > 0
     AND (expires_at IS NULL OR expires_at > now())
   GROUP BY source;
$$;

REVOKE ALL ON FUNCTION public.reserve_credits(uuid, int, text),
  public.consume_credits(text, text),
  public.refund_credits(text),
  public.grant_credits(uuid, int, text, text, text),
  public.grant_credits_src(uuid, int, text, text, text, text, timestamptz),
  public.credit_breakdown(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_credits(uuid, int, text),
  public.consume_credits(text, text),
  public.refund_credits(text),
  public.grant_credits(uuid, int, text, text, text),
  public.grant_credits_src(uuid, int, text, text, text, text, timestamptz),
  public.credit_breakdown(uuid) TO service_role;

CREATE TABLE IF NOT EXISTS public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  name text NOT NULL CHECK (char_length(trim(name)) BETWEEN 1 AND 80),
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);

CREATE INDEX IF NOT EXISTS idx_api_keys_user_id ON public.api_keys (user_id);

REVOKE ALL ON public.api_keys FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;
REVOKE UPDATE (id, user_id, key_prefix, key_hash, created_at) ON public.api_keys FROM PUBLIC, anon, authenticated;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own keys select" ON public.api_keys FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own keys insert" ON public.api_keys FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own keys update" ON public.api_keys FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.sandbox_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash text NOT NULL UNIQUE,
  client_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.sandbox_keys FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.sandbox_keys TO service_role;
ALTER TABLE public.sandbox_keys ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.api_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_id uuid REFERENCES public.api_keys(id) ON DELETE SET NULL,
  is_sandbox boolean NOT NULL DEFAULT false,
  sandbox_key_id uuid REFERENCES public.sandbox_keys(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS api_usage_key_time ON public.api_usage (key_id, created_at);
REVOKE ALL ON public.api_usage FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.api_usage TO service_role;
ALTER TABLE public.api_usage ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  referred_id uuid NOT NULL UNIQUE REFERENCES auth.users(id) ON DELETE CASCADE,
  rewarded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (referrer_id <> referred_id)
);

CREATE INDEX IF NOT EXISTS idx_referrals_referrer_id ON public.referrals (referrer_id);
REVOKE ALL ON public.referrals FROM PUBLIC, anon;
GRANT SELECT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own referrals" ON public.referrals FOR SELECT TO authenticated USING (referrer_id = auth.uid() OR referred_id = auth.uid());

CREATE TABLE IF NOT EXISTS public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  paddle_subscription_id text NOT NULL UNIQUE,
  paddle_customer_id text NOT NULL,
  product_id text NOT NULL,
  price_id text NOT NULL,
  status text NOT NULL DEFAULT 'active',
  current_period_start timestamptz,
  current_period_end timestamptz,
  cancel_at_period_end boolean DEFAULT false,
  environment text NOT NULL DEFAULT 'sandbox',
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user_id ON public.subscriptions (user_id);
REVOKE ALL ON public.subscriptions FROM PUBLIC, anon;
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own subscriptions" ON public.subscriptions FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE IF NOT EXISTS public.org_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  owner_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.org_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.org_teams(id) ON DELETE CASCADE,
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, email)
);

CREATE INDEX IF NOT EXISTS idx_org_members_user_id ON public.org_members (user_id);

CREATE TABLE IF NOT EXISTS public.org_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.org_teams(id) ON DELETE CASCADE,
  actor_id uuid,
  member_id uuid,
  delta integer NOT NULL CHECK (delta <> 0),
  reason text NOT NULL CHECK (reason IN ('fund', 'purchase', 'member_grant')),
  note text,
  idempotency_key text NOT NULL UNIQUE CHECK (char_length(trim(idempotency_key)) > 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_org_ledger_team_created ON public.org_ledger (team_id, created_at DESC);

REVOKE ALL ON public.org_teams, public.org_members, public.org_ledger FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.org_teams, public.org_members, public.org_ledger TO service_role;
ALTER TABLE public.org_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_ledger ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.org_balance(_team uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(SUM(delta), 0)::int FROM public.org_ledger WHERE team_id = _team;
$$;

CREATE OR REPLACE FUNCTION public.org_fund(_team uuid, _user uuid, _amount int, _key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _team IS NULL OR _user IS NULL THEN RAISE EXCEPTION 'bad org fund arguments'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'bad amount'; END IF;
  IF NULLIF(trim(_key), '') IS NULL THEN RAISE EXCEPTION 'bad idempotency key'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.org_teams t
     WHERE t.id = _team
       AND (
         t.owner_id = _user
         OR EXISTS (
           SELECT 1 FROM public.org_members m
            WHERE m.team_id = _team AND m.user_id = _user
         )
       )
  ) THEN
    RAISE EXCEPTION 'NOT_TEAM_MEMBER';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext(_user::text));
  IF EXISTS (SELECT 1 FROM public.org_ledger WHERE idempotency_key = _key) THEN RETURN; END IF;
  IF public.credit_balance(_user) < _amount THEN RAISE EXCEPTION 'INSUFFICIENT_CREDITS'; END IF;

  INSERT INTO public.credit_ledger (user_id, delta, reason, note, idempotency_key)
  VALUES (_user, -_amount, 'adjustment', 'moved to team pool', _key || ':user');

  INSERT INTO public.org_ledger (team_id, actor_id, delta, reason, idempotency_key)
  VALUES (_team, _user, _amount, 'fund', _key);
END;
$$;

CREATE OR REPLACE FUNCTION public.org_grant(_team uuid, _actor uuid, _member uuid, _amount int, _note text, _key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _team IS NULL OR _actor IS NULL OR _member IS NULL THEN RAISE EXCEPTION 'bad org grant arguments'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'bad amount'; END IF;
  IF NULLIF(trim(_note), '') IS NULL THEN RAISE EXCEPTION 'grant reason required'; END IF;
  IF NULLIF(trim(_key), '') IS NULL THEN RAISE EXCEPTION 'bad idempotency key'; END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.org_teams t
     WHERE t.id = _team
       AND (
         t.owner_id = _actor
         OR EXISTS (
           SELECT 1 FROM public.org_members m
            WHERE m.team_id = _team AND m.user_id = _actor AND m.role IN ('owner', 'admin')
         )
       )
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN_TEAM_GRANT';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.org_members m
     WHERE m.team_id = _team AND m.user_id = _member
  ) THEN
    RAISE EXCEPTION 'MEMBER_NOT_IN_TEAM';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('org:' || _team::text));
  IF EXISTS (SELECT 1 FROM public.org_ledger WHERE idempotency_key = _key) THEN RETURN; END IF;
  IF public.org_balance(_team) < _amount THEN RAISE EXCEPTION 'INSUFFICIENT_TEAM_CREDITS'; END IF;

  INSERT INTO public.org_ledger (team_id, actor_id, member_id, delta, reason, note, idempotency_key)
  VALUES (_team, _actor, _member, -_amount, 'member_grant', _note, _key);

  INSERT INTO public.credit_ledger (user_id, delta, reason, note, idempotency_key)
  VALUES (_member, _amount, 'grant', 'team: ' || _note, _key || ':member');
END;
$$;

CREATE OR REPLACE FUNCTION public.org_purchase(_team uuid, _actor uuid, _amount int, _key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _team IS NULL OR _actor IS NULL THEN RAISE EXCEPTION 'bad org purchase arguments'; END IF;
  IF _amount IS NULL OR _amount <= 0 THEN RAISE EXCEPTION 'INVALID_PURCHASE_AMOUNT'; END IF;
  IF NULLIF(trim(_key), '') IS NULL THEN RAISE EXCEPTION 'bad idempotency key'; END IF;

  IF NOT EXISTS (SELECT 1 FROM public.org_teams t WHERE t.id = _team) THEN
    RAISE EXCEPTION 'TEAM_NOT_FOUND';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.org_teams t
     WHERE t.id = _team
       AND (
         t.owner_id = _actor
         OR EXISTS (
           SELECT 1 FROM public.org_members m
            WHERE m.team_id = _team AND m.user_id = _actor AND m.role IN ('owner', 'admin')
         )
       )
  ) THEN
    RAISE EXCEPTION 'FORBIDDEN_TEAM_PURCHASE';
  END IF;

  PERFORM pg_advisory_xact_lock(hashtext('org:' || _team::text));

  INSERT INTO public.org_ledger (team_id, actor_id, delta, reason, idempotency_key)
  VALUES (_team, _actor, _amount, 'purchase', _key)
  ON CONFLICT (idempotency_key) DO NOTHING;
END;
$$;

REVOKE ALL ON FUNCTION public.org_balance(uuid), public.org_fund(uuid, uuid, int, text), public.org_grant(uuid, uuid, uuid, int, text, text), public.org_purchase(uuid, uuid, int, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.org_balance(uuid), public.org_fund(uuid, uuid, int, text), public.org_grant(uuid, uuid, uuid, int, text, text), public.org_purchase(uuid, uuid, int, text) TO service_role;

CREATE TABLE IF NOT EXISTS public.webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  url text NOT NULL,
  events text[] NOT NULL,
  secret text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_webhooks_user_id ON public.webhooks (user_id);

REVOKE ALL ON public.webhooks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.webhooks TO service_role;
ALTER TABLE public.webhooks ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id uuid NOT NULL REFERENCES public.webhooks(id) ON DELETE CASCADE,
  event text NOT NULL,
  payload text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'delivered', 'failed')),
  last_status_code integer,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS webhook_deliveries_due ON public.webhook_deliveries (status, next_attempt_at);
CREATE INDEX IF NOT EXISTS webhook_deliveries_hook_idx ON public.webhook_deliveries (webhook_id);
REVOKE ALL ON public.webhook_deliveries FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.webhook_deliveries TO service_role;
ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.abuse_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  subject_hash text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.abuse_flags FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.abuse_flags TO service_role;
ALTER TABLE public.abuse_flags ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.changelog_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('billing', 'credits', 'model', 'product')),
  title_en text NOT NULL,
  title_bn text NOT NULL,
  body_en text NOT NULL DEFAULT '',
  body_bn text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.changelog_entries FROM PUBLIC;
GRANT SELECT ON public.changelog_entries TO anon, authenticated;
GRANT ALL ON public.changelog_entries TO service_role;
ALTER TABLE public.changelog_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public changelog" ON public.changelog_entries FOR SELECT TO anon, authenticated USING (true);

INSERT INTO public.changelog_entries (category, title_en, title_bn, body_en, body_bn)
SELECT
  'credits',
  'Credits introduced for the developer API',
  'ডেভেলপার API-তে ক্রেডিট চালু',
  'Live API keys now use 1 credit per analysis up to 30 seconds. Failed analyses are refunded automatically. Signed-in accounts receive a monthly free grant.',
  'লাইভ API কী এখন ৩০ সেকেন্ড পর্যন্ত প্রতি বিশ্লেষণে ১ ক্রেডিট ব্যবহার করে। ব্যর্থ বিশ্লেষণ স্বয়ংক্রিয়ভাবে ফেরত হয়। সাইন-ইন অ্যাকাউন্ট মাসিক বিনামূল্যে ক্রেডিট পায়।'
WHERE NOT EXISTS (SELECT 1 FROM public.changelog_entries);

-- =============================================================================
-- PHASE 4: PILOTS, REVIEWS, HEALTH, WAITLIST, DOCS, COMMUNITY & STORAGE
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.pilot_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  organization text NOT NULL CHECK (char_length(organization) BETWEEN 1 AND 160),
  use_case text NOT NULL CHECK (char_length(use_case) BETWEEN 1 AND 1000),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254 AND email LIKE '%@%'),
  org_type text,
  consent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.pilot_waitlist FROM PUBLIC, anon;
GRANT SELECT ON public.pilot_waitlist TO authenticated;
GRANT ALL ON public.pilot_waitlist TO service_role;
ALTER TABLE public.pilot_waitlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read pilot leads" ON public.pilot_waitlist FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.impact_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  organization text NOT NULL,
  org_type text NOT NULL,
  email text NOT NULL,
  use_case text NOT NULL,
  expected_volume integer NOT NULL CHECK (expected_volume > 0),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'approved', 'rejected')),
  credits_granted integer,
  created_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.impact_applications FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.impact_applications TO service_role;
ALTER TABLE public.impact_applications ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.review_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL REFERENCES public.verification_receipts(id) ON DELETE CASCADE,
  email text,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'in_review', 'closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_review_requests_receipt_id ON public.review_requests (receipt_id);
REVOKE ALL ON public.review_requests FROM PUBLIC, anon;
GRANT SELECT, UPDATE ON public.review_requests TO authenticated;
GRANT ALL ON public.review_requests TO service_role;
ALTER TABLE public.review_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read review requests" ON public.review_requests FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins update review requests" ON public.review_requests FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.health_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ok boolean NOT NULL,
  status text NOT NULL,
  latency_ms integer,
  checked_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS health_checks_checked_at_idx ON public.health_checks (checked_at DESC);
REVOKE ALL ON public.health_checks FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.health_checks TO service_role;
ALTER TABLE public.health_checks ENABLE ROW LEVEL SECURITY;

CREATE TABLE IF NOT EXISTS public.feature_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  source text NOT NULL CHECK (source IN ('extension', 'telegram', 'protect')),
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email, source)
);

REVOKE ALL ON public.feature_waitlist FROM PUBLIC;
GRANT INSERT ON public.feature_waitlist TO anon, authenticated;
GRANT ALL ON public.feature_waitlist TO service_role;
ALTER TABLE public.feature_waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can join the waitlist"
  ON public.feature_waitlist FOR INSERT TO anon, authenticated
  WITH CHECK (
    email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    AND length(email) <= 320
    AND source IN ('extension', 'telegram', 'protect')
  );

-- Documentation configuration with non-expired availability defaults.
CREATE TABLE IF NOT EXISTS public.docs_config (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  is_enabled boolean NOT NULL DEFAULT true,
  schedule_enabled boolean NOT NULL DEFAULT false,
  starts_at timestamptz NOT NULL DEFAULT now(),
  ends_at timestamptz NOT NULL DEFAULT (now() + interval '365 days'),
  unavailable_message text NOT NULL DEFAULT 'VerifAI documentation is currently unavailable. Please check back during the published window.',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid,
  CHECK (ends_at >= starts_at)
);

REVOKE ALL ON public.docs_config FROM PUBLIC;
GRANT SELECT ON public.docs_config TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.docs_config TO authenticated;
GRANT ALL ON public.docs_config TO service_role;
ALTER TABLE public.docs_config ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Anyone reads docs_config" ON public.docs_config FOR SELECT TO anon, authenticated USING (true);
CREATE POLICY "Admins manage docs_config" ON public.docs_config FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

INSERT INTO public.docs_config (id, is_enabled, schedule_enabled)
SELECT gen_random_uuid(), true, false
WHERE NOT EXISTS (SELECT 1 FROM public.docs_config);

CREATE OR REPLACE FUNCTION public.docs_publicly_available()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT is_enabled
       AND (NOT schedule_enabled OR now() BETWEEN starts_at AND ends_at)
      FROM public.docs_config
     ORDER BY updated_at DESC
     LIMIT 1
  ), false);
$$;

REVOKE ALL ON FUNCTION public.docs_publicly_available() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.docs_publicly_available() TO anon, authenticated, service_role;

CREATE TABLE IF NOT EXISTS public.presentations (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by uuid,
  title text NOT NULL DEFAULT 'VerifAI Presentation',
  description text,
  slide_count integer DEFAULT 0,
  slide_image_urls text[] DEFAULT '{}',
  original_filename text,
  file_size_bytes integer,
  is_active boolean DEFAULT true,
  pptx_url text,
  pdf_url text,
  created_at timestamptz DEFAULT now(),
  updated_at timestamptz DEFAULT now()
);

REVOKE ALL ON public.presentations FROM PUBLIC;
GRANT SELECT ON public.presentations TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.presentations TO authenticated;
GRANT ALL ON public.presentations TO service_role;
ALTER TABLE public.presentations ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads active presentations only when docs visible"
  ON public.presentations FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND (public.docs_publicly_available() OR (auth.uid() IS NOT NULL AND public.is_admin(auth.uid())))
  );
CREATE POLICY "Admins manage presentations"
  ON public.presentations FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL,
  role text NOT NULL,
  email text,
  avatar_url text,
  bio text,
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.team_members FROM PUBLIC;
GRANT SELECT ON public.team_members TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.team_members TO authenticated;
GRANT ALL ON public.team_members TO service_role;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads active team members only when docs visible"
  ON public.team_members FOR SELECT TO anon, authenticated
  USING (
    is_active = true
    AND (public.docs_publicly_available() OR (auth.uid() IS NOT NULL AND public.is_admin(auth.uid())))
  );
CREATE POLICY "Admins manage team_members"
  ON public.team_members FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.docs_sections (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  section_key text NOT NULL UNIQUE,
  title text NOT NULL,
  body_md text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

REVOKE ALL ON public.docs_sections FROM PUBLIC;
GRANT SELECT ON public.docs_sections TO anon, authenticated;
GRANT INSERT, UPDATE, DELETE ON public.docs_sections TO authenticated;
GRANT ALL ON public.docs_sections TO service_role;
ALTER TABLE public.docs_sections ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Public reads published docs sections only when visible"
  ON public.docs_sections FOR SELECT TO anon, authenticated
  USING (
    is_published = true
    AND (public.docs_publicly_available() OR (auth.uid() IS NOT NULL AND public.is_admin(auth.uid())))
  );
CREATE POLICY "Admins manage docs_sections"
  ON public.docs_sections FOR ALL TO authenticated
  USING (public.is_admin(auth.uid()))
  WITH CHECK (public.is_admin(auth.uid()));

-- Community posts: public read without leaking author user_id; authenticated own post creation; idempotent per-user supports.
CREATE TABLE IF NOT EXISTS public.community_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES auth.users(id) ON DELETE SET NULL,
  username_anon text NOT NULL CHECK (char_length(trim(username_anon)) BETWEEN 1 AND 60),
  body text NOT NULL CHECK (char_length(body) BETWEEN 1 AND 500),
  tags text[] NOT NULL DEFAULT '{}',
  support_count integer NOT NULL DEFAULT 0 CHECK (support_count >= 0),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_community_posts_created_at
  ON public.community_posts (created_at DESC);

REVOKE ALL ON public.community_posts FROM PUBLIC, anon;
GRANT SELECT (id, username_anon, body, tags, support_count, created_at) ON public.community_posts TO anon, authenticated;
GRANT INSERT, DELETE ON public.community_posts TO authenticated;
GRANT ALL ON public.community_posts TO service_role;
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Public reads community posts"
  ON public.community_posts FOR SELECT TO anon, authenticated
  USING (true);

CREATE POLICY "Authenticated users create own posts"
  ON public.community_posts FOR INSERT TO authenticated
  WITH CHECK (
    user_id = auth.uid()
    AND support_count = 0
    AND char_length(body) BETWEEN 1 AND 500
    AND (array_length(tags, 1) IS NULL OR array_length(tags, 1) <= 8)
  );

CREATE POLICY "Admins delete community posts"
  ON public.community_posts FOR DELETE TO authenticated
  USING (public.is_admin(auth.uid()));

CREATE TABLE IF NOT EXISTS public.community_post_supports (
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (post_id, user_id)
);

REVOKE ALL ON public.community_post_supports FROM PUBLIC, anon;
GRANT SELECT ON public.community_post_supports TO authenticated;
GRANT ALL ON public.community_post_supports TO service_role;
ALTER TABLE public.community_post_supports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own community supports select"
  ON public.community_post_supports FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.prevent_community_post_tampering()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_claims text := NULLIF(current_setting('request.jwt.claims', true), '');
  v_jwt_role text := NULL;
BEGIN
  IF v_claims IS NOT NULL THEN
    v_jwt_role := v_claims::jsonb->>'role';
  END IF;

  IF v_jwt_role = 'service_role'
     OR (COALESCE(session_user, '') <> 'authenticator' AND v_jwt_role IS NULL) THEN
    RETURN NEW;
  END IF;

  IF NEW.id IS DISTINCT FROM OLD.id
     OR NEW.user_id IS DISTINCT FROM OLD.user_id
     OR NEW.username_anon IS DISTINCT FROM OLD.username_anon
     OR NEW.body IS DISTINCT FROM OLD.body
     OR NEW.tags IS DISTINCT FROM OLD.tags
     OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
    RAISE EXCEPTION 'Only support_count can be updated via increment_community_support';
  END IF;

  IF current_setting('verifai.community_support_rpc', true) = '1'
     AND pg_trigger_depth() >= 1
     AND NEW.support_count = OLD.support_count + 1 THEN
    RETURN NEW;
  END IF;

  RAISE EXCEPTION 'Direct modification of community post support_count is not permitted';
END;
$$;

REVOKE ALL ON FUNCTION public.prevent_community_post_tampering() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_community_post_tampering ON public.community_posts;
CREATE TRIGGER trg_prevent_community_post_tampering
  BEFORE UPDATE ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.prevent_community_post_tampering();

CREATE OR REPLACE FUNCTION public.increment_community_support(post_id uuid)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_count integer;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  IF post_id IS NULL THEN
    RETURN NULL;
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.community_posts p WHERE p.id = post_id) THEN
    RAISE EXCEPTION 'POST_NOT_FOUND';
  END IF;

  INSERT INTO public.community_post_supports (post_id, user_id)
  VALUES (post_id, v_uid)
  ON CONFLICT (post_id, user_id) DO NOTHING;

  IF FOUND THEN
    PERFORM set_config('verifai.community_support_rpc', '1', true);
    UPDATE public.community_posts
       SET support_count = support_count + 1
     WHERE id = post_id
    RETURNING support_count INTO v_count;
    PERFORM set_config('verifai.community_support_rpc', '', true);
    RETURN v_count;
  END IF;

  SELECT p.support_count INTO v_count
    FROM public.community_posts p
   WHERE p.id = post_id;
  RETURN v_count;
END;
$$;

REVOKE ALL ON FUNCTION public.increment_community_support(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.increment_community_support(uuid) TO authenticated, service_role;

-- Storage buckets and hardened object policies
INSERT INTO storage.buckets (id, name, public)
VALUES
  ('uploads', 'uploads', false),
  ('presentations', 'presentations', true),
  ('team-avatars', 'team-avatars', true)
ON CONFLICT (id) DO UPDATE SET public = EXCLUDED.public;

CREATE POLICY "uploads_select_own"
  ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'uploads' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "uploads_insert_own"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'uploads' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "uploads_update_own"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'uploads' AND auth.uid()::text = (storage.foldername(name))[1])
  WITH CHECK (bucket_id = 'uploads' AND auth.uid()::text = (storage.foldername(name))[1]);
CREATE POLICY "uploads_delete_own"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'uploads' AND auth.uid()::text = (storage.foldername(name))[1]);

CREATE POLICY "Presentations are publicly viewable"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'presentations');
CREATE POLICY "Presentations upload by admins"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'presentations' AND public.is_admin(auth.uid()));
CREATE POLICY "Presentations update by admins"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'presentations' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'presentations' AND public.is_admin(auth.uid()));
CREATE POLICY "Presentations delete by admins"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'presentations' AND public.is_admin(auth.uid()));

CREATE POLICY "Public read team avatars"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id = 'team-avatars');
CREATE POLICY "Admins write team avatars"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'team-avatars' AND public.is_admin(auth.uid()));
CREATE POLICY "Admins update team avatars"
  ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'team-avatars' AND public.is_admin(auth.uid()))
  WITH CHECK (bucket_id = 'team-avatars' AND public.is_admin(auth.uid()));
CREATE POLICY "Admins delete team avatars"
  ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'team-avatars' AND public.is_admin(auth.uid()));

-- =============================================================================
-- PHASE 5: MCP USER-SCOPED RPCS
-- =============================================================================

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

-- =============================================================================
-- PHASE 6: CHAT PERSISTENCE, ORDINARY MESSAGE BUNDLES & VIDEO RESERVATION REFUNDS
-- =============================================================================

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

REVOKE ALL ON public.chat_sessions FROM PUBLIC, anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON public.chat_sessions TO authenticated;
GRANT ALL ON public.chat_sessions TO service_role;
ALTER TABLE public.chat_sessions ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own chat sessions select" ON public.chat_sessions FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own chat sessions insert" ON public.chat_sessions FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own chat sessions update" ON public.chat_sessions FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own chat sessions delete" ON public.chat_sessions FOR DELETE TO authenticated USING (auth.uid() = user_id);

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

REVOKE ALL ON public.chat_messages FROM PUBLIC, anon;
REVOKE UPDATE ON public.chat_messages FROM authenticated;
GRANT SELECT, INSERT, DELETE ON public.chat_messages TO authenticated;
GRANT ALL ON public.chat_messages TO service_role;
ALTER TABLE public.chat_messages ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own chat messages select"
  ON public.chat_messages FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

-- Normal users can insert ONLY their own role='user' messages with NULL privileged fields.
-- Assistant messages, tool calls/results, receipt_id, and credit_event_key require service_role.
CREATE POLICY "own chat messages insert"
  ON public.chat_messages FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = user_id
    AND role = 'user'
    AND tool_calls IS NULL
    AND tool_results IS NULL
    AND receipt_id IS NULL
    AND credit_event_key IS NULL
    AND EXISTS (
      SELECT 1 FROM public.chat_sessions s
       WHERE s.id = session_id AND s.user_id = auth.uid()
    )
  );

CREATE POLICY "own chat messages delete"
  ON public.chat_messages FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

CREATE OR REPLACE FUNCTION public.chat_persist_assistant_message(
  _user_id uuid,
  _session_id uuid,
  _content text,
  _language text DEFAULT 'en',
  _tool_calls jsonb DEFAULT NULL,
  _tool_results jsonb DEFAULT NULL,
  _receipt_id uuid DEFAULT NULL,
  _credit_event_key text DEFAULT NULL
)
RETURNS uuid
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_msg_id uuid;
BEGIN
  IF _user_id IS NULL OR _session_id IS NULL OR NULLIF(trim(_content), '') IS NULL THEN
    RAISE EXCEPTION 'Invalid assistant message arguments';
  END IF;

  IF NOT EXISTS (
    SELECT 1 FROM public.chat_sessions s
     WHERE s.id = _session_id AND s.user_id = _user_id
  ) THEN
    RAISE EXCEPTION 'SESSION_NOT_FOUND';
  END IF;

  IF _receipt_id IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.verification_receipts vr
     WHERE vr.id = _receipt_id AND vr.user_id = _user_id
  ) THEN
    RAISE EXCEPTION 'RECEIPT_OWNERSHIP_MISMATCH';
  END IF;

  INSERT INTO public.chat_messages (
    session_id, user_id, role, content, language,
    tool_calls, tool_results, receipt_id, credit_event_key
  )
  VALUES (
    _session_id, _user_id, 'assistant', _content, COALESCE(_language, 'en'),
    _tool_calls, _tool_results, _receipt_id, _credit_event_key
  )
  RETURNING id INTO v_msg_id;

  UPDATE public.chat_sessions
     SET updated_at = now()
   WHERE id = _session_id AND user_id = _user_id;

  RETURN v_msg_id;
END;
$$;

REVOKE ALL ON FUNCTION public.chat_persist_assistant_message(uuid, uuid, text, text, jsonb, jsonb, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_persist_assistant_message(uuid, uuid, text, text, jsonb, jsonb, uuid, text) TO service_role;

CREATE TABLE IF NOT EXISTS public.chat_usage_counters (
  user_id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  ordinary_user_questions bigint NOT NULL DEFAULT 0 CHECK (ordinary_user_questions >= 0),
  billed_bundles bigint NOT NULL DEFAULT 0 CHECK (billed_bundles >= 0),
  updated_at timestamptz NOT NULL DEFAULT now()
);

REVOKE ALL ON public.chat_usage_counters FROM PUBLIC, anon;
GRANT SELECT ON public.chat_usage_counters TO authenticated;
GRANT ALL ON public.chat_usage_counters TO service_role;
ALTER TABLE public.chat_usage_counters ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own chat usage select" ON public.chat_usage_counters FOR SELECT TO authenticated USING (auth.uid() = user_id);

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

REVOKE ALL ON public.chat_question_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.chat_question_events TO service_role;
ALTER TABLE public.chat_question_events ENABLE ROW LEVEL SECURITY;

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

  IF v_should_charge THEN
    v_key := 'chat:bundle:' || _user_id::text || ':' || v_target_bundles::text || ':' || _client_msg_id::text;
    v_remaining := public.reserve_credits(_user_id, 2, v_key);
  ELSIF NOT COALESCE(_unlimited, false) THEN
    v_remaining := public.credit_balance(_user_id);
  ELSE
    v_remaining := 999999;
  END IF;

  INSERT INTO public.chat_question_events (
    user_id, client_message_id, session_id, question_number, bundle_index, reserved, reservation_key
  )
  VALUES (
    _user_id, _client_msg_id, _session_id, v_counter.ordinary_user_questions, v_target_bundles, v_should_charge, v_key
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

REVOKE ALL ON FUNCTION public.chat_register_ordinary_question(uuid, uuid, uuid, boolean),
  public.chat_finalize_ordinary_question(uuid, uuid, text, text),
  public.chat_refund_reserved_video(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_register_ordinary_question(uuid, uuid, uuid, boolean),
  public.chat_finalize_ordinary_question(uuid, uuid, text, text),
  public.chat_refund_reserved_video(text) TO service_role;

-- =============================================================================
-- PHASE 7: IMAGE FORENSICS SERVER-CONTROLLED RATE LIMIT, REPORTS & RESERVE REFUNDS
-- =============================================================================

CREATE TABLE IF NOT EXISTS public.chat_rate_limit_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  scope text NOT NULL CHECK (scope IN ('chat_image', 'chat_video', 'chat_message')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_chat_rate_limit_user_scope_time
  ON public.chat_rate_limit_events (user_id, scope, created_at DESC);

REVOKE ALL ON public.chat_rate_limit_events FROM PUBLIC, anon, authenticated;
GRANT ALL ON public.chat_rate_limit_events TO service_role;
ALTER TABLE public.chat_rate_limit_events ENABLE ROW LEVEL SECURITY;

-- Enforces server-controlled limits (never accepts client-supplied limit or window values).
CREATE OR REPLACE FUNCTION public.check_chat_image_rate_limit()
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid uuid := auth.uid();
  v_cfg jsonb := NULL;
  v_max integer := 20;
  v_window integer := 3600;
  v_cutoff timestamptz;
  v_used integer := 0;
  v_oldest timestamptz;
  v_retry_after integer := 0;
BEGIN
  IF v_uid IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '28000';
  END IF;

  SELECT s.value INTO v_cfg
    FROM public.app_settings s
   WHERE s.key = 'chat_image_rate_limits'
     AND lower(s.status) = 'approved'
   ORDER BY s.updated_at DESC
   LIMIT 1;

  IF v_cfg IS NOT NULL AND jsonb_typeof(v_cfg) = 'object' THEN
    IF (v_cfg->>'max_requests') ~ '^[0-9]+$' THEN
      v_max := GREATEST(1, LEAST((v_cfg->>'max_requests')::integer, 100));
    END IF;
    IF (v_cfg->>'window_seconds') ~ '^[0-9]+$' THEN
      v_window := GREATEST(60, LEAST((v_cfg->>'window_seconds')::integer, 86400));
    END IF;
  END IF;

  v_cutoff := now() - make_interval(secs => v_window);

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

REVOKE ALL ON FUNCTION public.check_chat_image_rate_limit() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.check_chat_image_rate_limit() TO authenticated, service_role;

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

-- Users can read or delete their own forensic reports; ONLY service_role RPCs may insert reports.
REVOKE ALL ON public.image_forensic_reports FROM PUBLIC, anon;
REVOKE INSERT, UPDATE ON public.image_forensic_reports FROM authenticated;
GRANT SELECT, DELETE ON public.image_forensic_reports TO authenticated;
GRANT ALL ON public.image_forensic_reports TO service_role;
ALTER TABLE public.image_forensic_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "own image reports select"
  ON public.image_forensic_reports FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "own image reports delete"
  ON public.image_forensic_reports FOR DELETE TO authenticated
  USING (auth.uid() = user_id);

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

REVOKE ALL ON FUNCTION public.chat_refund_reserved_image(text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.chat_refund_reserved_image(text, uuid) TO service_role;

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
    IF NULLIF(_receipt->>'media_sha256', '') IS NOT NULL
       AND _receipt->>'media_sha256' <> _media_sha256 THEN
      RAISE EXCEPTION 'Receipt media_sha256 mismatch';
    END IF;

    v_receipt_id := NULLIF(_receipt->>'id', '')::uuid;
    IF v_receipt_id IS NULL THEN
      RAISE EXCEPTION 'Receipt id is required when receipt object is provided';
    END IF;

    IF EXISTS (
      SELECT 1 FROM public.verification_receipts vr
       WHERE vr.id = v_receipt_id
         AND vr.user_id IS DISTINCT FROM _user_id
    ) THEN
      RAISE EXCEPTION 'RECEIPT_OWNERSHIP_MISMATCH' USING ERRCODE = '42501';
    END IF;

    INSERT INTO public.verification_receipts (
      id, media_sha256, verdict, score, model_version, created_at,
      signature, key_id, signed_payload, analyzed_at, media_deleted_at,
      signed_at, source, delete_token_hash, report, user_id, api_key_id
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

    IF NOT EXISTS (
      SELECT 1 FROM public.verification_receipts vr
       WHERE vr.id = v_receipt_id
         AND vr.user_id = _user_id
    ) THEN
      RAISE EXCEPTION 'RECEIPT_OWNERSHIP_MISMATCH' USING ERRCODE = '42501';
    END IF;
  END IF;

  INSERT INTO public.image_forensic_reports (
    user_id, job_id, media_sha256, authenticity_assessment,
    ai_generated_probability, human_probability, confidence,
    format, mime_type, width, height, bytes,
    manipulation_indicators, model_info, receipt_id, media_deleted_at
  )
  VALUES (
    _user_id, _job_id, _media_sha256, _authenticity_assessment,
    _ai_generated_probability, _human_probability, _confidence,
    _format, _mime_type, _width, _height, _bytes,
    COALESCE(_manipulation_indicators, '[]'::jsonb),
    _model_info, v_receipt_id, _media_deleted_at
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
