ALTER TABLE public.verification_receipts ADD COLUMN IF NOT EXISTS report jsonb;
CREATE TABLE public.report_feedback (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  receipt_id uuid NOT NULL,
  answer text NOT NULL CHECK (answer IN ('yes','no','not_sure')),
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.report_feedback TO service_role;
ALTER TABLE public.report_feedback ENABLE ROW LEVEL SECURITY;
CREATE TABLE public.analysis_rate_limits (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  client_hash text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX analysis_rate_limits_client_idx ON public.analysis_rate_limits (client_hash, created_at);
GRANT ALL ON public.analysis_rate_limits TO service_role;
ALTER TABLE public.analysis_rate_limits ENABLE ROW LEVEL SECURITY;