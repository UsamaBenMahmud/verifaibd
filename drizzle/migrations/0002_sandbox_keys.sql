CREATE TABLE public.sandbox_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  key_hash text NOT NULL UNIQUE,
  client_hash text NOT NULL,
  expires_at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.sandbox_keys TO service_role;
ALTER TABLE public.sandbox_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.api_usage ADD COLUMN IF NOT EXISTS sandbox_key_id uuid;