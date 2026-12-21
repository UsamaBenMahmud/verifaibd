import { describe, expect, it } from "vitest";
import {
  buildClipWindows,
  buildVideoTemporalTimeline,
  groupSuspiciousSegments,
  type VideoClipWindow,
} from "@/lib/chat/videoTemporal";

describe("videoTemporal", () => {
  it("builds bounded overlapping clip windows", () => {
    const windows = buildClipWindows(10, 3, 1.5, 20);
    expect(windows.length).toBeGreaterThan(3);
    expect(windows[0]).toEqual({
      clipIndex: 0,
      startSec: 0,
      endSec: 3,
      representativeFrameSec: 1.5,
    });
    const bounded = buildClipWindows(120, 3, 1.5, 5);
    expect(bounded).toHaveLength(5);
  });

  it("returns empty suspiciousSegments for genuine video clips", () => {
    const clips: VideoClipWindow[] = [
      { clipIndex: 0, startSec: 0, endSec: 3, deepfakeScore: 0.12, faceDetected: true, representativeFrameSec: 1.5 },
      { clipIndex: 1, startSec: 1.5, endSec: 4.5, deepfakeScore: 0.25, faceDetected: true, representativeFrameSec: 3.0 },
    ];
    const timeline = buildVideoTemporalTimeline(clips, 4.5, 0.6);
    expect(timeline.kind).toBe("clip_level_suspicion");
    expect(timeline.suspiciousSegments).toHaveLength(0);
    expect(timeline.overallMaxScore).toBe(0.25);
  });

  it("groups overlapping suspicious clips into contiguous segments", () => {
    const clips: VideoClipWindow[] = [
      { clipIndex: 0, startSec: 0, endSec: 3, deepfakeScore: 0.2, faceDetected: true, representativeFrameSec: 1.5 },
      { clipIndex: 1, startSec: 1.5, endSec: 4.5, deepfakeScore: 0.78, faceDetected: true, representativeFrameSec: 3.0 },
      { clipIndex: 2, startSec: 3.0, endSec: 6.0, deepfakeScore: 0.85, faceDetected: true, representativeFrameSec: 4.5 },
      { clipIndex: 3, startSec: 10.0, endSec: 13.0, deepfakeScore: 0.66, faceDetected: true, representativeFrameSec: 11.5 },
    ];
    const segments = groupSuspiciousSegments(clips, 0.6, 1.0);
    expect(segments).toHaveLength(2);
    expect(segments[0]).toMatchObject({
      segmentIndex: 0,
      startSec: 1.5,
      endSec: 6.0,
      peakScore: 0.85,
      clipCount: 2,
      selectedFrameTimestampsSec: [3.0, 4.5],
    });
    expect(segments[1]).toMatchObject({
      segmentIndex: 1,
      startSec: 10.0,
      endSec: 13.0,
      peakScore: 0.66,
      clipCount: 1,
      selectedFrameTimestampsSec: [11.5],
    });
  });
});
