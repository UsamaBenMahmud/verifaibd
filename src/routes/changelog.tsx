import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";
import { listChangelog } from "@/lib/account.functions";

export const Route = createFileRoute("/changelog")({
  staticData: { sitemap: true },
  head: () => pageHead("Changelog | VerifAI", "Public log of VerifAI changes, including every billing and credit rule change.", "/changelog"),
  loader: () => listChangelog(),
  component: Changelog,
});

function Changelog() {
  const items = Route.useLoaderData();
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const cat: Record<string, string> = { billing: L("Billing", "বিলিং"), credits: L("Credits", "ক্রেডিট"), model: L("Model", "মডেল"), product: L("Product", "পণ্য") };
  return (
    <div>
      <PageHeader eyebrow={L("Changelog", "পরিবর্তন")} title={L("What changed", "কী বদলেছে")} intro={L("Every billing and credit change is listed here.", "প্রতিটি বিলিং ও ক্রেডিট পরিবর্তন এখানে থাকে।")} />
      <Section>
        <ul className="space-y-3">{items.map((c) => (
          <li key={c.id} className="surface rounded-xl p-4">
            <p className="text-xs text-muted-foreground"><time dateTime={c.created_at}>{c.created_at.slice(0, 10)}</time> · {cat[c.category] ?? c.category}</p>
            <p className="font-medium mt-1">{lang === "bn" ? c.title_bn : c.title_en}</p>
            {(lang === "bn" ? c.body_bn : c.body_en) && <p className="text-sm text-muted-foreground mt-1 break-words">{lang === "bn" ? c.body_bn : c.body_en}</p>}
          </li>
        ))}</ul>
      </Section>
    </div>
  );
}
