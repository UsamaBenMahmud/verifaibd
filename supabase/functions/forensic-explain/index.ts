// VerifAI — forensic-explain edge function
// Generates a bilingual (Bangla + English) forensic explanation for a deepfake result.

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

type Payload = {
  verdict: "FAKE" | "REAL";
  confidence: number;
  frame_probabilities: number[];
};

function fallback(payload: Payload): { bangla: string; english: string } {
  const pct = Math.round(payload.confidence * 100);
  const isFake = payload.verdict === "FAKE";
  return {
    bangla: isFake
      ? `Dual EfficientNet-B2 মডেল ${pct}% সম্ভাবনায় এই ভিডিওটিকে ডিপফেক হিসেবে চিহ্নিত করেছে। Laplacian HF ফিচার এক্সট্র্যাকশন মুখের অঞ্চলে GAN-জেনারেটেড টেক্সচার প্যাটার্ন সনাক্ত করেছে।`
      : `Dual EfficientNet-B2 মডেল এই ভিডিওটিকে ${pct}% সম্ভাবনায় বাস্তব হিসেবে চিহ্নিত করেছে। কোনো উল্লেখযোগ্য GAN আর্টিফ্যাক্ট পাওয়া যায়নি, তবে উৎস যাচাই করুন।`,
    english: isFake
      ? `Do not share this content. Save screenshots and the URL as evidence, then file a complaint with Bangladesh Cyber Crime Unit (02-9512382). Under the Cyber Security Act 2023 you may pursue criminal charges; call Women Helpline 109 or Emergency 999 if you need immediate support.`
      : `The clip appears authentic, but always cross-check the source and verify with another outlet before sharing widely.`,
  };
}

async function callGemini(payload: Payload): Promise<{ bangla: string; english: string }> {
  const key = Deno.env.get("GEMINI_API_KEY");
  if (!key) return fallback(payload);

  const maxProb = Math.max(...payload.frame_probabilities);
  const sample = payload.frame_probabilities.slice(0, 12).map((p) => p.toFixed(2)).join(", ");
  const prompt = `A video was analyzed by a deepfake detector.
Result: ${payload.verdict} with ${(payload.confidence * 100).toFixed(0)}% confidence.
Frame probabilities (sample): [${sample}]
Highest fake frame: ${(maxProb * 100).toFixed(0)}%.

Write exactly two paragraphs. Use the labels "BANGLA:" and "ENGLISH:" on separate lines before each paragraph.
BANGLA paragraph (≤80 words): technical explanation in Bangla of what the model found (mention dual EfficientNet-B2 encoders and Laplacian HF features).
ENGLISH paragraph (≤80 words): what the person who found this video should do next${payload.verdict === "FAKE" ? ", including legal options under Bangladesh Cyber Security Act 2023" : ""}.`;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 20_000);
  try {
    const res = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${key}`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }] }),
        signal: ctrl.signal,
      },
    );
    clearTimeout(timer);
    if (!res.ok) return fallback(payload);
    const json = await res.json();
    const text: string = json?.candidates?.[0]?.content?.parts?.[0]?.text || "";
    const bnMatch = text.match(/BANGLA:\s*([\s\S]*?)(?:\n\s*ENGLISH:|$)/i);
    const enMatch = text.match(/ENGLISH:\s*([\s\S]*)$/i);
    const bangla = bnMatch?.[1]?.trim();
    const english = enMatch?.[1]?.trim();
    if (bangla && english) return { bangla, english };
    return fallback(payload);
  } catch {
    clearTimeout(timer);
    return fallback(payload);
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });
  if (req.method !== "POST") {
    return new Response(JSON.stringify({ error: "Method not allowed" }), {
      status: 405,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
  try {
    const body = await req.json();
    const payload: Payload = {
      verdict: body?.verdict === "FAKE" ? "FAKE" : "REAL",
      confidence: typeof body?.confidence === "number" ? body.confidence : 0.5,
      frame_probabilities: Array.isArray(body?.frame_probabilities) ? body.frame_probabilities : [],
    };
    const out = await callGemini(payload);
    return new Response(JSON.stringify(out), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (e: any) {
    return new Response(JSON.stringify({ bangla: "", english: "", error: e?.message || "Bad request" }), {
      status: 200,
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  }
});
