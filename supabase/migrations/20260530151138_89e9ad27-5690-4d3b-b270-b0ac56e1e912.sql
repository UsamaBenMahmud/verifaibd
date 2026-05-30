CREATE OR REPLACE FUNCTION public.docs_publicly_available()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT COALESCE((
    SELECT
      is_enabled
      AND (
        NOT schedule_enabled
        OR now() BETWEEN starts_at AND ends_at
      )
    FROM public.docs_config
    ORDER BY updated_at DESC
    LIMIT 1
  ), false);
$$;

GRANT EXECUTE ON FUNCTION public.docs_publicly_available() TO anon, authenticated, service_role;

DROP POLICY IF EXISTS "Anyone reads published sections" ON public.docs_sections;
CREATE POLICY "Public reads published docs sections only when visible"
ON public.docs_sections
FOR SELECT
TO public
USING (
  is_published = true
  AND (public.docs_publicly_available() OR public.is_admin(auth.uid()))
);

DROP POLICY IF EXISTS "Anyone reads active team members" ON public.team_members;
CREATE POLICY "Public reads active team members only when docs visible"
ON public.team_members
FOR SELECT
TO public
USING (
  is_active = true
  AND (public.docs_publicly_available() OR public.is_admin(auth.uid()))
);

DROP POLICY IF EXISTS "Anyone reads active presentation" ON public.presentations;
CREATE POLICY "Public reads active presentations only when docs visible"
ON public.presentations
FOR SELECT
TO public
USING (
  is_active = true
  AND (public.docs_publicly_available() OR public.is_admin(auth.uid()))
);