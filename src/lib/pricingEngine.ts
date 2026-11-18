// Single source of truth for per-file credit pricing (web, API, extension, estimates).
export type PricingRules = {
  video_unit_seconds: number;
  video_multipliers: Record<string, number>; // max height -> credits per unit
  video_max_height: number;
  video_surcharge_enabled: boolean;
  video_surcharge_mb: number;
  image_tiers_mp: number[]; // ascending thresholds
  image_tier_credits: number[]; // length = tiers + 1
  image_surcharge_enabled: boolean;
  image_surcharge_mb: number;
  max_aspect_ratio: number;
  welcome_credits: number;
};

export const DEFAULT_PRICING: PricingRules = {
  video_unit_seconds: 10,
  video_multipliers: { "480": 1, "720": 1, "1080": 2 },
  video_max_height: 1080,
  video_surcharge_enabled: false,
  video_surcharge_mb: 15,
  image_tiers_mp: [2, 8],
  image_tier_credits: [1, 2, 3],
  image_surcharge_enabled: false,
  image_surcharge_mb: 5,
  max_aspect_ratio: 4,
  welcome_credits: 10,
};

export type MediaInfo =
  | { kind: "video"; width: number; height: number; seconds: number; bytes: number }
  | { kind: "image"; width: number; height: number; bytes: number };

export type Quote = { ok: true; credits: number; detail: string } | { ok: false; error: "UNSUPPORTED_RESOLUTION" | "EXTREME_ASPECT" | "BAD_MEDIA"; detail: string };

const MB = 1024 * 1024;

/** Resolution class uses the shorter side, so portrait 1080x1920 counts as 1080p. */
export function videoMultiplier(rules: PricingRules, width: number, height: number): number | null {
  const p = Math.min(width, height);
  const tiers = Object.keys(rules.video_multipliers).map(Number).sort((a, b) => a - b);
  for (const t of tiers) if (p <= t && t <= rules.video_max_height) return rules.video_multipliers[String(t)];
  return null;
}

export function quote(rules: PricingRules, m: MediaInfo): Quote {
  if (!(m.width > 0 && m.height > 0)) return { ok: false, error: "BAD_MEDIA", detail: "Could not read dimensions" };
  if (Math.max(m.width, m.height) / Math.min(m.width, m.height) > rules.max_aspect_ratio)
    return { ok: false, error: "EXTREME_ASPECT", detail: `Aspect ratio over ${rules.max_aspect_ratio}:1 is not supported` };
  if (m.kind === "video") {
    const mult = videoMultiplier(rules, m.width, m.height);
    if (mult == null) return { ok: false, error: "UNSUPPORTED_RESOLUTION", detail: `Videos above ${rules.video_max_height}p are not supported yet` };
    const units = Math.max(1, Math.ceil(Math.max(0, m.seconds) / rules.video_unit_seconds));
    const sur = rules.video_surcharge_enabled && m.bytes > rules.video_surcharge_mb * MB ? 1 : 0;
    return { ok: true, credits: units * mult + sur, detail: `${units} × ${mult}${sur ? " + 1" : ""}` };
  }
  const mp = (m.width * m.height) / 1_000_000;
  let i = 0;
  while (i < rules.image_tiers_mp.length && mp > rules.image_tiers_mp[i]) i++;
  const base = rules.image_tier_credits[Math.min(i, rules.image_tier_credits.length - 1)];
  const sur = rules.image_surcharge_enabled && m.bytes > rules.image_surcharge_mb * MB ? 1 : 0;
  return { ok: true, credits: base + sur, detail: `${mp.toFixed(1)} MP${sur ? " + 1" : ""}` };
}

export function aspectLabel(w: number, h: number): string {
  const g = (a: number, b: number): number => (b ? g(b, a % b) : a);
  const d = g(w, h) || 1;
  const a = w / d, b = h / d;
  return a <= 32 && b <= 32 ? `${a}:${b}` : `${(w / h).toFixed(2)}:1`;
}
