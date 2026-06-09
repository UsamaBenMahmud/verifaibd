// VerifAI — analyze-video edge function
// Proxies a video (file upload or remote URL) to the HuggingFace Fuse deepfake detector
// and normalises the response into the shape consumed by the /detect UI.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type NormalisedResult = {
  success: true;
  verdict: "FAKE" | "REAL";
  confidence: number;
  fake_score: number;
  real_score: number;
  frame_probabilities: number[];
  frames_analyzed: number;
  processing_time_ms: number;
  source: "huggingface_fuse_model";
};

type FailureResult = {
  success: false;
  error: string;
  fallback: true;
};

const HF_BASE = (Deno.env.get("HF_SPACE_URL") || "").replace(/\/+$/, "");
const HF_PREDICT = `${HF_BASE}/run/predict`;

async function blobToBase64(blob: Blob): Promise<string> {
  const buf = new Uint8Array(await blob.arrayBuffer());
  let s = "";
  const chunk = 0x8000;
  for (let i = 0; i < buf.length; i += chunk) {
    s += String.fromCharCode(...buf.subarray(i, i + chunk));
  }
  return btoa(s);
}

function asNumberArray(x: unknown): number[] {
  if (!Array.isArray(x)) return [];
  return x.map((v) => (typeof v === "number" ? v : Number(v))).filter((v) => Number.isFinite(v));
}

function pickFrameProbs(data: any): number[] {
  // The HF Space may return frame probs under various keys — try several.
  const candidates = [
    data?.frame_probabilities,
    data?.frame_probs,
    data?.frames,
    data?.probabilities,
    data?.scores,
  ];
  for (const c of candidates) {
    const arr = asNumberArray(c);
    if (arr.length > 0) return arr;
  }
  return [];
}

function normaliseHfResponse(hf: any, processingMs: number): NormalisedResult {
  // Gradio responses come back as `{ data: [...] }`. The fuse model may return:
  //   data[0]: label "REAL" / "FAKE"
  //   data[1]: confidence or { confidences: [...] }
  //   data[2]: frame probs (sometimes)
  // Or an object with explicit keys. Be defensive.
  const arr = Array.isArray(hf?.data) ? hf.data : [];
  let verdict: "FAKE" | "REAL" = "REAL";
  let fake = 0;
  let frames: number[] = [];

  // Object payload preferred
  const obj = arr.find((x: any) => x && typeof x === "object" && !Array.isArray(x)) ?? hf?.data;
  if (obj && typeof obj === "object") {
    const label = (obj.label ?? obj.verdict ?? obj.prediction ?? "").toString().toUpperCase();
    if (label.includes("FAKE")) verdict = "FAKE";
    else if (label.includes("REAL")) verdict = "REAL";

    if (typeof obj.fake_score === "number") fake = obj.fake_score;
    else if (typeof obj.confidence === "number" && verdict === "FAKE") fake = obj.confidence;
    else if (typeof obj.confidence === "number" && verdict === "REAL") fake = 1 - obj.confidence;
    else if (Array.isArray(obj.confidences)) {
      const f = obj.confidences.find((c: any) => /fake/i.test(c?.label || ""));
      if (f && typeof f.confidence === "number") fake = f.confidence;
    }
    frames = pickFrameProbs(obj);
  }

  // Fallback: label as string at index 0, number/array elsewhere
  if (!frames.length) {
    for (const item of arr) frames = frames.concat(asNumberArray(item));
  }
  if (!frames.length && fake > 0) frames = [fake];

  // Derive when only frames are present
  if (frames.length > 0 && fake === 0) {
    fake = frames.reduce((a, b) => a + b, 0) / frames.length;
    verdict = fake >= 0.5 ? "FAKE" : "REAL";
  }

  fake = Math.max(0, Math.min(1, fake));
  const real = 1 - fake;
  const confidence = verdict === "FAKE" ? fake : real;

  return {
    success: true,
    verdict,
    confidence,
    fake_score: fake,
    real_score: real,
    frame_probabilities: frames.length ? frames : [fake],
    frames_analyzed: frames.length || 1,
    processing_time_ms: processingMs,
    source: "huggingface_fuse_model",
  };
}

async function callHuggingFace(filename: string, base64: string, mime: string): Promise<NormalisedResult | FailureResult> {
  if (!HF_BASE) {
    return { success: false, error: "HF_SPACE_URL secret is not configured.", fallback: true };
  }
  const start = Date.now();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 30_000);
  try {
    const res = await fetch(HF_PREDICT, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: [{ name: filename, data: `data:${mime};base64,${base64}` }],
      }),
      signal: ctrl.signal,
    });
    clearTimeout(timer);

    if (!res.ok) {
      return {
        success: false,
        error: "Model is loading. HuggingFace free tier spaces sleep after inactivity — first request may take 30-60s to wake up. Please try again.",
        fallback: true,
      };
    }
    const json = await res.json();
    return normaliseHfResponse(json, Date.now() - start);
  } catch (_e) {
    clearTimeout(timer);
    return {
      success: false,
      error: "Model is loading. HuggingFace free tier spaces sleep after inactivity — first request may take 30-60s to wake up. Please try again.",
      fallback: true,
    };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ success: false, error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }

  try {
    const contentType = req.headers.get("content-type") || "";
    let filename = "video.mp4";
    let mime = "video/mp4";
    let base64 = "";

    if (contentType.includes("multipart/form-data")) {
      const form = await req.formData();
      const file = form.get("file");
      if (!(file instanceof File)) throw new Error("Missing 'file' in form data");
      filename = file.name || filename;
      mime = file.type || mime;
      base64 = await blobToBase64(file);
    } else {
      const body = await req.json().catch(() => ({}));
      const url: string | undefined = body?.url;
      if (!url) throw new Error("Provide either a file upload or a JSON body { url }");
      const ctrl = new AbortController();
      const timer = setTimeout(() => ctrl.abort(), 25_000);
      const dl = await fetch(url, { signal: ctrl.signal }).catch((e) => {
        throw new Error(`Could not download URL: ${e?.message || e}`);
      });
      clearTimeout(timer);
      const dlType = (dl.headers.get("content-type") || "").toLowerCase();
      if (!dl.ok || (!dlType.startsWith("video/") && !dlType.includes("octet-stream"))) {
        return new Response(JSON.stringify({
          success: false,
          error: "Direct social media URLs are not supported. Please download the video and upload it as a file. Direct .mp4 links from Telegram, WhatsApp, Google Drive, or news sites work automatically.",
          fallback: true,
        }), { status: 200, headers: { ...corsHeaders, "Content-Type": "application/json" } });
      }
      const blob = await dl.blob();
      mime = dlType.startsWith("video/") ? dlType : "video/mp4";
      filename = url.split("/").pop()?.split("?")[0] || "remote-video.mp4";
      base64 = await blobToBase64(blob);
    }

    const result = await callHuggingFace(filename, base64, mime);
    return new Response(JSON.stringify(result), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ success: false, error: e?.message || "Bad request", fallback: true }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
