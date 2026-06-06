import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { ChevronDown } from "lucide-react";
import { useLang, t } from "@/lib/i18n";

export const Route = createFileRoute("/faq")({
  head: () => ({ meta: [
    { title: "FAQ — VerifAI" },
    { name: "description", content: "Frequently asked questions about VerifAI's deepfake detection, privacy, accuracy, and use cases." },
    { property: "og:title", content: "VerifAI FAQ" },
    { property: "og:description", content: "Answers to 12 common questions about VerifAI." },
  ]}),
  component: FAQPage,
});

const FAQS: { qEn: string; qBn: string; aEn: string; aBn: string }[] = [
  { qEn: "What is VerifAI?", qBn: "VerifAI কী?", aEn: "VerifAI is a Bangla-first AI platform that detects deepfake videos and images in seconds using an EfficientNet-B2 vision model and an LLM forensic explainer.", aBn: "VerifAI একটি বাংলা-নেটিভ AI প্ল্যাটফর্ম যা EfficientNet-B2 ভিশন মডেল ও LLM ব্যাখ্যাকারক ব্যবহার করে কয়েক সেকেন্ডে ডিপফেক শনাক্ত করে।" },
  { qEn: "Is it free to use?", qBn: "ব্যবহার করা কি ফ্রি?", aEn: "Yes. The detection tool, the help center, the laws page, and the community are all free for individuals. Newsroom API access is planned for Phase 2.", aBn: "হ্যাঁ। সবকিছু ব্যক্তিগত ব্যবহারের জন্য ফ্রি। Phase 2-এ নিউজরুম API আসবে।" },
  { qEn: "How accurate is the detection?", qBn: "কতটা নির্ভুল?", aEn: "We report a confidence interval with every verdict. On FaceForensics++ and Celeb-DF v2 holdouts the model targets ≥85% accuracy. We never claim 100%.", aBn: "প্রতিটি রেজাল্টের সাথে কনফিডেন্স ব্যবধান দেখানো হয়। FaceForensics++ এবং Celeb-DF v2 টেস্টে লক্ষ্য ≥৮৫%। ১০০% কখনোই দাবি করি না।" },
  { qEn: "Is my data stored?", qBn: "আমার ডেটা সংরক্ষণ হয়?", aEn: "Uploaded media is processed and auto-deleted within 24 hours. We never use your face to train models or build a database.", aBn: "আপলোড করা মিডিয়া ২৪ ঘণ্টার মধ্যে মুছে ফেলা হয়। আপনার মুখ মডেল ট্রেনিং বা ডেটাবেসে কখনো ব্যবহৃত হয় না।" },
  { qEn: "Which file types are supported?", qBn: "কোন ফাইল টাইপ চলে?", aEn: "Videos: MP4, MOV, WebM. Images: JPG, PNG, WEBP. Max upload size is 200 MB for video and 50 MB for images.", aBn: "ভিডিও: MP4, MOV, WebM। ছবি: JPG, PNG, WEBP। সর্বোচ্চ ২০০ MB ভিডিও, ৫০ MB ছবি।" },
  { qEn: "Can I analyze a public URL?", qBn: "পাবলিক URL বিশ্লেষণ করতে পারি?", aEn: "Yes — paste a direct video URL on the Detect page. CORS restrictions may block some hosts; if so, download and upload manually.", aBn: "হ্যাঁ — Detect পেজে সরাসরি URL দিন। CORS ব্লক করলে ফাইল ডাউনলোড করে আপলোড করুন।" },
  { qEn: "Does VerifAI work in Bangla?", qBn: "বাংলায় চলে?", aEn: "Yes. Every verdict, risk factor, and law summary is bilingual (Bangla + English) and the UI ships with a 🇧🇩 / 🇬🇧 toggle.", aBn: "হ্যাঁ। প্রতিটি ব্যাখ্যা ও আইন সারসংক্ষেপ বাংলা ও ইংরেজি দুই ভাষায় আসে। 🇧🇩 / 🇬🇧 টগল আছে।" },
  { qEn: "What can I do if I'm a victim?", qBn: "ভুক্তভোগী হলে কী করব?", aEn: "Visit Help → describe your situation to the AI assistant for a step-by-step plan, then file with BD Cyber Crime Unit (02-9512382) or dial 999.", aBn: "Help পেজে যান → AI সহকারীকে আপনার অবস্থা বলুন, পদক্ষেপ পাবেন। তারপর সাইবার ক্রাইম ইউনিট (02-9512382) বা ৯৯৯-এ কল করুন।" },
  { qEn: "Which laws apply in Bangladesh?", qBn: "বাংলাদেশে কোন আইন প্রযোজ্য?", aEn: "Cyber Security Act 2023 (§25, §29), Pornography Control Act 2012 (§8), and the draft PDPA 2023. The Laws page has full citations and how-to-file links.", aBn: "সাইবার নিরাপত্তা আইন ২০২৩ (ধারা ২৫, ২৯), পর্নোগ্রাফি নিয়ন্ত্রণ আইন ২০১২ (ধারা ৮), PDPA খসড়া ২০২৩। বিস্তারিত Laws পেজে।" },
  { qEn: "Can I share or embed a result?", qBn: "রেজাল্ট শেয়ার করা যায়?", aEn: "Yes — every analysis gets a permalink (/detect?a=…) and a downloadable PDF report. Embeds are at /embed/<id>.", aBn: "হ্যাঁ — প্রতিটি বিশ্লেষণের পার্মালিংক ও PDF রিপোর্ট আছে। এমবেড: /embed/<id>।" },
  { qEn: "What if the model is wrong?", qBn: "মডেল ভুল হলে?", aEn: "Use the Report button on the result page. Disputed results are reviewed by our verification queue and contribute to model improvements.", aBn: "রেজাল্ট পেজের Report বাটন ব্যবহার করুন। বিতর্কিত ফলাফল যাচাই করা হয় এবং মডেল উন্নত করা হয়।" },
  { qEn: "Is the project open-source?", qBn: "ওপেন-সোর্স?", aEn: "Yes. Built for The Infinity AI BuildFest 2026 (Track 5: InfoTech). Source is MIT-licensed; check the footer GitHub link.", aBn: "হ্যাঁ। The Infinity AI BuildFest 2026 (Track 5) এর জন্য তৈরি, MIT লাইসেন্সড। ফুটারে GitHub লিংক।" },
];

function FAQPage() {
  const { lang } = useLang();
  const [open, setOpen] = useState<number | null>(0);
  return (
    <div className="mx-auto max-w-3xl px-4 sm:px-6 py-12">
      <h1 className="font-display text-3xl sm:text-4xl font-bold">{t("Frequently Asked Questions", "প্রায়শই জিজ্ঞাসিত প্রশ্ন", lang)}</h1>
      <p className="mt-2 text-sm text-muted-foreground">{t("Twelve quick answers about VerifAI.", "VerifAI সম্পর্কে ১২টি দ্রুত উত্তর।", lang)}</p>
      <div className="mt-8 space-y-2">
        {FAQS.map((f, i) => (
          <div key={f.qEn} className="glass rounded-xl overflow-hidden">
            <button onClick={() => setOpen(open === i ? null : i)} className="w-full flex items-center justify-between p-4 text-left">
              <span className="font-semibold pr-3">{t(f.qEn, f.qBn, lang)}</span>
              <ChevronDown className={`h-4 w-4 transition shrink-0 ${open === i ? "rotate-180" : ""}`} />
            </button>
            {open === i && <div className="px-4 pb-4 text-sm text-muted-foreground leading-relaxed">{t(f.aEn, f.aBn, lang)}</div>}
          </div>
        ))}
      </div>
    </div>
  );
}
