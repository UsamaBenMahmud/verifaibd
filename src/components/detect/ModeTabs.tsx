// Mode tabs for /detect — both VIDEO and IMAGE are fully wired to real models.
export type DetectMode = "video" | "image";

export function ModeTabs({ mode, onChange }: { mode: DetectMode; onChange: (m: DetectMode) => void }) {
  const tabs: Array<{ k: DetectMode; label: string }> = [
    { k: "video", label: "🎬 VIDEO" },
    { k: "image", label: "🖼️ IMAGE" },
  ];
  return (
    <div className="grid grid-cols-2 gap-2 mb-5 max-w-md">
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
