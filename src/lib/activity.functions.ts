// Public-safe live activity feed: recent detections + community posts.
// No PII — only content_type, score band, category tags, and timestamps.
import { createServerFn } from "@tanstack/react-start";

export type ActivityItem =
  | { kind: "detection"; id: string; content_type: string; trust_score: number | null; created_at: string }
  | { kind: "community"; id: string; tag: string | null; created_at: string };

export const getRecentActivity = createServerFn({ method: "GET" }).handler(async (): Promise<ActivityItem[]> => {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const [aRes, cRes] = await Promise.all([
      supabaseAdmin
        .from("analyses")
        .select("id, content_type, trust_score, created_at")
        .order("created_at", { ascending: false })
        .limit(8),
      supabaseAdmin
        .from("community_posts")
        .select("id, tags, created_at")
        .order("created_at", { ascending: false })
        .limit(8),
    ]);

    const det: ActivityItem[] = (aRes.data ?? []).map((r: any) => ({
      kind: "detection" as const,
      id: String(r.id),
      content_type: String(r.content_type ?? "video"),
      trust_score: typeof r.trust_score === "number" ? r.trust_score : null,
      created_at: String(r.created_at),
    }));
    const com: ActivityItem[] = (cRes.data ?? []).map((r: any) => ({
      kind: "community" as const,
      id: String(r.id),
      tag: Array.isArray(r.tags) && r.tags.length > 0 ? String(r.tags[0]) : null,
      created_at: String(r.created_at),
    }));

    return [...det, ...com]
      .sort((a, b) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime())
      .slice(0, 10);
  } catch (err) {
    console.error("[getRecentActivity] failed:", err);
    return [];
  }
});
