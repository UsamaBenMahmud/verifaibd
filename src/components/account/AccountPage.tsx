import { useEffect, useState } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Section } from "@/components/ui-kit";
import { SignIn } from "@/components/SignIn";
import { useLang, t } from "@/lib/i18n";
import { AccountDashboard, REF_KEY } from "./AccountDashboard";

export function AccountPage({ redirect }: { redirect: string }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [session, setSession] = useState<Session | null | undefined>(undefined);
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get("ref");
    if (ref && /^[0-9a-f-]{36}$/i.test(ref)) localStorage.setItem(REF_KEY, ref);
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data } = supabase.auth.onAuthStateChange((_e, s) => setSession(s));
    return () => data.subscription.unsubscribe();
  }, []);
  return (
    <div>
      <PageHeader eyebrow={L("Dashboard", "ড্যাশবোর্ড")} title={L("Your credits, plan and history", "আপনার ক্রেডিট, প্ল্যান ও ইতিহাস")} />
      <Section>{session === undefined ? <div className="skeleton h-32" /> : !session ? <SignIn redirect={redirect} /> : <AccountDashboard />}</Section>
    </div>
  );
}
