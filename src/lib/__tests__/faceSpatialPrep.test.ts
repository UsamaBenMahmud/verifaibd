import { describe, expect, it } from "vitest";
import { mapCropToOriginalFrame, type FaceCropBox } from "@/lib/chat/faceSpatialPrep";

describe("faceSpatialPrep", () => {
  it("maps face crop coordinates back to original frame bounds", () => {
    const crop: FaceCropBox = {
      frameTimestampSec: 1.5,
      x: 208,
      y: 134,
      width: 130,
      height: 193,
      confidence: 0.8993,
    };
    expect(mapCropToOriginalFrame(crop, 512, 512)).toEqual({
      x0: 208,
      y0: 134,
      x1: 338,
      y1: 327,
    });
  });

  it("clamps out-of-bounds crop coordinates to frame dimensions", () => {
    const crop: FaceCropBox = {
      frameTimestampSec: 0,
      x: -10,
      y: 450,
      width: 100,
      height: 100,
      confidence: 0.75,
    };
    expect(mapCropToOriginalFrame(crop, 512, 512)).toEqual({
      x0: 0,
      y0: 450,
      x1: 90,
      y1: 512,
    });
  });
});
