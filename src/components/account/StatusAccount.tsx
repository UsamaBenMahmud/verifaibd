import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { useServerFn } from "@tanstack/react-start";
import { supabase } from "@/integrations/supabase/client";
import { getAccount } from "@/lib/account.functions";
import { useLang, t } from "@/lib/i18n";
import { Section } from "@/components/ui-kit";

export function StatusAccount() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const load = useServerFn(getAccount);
  const [account, setAccount] = useState<Awaited<ReturnType<typeof getAccount>> | null>(null);
  useEffect(() => {
    let active = true;
    const refresh = async () => {
      const { data } = await supabase.auth.getSession();
      if (!data.session) { if (active) setAccount(null); return; }
      try { const a = await load(); if (active) setAccount(a); } catch { if (active) setAccount(null); }
    };
    void refresh();
    const timer = setInterval(refresh, 15000);
    const { data } = supabase.auth.onAuthStateChange(() => { setTimeout(refresh, 0); });
    return () => { active = false; clearInterval(timer); data.subscription.unsubscribe(); };
  }, [load]);
  if (!account) return null;
  const latest = account.receipts[0];
  return <Section title={L("Your credits and latest verdict", "আপনার ক্রেডিট ও সর্বশেষ ফলাফল")}>
    <div className="flex flex-wrap gap-8" aria-live="polite">
      <div><p className="text-sm text-muted-foreground">{L("Your credit balance", "আপনার ক্রেডিট ব্যালান্স")}</p><p className="font-mono text-3xl mt-2">{account.balance}</p></div>
      {latest && <div><p className="text-sm text-muted-foreground">{L("Latest completed analysis", "সর্বশেষ সম্পূর্ণ বিশ্লেষণ")}</p><Link to="/report/$id" params={{ id: latest.id }} className="underline block mt-2">{latest.verdict.includes("FAKE") ? L("Likely Fake", "সম্ভবত ভুয়া") : latest.verdict.includes("REAL") ? L("Likely Real", "সম্ভবত আসল") : L("Uncertain", "অনিশ্চিত")}</Link><p className="text-xs text-muted-foreground mt-1">{new Date(latest.created_at).toLocaleString(lang === "bn" ? "bn-BD" : "en-GB")}</p></div>}
      <Link to="/account" className="btn-secondary self-center">{L("Billing and credit history", "বিলিং ও ক্রেডিট ইতিহাস")}</Link>
    </div>
  </Section>;
}