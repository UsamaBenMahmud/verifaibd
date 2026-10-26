import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/roadmap")({
  staticData: { sitemap: true },
  head: () => pageHead("Roadmap | VerifAI", "What is live in VerifAI today, what comes next and what is planned later.", "/roadmap"),
  component: Roadmap,
});

function Roadmap() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const cols = [
    { label: L("Live", "চালু"), cls: "border-real/50 text-real", items: [L("Web demo", "ওয়েব ডেমো"), L("Developer API", "ডেভেলপার API"), L("Signed receipts", "স্বাক্ষরিত রসিদ"), L("Trust Center", "ট্রাস্ট সেন্টার")] },
    { label: L("Next", "পরবর্তী"), cls: "border-highlight/50 text-highlight", items: [L("Browser extension beta", "ব্রাউজার এক্সটেনশন বেটা"), L("Face-cropped input", "মুখ-কাটা ইনপুট"), L("Multi-seed evaluation", "মাল্টি-সিড মূল্যায়ন")] },
    { label: L("Later", "পরে"), cls: "border-warning/50 text-warning", items: [L("On-device inference", "ডিভাইসে ইনফারেন্স"), L("Federated learning for fraud signals", "প্রতারণা সংকেতে ফেডারেটেড লার্নিং"), L("Zero-knowledge selective disclosure", "জিরো-নলেজ সিলেক্টিভ ডিসক্লোজার"), L("Multilingual expansion", "বহুভাষিক সম্প্রসারণ")] },
  ];
  return (
    <div>
      <PageHeader eyebrow={L("Roadmap", "রোডম্যাপ")} title={L("What exists, and what doesn't yet", "কী আছে, আর কী এখনো নেই")} />
      <Section>
        <div className="grid gap-4 md:grid-cols-3">
          {cols.map((c) => (
            <div key={c.label} className="surface rounded-2xl p-6">
              <span className={`rounded-full border px-2 py-0.5 text-xs font-mono uppercase ${c.cls}`}>{c.label}</span>
              <ul className="mt-4 space-y-2">{c.items.map((i) => <li key={i} className="text-sm">{i}</li>)}</ul>
            </div>
          ))}
        </div>
      </Section>
    </div>
  );
}
