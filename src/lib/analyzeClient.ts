// Browser helper for the Analyze page: validation + POST /api/analyze-image.
import type { Report } from "./report";
import { WEB_MAX_BYTES, WEB_MAX_SECONDS, UPLOAD_LIMIT_MESSAGE, TYPE_MESSAGE } from "./apiLimits";

export const ACCEPT = "video/mp4,video/quicktime,video/webm,.mp4,.mov,.webm,image/jpeg,image/png,image/webp";
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
export const IMAGE_MAX_BYTES = 10 * 1024 * 1024;

/** The model accepts video only, so a still image is turned into a 3-second clip in the browser before upload. */
export async function imageToClip(file: File, seconds = 3): Promise<File> {
  const bmp = await createImageBitmap(file);
  const scale = Math.min(1, 960 / Math.max(bmp.width, bmp.height));
  const c = document.createElement("canvas");
  c.width = Math.round(bmp.width * scale / 2) * 2; c.height = Math.round(bmp.height * scale / 2) * 2;
  const ctx = c.getContext("2d");
  if (!ctx) { bmp.close(); throw new Error("Canvas unavailable"); }
  const draw = () => ctx.drawImage(bmp, 0, 0, c.width, c.height);
  draw();
  const stream = c.captureStream(15);
  const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp8") ? "video/webm;codecs=vp8" : "video/webm";
  const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 2_000_000 });
  const chunks: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
  const done = new Promise<void>((r) => (rec.onstop = () => r()));
  rec.start(250);
  const iv = setInterval(draw, 66);
  await new Promise((r) => setTimeout(r, seconds * 1000));
  clearInterval(iv); rec.stop(); await done; bmp.close(); stream.getTracks().forEach((track) => track.stop());
  const base = file.name.replace(/\.[^.]+$/, "") || "image";
  return new File([new Blob(chunks, { type: "video/webm" })], `${base}.webm`, { type: "video/webm" });
}
const TYPES = ["video/mp4", "video/quicktime", "video/webm"];

export type Ledger = { consent_at: string | null; analyzed_at: string; media_deleted_at: string; signed_at: string };

export type AnalyzeResponse = {
  receipt_id: string;
  report: Report;
  explanation_en?: string;
  explanation_bn?: string;
  raw_hf?: unknown;
  delete_token?: string;
  ledger: Ledger;
};

export type ErrorKind = "login" | "price" | "waking" | "rate" | "credits" | "server" | "network" | "timeout" | "invalid" | "cancelled";
export class AnalyzeError extends Error {
  constructor(public kind: ErrorKind, message: string, public credits?: number) { super(message); }
}

export type ValidationError = { en: string; bn: string };

export async function validateVideo(file: File): Promise<ValidationError | null> {
  const ext = file.name.toLowerCase().split(".").pop() ?? "";
  if (!TYPES.includes(file.type) && !["mp4", "mov", "webm"].includes(ext))
    return TYPE_MESSAGE;
  if (file.size > WEB_MAX_BYTES)
    return UPLOAD_LIMIT_MESSAGE;
  const dur = await readDuration(file);
  if (dur !== null && dur > WEB_MAX_SECONDS + 0.5)
    return UPLOAD_LIMIT_MESSAGE;
  return null;
}

function readDuration(file: File): Promise<number | null> {
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = (d: number | null) => { URL.revokeObjectURL(url); resolve(d); };
    v.preload = "metadata";
    v.onloadedmetadata = () => done(Number.isFinite(v.duration) ? v.duration : null);
    v.onerror = () => done(null);
    setTimeout(() => done(null), 5000);
    v.src = url;
  });
}

export type MediaMeta = { kind: "video" | "image"; width: number; height: number; seconds?: number; bytes: number; type: string; name: string };

/** Read original dimensions (and duration for video) in the browser for the estimate. */
export async function readMeta(file: File): Promise<MediaMeta> {
  if (file.type.startsWith("image/")) {
    const bmp = await createImageBitmap(file);
    const m = { kind: "image" as const, width: bmp.width, height: bmp.height, bytes: file.size, type: file.type, name: file.name };
    bmp.close();
    return m;
  }
  return new Promise((resolve) => {
    const v = document.createElement("video");
    const url = URL.createObjectURL(file);
    const done = () => { URL.revokeObjectURL(url); resolve({ kind: "video", width: v.videoWidth, height: v.videoHeight, seconds: Number.isFinite(v.duration) ? v.duration : undefined, bytes: file.size, type: file.type, name: file.name }); };
    v.preload = "metadata"; v.onloadedmetadata = done; v.onerror = done; setTimeout(done, 5000); v.src = url;
  });
}

export async function analyzeVideo(file: File, consentId: string, signal: AbortSignal, opts?: { meta?: MediaMeta; confirmedCost?: number; jobId?: string }): Promise<AnalyzeResponse> {
  const fd = new FormData();
  fd.append("original", file, file.name);
  fd.append("consent_id", consentId);
  const m = opts?.meta;
  if (m?.kind === "image") { fd.append("media_kind", "image"); fd.append("image_width", String(m.width)); fd.append("image_height", String(m.height)); fd.append("image_bytes", String(m.bytes)); }
  else if (m) { fd.append("video_width", String(m.width)); fd.append("video_height", String(m.height)); if (m.seconds) fd.append("video_seconds", String(m.seconds)); }
  if (opts?.confirmedCost !== undefined) fd.append("confirmed_cost", String(opts.confirmedCost));
  if (opts?.jobId) fd.append("job_id", opts.jobId);
  let res: Response;
  try {
    const { supabase } = await import("@/integrations/supabase/client");
    const { data } = await supabase.auth.getSession();
    const headers: Record<string, string> = {};
    if (data.session) headers.Authorization = `Bearer ${data.session.access_token}`;
    res = await fetch("/api/analyze-image", { method: "POST", body: fd, signal, headers });
  } catch (e) {
    if (signal.aborted) throw new AnalyzeError("cancelled", "Cancelled");
    throw new AnalyzeError("network", e instanceof Error ? e.message : "Network error");
  }
  const body = await res.json().catch(() => ({} as Record<string, unknown>));
  if (!res.ok) {
    const msg = String((body as { error?: string }).error ?? `Request failed (${res.status})`);
    const code = (body as { code?: string }).code;
    if (res.status === 401 && code === "LOGIN_REQUIRED") throw new AnalyzeError("login", msg);
    if (res.status === 409 && code === "PRICE_CHANGED") throw new AnalyzeError("price", msg, Number((body as { credits?: number }).credits));
    if (res.status === 422) throw new AnalyzeError("invalid", msg);
    if (res.status === 429) throw new AnalyzeError("rate", msg);
    if (res.status === 402) throw new AnalyzeError("credits", msg);
    if (res.status === 503) throw new AnalyzeError("waking", msg);
    if (res.status === 504) throw new AnalyzeError("timeout", msg);
    if (res.status === 400 || res.status === 413 || res.status === 415) throw new AnalyzeError("invalid", msg);
    throw new AnalyzeError("server", msg);
  }
  const b = body as Record<string, unknown>;
  return {
    receipt_id: String(b.receipt_id),
    report: b.report as Report,
    explanation_en: b.explanation_en as string | undefined,
    explanation_bn: b.explanation_bn as string | undefined,
    raw_hf: b.raw_hf,
    delete_token: b.delete_token as string | undefined,
    ledger: b.ledger as Ledger,
  };
}
