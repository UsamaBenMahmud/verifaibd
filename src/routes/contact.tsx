import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { pageHead, ogFor } from "@/lib/seo";
import { CONTACT_EMAIL } from "@/lib/links";

export const Route = createFileRoute("/contact")({
  staticData: { sitemap: true },
  head: () => pageHead("Contact | VerifAI", "Reach Team JUSTNova about VerifAI: questions, report removal, security issues and research partnerships.", "/contact", ogFor("contact")),
  component: () => (
    <LegalPage
      title={{ en: "Contact", bn: "যোগাযোগ" }}
      intro={CONTACT_EMAIL
        ? { en: `Email us at ${CONTACT_EMAIL}. We read every message.`, bn: `আমাদের ইমেইল করুন ${CONTACT_EMAIL} ঠিকানায়। আমরা প্রতিটি বার্তা পড়ি।` }
        : { en: "Use the pilot form on the Pricing page to reach the team. We read every message.", bn: "দলের সাথে যোগাযোগ করতে মূল্য পাতার পাইলট ফর্ম ব্যবহার করুন। আমরা প্রতিটি বার্তা পড়ি।" }}
      sections={[
        { en: "What to write about", bn: "কী বিষয়ে লিখবেন", body: [
          { en: "Questions about a result, removing a report or account, research or pilot partnerships, and press.", bn: "কোনো ফলাফল নিয়ে প্রশ্ন, রিপোর্ট বা অ্যাকাউন্ট মুছে ফেলা, গবেষণা বা পাইলট অংশীদারিত্ব, এবং সংবাদমাধ্যম।" },
        ] },
        { en: "Security issues", bn: "নিরাপত্তা সমস্যা", body: [
          { en: "Found a vulnerability? Email us with the subject \"Security\" and give us a reasonable time to fix it before sharing it publicly.", bn: "দুর্বলতা পেয়েছেন? \"Security\" বিষয় দিয়ে ইমেইল করুন এবং প্রকাশ্যে জানানোর আগে ঠিক করতে যুক্তিসঙ্গত সময় দিন।" },
        ] },
        { en: "Please do not send videos", bn: "দয়া করে ভিডিও পাঠাবেন না", body: [
          { en: "Use the Analyze page instead, so your video is not stored in an inbox.", bn: "এর বদলে বিশ্লেষণ পাতা ব্যবহার করুন, যাতে আপনার ভিডিও কোনো ইনবক্সে জমা না থাকে।" },
        ] },
      ]}
    />
  ),
});
