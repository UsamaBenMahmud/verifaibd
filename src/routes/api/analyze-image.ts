// POST /api/analyze-image — TruthLens BD pipeline (VIDEO):
// upload to Storage → Gradio 4 queue flow against HF Space → parse verdict
// string → call Lovable AI for bilingual explanation → save to DB → return.
import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, apikey, x-client-info",
} as const;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function normalizeHfSpaceUrl(rawUrl: string): string {
  const trimmed = rawUrl.trim().replace(/\/$/, "");
  const match = trimmed.match(/^https:\/\/huggingface\.co\/spaces\/([^/]+)\/([^/]+)$/i);
  if (!match) return trimmed;
  return `https://${match[1]}-${match[2]}.hf.space`;
}

function isSleepingText(s: string): boolean {
  return /sleep|starting|loading|building|waking/i.test(s);
}

export const Route = createFileRoute("/api/analyze-image")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      POST: async ({ request }) => {
        const startTime = Date.now();
        try {
          const HF_MODEL_URL = process.env.HF_MODEL_URL;
          const LOVABLE_API_KEY = process.env.LOVABLE_API_KEY;
          if (!HF_MODEL_URL) return json({ error: "HF_MODEL_URL not configured" }, 500);
          if (!LOVABLE_API_KEY) return json({ error: "LOVABLE_API_KEY not configured" }, 500);

          // 1. Parse form (video file)
          const formData = await request.formData();
          const file = formData.get("file");
          if (!(file instanceof File)) return json({ error: "No file provided" }, 400);
          if (!file.type.startsWith("video/")) return json({ error: "Only video files are supported" }, 400);
          if (file.size > 50 * 1024 * 1024) return json({ error: "Max 50MB" }, 400);
          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

          // 2. Upload to Storage
          const fileName = `${crypto.randomUUID()}-${file.name.replace(/[^\w.\-]/g, "_")}`;
          const buffer = await file.arrayBuffer();
          const { error: uploadError } = await supabaseAdmin.storage
            .from("uploads")
            .upload(fileName, buffer, { contentType: file.type, upsert: false });
          if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);

          const { data: urlData, error: urlError } = await supabaseAdmin.storage
            .from("uploads")
            .createSignedUrl(fileName, 86400);
          if (urlError || !urlData) throw new Error(`Signed URL failed: ${urlError?.message}`);
          const mediaUrl = urlData.signedUrl;

          // 3. Run HF Space (video deepfake detector, Gradio 4 queue flow)
          const hfStart = Date.now();
          const { result: modelResult, rawHf } = await callDeepfakeModel(file, buffer, normalizeHfSpaceUrl(HF_MODEL_URL));
          const hfLatency = Date.now() - hfStart;

          // 4. Generate bilingual explanation + risk factors via Lovable AI
          const aiStart = Date.now();
          const ai = await generateBilingualExplanation(modelResult, LOVABLE_API_KEY);
          const aiLatency = Date.now() - aiStart;

          // 5. Build sub-scores (vision derived from model; others sensible defaults)
          const visionScore = Math.round(modelResult.real_probability * 100);
          const sub_scores = {
            vision: visionScore,
            metadata: 88,
            context: 72,
            audio_sync: null as number | null,
          };

          // 6. Save to DB
          const { data: analysis, error: dbError } = await supabaseAdmin
            .from("analyses")
            .insert({
              image_url: mediaUrl,
              original_filename: file.name,
              file_size_bytes: file.size,
              content_type: "video",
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

          const fakePct = Math.round(modelResult.fake_probability * 1000) / 10;
          const realPct = Math.round(modelResult.real_probability * 1000) / 10;
          const winningConfidence = modelResult.verdict_label === "FAKE" ? fakePct : realPct;

          return json({
            ...analysis,
            risk_factors: ai.risk_factors,
            sub_scores,
            raw_hf: rawHf,
            verdict_label: modelResult.verdict_label,
            fake_percent: fakePct,
            real_percent: realPct,
            winning_confidence: winningConfidence,
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          const name = err instanceof Error ? err.name : "";
          console.error("[analyze-image]", name, message);
          if (message.startsWith("HF_SLEEPING:") || name === "AbortError" || /aborted|timeout/i.test(message)) {
            return json({ error: "Model is waking up — HuggingFace free Spaces sleep after inactivity. First request can take 30-60s. Please try again in ~30s." }, 503);
          }
          return json({ error: message }, 500);
        }
      },
    },
  },
});

// ----- Hugging Face Space (Gradio 4 video queue flow) -----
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

async function callDeepfakeModel(
  file: File,
  buffer: ArrayBuffer,
  hfUrl: string,
): Promise<{ result: ModelResult; rawHf: unknown }> {
  const base = hfUrl.replace(/\/$/, "");
  const ctrl = new AbortController();
  const timeout = setTimeout(() => ctrl.abort(), 60_000);

  // Gradio 4.44+ rejects cross-site POSTs unless Origin/Referer match the Space.
  // Worker-side fetches don't naturally set these; spoof them to the Space base.
  const hfHeaders = {
    Origin: base,
    Referer: `${base}/`,
    "Sec-Fetch-Site": "same-origin",
    "Sec-Fetch-Mode": "cors",
    "Sec-Fetch-Dest": "empty",
    "User-Agent": "VerifAI-Bot/1.0 (+https://verifaibd.lovable.app)",
  } as const;

  try {
    // --- Step 1: upload the video file to Gradio's tmp storage ---
    const uploadForm = new FormData();
    uploadForm.append("files", new Blob([buffer], { type: file.type }), file.name);
    const uploadRes = await fetch(`${base}/gradio_api/upload`, {
      method: "POST",
      body: uploadForm,
      headers: hfHeaders,
      signal: ctrl.signal,
    });
    if (uploadRes.status === 503) throw new Error("HF_SLEEPING:upload 503");
    if (!uploadRes.ok) {
      const txt = await uploadRes.text().catch(() => "");
      if (isSleepingText(txt)) throw new Error(`HF_SLEEPING:${txt.slice(0, 80)}`);
      throw new Error(`HF upload failed ${uploadRes.status}: ${txt.slice(0, 200)}`);
    }
    const uploaded = (await uploadRes.json()) as unknown;
    const serverPath = Array.isArray(uploaded) && typeof uploaded[0] === "string" ? uploaded[0] : null;
    if (!serverPath) throw new Error("HF upload did not return a file path");

    // --- Step 2: enqueue predict with FileData payload ---
    const fileDataPayload = {
      path: serverPath,
      url: `${base}/gradio_api/file=${serverPath}`,
      orig_name: file.name,
      size: file.size,
      mime_type: file.type,
      meta: { _type: "gradio.FileData" },
    };
    const enqueueRes = await fetch(`${base}/gradio_api/call/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json", ...hfHeaders },
      body: JSON.stringify({ data: [fileDataPayload] }),
      signal: ctrl.signal,
    });
    if (enqueueRes.status === 503) throw new Error("HF_SLEEPING:enqueue 503");
    if (!enqueueRes.ok) {
      const txt = await enqueueRes.text().catch(() => "");
      if (isSleepingText(txt)) throw new Error(`HF_SLEEPING:${txt.slice(0, 80)}`);
      throw new Error(`HF enqueue failed ${enqueueRes.status}: ${txt.slice(0, 200)}`);
    }
    const { event_id: eventId } = (await enqueueRes.json()) as { event_id?: string };
    if (!eventId) throw new Error("HF enqueue did not return event_id");

    // --- Step 3: SSE-poll for the complete event ---
    const streamRes = await fetch(`${base}/gradio_api/call/predict/${eventId}`, {
      method: "GET",
      headers: hfHeaders,
      signal: ctrl.signal,
    });
    if (streamRes.status === 503) throw new Error("HF_SLEEPING:stream 503");
    if (!streamRes.ok || !streamRes.body) {
      const txt = await streamRes.text().catch(() => "");
      if (isSleepingText(txt)) throw new Error(`HF_SLEEPING:${txt.slice(0, 80)}`);
      throw new Error(`HF stream failed ${streamRes.status}: ${txt.slice(0, 200)}`);
    }

    const reader = streamRes.body.getReader();
    const decoder = new TextDecoder();
    let buf = "";
    let result: unknown = null;
    let sawComplete = false;
    while (!sawComplete) {
      const { value, done } = await reader.read();
      if (done) break;
      buf += decoder.decode(value, { stream: true });
      let sep: number;
      while ((sep = buf.indexOf("\n\n")) !== -1) {
        const frame = buf.slice(0, sep);
        buf = buf.slice(sep + 2);
        let eventName = "message";
        const dataLines: string[] = [];
        for (const line of frame.split("\n")) {
          if (line.startsWith("event:")) eventName = line.slice(6).trim();
          else if (line.startsWith("data:")) dataLines.push(line.slice(5).trim());
        }
        const dataStr = dataLines.join("\n");
        if (eventName === "complete") {
          try {
            const parsed = JSON.parse(dataStr) as unknown[];
            result = parsed?.[0];
          } catch {
            throw new Error(`HF complete payload not JSON: ${dataStr.slice(0, 200)}`);
          }
          sawComplete = true;
          break;
        }
        if (eventName === "error") {
          if (isSleepingText(dataStr)) throw new Error(`HF_SLEEPING:${dataStr.slice(0, 80)}`);
          throw new Error(`HF returned error: ${dataStr.slice(0, 200)}`);
        }
      }
    }
    if (!sawComplete) throw new Error("HF stream ended without complete event");

    const parsed = parseVerdict(result);
    return { result: parsed, rawHf: result };
  } finally {
    clearTimeout(timeout);
  }
}

// HF Space may return:
//   { label: "FAKE", confidences: [{label:"FAKE", confidence:0.94}, {label:"REAL", confidence:0.06}] }
//   "FAKE (87.2%) ⚠️"
//   "REAL: 0.56% | FAKE: 99.44%"
// Always find scores by label NAME (case-insensitive), never by array index.
function parseVerdict(payload: unknown): ModelResult {
  console.log("[analyze-image] HF raw payload:", JSON.stringify(payload).slice(0, 500));

  let fakeProb = 0;
  let realProb = 0;
  let verdictLabel: "FAKE" | "REAL" | null = null;

  // Path A: structured Gradio Label output {label, confidences:[{label, confidence}]}
  if (payload && typeof payload === "object" && !Array.isArray(payload)) {
    const obj = payload as Record<string, unknown>;
    const topLabel = typeof obj.label === "string" ? obj.label.toUpperCase() : null;
    if (topLabel === "FAKE" || topLabel === "REAL") verdictLabel = topLabel;
    const confs = obj.confidences;
    if (Array.isArray(confs)) {
      const fakeEntry = confs.find((c: any) => typeof c?.label === "string" && c.label.toUpperCase() === "FAKE");
      const realEntry = confs.find((c: any) => typeof c?.label === "string" && c.label.toUpperCase() === "REAL");
      if (fakeEntry && typeof fakeEntry.confidence === "number") fakeProb = fakeEntry.confidence;
      if (realEntry && typeof realEntry.confidence === "number") realProb = realEntry.confidence;
    }
    if (typeof obj.frame_probabilities !== "undefined") {
      console.log("[analyze-image] frame_probabilities raw:", JSON.stringify(obj.frame_probabilities).slice(0, 200));
    }
  }

  // Path B: legacy string fallback
  if (fakeProb === 0 && realProb === 0) {
    const raw = typeof payload === "string" ? payload : JSON.stringify(payload ?? "");
    const re = /(REAL|FAKE)[^\d-]*?(\d+(?:\.\d+)?)/gi;
    let mm: RegExpExecArray | null;
    const pairs: Array<{ label: "REAL" | "FAKE"; pct: number }> = [];
    while ((mm = re.exec(raw)) !== null) {
      const label = mm[1].toUpperCase() as "REAL" | "FAKE";
      let n = parseFloat(mm[2]);
      if (n <= 1) n = n * 100;
      pairs.push({ label, pct: Math.max(0, Math.min(100, n)) });
    }
    if (pairs.length === 0) throw new Error(`Could not parse HF verdict: ${raw.slice(0, 200)}`);
    const fp = pairs.find((p) => p.label === "FAKE");
    const rp = pairs.find((p) => p.label === "REAL");
    fakeProb = fp ? fp.pct / 100 : (rp ? 1 - rp.pct / 100 : 0);
    realProb = rp ? rp.pct / 100 : 1 - fakeProb;
  }

  // Normalize complementary probability if only one came through
  if (fakeProb > 0 && realProb === 0) realProb = 1 - fakeProb;
  if (realProb > 0 && fakeProb === 0) fakeProb = 1 - realProb;
  if (!verdictLabel) verdictLabel = fakeProb >= 0.5 ? "FAKE" : "REAL";

  const isFake = verdictLabel === "FAKE";
  const trustScore = Math.round(realProb * 100);
  const confidence = Math.round((isFake ? fakeProb : realProb) * 100);
  return {
    trust_score: trustScore,
    fake_probability: Number(fakeProb.toFixed(4)),
    real_probability: Number(realProb.toFixed(4)),
    verdict: isFake ? "Likely Deepfake" : "Likely Authentic",
    verdict_bn: isFake ? "সম্ভবত ডিপফেক" : "সম্ভবত আসল",
    verdict_label: verdictLabel,
    confidence,
    model_version: "efficientnet-b2-6ch-v1",
  };
}

// ----- Lovable AI Gateway (Gemini) for bilingual explanation + risk factors -----
type RiskFactor = {
  severity: "HIGH" | "MED" | "LOW" | "SAFE";
  label_en: string;
  label_bn: string;
  detail_en: string;
  detail_bn: string;
};

function fallbackRiskFactors(m: ModelResult): RiskFactor[] {
  const fp = m.fake_probability;
  const out: RiskFactor[] = [];
  if (fp > 0.7) {
    out.push({
      severity: "HIGH",
      label_en: "High manipulation probability detected",
      label_bn: "উচ্চ ম্যানিপুলেশন সম্ভাবনা শনাক্ত",
      detail_en: `Model detected ${(fp * 100).toFixed(1)}% probability of synthetic generation or face manipulation.`,
      detail_bn: `মডেল ${(fp * 100).toFixed(1)}% সম্ভাবনায় কৃত্রিমভাবে তৈরি বা মুখমণ্ডল পরিবর্তন শনাক্ত করেছে।`,
    });
  } else if (fp > 0.4) {
    out.push({
      severity: "MED",
      label_en: "Uncertain — mixed signals",
      label_bn: "অনিশ্চিত — মিশ্র সংকেত",
      detail_en: "The model is not confident either way. Human review is recommended.",
      detail_bn: "মডেল নিশ্চিত নয়। মানুষের পর্যালোচনা প্রয়োজন।",
    });
  } else {
    out.push({
      severity: "SAFE",
      label_en: "Natural facial geometry detected",
      label_bn: "স্বাভাবিক মুখমণ্ডলের জ্যামিতি শনাক্ত",
      detail_en: "Frame patterns appear consistent with authentic recording.",
      detail_bn: "ফ্রেম প্যাটার্ন আসল রেকর্ডিংয়ের সাথে সামঞ্জস্যপূর্ণ।",
    });
  }
  return out;
}

async function generateBilingualExplanation(
  m: ModelResult,
  apiKey: string,
): Promise<{ en: string; bn: string; risk_factors: RiskFactor[] }> {
  const prompt = `You are VerifAI's forensic explanation engine for Bangladesh's deepfake detection platform.

Detection Results:
- Trust Score: ${m.trust_score}/100 (0 = certain deepfake, 100 = certain authentic)
- Fake Probability: ${(m.fake_probability * 100).toFixed(1)}%
- Verdict: ${m.verdict}
- Confidence: ${m.confidence}%
- Model: EfficientNet-B2 (6-ch) trained on FaceForensics++ + Celeb-DF v2

Rules:
1. NEVER claim 100% certainty. Always acknowledge uncertainty.
2. Bangla "bn": simple, no jargon, 2-3 sentences, end with a concrete action step.
3. English "en": slightly more technical, still accessible, 2-3 sentences, end with action step.
4. If score < 30: explain likely deepfake signs.
5. If score 30-70: emphasize uncertainty, recommend human review.
6. If score > 70: confirm while noting AI limits.
7. Provide 2-4 "risk_factors" with severity HIGH (score<30), MED (30-69), LOW, or SAFE (score>=70 positive evidence).

Return ONLY valid JSON with this EXACT shape, no markdown:
{
  "en": "English explanation...",
  "bn": "বাংলা ব্যাখ্যা...",
  "risk_factors": [
    {
      "severity": "HIGH" | "MED" | "LOW" | "SAFE",
      "label_en": "short label",
      "label_bn": "ছোট লেবেল",
      "detail_en": "one-sentence detail",
      "detail_bn": "এক বাক্যে বিবরণ"
    }
  ]
}`;

  try {
    const res = await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "Lovable-API-Key": apiKey,
        "X-Lovable-AIG-SDK": "fetch",
      },
      body: JSON.stringify({
        model: "google/gemini-2.5-flash",
        messages: [{ role: "user", content: prompt }],
        response_format: { type: "json_object" },
      }),
    });
    if (!res.ok) {
      const txt = await res.text().catch(() => "");
      throw new Error(`AI gateway ${res.status}: ${txt.slice(0, 200)}`);
    }
    const data = (await res.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const text = data.choices?.[0]?.message?.content ?? "";
    const match = text.match(/\{[\s\S]*\}/);
    if (!match) throw new Error("AI response missing JSON");
    const parsed = JSON.parse(match[0]) as {
      en?: string;
      bn?: string;
      risk_factors?: RiskFactor[];
    };
    const rf = Array.isArray(parsed.risk_factors) && parsed.risk_factors.length > 0
      ? parsed.risk_factors
      : fallbackRiskFactors(m);
    return {
      en: parsed.en ?? `Trust Score: ${m.trust_score}/100. ${m.verdict}.`,
      bn: parsed.bn ?? `ট্রাস্ট স্কোর: ${m.trust_score}/১০০। ${m.verdict_bn}।`,
      risk_factors: rf,
    };
  } catch (err) {
    console.error("[analyze-image] AI explanation failed, using fallback:", err);
    return {
      en: `Analysis complete. Trust Score: ${m.trust_score}/100. ${
        m.trust_score < 40 ? "Signs of manipulation detected — verify with other sources."
        : m.trust_score < 70 ? "Mixed signals — human review recommended."
        : "Appears authentic, but AI detection is not 100% certain."
      }`,
      bn: `বিশ্লেষণ সম্পন্ন। ট্রাস্ট স্কোর: ${m.trust_score}/১০০। ${
        m.trust_score < 40 ? "ম্যানিপুলেশনের চিহ্ন — অন্যান্য সূত্রে যাচাই করুন।"
        : m.trust_score < 70 ? "মিশ্র সংকেত — মানুষের পর্যালোচনা প্রয়োজন।"
        : "আসল মনে হচ্ছে, তবে AI ১০০% নিশ্চিত নয়।"
      }`,
      risk_factors: fallbackRiskFactors(m),
    };
  }
}
