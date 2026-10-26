import { useLang, t } from "@/lib/i18n";

export type Ledger = { consent_at: string | null; analyzed_at: string; media_deleted_at: string; signed_at: string };

export function PrivacyLedger({ ledger }: { ledger: Ledger }) {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const fmt = (s: string | null) => (s ? new Date(s).toLocaleString(lang === "bn" ? "bn-BD" : "en-GB", { dateStyle: "medium", timeStyle: "medium" }) : "—");
  const steps = [
    [L("Consent given", "সম্মতি দেওয়া হয়েছে"), ledger.consent_at],
    [L("Analysis finished", "বিশ্লেষণ সম্পন্ন"), ledger.analyzed_at],
    [L("Media deleted", "মিডিয়া মুছে ফেলা হয়েছে"), ledger.media_deleted_at],
    [L("Receipt signed", "রসিদ স্বাক্ষরিত"), ledger.signed_at],
  ] as const;
  return (
    <ol className="grid gap-3 sm:grid-cols-4">
      {steps.map(([label, at], i) => (
        <li key={label} className="rounded-xl bg-muted p-4 relative">
          <span className="font-mono text-xs text-highlight">{String(i + 1).padStart(2, "0")}</span>
          <div className="mt-1 font-semibold text-sm">{label}</div>
          <time dateTime={at ?? undefined} className="mt-1 block font-mono text-xs text-muted-foreground">{fmt(at)}</time>
        </li>
      ))}
    </ol>
  );
}
