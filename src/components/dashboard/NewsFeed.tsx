import { useEffect, useState } from "react";
import { Newspaper, ExternalLink } from "lucide-react";
import { useServerFn } from "@tanstack/react-start";
import { fetchDeepfakeNews, type NewsArticle, type NewsCategory } from "@/lib/news.functions";

const CATEGORIES: (NewsCategory | "ALL")[] = ["ALL", "POLITICS", "FINANCE", "SPORTS", "TECHNOLOGY", "EDUCATION", "OTHER"];

const threatColor: Record<string, string> = {
  "FAKE NEWS": "text-warning border-warning/40",
  "HOAXES": "text-warning border-warning/40",
  "FINANCIAL FRAUD": "text-danger border-danger/40",
  "POLITICIAN VIDEO": "text-cyan border-cyan/40",
  "UNUSUAL VIDEO": "text-violet border-violet/40",
};

export function NewsFeed() {
  const fetchNews = useServerFn(fetchDeepfakeNews);
  const [items, setItems] = useState<NewsArticle[]>([]);
  const [cat, setCat] = useState<NewsCategory | "ALL">("ALL");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    fetchNews()
      .then((data) => { if (!cancelled) setItems(data); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, [fetchNews]);

  const filtered = cat === "ALL" ? items : items.filter((i) => i.category === cat);

  return (
    <div className="glass rounded-xl p-5 mt-8">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h3 className="font-display font-semibold flex items-center gap-2"><Newspaper className="h-4 w-4 text-cyan" /> Global Deepfake News</h3>
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c}
              onClick={() => setCat(c)}
              className={`text-[10px] uppercase tracking-widest font-mono px-2 py-1 rounded border transition ${cat === c ? "border-cyan bg-cyan/15 text-cyan" : "border-[color:var(--border)] text-muted-foreground hover:border-cyan/40"}`}
            >{c}</button>
          ))}
        </div>
      </div>
      {loading && <div className="text-sm text-muted-foreground mt-4">Loading…</div>}
      {!loading && (
        <div className="mt-4 grid md:grid-cols-2 gap-3">
          {filtered.slice(0, 12).map((n) => (
            <a key={n.id} href={n.url} target="_blank" rel="noreferrer" className="block rounded-lg border border-[color:var(--border)] p-4 hover:border-cyan/40 hover:bg-cyan/5 transition">
              <div className="flex items-center justify-between gap-2 mb-2">
                <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{n.source} · {new Date(n.publishedAt).toLocaleDateString()}</span>
                <span className={`text-[10px] font-mono px-1.5 py-0.5 rounded border ${threatColor[n.threat] ?? "text-muted-foreground border-[color:var(--border)]"}`}>{n.threat}</span>
              </div>
              <div className="text-sm font-semibold leading-snug flex items-start gap-1">{n.title} <ExternalLink className="h-3 w-3 opacity-50 shrink-0 mt-1" /></div>
              {n.description && <p className="mt-1 text-xs text-muted-foreground line-clamp-2">{n.description}</p>}
            </a>
          ))}
        </div>
      )}
    </div>
  );
}
