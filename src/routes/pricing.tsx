import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section } from "@/components/ui-kit";
import { PilotForm } from "@/components/PilotForm";
import { ImpactForm } from "@/components/ImpactForm";
import { Link } from "@tanstack/react-router";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";
import { WEB_LIMIT_PER_HOUR, LIVE_LIMIT_PER_HOUR, SANDBOX_LIMIT_PER_HOUR, MAX_MB } from "@/lib/apiLimits";
import { CONTACT_EMAIL } from "@/lib/links";
import { PLANS, PACKS, PLUS_PRICE_ID, PRO_PRICE_ID, REFUND_DAYS } from "@/lib/billing";
import { useState } from "react";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { openCheckout, getPaddleEnvironment } from "@/lib/paddle";

export const Route = createFileRoute("/pricing")({
  staticData: { sitemap: true },
  head: () => pageHead("Pricing | VerifAI", "VerifAI plans: Free with 10 credits, Plus ৳299/month, Pro ৳999/month, Enterprise. Credits scale with video length and resolution.", "/pricing"),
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
      if (!data.user) { toast.info(L("Sign in before buying credits.", "ক্রেডিট কেনার আগে সাইন ইন করুন।")); window.location.assign("/login?next=/pricing"); return; }
      await openCheckout({ priceId, userId: data.user.id, email: data.user.email });
    } catch { toast.error(L("Checkout could not open. Please retry.", "চেকআউট খোলা যায়নি। আবার চেষ্টা করুন।")); }
    finally { setBusy(false); }
  };
  const sandbox = getPaddleEnvironment() === "sandbox";
  const cards = [
    { id: "free", name: L("Free", "ফ্রি"), price: "৳0", sub: L("10 one-time welcome credits", "১০টি এককালীন স্বাগত ক্রেডিট"),
      feats: [L("Image and video verification", "ছবি ও ভিডিও যাচাই"), L("Basic signed reports", "সাধারণ স্বাক্ষরিত রিপোর্ট"), L("Personal dashboard", "ব্যক্তিগত ড্যাশবোর্ড"), L("Limited history", "সীমিত ইতিহাস"), L("Standard processing", "সাধারণ প্রক্রিয়াকরণ")],
      cta: <Link to="/signup" className="btn-secondary w-full justify-center">{L("Get Started", "শুরু করুন")}</Link> },
    { id: "plus", name: "Plus", price: L("৳299 / month", "৳২৯৯ / মাস"), sub: L("100 credits every month", "প্রতি মাসে ১০০ ক্রেডিট"),
      feats: [L("All Free features", "ফ্রির সব সুবিধা"), L("Full signed reports", "পূর্ণ স্বাক্ষরিত রিপোর্ট"), L("Verification history", "যাচাইয়ের ইতিহাস"), L("Credit usage analytics", "ক্রেডিট ব্যবহারের বিশ্লেষণ"), L("Standard email support", "সাধারণ ইমেইল সহায়তা")],
      cta: <button disabled={busy} onClick={() => buy(PLUS_PRICE_ID)} className="btn-secondary w-full justify-center">{L("Subscribe to Plus", "Plus সাবস্ক্রাইব")}</button> },
    { id: "pro", name: "Pro", price: L("৳999 / month", "৳৯৯৯ / মাস"), sub: L("450 credits every month", "প্রতি মাসে ৪৫০ ক্রেডিট"), best: true,
      feats: [L("All Plus features", "Plus-এর সব সুবিধা"), L("Extended history", "বর্ধিত ইতিহাস"), L("API access with usage limits", "সীমাসহ API অ্যাক্সেস"), L("Advanced usage analytics", "উন্নত ব্যবহার বিশ্লেষণ"), L("Priority support", "অগ্রাধিকার সহায়তা")],
      cta: <button disabled={busy} onClick={() => buy(PRO_PRICE_ID)} className="btn-primary w-full justify-center">{L("Upgrade to Pro", "Pro-তে আপগ্রেড")}</button> },
    { id: "ent", name: L("Enterprise", "এন্টারপ্রাইজ"), price: L("Custom pricing", "কাস্টম মূল্য"), sub: L("Custom monthly credits", "কাস্টম মাসিক ক্রেডিট"),
      feats: [L("Volume pricing", "পরিমাণভিত্তিক মূল্য"), L("Team accounts and shared credit pool", "টিম অ্যাকাউন্ট ও শেয়ার্ড ক্রেডিট পুল"), L("API integration", "API ইন্টিগ্রেশন"), L("Custom support and agreements", "কাস্টম সহায়তা ও চুক্তি")],
      cta: <a href="#pilot" className="btn-secondary w-full justify-center">{L("Contact Sales", "সেলসে যোগাযোগ")}</a> },
  ];
  return (
    <div>
      <PageHeader eyebrow={L("Pricing", "মূল্য")} title={L("Pay for what you verify.", "যতটুকু যাচাই, ততটুকু মূল্য।")} intro={L("Credits scale with each file's length and resolution. Start free with 10 credits.", "প্রতিটি ফাইলের দৈর্ঘ্য ও রেজোলিউশন অনুযায়ী ক্রেডিট লাগে। ১০ ক্রেডিট দিয়ে বিনামূল্যে শুরু করুন।")} />
      <Section>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {cards.map((x) => (
            <div key={x.id} className={`surface rounded-2xl p-6 flex flex-col ${x.best ? "ring-2 ring-primary" : ""}`}>
              <div className="flex items-center justify-between gap-2"><h2 className="font-display text-xl font-semibold">{x.name}</h2>{x.best && <span className="rounded-full bg-primary text-primary-foreground px-2 py-0.5 text-[11px] font-semibold">{L("Recommended", "প্রস্তাবিত")}</span>}</div>
              <p className="mt-2 font-mono text-2xl text-highlight">{x.price}</p>
              <p className="mt-1 text-sm">{x.sub}</p>
              <ul className="mt-4 space-y-1.5 text-sm text-muted-foreground flex-1">{x.feats.map((f) => <li key={f}>• {f}</li>)}</ul>
              <div className="mt-5">{x.cta}</div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted-foreground max-w-3xl">{L(`Plus and Pro renew monthly through Paddle and can be cancelled any time; access continues until the end of the paid month. Prices are shown in Taka and charged in USD (Plus about $${PLANS[0].usd}, Pro about $${PLANS[1].usd}). Tax, if any, is added at checkout. Unused monthly credits expire at the end of each billing period.`, `Plus ও Pro প্রতি মাসে Paddle-এর মাধ্যমে নবায়ন হয় এবং যেকোনো সময় বাতিল করা যায়; পরিশোধিত মাস শেষ পর্যন্ত অ্যাক্সেস থাকে। দাম টাকায় দেখানো, চার্জ হয় USD-তে (Plus প্রায় $${PLANS[0].usd}, Pro প্রায় $${PLANS[1].usd})। কর থাকলে চেকআউটে যোগ হয়। অব্যবহৃত মাসিক ক্রেডিট প্রতি বিলিং পর্বের শেষে মেয়াদোত্তীর্ণ হয়।`)}</p>
        <p className="mt-2 text-sm" role="status">{sandbox ? L("Payments are in test mode: no real money is charged yet. Live payments open after seller approval.", "পেমেন্ট টেস্ট মোডে: এখনো বাস্তব অর্থ নেওয়া হয় না। বিক্রেতা অনুমোদনের পর লাইভ পেমেন্ট চালু হবে।") : L("Payments are processed by Paddle.com, our Merchant of Record.", "পেমেন্ট প্রক্রিয়া করে Paddle.com, আমাদের Merchant of Record।")}</p>
      </Section>
      <Section id="packs" title={L("One-time credit packs", "এককালীন ক্রেডিট প্যাক")}>
        <div className="grid gap-4 sm:grid-cols-3">
          {PACKS.map((p) => (
            <div key={p.priceId} className="surface rounded-2xl p-6">
              <p className="font-display text-xl font-semibold">{L(`${p.credits} credits`, `${p.credits} ক্রেডিট`)}</p>
              <p className="mt-1 font-mono text-highlight">৳{p.bdt} <span className="text-xs text-muted-foreground">(~${p.usd})</span></p>
              <button disabled={busy} onClick={() => buy(p.priceId)} className="btn-secondary mt-4">{L("Buy Credits", "ক্রেডিট কিনুন")}</button>
            </div>
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{L(`Purchased credits never expire and stack with any plan. ${REFUND_DAYS}-day refunds.`, `কেনা ক্রেডিটের মেয়াদ শেষ হয় না এবং যেকোনো প্ল্যানের সাথে যোগ হয়। ${REFUND_DAYS} দিনের ফেরত।`)}</p>
      </Section>
      <Section title={L("How credits are charged", "কীভাবে ক্রেডিট লাগে")}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="surface rounded-2xl p-6 overflow-x-auto">
            <h3 className="font-display font-semibold">{L("Video", "ভিডিও")}</h3>
            <p className="mt-1 text-xs text-muted-foreground">{L("Credits = ceil(seconds ÷ 10) × resolution multiplier", "ক্রেডিট = ceil(সেকেন্ড ÷ ১০) × রেজোলিউশন গুণক")}</p>
            <table className="mt-3 w-full text-sm"><tbody>
              {[["≤ 480p", 1], ["≤ 720p", 1], ["≤ 1080p", 2]].map(([k, v]) => <tr key={k} className="border-t border-border"><td className="p-2">{k}</td><td className="p-2 text-right font-mono">{v} / 10 s</td></tr>)}
            </tbody></table>
            <p className="mt-2 text-xs text-muted-foreground">{L(`Examples: 8 s 720p = 1 · 20 s 1080p = 4 · 30 s 1080p = 6. Limit ${MAX_MB} MB and 30 s; 2K/4K not supported yet.`, `উদাহরণ: ৮ সে. 720p = ১ · ২০ সে. 1080p = ৪ · ৩০ সে. 1080p = ৬। সীমা ${MAX_MB} MB ও ৩০ সে.; 2K/4K এখনো সমর্থিত নয়।`)}</p>
          </div>
          <div className="surface rounded-2xl p-6 overflow-x-auto">
            <h3 className="font-display font-semibold">{L("Image", "ছবি")}</h3>
            <table className="mt-3 w-full text-sm"><tbody>
              {[["≤ 2 MP", 1], ["2–8 MP", 2], ["> 8 MP", 3]].map(([k, v]) => <tr key={k} className="border-t border-border"><td className="p-2">{k}</td><td className="p-2 text-right font-mono">{v}</td></tr>)}
            </tbody></table>
            <p className="mt-2 text-xs text-muted-foreground">{L("Standard aspect ratios cost nothing extra. Limit 10 MB. You always see the price before verifying, and failed checks are refunded.", "সাধারণ অনুপাতে অতিরিক্ত খরচ নেই। সীমা ১০ MB। যাচাইয়ের আগে সবসময় মূল্য দেখবেন, ব্যর্থ যাচাইয়ে ফেরত।")}</p>
          </div>
        </div>
        <p className="mt-3 text-xs text-muted-foreground">{L(`API: sandbox keys ${SANDBOX_LIMIT_PER_HOUR}/hour, live keys ${LIVE_LIMIT_PER_HOUR}/hour; web checks ${WEB_LIMIT_PER_HOUR}/hour.`, `API: স্যান্ডবক্স কী ঘণ্টায় ${SANDBOX_LIMIT_PER_HOUR}, লাইভ কী ঘণ্টায় ${LIVE_LIMIT_PER_HOUR}; ওয়েব ঘণ্টায় ${WEB_LIMIT_PER_HOUR}।`)}</p>
        {CONTACT_EMAIL && <p className="mt-2 text-sm text-muted-foreground">{L("Enterprise:", "এন্টারপ্রাইজ:")} <a className="underline" href={`mailto:${CONTACT_EMAIL}`}>{CONTACT_EMAIL}</a></p>}
      </Section>
      <Section id="impact" title={L("Impact credits", "ইমপ্যাক্ট ক্রেডিট")}>
        <p className="text-sm text-muted-foreground mb-4 max-w-2xl">{L("NGOs, newsrooms, fact-checkers and universities can apply for free credits. We review each application and add approved credits to your account.", "এনজিও, নিউজরুম, ফ্যাক্ট-চেকার ও বিশ্ববিদ্যালয় বিনামূল্যে ক্রেডিটের আবেদন করতে পারে। প্রতিটি আবেদন পর্যালোচনা করে অনুমোদিত ক্রেডিট অ্যাকাউন্টে যোগ করা হয়।")}</p>
        <ImpactForm />
      </Section>
      <Section id="pilot" title={L("Request a pilot", "পাইলটের অনুরোধ")}><PilotForm /></Section>
    </div>
  );
}
