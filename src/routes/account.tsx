import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { PageHeader, Section } from "@/components/ui-kit";
import { SignIn } from "@/components/SignIn";
import { DayBars, MixBar } from "@/components/account/BarChart";
import { downloadCsv } from "@/components/account/csv";
import { useLang, t } from "@/lib/i18n";
import { getAccount, claimMonthlyGrant, applyReferral } from "@/lib/account.functions";
import { isLowBalance } from "@/lib/credits";
import { Billing } from "@/components/account/Billing";
import { Teams } from "@/components/account/Teams";

export const Route = createFileRoute("/account")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [{ title: "Your account | VerifAI" }, { name: "description", content: "Your VerifAI credit balance, usage, API keys and referral link." }, { property: "og:title", content: "Your account | VerifAI" }, { property: "og:description", content: "Credit balance, usage and API keys." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: Account,
});

const REF_KEY = "verifai_ref";

function Account() {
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
      <PageHeader eyebrow={L("Account", "অ্যাকাউন্ট")} title={L("Credits and usage", "ক্রেডিট ও ব্যবহার")} />
      <Section>{session === undefined ? <div className="skeleton h-32" /> : !session ? <SignIn redirect="/account" /> : <Dashboard />}</Section>
    </div>
  );
}

type D = Awaited<ReturnType<typeof getAccount>>;

function Dashboard() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const fetchAcc = useServerFn(getAccount), claim = useServerFn(claimMonthlyGrant), refer = useServerFn(applyReferral);
  const [d, setD] = useState<D | null>(null);
  const load = () => fetchAcc().then(setD).catch(() => toast.error(L("Could not load your account", "অ্যাকাউন্ট লোড হয়নি")));
  useEffect(() => {
    const ref = localStorage.getItem(REF_KEY);
    (ref ? refer({ data: { referrer: ref } }).catch(() => null).finally(() => localStorage.removeItem(REF_KEY)) : Promise.resolve()).then(load);
  }, []);
  if (!d) return <div className="skeleton h-48" />;
  const link = `${window.location.origin}/account?ref=${d.userId}`;
  const low = isLowBalance(d.balance, d.rules);
  const reasonLabel: Record<string, string> = { grant: L("Grant", "অনুদান"), purchase: L("Purchase", "ক্রয়"), usage: L("Analysis", "বিশ্লেষণ"), reserve: L("Reserved", "সংরক্ষিত"), refund: L("Refund", "ফেরত"), expiry: L("Expired", "মেয়াদোত্তীর্ণ"), adjustment: L("Adjustment", "সমন্বয়") };
  return (
    <div className="space-y-6">
      <div className="flex justify-between items-center gap-3 flex-wrap text-sm">
        <span className="text-muted-foreground">{d.email}{!d.verified && ` · ${L("email not verified", "ইমেইল যাচাই হয়নি")}`}</span>
        <button onClick={() => supabase.auth.signOut()} className="text-xs text-highlight hover:underline">{L("Sign out", "সাইন আউট")}</button>
      </div>
      {low && <div role="status" className="rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">{L("Your credit balance is low.", "আপনার ক্রেডিট কমে গেছে।")}</div>}
      <div className="grid gap-4 md:grid-cols-3">
        <div className="surface rounded-2xl p-6">
          <p className="text-sm text-muted-foreground">{L("Credit balance", "ক্রেডিট ব্যালান্স")}</p>
          <p className="mt-1 font-mono text-3xl">{d.balance}</p>
          <p className="text-xs text-muted-foreground mt-1">{L(`${d.rules.credits_per_analysis} credit per analysis up to ${d.rules.max_seconds} s`, `${d.rules.max_seconds} সেকেন্ড পর্যন্ত প্রতি বিশ্লেষণে ${d.rules.credits_per_analysis} ক্রেডিট`)}</p>
        </div>
        <div className="surface rounded-2xl p-6">
          <p className="text-sm text-muted-foreground">{L("Free monthly credits", "মাসিক বিনামূল্যে ক্রেডিট")}</p>
          {d.grantedThisMonth ? <p className="mt-2 text-sm text-real">{L("Claimed this month", "এই মাসে নেওয়া হয়েছে")}</p>
            : !d.verified ? <p className="mt-2 text-sm">{L("Verify your email to claim.", "নিতে ইমেইল যাচাই করুন।")}</p>
            : <button onClick={() => claim().then(() => { toast.success(L("Credits added", "ক্রেডিট যোগ হয়েছে")); load(); }).catch((e) => toast.error(e.message))} className="mt-2 rounded-xl bg-primary text-primary-foreground px-4 py-2 text-sm font-semibold">{L(`Claim ${d.rules.free_monthly_grant} credits`, `${d.rules.free_monthly_grant} ক্রেডিট নিন`)}</button>}
        </div>
        <div className="surface rounded-2xl p-6">
          <p className="text-sm text-muted-foreground">{L("Referral link", "রেফারেল লিংক")}</p>
          <button onClick={() => navigator.clipboard.writeText(link).then(() => toast.success(L("Copied", "কপি হয়েছে")))} className="mt-2 text-xs font-mono break-all text-left underline">{link}</button>
          <p className="text-xs text-muted-foreground mt-2">{L(`You both get ${d.referrals.bonus} credits after they verify their email and finish one analysis (max ${d.referrals.cap}).`, `তারা ইমেইল যাচাই করে একটি বিশ্লেষণ শেষ করলে দুজনেই ${d.referrals.bonus} ক্রেডিট পাবেন (সর্বোচ্চ ${d.referrals.cap})।`)}</p>
          {d.referrals.total > 0 && <p className="text-xs mt-1">{d.referrals.rewarded}/{d.referrals.total} {L("rewarded", "পুরস্কৃত")}</p>}
        </div>
      </div>

      <Billing userId={d.userId} email={d.email} onChange={load} />
      <Teams userId={d.userId} email={d.email} onChange={load} />

      {d.receipts.length > 0 ? (
        <div className="surface rounded-2xl p-6 space-y-4">
          <div className="flex justify-between flex-wrap gap-2"><h2 className="font-display text-lg font-semibold">{L("Analyses per day (30 days)", "দৈনিক বিশ্লেষণ (৩০ দিন)")}</h2>
            <button className="btn-secondary text-xs" onClick={() => downloadCsv("verifai-usage.csv", d.receipts)}>{L("Export CSV", "CSV ডাউনলোড")}</button></div>
          <DayBars days={d.days} label={L("Analyses per day", "দৈনিক বিশ্লেষণ")} />
          <MixBar mix={d.mix} labels={{ fake: L("Likely fake", "সম্ভবত ভুয়া"), real: L("Likely real", "সম্ভবত আসল"), uncertain: L("Uncertain", "অনিশ্চিত") }} />
        </div>
      ) : <p className="text-sm text-muted-foreground">{L("No analyses linked to your account yet. API analyses with your keys appear here.", "এখনো কোনো বিশ্লেষণ নেই। আপনার কী দিয়ে API বিশ্লেষণ এখানে দেখাবে।")}</p>}

      {d.keys.length > 0 && (
        <div className="surface rounded-2xl p-6 overflow-x-auto"><h2 className="font-display text-lg font-semibold mb-3">{L("Usage per API key (30 days)", "API কী অনুযায়ী ব্যবহার (৩০ দিন)")}</h2>
          <table className="w-full text-sm"><tbody>{d.keys.map((k) => <tr key={k.id} className="border-t border-border"><td className="p-2">{k.name}</td><td className="p-2 font-mono">{k.key_prefix}…</td><td className="p-2">{k.revoked_at ? L("revoked", "বাতিল") : L("active", "সক্রিয়")}</td><td className="p-2 text-right font-mono">{k.uses30}</td></tr>)}</tbody></table>
          <Link to="/developers" className="text-xs underline mt-2 inline-block">{L("Manage keys and webhooks", "কী ও ওয়েবহুক পরিচালনা")}</Link>
        </div>
      )}

      {d.ledger.length > 0 && (
        <div className="surface rounded-2xl p-6 overflow-x-auto"><div className="flex justify-between mb-3 flex-wrap gap-2"><h2 className="font-display text-lg font-semibold">{L("Credit history", "ক্রেডিট ইতিহাস")}</h2>
          <button className="btn-secondary text-xs" onClick={() => downloadCsv("verifai-credits.csv", d.ledger)}>{L("Export CSV", "CSV ডাউনলোড")}</button></div>
          <table className="w-full text-sm"><tbody>{d.ledger.map((l) => <tr key={l.id} className="border-t border-border"><td className="p-2">{l.created_at.slice(0, 16).replace("T", " ")}</td><td className="p-2">{reasonLabel[l.reason] ?? l.reason}</td>
            <td className="p-2">{l.ref_id ? <Link to="/report/$id" params={{ id: l.ref_id }} className="underline font-mono">{l.ref_id.slice(0, 8)}</Link> : (l.note ?? "")}</td>
            <td className={`p-2 text-right font-mono ${l.delta < 0 ? "text-fake" : "text-real"}`}>{l.delta > 0 ? "+" : ""}{l.delta}</td></tr>)}</tbody></table>
        </div>
      )}
    </div>
  );
}
