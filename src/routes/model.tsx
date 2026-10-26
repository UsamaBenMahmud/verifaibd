import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section } from "@/components/ui-kit";
import { KaggleButton, HfButton } from "@/components/nav/KaggleButton";
import { useLang, t } from "@/lib/i18n";
import { pageHead, ogFor } from "@/lib/seo";

export const Route = createFileRoute("/model")({
  staticData: { sitemap: true },
  head: () => pageHead("Model Card | VerifAI", "Intended use, training data, held-out evaluation and limitations of the VerifAI distilled deepfake detector.", "/model", ogFor("model")),
  component: ModelCard,
});

function ModelCard() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const metrics = [
    ["98.98%", L("Pooled AUC (held-out, in-domain)", "পুলড AUC (আলাদা রাখা, ইন-ডোমেইন)"), false],
    ["91.41%", L("Macro AUC (domains weighted equally)", "ম্যাক্রো AUC (ডোমেইন সমান ওজনে)"), false],
    ["70.37%", L("Celeb-DF AUC (unseen)", "Celeb-DF AUC (অদেখা)"), true],
    ["49.28%", L("WildDeepfake AUC (unseen)", "WildDeepfake AUC (অদেখা)"), true],
  ] as const;
  return (
    <div>
      <PageHeader eyebrow={L("Model card", "মডেল কার্ড")} title={L("Distilled EfficientNet-B2 student", "ডিস্টিলড EfficientNet-B2 স্টুডেন্ট")} intro={L("17.9M parameters, trained from four cached teacher models.", "১৭.৯M প্যারামিটার, চারটি সংরক্ষিত শিক্ষক মডেল থেকে প্রশিক্ষিত।")} />
      <Section>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="surface rounded-2xl p-6 md:col-span-2">
            <h2 className="font-display text-xl font-semibold">{L("Intended use", "উদ্দেশ্যিত ব্যবহার")}</h2>
            <p className="mt-2 text-muted-foreground">{L("A screening aid that flags likely face-manipulated video for human review in identity checks, e-services, newsrooms and citizen fact-checking. Not a sole basis for legal or financial decisions.", "পরিচয় যাচাই, ই-সেবা, নিউজরুম ও নাগরিক যাচাইয়ে মানব পর্যালোচনার জন্য সম্ভাব্য বিকৃত ভিডিও চিহ্নিত করার সহায়ক। আইনি বা আর্থিক সিদ্ধান্তের একমাত্র ভিত্তি নয়।")}</p>
          </div>
          <div className="surface rounded-2xl p-6">
            <h2 className="font-display text-xl font-semibold">{L("Training data", "প্রশিক্ষণ ডেটা")}</h2>
            <ul className="mt-2 text-muted-foreground space-y-1"><li>DFDC</li><li>DiffusionFace</li><li>FaceForensics++</li><li>LAV-DF</li></ul>
          </div>
        </div>
      </Section>
      <Section title={L("Held-out evaluation", "আলাদা রাখা মূল্যায়ন")}>
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
          {metrics.map(([v, l, weak]) => (
            <div key={l} className="surface rounded-xl p-5">
              <div className={`font-mono text-2xl ${weak ? "text-foreground" : "text-highlight"}`}>{v}</div>
              <div className="mt-1 text-sm text-muted-foreground">{l}</div>
            </div>
          ))}
        </div>
      </Section>
      <Section title={L("Benchmark", "বেঞ্চমার্ক")}>
        <div className="surface rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <caption className="sr-only">Benchmark results</caption>
            <thead className="text-left text-muted-foreground"><tr><th scope="col" className="p-4 font-medium">{L("Metric", "মেট্রিক")}</th><th scope="col" className="p-4 font-medium">{L("Value", "মান")}</th><th scope="col" className="p-4 font-medium">{L("Setting", "পরিস্থিতি")}</th></tr></thead>
            <tbody>
              {[
                ["Pooled AUC", "98.98%", L("Held-out, in-domain", "আলাদা রাখা, ইন-ডোমেইন")],
                [L("Accuracy", "নির্ভুলতা"), "96.41%", L("Held-out, in-domain", "আলাদা রাখা, ইন-ডোমেইন")],
                ["F1", "97.59%", L("Held-out, in-domain", "আলাদা রাখা, ইন-ডোমেইন")],
                ["EER", "3.5%", L("Held-out, in-domain", "আলাদা রাখা, ইন-ডোমেইন")],
                ["Macro AUC", "91.41%", L("Domains weighted equally", "ডোমেইন সমান ওজনে")],
                ["Celeb-DF AUC", "70.37%", L("Unseen dataset", "অদেখা ডেটাসেট")],
                ["WildDeepfake AUC", "49.28%", L("Unseen dataset", "অদেখা ডেটাসেট")],
                [L("Parameters", "প্যারামিটার"), "17.9M", L("≈8.7× smaller than the four teachers", "চার শিক্ষকের চেয়ে ≈৮.৭× ছোট")],
                [L("GPU time", "GPU সময়"), "≈24.7× less", L("Compared with running the four teachers", "চার শিক্ষক চালানোর তুলনায়")],
              ].map(([m, v, s]) => <tr key={m} className="border-t border-border"><td className="p-4 font-medium">{m}</td><td className="p-4 font-mono">{v}</td><td className="p-4 text-muted-foreground">{s}</td></tr>)}
            </tbody>
          </table>
        </div>
      </Section>
      <Section title={L("Limitations", "সীমাবদ্ধতা")}>
        <ul className="list-disc pl-5 space-y-2 text-muted-foreground">
          <li>{L("Limited cross-dataset generalization, shown by the Celeb-DF and WildDeepfake scores.", "সীমিত ক্রস-ডেটাসেট সাধারণীকরণ, Celeb-DF ও WildDeepfake স্কোরে দেখা যায়।")}</li>
          <li>{L("Relies mostly on frame cues; audio and temporal branches add little at inference.", "মূলত ফ্রেম সংকেতের উপর নির্ভরশীল; অডিও ও টেম্পোরাল শাখা সামান্য যোগ করে।")}</li>
          <li>{L("Not yet defended against adversarial attacks.", "এখনও অ্যাডভারসারিয়াল আক্রমণের বিরুদ্ধে সুরক্ষিত নয়।")}</li>
          <li>{L("The live demo runs our deployed prototype model; this research model is published on Kaggle.", "লাইভ ডেমো আমাদের চালু প্রোটোটাইপ মডেল চালায়; এই গবেষণা মডেলটি Kaggle-এ প্রকাশিত।")}</li>
        </ul>
        <div className="mt-8 flex flex-wrap gap-3"><KaggleButton variant="solid" /><HfButton /></div>
      </Section>
    </div>
  );
}
