// Pure billing rules shared by UI, webhook and tests.
export const PLAN_PRICE_ID = "pilot_monthly"; // legacy, kept for existing buyers
export const PACK_PRICE_ID = "credits_100_once"; // legacy, kept for existing buyers
export const PLUS_PRICE_ID = "plus_monthly";
export const PRO_PRICE_ID = "pro_monthly";
export const PACKS = [
  { priceId: "credits_50_once", credits: 50, bdt: 199, usd: 1.63 },
  { priceId: "credits_150_once", credits: 150, bdt: 499, usd: 4.09 },
  { priceId: "credits_350_once", credits: 350, bdt: 999, usd: 8.19 },
] as const;
export const PLANS = [
  { priceId: PLUS_PRICE_ID, credits: 100, bdt: 299, usd: 2.45 },
  { priceId: PRO_PRICE_ID, credits: 450, bdt: 999, usd: 8.19 },
] as const;
/** Approximate rate used to derive USD charge amounts from Taka display prices. */
export const BDT_PER_USD = 122;

/** Credits added per unit of each price. */
export const CREDITS_PER_PRICE: Record<string, number> = {
  [PLAN_PRICE_ID]: 100, [PACK_PRICE_ID]: 100,
  ...Object.fromEntries(PLANS.map((p) => [p.priceId, p.credits])),
  ...Object.fromEntries(PACKS.map((p) => [p.priceId, p.credits])),
};
export const SUBSCRIPTION_PRICES = new Set<string>([PLAN_PRICE_ID, PLUS_PRICE_ID, PRO_PRICE_ID]);
export const DISPLAY_PRICE: Record<string, string> = { [PLAN_PRICE_ID]: "$9 / month", [PACK_PRICE_ID]: "$5" };
export const REFUND_DAYS = 30;

/** Credits granted for a completed transaction's line items; unknown prices grant nothing. */
export function creditsForItems(items: { priceId?: string | null; quantity?: number | null }[]): number {
  return items.reduce((n, i) => n + (CREDITS_PER_PRICE[i.priceId ?? ""] ?? 0) * Math.max(1, i.quantity ?? 1), 0);
}

/**
 * Ledger idempotency key + source for a completed transaction. Subscription
 * renewals are keyed by subscription and period start, so a period is granted once
 * even if Paddle sends the event twice.
 */
export function grantFor(env: string, txn: { id: string; subscriptionId?: string | null; periodStart?: string | null; periodEnd?: string | null }, priceIds: string[]) {
  const subPrice = priceIds.find((p) => SUBSCRIPTION_PRICES.has(p));
  return txn.subscriptionId && subPrice
    ? { key: `paddle:${env}:sub:${txn.subscriptionId}:${txn.periodStart ?? txn.id}:${subPrice}`, source: "subscription" as const, expiresAt: txn.periodEnd ?? null }
    : { key: `paddle:${env}:${txn.id}`, source: "purchased" as const, expiresAt: null };
}

export function planName(priceId: string | null | undefined): "Free" | "Plus" | "Pro" | "Pilot" {
  return priceId === PRO_PRICE_ID ? "Pro" : priceId === PLUS_PRICE_ID ? "Plus" : priceId === PLAN_PRICE_ID ? "Pilot" : "Free";
}

export type TeamRole = "owner" | "admin" | "member";
/** Only owners and admins can grant credits or invite. */
export function canManageTeam(role: TeamRole | null | undefined): boolean { return role === "owner" || role === "admin"; }
