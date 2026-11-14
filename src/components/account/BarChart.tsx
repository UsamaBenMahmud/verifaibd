/** Simple 30-day bar chart from real per-day counts. */
export function DayBars({ days, label }: { days: Record<string, number>; label: string }) {
  const list = Array.from({ length: 30 }, (_, i) => new Date(Date.now() - (29 - i) * 864e5).toISOString().slice(0, 10));
  const max = Math.max(1, ...list.map((d) => days[d] ?? 0));
  return (
    <div className="flex gap-1 items-end h-24" role="img" aria-label={label}>
      {list.map((d) => <div key={d} title={`${d}: ${days[d] ?? 0}`} className={`flex-1 rounded-sm ${days[d] ? "bg-primary" : "bg-muted"}`} style={{ height: `${days[d] ? Math.max(6, ((days[d] ?? 0) / max) * 100) : 4}%` }} />)}
    </div>
  );
}
export function MixBar({ mix, labels }: { mix: Record<string, number>; labels: { fake: string; real: string; uncertain: string } }) {
  const total = (mix.fake ?? 0) + (mix.real ?? 0) + (mix.uncertain ?? 0);
  if (!total) return null;
  const seg = (k: "fake" | "real" | "uncertain", cls: string) => (mix[k] ? <div className={cls} style={{ width: `${(mix[k] / total) * 100}%` }} /> : null);
  return (
    <div>
      <div className="flex h-3 rounded-full overflow-hidden">{seg("fake", "bg-fake")}{seg("uncertain", "bg-uncertain")}{seg("real", "bg-real")}</div>
      <p className="mt-2 text-xs text-muted-foreground">{labels.fake} {mix.fake ?? 0} · {labels.uncertain} {mix.uncertain ?? 0} · {labels.real} {mix.real ?? 0}</p>
    </div>
  );
}
