import { useEffect, useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { getBilling, getPortalUrl, changePlan } from "@/lib/billing.functions";
import { openCheckout, getPaddleEnvironment } from "@/lib/paddle";
import { PLANS, PACKS, PLUS_PRICE_ID, PRO_PRICE_ID, REFUND_DAYS, planName } from "@/lib/billing";
import { useLang, t } from "@/lib/i18n";

type B = Awaited<ReturnType<typeof getBilling>>;

export function Billing({ userId, email, onChange }: { userId: string; email: string; onChange?: () => void }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const env = getPaddleEnvironment();
  const fetchB = useServerFn(getBilling), portal = useServerFn(getPortalUrl), switchPlan = useServerFn(changePlan);
  const [b, setB] = useState<B | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const load = () => fetchB({ data: { environment: env } }).then(setB).catch(() => setB({ subscription: null, purchases: [] }));
  useEffect(() => { load(); if (new URLSearchParams(window.location.search).get("checkout") === "success") { toast.success(L("Payment received. Credits appear within a minute.", "পেমেন্ট পাওয়া গেছে। এক মিনিটের মধ্যে ক্রেডিট যোগ হবে।")); const id = setInterval(() => { load(); onChange?.(); }, 5000); setTimeout(() => clearInterval(id), 60000); } }, []);
  const buy = async (priceId: string) => { setBusy(priceId); try { await openCheckout({ priceId, email, userId }); } catch (e) { toast.error(e instanceof Error ? e.message : "Checkout failed"); } finally { setBusy(null); } };
  const manage = async () => { setBusy("portal"); try { window.open(await portal({ data: { environment: env } }), "_blank"); } catch { toast.error(L("Could not open billing portal", "বিলিং পোর্টাল খোলা যায়নি")); } finally { setBusy(null); } };
  const change = async (priceId: "plus_monthly" | "pro_monthly") => { setBusy(priceId); try { await switchPlan({ data: { environment: env, priceId } }); toast.success(priceId === PRO_PRICE_ID ? L("Upgraded to Pro.", "Pro-তে আপগ্রেড হয়েছে।") : L("Switches to Plus at your next renewal.", "পরের নবায়নে Plus-এ যাবে।")); setTimeout(load, 4000); } catch { toast.error(L("Could not change plan", "প্ল্যান বদলানো যায়নি")); } finally { setBusy(null); } };
  const s = b?.subscription;
  const active = s && ["active", "trialing", "past_due"].includes(s.status) || (s?.status === "canceled" && s.current_period_end && new Date(s.current_period_end) > new Date());
  return (
    <div className="surface rounded-2xl p-6">
      <div className="flex items-center justify-between gap-3 flex-wrap">
        <h2 className="font-display text-xl font-semibold">{L("Billing", "বিলিং")}</h2>
        <span className="text-xs font-mono uppercase tracking-widest text-highlight">{env === "sandbox" ? L("Test mode", "টেস্ট মোড") : L("Live", "লাইভ")}</span>
      </div>
      {!b ? <div className="skeleton h-20 mt-4" /> : (
        <>
          <p className="mt-3 text-sm">{L("Current plan:", "বর্তমান প্ল্যান:")} <b>{active ? planName(s?.price_id) : L("Free", "বিনামূল্যে")}</b>
            {s && active && s.current_period_end && <span className="text-muted-foreground"> · {s.cancel_at_period_end || s.status === "canceled" ? L("access ends", "অ্যাক্সেস শেষ") : L("renews", "নবায়ন")} {s.current_period_end.slice(0, 10)}</span>}
            {s?.status === "past_due" && <span className="text-fake"> · {L("payment failed, please update your card", "পেমেন্ট ব্যর্থ, কার্ড আপডেট করুন")}</span>}</p>
          <div className="mt-4 flex flex-wrap gap-3">
            {active ? <>
              {s?.price_id === PLUS_PRICE_ID && !s.cancel_at_period_end && <button className="btn-primary" disabled={!!busy} onClick={() => change(PRO_PRICE_ID)}>{L("Upgrade to Pro", "Pro-তে আপগ্রেড")}</button>}
              {s?.price_id === PRO_PRICE_ID && !s.cancel_at_period_end && <button className="btn-secondary" disabled={!!busy} onClick={() => change(PLUS_PRICE_ID)}>{L("Downgrade to Plus", "Plus-এ নামান")}</button>}
              <button className="btn-secondary" disabled={busy === "portal"} onClick={manage}>{L("Manage payment or cancel renewal", "পেমেন্ট পরিচালনা বা নবায়ন বাতিল")}</button>
            </> : PLANS.map((p) => <button key={p.priceId} className={p.priceId === PRO_PRICE_ID ? "btn-primary" : "btn-secondary"} disabled={!!busy} onClick={() => buy(p.priceId)}>{L(`${planName(p.priceId)} · ৳${p.bdt}/month · ${p.credits} credits`, `${planName(p.priceId)} · ৳${p.bdt}/মাস · ${p.credits} ক্রেডিট`)}</button>)}
          </div>
          <div id="packs" className="mt-4 flex flex-wrap gap-2">
            {PACKS.map((p) => <button key={p.priceId} className="btn-secondary text-xs" disabled={!!busy} onClick={() => buy(p.priceId)}>{L(`Buy ${p.credits} credits · ৳${p.bdt}`, `${p.credits} ক্রেডিট কিনুন · ৳${p.bdt}`)}</button>)}
          </div>
          <p className="mt-2 text-xs text-muted-foreground">{L(`Charged in USD at checkout (about ${"$"}${PLANS[0].usd} for Plus). Taka prices are approximate; tax is calculated at checkout.`, `চেকআউটে USD-তে চার্জ হয় (Plus প্রায় ${"$"}${PLANS[0].usd})। টাকার দাম আনুমানিক; কর চেকআউটে হিসাব হয়।`)}</p>
          <h3 className="mt-6 font-semibold text-sm">{L("Purchase history", "ক্রয়ের ইতিহাস")}</h3>
          {b.purchases.length === 0 ? <p className="text-sm text-muted-foreground mt-1">{L("No purchases yet.", "এখনো কোনো ক্রয় নেই।")}</p> :
            <ul className="mt-2 text-sm space-y-1">{b.purchases.map((p, i) => <li key={i} className="flex justify-between"><span>{p.created_at.slice(0, 10)} · {p.note}</span><span className="font-mono text-real">+{p.delta}</span></li>)}</ul>}
          <p className="mt-5 text-xs text-muted-foreground">{L(`Refunds: request a full refund within ${REFUND_DAYS} days of purchase at paddle.net. Our order process is conducted by our online reseller Paddle.com, the Merchant of Record for all our orders.`, `ফেরত: ক্রয়ের ${REFUND_DAYS} দিনের মধ্যে paddle.net-এ সম্পূর্ণ ফেরতের অনুরোধ করুন। আমাদের অর্ডার প্রক্রিয়া পরিচালনা করে অনলাইন রিসেলার Paddle.com, যারা সব অর্ডারের Merchant of Record।`)}</p>
        </>
      )}
    </div>
  );
}
