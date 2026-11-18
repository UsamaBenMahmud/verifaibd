import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { DayBars, MixBar } from "@/components/account/BarChart";
import { downloadCsv } from "@/components/account/csv";
import { useLang, t } from "@/lib/i18n";
import { getAccount, applyReferral } from "@/lib/account.functions";
import { isLowBalance } from "@/lib/credits";
import { planName } from "@/lib/billing";
import { Billing } from "@/components/account/Billing";
import { Teams } from "@/components/account/Teams";
import { AccountSettings } from "@/components/account/AccountSettings";

export const REF_KEY = "verifai_ref";
const planActive = (s: { status: string; current_period_end: string | null } | null) => !!s && (["active", "trialing", "past_due"].includes(s.status) || (s.status === "canceled" && !!s.current_period_end && new Date(s.current_period_end) > new Date()));

type D = Awaited<ReturnType<typeof getAccount>>;

export function AccountDashboard() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const fetchAcc = useServerFn(getAccount), refer = useServerFn(applyReferral);
  const [d, setD] = useState<D | null>(null);
  const load = () => fetchAcc().then(setD).catch(() => toast.error(L("Could not load your account", "অ্যাকাউন্ট লোড হয়নি")));
  useEffect(() => {
    const ref = localStorage.getItem(REF_KEY);
    (ref ? refer({ data: { referrer: ref } }).catch(() => null).finally(() => localStorage.removeItem(REF_KEY)) : Promise.resolve()).then(load);
  }, []);
  if (!d) return <div className="skeleton h-48" />;
  const link = `${window.location.origin}/account?ref=${d.userId}`;
  const low = isLowBalance(d.balance, d.rules);
  const sourceLabel: Record<string, string> = { welcome: L("Welcome", "স্বাগত"), subscription: L("Monthly plan", "মাসিক প্ল্যান"), purchased: L("Purchased", "কেনা"), promo: L("Promotional", "প্রচারমূলক"), legacy: L("Earlier balance", "আগের ব্যালান্স") };
  const reasonLabel: Record<string, string> = { grant: L("Grant", "অনুদান"), purchase: L("Purchase", "ক্রয়"), usage: L("Analysis", "বিশ্লেষণ"), reserve: L("Reserved", "সংরক্ষিত"), refund: L("Refund", "ফেরত"), expiry: L("Expired", "মেয়াদোত্তীর্ণ"), adjustment: L("Adjustment", "সমন্বয়") };
  return (
    <div className="space-y-6">
      <nav aria-label={L("Dashboard sections", "ড্যাশবোর্ড অংশ")} className="flex gap-2 overflow-x-auto text-xs pb-1">
        {[["overview", L("Overview", "সারাংশ")], ["verify", L("Verify Media", "মিডিয়া যাচাই")], ["credits", L("My Credits", "আমার ক্রেডিট")], ["history", L("Verification History", "যাচাইয়ের ইতিহাস")], ["subscription", L("Subscription", "সাবস্ক্রিপশন")], ["billing", L("Billing & Transactions", "বিলিং ও লেনদেন")], ["settings", L("Settings", "সেটিংস")]].map(([id, label]) => id === "verify"
          ? <Link key={id} to="/analyze" className="rounded-full border border-border px-3 py-1.5 whitespace-nowrap hover:bg-muted">{label}</Link>
          : <a key={id} href={`#${id}`} className="rounded-full border border-border px-3 py-1.5 whitespace-nowrap hover:bg-muted">{label}</a>)}
      </nav>
      <h2 id="overview" className="font-display text-2xl font-semibold scroll-mt-24">{L("Welcome back!", "আবার স্বাগতম!")}</h2>
      <div className="flex justify-between items-center gap-3 flex-wrap text-sm">
        <span className="text-muted-foreground">{d.email}{!d.verified && ` · ${L("email not verified", "ইমেইল যাচাই হয়নি")}`}</span>
        <button onClick={() => supabase.auth.signOut()} className="text-xs text-highlight hover:underline">{L("Sign out", "সাইন আউট")}</button>
      </div>
      {low && <div role="status" className="rounded-xl border border-warning/50 bg-warning/10 p-3 text-sm">{L("Your credit balance is low.", "আপনার ক্রেডিট কমে গেছে।")}</div>}
      <div id="credits" className="grid gap-4 md:grid-cols-3 scroll-mt-24">
        <div className="surface rounded-2xl p-6">
          <p className="text-sm text-muted-foreground">{L("Credit balance", "ক্রেডিট ব্যালান্স")}</p>
          <p className="mt-1 font-mono text-3xl">{d.balance}</p>
          <ul className="text-xs text-muted-foreground mt-2 space-y-0.5">{d.breakdown.map((b) => <li key={b.source} className="flex justify-between gap-2"><span>{sourceLabel[b.source] ?? b.source}{b.next_expiry ? ` · ${L("expires", "মেয়াদ")} ${b.next_expiry.slice(0, 10)}` : ""}</span><span className="font-mono">{b.remaining}</span></li>)}</ul>
          <p className="text-xs text-muted-foreground mt-2">{L(`Used this month: ${d.usedThisMonth} · Verifications (30 days): ${d.totalVerifications}`, `এই মাসে ব্যবহৃত: ${d.usedThisMonth} · যাচাই (৩০ দিন): ${d.totalVerifications}`)}</p>
        </div>
        <div className="surface rounded-2xl p-6">
          <p className="text-sm text-muted-foreground">{L("Current plan", "বর্তমান প্ল্যান")}</p>
          <p className="mt-1 font-display text-2xl">{planActive(d.subscription) ? planName(d.subscription?.price_id) : L("Free", "ফ্রি")}</p>
          {planActive(d.subscription) && d.subscription?.current_period_end && <p className="text-xs text-muted-foreground mt-1">{d.subscription.cancel_at_period_end || d.subscription.status === "canceled" ? L("Access ends", "অ্যাক্সেস শেষ") : L("Next renewal", "পরের নবায়ন")} {d.subscription.current_period_end.slice(0, 10)}</p>}
          {!d.verified && <p className="text-xs mt-2 text-warning">{L("Confirm your email to receive your 10 welcome credits.", "১০টি স্বাগত ক্রেডিট পেতে ইমেইল নিশ্চিত করুন।")}</p>}
          <Link to="/pricing" className="text-xs underline mt-2 inline-block">{L("Plans and credit packs", "প্ল্যান ও ক্রেডিট প্যাক")}</Link>
        </div>
        <div className="surface rounded-2xl p-6">
          <p className="text-sm text-muted-foreground">{L("Referral link", "রেফারেল লিংক")}</p>
          <button onClick={() => navigator.clipboard.writeText(link).then(() => toast.success(L("Copied", "কপি হয়েছে")))} className="mt-2 text-xs font-mono break-all text-left underline">{link}</button>
          <p className="text-xs text-muted-foreground mt-2">{L(`You both get ${d.referrals.bonus} credits after they verify their email and finish one analysis (max ${d.referrals.cap}).`, `তারা ইমেইল যাচাই করে একটি বিশ্লেষণ শেষ করলে দুজনেই ${d.referrals.bonus} ক্রেডিট পাবেন (সর্বোচ্চ ${d.referrals.cap})।`)}</p>
          {d.referrals.total > 0 && <p className="text-xs mt-1">{d.referrals.rewarded}/{d.referrals.total} {L("rewarded", "পুরস্কৃত")}</p>}
        </div>
      </div>

      <div id="subscription" className="scroll-mt-24"><Billing userId={d.userId} email={d.email} onChange={load} /></div>
      <Teams userId={d.userId} email={d.email} onChange={load} />

      <div id="history" className="surface rounded-2xl p-6 overflow-x-auto scroll-mt-24">
        <h2 className="font-display text-lg font-semibold mb-3">{L("Verification history", "যাচাইয়ের ইতিহাস")}</h2>
        {d.receipts.length === 0 ? <p className="text-sm text-muted-foreground">{L("No verifications yet.", "এখনো কোনো যাচাই নেই।")} <Link to="/analyze" className="underline">{L("Verify a file", "একটি ফাইল যাচাই করুন")}</Link></p> :
        <table className="w-full text-sm"><thead className="text-left text-muted-foreground"><tr><th className="p-2">{L("Date", "তারিখ")}</th><th className="p-2">{L("Source", "উৎস")}</th><th className="p-2">{L("Verdict", "ফলাফল")}</th><th className="p-2 text-right">{L("Credits", "ক্রেডিট")}</th><th className="p-2">{L("Report", "রিপোর্ট")}</th></tr></thead>
          <tbody>{d.receipts.slice(0, 50).map((r) => <tr key={r.id} className="border-t border-border"><td className="p-2 whitespace-nowrap">{r.created_at.slice(0, 16).replace("T", " ")}</td><td className="p-2">{r.source}</td><td className="p-2">{r.verdict.replace(/_/g, " ")}</td><td className="p-2 text-right font-mono">{r.credits ?? "—"}</td><td className="p-2"><Link to="/report/$id" params={{ id: r.id }} className="underline font-mono">{r.id.slice(0, 8)}</Link></td></tr>)}</tbody></table>}
      </div>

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
        <div id="billing" className="surface rounded-2xl p-6 overflow-x-auto scroll-mt-24"><div className="flex justify-between mb-3 flex-wrap gap-2"><h2 className="font-display text-lg font-semibold">{L("Credit history", "ক্রেডিট ইতিহাস")}</h2>
          <button className="btn-secondary text-xs" onClick={() => downloadCsv("verifai-credits.csv", d.ledger)}>{L("Export CSV", "CSV ডাউনলোড")}</button></div>
          <table className="w-full text-sm"><tbody>{d.ledger.map((l) => <tr key={l.id} className="border-t border-border"><td className="p-2">{l.created_at.slice(0, 16).replace("T", " ")}</td><td className="p-2">{reasonLabel[l.reason] ?? l.reason}</td>
            <td className="p-2">{l.ref_id ? <Link to="/report/$id" params={{ id: l.ref_id }} className="underline font-mono">{l.ref_id.slice(0, 8)}</Link> : (l.note ?? "")}</td>
            <td className={`p-2 text-right font-mono ${l.delta < 0 ? "text-fake" : "text-real"}`}>{l.delta > 0 ? "+" : ""}{l.delta}</td></tr>)}</tbody></table>
        </div>
      )}
      <div id="settings" className="scroll-mt-24"><AccountSettings email={d.email} /></div>
    </div>
  );
}
