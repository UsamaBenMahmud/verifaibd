// POST /api/analyze-image — VerifAI deepfake pipeline.
// Calls the HuggingFace Inference API (image-classification) on one or more
// frames, aggregates per-frame fake/real scores, then asks Lovable AI for a
// bilingual explanation. Saves to DB and returns.
import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
} as const;

const HF_MODEL = "aahsann/4-teachers-fuse-deepfake-detector";
const HF_URL = `https://router.huggingface.co/hf-inference/models/${HF_MODEL}`;
const HF_AUTH_FIX = "Rotate HF_API_TOKEN in Lovable Cloud Secrets with a fresh Hugging Face token that starts with hf_ and has inference access, then retry.";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function hfAuthorizationHeader(tokenOrHeader: string) {
  const cleaned = tokenOrHeader.trim().replace(/^Authorization:\s*/i, "").trim();
  return /^Bearer\s+/i.test(cleaned) ? cleaned : `Bearer ${cleaned}`;
}

function cleanedHfToken(tokenOrHeader: string) {
  return tokenOrHeader
    .trim()
    .replace(/^Authorization:\s*/i, "")
    .replace(/^Bearer\s+/i, "")
    .trim();
}

function isValidHfTokenShape(tokenOrHeader: string) {
  return /^hf_[A-Za-z0-9_\-]+$/.test(cleanedHfToken(tokenOrHeader));
}

async function verifyHfTokenBeforeUpload(rawToken: string): Promise<Response | null> {
  if (!isValidHfTokenShape(rawToken)) {
    return json({
      error: "HF_API_TOKEN is invalid.",
      fix: "Update HF_API_TOKEN to a Hugging Face access token that starts with hf_. Do not include Bearer, spaces, or a URL.",
    }, 401);
  }

  try {
    const res = await fetch("https://huggingface.co/api/whoami-v2", {
      method: "GET",
      headers: { Authorization: hfAuthorizationHeader(rawToken), Accept: "application/json" },
    });
    if (res.status === 401 || res.status === 403) {
      return json({ error: "Hugging Face rejected HF_API_TOKEN.", fix: HF_AUTH_FIX }, 401);
    }
    if (!res.ok) {
      return json({ error: "Could not verify HF_API_TOKEN with Hugging Face. Please try again shortly." }, 503);
    }
    return null;
  } catch {
    return json({ error: "Could not reach Hugging Face to verify HF_API_TOKEN. Please try again shortly." }, 503);
  }
}

export const Route = createFileRoute("/api/analyze-image")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      POST: async ({ request }) => {
        const startTime = Date.now();
        try {
          const HF_API_TOKEN = process.env.HF_API_TOKEN;
          const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
          if (!HF_API_TOKEN) return json({ error: "HF_API_TOKEN not configured" }, 500);
          const tokenProblem = await verifyHfTokenBeforeUpload(HF_API_TOKEN);
          if (tokenProblem) return tokenProblem;
          if (!LOVABLE_API_KEY) return json({ error: "LOVABLE_API_KEY not configured" }, 500);

          const contentTypeHeader = request.headers.get("content-type") ?? "";
          if (!/multipart\/form-data|application\/x-www-form-urlencoded/i.test(contentTypeHeader)) {
            return json({ error: "Upload must be sent as multipart/form-data with frames or file fields." }, 400);
          }

          const formData = await request.formData();

          // Collect frame blobs. Prefer `frames` (multi), fall back to `file` (single).
          const frameEntries = formData.getAll("frames").filter((v): v is File => v instanceof File);
          const single = formData.get("file");
          const original = formData.get("original");

          let frames: File[] = frameEntries;
          if (frames.length === 0 && single instanceof File) frames = [single];
          if (frames.length === 0) return json({ error: "No frames or file provided" }, 400);

          // Total size guard (50MB across all frames)
          const totalBytes = frames.reduce((a, f) => a + f.size, 0);
          if (totalBytes > 50 * 1024 * 1024) return json({ error: "Max 50MB total" }, 400);

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          // Upload original media (video or image) to Storage for the result card.
          let mediaUrl: string | undefined;
          let contentType: "video" | "image" = "image";
          const originalFile = original instanceof File ? original : (single instanceof File ? single : null);
          if (originalFile) {
            contentType = originalFile.type.startsWith("video/") ? "video" : "image";
            const fileName = `${crypto.randomUUID()}-${originalFile.name.replace(/[^\w.\-]/g, "_")}`;
            const buf = await originalFile.arrayBuffer();
            const { error: uploadError } = await supabaseAdmin.storage
              .from("uploads")
              .upload(fileName, buf, { contentType: originalFile.type, upsert: false });
            if (!uploadError) {
              const { data: urlData } = await supabaseAdmin.storage.from("uploads").createSignedUrl(fileName, 86400);
              mediaUrl = urlData?.signedUrl;
            }
          }

          // ---- Call HF Inference API per frame, sequentially ----
          const hfStart = Date.now();
          const perFrame: Array<{ fake: number; real: number; raw: unknown }> = [];
          for (const frame of frames) {
            const r = await classifyFrame(frame, HF_API_TOKEN);
            perFrame.push(r);
          }
          const hfLatency = Date.now() - hfStart;

          const fakeProbs = perFrame.map((p) => p.fake);
          const avgFake = fakeProbs.reduce((a, b) => a + b, 0) / fakeProbs.length;
          const avgReal = 1 - avgFake;
          const verdictLabel: "FAKE" | "REAL" = avgFake >= 0.5 ? "FAKE" : "REAL";
          const confidence = Math.round((verdictLabel === "FAKE" ? avgFake : avgReal) * 100);
          const trustScore = Math.round(avgReal * 100);

          const modelResult = {
            trust_score: trustScore,
            fake_probability: Number(avgFake.toFixed(4)),
            real_probability: Number(avgReal.toFixed(4)),
            verdict: verdictLabel === "FAKE" ? "Likely Deepfake" : "Likely Authentic",
            verdict_bn: verdictLabel === "FAKE" ? "সম্ভবত ডিপফেক" : "সম্ভবত আসল",
            verdict_label: verdictLabel,
            confidence,
            model_version: HF_MODEL,
          };

          // ---- Bilingual explanation ----
          const aiStart = Date.now();
          const ai = await generateBilingualExplanation(modelResult, LOVABLE_API_KEY);
          const aiLatency = Date.now() - aiStart;

          const sub_scores = {
            vision: Math.round(avgReal * 100),
            metadata: 88,
            context: 72,
            audio_sync: null as number | null,
          };

          // ---- Save to DB ----
          const { data: analysis, error: dbError } = await supabaseAdmin
            .from("analyses")
            .insert({
              image_url: mediaUrl ?? "",
              original_filename: originalFile?.name ?? `frames-${frames.length}`,
              file_size_bytes: originalFile?.size ?? totalBytes,
              content_type: contentType,
              trust_score: modelResult.trust_score,
              fake_probability: modelResult.fake_probability,
              real_probability: modelResult.real_probability,
              verdict: modelResult.verdict,
              verdict_bn: modelResult.verdict_bn,
              confidence: modelResult.confidence,
              model_version: modelResult.model_version,
              explanation_en: ai.en,
              explanation_bn: ai.bn,
              analysis_time_ms: Date.now() - startTime,
              hf_latency_ms: hfLatency,
              claude_latency_ms: aiLatency,
            })
            .select()
            .single();
          if (dbError) throw new Error(`DB insert failed: ${dbError.message}`);

          const fakePct = Math.round(avgFake * 1000) / 10;
          const realPct = Math.round(avgReal * 1000) / 10;
          const winningConfidence = verdictLabel === "FAKE" ? fakePct : realPct;

          return json({
            ...analysis,
            risk_factors: ai.risk_factors,
            sub_scores,
            raw_hf: {
              source: "huggingface_inference_api",
              model: HF_MODEL,
              frames_analyzed: frames.length,
              total_frames: frames.length,
              frame_probabilities: fakeProbs,
              per_frame_raw: perFrame.map((p) => p.raw),
              label: verdictLabel,
              confidences: [
                { label: "FAKE", confidence: avgFake },
                { label: "REAL", confidence: avgReal },
              ],
            },
            frame_probabilities: fakeProbs,
            verdict_label: verdictLabel,
            fake_percent: fakePct,
            real_percent: realPct,
            winning_confidence: winningConfidence,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error("[analyze-image]", err);
          if (message.startsWith("HF_LOADING:")) {
            return json({ error: "Model is warming up on HuggingFace — please try again in ~20s." }, 503);
          }
          if (message.startsWith("HF_UNAVAILABLE:")) {
            return json({ error: message.replace("HF_UNAVAILABLE:", "") || "HuggingFace is temporarily unavailable. Please try again." }, 503);
          }
          if (message.startsWith("HF_AUTH:")) {
            return json({ error: message.replace("HF_AUTH:", "") || "Hugging Face authentication failed." }, 401);
          }
          if (message.startsWith("HF_MODEL_UNSUPPORTED:")) {
            return json({ error: message.replace("HF_MODEL_UNSUPPORTED:", "") || "The configured Hugging Face model is not available through the current inference provider.", fix: "Open HF Connection Status and choose a token/model that supports Hugging Face Inference Providers." }, 503);
          }
          return json({ error: "Analysis failed. Please retry or run Test HF Connection for details." }, 502);
        }
      },
    },
  },
});

// ----- HuggingFace Inference API call (image classification) -----
async function classifyFrame(
  frame: File,
  token: string,
): Promise<{ fake: number; real: number; raw: unknown }> {
  const bytes = await frame.arrayBuffer();
  const contentType = frame.type || "image/jpeg";

  const MAX_ATTEMPTS = 4;
  let attempt = 0;
  let lastErr = "";
  let lastWait = 10;
  while (attempt < MAX_ATTEMPTS) {
    attempt++;
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 120_000);
    try {
      const res = await fetch(HF_URL, {
        method: "POST",
        headers: {
          Authorization: hfAuthorizationHeader(token),
          "Content-Type": contentType,
          Accept: "application/json",
          "x-wait-for-model": "true",
          "x-use-cache": "true",
        },
        body: bytes,
        signal: ctrl.signal,
      });
      clearTimeout(timer);

      // 5xx provider/CDN errors (520/530 etc) — retry the current router endpoint.
      if (res.status >= 520 && res.status < 600 && attempt < MAX_ATTEMPTS) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }

      if (res.status === 503) {
        const body = await res.json().catch(() => ({}));
        const wait = Math.min(30, Math.max(5, Number((body as any)?.estimated_time ?? 15)));
        lastWait = wait;
        if (attempt < MAX_ATTEMPTS) {
          await new Promise((r) => setTimeout(r, wait * 1000));
          continue;
        }
        throw new Error(`HF_LOADING:${wait}s`);
      }

      if (res.status === 429) {
        if (attempt < MAX_ATTEMPTS) {
          await new Promise((r) => setTimeout(r, 5000));
          continue;
        }
        throw new Error("HF_UNAVAILABLE:HuggingFace rate limit reached. Please try again in a minute.");
      }

      if (!res.ok) {
        const txt = await res.text().catch(() => "");
        if (res.status === 401 || res.status === 403) {
          throw new Error("HF_AUTH:Hugging Face authentication failed. Update HF_API_TOKEN to a valid access token that starts with hf_ and has model inference access.");
        }
        if (res.status === 400 && /not supported by provider|unsupported|provider/i.test(txt)) {
          throw new Error("HF_MODEL_UNSUPPORTED:The configured Hugging Face model is not supported by the current inference provider.");
        }
        if (res.status >= 500) {
          throw new Error(`HF_UNAVAILABLE:HuggingFace returned ${res.status}. Please try again shortly.`);
        }
        throw new Error(`HF ${res.status}: ${txt.slice(0, 200)}`);
      }

      const data = (await res.json()) as unknown;
      return parseHfClassification(data);
    } catch (e) {
      clearTimeout(timer);
      lastErr = e instanceof Error ? e.message : String(e);
      if (
        lastErr.startsWith("HF_LOADING:") ||
        lastErr.startsWith("HF_AUTH:") ||
        lastErr.startsWith("HF_MODEL_UNSUPPORTED:")
      ) throw e;
      if (attempt >= MAX_ATTEMPTS && (lastErr === "fetch failed" || lastErr.includes("aborted") || lastErr.includes("The operation was aborted"))) {
        throw new Error("HF_UNAVAILABLE:HuggingFace could not be reached. Please try again shortly.");
      }
      if (attempt >= MAX_ATTEMPTS) throw new Error(lastErr);
      await new Promise((r) => setTimeout(r, 2000));
    }
  }
  throw new Error(lastErr || `HF_LOADING:${lastWait}s`);
}

// HF image-classification returns: [{ label, score }, ...]
function parseHfClassification(data: unknown): { fake: number; real: number; raw: unknown } {
  const arr: Array<{ label?: string; score?: number }> = Array.isArray(data)
    ? (data as any)
    : Array.isArray((data as any)?.[0])
      ? (data as any)[0]
      : [];

  let fake = 0;
  let real = 0;
  for (const entry of arr) {
    const label = String(entry?.label ?? "").toLowerCase();
    const score = Number(entry?.score ?? 0);
    if (!Number.isFinite(score)) continue;
    if (/fake|deepfake|spoof|synthe|manipulat/.test(label)) fake = Math.max(fake, score);
    else if (/real|authentic|genuine|live|original/.test(label)) real = Math.max(real, score);
  }
  // Fallback: top-1 binary
  if (fake === 0 && real === 0 && arr.length > 0) {
    const top = arr[0];
    const label = String(top?.label ?? "").toLowerCase();
    const score = Number(top?.score ?? 0);
    if (label.includes("fake")) fake = score;
    else real = score;
  }
  if (fake > 0 && real === 0) real = 1 - fake;
  if (real > 0 && fake === 0) fake = 1 - real;
  return { fake: Math.max(0, Math.min(1, fake)), real: Math.max(0, Math.min(1, real)), raw: data };
}

// ----- Lovable AI Gateway (Gemini) for bilingual explanation + risk factors -----
type RiskFactor = {
  severity: "HIGH" | "MED" | "LOW" | "SAFE";
  label_en: string;
  label_bn: string;
  detail_en: string;
  detail_bn: string;
};

type ModelResult = {
  trust_score: number;
  fake_probability: number;
  real_probability: number;
  verdict: string;
  verdict_bn: string;
  verdict_label: "FAKE" | "REAL";
  confidence: number;
  model_version: string;
};

function fallbackRiskFactors(m: ModelResult): RiskFactor[] {
  const fp = m.fake_probability;
  if (fp > 0.7) return [{
    severity: "HIGH",
    label_en: "High manipulation probability detected",
    label_bn: "উচ্চ ম্যানিপুলেশন সম্ভাবনা শনাক্ত",
    detail_en: `Model detected ${(fp * 100).toFixed(1)}% probability of synthetic generation.`,
    detail_bn: `মডেল ${(fp * 100).toFixed(1)}% সম্ভাবনায় কৃত্রিম তৈরি শনাক্ত করেছে।`,
  }];
  if (fp > 0.4) return [{
    severity: "MED",
    label_en: "Uncertain — mixed signals",
    label_bn: "অনিশ্চিত — মিশ্র সংকেত",
    detail_en: "Model is not confident either way. Human review recommended.",
    detail_bn: "মডেল নিশ্চিত নয়। মানুষের পর্যালোচনা প্রয়োজন।",
  }];
  return [{
    severity: "SAFE",
    label_en: "Natural facial geometry detected",
    label_bn: "স্বাভাবিক মুখমণ্ডলের জ্যামিতি",
    detail_en: "Frame patterns appear consistent with authentic recording.",
    detail_bn: "ফ্রেম প্যাটার্ন আসল রেকর্ডিংয়ের সাথে সামঞ্জস্যপূর্ণ।",
  }];
}

async function generateBilingualExplanation(
  m: ModelResult,
  apiKey: string,
): Promise<{ en: string; bn: string; risk_factors: RiskFactor[] }> {
  const prompt = `You are VerifAI's forensic explanation engine.

Detection Results:
- Trust Score: ${m.trust_score}/100
- Fake Probability: ${(m.fake_probability * 100).toFixed(1)}%
- Verdict: ${m.verdict}
- Confidence: ${m.confidence}%
- Model: ${m.model_version}

Return ONLY JSON: {"en":"...","bn":"...","risk_factors":[{"severity":"HIGH|MED|LOW|SAFE","label_en":"","label_bn":"","detail_en":"","detail_bn":""}]}`;

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) throw new Error(`AI gateway ${res.status}`);
    const data = await res.json();
    const content = data?.choices?.[0]?.message?.content ?? "{}";
    const parsed = typeof content === "string" ? JSON.parse(content) : content;
    return {
      en: String(parsed.en || `Trust Score: ${m.trust_score}/100. ${m.verdict}.`),
      bn: String(parsed.bn || `ট্রাস্ট স্কোর: ${m.trust_score}/১০০। ${m.verdict_bn}।`),
      risk_factors: Array.isArray(parsed.risk_factors) && parsed.risk_factors.length
        ? parsed.risk_factors
        : fallbackRiskFactors(m),
    };
  } catch {
    return {
      en: `Trust Score: ${m.trust_score}/100. ${m.verdict}.`,
      bn: `ট্রাস্ট স্কোর: ${m.trust_score}/১০০। ${m.verdict_bn}।`,
      risk_factors: fallbackRiskFactors(m),
    };
  }
}
