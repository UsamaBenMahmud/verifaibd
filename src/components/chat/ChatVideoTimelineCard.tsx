import { useRef, useState } from "react";
import type { VideoTemporalTimeline } from "@/lib/chat/videoTemporal";

function formatTimestamp(sec: number): string {
  const mins = Math.floor(sec / 60);
  const rem = (sec % 60).toFixed(1).padStart(4, "0");
  return `${mins}:${rem}`;
}

export function ChatVideoTimelineCard({
  timeline,
  videoUrl,
  onSeek,
}: {
  timeline: VideoTemporalTimeline;
  videoUrl?: string;
  onSeek?: (sec: number) => void;
}) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [selectedSec, setSelectedSec] = useState<number | null>(null);
  const duration = Math.max(timeline.durationSec, 0.1);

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
          <h4 className="font-semibold text-foreground">Video Temporal Suspicion Timeline</h4>
          <p className="text-xs text-muted-foreground">{timeline.modelName}</p>
        </div>
        <span className="rounded-full bg-amber-500/15 px-2.5 py-0.5 text-xs font-medium text-amber-400">
          Clip-Level Suspicion
        </span>
      </div>

      <p className="text-xs text-muted-foreground leading-relaxed">{timeline.disclaimer}</p>

      {videoUrl && (
        <video
          ref={videoRef}
          src={videoUrl}
          controls
          className="w-full max-h-56 rounded-lg bg-black"
        />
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
