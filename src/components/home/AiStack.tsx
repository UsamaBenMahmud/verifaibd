// Our AI Stack transparency section: 4 dataset/model cards + pipeline diagram.
import { ArrowRight } from "lucide-react";

const CARDS = [
  { icon: "📊", badge: "TRAINING DATA", badgeColor: "text-cyan border-cyan/40 bg-cyan/10", title: "FaceForensics++", body: "World's most-cited facial manipulation benchmark — 1M+ samples across face2face, faceswap, deepfakes, NeuralTextures manipulation methods." },
  { icon: "🎭", badge: "TRAINING DATA", badgeColor: "text-violet border-violet/40 bg-violet/10", title: "CelebDF v2", body: "High-quality celebrity deepfake dataset — 590 real + 5,639 synthetic videos. Designed to defeat earlier-generation detectors." },
  { icon: "⚡", badge: "DETECTION MODEL", badgeColor: "text-safe border-safe/40 bg-safe/10", title: "EfficientNet-B2", body: "Primary vision model. Analyzes 847 facial landmarks for GAN artifacts, blending boundaries, and texture inconsistencies. 92.1% accuracy." },
  { icon: "🔬", badge: "DETECTION MODEL", badgeColor: "text-warning border-warning/40 bg-warning/10", title: "Vision Transformer (ViT)", body: "Attention-based transformer. Detects unnatural blink patterns, periocular anomalies, and face boundary asymmetry invisible to EfficientNet. 94.3% accuracy." },
];

const PIPELINE = ["Upload", "Frame Split", "Face Detect", "EfficientNet-B2", "ViT", "Ensemble", "Trust Score"];

export function AiStack() {
  return (
    <section className="mx-auto max-w-7xl px-4 sm:px-6 py-16">
      <div className="text-center">
        <span className="inline-block text-xs font-mono uppercase tracking-widest text-cyan border border-cyan/40 rounded px-3 py-1">Our AI Stack</span>
        <h2 className="mt-4 font-display text-3xl sm:text-4xl font-bold">Four layers of detection. One verdict you can trust.</h2>
      </div>
      <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {CARDS.map((c) => (
          <div key={c.title} className="glass rounded-xl p-5 hover:border-cyan/40 transition">
            <div className="text-3xl mb-3">{c.icon}</div>
            <span className={`inline-block text-[10px] font-mono uppercase tracking-widest px-2 py-0.5 rounded border ${c.badgeColor}`}>{c.badge}</span>
            <h3 className="mt-3 font-display font-semibold text-lg">{c.title}</h3>
            <p className="mt-2 text-sm text-muted-foreground leading-relaxed">{c.body}</p>
          </div>
        ))}
      </div>

      <div className="mt-10 glass-strong rounded-xl p-6">
        <div className="flex flex-col md:flex-row md:items-center md:justify-center gap-2 md:gap-1 flex-wrap">
          {PIPELINE.map((p, i) => (
            <div key={p} className="flex items-center gap-2 justify-center">
              <div className="rounded-md border border-cyan/40 bg-cyan/5 px-3 py-2 text-xs sm:text-sm font-mono font-semibold text-cyan whitespace-nowrap">{p}</div>
              {i < PIPELINE.length - 1 && <ArrowRight className="h-4 w-4 text-cyan shrink-0 rotate-90 md:rotate-0" />}
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
