// Shared rate-limit and upload rules (docs and enforcement read from here).
export const LIVE_LIMIT_PER_HOUR = 30;
export const SANDBOX_LIMIT_PER_HOUR = 10;
/** Sandbox keys are issued per visitor and expire after this many minutes. */
export const SANDBOX_KEY_TTL_MINUTES = 60;
/** Sandbox keys one visitor (IP hash) may create per hour. */
export const SANDBOX_KEYS_PER_HOUR = 3;
/** Public web analyses per visitor (IP hash) per hour. */
export const WEB_LIMIT_PER_HOUR = 5;
/** Upload limits — the same for the Analyze page and the developer API. */
export const WEB_MAX_BYTES = 25 * 1024 * 1024;
export const API_MAX_BYTES = WEB_MAX_BYTES;
export const WEB_MAX_SECONDS = 30;
export const MAX_MB = WEB_MAX_BYTES / (1024 * 1024);
export const ALLOWED_VIDEO_TYPE = /^video\/(mp4|quicktime|webm)$/;

export const UPLOAD_LIMIT_MESSAGE = {
  en: `Video too large. The limit is ${MAX_MB} MB and ${WEB_MAX_SECONDS} seconds (MP4, MOV or WebM).`,
  bn: `ভিডিওটি খুব বড়। সীমা ${MAX_MB} MB ও ${WEB_MAX_SECONDS} সেকেন্ড (MP4, MOV বা WebM)।`,
};
export const TYPE_MESSAGE = {
  en: "Only MP4, MOV or WebM videos are accepted.",
  bn: "শুধু MP4, MOV বা WebM ভিডিও গ্রহণযোগ্য।",
};

export function limitFor(isSandbox: boolean): number {
  return isSandbox ? SANDBOX_LIMIT_PER_HOUR : LIVE_LIMIT_PER_HOUR;
}

export function isOverLimit(usedInLastHour: number, isSandbox: boolean): boolean {
  return usedInLastHour >= limitFor(isSandbox);
}

export function isOverWebLimit(usedInLastHour: number): boolean {
  return usedInLastHour >= WEB_LIMIT_PER_HOUR;
}

export function isSandboxKeyExpired(expiresAt: string | Date, now: Date = new Date()): boolean {
  return new Date(expiresAt).getTime() <= now.getTime();
}

/** Signed-receipt verdict label for a fake probability (40–60% is Uncertain). */
export function receiptVerdict(fake: number): "LIKELY_FAKE" | "LIKELY_REAL" | "UNCERTAIN" {
  if (fake >= 0.6) return "LIKELY_FAKE";
  if (fake <= 0.4) return "LIKELY_REAL";
  return "UNCERTAIN";
}
