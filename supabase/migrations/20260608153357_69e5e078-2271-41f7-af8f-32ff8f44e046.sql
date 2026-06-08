
-- 1) Profiles: prevent self privilege escalation via RLS WITH CHECK
DROP POLICY IF EXISTS "users can update own profile" ON public.profiles;
CREATE POLICY "users can update own profile"
ON public.profiles
FOR UPDATE
USING (auth.uid() = id)
WITH CHECK (
  auth.uid() = id
  AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
  AND is_admin = (SELECT p.is_admin FROM public.profiles p WHERE p.id = auth.uid())
);

-- 2) Community posts: restrict UPDATE so only support_count may change, by +1
DROP POLICY IF EXISTS "anyone can increment support" ON public.community_posts;

CREATE OR REPLACE FUNCTION public.prevent_community_post_tampering()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF NEW.body IS DISTINCT FROM OLD.body
     OR NEW.tags IS DISTINCT FROM OLD.tags
     OR NEW.username_anon IS DISTINCT FROM OLD.username_anon
     OR NEW.category IS DISTINCT FROM OLD.category
     OR NEW.created_at IS DISTINCT FROM OLD.created_at
     OR NEW.id IS DISTINCT FROM OLD.id THEN
    RAISE EXCEPTION 'Only support_count can be updated on community posts';
  END IF;
  IF NEW.support_count <> OLD.support_count + 1 THEN
    RAISE EXCEPTION 'support_count can only be incremented by 1';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.prevent_community_post_tampering() FROM PUBLIC, anon, authenticated;

DROP TRIGGER IF EXISTS trg_prevent_community_post_tampering ON public.community_posts;
CREATE TRIGGER trg_prevent_community_post_tampering
BEFORE UPDATE ON public.community_posts
FOR EACH ROW EXECUTE FUNCTION public.prevent_community_post_tampering();

CREATE POLICY "anyone can increment support"
ON public.community_posts
FOR UPDATE
USING (true)
WITH CHECK (true);

-- 3) Storage: restrict presentations bucket writes to admins
DROP POLICY IF EXISTS "Presentations upload by authenticated" ON storage.objects;
DROP POLICY IF EXISTS "Presentations update by authenticated" ON storage.objects;
DROP POLICY IF EXISTS "Presentations delete by authenticated" ON storage.objects;

CREATE POLICY "Presentations upload by admins"
ON storage.objects FOR INSERT TO authenticated
WITH CHECK (bucket_id = 'presentations' AND public.is_admin(auth.uid()));

CREATE POLICY "Presentations update by admins"
ON storage.objects FOR UPDATE TO authenticated
USING (bucket_id = 'presentations' AND public.is_admin(auth.uid()))
WITH CHECK (bucket_id = 'presentations' AND public.is_admin(auth.uid()));

CREATE POLICY "Presentations delete by admins"
ON storage.objects FOR DELETE TO authenticated
USING (bucket_id = 'presentations' AND public.is_admin(auth.uid()));
