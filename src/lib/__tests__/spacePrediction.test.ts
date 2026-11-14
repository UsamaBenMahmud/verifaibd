import { expect, it } from "vitest";
import { parseSpacePrediction, spaceRequestData } from "../spacePrediction";

it("passes the required face-crop input to the current Space", () => {
  expect(spaceRequestData({ path: "sample.mp4" })).toEqual([{ video: { path: "sample.mp4" }, subtitles: null }, true]);
});
it("keeps the real model's probability and all returned details", () => {
  const details = { status: "success", prediction: "REAL", fake_probability: 0.2938, real_probability: 0.7062, frames_sampled: 16, audio_used: false };
  expect(parseSpacePrediction([{ label: "REAL" }, details])).toEqual({ fake: 0.2938, real: 0.7062, raw: details });
});
it("rejects a model error instead of inventing a verdict", () => {
  expect(() => parseSpacePrediction([null, { status: "error" }])).toThrow("HF_UNAVAILABLE");
  expect(() => parseSpacePrediction(["No result"])).toThrow("HF_UNAVAILABLE");
});