import { useEffect, useState } from "react";
import { Radio, ExternalLink } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { fetchDeepfakeNews, type NewsArticle } from "@/lib/news.functions";

function fmtDate(iso: string) {
  try {
    return new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });
  } catch {
    return "";
  }
}
function relTime(iso: string) {
  try {
    const diff = Date.now() - new Date(iso).getTime();
    const m = Math.floor(diff / 60000);
    if (m < 60) return `${Math.max(1, m)}m ago`;
    const h = Math.floor(m / 60);
    if (h < 24) return `${h}h ago`;
    const d = Math.floor(h / 24);
    return `${d}d ago`;
  } catch {
    return "";
  }
}

export function NewsTicker() {
  const fetchNews = useServerFn(fetchDeepfakeNews);
  const [items, setItems] = useState<NewsArticle[]>([]);

  useEffect(() => {
    let cancelled = false;
    const load = () => {
      fetchNews()
        .then((data) => { if (!cancelled) setItems(data); })
        .catch(() => {});
    };
    load();
    const id = setInterval(load, 5 * 60 * 1000);
    return () => { cancelled = true; clearInterval(id); };
  }, [fetchNews]);

  const loop = items.length > 0 ? [...items, ...items] : [];

  return (
    <section className="border-y border-[color:var(--border)] bg-[color:var(--bg-surface)]/80 overflow-hidden">
      <div className="flex items-stretch">
        <div className="flex items-center gap-2 px-5 py-3 border-r border-[color:var(--border)] bg-danger/10 text-danger text-xs font-mono uppercase tracking-widest shrink-0">
          <Radio className="h-3.5 w-3.5 animate-pulse" />
          <span>NewsAPI · Live</span>
        </div>
        <div className="group relative flex-1 overflow-hidden">
          {items.length === 0 ? (
            <div className="px-5 py-3 text-xs font-mono text-muted-foreground">Loading latest deepfake headlines…</div>
          ) : (
            <div className="ticker-track flex items-center gap-8 py-3 whitespace-nowrap pl-8" style={{ animationDuration: `${Math.max(40, items.length * 6)}s` }}>
              {loop.map((n, i) => (
                <a
                  key={`${n.id}-${i}`}
                  href={n.url}
                  target="_blank"
                  rel="noreferrer"
                  title={relTime(n.publishedAt)}
                  className="inline-flex items-center gap-2 text-sm hover:text-cyan transition"
                >
                  <span className="text-[10px] font-mono uppercase tracking-widest text-cyan/80 border border-cyan/30 rounded px-1.5 py-0.5">{n.source} · {fmtDate(n.publishedAt)}</span>
                  <span className="text-foreground">{n.title}</span>
                  <ExternalLink className="h-3 w-3 opacity-50" />
                  <span className="text-muted-foreground">·</span>
                </a>
              ))}
            </div>
          )}
        </div>
      </div>
      <style>{`
        @keyframes verifai-ticker { from { transform: translateX(0); } to { transform: translateX(-50%); } }
        .ticker-track { animation: verifai-ticker linear infinite; will-change: transform; }
        .group:hover .ticker-track { animation-play-state: paused; }
      `}</style>
    </section>
  );
}
