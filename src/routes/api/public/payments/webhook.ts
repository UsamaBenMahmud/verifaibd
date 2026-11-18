import { createFileRoute } from "@tanstack/react-router";
import { creditsForItems, grantFor } from "@/lib/billing";

type Env = "sandbox" | "live";

async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }

async function handle(req: Request, env: Env) {
  const { verifyWebhook, EventName } = await import("@/lib/paddle.server");
  const event = await verifyWebhook(req, env);
  const db = await admin();
  const d: any = event.data;
  switch (event.eventType) {
    case EventName.SubscriptionCreated: {
      const userId = d.customData?.userId; const item = d.items?.[0];
      const priceId = item?.price?.importMeta?.externalId, productId = item?.product?.importMeta?.externalId;
      if (!userId || !priceId || !productId) return;
      await db.from("subscriptions").upsert({ user_id: userId, paddle_subscription_id: d.id, paddle_customer_id: d.customerId, product_id: productId, price_id: priceId, status: d.status,
        current_period_start: d.currentBillingPeriod?.startsAt, current_period_end: d.currentBillingPeriod?.endsAt, environment: env, updated_at: new Date().toISOString() }, { onConflict: "paddle_subscription_id" });
      return;
    }
    case EventName.SubscriptionUpdated:
      await db.from("subscriptions").update({ status: d.status, current_period_start: d.currentBillingPeriod?.startsAt, current_period_end: d.currentBillingPeriod?.endsAt,
        cancel_at_period_end: d.scheduledChange?.action === "cancel", updated_at: new Date().toISOString() }).eq("paddle_subscription_id", d.id).eq("environment", env);
      return;
    case EventName.TransactionPaymentFailed:
      await db.from("abuse_flags").insert({ kind: "payment_failed", detail: `${env}:${String(d.id).slice(0, 40)}` });
      return;
    case EventName.SubscriptionCanceled:
      await db.from("subscriptions").update({ status: "canceled", updated_at: new Date().toISOString() }).eq("paddle_subscription_id", d.id).eq("environment", env);
      return;
    case EventName.TransactionCompleted: {
      const userId = d.customData?.userId; if (!userId) return;
      const items = (d.items ?? []).map((i: any) => ({ priceId: i.price?.importMeta?.externalId, quantity: i.quantity }));
      const credits = creditsForItems(items);
      if (credits <= 0) return;
      const g = grantFor(env, { id: d.id, subscriptionId: d.subscriptionId, periodStart: d.billingPeriod?.startsAt, periodEnd: d.billingPeriod?.endsAt }, items.map((i: any) => i.priceId ?? ""));
      const key = g.key;
      const teamId = d.customData?.teamId;
      if (teamId) await db.rpc("org_purchase", { _team: teamId, _actor: userId, _amount: credits, _key: key });
      else await db.rpc("grant_credits_src", { _user: userId, _amount: credits, _reason: "purchase", _note: `${env === "sandbox" ? "test" : "live"} ${g.source === "subscription" ? "plan credits" : "purchase"}`, _key: key, _source: g.source, _expires: g.expiresAt as string });
      return;
    }
  }
}

export const Route = createFileRoute("/api/public/payments/webhook")({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const env = (new URL(request.url).searchParams.get("env") === "live" ? "live" : "sandbox") as Env;
    try { await handle(request, env); return Response.json({ received: true }); }
    catch (e) { console.error("payments webhook error:", e instanceof Error ? e.message : "unknown"); return new Response("Webhook error", { status: 400 }); }
  } } },
});
