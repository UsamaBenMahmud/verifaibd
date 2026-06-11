
CREATE TABLE public.feature_waitlist (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL,
  source text NOT NULL CHECK (source IN ('extension','telegram','protect')),
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email, source)
);

GRANT INSERT ON public.feature_waitlist TO anon, authenticated;
GRANT ALL ON public.feature_waitlist TO service_role;

ALTER TABLE public.feature_waitlist ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone can join the waitlist"
  ON public.feature_waitlist
  FOR INSERT
  TO anon, authenticated
  WITH CHECK (
    email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'
    AND length(email) <= 320
    AND source IN ('extension','telegram','protect')
  );
