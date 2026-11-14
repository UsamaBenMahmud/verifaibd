import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section, Planned } from "@/components/ui-kit";
import { PilotForm } from "@/components/PilotForm";
import { ImpactForm } from "@/components/ImpactForm";
import { Link } from "@tanstack/react-router";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";
import { WEB_LIMIT_PER_HOUR, LIVE_LIMIT_PER_HOUR, SANDBOX_LIMIT_PER_HOUR, MAX_MB } from "@/lib/apiLimits";
import { CONTACT_EMAIL } from "@/lib/links";
import { PLAN_PRICE_ID, PACK_PRICE_ID, DISPLAY_PRICE, CREDITS_PER_PRICE, REFUND_DAYS } from "@/lib/billing";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { openCheckout, getPaddleEnvironment } from "@/lib/paddle";

export const Route = createFileRoute("/pricing")({
  staticData: { sitemap: true },
  head: () => pageHead("Pricing | VerifAI", "Free for citizens, free pilots for NGOs, newsrooms and universities, and per-verification Enterprise API pricing on request.", "/pricing"),
  component: Pricing,
});

function Pricing() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [busy, setBusy] = useState(false);
  const buy = async (priceId: string) => {
    setBusy(true);
    try {
      const { data } = await supabase.auth.getUser();
      if (!data.user) { toast.info(L("Sign in on Account before buying credits.", "ক্রেডিট কেনার আগে অ্যাকাউন্টে সাইন ইন করুন।")); return; }
      await openCheckout({ priceId, userId: data.user.id, email: data.user.email });
    } catch { toast.error(L("Checkout could not open. Please retry.", "চেকআউট খোলা যায়নি। আবার চেষ্টা করুন।")); }
    finally { setBusy(false); }
  };
  const tiers = [
    { name: L("Citizen", "নাগরিক"), price: L("Free", "বিনামূল্যে"), body: L(`Fair use: ${WEB_LIMIT_PER_HOUR} analyses per hour, ${MAX_MB} MB per video.`, `ন্যায্য ব্যবহার: ঘণ্টায় ${WEB_LIMIT_PER_HOUR}টি বিশ্লেষণ, ভিডিও প্রতি ${MAX_MB} MB।`) },
    { name: L("Pilot", "পাইলট"), price: L("Free for approved partners", "অনুমোদিত অংশীদারদের জন্য বিনামূল্যে"), body: L("For NGOs, newsrooms and universities. Four-week pilot with API access.", "এনজিও, নিউজরুম ও বিশ্ববিদ্যালয়ের জন্য। API সহ চার সপ্তাহের পাইলট।") },
    { name: L("Enterprise API", "এন্টারপ্রাইজ API"), price: L("Contact us", "যোগাযোগ করুন"), body: L("Priced per verification. Volume and terms agreed directly.", "প্রতি যাচাই অনুযায়ী মূল্য। পরিমাণ ও শর্ত সরাসরি ঠিক হয়।") },
  ];
  const rows: [string, string, string, React.ReactNode][] = [
    [L("Limits", "সীমা"), L(`${WEB_LIMIT_PER_HOUR}/hour (web)`, `ঘণ্টায় ${WEB_LIMIT_PER_HOUR} (ওয়েব)`), L(`${SANDBOX_LIMIT_PER_HOUR}/hour sandbox, ${LIVE_LIMIT_PER_HOUR}/hour live key`, `স্যান্ডবক্স ঘণ্টায় ${SANDBOX_LIMIT_PER_HOUR}, লাইভ ঘণ্টায় ${LIVE_LIMIT_PER_HOUR}`), L("Agreed per contract", "চুক্তি অনুযায়ী")],
    [L("API access", "API অ্যাক্সেস"), L("Sandbox key only", "শুধু স্যান্ডবক্স কী"), L("Yes", "হ্যাঁ"), L("Yes", "হ্যাঁ")],
    [L("Signed receipts", "স্বাক্ষরিত রসিদ"), L("Yes", "হ্যাঁ"), L("Yes", "হ্যাঁ"), L("Yes", "হ্যাঁ")],
    [L("Support", "সহায়তা"), L("Community / email", "ইমেইল"), L("Direct with the team", "দলের সাথে সরাসরি"), L("Contact us", "যোগাযোগ করুন")],
    [L("SLA", "SLA"), "—", "—", <Planned key="p" label={L("Planned", "পরিকল্পিত")} />],
  ];
  return (
    <div>
      <PageHeader eyebrow={L("Pricing", "মূল্য")} title={L("Free for citizens. Fair for organizations.", "নাগরিকদের জন্য বিনামূল্যে। প্রতিষ্ঠানের জন্য ন্যায্য।")} intro={L("No invented prices. Enterprise terms are agreed directly.", "কোনো বানানো দাম নেই। এন্টারপ্রাইজ শর্ত সরাসরি ঠিক হয়।")} />
      <Section>
        <div className="grid gap-4 md:grid-cols-3">
          {tiers.map((x) => (
            <div key={x.name} className="surface rounded-2xl p-6">
              <h2 className="font-display text-xl font-semibold">{x.name}</h2>
              <p className="mt-2 font-mono text-highlight">{x.price}</p>
              <p className="mt-3 text-sm text-muted-foreground">{x.body}</p>
            </div>
          ))}
        </div>
      </Section>
      <Section title={L("Compare", "তুলনা")}>
        <div className="surface rounded-2xl overflow-x-auto" tabIndex={0} role="region" aria-label="Plan comparison">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground"><tr><th className="p-4" scope="col"></th>{tiers.map((x) => <th key={x.name} scope="col" className="p-4 font-medium">{x.name}</th>)}</tr></thead>
            <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-border">{r.map((c, i) => i === 0 ? <th key={i} scope="row" className="p-4 text-left font-medium">{c}</th> : <td key={i} className="p-4 text-muted-foreground">{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
        {CONTACT_EMAIL && <p className="mt-4 text-sm text-muted-foreground">{L("Enterprise:", "এন্টারপ্রাইজ:")} <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>}
        <div className="surface rounded-2xl p-5 mt-4">
          <h3 className="font-display font-semibold">{L("How we price", "আমরা কীভাবে মূল্য নির্ধারণ করি")}</h3>
          <p className="mt-1 text-sm text-muted-foreground">{L("Price per verification = infrastructure cost per analysis plus margin. Paid plans start at demo prices during our pilot.", "প্রতি যাচাইয়ের মূল্য = প্রতি বিশ্লেষণের অবকাঠামো খরচ ও মার্জিন। পাইলট চলাকালীন পেইড প্ল্যান ডেমো মূল্যে।")}</p>
        </div>
      </Section>
      <Section title={L("Paid plans", "পেইড প্ল্যান")}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="surface rounded-2xl p-6"><h3 className="font-display text-lg font-semibold">{L("Pilot plan", "পাইলট প্ল্যান")}</h3><p className="mt-1 font-mono text-highlight">{DISPLAY_PRICE[PLAN_PRICE_ID]}</p><p className="mt-2 text-sm text-muted-foreground">{L(`${CREDITS_PER_PRICE[PLAN_PRICE_ID]} credits every month. Cancel any time.`, `প্রতি মাসে ${CREDITS_PER_PRICE[PLAN_PRICE_ID]} ক্রেডিট। যেকোনো সময় বাতিল।`)}</p><button disabled={busy} onClick={() => buy(PLAN_PRICE_ID)} className="btn-primary mt-4">{L("Subscribe", "সাবস্ক্রাইব করুন")}</button></div>
          <div className="surface rounded-2xl p-6"><h3 className="font-display text-lg font-semibold">{L("Credit pack", "ক্রেডিট প্যাক")}</h3><p className="mt-1 font-mono text-highlight">{DISPLAY_PRICE[PACK_PRICE_ID]}</p><p className="mt-2 text-sm text-muted-foreground">{L(`${CREDITS_PER_PRICE[PACK_PRICE_ID]} credits, one-time. Can fund a team pool.`, `${CREDITS_PER_PRICE[PACK_PRICE_ID]} ক্রেডিট, এককালীন। টিম পুলেও দেওয়া যায়।`)}</p><button disabled={busy} onClick={() => buy(PACK_PRICE_ID)} className="btn-primary mt-4">{L("Buy 100 credits", "১০০ ক্রেডিট কিনুন")}</button></div>
        </div>
        <Link to="/account" className="btn-primary mt-4 inline-flex">{L("Buy on your account page", "অ্যাকাউন্ট পাতায় কিনুন")}</Link>
        <p className="mt-3 text-xs text-muted-foreground">{L(`Demo pricing. ${REFUND_DAYS}-day refunds. Payments are processed by Paddle.com, our Merchant of Record.`, `ডেমো মূল্য। ${REFUND_DAYS} দিনের ফেরত। পেমেন্ট প্রক্রিয়া করে Paddle.com, আমাদের Merchant of Record।`)}</p>
        <p className="mt-2 text-sm text-muted-foreground">{getPaddleEnvironment() === "sandbox" ? L("Test checkout: no real money is charged. Live sales await seller approval.", "টেস্ট চেকআউট: বাস্তব অর্থ নেওয়া হয় না। লাইভ বিক্রয় বিক্রেতার অনুমোদনের অপেক্ষায়।") : L("Live checkout requires Paddle seller approval.", "লাইভ চেকআউটে Paddle-এর বিক্রেতা অনুমোদন প্রয়োজন।")}</p>
      </Section>
      <Section title={L("Credits", "ক্রেডিট")}>
        <p className="text-sm text-muted-foreground max-w-2xl">{L("Live API keys use 1 credit per analysis up to 30 seconds. If an analysis fails, the credit is refunded automatically. Verified accounts can claim free monthly credits on their account page. Buy the Pilot plan or credit packs on your account page.", "লাইভ API কী ৩০ সেকেন্ড পর্যন্ত প্রতি বিশ্লেষণে ১ ক্রেডিট ব্যবহার করে। বিশ্লেষণ ব্যর্থ হলে ক্রেডিট স্বয়ংক্রিয়ভাবে ফেরত হয়। যাচাইকৃত অ্যাকাউন্ট অ্যাকাউন্ট পাতায় মাসিক বিনামূল্যে ক্রেডিট নিতে পারে। পাইলট প্ল্যান বা ক্রেডিট প্যাক অ্যাকাউন্ট পাতায় কিনুন।")}</p>
        <Link to="/account" className="mt-3 inline-block text-sm underline">{L("Go to your account", "আপনার অ্যাকাউন্টে যান")}</Link>
      </Section>
      <Section id="impact" title={L("Impact credits", "ইমপ্যাক্ট ক্রেডিট")}>
        <p className="text-sm text-muted-foreground mb-4 max-w-2xl">{L("NGOs, newsrooms, fact-checkers and universities can apply for free credits. We review each application and add approved credits to your account.", "এনজিও, নিউজরুম, ফ্যাক্ট-চেকার ও বিশ্ববিদ্যালয় বিনামূল্যে ক্রেডিটের আবেদন করতে পারে। প্রতিটি আবেদন পর্যালোচনা করে অনুমোদিত ক্রেডিট অ্যাকাউন্টে যোগ করা হয়।")}</p>
        <ImpactForm />
      </Section>
      <Section id="pilot" title={L("Request a pilot", "পাইলটের অনুরোধ")}><PilotForm /></Section>
    </div>
  );
}
