// Recent verified deepfakes — pulls low-trust-score analyses from the DB.
// No PII: returns id, filename (truncated), category, trust_score, source, created_at.
import { createServerFn } from "@tanstack/react-start";

export type RecentDeepfake = {
  id: string;
  short_id: string;
  title: string;
  content_type: string;
  category: string;
  trust_score: number;
  source: string;
  source_credibility: number;
  created_at: string;
};

function truncate(s: string, n: number) {
  if (!s) return "Untitled scan";
  return s.length > n ? s.slice(0, n - 1) + "…" : s;
}

export const getRecentDeepfakes = createServerFn({ method: "GET" }).handler(async (): Promise<RecentDeepfake[]> => {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data, error } = await supabaseAdmin
      .from("analyses")
      .select("id, content_type, trust_score, category, source_domain, source_credibility_score, original_filename, created_at, verdict")
      .lt("trust_score", 60)
      .not("trust_score", "is", null)
      .order("created_at", { ascending: false })
      .limit(10);
    if (error) throw error;
    return (data ?? []).map((r: any) => ({
      id: String(r.id),
      short_id: `VAI-${String(r.id).slice(0, 8).toUpperCase()}`,
      title: truncate(r.original_filename || r.verdict || "Analyzed media", 60),
      content_type: String(r.content_type ?? "video"),
      category: String(r.category ?? "Unclassified"),
      trust_score: Number(r.trust_score),
      source: r.source_domain || "user upload",
      source_credibility: Number(r.source_credibility_score ?? 50),
      created_at: String(r.created_at),
    }));
  } catch (err) {
    console.error("[getRecentDeepfakes] failed:", err);
    return [];
  }
});
