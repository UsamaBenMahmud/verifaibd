import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { costPerAnalysis } from "@/lib/credits";
import { planName, PLANS } from "@/lib/billing";

async function assertAdmin(ctx: { supabase: any; userId: string }) {
  const { data } = await ctx.supabase.rpc("is_admin", { _user_id: ctx.userId });
  if (!data) throw new Error("Forbidden");
  return (await import("@/integrations/supabase/client.server")).supabaseAdmin;
}

export const adminOverview = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const db = await assertAdmin(context);
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [rec, settings, flags, rate, impact, pilots, ledger] = await Promise.all([
      db.from("verification_receipts").select("verdict,created_at,report", { count: "exact" }).gte("created_at", since).order("created_at", { ascending: false }).limit(5000),
      db.from("app_settings").select("*"),
      db.from("abuse_flags").select("*").order("created_at", { ascending: false }).limit(200),
      db.from("analysis_rate_limits").select("created_at").gte("created_at", since).limit(5000),
      db.from("impact_applications").select("*").order("created_at", { ascending: false }).limit(500),
      db.from("pilot_waitlist").select("*").order("created_at", { ascending: false }).limit(1000),
      db.from("credit_ledger").select("reason,delta").gte("created_at", since).limit(10000),
    ]);
    const rows = rec.data ?? [];
    const days: Record<string, number> = {};
    const mix: Record<string, number> = {};
    let msSum = 0, msN = 0;
    for (const r of rows) {
      days[r.created_at.slice(0, 10)] = (days[r.created_at.slice(0, 10)] ?? 0) + 1;
      const v = r.verdict.includes("FAKE") ? "fake" : r.verdict.includes("REAL") ? "real" : "uncertain";
      mix[v] = (mix[v] ?? 0) + 1;
      const ms = (r.report as { processing_ms?: number } | null)?.processing_ms;
      if (typeof ms === "number") { msSum += ms; msN++; }
    }
    const costSetting = (settings.data ?? []).find((s) => s.key === "cost")?.value as { cost_per_second_usd?: number } | undefined;
    const cps = costSetting?.cost_per_second_usd ?? 0;
    const avgMs = msN ? msSum / msN : null;
    const rateDays: Record<string, number> = {};
    for (const r of rate.data ?? []) rateDays[r.created_at.slice(0, 10)] = (rateDays[r.created_at.slice(0, 10)] ?? 0) + 1;
    const credits: Record<string, number> = {};
    for (const l of ledger.data ?? []) credits[l.reason] = (credits[l.reason] ?? 0) + l.delta;
    return {
      total30: rec.count ?? rows.length, days, mix, avgMs, costPerSecond: cps,
      costPerAnalysis: avgMs != null && cps > 0 ? costPerAnalysis(avgMs, cps) : null,
      revenue: { test: null as number | null, live: null as number | null }, // payments not connected yet
      settings: settings.data ?? [], flags: flags.data ?? [], rateDays,
      impact: impact.data ?? [], pilots: pilots.data ?? [], credits,
    };
  });

export const saveSetting = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ key: z.string().min(1).max(60), value: z.record(z.string(), z.any()), status: z.enum(["draft", "approved"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context);
    const { error } = await db.from("app_settings").upsert({ key: data.key, value: data.value, status: data.status, updated_at: new Date().toISOString() });
    if (error) throw new Error("Save failed");
    if (data.key === "credit_rules" || data.key === "referral") {
      await db.from("changelog_entries").insert({ category: "credits", title_en: `Credit settings updated (${data.key})`, title_bn: `ক্রেডিট সেটিং হালনাগাদ (${data.key})`, body_en: JSON.stringify(data.value), body_bn: JSON.stringify(data.value) });
    }
    return { ok: true };
  });

export const searchUsers = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ q: z.string().trim().max(100) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context);
    const { data: list, error } = await db.from("profiles").select("id,email,created_at").order("created_at", { ascending: false }).limit(1000);
    if (error) throw new Error("Could not load accounts");
    const q = data.q.toLowerCase();
    const users = (list ?? []).filter((u) => !q || (u.email ?? "").toLowerCase().includes(q) || u.id.startsWith(q)).slice(0, 25);
    const out = await Promise.all(users.map(async (u) => {
      const [wallet, usage, flag, subscription, admin] = await Promise.all([
        db.rpc("credit_balance", { _user: u.id }),
        db.from("verification_receipts").select("id", { count: "exact", head: true }).eq("user_id", u.id).gte("created_at", new Date(Date.now() - 30 * 864e5).toISOString()),
        db.from("account_flags").select("suspended_at,suspend_reason").eq("user_id", u.id).maybeSingle(),
        db.from("subscriptions").select("price_id,status,environment").eq("user_id", u.id).in("status", ["active", "trialing"]).order("created_at", { ascending: false }).limit(1).maybeSingle(),
        db.rpc("is_admin", { _user_id: u.id }),
      ]);
      return { id: u.id, email: u.email ?? "", created_at: u.created_at, balance: (wallet.data as number) ?? 0, analyses30: usage.count ?? 0, suspended: !!flag.data?.suspended_at, suspendReason: flag.data?.suspend_reason, unlimited: !!admin.data, plan: planName(subscription.data?.price_id), subscription: subscription.data };
    }));
    return out;
  });

export const suspendAccount = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid(), suspended: z.boolean(), reason: z.string().trim().min(3).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context);
    const { data: admin } = await db.rpc("is_admin", { _user_id: data.userId });
    if (admin) throw new Error("Admin accounts cannot be suspended here.");
    const { error } = await db.from("account_flags").upsert({ user_id: data.userId, suspended_at: data.suspended ? new Date().toISOString() : null, suspend_reason: data.suspended ? data.reason : null, updated_at: new Date().toISOString() });
    if (error) throw new Error("Could not update account status");
    return { ok: true };
  });

/** Changes a real existing subscription; the payment webhook remains the only credit grant path. */
export const adminUpgradePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ userId: z.string().uuid(), priceId: z.enum(["plus_monthly", "pro_monthly"]), environment: z.enum(["sandbox", "live"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context);
    const { data: s } = await db.from("subscriptions").select("paddle_subscription_id,price_id").eq("user_id", data.userId).eq("environment", data.environment).in("status", ["active", "trialing"]).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!s) throw new Error("This account must subscribe through Pricing first.");
    if (s.price_id === data.priceId) return { ok: true };
    const target = PLANS.find((p) => p.priceId === data.priceId);
    if (!target) throw new Error("Unknown plan");
    const { gatewayFetch, getPaddleClient } = await import("@/lib/paddle.server");
    const res = await gatewayFetch(data.environment, `/prices?external_id=${target.priceId}`);
    if (!res.ok) throw new Error("Price lookup failed");
    const price = (await res.json()).data?.[0]?.id;
    if (!price) throw new Error("Price not available");
    await getPaddleClient(data.environment).subscriptions.update(s.paddle_subscription_id, { items: [{ priceId: price, quantity: 1 }], prorationBillingMode: data.priceId === "pro_monthly" ? "prorated_immediately" : "prorated_next_billing_period" });
    return { ok: true };
  });

export const adjustCredits = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ userId: z.string().uuid(), amount: z.number().int().min(-100000).max(100000).refine((n) => n !== 0), reason: z.enum(["adjustment", "refund", "grant"]), note: z.string().trim().min(3).max(300) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context);
    const { error } = await db.rpc("grant_credits", { _user: data.userId, _amount: data.amount, _reason: data.reason, _note: `admin: ${data.note}`, _key: `admin:${crypto.randomUUID()}` });
    if (error) throw new Error("Ledger write failed");
    return { ok: true };
  });

export const decideImpact = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid(), approve: z.boolean(), credits: z.number().int().min(0).max(100000) }).parse(d))
  .handler(async ({ data, context }) => {
    const db = await assertAdmin(context);
    const { data: app } = await db.from("impact_applications").select("*").eq("id", data.id).maybeSingle();
    if (!app || app.status !== "pending") throw new Error("Not pending");
    if (data.approve) {
      const { data: list } = await db.auth.admin.listUsers({ page: 1, perPage: 1000 });
      const u = list?.users.find((x) => (x.email ?? "").toLowerCase() === app.email.toLowerCase());
      if (!u) throw new Error("The applicant must create an account with this email first.");
      await db.rpc("grant_credits", { _user: u.id, _amount: data.credits, _reason: "grant", _note: `impact credits: ${app.organization}`, _key: `impact:${app.id}` });
      await db.from("impact_applications").update({ status: "approved", credits_granted: data.credits, user_id: u.id }).eq("id", app.id);
    } else {
      await db.from("impact_applications").update({ status: "rejected" }).eq("id", app.id);
    }
    return { ok: true };
  });
