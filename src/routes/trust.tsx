import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead, ogFor } from "@/lib/seo";

export const Route = createFileRoute("/trust")({
  staticData: { sitemap: true },
  head: () => pageHead("Trust Center | VerifAI", "What VerifAI processes, why, how long it is kept, where it is stored and who can access it.", "/trust", ogFor("trust")),
  component: Trust,
});

function Trust() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const rows = [
    [L("Uploaded video", "আপলোড করা ভিডিও"), L("Run deepfake detection", "ডিপফেক শনাক্তকরণ"), L("Discarded right after analysis; never written to our storage", "বিশ্লেষণের পরপরই বাদ; আমাদের স্টোরেজে কখনো লেখা হয় না"), L("Server memory, then the inference host for the duration of the request", "সার্ভার মেমরি, তারপর অনুরোধ চলাকালীন ইনফারেন্স হোস্ট"), L("No one at VerifAI", "VerifAI-এর কেউ নয়")],
    [L("SHA-256 hash of the file", "ফাইলের SHA-256 হ্যাশ"), L("Let you prove a file matches a receipt", "ফাইল রসিদের সাথে মেলে তা প্রমাণ"), L("Until you delete the receipt", "রসিদ মুছে না ফেলা পর্যন্ত"), L("Database (Lovable Cloud)", "ডেটাবেস (Lovable Cloud)"), L("Anyone with the receipt link", "রসিদ লিংক যার কাছে আছে")],
    [L("Verdict, score, model version, timestamps", "ফলাফল, স্কোর, মডেল সংস্করণ, সময়"), L("The signed receipt", "স্বাক্ষরিত রসিদ"), L("Until you delete the receipt", "রসিদ মুছে না ফেলা পর্যন্ত"), L("Database (Lovable Cloud)", "ডেটাবেস (Lovable Cloud)"), L("Anyone with the receipt link", "রসিদ লিংক যার কাছে আছে")],
    [L("Consent record (purpose, retention text, language, time)", "সম্মতি রেকর্ড (উদ্দেশ্য, সংরক্ষণ, ভাষা, সময়)"), L("Show consent was given", "সম্মতি দেওয়া হয়েছে তা দেখানো"), L("Kept; contains no personal data", "রাখা হয়; কোনো ব্যক্তিগত তথ্য নেই"), L("Database (Lovable Cloud)", "ডেটাবেস (Lovable Cloud)"), L("VerifAI team only", "শুধু VerifAI টিম")],
    [L("Developer account email and API key hash", "ডেভেলপার ইমেইল ও API কী হ্যাশ"), L("Run the developer API", "ডেভেলপার API চালানো"), L("Until you delete your account", "অ্যাকাউন্ট মুছে না ফেলা পর্যন্ত"), L("Database (Lovable Cloud)", "ডেটাবেস (Lovable Cloud)"), L("You, and the VerifAI team", "আপনি ও VerifAI টিম")],
  ];
  return (
    <div>
      <PageHeader eyebrow={L("Trust Center", "ট্রাস্ট সেন্টার")} title={L("What we process, and why", "আমরা কী প্রক্রিয়া করি, এবং কেন")} />
      <Section>
        <div className="surface rounded-2xl overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-muted-foreground">
              <tr>{[L("What", "কী"), L("Why", "কেন"), L("Retention", "সংরক্ষণ"), L("Where", "কোথায়"), L("Who can access", "কে দেখতে পারে")].map((h) => <th key={h} scope="col" className="p-4 font-medium">{h}</th>)}</tr>
            </thead>
            <tbody>{rows.map((r) => <tr key={r[0]} className="border-t border-[color:var(--border)] align-top">{r.map((c, i) => <td key={i} className={`p-4 ${i === 0 ? "font-medium" : "text-muted-foreground"}`}>{c}</td>)}</tr>)}</tbody>
          </table>
        </div>
      </Section>
      <Section title={L("Principles", "নীতিমালা")}>
        <p className="text-muted-foreground max-w-2xl">{L("VerifAI is designed in line with these principles. This is not a legal compliance claim.", "VerifAI এই নীতিগুলোর সাথে সামঞ্জস্য রেখে তৈরি। এটি আইনি সম্মতির দাবি নয়।")}</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {[
            [L("Data minimization", "ডেটা ন্যূনতমকরণ"), L("Only a hash and the verdict are kept.", "শুধু হ্যাশ ও ফলাফল রাখা হয়।")],
            [L("Purpose limitation", "উদ্দেশ্য সীমাবদ্ধতা"), L("Media is used only to run detection.", "মিডিয়া শুধু শনাক্তকরণে ব্যবহৃত হয়।")],
            [L("Consent", "সম্মতি"), L("A checkbox is required before every upload.", "প্রতিটি আপলোডের আগে চেকবক্স বাধ্যতামূলক।")],
            [L("Deletion on request", "অনুরোধে মুছে ফেলা"), L("Delete your receipt from the result page.", "ফলাফল পেজ থেকে রসিদ মুছুন।")],
          ].map(([h, d]) => <li key={h} className="surface rounded-xl p-5"><div className="font-semibold">{h}</div><div className="mt-1 text-sm text-muted-foreground">{d}</div></li>)}
        </ul>
      </Section>
      <Section title={L("Subprocessors", "সাবপ্রসেসর")}>
        <ul className="grid gap-3 sm:grid-cols-3">
          {[
            ["Supabase (Lovable Cloud)", L("Database for receipts, consent records and developer accounts", "রসিদ, সম্মতি ও ডেভেলপার অ্যাকাউন্টের ডেটাবেস")],
            ["Google Gemini (via Lovable AI)", L("Writes the Bangla/English explanation from the score only; never sees the media", "শুধু স্কোর থেকে ব্যাখ্যা লেখে; মিডিয়া দেখে না")],
            ["Hugging Face Spaces", L("Hosts the inference model that receives the video during analysis", "ইনফারেন্স মডেল হোস্ট, বিশ্লেষণের সময় ভিডিও পায়")],
          ].map(([n, d]) => <li key={n} className="surface rounded-xl p-5"><div className="font-semibold">{n}</div><div className="mt-1 text-sm text-muted-foreground">{d}</div></li>)}
        </ul>
        <p className="mt-4 text-xs text-muted-foreground">{L("The inference host's own temporary file handling is outside our control.", "ইনফারেন্স হোস্টের নিজস্ব অস্থায়ী ফাইল ব্যবস্থাপনা আমাদের নিয়ন্ত্রণের বাইরে।")}</p>
      </Section>
      <Section title={L("Known limitations", "জ্ঞাত সীমাবদ্ধতা")}>
        <ul className="list-disc pl-5 space-y-2 text-muted-foreground">
          <li>{L("Limited cross-dataset generalization (Celeb-DF AUC 70.37%, WildDeepfake AUC 49.28%).", "সীমিত ক্রস-ডেটাসেট সাধারণীকরণ (Celeb-DF AUC ৭০.৩৭%, WildDeepfake AUC ৪৯.২৮%)।")}</li>
          <li>{L("Not yet defended against adversarial attacks.", "এখনও অ্যাডভারসারিয়াল আক্রমণের বিরুদ্ধে সুরক্ষিত নয়।")}</li>
        </ul>
      </Section>
    </div>
  );
}
