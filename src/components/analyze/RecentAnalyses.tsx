import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { History, Trash2 } from "lucide-react";
import { useLang, t } from "@/lib/i18n";

const KEY = "verifai.recent";
export type Recent = { id: string; name: string; verdict: string; at: number };

export function saveRecent(r: Recent) {
  try {
    const list: Recent[] = JSON.parse(localStorage.getItem(KEY) || "[]");
    localStorage.setItem(KEY, JSON.stringify([r, ...list.filter((x) => x.id !== r.id)].slice(0, 6)));
  } catch { /* storage unavailable */ }
}

export function RecentAnalyses() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [list, setList] = useState<Recent[]>([]);
  useEffect(() => {
    try { setList(JSON.parse(localStorage.getItem(KEY) || "[]")); } catch { setList([]); }
  }, []);
  if (!list.length) return null;
  return (
    <div className="mt-8 surface rounded-2xl p-5">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-display font-semibold"><History className="h-4 w-4 text-highlight" aria-hidden />{L("Recent analyses on this device", "এই ডিভাইসে সাম্প্রতিক বিশ্লেষণ")}</h2>
        <button className="text-xs text-muted-foreground inline-flex items-center gap-1" onClick={() => { localStorage.removeItem(KEY); setList([]); }}><Trash2 className="h-3 w-3" />{L("Clear", "মুছুন")}</button>
      </div>
      <ul className="mt-3 divide-y divide-border text-sm">
        {list.map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-3 py-2">
            <Link to="/report/$id" params={{ id: r.id }} className="truncate underline-offset-2 hover:underline">{r.name}</Link>
            <span className="shrink-0 text-xs text-muted-foreground">{r.verdict && <b className="mr-2 text-foreground">{r.verdict}</b>}{new Date(r.at).toLocaleString()}</span>
          </li>
        ))}
      </ul>
      <p className="mt-2 text-[11px] text-muted-foreground">{L("Stored only in this browser.", "শুধু এই ব্রাউজারে সংরক্ষিত।")}</p>
    </div>
  );
}
