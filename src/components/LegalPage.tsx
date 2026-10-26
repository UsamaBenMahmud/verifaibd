// Shared layout for plain-language bilingual legal/trust pages.
import { PageHeader } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";

export type LegalSection = { en: string; bn: string; body: Array<{ en: string; bn: string }> };

export function LegalPage({ title, intro, sections, updated = "26 Oct 2026" }: { title: { en: string; bn: string }; intro: { en: string; bn: string }; sections: LegalSection[]; updated?: string }) {
  const { lang } = useLang();
  const L = (x: { en: string; bn: string }) => t(x.en, x.bn, lang);
  return (
    <div>
      <PageHeader eyebrow={t(`Last updated ${updated}`, `সর্বশেষ হালনাগাদ ${updated}`, lang)} title={L(title)} intro={L(intro)} />
      <div className="mx-auto max-w-3xl px-4 sm:px-6 pb-16 space-y-8">
        {sections.map((s) => (
          <section key={s.en}>
            <h2 className="font-display text-xl font-bold">{L(s)}</h2>
            <div className="mt-3 space-y-3 text-muted-foreground leading-relaxed">
              {s.body.map((p) => <p key={p.en}>{L(p)}</p>)}
            </div>
          </section>
        ))}
      </div>
    </div>
  );
}
