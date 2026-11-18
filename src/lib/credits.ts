// Pure credit rules shared by server code, UI and tests.
export type CreditRules = { credits_per_analysis: number; max_seconds: number; free_monthly_grant: number; low_balance_pct: number };
export type ReferralRules = { bonus: number; max_bonuses_per_user: number };
export const DEFAULT_RULES: CreditRules = { credits_per_analysis: 1, max_seconds: 30, free_monthly_grant: 10, low_balance_pct: 20 };
export const DEFAULT_REFERRAL: ReferralRules = { bonus: 5, max_bonuses_per_user: 10 };

/** Credits charged for one analysis (one block per max_seconds). Unknown duration = one block. */
export function analysisCost(rules: CreditRules, seconds?: number | null): number {
  const blocks = seconds && seconds > 0 ? Math.ceil(seconds / rules.max_seconds) : 1;
  return Math.max(1, blocks) * rules.credits_per_analysis;
}

/** True when balance is at or below low_balance_pct of the monthly grant. */
export function isLowBalance(balance: number, rules: CreditRules): boolean {
  return balance <= Math.floor((rules.free_monthly_grant * rules.low_balance_pct) / 100);
}

/** Webhook retry delay: 1, 2, 4, 8, 16 min, then give up after 6 attempts. */
export const WEBHOOK_MAX_ATTEMPTS = 6;
export function webhookBackoffMs(attempts: number): number {
  return 60_000 * 2 ** Math.max(0, attempts - 1);
}

export function referralAllowed(alreadyRewarded: number, r: ReferralRules): boolean {
  return alreadyRewarded < r.max_bonuses_per_user;
}

/** Monthly grant key: one grant per user per calendar month (UTC). */
export function monthlyGrantKey(userId: string, now = new Date()): string {
  return `grant:${userId}:${now.toISOString().slice(0, 7)}`;
}

/** Cost per analysis and gross margin from real processing time. */
export function costPerAnalysis(avgProcessingMs: number, costPerSecond: number): number {
  return (avgProcessingMs / 1000) * costPerSecond;
}
export function grossMarginPct(revenue: number, cost: number): number | null {
  if (revenue <= 0) return null;
  return Math.round(((revenue - cost) / revenue) * 1000) / 10;
}

/**
 * Run work with a credit reservation: reserve, then consume on success or
 * refund on any error. `rpc` is the database caller (injected for tests).
 */
/** Balance shown to admins, who are never charged. */
export const UNLIMITED_BALANCE = 999999;

export async function withCredits<T>(
  rpc: (fn: string, args: Record<string, unknown>) => Promise<{ error: { message: string } | null; data?: unknown }>,
  opts: { userId: string; amount: number; key: string; unlimited?: boolean },
  work: () => Promise<{ value: T; ref: string }>,
): Promise<{ value: T; remaining: number }> {
  // Admin testing: no reservation, no charge.
  if (opts.unlimited) return { value: (await work()).value, remaining: UNLIMITED_BALANCE };
  const r = await rpc("reserve_credits", { _user: opts.userId, _amount: opts.amount, _key: opts.key });
  if (r.error) throw new Error(r.error.message.includes("INSUFFICIENT_CREDITS") ? "INSUFFICIENT_CREDITS" : "CREDIT_ERROR");
  try {
    const { value, ref } = await work();
    await rpc("consume_credits", { _key: opts.key, _ref: ref });
    return { value, remaining: Number(r.data ?? 0) };
  } catch (e) {
    await rpc("refund_credits", { _key: opts.key });
    throw e;
  }
}
