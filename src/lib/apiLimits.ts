// Shared rate-limit rules (docs and enforcement read from here).
export const SANDBOX_KEY = "vfai_test_sandbox_public";
export const LIVE_LIMIT_PER_HOUR = 30;
export const SANDBOX_LIMIT_PER_HOUR = 10;
/** Public web analyses per visitor (IP hash) per hour. */
export const WEB_LIMIT_PER_HOUR = 5;
/** Upload limits for the public Analyze page. */
export const WEB_MAX_BYTES = 25 * 1024 * 1024;
export const WEB_MAX_SECONDS = 30;

export function limitFor(isSandbox: boolean): number {
  return isSandbox ? SANDBOX_LIMIT_PER_HOUR : LIVE_LIMIT_PER_HOUR;
}

export function isOverLimit(usedInLastHour: number, isSandbox: boolean): boolean {
  return usedInLastHour >= limitFor(isSandbox);
}

export function isOverWebLimit(usedInLastHour: number): boolean {
  return usedInLastHour >= WEB_LIMIT_PER_HOUR;
}
