// Server-side authoritative quote for an upload. Used by web, API and extension paths.
import { quote, DEFAULT_PRICING, type PricingRules, type Quote } from "./pricingEngine";
import { probeMedia } from "./mediaProbe";
import { WEB_MAX_SECONDS } from "./apiLimits";

export async function getPricing(): Promise<PricingRules> {
  const { getSetting } = await import("./credits.server");
  return getSetting<PricingRules>("pricing_rules", DEFAULT_PRICING);
}

const num = (v: FormDataEntryValue | null) => { const n = Number(v ?? NaN); return Number.isFinite(n) && n > 0 ? n : 0; };

/**
 * Videos: dimensions and duration come from the file's own headers. If a
 * WebM has no duration header, the browser-reported duration is used, capped
 * at the upload limit. Images arrive as a converted clip, so the original
 * image's dimensions are taken from the form (bounded to 1–3 credits).
 */
export async function quoteUpload(file: File, form: FormData | null, rules?: PricingRules): Promise<Quote & { media?: { kind: "video" | "image"; width: number; height: number; seconds?: number } }> {
  const r = rules ?? (await getPricing());
  const head = new Uint8Array(await file.slice(0, Math.min(file.size, 4 * 1024 * 1024)).arrayBuffer());
  let p = probeMedia(head);
  // MP4/MOV files can place their metadata after the media data (moov-at-end).
  // If the header window cannot find dimensions, inspect the bounded full upload.
  if ((!p || p.seconds === undefined) && file.size > head.length) {
    p = probeMedia(new Uint8Array(await file.arrayBuffer())) ?? p;
  }
  if (form?.get("media_kind") === "image") {
    const w = num(form.get("image_width")), h = num(form.get("image_height")), bytes = num(form.get("image_bytes")) || file.size;
    const q = quote(r, { kind: "image", width: w || p?.width || 0, height: h || p?.height || 0, bytes });
    return { ...q, media: { kind: "image", width: w || p?.width || 0, height: h || p?.height || 0 } };
  }
  const width = p?.width || num(form?.get("video_width") ?? null);
  const height = p?.height || num(form?.get("video_height") ?? null);
  const seconds = Math.min(WEB_MAX_SECONDS, p?.seconds ?? (num(form?.get("video_seconds") ?? null) || WEB_MAX_SECONDS));
  const q = quote(r, { kind: "video", width, height, seconds, bytes: file.size });
  return { ...q, media: { kind: "video", width, height, seconds } };
}

export async function isSuspended(userId: string): Promise<boolean> {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data } = await supabaseAdmin.from("account_flags").select("suspended_at").eq("user_id", userId).maybeSingle();
  return !!data?.suspended_at;
}
