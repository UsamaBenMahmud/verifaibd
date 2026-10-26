ALTER TABLE public.pilot_waitlist ADD COLUMN IF NOT EXISTS org_type text;
ALTER TABLE public.pilot_waitlist ADD COLUMN IF NOT EXISTS consent_at timestamptz;
GRANT SELECT ON public.pilot_waitlist TO authenticated;
CREATE POLICY "Admins read pilot leads" ON public.pilot_waitlist FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));

CREATE TABLE public.review_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL,
  email text,
  status text NOT NULL DEFAULT 'open',
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT SELECT, UPDATE ON public.review_requests TO authenticated;
GRANT ALL ON public.review_requests TO service_role;
ALTER TABLE public.review_requests ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Admins read review requests" ON public.review_requests FOR SELECT TO authenticated USING (public.is_admin(auth.uid()));
CREATE POLICY "Admins update review requests" ON public.review_requests FOR UPDATE TO authenticated USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

CREATE TABLE public.health_checks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ok boolean NOT NULL,
  status text NOT NULL,
  latency_ms integer,
  checked_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.health_checks TO service_role;
ALTER TABLE public.health_checks ENABLE ROW LEVEL SECURITY;
CREATE INDEX health_checks_checked_at_idx ON public.health_checks (checked_at DESC);

CREATE EXTENSION IF NOT EXISTS pg_cron;
CREATE EXTENSION IF NOT EXISTS pg_net;