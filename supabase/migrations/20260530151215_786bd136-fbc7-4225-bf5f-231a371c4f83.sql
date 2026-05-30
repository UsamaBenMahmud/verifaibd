CREATE OR REPLACE FUNCTION public.docs_publicly_available()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY INVOKER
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