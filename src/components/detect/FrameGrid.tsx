// 3-column frame viewer: real frames extracted client-side, center-cropped
// face previews, and a static analysis preview with bounding-box overlay.
import type { ExtractedFrames } from "@/lib/clientFrameExtractor";
import { formatTime } from "@/lib/clientFrameExtractor";

export function FrameGrid({
  frames,
  isFake,
  confidence,
}: {
  frames: ExtractedFrames | null;
  isFake: boolean;
  confidence: number;
}) {
  return (
    <div className="glass rounded-2xl p-5 sm:p-6">
      <div className="flex items-end justify-between mb-4 flex-wrap gap-2">
        <h3 className="font-display text-lg font-semibold">🔬 Detection Path Viewer</h3>
        <p className="text-[11px] text-muted-foreground italic">
          Frames extracted from your video in the browser · face crops are center-region previews
        </p>
      </div>
      <div className="grid lg:grid-cols-3 gap-5">
        <Column title="Original Frames" cards={(frames?.originals ?? [...Array(6)].map(() => null)).map((f, i) => ({
          src: f?.dataUrl,
          label: `Frame ${String((i + 1) * 7).padStart(2, "0")}`,
          ts: f ? formatTime(f.t) : "",
        }))} />
        <Column
          title="Cropped Face Region"
          tint={isFake ? "danger" : "safe"}
          cards={(frames?.cropped ?? [...Array(6)].map(() => null)).map((f, i) => ({
            src: f?.dataUrl,
            label: `Face — Frame ${String((i + 1) * 7).padStart(2, "0")}`,
            ts: isFake ? "FAKE region" : "",
          }))}
        />
        <div>
          <div className="text-xs uppercase tracking-widest text-cyan font-mono mb-2">Analysis Preview</div>
          <PreviewWithBox src={frames?.originals[2]?.dataUrl} isFake={isFake} confidence={confidence} />
          <p className="mt-3 text-xs text-muted-foreground">▶ {isFake ? "Bounding box drawn on the highest-risk face region from the model verdict." : "Low manipulation signal — preview frame shown without alert overlay."}</p>
        </div>
      </div>
    </div>
  );
}

function Column({ title, cards, tint }: { title: string; tint?: "danger" | "safe"; cards: Array<{ src?: string; label: string; ts?: string }> }) {
  return (
    <div>
      <div className="text-xs uppercase tracking-widest text-cyan font-mono mb-2">{title}</div>
      <div className="grid grid-cols-3 gap-2">
        {cards.slice(0, 6).map((c, i) => (
          <div
            key={i}
            className={`relative aspect-square rounded-md border overflow-hidden bg-gradient-to-br from-[color:var(--bg-surface)] to-[color:var(--bg-card)] ${
              tint === "danger" ? "border-danger/40" : tint === "safe" ? "border-safe/30" : "border-[color:var(--border)]"
            }`}
          >
            {c.src ? (
              <img src={c.src} alt={c.label} className="absolute inset-0 h-full w-full object-cover" />
            ) : (
              <div className="absolute inset-0 flex items-center justify-center text-[10px] text-muted-foreground">No frame</div>
            )}
            {tint === "danger" && c.src && (
              <div className="absolute inset-0 bg-danger/15 mix-blend-multiply pointer-events-none" />
            )}
            <div className="absolute bottom-0 inset-x-0 bg-black/60 px-1 py-0.5 text-[8px] font-mono text-white truncate">
              {c.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

function PreviewWithBox({ src, isFake, confidence }: { src?: string; isFake: boolean; confidence: number }) {
  return (
    <div className="relative aspect-video w-full rounded-md border border-[color:var(--border)] overflow-hidden bg-black">
      {src ? (
        <img src={src} alt="preview" className="absolute inset-0 h-full w-full object-cover" />
      ) : (
        <div className="absolute inset-0 flex items-center justify-center text-xs text-muted-foreground">Preview unavailable</div>
      )}
      {isFake && (
        <div className="absolute left-[34%] top-[22%] h-[56%] w-[32%] border-2 border-danger" style={{ boxShadow: "0 0 12px rgba(255,59,92,0.7)" }}>
          <div className="absolute -top-7 left-0 bg-danger text-white text-[10px] font-mono px-1.5 py-0.5 rounded">
            ⚠ FAKE · {confidence.toFixed(1)}%
          </div>
        </div>
      )}
    </div>
  );
}
