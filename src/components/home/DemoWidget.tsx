import { useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Sparkles, Link2, Play, ShieldCheck } from "lucide-react";
import { toast } from "sonner";
import { isValidUrl } from "@/lib/detectApi";

const SAMPLES = [
  { label: "Politician (sample)", url: "https://www.w3schools.com/html/mov_bbb.mp4" },
  { label: "News clip (sample)", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ForBiggerJoyrides.mp4" },
  { label: "Interview (sample)", url: "https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/ElephantsDream.mp4" },
];

export function DemoWidget() {
  const navigate = useNavigate();
  const [url, setUrl] = useState("");

  const run = (target?: string) => {
    const u = (target ?? url).trim();
    if (!u) return toast.error("Paste a video URL or pick a sample");
    if (!isValidUrl(u)) return toast.error("That doesn't look like a valid URL");
    navigate({ to: "/detect", search: { url: u } });
  };

  let host = "";
  try { host = url ? new URL(url).host : ""; } catch { host = ""; }

  return (
    <section className="mx-auto max-w-7xl px-6 pt-4">
      <div className="glass-strong rounded-2xl p-6 sm:p-7 border border-cyan/40 relative overflow-hidden">
        <div className="absolute -top-20 -right-20 h-60 w-60 rounded-full bg-cyan/10 blur-3xl pointer-events-none" />
        <div className="relative flex items-start justify-between gap-3 flex-wrap">
          <div>
            <div className="inline-flex items-center gap-2 text-[10px] font-mono uppercase tracking-widest text-cyan border border-cyan/40 rounded px-2 py-1">
              <Sparkles className="h-3 w-3" /> Try AI Detection Demo
            </div>
            <h3 className="mt-3 font-display text-xl sm:text-2xl font-bold">Paste a video URL — get a live trust score</h3>
            <p className="text-sm text-muted-foreground mt-1">Runs the real EfficientNet-B2 + ViT pipeline on /detect. ~6 seconds end-to-end.</p>
          </div>
          <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-safe">
            <ShieldCheck className="h-3.5 w-3.5" /> Live model
          </div>
        </div>

        <div className="relative mt-5 flex flex-col sm:flex-row gap-2">
          <div className="flex-1 flex items-center gap-2 rounded-md bg-[color:var(--bg-deep)] border border-[color:var(--border)] focus-within:border-cyan focus-within:ring-2 focus-within:ring-cyan/30 px-3">
            <Link2 className="h-4 w-4 text-muted-foreground shrink-0" />
            <input
              value={url}
              onChange={(e) => setUrl(e.target.value.slice(0, 600))}
              placeholder="https://example.com/video.mp4"
              className="flex-1 bg-transparent py-2.5 text-sm outline-none"
              onKeyDown={(e) => { if (e.key === "Enter") run(); }}
            />
          </div>
          <button
            onClick={() => run()}
            className="inline-flex items-center justify-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-5 py-2.5 text-sm font-bold glow-cyan hover:glow-cyan-strong transition"
          >
            <Play className="h-4 w-4" /> Run Analysis
          </button>
        </div>

        <div className="relative mt-3 flex items-center gap-2 flex-wrap">
          <span className="text-[11px] font-mono uppercase tracking-widest text-muted-foreground">Or try a sample:</span>
          {SAMPLES.map((s) => (
            <button
              key={s.url}
              onClick={() => run(s.url)}
              className="text-[11px] font-mono px-2 py-1 rounded border border-cyan/30 text-cyan hover:bg-cyan/10 transition"
            >
              {s.label}
            </button>
          ))}
        </div>

        {host && (
          <div className="relative mt-4 rounded-lg border border-cyan/20 bg-cyan/5 px-3 py-2 text-xs font-mono text-cyan/90">
            Ready to analyze <span className="font-bold">{host}</span> → click Run Analysis.
          </div>
        )}
      </div>
    </section>
  );
}
