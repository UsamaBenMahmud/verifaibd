export interface VideoClipWindow {
  clipIndex: number;
  startSec: number;
  endSec: number;
  /** Clip-level deepfake probability from aahsann/verifai-deepfake-detector [0, 1] */
  deepfakeScore: number;
  faceDetected: boolean;
  /** Timestamp of the representative frame extracted from this clip */
  representativeFrameSec: number;
}

export interface SuspiciousSegment {
  segmentIndex: number;
  startSec: number;
  endSec: number;
  peakScore: number;
  meanScore: number;
  clipCount: number;
  selectedFrameTimestampsSec: number[];
}

export interface VideoTemporalTimeline {
  kind: "clip_level_suspicion";
  disclaimer: string;
  modelName: string;
  durationSec: number;
  clipCount: number;
  suspicionThreshold: number;
  overallMaxScore: number;
  clips: VideoClipWindow[];
  suspiciousSegments: SuspiciousSegment[];
}

export function buildClipWindows(
  durationSec: number,
  clipDurationSec = 3.0,
  strideSec = 1.5,
  maxClips = 20,
): Array<{ clipIndex: number; startSec: number; endSec: number; representativeFrameSec: number }> {
  if (durationSec <= 0 || clipDurationSec <= 0 || strideSec <= 0) {
    return [];
  }
  const windows: Array<{
    clipIndex: number;
    startSec: number;
    endSec: number;
    representativeFrameSec: number;
  }> = [];

  let start = 0;
  let idx = 0;
  while (start < durationSec && idx < maxClips) {
    const end = Math.min(durationSec, start + clipDurationSec);
    windows.push({
      clipIndex: idx,
      startSec: Number(start.toFixed(2)),
      endSec: Number(end.toFixed(2)),
      representativeFrameSec: Number(((start + end) / 2).toFixed(2)),
    });
    if (end >= durationSec) break;
    start += strideSec;
    idx += 1;
  }
  return windows;
}

export function groupSuspiciousSegments(
  clips: VideoClipWindow[],
  suspicionThreshold = 0.6,
  mergeGapSec = 1.0,
): SuspiciousSegment[] {
  const suspicious = [...clips]
    .filter((c) => c.deepfakeScore >= suspicionThreshold)
    .sort((a, b) => a.startSec - b.startSec);

  if (suspicious.length === 0) return [];

  const groups: VideoClipWindow[][] = [[suspicious[0]]];
  for (let i = 1; i < suspicious.length; i += 1) {
    const current = suspicious[i];
    const lastGroup = groups[groups.length - 1];
    const lastClip = lastGroup[lastGroup.length - 1];
    if (current.startSec <= lastClip.endSec + mergeGapSec) {
      lastGroup.push(current);
    } else {
      groups.push([current]);
    }
  }

  return groups.map((group, index) => {
    const startSec = Math.min(...group.map((c) => c.startSec));
    const endSec = Math.max(...group.map((c) => c.endSec));
    const peakScore = Math.max(...group.map((c) => c.deepfakeScore));
    const meanScore = group.reduce((acc, c) => acc + c.deepfakeScore, 0) / group.length;
    const selectedFrameTimestampsSec = Array.from(
      new Set(group.map((c) => c.representativeFrameSec)),
    ).sort((a, b) => a - b);

    return {
      segmentIndex: index,
      startSec: Number(startSec.toFixed(2)),
      endSec: Number(endSec.toFixed(2)),
      peakScore: Number(peakScore.toFixed(4)),
      meanScore: Number(meanScore.toFixed(4)),
      clipCount: group.length,
      selectedFrameTimestampsSec,
    };
  });
}

export function buildVideoTemporalTimeline(
  clips: VideoClipWindow[],
  durationSec: number,
  suspicionThreshold = 0.6,
  modelName = "aahsann/verifai-deepfake-detector",
): VideoTemporalTimeline {
  const suspiciousSegments = groupSuspiciousSegments(clips, suspicionThreshold);
  const overallMaxScore =
    clips.length > 0 ? Math.max(...clips.map((c) => c.deepfakeScore)) : 0;

  return {
    kind: "clip_level_suspicion",
    disclaimer:
      "Clip-level deepfake suspicion timeline from overlapping video windows — " +
      "not confirmed frame-accurate temporal forgery localization.",
    modelName,
    durationSec: Number(durationSec.toFixed(2)),
    clipCount: clips.length,
    suspicionThreshold,
    overallMaxScore: Number(overallMaxScore.toFixed(4)),
    clips,
    suspiciousSegments,
  };
}
