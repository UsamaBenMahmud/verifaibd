// Ctrl/Cmd+K quick navigation.
import { useEffect, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Search } from "lucide-react";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { useLang, t } from "@/lib/i18n";
import { KAGGLE_URL } from "@/lib/links";

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const navigate = useNavigate();
  const { lang, toggle } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setOpen((o) => !o);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const go = (fn: () => void) => {
    setOpen(false);
    fn();
  };
  const pages = [
    { to: "/", en: "Home", bn: "হোম" },
    { to: "/analyze", en: "Analyze a video", bn: "ভিডিও বিশ্লেষণ" },
    { to: "/chat", en: "AI Chat", bn: "AI চ্যাট" },
    { to: "/trust", en: "Trust Center", bn: "ট্রাস্ট সেন্টার" },
    { to: "/developers", en: "Developers", bn: "ডেভেলপার" },
    { to: "/model", en: "Model card", bn: "মডেল কার্ড" },
    { to: "/use-cases", en: "Use cases", bn: "ব্যবহারের ক্ষেত্র" },
    { to: "/pricing", en: "Pricing", bn: "মূল্য" },
    { to: "/architecture", en: "Architecture", bn: "আর্কিটেকচার" },
    { to: "/roadmap", en: "Roadmap", bn: "রোডম্যাপ" },
    { to: "/status", en: "Status", bn: "স্ট্যাটাস" },
    { to: "/about", en: "About", bn: "আমাদের কথা" },
    { to: "/extension", en: "Browser extension (Beta)", bn: "ব্রাউজার এক্সটেনশন (বেটা)" },
  ] as const;

  return (
    <>
      <button
        onClick={() => setOpen(true)}
        aria-label={L("Quick navigation (Ctrl+K)", "দ্রুত নেভিগেশন (Ctrl+K)")}
        className="hidden md:inline-flex items-center gap-2 rounded-xl border border-border px-2.5 py-1.5 text-xs text-muted-foreground hover:text-foreground"
      >
        <Search className="h-3.5 w-3.5" aria-hidden /> <kbd className="font-mono">⌘K</kbd>
      </button>
      <CommandDialog open={open} onOpenChange={setOpen}>
        <CommandInput placeholder={L("Go to…", "যান…")} />
        <CommandList>
          <CommandEmpty>{L("No results.", "কিছু পাওয়া যায়নি।")}</CommandEmpty>
          <CommandGroup heading={L("Pages", "পেজ")}>
            {pages.map((p) => (
              <CommandItem key={p.to} onSelect={() => go(() => navigate({ to: p.to }))}>
                {L(p.en, p.bn)}
              </CommandItem>
            ))}
            <CommandItem onSelect={() => go(() => navigate({ to: "/", hash: "how" }))}>
              {L("How it works", "কীভাবে কাজ করে")}
            </CommandItem>
            <CommandItem onSelect={() => go(() => navigate({ to: "/", hash: "results" }))}>
              {L("Results", "ফলাফল")}
            </CommandItem>
          </CommandGroup>
          <CommandGroup heading={L("Actions", "অ্যাকশন")}>
            <CommandItem onSelect={() => go(toggle)}>
              {L("Switch to বাংলা", "Switch to English")}
            </CommandItem>
            <CommandItem
              onSelect={() => go(() => window.open(KAGGLE_URL, "_blank", "noopener,noreferrer"))}
            >
              {L("View Model on Kaggle", "Kaggle-এ মডেল দেখুন")}
            </CommandItem>
          </CommandGroup>
        </CommandList>
      </CommandDialog>
    </>
  );
}
