import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { useLang, useT, type StringKey } from "@/lib/i18n";
import { ThemeToggle } from "@/components/ui-kit";

const items: { to: "/detect" | "/trust" | "/developers" | "/pricing" | "/model"; key: StringKey }[] = [
  { to: "/detect", key: "nav.demo" },
  { to: "/trust", key: "nav.trust" },
  { to: "/developers", key: "nav.developers" },
  { to: "/pricing", key: "nav.pricing" },
  { to: "/model", key: "nav.model" },
];

export function Navbar() {
  const { lang, toggle } = useLang();
  const tr = useT();
  const [open, setOpen] = useState(false);
  const linkCls = "text-sm text-muted-foreground hover:text-foreground transition py-1";

  const links = items.map((a) => (
    <Link key={a.to} to={a.to} onClick={() => setOpen(false)} className={linkCls} activeProps={{ className: "text-cyan" }}>
      {tr(a.key)}
    </Link>
  ));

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
        <nav aria-label="Main" className="hidden lg:flex items-center gap-6">{links}</nav>
        <div className="flex items-center gap-2">
          {langToggle}
          <ThemeToggle />
          <button onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open} className="p-2 lg:hidden">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Mobile" className="lg:hidden border-t border-[color:var(--border)] px-4 py-4 flex flex-col gap-3 bg-background">
          {links}
        </nav>
      )}
    </header>
  );
}
