// Shared API rate-limit rules.
export const SANDBOX_KEY = "vfai_test_sandbox_public";
export const LIVE_LIMIT_PER_HOUR = 30;
export const SANDBOX_LIMIT_PER_HOUR = 10;

export function limitFor(isSandbox: boolean): number {
  return isSandbox ? SANDBOX_LIMIT_PER_HOUR : LIVE_LIMIT_PER_HOUR;
}

export function isOverLimit(usedInLastHour: number, isSandbox: boolean): boolean {
  return usedInLastHour >= limitFor(isSandbox);
}
