-- Additive Auth & Owner-Admin Hardening Migration
-- Preserves existing users and historical migrations.
-- Fixes:
--   1) Blocks self-assigned admin role via signup raw_user_meta_data in handle_new_user().
--   2) Forces normal signup users to role='citizen' and is_admin=false.
--   3) Updates confirmed owner-admin email to usamabenmahmud.math@gmail.com (post email verification only).
--   4) Prevents users from changing their own role, is_admin, or email on public.profiles.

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
  IF (NEW.role IS DISTINCT FROM OLD.role) OR (NEW.is_admin IS DISTINCT FROM OLD.is_admin) THEN
    IF current_setting('verifai.owner_admin_grant', true) = '1'
       AND pg_trigger_depth() >= 2
       AND COALESCE(session_user, '') <> 'authenticator' THEN
      RETURN NEW;
    END IF;

    IF v_claims IS NOT NULL THEN
      v_jwt_role := v_claims::jsonb->>'role';
    END IF;

    -- Allow direct SQL Editor / service_role changes; block authenticator (PostgREST) non-service roles.
    IF (v_jwt_role IS NOT NULL AND v_jwt_role <> 'service_role')
       OR (session_user = 'authenticator' AND COALESCE(v_jwt_role, '') <> 'service_role') THEN
      RAISE EXCEPTION 'Changing role or is_admin is not permitted';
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

-- Belt-and-suspenders: revoke direct column UPDATE and reinforce RLS checks.
REVOKE UPDATE (role, is_admin, email) ON public.profiles FROM anon, authenticated;

DROP POLICY IF EXISTS "users can insert own profile" ON public.profiles;
CREATE POLICY "users can insert own profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = id
    AND COALESCE(is_admin, false) = false
    AND role = 'citizen'
  );

DROP POLICY IF EXISTS "users can update own profile" ON public.profiles;
CREATE POLICY "users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND COALESCE(is_admin, false) = (SELECT COALESCE(p.is_admin, false) FROM public.profiles p WHERE p.id = auth.uid())
    AND email IS NOT DISTINCT FROM (SELECT p.email FROM public.profiles p WHERE p.id = auth.uid())
  );

-- Grant admin ONLY to the confirmed owner email after email verification (never hardcodes any password).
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
