import { useEffect, useState } from "react";
import { getImpactStats } from "@/lib/pilot.functions";
import type { ImpactStats as S } from "@/lib/pilot";
import { useLang, t } from "@/lib/i18n";

export function ImpactStats() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [s, setS] = useState<S | null>(null);
  useEffect(() => { getImpactStats().then(setS).catch(() => setS({ phase: "pilot" })); }, []);
  if (!s) return <div className="skeleton h-24 w-full" />;
  if (s.phase === "pilot") return (
    <div className="surface rounded-2xl p-6">
      <p className="font-mono text-2xl text-highlight">{L("Pilot phase", "পাইলট পর্যায়")}</p>
      <p className="mt-1 text-sm text-muted-foreground">{L("Numbers appear once at least 20 real analyses have run.", "কমপক্ষে ২০টি আসল বিশ্লেষণ হলে সংখ্যা দেখানো হবে।")}</p>
    </div>
  );
  const pct = (n: number) => `${Math.round((n / s.total) * 100)}%`;
  const cells = [[L("Analyses run", "মোট বিশ্লেষণ"), String(s.total)], [L("Likely Fake", "সম্ভবত ভুয়া"), pct(s.fake)], [L("Likely Real", "সম্ভবত আসল"), pct(s.real)], [L("Uncertain", "অনিশ্চিত"), pct(s.uncertain)]];
  return (
    <div>
      <p className="text-xs font-mono uppercase tracking-widest text-highlight mb-3">{L("Pilot phase · aggregated, anonymous", "পাইলট পর্যায় · সমষ্টিগত, নামহীন")}</p>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">{cells.map(([l, v]) => <div key={l} className="surface rounded-xl p-5"><div className="font-mono text-2xl">{v}</div><div className="text-sm text-muted-foreground mt-1">{l}</div></div>)}</div>
    </div>
  );
}
