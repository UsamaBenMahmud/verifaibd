// Normalizes whatever the Hugging Face Space returns into the report shape.
// Rule: only fields actually present in the Space output are set; nothing is invented.

export type Verdict = "fake" | "real" | "uncertain";

export type FrameScore = { t: number; p_fake: number; thumb?: string };

export type Report = {
  verdict: Verdict;
  score: number; // fake probability 0..1
  model_version: string;
  processing_ms?: number; // measured by our server around the Space call
  frames_analyzed?: number;
  duration_s?: number;
  fps?: number;
  resolution?: string;
  frame_scores?: FrameScore[];
  signals?: { visual?: number; temporal?: number; audio?: number };
  space_verdict_text?: string; // the verdict string exactly as the Space printed it
  audio_used?: boolean; // whether the Space says it used the audio branch
  space_note?: string; // free-text note returned by the Space
};

// Probabilities inside this band are reported as "uncertain" instead of real/fake.
export const UNCERTAIN_LOW = 0.4;
export const UNCERTAIN_HIGH = 0.6;

export function verdictFor(pFake: number): Verdict {
  if (pFake >= UNCERTAIN_HIGH) return "fake";
  if (pFake <= UNCERTAIN_LOW) return "real";
  return "uncertain";
}

const num = (v: unknown): number | undefined => {
  const n = typeof v === "string" ? parseFloat(v) : typeof v === "number" ? v : NaN;
  return Number.isFinite(n) ? n : undefined;
};
const prob = (v: unknown) => {
  const n = num(v);
  return n === undefined ? undefined : Math.max(0, Math.min(1, n > 1 && n <= 100 ? n / 100 : n));
};

/** Returns the fake probability and any optional fields the Space provided. */
export function normalizeSpaceOutput(raw: unknown, modelVersion: string): Report | null {
  let item: unknown = raw;
  if (item && typeof item === "object" && Array.isArray((item as { data?: unknown[] }).data)) item = (item as { data: unknown[] }).data[0];
  if (typeof item === "string") {
    const s = item.trim();
    if (s.startsWith("{")) {
      try { item = JSON.parse(s); } catch { /* keep string */ }
    }
  }

  if (typeof item === "string") {
    const text = item;
    const fakeM = text.match(/fake\s*prob(?:ability)?\s*[:=]\s*([0-9]*\.?[0-9]+)\s*(%?)/i);
    const realM = text.match(/real\s*prob(?:ability)?\s*[:=]\s*([0-9]*\.?[0-9]+)\s*(%?)/i);
    let p: number | undefined;
    if (fakeM) p = prob(fakeM[2] ? Number(fakeM[1]) / 100 : fakeM[1]);
    else if (realM) {
      const r = prob(realM[2] ? Number(realM[1]) / 100 : realM[1]);
      if (r !== undefined) p = 1 - r;
    }
    if (p === undefined) return null;
    const out: Report = { verdict: verdictFor(p), score: round4(p), model_version: modelVersion };
    const frames = text.match(/frames?(?:\s*analy[sz]ed)?\s*[:=]\s*(\d+)/i);
    if (frames) out.frames_analyzed = parseInt(frames[1], 10);
    const res = text.match(/resolution\s*[:=]\s*(\d+\s*x\s*\d+)/i);
    if (res) out.resolution = res[1].replace(/\s/g, "");
    const dur = text.match(/duration(?:_s)?\s*[:=]\s*([0-9.]+)/i);
    if (dur) out.duration_s = Number(dur[1]);
    const fps = text.match(/fps\s*[:=]\s*([0-9.]+)/i);
    if (fps) out.fps = Number(fps[1]);
    const verdictLine = text.match(/result\s*[:=]\s*([A-Za-z]+)/i);
    if (verdictLine) out.space_verdict_text = verdictLine[1].toUpperCase();
    return out;
  }

  if (item && typeof item === "object") {
    const o = item as Record<string, unknown>;
    let p = prob(o.score ?? o.p_fake ?? o.fake_probability ?? o.fake);
    if (p === undefined && Array.isArray(o.confidences)) {
      for (const c of o.confidences as Array<{ label?: string; confidence?: number }>) {
        const lab = String(c?.label ?? "").toLowerCase();
        if (lab.includes("fake")) p = prob(c.confidence);
        else if (lab.includes("real") && p === undefined) { const r = prob(c.confidence); if (r !== undefined) p = 1 - r; }
      }
    }
    if (p === undefined) return null;
    const out: Report = { verdict: verdictFor(p), score: round4(p), model_version: typeof o.model_version === "string" ? o.model_version : modelVersion };
    if (typeof o.prediction === "string") out.space_verdict_text = o.prediction.toUpperCase();
    if (typeof o.audio_used === "boolean") out.audio_used = o.audio_used;
    if (typeof o.note === "string" && o.note.trim()) out.space_note = o.note.trim().slice(0, 500);
    const fa = num(o.frames_analyzed ?? o.frames_sampled); if (fa !== undefined) out.frames_analyzed = fa;
    const d = num(o.duration_s); if (d !== undefined) out.duration_s = d;
    const f = num(o.fps); if (f !== undefined) out.fps = f;
    if (typeof o.resolution === "string") out.resolution = o.resolution;
    if (Array.isArray(o.frame_scores)) {
      const fs = (o.frame_scores as Array<Record<string, unknown>>)
        .map((x) => ({ t: num(x.t), p: prob(x.p_fake), thumb: typeof x.thumb === "string" && x.thumb.startsWith("data:image/") ? x.thumb : undefined }))
        .filter((x) => x.t !== undefined && x.p !== undefined)
        .map((x) => ({ t: x.t!, p_fake: x.p!, ...(x.thumb ? { thumb: x.thumb } : {}) }));
      if (fs.length) out.frame_scores = fs.slice(0, 500);
    }
    if (o.signals && typeof o.signals === "object") {
      const s = o.signals as Record<string, unknown>;
      const sig: Report["signals"] = {};
      for (const k of ["visual", "temporal", "audio"] as const) { const v = prob(s[k]); if (v !== undefined) sig[k] = v; }
      if (Object.keys(sig).length) out.signals = sig;
    }
    return out;
  }
  return null;
}

const round4 = (n: number) => Math.round(n * 10000) / 10000;
