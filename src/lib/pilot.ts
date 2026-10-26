// Browser-safe shared rules for pilots, impact stats and the embeddable badge.
import { z } from "zod";

export const ORG_TYPES = ["ngo", "newsroom", "university", "government", "company", "other"] as const;

export const pilotSchema = z.object({
  name: z.string().trim().min(1).max(100),
  organization: z.string().trim().min(1).max(150),
  org_type: z.enum(ORG_TYPES),
  use_case: z.string().trim().min(10).max(1000),
  email: z.string().trim().email().max(255),
  consent: z.literal(true),
});
export type PilotInput = z.infer<typeof pilotSchema>;

export const reviewSchema = z.object({
  receipt_id: z.string().uuid(),
  email: z.string().trim().email().max(255).optional().or(z.literal("")),
});

/** Below this many real analyses, numbers are hidden and "Pilot phase" is shown. */
export const IMPACT_MIN_ANALYSES = 20;

export type ImpactStats =
  | { phase: "pilot" }
  | { phase: "live"; total: number; fake: number; real: number; uncertain: number };

export function impactFromCounts(c: { fake: number; real: number; uncertain: number }): ImpactStats {
  const total = c.fake + c.real + c.uncertain;
  if (total < IMPACT_MIN_ANALYSES) return { phase: "pilot" };
  return { phase: "live", total, ...c };
}

export function uptimePercent(checks: { ok: boolean }[]): number | null {
  if (checks.length === 0) return null;
  return Math.round((checks.filter((c) => c.ok).length / checks.length) * 1000) / 10;
}

const BADGE_LABEL = { fake: "Likely Fake", real: "Likely Real", uncertain: "Uncertain" } as const;
const esc = (s: string) => s.replace(/[&<>"']/g, (ch) => `&#${ch.charCodeAt(0)};`);

export function badgeHtml(o: { url: string; verdict: keyof typeof BADGE_LABEL; date: string }): string {
  const d = new Date(o.date).toISOString().slice(0, 10);
  return `<a href="${esc(o.url)}" target="_blank" rel="noopener" style="display:inline-block;font:13px/1.4 system-ui,sans-serif;padding:8px 12px;border:1px solid #7c5cff;border-radius:10px;color:inherit;text-decoration:none">Checked by VerifAI: <b>${BADGE_LABEL[o.verdict]}</b> · ${d}<br><small>Automated estimate, not proof. View receipt →</small></a>`;
}
