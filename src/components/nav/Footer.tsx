import { KAGGLE_URL } from "@/lib/links";
import { useT } from "@/lib/i18n";

export function Footer() {
  const tr = useT();
  return (
    <footer className="border-t border-[color:var(--border)] mt-24">
      <div className="mx-auto max-w-7xl px-6 py-8 flex flex-col sm:flex-row items-center justify-between gap-3 text-sm text-muted-foreground text-center">
        <span>VerifAI · Team JUSTNova · International AI Builders Congress</span>
        <a href={KAGGLE_URL} target="_blank" rel="noopener noreferrer" className="text-cyan hover:underline">{tr("cta.kaggle")}</a>
        <span className="text-xs">Previously built for Infinity AI BuildFest 2026</span>
      </div>
    </footer>
  );
}
