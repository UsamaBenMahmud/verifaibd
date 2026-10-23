import { Link } from "@tanstack/react-router";
import { KAGGLE_URL } from "@/lib/links";
import { useT } from "@/lib/i18n";

export function Footer() {
  const tr = useT();
  const cls = "hover:text-foreground transition";
  return (
    <footer className="border-t border-[color:var(--border)] mt-24">
      <div className="mx-auto max-w-7xl px-6 py-8 flex flex-col md:flex-row items-center justify-between gap-4 text-sm text-muted-foreground">
        <nav aria-label="Footer" className="flex flex-wrap justify-center gap-x-6 gap-y-2">
          <Link to="/architecture" className={cls}>{tr("nav.architecture")}</Link>
          <Link to="/model" className={cls}>{tr("nav.modelcard")}</Link>
          <Link to="/trust" className={cls}>{tr("nav.trust")}</Link>
          <a href={KAGGLE_URL} target="_blank" rel="noopener noreferrer" className="text-cyan hover:underline">{tr("cta.kaggle")}</a>
        </nav>
        <span className="text-center">VerifAI · Team JUSTNova · International AI Builders Congress</span>
      </div>
    </footer>
  );
}
