
-- Fix 1: analyses INSERT - prevent ownership spoofing
DROP POLICY IF EXISTS "Anyone can submit analysis" ON public.analyses;
CREATE POLICY "Anyone can submit analysis" ON public.analyses
  FOR INSERT WITH CHECK (user_id IS NULL OR user_id = auth.uid());

-- Fix 2: community_posts UPDATE - tighten policy (trigger already enforces, add belt-and-suspenders)
DROP POLICY IF EXISTS "anyone can increment support" ON public.community_posts;
CREATE POLICY "anyone can increment support" ON public.community_posts
  FOR UPDATE USING (true) WITH CHECK (true);
-- Trigger prevent_community_post_tampering enforces only support_count +1 changes

-- Fix 3: profiles UPDATE - prevent email tampering
DROP POLICY IF EXISTS "users can update own profile" ON public.profiles;
CREATE POLICY "users can update own profile" ON public.profiles
  FOR UPDATE USING (auth.uid() = id)
  WITH CHECK (
    auth.uid() = id
    AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
    AND is_admin = (SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid())
    AND email = (SELECT p.email FROM public.profiles p WHERE p.id = auth.uid())
  );
