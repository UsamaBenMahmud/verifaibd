import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const DISPOSABLE = ["mailinator.com", "guerrillamail.com", "10minutemail.com", "tempmail.com", "yopmail.com", "trashmail.com", "sharklasers.com", "getnada.com"];

export const getAccount = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { getRules, getReferralRules } = await import("@/lib/credits.server");
    const uid = context.userId;
    await ensureWelcome(uid);
    const since = new Date(Date.now() - 30 * 864e5).toISOString();
    const [bal, ledger, receipts, keys, refs, user, rules, rr] = await Promise.all([
      supabaseAdmin.rpc("credit_balance", { _user: uid }),
      supabaseAdmin.from("credit_ledger").select("id,delta,reason,ref_id,note,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(200),
      supabaseAdmin.from("verification_receipts").select("id,verdict,created_at,api_key_id,source").eq("user_id", uid).gte("created_at", since).order("created_at", { ascending: false }).limit(2000),
      supabaseAdmin.from("api_keys").select("id,name,key_prefix,revoked_at").eq("user_id", uid),
      supabaseAdmin.from("referrals").select("id,rewarded_at").eq("referrer_id", uid),
      supabaseAdmin.auth.admin.getUserById(uid),
      getRules(), getReferralRules(),
    ]);
    const rows = receipts.data ?? [];
    const days: Record<string, number> = {};
    const mix: Record<string, number> = {};
    const perKey: Record<string, number> = {};
    for (const r of rows) {
      days[r.created_at.slice(0, 10)] = (days[r.created_at.slice(0, 10)] ?? 0) + 1;
      const v = r.verdict.includes("FAKE") ? "fake" : r.verdict.includes("REAL") ? "real" : "uncertain";
      mix[v] = (mix[v] ?? 0) + 1;
      if (r.api_key_id) perKey[r.api_key_id] = (perKey[r.api_key_id] ?? 0) + 1;
    }
    const [breakdown, sub] = await Promise.all([
      supabaseAdmin.rpc("credit_breakdown", { _user: uid }),
      supabaseAdmin.from("subscriptions").select("price_id,status,current_period_end,cancel_at_period_end,environment").eq("user_id", uid).order("created_at", { ascending: false }).limit(1).maybeSingle(),
    ]);
    const charged: Record<string, number> = {};
    for (const l of ledger.data ?? []) if (l.reason === "usage" && l.ref_id) charged[l.ref_id] = -l.delta;
    const monthStart = new Date().toISOString().slice(0, 7);
    const usedThisMonth = (ledger.data ?? []).filter((l) => l.reason === "usage" && l.created_at.slice(0, 7) === monthStart).reduce((n, l) => n - l.delta, 0);
    return {
      email: user.data.user?.email ?? "",
      verified: !!user.data.user?.email_confirmed_at,
      balance: (bal.data as number) ?? 0,
      ledger: ledger.data ?? [],
      receipts: rows.map((r) => ({ id: r.id, verdict: r.verdict, created_at: r.created_at, source: r.source, credits: charged[r.id] ?? null })),
      breakdown: (breakdown.data ?? []) as { source: string; remaining: number; next_expiry: string | null }[],
      subscription: sub.data ?? null,
      usedThisMonth, totalVerifications: rows.length,
      days, mix,
      keys: (keys.data ?? []).map((k) => ({ ...k, uses30: perKey[k.id] ?? 0 })),
      referrals: { total: refs.data?.length ?? 0, rewarded: (refs.data ?? []).filter((r) => r.rewarded_at).length, bonus: rr.bonus, cap: rr.max_bonuses_per_user },
      rules, userId: uid,
    };
  });

/** New accounts created on or after this date get the one-time welcome credits. */
export const WELCOME_CUTOFF = "2026-11-18T00:00:00Z";

/** Grants welcome credits once per account (idempotency key), only to verified, non-disposable emails. */
async function ensureWelcome(uid: string) {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { getPricing } = await import("@/lib/pricing.server");
  const { data } = await supabaseAdmin.auth.admin.getUserById(uid);
  const u = data.user;
  if (!u?.email_confirmed_at || u.created_at < WELCOME_CUTOFF) return;
  const domain = (u.email ?? "").split("@")[1]?.toLowerCase() ?? "";
  if (DISPOSABLE.includes(domain)) return;
  const rules = await getPricing();
  if (rules.welcome_credits <= 0) return;
  await supabaseAdmin.rpc("grant_credits_src", { _user: uid, _amount: rules.welcome_credits, _reason: "grant", _note: "welcome credits", _key: `welcome:${uid}`, _source: "welcome", _expires: null as unknown as string });
}

export const applyReferral = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ referrer: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    if (data.referrer === context.userId) return { ok: false };
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: u } = await supabaseAdmin.auth.admin.getUserById(context.userId);
    // Only brand-new accounts (under 7 days) can be referred.
    if (!u.user || Date.now() - new Date(u.user.created_at).getTime() > 7 * 864e5) return { ok: false };
    const { data: ref } = await supabaseAdmin.auth.admin.getUserById(data.referrer);
    if (!ref.user) return { ok: false };
    await supabaseAdmin.from("referrals").insert({ referrer_id: data.referrer, referred_id: context.userId });
    return { ok: true };
  });

// ---- Webhooks ----
const webhookSchema = z.object({
  url: z.string().url().max(500).refine((u) => u.startsWith("https://"), "Use an https:// URL"),
  events: z.array(z.enum(["analysis.completed", "credits.low"])).min(1),
});

export const listWebhooks = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: hooks } = await supabaseAdmin.from("webhooks").select("id,url,events,active,created_at").eq("user_id", context.userId);
    const ids = (hooks ?? []).map((h) => h.id);
    const { data: del } = ids.length
      ? await supabaseAdmin.from("webhook_deliveries").select("id,webhook_id,event,attempts,status,last_status_code,created_at,next_attempt_at").in("webhook_id", ids).order("created_at", { ascending: false }).limit(50)
      : { data: [] };
    return { hooks: hooks ?? [], deliveries: del ?? [] };
  });

export const createWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => webhookSchema.parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { count } = await supabaseAdmin.from("webhooks").select("id", { count: "exact", head: true }).eq("user_id", context.userId);
    if ((count ?? 0) >= 5) throw new Error("Maximum 5 webhooks.");
    const secret = "whsec_" + [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
    const { error } = await supabaseAdmin.from("webhooks").insert({ user_id: context.userId, url: data.url, events: data.events, secret });
    if (error) throw new Error("Could not save webhook");
    return { secret };
  });

export const deleteWebhook = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .validator((d: unknown) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("webhooks").delete().eq("id", data.id).eq("user_id", context.userId);
    return { ok: true };
  });

// ---- Impact credits (public form) ----
export const impactSchema = z.object({
  organization: z.string().trim().min(2).max(150),
  org_type: z.enum(["ngo", "newsroom", "fact_checker", "university"]),
  email: z.string().trim().email().max(255),
  use_case: z.string().trim().min(20).max(2000),
  expected_volume: z.number().int().min(1).max(100000),
});
export const applyImpact = createServerFn({ method: "POST" })
  .validator((d: unknown) => impactSchema.parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.from("impact_applications").insert(data);
    if (error) throw new Error("Could not save your application");
    return { ok: true };
  });

export const listChangelog = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("changelog_entries").select("*").order("created_at", { ascending: false }).limit(200);
  return data ?? [];
});
