export type ForensicEvidenceType =
  | "segmentation_mask"
  | "regional_suspicion"
  | "model_attribution";

export interface FaceCropBox {
  frameTimestampSec: number;
  x: number;
  y: number;
  width: number;
  height: number;
  confidence: number;
}

export interface OriginalFrameCoordinates {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

export function mapCropToOriginalFrame(
  crop: FaceCropBox,
  frameWidth: number,
  frameHeight: number,
): OriginalFrameCoordinates {
  const x0 = Math.max(0, Math.min(frameWidth, Math.round(crop.x)));
  const y0 = Math.max(0, Math.min(frameHeight, Math.round(crop.y)));
  const x1 = Math.max(x0, Math.min(frameWidth, Math.round(crop.x + crop.width)));
  const y1 = Math.max(y0, Math.min(frameHeight, Math.round(crop.y + crop.height)));
  return { x0, y0, x1, y1 };
}
