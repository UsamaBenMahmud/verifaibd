// Hardcoded global deepfake news cards with category filter — renders instantly.
import { useState } from "react";
import { Newspaper, ExternalLink } from "lucide-react";

type Cat = "POLITICS" | "FINANCE" | "SPORTS" | "TECHNOLOGY";
type Card = { title: string; source: string; date: string; cat: Cat; icon: string; url: string };

const CARDS: Card[] = [
  { title: "Biden AI Voice Clone Used in New Hampshire Primary Robocalls", source: "BBC", date: "Jan 22, 2024", cat: "POLITICS", icon: "🏛", url: "https://www.bbc.com/news/world-us-canada-68064247" },
  { title: "Hong Kong Finance Worker Loses $25M in AI Video Call Scam", source: "CNN", date: "Feb 4, 2024", cat: "FINANCE", icon: "💰", url: "https://edition.cnn.com/2024/02/04/asia/deepfake-cfo-scam-hong-kong-intl-hnk/index.html" },
  { title: "Taylor Swift Deepfake Images Flood X (Twitter) Before Super Bowl", source: "The Guardian", date: "Jan 26, 2024", cat: "TECHNOLOGY", icon: "💻", url: "https://www.theguardian.com/technology/2024/jan/26/taylor-swift-deepfake-x-twitter" },
  { title: "South Korea Deepfake Porn Crisis: Thousands of Victims in Telegram Channels", source: "Reuters", date: "Sep 2, 2024", cat: "TECHNOLOGY", icon: "💻", url: "https://www.reuters.com/technology/south-korea-deepfake-porn-2024-09-02" },
  { title: "Fake Lionel Messi Crypto Endorsement Video Circulates on WhatsApp", source: "ESPN", date: "Mar 2024", cat: "SPORTS", icon: "⚽", url: "https://www.espn.com/" },
  { title: "Fake Zelensky Surrender Video Broadcast on Ukrainian TV", source: "AP News", date: "Mar 2022", cat: "POLITICS", icon: "🏛", url: "https://apnews.com/article/russia-ukraine-zelenskyy-fake-video-surrender" },
];

const FILTERS: Array<"ALL" | Cat> = ["ALL", "POLITICS", "FINANCE", "SPORTS", "TECHNOLOGY"];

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
              className={`text-[10px] uppercase tracking-widest font-mono px-2.5 py-1 rounded-full border transition min-h-[28px] ${f === c ? "border-cyan bg-cyan/15 text-cyan" : "border-[color:var(--border)] text-muted-foreground hover:border-cyan/40"}`}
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
            <div className="mt-3 text-xs text-cyan inline-flex items-center gap-1">Read → <ExternalLink className="h-3 w-3" /></div>
          </a>
        ))}
      </div>
    </div>
  );
}
