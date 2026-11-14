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

export function spaceRequestData(file: Record<string, unknown>) {
  return [{ video: file, subtitles: null }, true];
}