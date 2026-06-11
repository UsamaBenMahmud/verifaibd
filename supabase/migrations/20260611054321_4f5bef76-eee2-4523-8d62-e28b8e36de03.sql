-- Drop the overly permissive UPDATE policy
DROP POLICY IF EXISTS "anyone can increment support" ON public.community_posts;

-- Atomic, safe increment via SECURITY DEFINER function
CREATE OR REPLACE FUNCTION public.increment_community_support(post_id uuid)
RETURNS integer
LANGUAGE sql
SECURITY DEFINER
SET search_path = public
AS $$
  UPDATE public.community_posts
     SET support_count = support_count + 1
   WHERE id = post_id
  RETURNING support_count;
$$;

REVOKE ALL ON FUNCTION public.increment_community_support(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_community_support(uuid) TO anon, authenticated;
