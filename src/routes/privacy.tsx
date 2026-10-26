import { createFileRoute } from "@tanstack/react-router";
import { LegalPage } from "@/components/LegalPage";
import { pageHead, ogFor } from "@/lib/seo";

export const Route = createFileRoute("/privacy")({
  staticData: { sitemap: true },
  head: () => pageHead("Privacy | VerifAI", "What VerifAI collects, what it deletes, and what it keeps: a file fingerprint, the verdict and timestamps. Your video is never stored.", "/privacy", ogFor("privacy")),
  component: () => (
    <LegalPage
      title={{ en: "Privacy", bn: "গোপনীয়তা" }}
      intro={{ en: "VerifAI is designed in line with data-minimization principles. This page explains, in plain words, what happens to your data.", bn: "VerifAI ডেটা-মিনিমাইজেশন নীতির সাথে সামঞ্জস্য রেখে তৈরি। আপনার ডেটার কী হয় তা এখানে সহজ ভাষায় বলা হলো।" }}
      sections={[
        { en: "Your video", bn: "আপনার ভিডিও", body: [
          { en: "When you analyze a video, it is held in our server's memory only while it is checked, then dropped. We never save the video to storage.", bn: "ভিডিও বিশ্লেষণের সময় এটি কেবল আমাদের সার্ভারের মেমরিতে থাকে, তারপর মুছে যায়। আমরা কখনো ভিডিও সংরক্ষণ করি না।" },
          { en: "To run the check, the video is sent to our model hosted on Hugging Face. How long Hugging Face keeps temporary files is outside our control.", bn: "যাচাইয়ের জন্য ভিডিওটি Hugging Face-এ রাখা আমাদের মডেলে পাঠানো হয়। Hugging Face অস্থায়ী ফাইল কতক্ষণ রাখে তা আমাদের নিয়ন্ত্রণের বাইরে।" },
        ] },
        { en: "What we keep", bn: "আমরা যা রাখি", body: [
          { en: "A fingerprint of the file (SHA-256 hash), the verdict and score, the model version, timestamps, and your consent record. The fingerprint cannot be turned back into the video.", bn: "ফাইলের ফিঙ্গারপ্রিন্ট (SHA-256 হ্যাশ), ফলাফল ও স্কোর, মডেল সংস্করণ, সময় এবং আপনার সম্মতির রেকর্ড। ফিঙ্গারপ্রিন্ট থেকে ভিডিও ফিরে পাওয়া যায় না।" },
          { en: "To limit abuse, we store a scrambled (salted hash) form of your network address and count how many checks it made in the last hour. We never store the raw address.", bn: "অপব্যবহার ঠেকাতে আপনার নেটওয়ার্ক ঠিকানার একটি এলোমেলো (সল্টেড হ্যাশ) রূপ রাখি এবং গত এক ঘণ্টায় কতবার যাচাই হয়েছে তা গুনি। আসল ঠিকানা কখনো রাখি না।" },
        ] },
        { en: "Your choices", bn: "আপনার পছন্দ", body: [
          { en: "After an analysis you get a one-time delete link that removes the report. Recent analyses on your device are kept only in your browser and can be cleared at any time.", bn: "বিশ্লেষণের পর এককালীন মুছে ফেলার লিংক পান যা রিপোর্ট সরিয়ে দেয়। আপনার ডিভাইসের সাম্প্রতিক তালিকা কেবল ব্রাউজারে থাকে এবং যেকোনো সময় মুছতে পারেন।" },
          { en: "Developer accounts store an email address and hashed API keys. Contact us to remove an account.", bn: "ডেভেলপার অ্যাকাউন্টে ইমেইল ও হ্যাশ করা API কী থাকে। অ্যাকাউন্ট মুছতে আমাদের সাথে যোগাযোগ করুন।" },
        ] },
        { en: "What we do not claim", bn: "আমরা যা দাবি করি না", body: [
          { en: "This is a research prototype. We do not claim certification or compliance with any specific law or regulation.", bn: "এটি একটি গবেষণা প্রোটোটাইপ। আমরা কোনো নির্দিষ্ট আইন বা নিয়মের সার্টিফিকেশন বা সম্মতি দাবি করি না।" },
        ] },
      ]}
    />
  ),
});
