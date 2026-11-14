import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { pilotSchema, reviewSchema, impactFromCounts, uptimePercent } from "@/lib/pilot";

export const joinPilot = createServerFn({ method: "POST" })
  .validator((d: unknown) => pilotSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("pilot_waitlist").insert({
      name: data.name, organization: data.organization, org_type: data.org_type,
      use_case: data.use_case, email: data.email, consent_at: new Date().toISOString(),
    });
    if (error) { console.error("pilot insert failed"); throw new Error("Could not save your request"); }
    return { ok: true };
  });

export const requestReview = createServerFn({ method: "POST" })
  .validator((d: unknown) => reviewSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r } = await supabaseAdmin.from("verification_receipts").select("id").eq("id", data.receipt_id).maybeSingle();
    if (!r) throw new Error("Report not found");
    const { count } = await supabaseAdmin.from("review_requests").select("id", { count: "exact", head: true }).eq("receipt_id", data.receipt_id).eq("status", "open");
    if ((count ?? 0) >= 3) return { ok: true, duplicate: true };
    const { data: row, error } = await supabaseAdmin.from("review_requests")
      .insert({ receipt_id: data.receipt_id, email: data.email || null }).select("id").single();
    if (error) throw new Error("Could not create ticket");
    return { ok: true, ticket: row.id.slice(0, 8) };
  });

export const getImpactStats = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const n = async (v: string) => (await supabaseAdmin.from("verification_receipts").select("id", { count: "exact", head: true }).eq("verdict", v)).count ?? 0;
  const [fake, real, uncertain] = await Promise.all([n("LIKELY_FAKE"), n("LIKELY_REAL"), n("UNCERTAIN")]);
  // Older receipts used binary labels; count them too.
  const [oldFake, oldReal] = await Promise.all([n("FAKE"), n("REAL")]);
  const { count: pilots } = await supabaseAdmin.from("pilot_waitlist").select("id", { count: "exact", head: true });
  return impactFromCounts({ fake: fake + oldFake, real: real + oldReal, uncertain, pilots: pilots ?? 0 });
});

export const getStatusHistory = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { data } = await supabaseAdmin.from("health_checks").select("ok, checked_at, latency_ms").gte("checked_at", since).order("checked_at", { ascending: true }).limit(5000);
  const rows = data ?? [];
  const days: { day: string; uptime: number | null; checks: number }[] = [];
  for (let i = 29; i >= 0; i--) {
    const day = new Date(Date.now() - i * 864e5).toISOString().slice(0, 10);
    const r = rows.filter((x) => x.checked_at.slice(0, 10) === day);
    days.push({ day, uptime: uptimePercent(r), checks: r.length });
  }
  const lat = rows.filter((r) => r.ok && r.latency_ms != null).map((r) => r.latency_ms as number);
  return {
    uptime30: uptimePercent(rows), total: rows.length, firstAt: rows[0]?.checked_at ?? null,
    last: rows.at(-1) ?? null, medianLatency: lat.length ? lat.sort((a, b) => a - b)[Math.floor(lat.length / 2)] : null, days,
  };
});

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("is_admin", { _user_id: ctx.userId });
  if (!data) throw new Error("Forbidden");
}

export const listLeads = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context);
    const [p, r] = await Promise.all([
      context.supabase.from("pilot_waitlist").select("*").order("created_at", { ascending: false }).limit(1000),
      context.supabase.from("review_requests").select("*").order("created_at", { ascending: false }).limit(1000),
    ]);
    return { pilots: p.data ?? [], reviews: r.data ?? [] };
  });

export const setReviewStatus = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid(), status: z.enum(["open", "in_review", "closed"]) }).parse(d))
  .handler(async ({ data, context }) => {
    await assertAdmin(context);
    const { error } = await context.supabase.from("review_requests").update({ status: data.status }).eq("id", data.id);
    if (error) throw new Error("Could not update");
    return { ok: true };
  });
