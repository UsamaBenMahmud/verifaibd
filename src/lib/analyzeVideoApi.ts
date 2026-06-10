import { supabase } from "@/integrations/supabase/client";

export type HFNormalisedResult = {
  success: true;
  verdict: "FAKE" | "REAL";
  confidence: number;
  fake_score: number;
  real_score: number;
  frame_probabilities: number[];
  frames_analyzed: number;
  processing_time_ms: number;
  source: "huggingface_fuse_model" | "demo";
};

export type HFFailure = { success: false; error: string; fallback: true };
export type HFResponse = HFNormalisedResult | HFFailure;

export async function analyzeVideo(input: { file?: File; url?: string }): Promise<HFResponse> {
  if (input.file) {
    const form = new FormData();
    form.append("file", input.file);
    const { data, error } = await supabase.functions.invoke<HFResponse>("analyze-video", { body: form });
    if (error || !data) return { success: false, error: error?.message || "Network error", fallback: true };
    return data;
  }
  if (input.url) {
    const { data, error } = await supabase.functions.invoke<HFResponse>("analyze-video", { body: { url: input.url } });
    if (error || !data) return { success: false, error: error?.message || "Network error", fallback: true };
    return data;
  }
  return { success: false, error: "Provide file or url", fallback: true };
}

export type ForensicExplanation = { bangla: string; english: string };

export async function forensicExplain(payload: {
  verdict: "FAKE" | "REAL";
  confidence: number;
  frame_probabilities: number[];
}): Promise<ForensicExplanation> {
  const { data, error } = await supabase.functions.invoke<ForensicExplanation>("forensic-explain", { body: payload });
  if (error || !data) return { bangla: "", english: "" };
  return data;
}

export const DEMO_RESULT: HFNormalisedResult = {
  success: true,
  verdict: "FAKE",
  confidence: 0.943,
  fake_score: 0.943,
  real_score: 0.057,
  frame_probabilities: [0.91, 0.94, 0.89, 0.97, 0.72, 0.88, 0.43, 0.95, 0.93, 0.96, 0.91, 0.87, 0.94, 0.98, 0.89],
  frames_analyzed: 47,
  processing_time_ms: 4247,
  source: "demo",
};

export const DEMO_EXPLANATION: ForensicExplanation = {
  bangla: "এই ভিডিওতে Quad-Dataset EfficientNet-B2 মডেল প্রতিটি ফ্রেমে গড়ে ৯৪.৩% ফেক স্কোর শনাক্ত করেছে। Laplacian HF ফিচার এক্সট্র্যাকশন মুখের অঞ্চলে অস্বাভাবিক টেক্সচার প্যাটার্ন সনাক্ত করেছে যা GAN-জেনারেটেড কন্টেন্টের বৈশিষ্ট্য।",
  english: "The gated feature fusion layer detected strong GAN artifact signatures across 14 of 15 sampled frames. Average fake probability: 87.5%. Recommendation: Do not share this content. File a report with Bangladesh Cyber Crime Unit (02-9512382) and preserve all screenshots and URLs as evidence before reporting.",
};
