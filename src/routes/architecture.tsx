import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/architecture")({
  staticData: { sitemap: true },
  head: () => pageHead("Architecture | VerifAI", "How a VerifAI check flows: browser, app server, stateless Hugging Face inference, receipt signer and a hash-only database.", "/architecture"),
  component: Architecture,
});

function Tag({ live }: { live: boolean }) {
  return <span className={`rounded-full border px-2 py-0.5 text-[11px] font-mono uppercase ${live ? "border-real/50 text-real" : "border-warning/50 text-warning"}`}>{live ? "Live" : "Planned"}</span>;
}

function Architecture() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const flow = [
    [L("Client", "ক্লায়েন্ট"), L("Browser or API caller uploads one video.", "ব্রাউজার বা API কলার একটি ভিডিও পাঠায়।"), true],
    [L("App server (edge)", "অ্যাপ সার্ভার (এজ)"), L("Checks consent, size and rate limits; hashes the file in memory.", "সম্মতি, আকার ও সীমা যাচাই; মেমরিতে ফাইল হ্যাশ।"), true],
    [L("Stateless inference", "স্টেটলেস ইনফারেন্স"), L("Hugging Face Space runs the student model and returns probabilities.", "Hugging Face Space স্টুডেন্ট মডেল চালিয়ে সম্ভাবনা ফেরত দেয়।"), true],
    [L("Receipt signer", "রসিদ স্বাক্ষরকারী"), L("Ed25519 signature over hash, verdict, score, model and time.", "হ্যাশ, ফলাফল, স্কোর, মডেল ও সময়ের উপর Ed25519 স্বাক্ষর।"), true],
    [L("Database (hash only)", "ডেটাবেস (শুধু হ্যাশ)"), L("Stores the receipt. The video itself is discarded.", "রসিদ সংরক্ষণ। ভিডিও মুছে ফেলা হয়।"), true],
  ] as const;
  const offline = [
    [L("Four teacher models", "চারটি শিক্ষক মডেল"), true],
    [L("Cached teacher predictions", "সংরক্ষিত শিক্ষক পূর্বাভাস"), true],
    [L("Distilled EfficientNet-B2 student (17.9M params)", "ডিস্টিলড EfficientNet-B2 স্টুডেন্ট (১৭.৯M)"), true],
    [L("Face-cropped input", "মুখ-কাটা ইনপুট"), false],
    [L("Multi-seed evaluation", "মাল্টি-সিড মূল্যায়ন"), false],
  ] as const;
  return (
    <div>
      <PageHeader eyebrow={L("Architecture", "আর্কিটেকচার")} title={L("One request, no stored media", "একটি অনুরোধ, কোনো মিডিয়া সংরক্ষণ নয়")} />
      <Section title={L("Online path", "অনলাইন পথ")}>
        <ol className="grid gap-3 lg:grid-cols-5">
          {flow.map(([n, d, live], i) => (
            <li key={n} className="surface rounded-2xl p-5 relative">
              <div className="flex items-center justify-between gap-2"><span className="font-mono text-xs text-muted-foreground">{i + 1}</span><Tag live={live} /></div>
              <h3 className="mt-2 font-semibold">{n}</h3><p className="mt-1 text-sm text-muted-foreground">{d}</p>
              {i < flow.length - 1 && <span aria-hidden className="hidden lg:block absolute -right-3 top-1/2 text-highlight">→</span>}
            </li>
          ))}
        </ol>
      </Section>
      <Section title={L("Offline teacher distillation", "অফলাইন শিক্ষক ডিস্টিলেশন")}>
        <ol className="flex flex-wrap items-center gap-2">
          {offline.map(([n, live], i) => <li key={n} className="flex items-center gap-2"><span className="surface rounded-xl px-4 py-3 text-sm flex items-center gap-2">{n} <Tag live={live} /></span>{i < offline.length - 1 && <span aria-hidden className="text-highlight">→</span>}</li>)}
        </ol>
      </Section>
      <Section title={L("Why the student is cheap to run", "স্টুডেন্ট কেন সস্তায় চলে")}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="surface rounded-2xl p-6"><p className="font-mono text-3xl text-highlight">~8.7×</p><p className="mt-1 text-muted-foreground">{L("smaller than the four teachers combined (17.9M parameters).", "চার শিক্ষকের মোটের চেয়ে ছোট (১৭.৯M প্যারামিটার)।")}</p></div>
          <div className="surface rounded-2xl p-6"><p className="font-mono text-3xl text-highlight">~24.7×</p><p className="mt-1 text-muted-foreground">{L("less GPU time per video than running all four teachers.", "চার শিক্ষক চালানোর চেয়ে ভিডিও প্রতি কম GPU সময়।")}</p></div>
        </div>
        <p className="mt-4 text-sm text-muted-foreground">{L("The teachers run once offline to produce soft labels; only the single small student runs for each request.", "শিক্ষকেরা অফলাইনে একবার চলে সফট লেবেল তৈরি করে; প্রতিটি অনুরোধে শুধু ছোট স্টুডেন্ট চলে।")}</p>
      </Section>
    </div>
  );
}
