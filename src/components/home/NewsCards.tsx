// Hardcoded global deepfake news cards with category filter — renders instantly.
import { useState } from "react";
import { Newspaper, ExternalLink } from "lucide-react";

type Cat = "POLITICS" | "FINANCE" | "SPORTS" | "TECHNOLOGY" | "EDUCATION";
type Card = { title: string; source: string; date: string; cat: Cat; icon: string; url: string };

const CARDS: Card[] = [
  { title: "Biden AI Voice Clone Used in NH Robocalls", source: "BBC", date: "Jan 2024", cat: "POLITICS", icon: "🏛", url: "https://www.bbc.com/news/world-us-canada-68064247" },
  { title: "Hong Kong Worker Loses $25M in AI Video Call Scam", source: "CNN", date: "Feb 2024", cat: "FINANCE", icon: "💰", url: "https://edition.cnn.com/2024/02/04/asia/deepfake-cfo-scam-hong-kong-intl-hnk/index.html" },
  { title: "Taylor Swift Deepfake Images Spread on X", source: "Guardian", date: "Jan 2024", cat: "TECHNOLOGY", icon: "💻", url: "https://www.theguardian.com/technology/2024/jan/26/taylor-swift-deepfake-x-twitter" },
  { title: "Bangladesh MP Deepfake Video Goes Viral Before Election", source: "Prothom Alo", date: "2024", cat: "POLITICS", icon: "🏛", url: "https://en.prothomalo.com/bangladesh" },
  { title: "Fake Messi Crypto Endorsement Circulates on WhatsApp", source: "ESPN", date: "2024", cat: "SPORTS", icon: "⚽", url: "https://www.espn.com/" },
  { title: "AI-Generated Teacher Abuse Video Shocks Spanish School", source: "El País", date: "2024", cat: "EDUCATION", icon: "📚", url: "https://english.elpais.com/" },
];

const FILTERS: Array<"ALL" | Cat> = ["ALL", "POLITICS", "FINANCE", "SPORTS", "TECHNOLOGY", "EDUCATION"];

export function NewsCards() {
  const [f, setF] = useState<"ALL" | Cat>("ALL");
  const visible = f === "ALL" ? CARDS : CARDS.filter((c) => c.cat === f);
  return (
    <div className="glass rounded-xl p-5">
      <div className="flex items-center justify-between gap-3 flex-wrap mb-4">
        <h3 className="font-display font-semibold flex items-center gap-2">
          <Newspaper className="h-4 w-4 text-cyan" /> Global Deepfake News
        </h3>
        <div className="flex flex-wrap gap-1.5">
          {FILTERS.map((c) => (
            <button
              key={c}
              onClick={() => setF(c)}
              className={`text-[10px] uppercase tracking-widest font-mono px-2 py-1 rounded border transition min-h-[28px] ${f === c ? "border-cyan bg-cyan/15 text-cyan" : "border-[color:var(--border)] text-muted-foreground hover:border-cyan/40"}`}
            >
              {c}
            </button>
          ))}
        </div>
      </div>
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {visible.map((n) => (
          <a
            key={n.title}
            href={n.url}
            target="_blank"
            rel="noreferrer"
            className="block rounded-lg border border-[color:var(--border)] p-4 hover:border-cyan/40 hover:bg-cyan/5 transition"
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <span className="text-[10px] font-mono uppercase tracking-widest text-muted-foreground">{n.source} · {n.date}</span>
              <span className="text-[10px] font-mono px-1.5 py-0.5 rounded border border-cyan/40 text-cyan">{n.icon} {n.cat}</span>
            </div>
            <div className="text-sm font-semibold leading-snug">{n.title}</div>
            <div className="mt-3 text-xs text-cyan inline-flex items-center gap-1">Read <ExternalLink className="h-3 w-3" /></div>
          </a>
        ))}
      </div>
    </div>
  );
}
