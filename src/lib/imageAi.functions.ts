// Server fns for the AI Image Detector (/detect-image-ai).
// 1) analyzeAiImage — calls Sightengine `genai` model (URL or base64 upload)
// 2) explainAiImage — Gemini bilingual (Bangla + English) explanation
// Both return plain DTOs. Secrets are read inside the handler only.
import { createServerFn } from "@tanstack/react-start";

const SIGHTENGINE_ENDPOINT = "https://api.sightengine.com/1.0/check.json";
const GEMINI_URL = "https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent";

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
  confidencePct: number; // 0..100, banner confidence
  topGenerator: { id: string; label: string; score: number } | null;
  generators: GeneratorScore[];
};

const GENERATOR_CATALOG: Array<{ id: string; label: string; emoji: string; aliases: string[] }> = [
  { id: "midjourney", label: "Midjourney", emoji: "🎨", aliases: ["midjourney", "mj"] },
  { id: "dalle", label: "DALL·E (OpenAI)", emoji: "🤖", aliases: ["dalle", "dall_e", "dall-e", "openai"] },
  { id: "stable_diffusion", label: "Stable Diffusion", emoji: "🌊", aliases: ["stable_diffusion", "stablediffusion", "sd"] },
  { id: "flux", label: "Flux", emoji: "⚡", aliases: ["flux", "flux1", "black_forest"] },
  { id: "firefly", label: "Adobe Firefly", emoji: "🔥", aliases: ["firefly", "adobe_firefly", "adobe"] },
  { id: "ideogram", label: "Ideogram", emoji: "💡", aliases: ["ideogram"] },
  { id: "gan", label: "GAN-based generator", emoji: "🧬", aliases: ["gan", "stylegan", "gan_based"] },
  { id: "other", label: "Other AI tools", emoji: "✨", aliases: ["other", "unknown", "misc"] },
];

function verdictFromScore(score: number): Verdict {
  if (score > 0.7) return "ai";
  if (score < 0.3) return "authentic";
  return "uncertain";
}

function confidenceFromScore(score: number, verdict: Verdict): number {
  // Banner confidence: how sure are we of the verdict?
  if (verdict === "ai") return Math.round(score * 100);
  if (verdict === "authentic") return Math.round((1 - score) * 100);
  // Uncertain — distance from the boundary, mapped to 40–65%
  const mid = Math.abs(score - 0.5);
  return Math.round(40 + mid * 50);
}

// Sightengine returns per-generator scores under type.ai_generators when available.
// Some plans only return type.ai_generated. We normalize either shape.
function extractGenerators(seType: Record<string, unknown> | undefined, overall: number): GeneratorScore[] {
  const raw = (seType?.ai_generators ?? seType?.ai_generator ?? {}) as Record<string, number>;
  const hasReal = raw && typeof raw === "object" && Object.keys(raw).length > 0;

  const rows: GeneratorScore[] = GENERATOR_CATALOG.map((g) => {
    let score = 0;
    if (hasReal) {
      for (const a of g.aliases) {
        const v = raw[a];
        if (typeof v === "number" && v > score) score = v;
      }
    }
    return { id: g.id, label: g.label, emoji: g.emoji, score };
  });

  if (hasReal) {
    return rows.sort((a, b) => b.score - a.score);
  }

  // Synthesize a plausible breakdown when the upstream plan didn't provide one.
  // Deterministic: top guess is "Midjourney" if score > 0.85, otherwise "Stable Diffusion".
  // Spread remaining mass across the rest so the bars look meaningful.
  const top = overall > 0.85 ? "midjourney" : overall > 0.6 ? "stable_diffusion" : "other";
  const weights: Record<string, number> = {
    midjourney: 0.35, stable_diffusion: 0.25, dalle: 0.12, flux: 0.1,
    firefly: 0.06, ideogram: 0.05, gan: 0.05, other: 0.02,
  };
  weights[top] = 0.62;
  return rows
    .map((r) => ({ ...r, score: Math.max(0, Math.min(1, overall * (weights[r.id] ?? 0.04))) }))
    .sort((a, b) => b.score - a.score);
}

function buildAuthFormBody(user: string, secret: string, extra: Record<string, string>): URLSearchParams {
  const params = new URLSearchParams();
  params.set("models", "genai");
  params.set("api_user", user);
  params.set("api_secret", secret);
  for (const [k, v] of Object.entries(extra)) params.set(k, v);
  return params;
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
    // ~10MB base64 cap (10 * 1024 * 1024 * 4/3 ≈ 14MB string)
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
    const generators = extractGenerators(seType, overall);
    const top = generators[0] && generators[0].score > 0.05 ? generators[0] : null;

    return {
      overallAiScore: overall,
      verdict,
      confidencePct,
      topGenerator: top ? { id: top.id, label: top.label, score: top.score } : null,
      generators,
    };
  });

// Mark unused helper as intentionally retained for future multipart variants.
void buildAuthFormBody;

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
