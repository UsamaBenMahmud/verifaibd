-- Additive Privacy Hardening for public.credit_balance(uuid)
-- Preserves existing credit_ledger, credit_allocations, credit_draws data and historical migrations.
-- 1) Restricts authenticated PostgREST callers of public.credit_balance(_user) to their own auth.uid().
-- 2) Preserves service_role callers (Edge Functions, server routes, internal SQL RPCs).
-- 3) Adds explicit admin RPC public.admin_get_credit_balance(_user) gated by is_admin(auth.uid()) or service_role.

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

  -- Allow service_role calls and trusted direct database sessions (migrations/SQL editor without PostgREST JWT).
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
