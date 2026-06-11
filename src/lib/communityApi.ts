// Client-side helpers for the /community page (reads/writes Supabase directly).
import { supabase } from "@/integrations/supabase/client";

export type CommunityPost = {
  id: string;
  user_id: string | null;
  username_anon: string;
  body: string;
  tags: string[];
  support_count: number;
  created_at: string;
};

export async function listCommunityPosts(): Promise<CommunityPost[]> {
  const { data, error } = await supabase
    .from("community_posts")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(100);
  if (error) throw new Error(error.message);
  return (data ?? []) as CommunityPost[];
}

export async function createCommunityPost(input: {
  body: string;
  tags: string[];
  anonymous: boolean;
  userId: string | null;
  userInitial?: string | null;
}): Promise<CommunityPost> {
  const username_anon = input.anonymous || !input.userInitial
    ? `User_BD_${Math.floor(1000 + Math.random() * 9000)}`
    : `${input.userInitial.toUpperCase()}_${Math.floor(100 + Math.random() * 900)}`;
  const { data, error } = await supabase
    .from("community_posts")
    .insert({
      user_id: input.anonymous ? null : input.userId,
      username_anon,
      body: input.body,
      tags: input.tags,
    })
    .select()
    .single();
  if (error) throw new Error(error.message);
  return data as CommunityPost;
}

export async function supportPost(id: string, _current?: number): Promise<void> {
  // Atomic, server-side increment. Direct UPDATEs on community_posts are blocked
  // by RLS — only this SECURITY DEFINER RPC can change support_count.
  const { error } = await supabase.rpc("increment_community_support", { post_id: id });
  if (error) throw new Error(error.message);
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const m = Math.floor(diff / 60000);
  if (m < 1) return "just now";
  if (m < 60) return `${m}m ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  if (d < 30) return `${d}d ago`;
  return new Date(iso).toLocaleDateString();
}
