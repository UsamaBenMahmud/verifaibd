// Pure billing rules shared by UI, webhook and tests.
export const PLAN_PRICE_ID = "pilot_monthly";
export const PACK_PRICE_ID = "credits_100_once";
/** Credits added per unit of each price. */
export const CREDITS_PER_PRICE: Record<string, number> = { [PLAN_PRICE_ID]: 100, [PACK_PRICE_ID]: 100 };
export const DISPLAY_PRICE: Record<string, string> = { [PLAN_PRICE_ID]: "$9 / month", [PACK_PRICE_ID]: "$5" };
export const REFUND_DAYS = 30;

/** Credits granted for a completed transaction's line items; unknown prices grant nothing. */
export function creditsForItems(items: { priceId?: string | null; quantity?: number | null }[]): number {
  return items.reduce((n, i) => n + (CREDITS_PER_PRICE[i.priceId ?? ""] ?? 0) * Math.max(1, i.quantity ?? 1), 0);
}

export type TeamRole = "owner" | "admin" | "member";
/** Only owners and admins can grant credits or invite. */
export function canManageTeam(role: TeamRole | null | undefined): boolean { return role === "owner" || role === "admin"; }
