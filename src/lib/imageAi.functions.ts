// Server fns for the AI Image Detector (/detect-image-ai).
// 1) analyzeAiImage — calls Sightengine `genai` model (URL or base64 upload)
// 2) explainAiImage — Gemini bilingual (Bangla + English) explanation
// Both return plain DTOs. Secrets are read inside the handler only.
import { createServerFn } from "@tanstack/react-start";

const SIGHTENGINE_ENDPOINT = "https://api.sightengine.com/1.0/check.json";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent";

export type Verdict = "ai" | "authentic" | "uncertain";

export type GeneratorScore = {
  id: string;
  label: string;
  emoji: string;
  score: number; // 0..1
};

export type ImageAnalysis = {
  overallAiScore: number; // 0..1
  verdict: Verdict;
  confidencePct: number; // 0..100, banner confidence (1 decimal of precision)
  topGenerator: { id: string; label: string; score: number } | null;
  generators: GeneratorScore[];
};

// Catalog of generators Sightengine's `genai` model currently returns.
// Keys MUST match the exact JSON keys under `type.ai_generators`.
const GENERATOR_CATALOG: Record<string, { label: string; emoji: string }> = {
  midjourney:     { label: "Midjourney",            emoji: "🎨" },
  dalle:          { label: "DALL·E (OpenAI)",       emoji: "🤖" },
  gpt:            { label: "GPT Image (OpenAI)",    emoji: "💬" },
  stable_diffusion:{ label: "Stable Diffusion",     emoji: "🌊" },
  flux:           { label: "Flux",                  emoji: "⚡" },
  firefly:        { label: "Adobe Firefly",         emoji: "🔥" },
  ideogram:       { label: "Ideogram",              emoji: "💡" },
  imagen:         { label: "Imagen (Google)",       emoji: "🟢" },
  nano_banana:    { label: "Nano Banana (Google)",  emoji: "🍌" },
  kling:          { label: "Kling",                 emoji: "🎬" },
  seedream:       { label: "Seedream (ByteDance)",  emoji: "🌱" },
  qwen:           { label: "Qwen (Alibaba)",        emoji: "🧠" },
  recraft:        { label: "Recraft",               emoji: "✏️" },
  reve:           { label: "Reve",                  emoji: "🌙" },
  higgsfield:     { label: "Higgsfield",            emoji: "🌀" },
  grok_imagine:   { label: "Grok Imagine (xAI)",    emoji: "🛰️" },
  gan:            { label: "GAN / StyleGAN",        emoji: "🧬" },
  z_image:        { label: "Z-image (Alibaba)",     emoji: "💠" },
  wan:            { label: "Wan",                   emoji: "🔷" },
  other:          { label: "Other AI tools",        emoji: "✨" },
};

function humanizeKey(k: string): string {
  return k.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}

function verdictFromScore(score: number): Verdict {
  if (score > 0.7) return "ai";
  if (score < 0.3) return "authentic";
  return "uncertain";
}

function confidenceFromScore(score: number, verdict: Verdict): number {
  // Round to 1 decimal so tiny scores like 0.001 render as 0.1% (not 0%).
  const round1 = (n: number) => Math.round(n * 1000) / 10;
  if (verdict === "ai") return round1(score);
  if (verdict === "authentic") return round1(1 - score);
  const mid = Math.abs(score - 0.5);
  return round1(0.4 + mid * 0.5);
}

// Iterate the real ai_generators object returned by Sightengine. No synthesis.
function extractGenerators(seType: Record<string, unknown> | undefined): GeneratorScore[] {
  const raw = (seType?.ai_generators ?? {}) as Record<string, unknown>;
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return [];
  const rows: GeneratorScore[] = [];
  for (const [key, val] of Object.entries(raw)) {
    if (typeof val !== "number") continue;
    const meta = GENERATOR_CATALOG[key] ?? { label: humanizeKey(key), emoji: "✨" };
    rows.push({ id: key, label: meta.label, emoji: meta.emoji, score: Math.max(0, Math.min(1, val)) });
  }
  return rows.sort((a, b) => b.score - a.score);
}

async function callSightengineUrl(imageUrl: string, user: string, secret: string): Promise<Record<string, unknown>> {
  const qs = new URLSearchParams({ models: "genai", url: imageUrl, api_user: user, api_secret: secret });
  const res = await fetch(`${SIGHTENGINE_ENDPOINT}?${qs.toString()}`, { method: "GET" });
  const txt = await res.text();
  if (!res.ok) throw new Error(`Sightengine ${res.status}: ${txt.slice(0, 300)}`);
  return JSON.parse(txt) as Record<string, unknown>;
}

async function callSightengineBase64(dataUrl: string, filename: string, user: string, secret: string): Promise<Record<string, unknown>> {
  const m = dataUrl.match(/^data:([^;]+);base64,(.+)$/);
  if (!m) throw new Error("Invalid data URL");
  const mime = m[1];
  const b64 = m[2];
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  const blob = new Blob([bytes], { type: mime });
  const fd = new FormData();
  fd.set("models", "genai");
  fd.set("api_user", user);
  fd.set("api_secret", secret);
  fd.set("media", blob, filename || "upload");
  const res = await fetch(SIGHTENGINE_ENDPOINT, { method: "POST", body: fd });
  const txt = await res.text();
  if (!res.ok) throw new Error(`Sightengine ${res.status}: ${txt.slice(0, 300)}`);
  return JSON.parse(txt) as Record<string, unknown>;
}

export const analyzeAiImage = createServerFn({ method: "POST" })
  .inputValidator((d: { kind: "url"; url: string } | { kind: "base64"; dataUrl: string; filename?: string }) => {
    if (!d || (d.kind !== "url" && d.kind !== "base64")) throw new Error("Invalid input");
    if (d.kind === "url") {
      const url = String(d.url ?? "").trim();
      if (!/^https?:\/\//i.test(url)) throw new Error("Please enter a valid image URL (http or https).");
      if (url.length > 2000) throw new Error("URL too long");
      return { kind: "url" as const, url };
    }
    const dataUrl = String(d.dataUrl ?? "");
    if (!dataUrl.startsWith("data:image/")) throw new Error("Only image uploads are supported.");
    if (dataUrl.length > 15 * 1024 * 1024) throw new Error("Image too large (max 10MB).");
    return { kind: "base64" as const, dataUrl, filename: String(d.filename ?? "upload").slice(0, 120) };
  })
  .handler(async ({ data }): Promise<ImageAnalysis> => {
    const user = process.env.SIGHTENGINE_USER;
    const secret = process.env.SIGHTENGINE_SECRET;
    if (!user || !secret) throw new Error("Image analysis is not configured. Missing Sightengine credentials.");

    let raw: Record<string, unknown>;
    if (data.kind === "url") {
      raw = await callSightengineUrl(data.url, user, secret);
    } else {
      raw = await callSightengineBase64(data.dataUrl, data.filename ?? "upload", user, secret);
    }

    const status = String((raw as { status?: string }).status ?? "");
    if (status !== "success") {
      const errMsg = ((raw as { error?: { message?: string } }).error?.message) ?? "Sightengine returned an error.";
      throw new Error(errMsg);
    }

    const seType = (raw as { type?: Record<string, unknown> }).type ?? {};
    const overallRaw = (seType as { ai_generated?: number }).ai_generated;
    const overall = typeof overallRaw === "number" ? Math.max(0, Math.min(1, overallRaw)) : 0;
    const verdict = verdictFromScore(overall);
    const confidencePct = confidenceFromScore(overall, verdict);
    const generators = extractGenerators(seType);
    const top = generators[0] && generators[0].score > 0.05 ? generators[0] : null;

    // Small debug breadcrumb (no PII) so we can verify scores in server logs.
    console.log("[analyzeAiImage]", {
      overall,
      verdict,
      typeKeys: Object.keys(seType),
      topGenerator: top?.id ?? null,
      topScore: top?.score ?? null,
      generatorCount: generators.length,
    });

    return {
      overallAiScore: overall,
      verdict,
      confidencePct,
      topGenerator: top ? { id: top.id, label: top.label, score: top.score } : null,
      generators,
    };
  });

/* -------------------- Gemini bilingual explanation -------------------- */

const EXPLAIN_SYSTEM = `You are VerifAI's AI image forensics explainer. Respond ONLY with valid JSON in this exact shape (no markdown):
{
  "bn": "One Bangla paragraph, max 40 words.",
  "en": "One English paragraph, max 40 words."
}
Rules:
- bn paragraph: explain what the result technically means (which AI signatures were found or were absent). Plain language.
- en paragraph: practical advice for a person in Bangladesh — should they share? report? to whom?
- Be warm, non-alarmist, specific. No emojis.`;

export const explainAiImage = createServerFn({ method: "POST" })
  .inputValidator((d: { overallAiScore: number; topGenerator: string | null; topScore: number; verdict: Verdict }) => ({
    overallAiScore: Math.max(0, Math.min(1, Number(d?.overallAiScore ?? 0))),
    topGenerator: d?.topGenerator ? String(d.topGenerator).slice(0, 60) : null,
    topScore: Math.max(0, Math.min(1, Number(d?.topScore ?? 0))),
    verdict: (d?.verdict === "ai" || d?.verdict === "authentic" || d?.verdict === "uncertain") ? d.verdict : "uncertain",
  }))
  .handler(async ({ data }): Promise<{ bn: string; en: string }> => {
    const key = process.env.GEMINI_API_KEY;
    const prompt = `An image was analyzed. Sightengine AI detection result: overall AI score = ${Math.round(data.overallAiScore * 100)}%, verdict = ${data.verdict}, top generator = ${data.topGenerator ?? "none"} with ${Math.round(data.topScore * 100)}% confidence. Generate the bilingual explanation now.`;

    if (!key) {
      return fallbackExplain(data);
    }

    try {
      const res = await fetch(`${GEMINI_URL}?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: EXPLAIN_SYSTEM }] },
          contents: [{ role: "user", parts: [{ text: prompt }] }],
          generationConfig: { temperature: 0.4, maxOutputTokens: 400, responseMimeType: "application/json" },
        }),
      });
      if (!res.ok) throw new Error(`Gemini ${res.status}`);
      const j = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      const text = j.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error("No JSON");
      const parsed = JSON.parse(match[0]) as { bn?: string; en?: string };
      const bn = String(parsed.bn ?? "").trim();
      const en = String(parsed.en ?? "").trim();
      if (!bn || !en) throw new Error("Empty");
      return { bn, en };
    } catch (err) {
      console.error("[explainAiImage] fallback:", err);
      return fallbackExplain(data);
    }
  });

function fallbackExplain(d: { overallAiScore: number; topGenerator: string | null; verdict: Verdict }): { bn: string; en: string } {
  const pct = Math.round(d.overallAiScore * 100);
  if (d.verdict === "ai") {
    return {
      bn: `ছবিটিতে AI দ্বারা তৈরির স্বাক্ষর পাওয়া গেছে (${pct}%)। ${d.topGenerator ? `সম্ভাব্য জেনারেটর: ${d.topGenerator}।` : ""} পিক্সেল প্যাটার্ন, টেক্সচার এবং বর্ডারে অস্বাভাবিকতা দেখা গেছে।`,
      en: `Do not share this image as a real photograph. If it is being used to spread misinformation in Bangladesh, report it to the Cyber Crime Unit (02-9512382) or call 999, and flag it on the platform where you found it.`,
    };
  }
  if (d.verdict === "authentic") {
    return {
      bn: `কোনো উল্লেখযোগ্য AI স্বাক্ষর পাওয়া যায়নি (AI স্কোর ${pct}%)। ছবিটি সম্ভবত প্রকৃত ক্যামেরা থেকে তোলা বা ম্যানুয়ালি সম্পাদিত।`,
      en: `The image appears authentic but always cross-check with a reverse image search before sharing as news. Authentic photos can still be misleading without proper context — verify the source and date.`,
    };
  }
  return {
    bn: `ফলাফল অস্পষ্ট (AI স্কোর ${pct}%)। ছবিটি AI দিয়ে আংশিকভাবে সম্পাদিত বা উন্নত হতে পারে।`,
    en: `Treat this image cautiously. Run a reverse image search and verify the original source before sharing. If it is being used to mislead, report it to platform moderators.`,
  };
}

/* -------------------- Gemini visual generator estimate --------------------
 * Fallback used ONLY when Sightengine confirms AI generation but returns no
 * per-generator fingerprint (not available on the current API plan).
 * This is a clearly-labelled visual ESTIMATE — never a confirmed attribution.
 */

export type GeneratorEstimate = {
  id: string;
  label: string;
  emoji: string;
  confidence: "high" | "medium" | "low";
  reasonBn: string;
  reasonEn: string;
} | null;

const ESTIMATE_SYSTEM = `You are a forensic image analyst. Look at the image and estimate which AI image generator family most likely produced it, based purely on visual style fingerprints (rendering style, lighting, texture smoothness, typical artifacts, composition habits).
Respond ONLY with valid JSON (no markdown):
{
  "generator": "<one of: midjourney, dalle, gpt, stable_diffusion, flux, firefly, ideogram, imagen, nano_banana, recraft, reve, gan, other, unknown>",
  "confidence": "<high | medium | low>",
  "reason_bn": "One Bangla sentence (max 25 words) describing the visual clues.",
  "reason_en": "One English sentence (max 25 words) describing the visual clues."
}
Rules:
- This is an estimate, never a certainty. If the style is ambiguous, use "unknown" with "low" confidence.
- Never use "high" unless the stylistic fingerprint is very distinctive.
- No emojis in the reasons.`;

async function fetchImageAsBase64(url: string): Promise<{ mime: string; b64: string }> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15_000);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`Could not fetch image (${res.status})`);
    const mime = (res.headers.get("content-type") ?? "image/jpeg").split(";")[0].trim();
    const buf = new Uint8Array(await res.arrayBuffer());
    if (buf.length > 8 * 1024 * 1024) throw new Error("Image too large for estimation");
    let s = "";
    const chunk = 0x8000;
    for (let i = 0; i < buf.length; i += chunk) s += String.fromCharCode(...buf.subarray(i, i + chunk));
    return { mime: mime.startsWith("image/") ? mime : "image/jpeg", b64: btoa(s) };
  } finally {
    clearTimeout(timer);
  }
}

export const estimateGenerator = createServerFn({ method: "POST" })
  .inputValidator((d: { kind: "url"; url: string } | { kind: "base64"; dataUrl: string }) => {
    if (!d || (d.kind !== "url" && d.kind !== "base64")) throw new Error("Invalid input");
    if (d.kind === "url") {
      const url = String(d.url ?? "").trim();
      if (!/^https?:\/\//i.test(url) || url.length > 2000) throw new Error("Invalid image URL");
      return { kind: "url" as const, url };
    }
    const dataUrl = String(d.dataUrl ?? "");
    if (!dataUrl.startsWith("data:image/")) throw new Error("Only image uploads are supported.");
    if (dataUrl.length > 15 * 1024 * 1024) throw new Error("Image too large (max 10MB).");
    return { kind: "base64" as const, dataUrl };
  })
  .handler(async ({ data }): Promise<GeneratorEstimate> => {
    const key = process.env.GEMINI_API_KEY;
    if (!key) return null;

    try {
      let mime: string;
      let b64: string;
      if (data.kind === "url") {
        ({ mime, b64 } = await fetchImageAsBase64(data.url));
      } else {
        const m = data.dataUrl.match(/^data:([^;]+);base64,(.+)$/);
        if (!m) return null;
        mime = m[1];
        b64 = m[2];
      }

      const res = await fetch(`${GEMINI_URL}?key=${key}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: ESTIMATE_SYSTEM }] },
          contents: [{
            role: "user",
            parts: [
              { text: "Estimate which AI generator most likely produced this image. JSON only." },
              { inline_data: { mime_type: mime, data: b64 } },
            ],
          }],
          generationConfig: { temperature: 0.2, maxOutputTokens: 300, responseMimeType: "application/json" },
        }),
      });
      if (!res.ok) throw new Error(`Gemini ${res.status}`);
      const j = (await res.json()) as { candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }> };
      const text = j.candidates?.[0]?.content?.parts?.[0]?.text ?? "";
      const match = text.match(/\{[\s\S]*\}/);
      if (!match) throw new Error("No JSON");
      const parsed = JSON.parse(match[0]) as { generator?: string; confidence?: string; reason_bn?: string; reason_en?: string };

      const id = String(parsed.generator ?? "unknown").toLowerCase();
      const conf = parsed.confidence === "high" || parsed.confidence === "medium" ? parsed.confidence : "low";
      const meta = GENERATOR_CATALOG[id];
      const label = id === "unknown"
        ? "Unknown generator"
        : meta?.label ?? humanizeKey(id);
      const emoji = id === "unknown" ? "❓" : meta?.emoji ?? "✨";

      const estimate: GeneratorEstimate = {
        id,
        label,
        emoji,
        confidence: conf as "high" | "medium" | "low",
        reasonBn: String(parsed.reason_bn ?? "").trim().slice(0, 300),
        reasonEn: String(parsed.reason_en ?? "").trim().slice(0, 300),
      };
      console.log("[estimateGenerator]", { id: estimate.id, confidence: estimate.confidence });
      return estimate;
    } catch (err) {
      console.error("[estimateGenerator] failed:", err);
      return null;
    }
  });
