import { normalizeSpaceOutput } from "./report";

/** Keep both Gradio outputs; a model error must never become a verdict. */
export function parseSpacePrediction(outputs: unknown[]): { fake: number; real: number; raw: unknown } {
  const details = outputs[1];
  if (details && typeof details === "object" && (details as { status?: string }).status === "error") {
    throw new Error("HF_UNAVAILABLE:The model could not process this media.");
  }
  const raw = details && typeof details === "object" ? details : outputs[0];
  const report = normalizeSpaceOutput(raw, "aahsann/verifai-deepfake-detector");
  if (!report) throw new Error("HF_UNAVAILABLE:The model returned no valid probability.");
  return { fake: report.score, real: Number((1 - report.score).toFixed(4)), raw };
}

export function spaceRequestData(file: Record<string, unknown>, inputType = "video") {
  return [inputType === "file" ? file : { video: file, subtitles: null }, true];
}

/** Resolve the advertised contract instead of assuming the Space's UI never changes. */
export function spaceContract(config: { dependencies?: Array<{ api_name?: string; inputs?: number[] }>; components?: Array<{ id: number; type: string }> }) {
  const endpoint = config.dependencies?.find((d) => d.api_name === "analyze") ?? config.dependencies?.find((d) => d.api_name === "predict");
  const input = config.components?.find((c) => c.id === endpoint?.inputs?.[0]);
  if (!endpoint?.api_name || !input || !["file", "video"].includes(input.type)) throw new Error("HF_UNAVAILABLE:Unsupported model input contract");
  return { endpoint: endpoint.api_name, inputType: input.type };
}