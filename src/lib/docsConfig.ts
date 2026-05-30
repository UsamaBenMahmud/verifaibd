import { supabase } from "@/integrations/supabase/client";

export type DocsConfig = {
  id: string;
  is_enabled: boolean;
  schedule_enabled: boolean;
  starts_at: string;
  ends_at: string;
  unavailable_message: string;
  updated_at: string;
};

export type TeamMember = {
  id: string;
  full_name: string;
  role: string;
  email: string | null;
  avatar_url: string | null;
  bio: string | null;
  social_links: Record<string, string>;
  sort_order: number;
  is_active: boolean;
};

export type DocsSection = {
  id: string;
  section_key: string;
  title: string;
  body_md: string;
  is_published: boolean;
};

export async function fetchDocsConfig(): Promise<DocsConfig | null> {
  const { data } = await supabase
    .from("docs_config")
    .select("*")
    .order("updated_at", { ascending: false })
    .limit(1)
    .maybeSingle();
  return data as DocsConfig | null;
}

export async function fetchTeam(): Promise<TeamMember[]> {
  const { data } = await supabase
    .from("team_members")
    .select("*")
    .eq("is_active", true)
    .order("sort_order", { ascending: true });
  return (data ?? []) as TeamMember[];
}

export async function fetchSections(): Promise<Record<string, DocsSection>> {
  const { data } = await supabase.from("docs_sections").select("*").eq("is_published", true);
  const map: Record<string, DocsSection> = {};
  (data ?? []).forEach((row) => {
    map[(row as DocsSection).section_key] = row as DocsSection;
  });
  return map;
}

export function isDocsAvailable(cfg: DocsConfig | null, now = new Date()): boolean {
  if (!cfg) return true;
  if (!cfg.is_enabled) return false;
  if (!cfg.schedule_enabled) return true;
  const start = new Date(cfg.starts_at).getTime();
  const end = new Date(cfg.ends_at).getTime();
  const t = now.getTime();
  return t >= start && t <= end;
}

// Initials avatar fallback (gradient bg + initials)
export function initialsOf(name: string): string {
  return name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0]?.toUpperCase() ?? "")
    .join("");
}
