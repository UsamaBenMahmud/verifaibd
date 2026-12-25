import { useState } from "react";
import { AlertTriangle, CheckCircle2, HelpCircle, Info } from "lucide-react";
import { SmoothHeatmapCanvas } from "./SmoothHeatmapCanvas";
import type { ChatImageAnalysisPayload, ChatLanguage } from "@/lib/chat/types";

function getHumanFriendlyResult(result: ChatImageAnalysisPayload) {
  if (result.model_disagreement) {
    return {
      title: "We Couldn't Confirm This Image",
      explanation:
        "Different detection models found different signals. More verification is needed before deciding whether this image is authentic, AI-generated or edited.",
      tone: "border-amber-500/40 bg-amber-500/10 text-amber-300",
      Icon: AlertTriangle,
    };
  }
  if (result.authenticity_assessment === "LIKELY_AI_GENERATED") {
    return {
      title: "Likely AI-Generated",
      explanation: "The image shows strong signals associated with AI-generated content.",
      tone: "border-red-500/40 bg-red-500/10 text-red-300",
      Icon: AlertTriangle,
    };
  }
  if (result.forensic_verdict === "POSSIBLE_MANIPULATION") {
    return {
      title: "Possible Image Manipulation",
      explanation:
        "The analysis found signals that may indicate changes to the original image. This does not prove that the image was edited.",
      tone: "border-amber-500/40 bg-amber-500/10 text-amber-300",
      Icon: AlertTriangle,
    };
  }
  if (result.authenticity_assessment === "LIKELY_HUMAN_CAPTURED") {
    return {
      title: "Likely an Original Image",
      explanation:
        "The available detection models found no strong signs of AI generation or manipulation.",
      tone: "border-emerald-500/40 bg-emerald-500/10 text-emerald-300",
      Icon: CheckCircle2,
    };
  }
  return {
    title: "Analysis Incomplete",
    explanation: "The detection models could not complete the analysis. Please try again later.",
    tone: "border-border bg-muted/40 text-muted-foreground",
    Icon: HelpCircle,
  };
}

function formatSignal(prob: number | null | undefined): string {
  if (prob === null || prob === undefined) return "Unavailable";
  return `${(prob * 100).toFixed(1)}%`;
}

export function ChatImageReportCard({
  result,
  fileName,
  previewUrl,
  lang,
}: {
  result: ChatImageAnalysisPayload;
  fileName?: string;
  previewUrl?: string;
  lang: ChatLanguage;
}) {
  const [viewMode, setViewMode] = useState<"thermal" | "original" | "side-by-side">(
    result.heatmap ? "thermal" : "original",
  );
  const [heatmapOpacity, setHeatmapOpacity] = useState(0.5);

  const summary = getHumanFriendlyResult(result);
  const { Icon } = summary;
  const aiSignal = formatSignal(result.ai_generated_probability);
  const manipSignal = formatSignal(result.manipulation_probability);
  const faceText =
    result.face_manipulation_assessment?.label_en ?? "No strong face manipulation signal";

  return (
    <div className="mt-3 rounded-xl border border-border bg-card/80 p-4 text-sm space-y-4">
      {/* Primary Human-Friendly Result */}
      <div className={`rounded-lg border p-3.5 ${summary.tone}`}>
        <div className="flex items-start gap-2.5">
          <Icon className="h-5 w-5 shrink-0 mt-0.5" aria-hidden />
          <div className="space-y-1">
            <h4 className="font-semibold text-base text-foreground">{summary.title}</h4>
            <p className="text-xs leading-relaxed text-foreground/85">{summary.explanation}</p>
          </div>
        </div>
      </div>

      {/* Independent Detection Signals */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
        <div className="rounded-lg border border-border/60 bg-background/50 p-2.5 space-y-0.5">
          <div className="text-muted-foreground">AI-Generated Detection</div>
          <div className="font-mono font-semibold text-foreground">Model Signal: {aiSignal}</div>
          <div className="text-[11px] text-muted-foreground">Whole-image AI synthesis check</div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/50 p-2.5 space-y-0.5">
          <div className="text-muted-foreground">Image Manipulation Detection</div>
          <div className="font-mono font-semibold text-foreground">Model Signal: {manipSignal}</div>
          <div className="text-[11px] text-muted-foreground">General tampering & edit check</div>
        </div>
        <div className="rounded-lg border border-border/60 bg-background/50 p-2.5 space-y-0.5">
          <div className="text-muted-foreground">Face Manipulation Detection</div>
          <div className="font-medium text-foreground">{faceText}</div>
          <div className="text-[11px] text-muted-foreground">Facial region screening</div>
        </div>
      </div>

      {/* Thermal Heatmap Section */}
      {(previewUrl || result.heatmap) && (
        <div className="space-y-2 rounded-lg border border-border/60 bg-background/40 p-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-medium text-foreground">Visual Inspection</span>
            {result.heatmap && (
              <div className="flex flex-wrap gap-1">
                {(["original", "thermal", "side-by-side"] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    className={`rounded-md border px-2 py-0.5 text-[11px] transition ${
                      viewMode === mode
                        ? "border-cyan bg-cyan/15 text-cyan"
                        : "border-border text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    {mode === "original"
                      ? "Original Image"
                      : mode === "thermal"
                        ? "Thermal Heatmap"
                        : "Side-by-side"}
                  </button>
                ))}
              </div>
            )}
          </div>

          {viewMode === "side-by-side" && result.heatmap ? (
            <div className="grid grid-cols-2 gap-2">
              <div className="relative overflow-hidden rounded-lg border border-border bg-background/60">
                {previewUrl ? (
                  <img
                    src={previewUrl}
                    alt={fileName ?? "Original image"}
                    className="block h-auto w-full object-contain"
                  />
                ) : (
                  <div className="flex h-32 items-center justify-center text-[11px] text-muted-foreground">
                    Original
                  </div>
                )}
              </div>
              <div className="relative overflow-hidden rounded-lg border border-border bg-background/60">
                {previewUrl && (
                  <img
                    src={previewUrl}
                    alt={fileName ?? "Thermal overlay"}
                    className="block h-auto w-full object-contain"
                  />
                )}
                <SmoothHeatmapCanvas
                  cells={result.heatmap.cells}
                  rows={result.heatmap.rows}
                  cols={result.heatmap.cols}
                  opacity={heatmapOpacity}
                />
              </div>
            </div>
          ) : (
            <div className="relative mx-auto w-full max-w-[280px] overflow-hidden rounded-lg border border-border bg-background/60">
              {previewUrl ? (
                <img
                  src={previewUrl}
                  alt={fileName ?? "Uploaded forensic image preview"}
                  className="block h-auto w-full object-contain"
                />
              ) : (
                <div className="flex h-40 w-full items-center justify-center text-[11px] text-muted-foreground">
                  {lang === "bn" ? "সেশন প্রিভিউ" : "Session preview only"}
                </div>
              )}
              {viewMode === "thermal" && result.heatmap && (
                <SmoothHeatmapCanvas
                  cells={result.heatmap.cells}
                  rows={result.heatmap.rows}
                  cols={result.heatmap.cols}
                  opacity={heatmapOpacity}
                />
              )}
            </div>
          )}

          {result.heatmap && (
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>Highlighted areas show regions with stronger spatial signals.</span>
                <label className="flex items-center gap-1.5">
                  Opacity
                  <input
                    type="range"
                    min={0.1}
                    max={0.9}
                    step={0.05}
                    value={heatmapOpacity}
                    onChange={(e) => setHeatmapOpacity(Number(e.target.value))}
                  />
                </label>
              </div>
              <div className="flex items-center gap-2 text-[10px] font-mono text-muted-foreground">
                <span>LOW RESPONSE</span>
                <div
                  className="h-2 flex-1 rounded-full"
                  style={{
                    background:
                      "linear-gradient(90deg, #0d0829 0%, #1e40af 20%, #06b6d4 42%, #22c55e 58%, #eab308 75%, #ef4444 90%, #fffadc 100%)",
                  }}
                />
                <span>HIGH RESPONSE</span>
              </div>
              <p className="text-[11px] text-muted-foreground">
                This heuristic visualization is not proof of manipulation and is not a neural
                pixel-level segmentation mask.
              </p>
            </div>
          )}
        </div>
      )}

      {/* Expandable Technical Analysis Details */}
      <details className="rounded-lg border border-border/50 bg-background/30 px-3 py-2 text-xs">
        <summary className="cursor-pointer font-medium text-muted-foreground hover:text-foreground flex items-center gap-1.5">
          <Info className="h-3.5 w-3.5" aria-hidden />
          Technical Analysis Details
        </summary>
        <div className="mt-2 space-y-1 font-mono text-[11px] text-muted-foreground">
          {fileName && <div>File: {fileName}</div>}
          <div>
            Resolution: {result.width} × {result.height} ({result.format})
          </div>
          {result.model_info?.model_id && <div>Models: {result.model_info.model_id}</div>}
          <div>
            Confidence:{" "}
            {result.confidence !== null && result.confidence !== undefined
              ? `${Math.round(result.confidence * 100)}%`
              : "N/A (models disagreed or unavailable)"}
          </div>
          <div>
            {result.credit_preview.estimated_credits} cr preview · 0 deducted · VerifAI Research
            Checkpoint
          </div>
        </div>
      </details>
    </div>
  );
}
