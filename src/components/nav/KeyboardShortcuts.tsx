import { useEffect, useRef, useState } from "react";
import { useNavigate } from "@tanstack/react-router";
import { Keyboard } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { useLang, t } from "@/lib/i18n";

const GO = { a: "/analyze", h: "/", d: "/developers", m: "/model", p: "/pricing", u: "/use-cases", s: "/status", e: "/extension" } as const;

/** "?" opens help; "g" then a letter jumps to a page. Ignored while typing. */
export function KeyboardShortcuts() {
  const { lang, toggle } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const pending = useRef(0);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const el = e.target as HTMLElement;
      if (e.metaKey || e.ctrlKey || e.altKey || el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)) return;
      if (e.key === "?") { e.preventDefault(); setOpen((o) => !o); return; }
      if (e.key === "l") { toggle(); return; }
      if (e.key === "g") { pending.current = Date.now(); return; }
      if (Date.now() - pending.current < 1200 && e.key in GO) { pending.current = 0; nav({ to: GO[e.key as keyof typeof GO] }); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nav, toggle]);
  const rows: [string, string][] = [
    ["⌘/Ctrl K", L("Quick navigation", "দ্রুত নেভিগেশন")], ["?", L("Show this help", "এই সাহায্য দেখান")], ["L", L("Switch EN / বাং", "EN / বাং বদলান")],
    ["G A", L("Analyze", "বিশ্লেষণ")], ["G H", L("Home", "হোম")], ["G U", L("Use cases", "ব্যবহারের ক্ষেত্র")], ["G P", L("Pricing", "মূল্য")],
    ["G D", L("Developers", "ডেভেলপার")], ["G M", L("Model", "মডেল")], ["G S", L("Status", "স্ট্যাটাস")], ["G E", L("Extension", "এক্সটেনশন")], ["Esc", L("Close dialogs", "ডায়ালগ বন্ধ")],
  ];
  return (
    <>
      <button onClick={() => setOpen(true)} aria-label={L("Keyboard shortcuts (?)", "কিবোর্ড শর্টকাট (?)")} className="hidden md:inline-flex rounded-xl border border-border p-2 text-muted-foreground hover:text-foreground">
        <Keyboard className="h-4 w-4" aria-hidden />
      </button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader><DialogTitle>{L("Keyboard shortcuts", "কিবোর্ড শর্টকাট")}</DialogTitle></DialogHeader>
          <dl className="grid grid-cols-[auto_1fr] gap-x-6 gap-y-2 text-sm">
            {rows.map(([k, d]) => <div key={k} className="contents"><dt><kbd className="rounded-md border border-border px-1.5 py-0.5 font-mono text-xs">{k}</kbd></dt><dd className="text-muted-foreground">{d}</dd></div>)}
          </dl>
        </DialogContent>
      </Dialog>
    </>
  );
}
