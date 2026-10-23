import { createFileRoute } from "@tanstack/react-router";
import { ArrowRight, ArrowDown } from "lucide-react";
import { PageHeader, Section, Planned } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/architecture")({
  head: () => pageHead("Architecture | VerifAI", "How VerifAI scales: a stateless inference service, a receipt signer, and a database that stores only hashes."),
  component: Architecture,
});

function Architecture() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const nodes = [
    [L("Client", "ক্লায়েন্ট"), L("Browser or API caller", "ব্রাউজার বা API কলার")],
    [L("Edge function", "এজ ফাংশন"), L("Consent check, hashing, rate limit", "সম্মতি যাচাই, হ্যাশিং, রেট লিমিট")],
    [L("Stateless inference", "স্টেটলেস ইনফারেন্স"), L("Model returns a score; nothing is kept", "মডেল স্কোর দেয়; কিছু রাখা হয় না")],
    [L("Receipt signer", "রসিদ সাইনার"), L("Ed25519 signature", "Ed25519 স্বাক্ষর")],
    [L("Database", "ডেটাবেস"), L("Hash + verdict only", "শুধু হ্যাশ + ফলাফল")],
  ];
  return (
    <div>
      <PageHeader eyebrow={L("Architecture", "আর্কিটেকচার")} title={L("Built to scale without keeping your media", "মিডিয়া না রেখেই বড় হওয়ার জন্য তৈরি")} />
      <Section>
        <ol className="flex flex-col lg:flex-row items-stretch gap-2" aria-label={L("Request flow", "অনুরোধের প্রবাহ")}>
          {nodes.map(([n, d], i) => (
            <li key={n} className="flex flex-col lg:flex-row items-center gap-2 flex-1">
              <div className="glass rounded-xl p-4 w-full text-center">
                <div className="font-display font-semibold">{n}</div>
                <div className="mt-1 text-xs text-muted-foreground">{d}</div>
              </div>
              {i < nodes.length - 1 && (<><ArrowRight aria-hidden className="hidden lg:block h-4 w-4 text-cyan shrink-0" /><ArrowDown aria-hidden className="lg:hidden h-4 w-4 text-cyan" /></>)}
            </li>
          ))}
        </ol>
      </Section>
      <Section title={L("Notes", "নোট")}>
        <ul className="grid gap-3 md:grid-cols-2">
          <li className="glass rounded-xl p-5 text-sm">{L("Teachers are run once offline and their outputs cached, so retraining the student is cheap.", "শিক্ষক মডেল একবার অফলাইনে চালিয়ে সংরক্ষণ করা হয়, তাই স্টুডেন্ট পুনঃপ্রশিক্ষণ সাশ্রয়ী।")}</li>
          <li className="glass rounded-xl p-5 text-sm">{L("The 17.9M-parameter student is about 8.7x smaller than the four teachers combined.", "১৭.৯M প্যারামিটারের স্টুডেন্ট চারটি শিক্ষকের সম্মিলিত আকারের চেয়ে প্রায় ৮.৭ গুণ ছোট।")}</li>
          <li className="glass rounded-xl p-5 text-sm">{L("Bangla-first explanations today.", "বর্তমানে বাংলা-প্রথম ব্যাখ্যা।")} <span className="ml-1 inline-flex items-center gap-2">{L("Multilingual expansion", "বহুভাষিক সম্প্রসারণ")} <Planned label={L("Planned", "পরিকল্পিত")} /></span></li>
          <li className="glass rounded-xl p-5 text-sm">{L("Today the demo runs the deployed prototype model on a hosted inference service.", "বর্তমানে ডেমো হোস্টেড ইনফারেন্স সার্ভিসে চালু প্রোটোটাইপ মডেল চালায়।")} <span className="ml-1 inline-flex items-center gap-2">{L("Serving the distilled student and autoscaling", "ডিস্টিলড স্টুডেন্ট পরিবেশন ও অটোস্কেলিং")} <Planned label={L("Planned", "পরিকল্পিত")} /></span></li>
        </ul>
      </Section>
    </div>
  );
}
