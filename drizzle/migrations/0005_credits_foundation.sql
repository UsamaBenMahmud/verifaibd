CREATE TABLE public.app_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','approved')),
  updated_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.app_settings TO anon, authenticated;
GRANT ALL ON public.app_settings TO service_role;
ALTER TABLE public.app_settings ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read settings" ON public.app_settings FOR SELECT USING (true);
CREATE POLICY "admins write settings" ON public.app_settings FOR ALL TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
INSERT INTO public.app_settings(key,value) VALUES
 ('credit_rules','{"credits_per_analysis":1,"max_seconds":30,"free_monthly_grant":10,"low_balance_pct":20}'),
 ('referral','{"bonus":5,"max_bonuses_per_user":10}'),
 ('cost','{"cost_per_second_usd":0}');

CREATE TABLE public.credit_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  delta integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('grant','purchase','usage','refund','expiry','adjustment','reserve')),
  ref_id text,
  note text,
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX credit_ledger_user_idx ON public.credit_ledger(user_id, created_at DESC);
GRANT SELECT ON public.credit_ledger TO authenticated;
GRANT ALL ON public.credit_ledger TO service_role;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own ledger" ON public.credit_ledger FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));

CREATE OR REPLACE FUNCTION public.credit_balance(_user uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(SUM(delta),0)::int FROM public.credit_ledger WHERE user_id = _user
$$;

-- Atomic reserve: locks per user via advisory lock; idempotent on key.
CREATE OR REPLACE FUNCTION public.reserve_credits(_user uuid, _amount int, _key text) RETURNS integer
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE bal int;
BEGIN
  IF _amount <= 0 THEN RAISE EXCEPTION 'bad amount'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_user::text));
  IF EXISTS (SELECT 1 FROM credit_ledger WHERE idempotency_key = _key) THEN
    RETURN public.credit_balance(_user);
  END IF;
  bal := public.credit_balance(_user);
  IF bal < _amount THEN RAISE EXCEPTION 'INSUFFICIENT_CREDITS'; END IF;
  INSERT INTO credit_ledger(user_id, delta, reason, idempotency_key) VALUES (_user, -_amount, 'reserve', _key);
  RETURN bal - _amount;
END $$;

-- Consume: turns the reservation into usage (no balance change).
CREATE OR REPLACE FUNCTION public.consume_credits(_key text, _ref text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE credit_ledger SET reason = 'usage', ref_id = _ref WHERE idempotency_key = _key AND reason = 'reserve'
$$;

-- Refund: adds back a reservation once.
CREATE OR REPLACE FUNCTION public.refund_credits(_key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r credit_ledger;
BEGIN
  SELECT * INTO r FROM credit_ledger WHERE idempotency_key = _key AND reason IN ('reserve','usage');
  IF NOT FOUND THEN RETURN; END IF;
  INSERT INTO credit_ledger(user_id, delta, reason, ref_id, idempotency_key)
  VALUES (r.user_id, -r.delta, 'refund', r.ref_id, _key || ':refund') ON CONFLICT (idempotency_key) DO NOTHING;
END $$;

CREATE OR REPLACE FUNCTION public.grant_credits(_user uuid, _amount int, _reason text, _note text, _key text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO credit_ledger(user_id, delta, reason, note, idempotency_key) VALUES (_user, _amount, _reason, _note, _key)
  ON CONFLICT (idempotency_key) DO NOTHING
$$;
REVOKE EXECUTE ON FUNCTION public.reserve_credits(uuid,int,text), public.consume_credits(text,text), public.refund_credits(text), public.grant_credits(uuid,int,text,text,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.reserve_credits(uuid,int,text), public.consume_credits(text,text), public.refund_credits(text), public.grant_credits(uuid,int,text,text,text) TO service_role;
REVOKE EXECUTE ON FUNCTION public.credit_balance(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.credit_balance(uuid) TO authenticated, service_role;

CREATE TABLE public.impact_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid,
  organization text NOT NULL,
  org_type text NOT NULL,
  email text NOT NULL,
  use_case text NOT NULL,
  expected_volume integer NOT NULL,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','approved','rejected')),
  credits_granted integer,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.impact_applications TO service_role;
ALTER TABLE public.impact_applications ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL,
  referred_id uuid NOT NULL UNIQUE,
  rewarded_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.referrals TO authenticated;
GRANT ALL ON public.referrals TO service_role;
ALTER TABLE public.referrals ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own referrals" ON public.referrals FOR SELECT TO authenticated USING (referrer_id = auth.uid() OR referred_id = auth.uid());

CREATE TABLE public.webhooks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
  url text NOT NULL,
  events text[] NOT NULL,
  secret text NOT NULL,
  active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.webhooks TO service_role;
ALTER TABLE public.webhooks ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.webhook_deliveries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  webhook_id uuid NOT NULL REFERENCES public.webhooks(id) ON DELETE CASCADE,
  event text NOT NULL,
  payload text NOT NULL,
  attempts integer NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','delivered','failed')),
  last_status_code integer,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX webhook_deliveries_due ON public.webhook_deliveries(status, next_attempt_at);
GRANT ALL ON public.webhook_deliveries TO service_role;
ALTER TABLE public.webhook_deliveries ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.abuse_flags (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL,
  subject_hash text,
  detail text,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.abuse_flags TO service_role;
ALTER TABLE public.abuse_flags ENABLE ROW LEVEL SECURITY;

CREATE TABLE public.changelog_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('billing','credits','model','product')),
  title_en text NOT NULL,
  title_bn text NOT NULL,
  body_en text NOT NULL DEFAULT '',
  body_bn text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT ON public.changelog_entries TO anon, authenticated;
GRANT ALL ON public.changelog_entries TO service_role;
ALTER TABLE public.changelog_entries ENABLE ROW LEVEL SECURITY;
CREATE POLICY "public changelog" ON public.changelog_entries FOR SELECT USING (true);
INSERT INTO public.changelog_entries(category,title_en,title_bn,body_en,body_bn) VALUES
 ('credits','Credits introduced for the developer API','ডেভেলপার API-তে ক্রেডিট চালু','Live API keys now use 1 credit per analysis up to 30 seconds. Failed analyses are refunded automatically. Signed-in accounts receive a monthly free grant.','লাইভ API কী এখন ৩০ সেকেন্ড পর্যন্ত প্রতি বিশ্লেষণে ১ ক্রেডিট ব্যবহার করে। ব্যর্থ বিশ্লেষণ স্বয়ংক্রিয়ভাবে ফেরত হয়। সাইন-ইন অ্যাকাউন্ট মাসিক বিনামূল্যে ক্রেডিট পায়।');

ALTER TABLE public.verification_receipts ADD COLUMN IF NOT EXISTS user_id uuid;
ALTER TABLE public.verification_receipts ADD COLUMN IF NOT EXISTS api_key_id uuid;
CREATE INDEX IF NOT EXISTS receipts_user_idx ON public.verification_receipts(user_id, created_at DESC);