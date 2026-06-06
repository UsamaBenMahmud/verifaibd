// Server fn returning rumor / analysis aggregate stats for the /submit-rumor page.
import { createServerFn } from "@tanstack/react-start";

export type RumorStats = {
  week: number;
  total: number;
  verified: number;
  confirmed: number;
};

export const getRumorStats = createServerFn({ method: "GET" }).handler(async (): Promise<RumorStats> => {
  try {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
    const [totalRes, weekRes, verifiedRes, confirmedRes] = await Promise.all([
      supabaseAdmin.from("analysis_reports").select("*", { head: true, count: "exact" }),
      supabaseAdmin.from("analysis_reports").select("*", { head: true, count: "exact" }).gte("created_at", weekAgo),
      supabaseAdmin.from("analysis_reports").select("*", { head: true, count: "exact" }).in("status", ["verified", "confirmed", "resolved"]),
      supabaseAdmin.from("analyses").select("*", { head: true, count: "exact" }).lt("score", 30),
    ]);
    return {
      total: totalRes.count ?? 0,
      week: weekRes.count ?? 0,
      verified: verifiedRes.count ?? 0,
      confirmed: confirmedRes.count ?? 0,
    };
  } catch (err) {
    console.error("[getRumorStats] failed:", err);
    return { week: 0, total: 0, verified: 0, confirmed: 0 };
  }
});
