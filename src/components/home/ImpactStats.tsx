import { useEffect, useState } from "react";
import { getImpactStats } from "@/lib/pilot.functions";
import type { ImpactStats as S } from "@/lib/pilot";
import { useLang, t } from "@/lib/i18n";
import { Section } from "@/components/ui-kit";

/** Database-backed counts only; the whole section is hidden until there is at least one analysis. */
export function ImpactStats({ title }: { title: string }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [s, setS] = useState<S | null>(null);
  useEffect(() => { getImpactStats().then(setS).catch(() => setS({ phase: "none" })); }, []);
  if (!s || s.phase === "none") return null;
  const cells = [[L("Analyses run", "মোট বিশ্লেষণ"), String(s.total)], [L("Likely Fake", "সম্ভবত ভুয়া"), String(s.fake)], [L("Likely Real", "সম্ভবত আসল"), String(s.real)], [L("Uncertain", "অনিশ্চিত"), String(s.uncertain)]];
  if (s.pilots > 0) cells.push([L("Pilot sign-ups", "পাইলট নিবন্ধন"), String(s.pilots)]);
  return (
    <Section title={title}>
      <p className="text-xs font-mono uppercase tracking-widest text-highlight mb-3">{s.phase === "pilot" ? L("Pilot phase · aggregated, anonymous", "পাইলট পর্যায় · সমষ্টিগত, নামহীন") : L("Aggregated, anonymous", "সমষ্টিগত, নামহীন")}</p>
      <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">{cells.map(([l, v]) => <div key={l} className="surface rounded-xl p-5"><div className="font-mono text-2xl">{v}</div><div className="text-sm text-muted-foreground mt-1">{l}</div></div>)}</div>
    </Section>
  );
}
