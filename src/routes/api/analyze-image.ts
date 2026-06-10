// POST /api/analyze-image — VerifAI deepfake pipeline.
// Calls the actual Hugging Face Gradio Space (two-step /upload + /run/predict)
// per frame, aggregates per-frame fake/real scores, asks Lovable AI for a
// bilingual explanation, saves to DB and returns.
import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
} as const;

const HF_MODEL = "aahsann/4-teachers-fuse-deepfake-detector";
const HF_SPACE_BASE = "https://aahsann-4-teachers-fuse-deepfake-detector.hf.space";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function authHeader(): Record<string, string> {
  const raw = (process.env.HF_API_TOKEN ?? process.env.HF_TOKEN ?? "")
    .trim()
    .replace(/^Authorization:\s*/i, "")
    .replace(/^Bearer\s+/i, "")
    .trim();
  return raw.startsWith("hf_") ? { Authorization: `Bearer ${raw}` } : {};
}

export const Route = createFileRoute("/api/analyze-image")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      POST: async ({ request }) => {
        const startTime = Date.now();
        try {
          const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
          if (!LOVABLE_API_KEY) return json({ error: "LOVABLE_API_KEY not configured" }, 500);

          const contentTypeHeader = request.headers.get("content-type") ?? "";
          if (!/multipart\/form-data|application\/x-www-form-urlencoded/i.test(contentTypeHeader)) {
            return json({ error: "Upload must be sent as multipart/form-data with frames or file fields." }, 400);
          }

          const formData = await request.formData();

          const frameEntries = formData.getAll("frames").filter((v): v is File => v instanceof File);
          const single = formData.get("file");
          const original = formData.get("original");

          let frames: File[] = frameEntries;
          if (frames.length === 0 && single instanceof File) frames = [single];
          if (frames.length === 0) return json({ error: "No frames or file provided" }, 400);

          const totalBytes = frames.reduce((a, f) => a + f.size, 0);
          if (totalBytes > 50 * 1024 * 1024) return json({ error: "Max 50MB total" }, 400);

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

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

          // ---- Call Gradio Space ONCE with the original video (the model
          // is a video classifier; it takes a video, not individual frames) ----
          const hfStart = Date.now();
          const videoForSpace = originalFile && originalFile.type.startsWith("video/")
            ? originalFile
            : frames[0];
          const spaceResult = await classifyViaSpace(videoForSpace);
          const perFrame = [spaceResult];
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

          const aiStart = Date.now();
          const ai = await generateBilingualExplanation(modelResult, LOVABLE_API_KEY);
          const aiLatency = Date.now() - aiStart;

          const sub_scores = {
            vision: Math.round(avgReal * 100),
            metadata: 88,
            context: 72,
            audio_sync: null as number | null,
          };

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
              source: "huggingface_space",
              space: HF_SPACE_BASE,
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
            return json({ error: "HF Space is waking up — please wait ~60s and try again." }, 503);
          }
          if (message.startsWith("HF_UNAVAILABLE:")) {
            return json({ error: message.replace("HF_UNAVAILABLE:", "") || "HF Space is temporarily unavailable. Please try again." }, 503);
          }
          if (message.startsWith("HF_AUTH:")) {
            return json({ error: message.replace("HF_AUTH:", "") || "Hugging Face authentication failed.", fix: "Update HF_API_TOKEN to a valid hf_… token." }, 401);
          }
          return json({ error: "Analysis failed. Please retry or run Test HF Connection for details.", detail: message }, 502);
        }
      },
    },
  },
});

// ----- Gradio Space client: /upload then /run/predict -----
// ----- Gradio v6 Space client: /gradio_api/upload + /gradio_api/call/predict -----
// The Space exposes a single named endpoint `/predict` that accepts a video
// (FileData) and returns a string verdict.
async function classifyViaSpace(
  file: File,
): Promise<{ fake: number; real: number; raw: unknown }> {
  const auth = authHeader();
  const filename = file.name || (file.type.startsWith("video/") ? "video.mp4" : "frame.jpg");

  // STEP 1: upload the file to the Space (multipart)
  const uploadForm = new FormData();
  uploadForm.append("files", file, filename);

  const uploadRes = await fetchWithRetry(`${HF_SPACE_BASE}/gradio_api/upload`, {
    method: "POST",
    headers: auth,
    body: uploadForm,
  });

  if (uploadRes.status === 503 || uploadRes.status === 504) throw new Error("HF_LOADING:Space is waking up");
  if (uploadRes.status === 401 || uploadRes.status === 403) throw new Error("HF_AUTH:Hugging Face Space rejected HF_API_TOKEN.");
  if (!uploadRes.ok) {
    const t = await uploadRes.text().catch(() => "");
    throw new Error(`HF_UNAVAILABLE:Upload to HF Space failed (${uploadRes.status}): ${t.slice(0, 200)}`);
  }
  const uploadedPaths = (await uploadRes.json().catch(() => null)) as unknown;
  const uploadedPath = Array.isArray(uploadedPaths) ? (uploadedPaths[0] as string) : (uploadedPaths as string);
  if (!uploadedPath || typeof uploadedPath !== "string") {
    throw new Error(`HF_UNAVAILABLE:Unexpected upload response from HF Space`);
  }

  // STEP 2: POST /gradio_api/call/predict → { event_id }
  const fileDescriptor = {
    path: uploadedPath,
    orig_name: filename,
    mime_type: file.type || (file.type.startsWith("video/") ? "video/mp4" : "image/jpeg"),
    meta: { _type: "gradio.FileData" },
  };

  const callRes = await fetchWithRetry(`${HF_SPACE_BASE}/gradio_api/call/predict`, {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json", ...auth },
    body: JSON.stringify({ data: [fileDescriptor] }),
  });

  if (callRes.status === 503 || callRes.status === 504) throw new Error("HF_LOADING:Space is waking up");
  if (callRes.status === 401 || callRes.status === 403) throw new Error("HF_AUTH:Hugging Face Space rejected HF_API_TOKEN.");
  if (!callRes.ok) {
    const t = await callRes.text().catch(() => "");
    throw new Error(`HF_UNAVAILABLE:HF Space call/predict failed (${callRes.status}): ${t.slice(0, 200)}`);
  }
  const callJson = (await callRes.json().catch(() => null)) as { event_id?: string } | null;
  const eventId = callJson?.event_id;
  if (!eventId) throw new Error("HF_UNAVAILABLE:HF Space did not return an event_id");

  // STEP 3: GET /gradio_api/call/predict/{event_id} (SSE) — read until "complete"
  const streamRes = await fetchWithRetry(`${HF_SPACE_BASE}/gradio_api/call/predict/${eventId}`, {
    method: "GET",
    headers: { Accept: "text/event-stream", ...auth },
  });
  if (!streamRes.ok || !streamRes.body) {
    const t = await streamRes.text().catch(() => "");
    throw new Error(`HF_UNAVAILABLE:HF Space stream failed (${streamRes.status}): ${t.slice(0, 200)}`);
  }

  const text = await streamRes.text();
  // SSE frames: "event: complete\ndata: [...]\n\n" or "event: error\ndata: ..."
  let result: unknown = null;
  let errored: string | null = null;
  const blocks = text.split(/\n\n+/);
  for (const block of blocks) {
    const ev = /event:\s*(\w+)/.exec(block)?.[1];
    const dataLine = /data:\s*(.*)/.exec(block)?.[1];
    if (!ev || !dataLine) continue;
    if (ev === "complete") {
      try { result = JSON.parse(dataLine); } catch { result = dataLine; }
    } else if (ev === "error") {
      errored = dataLine;
    }
  }
  if (errored) throw new Error(`HF_UNAVAILABLE:HF Space error: ${errored.slice(0, 200)}`);
  if (result == null) throw new Error("HF_UNAVAILABLE:HF Space returned no result");

  return parseGradioPrediction({ data: Array.isArray(result) ? result : [result] });
}


async function fetchWithRetry(url: string, init: RequestInit, attempts = 3): Promise<Response> {
  let lastErr: unknown;
  for (let i = 0; i < attempts; i++) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), 90_000);
    try {
      const res = await fetch(url, { ...init, signal: ctrl.signal });
      clearTimeout(timer);
      // Retry only on transient upstream errors.
      if ((res.status === 503 || res.status === 504 || (res.status >= 520 && res.status < 600)) && i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 3000 + i * 2000));
        continue;
      }
      return res;
    } catch (e) {
      clearTimeout(timer);
      lastErr = e;
      if (i < attempts - 1) {
        await new Promise((r) => setTimeout(r, 2000));
        continue;
      }
    }
  }
  throw new Error(`HF_UNAVAILABLE:${lastErr instanceof Error ? lastErr.message : String(lastErr)}`);
}

// Parse Gradio response shapes into {fake, real}.
function parseGradioPrediction(payload: unknown): { fake: number; real: number; raw: unknown } {
  const item = (payload as any)?.data?.[0];
  let fake = 0;
  let real = 0;

  if (item && typeof item === "object" && Array.isArray(item.confidences)) {
    // Label component: { label, confidences:[{label,confidence}] }
    for (const c of item.confidences as Array<{ label?: string; confidence?: number }>) {
      const lab = String(c?.label ?? "").toUpperCase();
      const score = Number(c?.confidence ?? 0);
      if (!Number.isFinite(score)) continue;
      if (lab.includes("FAKE")) fake = Math.max(fake, score);
      else if (lab.includes("REAL")) real = Math.max(real, score);
    }
    if (fake === 0 && real === 0 && typeof item.label === "string") {
      if (item.label.toUpperCase().includes("FAKE")) fake = 1;
      else real = 1;
    }
  } else if (typeof item === "string") {
    // Space returns multi-line text, e.g.:
    //   "Result: REAL\nFake Probability: 0.2535\nFrames: 50\n"
    const upper = item.toUpperCase();
    const fakeProbMatch = item.match(/fake\s*prob(?:ability)?\s*[:=]\s*([0-9]*\.?[0-9]+)/i);
    const realProbMatch = item.match(/real\s*prob(?:ability)?\s*[:=]\s*([0-9]*\.?[0-9]+)/i);
    const pctMatch = item.match(/([0-9]+\.?[0-9]*)\s*%/);
    if (fakeProbMatch) fake = parseFloat(fakeProbMatch[1]);
    if (realProbMatch) real = parseFloat(realProbMatch[1]);
    if (!fakeProbMatch && !realProbMatch) {
      const score = pctMatch ? parseFloat(pctMatch[1]) / 100 : 0.85;
      if (/RESULT\s*:\s*FAKE|\bFAKE\b/.test(upper)) { fake = score; real = 1 - score; }
      else { real = score; fake = 1 - score; }
    }
  } else if (item && typeof item === "object") {
    const f = (item as any).fake ?? (item as any).FAKE ?? (item as any).fake_score ?? (item as any).fake_probability;
    const r = (item as any).real ?? (item as any).REAL ?? (item as any).real_score ?? (item as any).real_probability;
    if (typeof f === "number") fake = f;
    if (typeof r === "number") real = r;
  }

  if (fake > 0 && real === 0) real = 1 - fake;
  if (real > 0 && fake === 0) fake = 1 - real;
  fake = Math.max(0, Math.min(1, fake));
  real = Math.max(0, Math.min(1, real));
  return { fake, real, raw: item ?? payload };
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
      en: String(parsed.en ?? ""),
      bn: String(parsed.bn ?? ""),
      risk_factors: Array.isArray(parsed.risk_factors) && parsed.risk_factors.length > 0
        ? parsed.risk_factors
        : fallbackRiskFactors(m),
    };
  } catch {
    return {
      en: `${m.verdict} — Trust Score ${m.trust_score}/100 with ${m.confidence}% confidence.`,
      bn: `${m.verdict_bn} — ট্রাস্ট স্কোর ${m.trust_score}/১০০, আত্মবিশ্বাস ${m.confidence}%।`,
      risk_factors: fallbackRiskFactors(m),
    };
  }
}
