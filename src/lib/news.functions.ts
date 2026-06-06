// Server fn that fetches deepfake-related news from NewsAPI, auto-categorizes,
// and returns the 12 hardcoded fallback stories on any failure.
import { createServerFn } from "@tanstack/react-start";

export type NewsCategory = "POLITICS" | "FINANCE" | "SPORTS" | "TECHNOLOGY" | "EDUCATION" | "OTHER";
export type ThreatType = "FAKE NEWS" | "HOAXES" | "FINANCIAL FRAUD" | "POLITICIAN VIDEO" | "UNUSUAL VIDEO";

export type NewsArticle = {
  id: string;
  source: string;
  publishedAt: string; // ISO
  title: string;
  description: string;
  url: string;
  category: NewsCategory;
  threat: ThreatType;
};

const FALLBACK: NewsArticle[] = [
  { id: "f1", source: "BBC", publishedAt: "2024-01-22", title: "Biden AI Voice Clone Used in New Hampshire Robocalls", description: "AI-generated voice impersonating President Biden urged voters to skip the primary.", url: "https://www.bbc.com/news/world-us-canada-68064247", category: "POLITICS", threat: "FAKE NEWS" },
  { id: "f2", source: "The Guardian", publishedAt: "2024-01-26", title: "Taylor Swift Deepfake Images Spread Across X/Twitter", description: "Non-consensual AI-generated images of Taylor Swift went viral, prompting platform action.", url: "https://www.theguardian.com/technology/2024/jan/26/taylor-swift-deepfake-images", category: "TECHNOLOGY", threat: "UNUSUAL VIDEO" },
  { id: "f3", source: "CNN", publishedAt: "2024-02-04", title: "Hong Kong Worker Loses $25M in AI Video Call Scam", description: "Finance employee duped after fraudsters used deepfake video of CFO on a conference call.", url: "https://edition.cnn.com/2024/02/04/asia/deepfake-cfo-scam-hong-kong-intl-hnk/index.html", category: "FINANCE", threat: "FINANCIAL FRAUD" },
  { id: "f4", source: "Prothom Alo", publishedAt: "2024-06-15", title: "Bangladesh MP Inflammatory Remarks Video Confirmed Deepfake", description: "Fact-checkers confirmed the viral clip targeting a sitting MP was AI-generated.", url: "https://www.prothomalo.com/", category: "POLITICS", threat: "POLITICIAN VIDEO" },
  { id: "f5", source: "ESPN", publishedAt: "2024-04-10", title: "Fake Messi Crypto Endorsement Dupes Thousands", description: "Deepfake video of Lionel Messi promoted a fraudulent crypto investment scheme.", url: "https://www.espn.com/", category: "SPORTS", threat: "FAKE NEWS" },
  { id: "f6", source: "Reuters", publishedAt: "2024-09-12", title: "South Korea Deepfake Porn Crisis — 7,000+ Victims Reported", description: "Investigators uncover networks distributing AI-generated NCII targeting minors.", url: "https://www.reuters.com/world/asia-pacific/", category: "TECHNOLOGY", threat: "UNUSUAL VIDEO" },
  { id: "f7", source: "NDTV", publishedAt: "2023-11-06", title: "Indian Actress Deepfake Sparks Emergency Parliamentary Debate", description: "Rashmika Mandanna deepfake triggers urgent debate on AI regulation in India.", url: "https://www.ndtv.com/", category: "POLITICS", threat: "POLITICIAN VIDEO" },
  { id: "f8", source: "El País", publishedAt: "2024-09-23", title: "AI-Generated Teacher Abuse Video Traumatizes Spanish School", description: "Fabricated deepfake circulated among students, prompting national outcry.", url: "https://elpais.com/", category: "EDUCATION", threat: "UNUSUAL VIDEO" },
  { id: "f9", source: "Politico", publishedAt: "2023-09-29", title: "Slovak Election Deepfake Audio Circulates 48 Hours Before Vote", description: "Synthetic audio of party leader spread on social media in the pre-election silence period.", url: "https://www.politico.eu/", category: "POLITICS", threat: "FAKE NEWS" },
  { id: "f10", source: "Forbes", publishedAt: "2024-05-22", title: "Cloned CEO Voice Used in $243K Wire Fraud", description: "UK energy company transferred funds after a deepfake call mimicked the parent firm's CEO.", url: "https://www.forbes.com/", category: "FINANCE", threat: "FINANCIAL FRAUD" },
  { id: "f11", source: "Associated Press", publishedAt: "2022-03-16", title: "Fake Zelensky Surrender Video Broadcast on Ukrainian TV", description: "Hackers planted a deepfake on Ukraine 24 calling for surrender; quickly debunked.", url: "https://apnews.com/", category: "POLITICS", threat: "HOAXES" },
  { id: "f12", source: "Times of India", publishedAt: "2024-08-04", title: "Synthetic Sachin Tendulkar Betting Ad Circulates on WhatsApp", description: "Cricket legend's likeness used in fraudulent gambling promotion video.", url: "https://timesofindia.indiatimes.com/", category: "SPORTS", threat: "FAKE NEWS" },
];

function categorize(text: string): NewsCategory {
  const t = text.toLowerCase();
  if (/(election|politician|minister|mp |president|prime\s+minister|parliament|govern|party|biden|trump|modi|hasina|zelensky)/.test(t)) return "POLITICS";
  if (/(bank|fraud|scam|wire|cfo|ceo|finance|crypto|invest|money|stolen|stole|scammer|transfer)/.test(t)) return "FINANCE";
  if (/(messi|ronaldo|tendulkar|cricket|football|sport|athlete|player|fifa|nba)/.test(t)) return "SPORTS";
  if (/(school|teacher|student|university|education|classroom|exam)/.test(t)) return "EDUCATION";
  if (/(ai|deepfake|synthetic|technology|tech|gan|generative|model|porn|ncii|image)/.test(t)) return "TECHNOLOGY";
  return "OTHER";
}

function classifyThreat(text: string, cat: NewsCategory): ThreatType {
  const t = text.toLowerCase();
  if (/(fraud|scam|wire|stole|transfer|bank|cfo|ceo voice|invest)/.test(t)) return "FINANCIAL FRAUD";
  if (/(politician|election|president|minister|prime\s+minister|parliament|mp |hasina|biden|zelensky surrender)/.test(t)) return "POLITICIAN VIDEO";
  if (/(porn|ncii|intimate|abuse|harassment|nude)/.test(t)) return "UNUSUAL VIDEO";
  if (/(hoax|fake video|surrender|fabricated)/.test(t)) return "HOAXES";
  if (cat === "POLITICS") return "FAKE NEWS";
  return "FAKE NEWS";
}

let cache: { ts: number; data: NewsArticle[] } | null = null;
const CACHE_MS = 5 * 60 * 1000;

export const fetchDeepfakeNews = createServerFn({ method: "GET" }).handler(async () => {
  if (cache && Date.now() - cache.ts < CACHE_MS) return cache.data;
  const key = process.env.NEWSAPI_KEY;
  if (!key) {
    cache = { ts: Date.now(), data: FALLBACK };
    return FALLBACK;
  }
  try {
    const url = `https://newsapi.org/v2/everything?q=${encodeURIComponent('deepfake OR "synthetic media" OR "AI generated fake"')}&language=en&sortBy=publishedAt&pageSize=12&apiKey=${key}`;
    const res = await fetch(url);
    if (!res.ok) throw new Error(`NewsAPI ${res.status}`);
    const json = await res.json() as { articles?: Array<{ source?: { name?: string }; publishedAt?: string; title?: string; description?: string; url?: string }> };
    const articles = (json.articles ?? []).slice(0, 12).map((a, i): NewsArticle => {
      const title = a.title ?? "Untitled";
      const desc = a.description ?? "";
      const blob = `${title} ${desc}`;
      const cat = categorize(blob);
      return {
        id: `n${i}-${(a.url ?? "").slice(-12)}`,
        source: a.source?.name ?? "Unknown",
        publishedAt: a.publishedAt ?? new Date().toISOString(),
        title,
        description: desc,
        url: a.url ?? "#",
        category: cat,
        threat: classifyThreat(blob, cat),
      };
    });
    const data = articles.length > 0 ? articles : FALLBACK;
    cache = { ts: Date.now(), data };
    return data;
  } catch {
    cache = { ts: Date.now(), data: FALLBACK };
    return FALLBACK;
  }
});
