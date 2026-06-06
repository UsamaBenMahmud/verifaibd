// Mode tabs for /detect — VIDEO is fully wired; IMAGE/AUDIO show an honest
// "routed through the video pipeline" notice until dedicated models are added.
import { Video, ImageIcon, AudioLines } from "lucide-react";

export type DetectMode = "video" | "image" | "audio";

export function ModeTabs({ mode, onChange }: { mode: DetectMode; onChange: (m: DetectMode) => void }) {
  const tabs: Array<{ k: DetectMode; icon: any; label: string }> = [
    { k: "video", icon: Video, label: "🎬 VIDEO" },
    { k: "image", icon: ImageIcon, label: "🖼️ IMAGE" },
    { k: "audio", icon: AudioLines, label: "🔊 AUDIO" },
  ];
  return (
    <div className="grid grid-cols-3 gap-2 mb-5">
      {tabs.map(({ k, label }) => {
        const active = mode === k;
        return (
          <button
            key={k}
            onClick={() => onChange(k)}
            className={`rounded-lg border px-3 py-2.5 text-sm font-semibold transition ${
              active
                ? "border-cyan bg-cyan/15 text-cyan glow-cyan"
                : "border-[color:var(--border)] text-muted-foreground hover:border-cyan/40"
            }`}
          >
            {label}
          </button>
        );
      })}
    </div>
  );
}

export function NonVideoNotice({ mode }: { mode: DetectMode }) {
  if (mode === "video") return null;
  return (
    <div className="mb-4 rounded-md border border-warning/40 bg-warning/5 px-3 py-2.5 text-xs text-warning">
      <strong>{mode === "image" ? "🖼️ Image" : "🔊 Audio"} mode preview.</strong> A dedicated{" "}
      {mode === "image" ? "image" : "audio"}-only model is on the roadmap. Uploads are currently routed through the video deepfake pipeline (frames-only analysis) so you still get a verdict, but the dual-model cross-check applies to facial-frame patterns only.
    </div>
  );
}
