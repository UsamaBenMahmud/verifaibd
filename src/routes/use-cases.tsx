import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section } from "@/components/ui-kit";
import { PilotForm } from "@/components/PilotForm";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/use-cases")({
  staticData: { sitemap: true },
  head: () => pageHead("Use cases | VerifAI", "How VerifAI fits eKYC onboarding, government e-services, newsrooms and citizens — with honest limits and a four-week pilot.", "/use-cases"),
  component: UseCases,
});

function UseCases() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const cases = [
    { title: L("eKYC onboarding", "eKYC অনবোর্ডিং"),
      problem: L("Fraudsters can submit face-swapped selfie videos to open accounts.", "প্রতারকেরা ফেস-সোয়াপ সেলফি ভিডিও দিয়ে অ্যাকাউন্ট খুলতে পারে।"),
      fit: L("The onboarding backend sends the liveness clip to POST /v1/analyze and routes high scores to manual review.", "অনবোর্ডিং ব্যাকএন্ড লাইভনেস ক্লিপ POST /v1/analyze-এ পাঠায় এবং উচ্চ স্কোর ম্যানুয়াল পর্যালোচনায় যায়।"),
      sees: L("An analyst sees the score, verdict and a signed receipt tied to the file hash.", "বিশ্লেষক স্কোর, ফলাফল ও ফাইল হ্যাশ-যুক্ত স্বাক্ষরিত রসিদ দেখেন।"),
      limits: L("Not a liveness or identity check. Accuracy drops on unseen generators.", "এটি লাইভনেস বা পরিচয় যাচাই নয়। অদেখা জেনারেটরে নির্ভুলতা কমে।") },
    { title: L("Government e-services", "সরকারি ই-সেবা"),
      problem: L("Video submissions for services can be manipulated.", "সেবার জন্য জমা দেওয়া ভিডিও বিকৃত হতে পারে।"),
      fit: L("A screening step before an officer reviews the case; media is never stored.", "কর্মকর্তা দেখার আগে স্ক্রিনিং ধাপ; মিডিয়া কখনো সংরক্ষিত হয় না।"),
      sees: L("A bilingual report the officer can attach to the case file.", "দ্বিভাষিক রিপোর্ট যা কর্মকর্তা কেস ফাইলে যুক্ত করতে পারেন।"),
      limits: L("Never a sole basis for a legal decision.", "কখনো আইনি সিদ্ধান্তের একমাত্র ভিত্তি নয়।") },
    { title: L("Newsrooms and fact-checkers", "নিউজরুম ও ফ্যাক্ট-চেকার"),
      problem: L("Viral clips spread faster than they can be checked.", "ভাইরাল ক্লিপ যাচাইয়ের আগেই ছড়ায়।"),
      fit: L("Upload a clip, get a score in seconds, then do the usual source checks.", "ক্লিপ আপলোড করে সেকেন্ডে স্কোর, তারপর সাধারণ উৎস যাচাই।"),
      sees: L("A shareable report link and an embeddable badge for published fact-checks.", "শেয়ারযোগ্য রিপোর্ট লিংক ও প্রকাশিত ফ্যাক্ট-চেকে বসানোর ব্যাজ।"),
      limits: L("Face-swap focus; audio-only and fully synthetic scenes may be missed.", "ফেস-সোয়াপ কেন্দ্রিক; শুধু অডিও বা সম্পূর্ণ কৃত্রিম দৃশ্য বাদ পড়তে পারে।") },
    { title: L("Citizens", "নাগরিক"),
      problem: L("People receive suspicious videos on messaging apps.", "মানুষ মেসেজিং অ্যাপে সন্দেহজনক ভিডিও পান।"),
      fit: L("Free web upload, no login, Bangla-first explanation.", "বিনামূল্যে ওয়েব আপলোড, লগইন ছাড়া, বাংলায় ব্যাখ্যা।"),
      sees: L("Likely Real / Likely Fake / Uncertain with next steps.", "সম্ভবত আসল / সম্ভবত ভুয়া / অনিশ্চিত এবং পরবর্তী করণীয়।"),
      limits: L("An automated estimate, not proof.", "স্বয়ংক্রিয় অনুমান, প্রমাণ নয়।") },
  ];
  const steps = [
    [L("Week 1", "সপ্তাহ ১"), L("Integration: sandbox key, API wiring, sample run.", "ইন্টিগ্রেশন: স্যান্ডবক্স কী, API সংযোগ, নমুনা চালানো।")],
    [L("Weeks 2–3", "সপ্তাহ ২–৩"), L("Testing on your real workflow with human review.", "মানব পর্যালোচনাসহ আপনার আসল কাজে পরীক্ষা।")],
    [L("Week 4", "সপ্তাহ ৪"), L("Review: results, errors and whether to continue.", "পর্যালোচনা: ফলাফল, ত্রুটি ও চালিয়ে যাওয়া হবে কি না।")],
  ];
  const rows: [string, keyof (typeof cases)[number]][] = [[L("Problem", "সমস্যা"), "problem"], [L("Where VerifAI fits", "VerifAI কোথায় বসে"), "fit"], [L("What the user sees", "ব্যবহারকারী যা দেখেন"), "sees"], [L("Honest limits", "সৎ সীমাবদ্ধতা"), "limits"]];
  return (
    <div>
      <PageHeader eyebrow={L("Use cases", "ব্যবহারের ক্ষেত্র")} title={L("Where VerifAI fits", "VerifAI কোথায় কাজে লাগে")} intro={L("A screening aid that hands hard cases to people.", "কঠিন ক্ষেত্র মানুষের হাতে তুলে দেওয়া একটি স্ক্রিনিং সহায়ক।")} />
      <Section>
        <div className="grid gap-4 md:grid-cols-2">
          {cases.map((c) => (
            <article key={c.title} className="surface rounded-2xl p-6">
              <h2 className="font-display text-xl font-semibold">{c.title}</h2>
              <dl className="mt-3 space-y-3 text-sm">{rows.map(([label, k]) => <div key={k}><dt className="font-medium">{label}</dt><dd className="text-muted-foreground">{c[k]}</dd></div>)}</dl>
            </article>
          ))}
        </div>
      </Section>
      <Section title={L("How a pilot works", "পাইলট যেভাবে চলে")}>
        <ol className="grid gap-4 md:grid-cols-3">{steps.map(([w, d]) => <li key={w} className="surface rounded-2xl p-5"><p className="font-mono text-highlight">{w}</p><p className="mt-2 text-sm text-muted-foreground">{d}</p></li>)}</ol>
      </Section>
      <Section title={L("Request a pilot", "পাইলটের অনুরোধ")}><PilotForm /></Section>
    </div>
  );
}
