import { useRef, useState } from "react";
import type {
  ExplainableVideoAnalysis,
  VideoTemporalTimeline,
} from "@/lib/chat/videoTemporal";

function formatTimestamp(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${rem}`;
}

export function ChatVideoTimelineCard({
  timeline,
  videoUrl,
  explainable,
  onSeek,
}: {
  timeline: VideoTemporalTimeline;
  videoUrl?: string;
  explainable?: ExplainableVideoAnalysis;
  onSeek?: (sec: number) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [selectedSec, setSelectedSec] = useState<number | null>(null);
  const [currentTimeSec, setCurrentTimeSec] = useState<number>(0);
  const [showHeatmap, setShowHeatmap] = useState<boolean>(true);
  const [heatmapOpacity, setHeatmapOpacity] = useState<number>(0.45);
  const duration = Math.max(timeline.durationSec, 0.1);

  const activeFrame =
    explainable?.status === "ok" && explainable.frames.length > 0
      ? explainable.frames.reduce((prev, curr) =>
          Math.abs(curr.timestamp_sec - currentTimeSec) < Math.abs(prev.timestamp_sec - currentTimeSec)
            ? curr
            : prev,
        )
      : null;

  const handleSeek = (sec: number) => {
    setSelectedSec(sec);
    if (videoRef.current) {
      videoRef.current.currentTime = sec;
    }
    onSeek?.(sec);
  };

  return (
    <div className="rounded-xl border border-border/60 bg-card/80 p-4 text-sm shadow-sm space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div>
          <h4 className="font-semibold text-foreground">
            EfficientNet-B2 Grad-CAM Model Attribution Heatmap
          </h4>
          <p className="text-xs text-muted-foreground">{timeline.modelName}</p>
        </div>
        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-400">
          Model Attribution
        </span>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">{timeline.disclaimer}</p>

      {videoUrl && (
        <div className="space-y-2">
          <div className="relative overflow-hidden rounded-lg bg-black">
            <video
              ref={videoRef}
              src={videoUrl}
              controls
              onTimeUpdate={(e) => setCurrentTimeSec(e.currentTarget.currentTime)}
              className="w-full max-h-56"
            />
            {activeFrame?.faces.map((face) => {
              const fw = activeFrame.heatmap_shape?.[1] ?? 512;
              const fh = activeFrame.heatmap_shape?.[0] ?? 512;
              const [x, y, w, h] = face.box;
              return (
                <div
                  key={face.track_id}
                  className="pointer-events-none absolute border-2 border-emerald-400"
                  style={{
                    left: `${(x / fw) * 100}%`,
                    top: `${(y / fh) * 100}%`,
                    width: `${(w / fw) * 100}%`,
                    height: `${(h / fh) * 100}%`,
                  }}
                >
                  <span className="bg-emerald-500/90 px-1 text-[10px] font-mono text-black">
                    Track #{face.track_id} ({(face.confidence * 100).toFixed(0)}%)
                  </span>
                  {showHeatmap && (
                    <div
                      className="absolute inset-0 bg-gradient-to-tr from-amber-500/50 via-red-500/60 to-transparent"
                      style={{ opacity: heatmapOpacity }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          {explainable?.status === "ok" && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => setShowHeatmap((v) => !v)}
                className="rounded border border-border px-2 py-1 hover:bg-muted"
              >
                {showHeatmap ? "Hide Model Attribution Heatmap" : "Show Model Attribution Heatmap"}
              </button>
              <label className="flex items-center gap-2 text-muted-foreground">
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
          )}
          {explainable?.status === "ok" && explainable.frames.length > 0 && (
            <div className="flex flex-wrap gap-1.5 pt-1">
              {explainable.frames.map((frame, idx) => (
                <button
                  key={`${frame.timestamp_sec}-${idx}`}
                  type="button"
                  onClick={() => handleSeek(frame.timestamp_sec)}
                  className={`rounded border px-2 py-0.5 font-mono text-[11px] transition ${
                    activeFrame?.timestamp_sec === frame.timestamp_sec
                      ? "border-emerald-400 bg-emerald-500/15 text-emerald-300"
                      : "border-border text-muted-foreground hover:text-foreground"
                  }`}
                >
                  {formatTimestamp(frame.timestamp_sec)} ({frame.faces.length} face
                  {frame.faces.length === 1 ? "" : "s"})
                </button>
              ))}
            </div>
          )}
          {explainable?.status === "inconclusive" && (
            <p className="text-xs text-amber-400">
              INCONCLUSIVE: {explainable.reason ?? "No supported face detected."}
            </p>
          )}
        </div>
      )}

      {/* Visual timeline bar */}
      <div className="space-y-1">
        <div className="relative h-4 w-full overflow-hidden rounded-md bg-muted">
          {timeline.suspiciousSegments.map((seg) => {
            const leftPct = (seg.startSec / duration) * 100;
            const widthPct = Math.max(((seg.endSec - seg.startSec) / duration) * 100, 2);
            return (
              <button
                type="button"
                key={seg.segmentIndex}
                onClick={() => handleSeek(seg.startSec)}
                title={`${formatTimestamp(seg.startSec)} – ${formatTimestamp(seg.endSec)} (peak ${(seg.peakScore * 100).toFixed(1)}%)`}
                className={`absolute top-0 bottom-0 cursor-pointer transition ${
                  selectedSec === seg.startSec ? "bg-amber-400" : "bg-red-500/75 hover:bg-red-400"
                }`}
                style={{ left: `${leftPct}%`, width: `${widthPct}%` }}
              />
            );
          })}
        </div>
        <div className="flex justify-between text-[11px] text-muted-foreground">
          <span>0:00.0</span>
          <span>{formatTimestamp(timeline.durationSec)}</span>
        </div>
      </div>

      {timeline.suspiciousSegments.length === 0 ? (
        <p className="text-xs text-emerald-400">
          No clip windows exceeded the {(timeline.suspicionThreshold * 100).toFixed(0)}% suspicion
          threshold.
        </p>
      ) : (
        <div className="space-y-2">
          <div className="text-xs font-medium text-foreground">
            Suspicious Segments ({timeline.suspiciousSegments.length})
          </div>
          {timeline.suspiciousSegments.map((seg) => (
            <div
              key={seg.segmentIndex}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border/40 bg-background/60 px-3 py-2 text-xs"
            >
              <span className="font-mono font-medium text-foreground">
                {formatTimestamp(seg.startSec)} – {formatTimestamp(seg.endSec)}
              </span>
              <span className="text-muted-foreground">
                Peak: {(seg.peakScore * 100).toFixed(1)}% · Clips: {seg.clipCount} · Frames:{" "}
                {seg.selectedFrameTimestampsSec.map(formatTimestamp).join(", ")}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
