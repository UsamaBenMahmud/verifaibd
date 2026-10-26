import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { pageHead, ogFor } from "@/lib/seo";

export const Route = createFileRoute("/terms")({
  staticData: { sitemap: true },
  head: () => pageHead("Terms of Use | VerifAI", "The rules for using VerifAI: results are automated estimates, not proof, and the service is a free research prototype offered as is.", "/terms", ogFor("terms")),
  component: () => (
    <LegalPage
      title={{ en: "Terms of Use", bn: "ব্যবহারের শর্তাবলি" }}
      intro={{ en: "By using VerifAI you agree to these simple terms.", bn: "VerifAI ব্যবহার করে আপনি এই সহজ শর্তগুলোতে সম্মত হন।" }}
      sections={[
        { en: "What the service is", bn: "সেবাটি কী", body: [
          { en: "VerifAI is a free research prototype that gives an automated estimate of whether a short video may be a deepfake. It is offered as is, without guarantees, and may be unavailable at times.", bn: "VerifAI একটি বিনামূল্যের গবেষণা প্রোটোটাইপ যা ছোট ভিডিও ডিপফেক কিনা তার স্বয়ংক্রিয় অনুমান দেয়। এটি যেমন আছে তেমন দেওয়া হয়, কোনো নিশ্চয়তা ছাড়া, এবং মাঝে মাঝে বন্ধ থাকতে পারে।" },
        ] },
        { en: "Results are not proof", bn: "ফলাফল প্রমাণ নয়", body: [
          { en: "A verdict is a probability from a machine learning model. It can be wrong. Do not rely on it alone for legal, employment, financial or personal decisions.", bn: "ফলাফল একটি মেশিন লার্নিং মডেলের সম্ভাবনা। এটি ভুল হতে পারে। আইনি, চাকরি, আর্থিক বা ব্যক্তিগত সিদ্ধান্তে শুধু এর উপর নির্ভর করবেন না।" },
        ] },
        { en: "Your responsibilities", bn: "আপনার দায়িত্ব", body: [
          { en: "Only upload videos you have the right to share, and follow our Responsible Use rules. Do not try to overload, reverse-engineer or misuse the service or API.", bn: "শুধু সেই ভিডিও আপলোড করুন যা শেয়ার করার অধিকার আপনার আছে, এবং আমাদের দায়িত্বশীল ব্যবহারের নিয়ম মানুন। সেবা বা API অতিরিক্ত চাপ দেওয়া, রিভার্স-ইঞ্জিনিয়ার বা অপব্যবহার করবেন না।" },
        ] },
        { en: "Limits and changes", bn: "সীমা ও পরিবর্তন", body: [
          { en: "We apply upload and rate limits and may block abusive use. We may update these terms; the date at the top shows the latest version.", bn: "আমরা আপলোড ও হার সীমা প্রয়োগ করি এবং অপব্যবহার বন্ধ করতে পারি। এই শর্তাবলি হালনাগাদ হতে পারে; উপরের তারিখে সর্বশেষ সংস্করণ দেখায়।" },
        ] },
      ]}
    />
  ),
});
