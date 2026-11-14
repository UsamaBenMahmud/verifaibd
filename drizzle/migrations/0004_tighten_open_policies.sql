DROP POLICY IF EXISTS "anyone can join pilot" ON public.pilot_waitlist;
DROP POLICY IF EXISTS "anyone can read submission links" ON public.submission_links;
CREATE POLICY "admins read submission links" ON public.submission_links FOR SELECT USING (public.is_admin(auth.uid()));
DROP POLICY IF EXISTS "Anyone can submit a report" ON public.analysis_reports;
CREATE POLICY "Users submit own reports" ON public.analysis_reports FOR INSERT TO authenticated WITH CHECK (reporter_id = auth.uid() AND char_length(reason) BETWEEN 1 AND 1000);
DROP POLICY IF EXISTS "anyone can read posts" ON public.community_posts;
CREATE POLICY "users read own posts" ON public.community_posts FOR SELECT TO authenticated USING (user_id = auth.uid() OR public.is_admin(auth.uid()));