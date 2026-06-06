// 5-step animated pipeline shown during the analyzing stage.
import { Upload, Scissors, ScanFace, Crop, Brain } from "lucide-react";

const PIPELINE = [
  { icon: Upload, label: "Upload Received", sub: "File transferred & encrypted" },
  { icon: Scissors, label: "Splitting into Frames", sub: "Extracting frames..." },
  { icon: ScanFace, label: "Face Detection", sub: "Scanning face regions" },
  { icon: Crop, label: "Face Cropping & Alignment", sub: "Normalizing for model input" },
  { icon: Brain, label: "Dual Model Analysis", sub: "EfficientNet-B2 + ViT cross-check" },
] as const;

export function PipelineSteps({ step, elapsed, totalFrames = 47 }: { step: number; elapsed: number; totalFrames?: number }) {
  const liveFrame = Math.max(1, Math.min(totalFrames, Math.floor((elapsed * totalFrames) / 6)));
  return (
    <div className="glass rounded-2xl p-6 sm:p-8">
      <div className="flex items-center justify-between mb-6 flex-wrap gap-2">
        <h2 className="font-display text-xl sm:text-2xl font-bold">
          🧠 AI Pipeline <span className="text-cyan animate-pulse">running…</span>
        </h2>
        <div className="text-xs font-mono text-muted-foreground">{elapsed.toFixed(1)}s elapsed</div>
      </div>
      <div className="grid sm:grid-cols-5 gap-3">
        {PIPELINE.map((s, i) => {
          const done = step > i;
          const active = step === i;
          return (
            <div
              key={s.label}
              className={`relative rounded-xl border p-3 text-center transition ${
                done
                  ? "border-safe/50 bg-safe/5"
                  : active
                    ? "border-cyan bg-cyan/10 glow-cyan"
                    : "border-[color:var(--border)] opacity-50"
              }`}
            >
              <div
                className={`mx-auto h-9 w-9 rounded-full flex items-center justify-center mb-2 ${
                  done ? "bg-safe text-[color:var(--bg-deep)]" : active ? "bg-cyan text-[color:var(--bg-deep)] animate-pulse" : "bg-muted text-muted-foreground"
                }`}
              >
                {done ? "✓" : <s.icon className="h-4 w-4" />}
              </div>
              <div className="text-[11px] font-semibold uppercase tracking-widest">Step {i + 1}</div>
              <div className="text-xs mt-1 font-display font-semibold leading-tight">{s.label}</div>
              <div className="text-[10px] text-muted-foreground mt-1 leading-tight">
                {active && i === 1 ? `Extracting frame ${liveFrame} of ${totalFrames}…` : active && i === 2 ? `${Math.max(1, Math.min(5, Math.ceil(liveFrame / 10)))} faces detected` : s.sub}
              </div>
            </div>
          );
        })}
      </div>
      <div className="mt-5 h-1.5 w-full bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-gradient-to-r from-cyan via-violet to-cyan transition-all duration-700"
          style={{ width: `${Math.min(100, ((step + 1) / PIPELINE.length) * 100)}%` }}
        />
      </div>
    </div>
  );
}
