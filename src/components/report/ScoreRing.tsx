import { useEffect, useState } from "react";

/** Animated ring showing the fake probability (0..1). */
export function ScoreRing({ value, colorClass, label }: { value: number; colorClass: string; label: string }) {
  const [v, setV] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => setV(value));
    return () => cancelAnimationFrame(id);
  }, [value]);
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <div className="relative h-36 w-36 shrink-0" role="img" aria-label={`${label}: ${(value * 100).toFixed(1)}%`}>
      <svg viewBox="0 0 120 120" className="h-full w-full -rotate-90">
        <circle cx="60" cy="60" r={r} fill="none" strokeWidth="10" className="stroke-muted" />
        <circle
          cx="60" cy="60" r={r} fill="none" strokeWidth="10" strokeLinecap="round"
          className={`${colorClass} transition-[stroke-dashoffset] duration-1000 ease-out motion-reduce:transition-none`}
          stroke="currentColor" strokeDasharray={c} strokeDashoffset={c * (1 - v)}
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <div className="font-display text-3xl font-bold">{(value * 100).toFixed(1)}%</div>
          <div className="text-[11px] text-muted-foreground">{label}</div>
        </div>
      </div>
    </div>
  );
}
