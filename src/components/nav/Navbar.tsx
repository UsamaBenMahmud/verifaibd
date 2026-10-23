import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { useLang, useT, type StringKey } from "@/lib/i18n";
import { KaggleButton } from "@/components/nav/KaggleButton";

const anchors: { hash: string; key: StringKey }[] = [
  { hash: "overview", key: "nav.overview" },
  { hash: "how", key: "nav.how" },
  { hash: "results", key: "nav.results" },
  { hash: "limitations", key: "nav.limits" },
];

export function Navbar() {
  const { lang, toggle } = useLang();
  const tr = useT();
  const [open, setOpen] = useState(false);
  const linkCls = "text-sm text-muted-foreground hover:text-foreground transition";

  const links = (
    <>
      {anchors.map((a) => (
        <Link key={a.hash} to="/" hash={a.hash} onClick={() => setOpen(false)} className={linkCls}>
          {tr(a.key)}
        </Link>
      ))}
      <Link to="/detect" onClick={() => setOpen(false)} className={linkCls} activeProps={{ className: "text-cyan" }}>
        {tr("nav.demo")}
      </Link>
    </>
  );

  const langToggle = (
    <button onClick={toggle} aria-label="Switch language" className="rounded-md border border-[color:var(--border)] px-2.5 py-1.5 text-xs font-mono">
      <span className={lang === "en" ? "text-cyan" : "text-muted-foreground"}>EN</span>
      <span className="text-muted-foreground"> | </span>
      <span className={lang === "bn" ? "text-cyan" : "text-muted-foreground"}>বাং</span>
    </button>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-[color:var(--border)] bg-background/85 backdrop-blur">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <Link to="/" aria-label="VerifAI home"><Logo /></Link>
        <nav className="hidden lg:flex items-center gap-6">{links}</nav>
        <div className="hidden lg:flex items-center gap-3">
          {langToggle}
          <KaggleButton />
        </div>
        <div className="flex lg:hidden items-center gap-2">
          {langToggle}
          <button onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open} className="p-2">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav className="lg:hidden border-t border-[color:var(--border)] px-4 py-4 flex flex-col gap-4 bg-background">
          {links}
          <KaggleButton />
        </nav>
      )}
    </header>
  );
}
