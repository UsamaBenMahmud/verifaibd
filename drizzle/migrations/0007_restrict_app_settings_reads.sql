DROP POLICY IF EXISTS "read settings" ON public.app_settings;
REVOKE SELECT ON public.app_settings FROM anon;