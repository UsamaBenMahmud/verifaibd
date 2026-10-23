CREATE TABLE public.consent_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL,
  retention_text text NOT NULL,
  language text NOT NULL DEFAULT 'en',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.consent_records TO service_role;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.verification_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  media_sha256 text NOT NULL,
  verdict text NOT NULL,
  score numeric NOT NULL,
  model_version text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  signature text NOT NULL,
  key_id text NOT NULL,
  signed_payload text NOT NULL,
  consent_id uuid,
  consent_at timestamptz,
  analyzed_at timestamptz,
  media_deleted_at timestamptz,
  signed_at timestamptz,
  source text NOT NULL DEFAULT 'web',
  delete_token_hash text
);
GRANT ALL ON public.verification_receipts TO service_role;
ALTER TABLE public.verification_receipts ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  name text NOT NULL,
  key_prefix text NOT NULL,
  key_hash text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  revoked_at timestamptz
);
GRANT SELECT, INSERT, UPDATE ON public.api_keys TO authenticated;
GRANT ALL ON public.api_keys TO service_role;
ALTER TABLE public.api_keys ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own keys select" ON public.api_keys FOR SELECT TO authenticated USING (auth.uid() = user_id);
CREATE POLICY "own keys insert" ON public.api_keys FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);
CREATE POLICY "own keys update" ON public.api_keys FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE TABLE public.api_usage (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_id uuid,
  is_sandbox boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX api_usage_key_time ON public.api_usage (key_id, created_at);
GRANT ALL ON public.api_usage TO service_role;
ALTER TABLE public.api_usage ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.pilot_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 120),
  organization text NOT NULL CHECK (char_length(organization) BETWEEN 1 AND 160),
  use_case text NOT NULL CHECK (char_length(use_case) BETWEEN 1 AND 1000),
  email text NOT NULL CHECK (char_length(email) BETWEEN 3 AND 254 AND email LIKE '%@%'),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT INSERT ON public.pilot_waitlist TO anon, authenticated;
GRANT ALL ON public.pilot_waitlist TO service_role;
ALTER TABLE public.pilot_waitlist ENABLE ROW LEVEL SECURITY;
CREATE POLICY "anyone can join pilot" ON public.pilot_waitlist FOR INSERT TO anon, authenticated WITH CHECK (true);