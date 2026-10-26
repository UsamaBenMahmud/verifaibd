import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { useLang, useT, type StringKey } from "@/lib/i18n";
import { ThemeToggle } from "@/components/ui-kit";
import { HfButton } from "@/components/nav/KaggleButton";
import { StatusChip } from "@/components/nav/StatusChip";
import { CommandPalette } from "@/components/nav/CommandPalette";

type Item = { key: StringKey } & ({ to: "/analyze" | "/trust" | "/developers" | "/model" } | { to: "/"; hash: "how" | "results" });
const items: Item[] = [
  { to: "/analyze", key: "nav.analyze" },
  { to: "/", hash: "how", key: "nav.how" },
  { to: "/", hash: "results", key: "nav.results" },
  { to: "/trust", key: "nav.trust" },
  { to: "/developers", key: "nav.developers" },
  { to: "/model", key: "nav.model" },
];

export function Navbar() {
  const { lang, toggle } = useLang();
  const tr = useT();
  const [open, setOpen] = useState(false);
  const linkCls = "text-sm text-muted-foreground hover:text-foreground transition py-1";

  const links = items.map((a) => (
    <Link
      key={a.key}
      to={a.to}
      hash={"hash" in a ? a.hash : undefined}
      onClick={() => setOpen(false)}
      className={linkCls}
      activeOptions={{ exact: a.to === "/", includeHash: true }}
      activeProps={"hash" in a ? undefined : { className: "text-foreground font-medium" }}
    >
      {tr(a.key)}
    </Link>
  ));

  return (
    <header className="sticky top-0 z-40 border-b border-border glass">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link to="/" aria-label="VerifAI home"><Logo /></Link>
        <nav aria-label="Main" className="hidden xl:flex items-center gap-6">{links}</nav>
        <div className="flex items-center gap-2">
          <StatusChip />
          <CommandPalette />
          <button onClick={toggle} aria-label="Switch language" className="rounded-xl border border-border px-2.5 py-1.5 text-xs font-mono">
            <span className={lang === "en" ? "text-foreground font-semibold" : "text-muted-foreground"}>EN</span>
            <span className="text-muted-foreground"> | </span>
            <span className={lang === "bn" ? "text-foreground font-semibold" : "text-muted-foreground"}>বাং</span>
          </button>
          <ThemeToggle />
          <HfButton variant="solid" className="hidden lg:inline-flex" />
          <button onClick={() => setOpen(!open)} aria-label="Menu" aria-expanded={open} className="p-2 xl:hidden">
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav aria-label="Mobile" className="xl:hidden border-t border-border px-4 py-4 flex flex-col gap-3 bg-background">
          {links}
          <HfButton variant="solid" className="lg:hidden w-full" />
        </nav>
      )}
    </header>
  );
}
