import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

const Env = z.enum(["sandbox", "live"]);

export const resolvePaddlePrice = createServerFn({ method: "GET" })
  .inputValidator((d: unknown) => z.object({ priceId: z.string().regex(/^[a-z0-9_]{1,64}$/), environment: Env }).parse(d))
  .handler(async ({ data }) => {
    const { gatewayFetch } = await import("@/lib/paddle.server");
    const r = await gatewayFetch(data.environment, `/prices?external_id=${encodeURIComponent(data.priceId)}`);
    if (!r.ok) throw new Error(`Price lookup failed [${r.status}]`);
    const j = await r.json();
    if (!j.data?.length) throw new Error("Price not found");
    return j.data[0].id as string;
  });

export const getBilling = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ environment: Env }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: subs } = await context.supabase.from("subscriptions").select("product_id,price_id,status,current_period_end,cancel_at_period_end,created_at")
      .eq("user_id", context.userId).eq("environment", data.environment).order("created_at", { ascending: false }).limit(1);
    const { data: buys } = await context.supabase.from("credit_ledger").select("delta,note,ref_id,created_at").eq("user_id", context.userId).eq("reason", "purchase").order("created_at", { ascending: false }).limit(50);
    return { subscription: subs?.[0] ?? null, purchases: buys ?? [] };
  });

export const getPortalUrl = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ environment: Env }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: s } = await context.supabase.from("subscriptions").select("paddle_customer_id,paddle_subscription_id")
      .eq("user_id", context.userId).eq("environment", data.environment).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!s) throw new Error("No subscription");
    const { getPaddleClient } = await import("@/lib/paddle.server");
    const p = await getPaddleClient(data.environment).customerPortalSessions.create(s.paddle_customer_id, [s.paddle_subscription_id]);
    return p.urls.general.overview;
  });

/** Switch an active subscription between Plus and Pro. Upgrades bill the difference now; downgrades apply at next renewal. */
export const changePlan = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: unknown) => z.object({ environment: Env, priceId: z.enum(["plus_monthly", "pro_monthly"]) }).parse(d))
  .handler(async ({ data, context }) => {
    const { data: s } = await context.supabase.from("subscriptions").select("paddle_subscription_id,price_id,status")
      .eq("user_id", context.userId).eq("environment", data.environment).order("created_at", { ascending: false }).limit(1).maybeSingle();
    if (!s || !["active", "trialing"].includes(s.status)) throw new Error("No active subscription");
    if (s.price_id === data.priceId) return { ok: true };
    const { gatewayFetch, getPaddleClient } = await import("@/lib/paddle.server");
    const r = await gatewayFetch(data.environment, `/prices?external_id=${data.priceId}`);
    const id = (await r.json()).data?.[0]?.id as string | undefined;
    if (!id) throw new Error("Price not found");
    const upgrade = data.priceId === "pro_monthly";
    await getPaddleClient(data.environment).subscriptions.update(s.paddle_subscription_id, {
      items: [{ priceId: id, quantity: 1 }],
      prorationBillingMode: upgrade ? "prorated_immediately" : "prorated_next_billing_period",
    });
    return { ok: true };
  });
