import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { ChevronDown, Menu, X } from "lucide-react";
import { Logo } from "@/components/brand/Logo";
import { useLang, t } from "@/lib/i18n";
import { ThemeToggle } from "@/components/ui-kit";
import { StatusChip } from "@/components/nav/StatusChip";
import { CommandPalette } from "@/components/nav/CommandPalette";
import { KeyboardShortcuts } from "@/components/nav/KeyboardShortcuts";
import { ProfileMenu } from "@/components/nav/ProfileMenu";

type To =
  | "/extension"
  | "/analyze"
  | "/chat"
  | "/use-cases"
  | "/pricing"
  | "/developers"
  | "/model"
  | "/architecture"
  | "/roadmap"
  | "/status"
  | "/about"
  | "/trust"
  | "/changelog"
  | "/account"
  | "/dashboard";
const main: { to: To; en: string; bn: string }[] = [
  { to: "/analyze", en: "Analyze", bn: "বিশ্লেষণ" },
  { to: "/chat", en: "AI Chat", bn: "AI চ্যাট" },
  { to: "/use-cases", en: "Use cases", bn: "ব্যবহারের ক্ষেত্র" },
  { to: "/pricing", en: "Pricing", bn: "মূল্য" },
  { to: "/developers", en: "Developers", bn: "ডেভেলপার" },
  { to: "/model", en: "Model", bn: "মডেল" },
];
const more: typeof main = [
  { to: "/architecture", en: "Architecture", bn: "আর্কিটেকচার" },
  { to: "/roadmap", en: "Roadmap", bn: "রোডম্যাপ" },
  { to: "/status", en: "Status", bn: "স্ট্যাটাস" },
  { to: "/changelog", en: "Changelog", bn: "পরিবর্তন" },
  { to: "/dashboard", en: "Dashboard", bn: "ড্যাশবোর্ড" },
  { to: "/about", en: "About", bn: "আমাদের কথা" },
  { to: "/trust", en: "Trust", bn: "ট্রাস্ট" },
  { to: "/extension", en: "Extension (Beta)", bn: "এক্সটেনশন (বেটা)" },
];

export function Navbar() {
  const { lang, toggle } = useLang();
  const [open, setOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const moreRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (!moreRef.current?.contains(e.target as Node)) setMoreOpen(false);
    };
    const esc = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMoreOpen(false);
    };
    document.addEventListener("mousedown", close);
    document.addEventListener("keydown", esc);
    return () => {
      document.removeEventListener("mousedown", close);
      document.removeEventListener("keydown", esc);
    };
  }, []);
  const linkCls = "text-sm text-muted-foreground hover:text-foreground transition py-1";
  const mk = (a: (typeof main)[number], extra = "") => (
    <Link
      key={a.to}
      to={a.to}
      onClick={() => {
        setOpen(false);
        setMoreOpen(false);
      }}
      className={`${linkCls} ${extra}`}
      activeProps={{ className: "text-foreground font-medium" }}
    >
      {t(a.en, a.bn, lang)}
    </Link>
  );

  return (
    <header className="sticky top-0 z-40 border-b border-border glass">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
        <Link to="/" aria-label="VerifAI home">
          <Logo />
        </Link>
        <nav aria-label="Main" className="hidden xl:flex items-center gap-6">
          {main.map((a) => mk(a))}
          <div className="relative" ref={moreRef}>
            <button
              onClick={() => setMoreOpen(!moreOpen)}
              aria-expanded={moreOpen}
              aria-haspopup="menu"
              className={`${linkCls} inline-flex items-center gap-1`}
            >
              {t("More", "আরও", lang)} <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {moreOpen && (
              <div
                role="menu"
                className="absolute right-0 mt-2 w-48 rounded-xl border border-border bg-background p-2 shadow-lg flex flex-col"
              >
                {more.map((a) => mk(a, "px-3 py-2 rounded-lg hover:bg-muted"))}
              </div>
            )}
          </div>
        </nav>
        <div className="flex items-center gap-2">
          <StatusChip />
          <CommandPalette />
          <KeyboardShortcuts />
          <button
            onClick={toggle}
            aria-label="Switch language"
            className="whitespace-nowrap rounded-xl border border-border px-2.5 py-1.5 text-xs font-mono"
          >
            <span
              className={lang === "en" ? "text-foreground font-semibold" : "text-muted-foreground"}
            >
              EN
            </span>
            <span className="text-muted-foreground"> | </span>
            <span
              className={lang === "bn" ? "text-foreground font-semibold" : "text-muted-foreground"}
            >
              বাং
            </span>
          </button>
          <ThemeToggle />
          <ProfileMenu />
          <button
            onClick={() => setOpen(!open)}
            aria-label="Menu"
            aria-expanded={open}
            className="p-2 xl:hidden"
          >
            {open ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>
      {open && (
        <nav
          aria-label="Mobile"
          className="xl:hidden border-t border-border px-4 py-4 flex flex-col gap-3 bg-background max-h-[80vh] overflow-y-auto"
        >
          {main.map((a) => mk(a))}
          <p className="text-xs font-mono uppercase tracking-widest text-muted-foreground pt-2">
            {t("More", "আরও", lang)}
          </p>
          {more.map((a) => mk(a))}
        </nav>
      )}
    </header>
  );
}
