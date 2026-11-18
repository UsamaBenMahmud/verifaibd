import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { UserCircle2 } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { useLang, t } from "@/lib/i18n";

export function ProfileMenu() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const nav = useNavigate();
  const qc = useQueryClient();
  const [email, setEmail] = useState<string | null | undefined>(undefined);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setEmail(data.session?.user.email ?? null));
    const { data } = supabase.auth.onAuthStateChange((e, s) => {
      setEmail(s?.user.email ?? null);
      if (e === "SIGNED_IN") {
        let next: string | null = null;
        try { next = sessionStorage.getItem("verifai_after_login"); sessionStorage.removeItem("verifai_after_login"); } catch { /* ignore */ }
        if (next && next.startsWith("/") && !next.startsWith("//")) nav({ href: next });
      }
    });
    const close = (ev: MouseEvent) => { if (!ref.current?.contains(ev.target as Node)) setOpen(false); };
    document.addEventListener("mousedown", close);
    return () => { data.subscription.unsubscribe(); document.removeEventListener("mousedown", close); };
  }, [nav]);
  if (email === undefined) return <span className="w-8" aria-hidden />;
  if (!email) return <Link to="/login" className="whitespace-nowrap rounded-xl border border-border px-3 py-1.5 text-xs font-semibold">{L("Sign in", "সাইন ইন")}</Link>;
  const out = async () => { setOpen(false); await qc.cancelQueries(); qc.clear(); await supabase.auth.signOut(); nav({ to: "/login", replace: true }); };
  const items: [string, string][] = [["overview", L("Dashboard", "ড্যাশবোর্ড")], ["credits", L("My Credits", "আমার ক্রেডিট")], ["subscription", L("My Subscription", "আমার সাবস্ক্রিপশন")], ["history", L("Verification History", "যাচাইয়ের ইতিহাস")], ["billing", L("Billing History", "বিলিং ইতিহাস")], ["settings", L("Account Settings", "অ্যাকাউন্ট সেটিংস")]];
  return (
    <div className="relative" ref={ref}>
      <button onClick={() => setOpen(!open)} aria-expanded={open} aria-haspopup="menu" aria-label={L("Account menu", "অ্যাকাউন্ট মেনু")} className="p-1.5 rounded-xl border border-border"><UserCircle2 className="h-5 w-5" /></button>
      {open && (
        <div role="menu" className="absolute right-0 mt-2 w-56 rounded-xl border border-border bg-background p-2 shadow-lg flex flex-col text-sm z-50">
          <p className="px-3 py-1.5 text-xs text-muted-foreground truncate">{email}</p>
          {items.map(([h, label]) => <Link key={h} role="menuitem" to="/dashboard" hash={h} onClick={() => setOpen(false)} className="px-3 py-2 rounded-lg hover:bg-muted">{label}</Link>)}
          <button role="menuitem" onClick={out} className="text-left px-3 py-2 rounded-lg hover:bg-muted text-fake">{L("Logout", "লগ আউট")}</button>
        </div>
      )}
    </div>
  );
}
