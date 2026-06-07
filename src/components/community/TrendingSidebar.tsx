// Trending hashtags sidebar (desktop only).
import { TrendingUp } from "lucide-react";

const TRENDING = [
  { tag: "PoliticianDeepfake", n: 142 },
  { tag: "VoiceClone", n: 87 },
  { tag: "NCIIBangladesh", n: 63 },
  { tag: "FinancialFraud", n: 41 },
];

export function TrendingSidebar() {
  return (
    <div className="glass rounded-xl p-4">
      <h3 className="font-display font-semibold text-sm flex items-center gap-2">
        🔥 <TrendingUp className="h-4 w-4 text-cyan" /> Trending
      </h3>
      <div className="mt-3 space-y-2 text-sm">
        {TRENDING.map((t) => (
          <div key={t.tag} className="flex items-center justify-between">
            <span className="text-cyan">#{t.tag}</span>
            <span className="text-xs font-mono text-muted-foreground">{t.n} posts</span>
          </div>
        ))}
      </div>
    </div>
  );
}
