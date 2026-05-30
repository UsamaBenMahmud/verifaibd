
-- docs_config: singleton row controlling /docs visibility
CREATE TABLE public.docs_config (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  is_enabled boolean NOT NULL DEFAULT true,
  schedule_enabled boolean NOT NULL DEFAULT true,
  starts_at timestamptz NOT NULL DEFAULT '2026-06-09 18:00:00+00', -- 2026-06-10 00:00 Asia/Dhaka
  ends_at timestamptz NOT NULL DEFAULT '2026-06-14 17:59:00+00',   -- 2026-06-14 23:59 Asia/Dhaka
  unavailable_message text NOT NULL DEFAULT 'VerifAI documentation is currently unavailable. Please check back during the published window.',
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

GRANT SELECT ON public.docs_config TO anon, authenticated;
GRANT ALL ON public.docs_config TO service_role;
GRANT INSERT, UPDATE, DELETE ON public.docs_config TO authenticated;

ALTER TABLE public.docs_config ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone reads docs_config" ON public.docs_config FOR SELECT USING (true);
CREATE POLICY "Admins manage docs_config" ON public.docs_config FOR ALL
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

INSERT INTO public.docs_config (id) VALUES (gen_random_uuid());

-- team_members: pitch deck team grid
CREATE TABLE public.team_members (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  full_name text NOT NULL,
  role text NOT NULL,
  email text,
  avatar_url text,
  bio text,
  social_links jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order integer NOT NULL DEFAULT 0,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);

GRANT SELECT ON public.team_members TO anon, authenticated;
GRANT ALL ON public.team_members TO service_role;
GRANT INSERT, UPDATE, DELETE ON public.team_members TO authenticated;

ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone reads active team members" ON public.team_members FOR SELECT USING (is_active = true);
CREATE POLICY "Admins manage team_members" ON public.team_members FOR ALL
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- docs_sections: admin-editable section copy (markdown)
CREATE TABLE public.docs_sections (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  section_key text NOT NULL UNIQUE,
  title text NOT NULL,
  body_md text NOT NULL DEFAULT '',
  is_published boolean NOT NULL DEFAULT true,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid
);

GRANT SELECT ON public.docs_sections TO anon, authenticated;
GRANT ALL ON public.docs_sections TO service_role;
GRANT INSERT, UPDATE, DELETE ON public.docs_sections TO authenticated;

ALTER TABLE public.docs_sections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone reads published sections" ON public.docs_sections FOR SELECT USING (is_published = true);
CREATE POLICY "Admins manage docs_sections" ON public.docs_sections FOR ALL
  USING (public.is_admin(auth.uid())) WITH CHECK (public.is_admin(auth.uid()));

-- Public bucket for team avatars
INSERT INTO storage.buckets (id, name, public)
VALUES ('team-avatars', 'team-avatars', true)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "Public read team avatars" ON storage.objects FOR SELECT USING (bucket_id = 'team-avatars');
CREATE POLICY "Admins write team avatars" ON storage.objects FOR INSERT
  WITH CHECK (bucket_id = 'team-avatars' AND public.is_admin(auth.uid()));
CREATE POLICY "Admins update team avatars" ON storage.objects FOR UPDATE
  USING (bucket_id = 'team-avatars' AND public.is_admin(auth.uid()));
CREATE POLICY "Admins delete team avatars" ON storage.objects FOR DELETE
  USING (bucket_id = 'team-avatars' AND public.is_admin(auth.uid()));
