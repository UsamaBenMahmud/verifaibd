
DROP POLICY IF EXISTS "users read own or anonymous analyses" ON public.analyses;
CREATE POLICY "users read own analyses" ON public.analyses
  FOR SELECT USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "admins can insert submission links" ON public.submission_links;
DROP POLICY IF EXISTS "admins can update submission links" ON public.submission_links;
CREATE POLICY "admins can insert submission links" ON public.submission_links
  FOR INSERT WITH CHECK (public.is_admin(auth.uid()));
CREATE POLICY "admins can update submission links" ON public.submission_links
  FOR UPDATE USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));
