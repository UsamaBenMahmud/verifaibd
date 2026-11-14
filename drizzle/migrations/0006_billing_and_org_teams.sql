CREATE TABLE public.subscriptions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL,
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
CREATE INDEX idx_subscriptions_user_id ON public.subscriptions(user_id);
GRANT SELECT ON public.subscriptions TO authenticated;
GRANT ALL ON public.subscriptions TO service_role;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
CREATE POLICY "own subscriptions" ON public.subscriptions FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE TABLE public.org_teams (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 80),
  owner_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE public.org_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.org_teams(id) ON DELETE CASCADE,
  user_id uuid,
  email text NOT NULL,
  role text NOT NULL DEFAULT 'member' CHECK (role IN ('owner','admin','member')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (team_id, email)
);
CREATE TABLE public.org_ledger (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id uuid NOT NULL REFERENCES public.org_teams(id) ON DELETE CASCADE,
  actor_id uuid,
  member_id uuid,
  delta integer NOT NULL,
  reason text NOT NULL CHECK (reason IN ('fund','purchase','member_grant')),
  note text,
  idempotency_key text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now()
);
GRANT ALL ON public.org_teams, public.org_members, public.org_ledger TO service_role;
ALTER TABLE public.org_teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_ledger ENABLE ROW LEVEL SECURITY;

CREATE OR REPLACE FUNCTION public.org_balance(_team uuid) RETURNS integer
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(SUM(delta),0)::int FROM public.org_ledger WHERE team_id = _team
$$;

CREATE OR REPLACE FUNCTION public.org_fund(_team uuid, _user uuid, _amount int, _key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _amount <= 0 THEN RAISE EXCEPTION 'bad amount'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_user::text));
  IF EXISTS (SELECT 1 FROM org_ledger WHERE idempotency_key = _key) THEN RETURN; END IF;
  IF public.credit_balance(_user) < _amount THEN RAISE EXCEPTION 'INSUFFICIENT_CREDITS'; END IF;
  INSERT INTO credit_ledger(user_id, delta, reason, note, idempotency_key) VALUES (_user, -_amount, 'adjustment', 'moved to team pool', _key || ':user');
  INSERT INTO org_ledger(team_id, actor_id, delta, reason, idempotency_key) VALUES (_team, _user, _amount, 'fund', _key);
END $$;

CREATE OR REPLACE FUNCTION public.org_grant(_team uuid, _actor uuid, _member uuid, _amount int, _note text, _key text) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF _amount <= 0 THEN RAISE EXCEPTION 'bad amount'; END IF;
  PERFORM pg_advisory_xact_lock(hashtext(_team::text));
  IF EXISTS (SELECT 1 FROM org_ledger WHERE idempotency_key = _key) THEN RETURN; END IF;
  IF public.org_balance(_team) < _amount THEN RAISE EXCEPTION 'INSUFFICIENT_TEAM_CREDITS'; END IF;
  INSERT INTO org_ledger(team_id, actor_id, member_id, delta, reason, note, idempotency_key) VALUES (_team, _actor, _member, -_amount, 'member_grant', _note, _key);
  INSERT INTO credit_ledger(user_id, delta, reason, note, idempotency_key) VALUES (_member, _amount, 'grant', 'team: ' || _note, _key || ':member');
END $$;

CREATE OR REPLACE FUNCTION public.org_purchase(_team uuid, _actor uuid, _amount int, _key text) RETURNS void
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO org_ledger(team_id, actor_id, delta, reason, idempotency_key) VALUES (_team, _actor, _amount, 'purchase', _key)
  ON CONFLICT (idempotency_key) DO NOTHING
$$;

REVOKE EXECUTE ON FUNCTION public.org_balance(uuid), public.org_fund(uuid,uuid,int,text), public.org_grant(uuid,uuid,uuid,int,text,text), public.org_purchase(uuid,uuid,int,text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.org_balance(uuid), public.org_fund(uuid,uuid,int,text), public.org_grant(uuid,uuid,uuid,int,text,text), public.org_purchase(uuid,uuid,int,text) TO service_role;