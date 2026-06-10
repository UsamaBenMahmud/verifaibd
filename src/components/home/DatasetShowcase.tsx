import { useLang, useT } from "@/lib/i18n";
import { DATASETS, COMBINED_STATS } from "@/lib/datasets";

function fmt(n: number) {
  return n.toLocaleString("en-US");
}

export function DatasetShowcase() {
  const { lang } = useLang();
  const tr = useT();
  const isBn = lang === "bn";

  return (
    <div>
      <h3 className="font-display text-2xl font-bold text-center">{tr("datasets.title")}</h3>
      <p className="mt-2 text-center text-sm text-muted-foreground max-w-2xl mx-auto">{tr("datasets.subtitle")}</p>

      {/* Combined stats strip */}
      <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { n: COMBINED_STATS.totalVideos, l: tr("datasets.totalVideos") },
          { n: COMBINED_STATS.totalFake, l: tr("datasets.totalFake") },
          { n: COMBINED_STATS.countries, l: tr("datasets.countries") },
          { n: COMBINED_STATS.hours, l: tr("datasets.hours") },
        ].map((s) => (
          <div key={s.l} className="glass rounded-xl p-4 text-center">
            <div className="font-display text-2xl sm:text-3xl font-bold text-cyan text-glow-cyan">{s.n}</div>
            <div className="mt-1 text-[11px] uppercase tracking-widest text-muted-foreground">{s.l}</div>
          </div>
        ))}
      </div>

      {/* Dataset cards */}
      <div className="mt-8 grid sm:grid-cols-2 gap-4">
        {DATASETS.map((d) => {
          const realPct = (d.real / d.total) * 100;
          const fakePct = 100 - realPct;
          return (
            <div key={d.id} className="glass rounded-xl p-5 hover:border-cyan/40 transition">
              <div className="flex items-center justify-between mb-3 gap-2">
                <div className="flex items-center gap-3 min-w-0">
                  <div className="text-3xl shrink-0">{d.icon}</div>
                  <div className="min-w-0">
                    <h4 className="font-display font-semibold truncate">{isBn ? d.nameBn : d.name}</h4>
                    <p className="text-[11px] text-muted-foreground truncate">{isBn ? d.name : d.nameBn}</p>
                  </div>
                </div>
                <span className={`text-[9px] font-mono uppercase tracking-widest px-2 py-1 rounded border shrink-0 ${d.badgeCls}`}>
                  {isBn ? d.badgeBn : d.badge}
                </span>
              </div>

              {/* Stat chips */}
              <div className="grid grid-cols-3 gap-2 mb-3">
                <div className="rounded-md border border-safe/30 bg-safe/10 p-2 text-center">
                  <div className="text-[9px] uppercase tracking-widest font-mono text-safe">{tr("datasets.real")}</div>
                  <div className="font-display font-bold text-safe">{fmt(d.real)}</div>
                </div>
                <div className="rounded-md border border-danger/30 bg-danger/10 p-2 text-center">
                  <div className="text-[9px] uppercase tracking-widest font-mono text-danger">{tr("datasets.fake")}</div>
                  <div className="font-display font-bold text-danger">{fmt(d.fake)}</div>
                </div>
                <div className="rounded-md border border-cyan/30 bg-cyan/10 p-2 text-center">
                  <div className="text-[9px] uppercase tracking-widest font-mono text-cyan">{tr("datasets.total")}</div>
                  <div className="font-display font-bold text-cyan">{fmt(d.total)}</div>
                </div>
              </div>

              {/* Ratio bar */}
              <div className="h-2 w-full rounded overflow-hidden flex bg-black/30 mb-3" title={`Real ${realPct.toFixed(1)}% · Fake ${fakePct.toFixed(1)}%`}>
                <div className="h-full bg-safe" style={{ width: `${realPct}%` }} />
                <div className="h-full bg-danger" style={{ width: `${fakePct}%` }} />
              </div>

              <ul className="space-y-1">
                {d.features.map((f, i) => (
                  <li key={i} className="text-xs text-muted-foreground leading-relaxed flex gap-2">
                    <span className="text-cyan shrink-0">▸</span>
                    <span>{isBn ? f.bn : f.en}</span>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
      </div>
    </div>
  );
}
