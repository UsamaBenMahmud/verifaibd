import { getPaddleEnvironment } from "@/lib/paddle";
import { useLang, t } from "@/lib/i18n";
export function PaymentTestModeBanner() {
  const { lang } = useLang();
  if (!import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN || getPaddleEnvironment() !== "sandbox") return null;
  return <div role="note" className="w-full border-b border-warning/50 bg-warning/10 px-4 py-2 text-center text-sm">{t("All payments made in the preview are in test mode.", "প্রিভিউতে সব পেমেন্ট টেস্ট মোডে হয়।", lang)} <a href="https://docs.lovable.dev/features/payments#test-and-live-environments" target="_blank" rel="noopener noreferrer" className="underline font-medium">{t("Read more", "আরও পড়ুন", lang)}</a></div>;
}
