import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { pageHead, ogFor } from "@/lib/seo";

export const Route = createFileRoute("/responsible-use")({
  staticData: { sitemap: true },
  head: () => pageHead("Responsible Use | VerifAI", "VerifAI bans harassment, non-consensual use, and presenting a verdict as legal proof. Read the simple rules for using results fairly.", "/responsible-use", ogFor("responsible-use")),
  component: () => (
    <LegalPage
      title={{ en: "Responsible Use", bn: "দায়িত্বশীল ব্যবহার" }}
      intro={{ en: "Deepfake checks can affect real people. Use VerifAI to protect, never to harm.", bn: "ডিপফেক যাচাই বাস্তব মানুষের উপর প্রভাব ফেলতে পারে। VerifAI রক্ষার জন্য ব্যবহার করুন, ক্ষতির জন্য কখনো নয়।" }}
      sections={[
        { en: "Not allowed", bn: "অনুমোদিত নয়", body: [
          { en: "Harassment: using a result to shame, threaten, bully or target anyone.", bn: "হয়রানি: কাউকে লজ্জা দিতে, হুমকি দিতে, উত্ত্যক্ত করতে বা লক্ষ্যবস্তু করতে ফলাফল ব্যবহার।" },
          { en: "Non-consensual use: uploading intimate or private videos of people without their permission, or using the service to help create or spread deepfakes.", bn: "সম্মতিহীন ব্যবহার: অনুমতি ছাড়া কারো অন্তরঙ্গ বা ব্যক্তিগত ভিডিও আপলোড, বা ডিপফেক তৈরি বা ছড়াতে সেবাটি ব্যবহার।" },
          { en: "Presenting a verdict as legal proof: a VerifAI result is an automated estimate. It must not be shown as evidence that a video is real or fake in court, at work, or in public accusations.", bn: "ফলাফলকে আইনি প্রমাণ হিসেবে উপস্থাপন: VerifAI-এর ফলাফল একটি স্বয়ংক্রিয় অনুমান। আদালতে, কর্মক্ষেত্রে বা প্রকাশ্য অভিযোগে ভিডিও আসল বা ভুয়ার প্রমাণ হিসেবে দেখানো যাবে না।" },
        ] },
        { en: "Good practice", bn: "ভালো চর্চা", body: [
          { en: "Treat \"Uncertain\" as \"we don't know\". Check the original source, look for other copies, and ask trained fact-checkers before sharing a conclusion.", bn: "\"অনিশ্চিত\" মানে \"জানা নেই\" ধরুন। সিদ্ধান্ত শেয়ারের আগে মূল উৎস দেখুন, অন্য কপি খুঁজুন এবং প্রশিক্ষিত ফ্যাক্ট-চেকারদের জিজ্ঞাসা করুন।" },
          { en: "If you are the target of a deepfake, save the link and contact the platform and local support services.", bn: "আপনি ডিপফেকের শিকার হলে লিংক সংরক্ষণ করুন এবং প্ল্যাটফর্ম ও স্থানীয় সহায়তা সেবার সাথে যোগাযোগ করুন।" },
        ] },
        { en: "Enforcement", bn: "প্রয়োগ", body: [
          { en: "We may revoke API keys and block access for anyone who breaks these rules.", bn: "এই নিয়ম ভাঙলে আমরা API কী বাতিল ও প্রবেশাধিকার বন্ধ করতে পারি।" },
        ] },
      ]}
    />
  ),
});
