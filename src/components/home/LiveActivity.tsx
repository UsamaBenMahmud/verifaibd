import { useEffect, useState } from "react";
import { Activity, ScanLine, MessageSquare } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { getRecentActivity, type ActivityItem } from "@/lib/activity.functions";

function relTime(iso: string) {
  const diff = Date.now() - new Date(iso).getTime();
  const s = Math.floor(diff / 1000);
  if (s < 60) return `${s}s ago`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min ago`;
  const h = Math.floor(m / 60);
  if (h < 24) return `${h}h ago`;
  const d = Math.floor(h / 24);
  return `${d}d ago`;
}

function scoreClass(score: number | null) {
  if (score === null) return "text-muted-foreground border-[color:var(--border)]";
  if (score < 30) return "text-danger border-danger/40 bg-danger/10";
  if (score < 60) return "text-warning border-warning/40 bg-warning/10";
  return "text-safe border-safe/40 bg-safe/10";
}

export function LiveActivity() {
  const fetchActivity = useServerFn(getRecentActivity);
  const [items, setItems] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetchActivity()
        .then((data) => { if (!cancelled) { setItems(data); setLoading(false); } })
        .catch(() => { if (!cancelled) setLoading(false); });
    };
    load();
    const id = setInterval(load, 30 * 1000);
    return () => { cancelled = true; clearInterval(id); };
  }, [fetchActivity]);

  return (
    <div className="glass rounded-xl p-5 h-full">
      <div className="flex items-center justify-between gap-2 mb-4">
        <h3 className="font-display font-semibold flex items-center gap-2">
          <Activity className="h-4 w-4 text-cyan" /> Live AI Activity
        </h3>
        <span className="inline-flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-widest text-safe">
          <span className="h-1.5 w-1.5 rounded-full bg-safe animate-pulse" /> Supabase · auto-refresh 30s
        </span>
      </div>
      {loading ? (
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-12 rounded-lg border border-[color:var(--border)] animate-pulse bg-[color:var(--bg-surface)]/40" />
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="text-sm text-muted-foreground py-8 text-center">No recent activity yet — be the first to scan.</div>
      ) : (
        <ul className="space-y-2 max-h-[420px] overflow-auto pr-1">
          {items.map((it) => (
            <li key={`${it.kind}-${it.id}`} className="flex items-center gap-3 rounded-lg border border-[color:var(--border)] px-3 py-2.5 hover:border-cyan/40 transition">
              {it.kind === "detection" ? (
                <>
                  <div className="h-8 w-8 rounded-md bg-cyan/10 border border-cyan/30 flex items-center justify-center shrink-0">
                    <ScanLine className="h-4 w-4 text-cyan" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold capitalize">{it.content_type} analyzed</div>
                    <div className="text-[11px] font-mono text-muted-foreground">{relTime(it.created_at)}</div>
                  </div>
                  <span className={`text-[11px] font-mono font-bold px-2 py-1 rounded border ${scoreClass(it.trust_score)}`}>
                    {it.trust_score !== null ? `${it.trust_score}/100` : "—"}
                  </span>
                </>
              ) : (
                <>
                  <div className="h-8 w-8 rounded-md bg-violet/10 border border-violet/30 flex items-center justify-center shrink-0">
                    <MessageSquare className="h-4 w-4 text-violet" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-sm font-semibold">Community post {it.tag ? <span className="text-muted-foreground">in {it.tag}</span> : null}</div>
                    <div className="text-[11px] font-mono text-muted-foreground">{relTime(it.created_at)}</div>
                  </div>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
