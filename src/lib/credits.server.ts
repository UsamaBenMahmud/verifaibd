// Server-only: settings, credit metering and webhook delivery.
import { DEFAULT_RULES, DEFAULT_REFERRAL, isLowBalance, webhookBackoffMs, WEBHOOK_MAX_ATTEMPTS, referralAllowed, type CreditRules, type ReferralRules } from "./credits";

async function admin() { return (await import("@/integrations/supabase/client.server")).supabaseAdmin; }

export async function getSetting<T>(key: string, fallback: T): Promise<T> {
  const db = await admin();
  const { data } = await db.from("app_settings").select("value").eq("key", key).maybeSingle();
  return { ...fallback, ...((data?.value as object) ?? {}) } as T;
}
export const getRules = () => getSetting<CreditRules>("credit_rules", DEFAULT_RULES);
export const getReferralRules = () => getSetting<ReferralRules>("referral", DEFAULT_REFERRAL);

export async function rpcCaller() {
  const db = await admin();
  return async (fn: string, args: Record<string, unknown>) => {
    const { data, error } = await (db.rpc as any)(fn, args);
    return { data, error };
  };
}

async function hmacHex(secret: string, body: string) {
  const k = await crypto.subtle.importKey("raw", new TextEncoder().encode(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  const s = new Uint8Array(await crypto.subtle.sign("HMAC", k, new TextEncoder().encode(body)));
  return [...s].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export async function enqueueEvent(userId: string, event: "analysis.completed" | "credits.low", data: Record<string, unknown>) {
  const db = await admin();
  const { data: hooks } = await db.from("webhooks").select("id,events").eq("user_id", userId).eq("active", true);
  const targets = (hooks ?? []).filter((h) => h.events.includes(event));
  if (!targets.length) return;
  const payload = JSON.stringify({ event, created_at: new Date().toISOString(), data });
  await db.from("webhook_deliveries").insert(targets.map((h) => ({ webhook_id: h.id, event, payload })));
  await deliverDue(20);
}

/** Try every due delivery once; failures are rescheduled with backoff. */
export async function deliverDue(limit = 50) {
  const db = await admin();
  const { data: due } = await db.from("webhook_deliveries").select("id,payload,attempts,webhook_id,webhooks(url,secret)")
    .eq("status", "pending").lte("next_attempt_at", new Date().toISOString()).limit(limit);
  let sent = 0;
  for (const d of due ?? []) {
    const hook = (d as any).webhooks as { url: string; secret: string } | null;
    if (!hook) continue;
    const attempts = d.attempts + 1;
    let code = 0;
    try {
      const ts = Math.floor(Date.now() / 1000).toString();
      const sig = await hmacHex(hook.secret, `${ts}.${d.payload}`);
      const r = await fetch(hook.url, { method: "POST", headers: { "Content-Type": "application/json", "X-VerifAI-Timestamp": ts, "X-VerifAI-Signature": `sha256=${sig}` }, body: d.payload, signal: AbortSignal.timeout(8000) });
      code = r.status;
    } catch { code = 0; }
    const ok = code >= 200 && code < 300;
    await db.from("webhook_deliveries").update({
      attempts, last_status_code: code || null,
      status: ok ? "delivered" : attempts >= WEBHOOK_MAX_ATTEMPTS ? "failed" : "pending",
      next_attempt_at: new Date(Date.now() + webhookBackoffMs(attempts)).toISOString(),
    }).eq("id", d.id);
    if (ok) sent++;
  }
  return { tried: due?.length ?? 0, sent };
}

export async function afterAnalysis(userId: string, receiptId: string, verdict: string, score: number, remaining: number) {
  const db = await admin();
  await enqueueEvent(userId, "analysis.completed", { receipt_id: receiptId, verdict, score, credits_remaining: remaining });
  const rules = await getRules();
  if (isLowBalance(remaining, rules)) await enqueueEvent(userId, "credits.low", { credits_remaining: remaining });
  // Referral reward: first completed analysis by a referred, email-verified user.
  const { data: ref } = await db.from("referrals").select("id,referrer_id").eq("referred_id", userId).is("rewarded_at", null).maybeSingle();
  if (!ref) return;
  const { data: u } = await db.auth.admin.getUserById(userId);
  if (!u.user?.email_confirmed_at) return;
  const rr = await getReferralRules();
  const { count } = await db.from("referrals").select("id", { count: "exact", head: true }).eq("referrer_id", ref.referrer_id).not("rewarded_at", "is", null);
  if (!referralAllowed(count ?? 0, rr)) { await db.from("abuse_flags").insert({ kind: "referral_cap", detail: "cap reached" }); return; }
  const rpc = await rpcCaller();
  await rpc("grant_credits", { _user: ref.referrer_id, _amount: rr.bonus, _reason: "grant", _note: "referral bonus", _key: `ref:${ref.id}:referrer` });
  await rpc("grant_credits", { _user: userId, _amount: rr.bonus, _reason: "grant", _note: "referral bonus", _key: `ref:${ref.id}:referred` });
  await db.from("referrals").update({ rewarded_at: new Date().toISOString() }).eq("id", ref.id);
}

/** Admins test with unlimited credits (checked in the database). */
export async function isUnlimited(userId: string): Promise<boolean> {
  const db = await admin();
  const { data } = await (db.rpc as any)("is_admin", { _user_id: userId });
  return data === true;
}
