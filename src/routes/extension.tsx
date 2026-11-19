import { createFileRoute } from "@tanstack/react-router";
import { useState } from "react";
import { Download, Check } from "lucide-react";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/extension")({
  staticData: { sitemap: true },
  head: () => pageHead("Browser Extension (Beta) | VerifAI", "Check a video on any page you allow with the VerifAI browser extension beta. Load it unpacked in Chrome, Edge or Brave.", "/extension"),
  component: Extension,
});

function Extension() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const [state, setState] = useState<"idle" | "busy" | "done" | "error">("idle");
  const download = async () => {
    setState("busy");
    try {
      const res = await fetch("/verifai-extension.zip");
      if (!res.ok) throw new Error();
      const a = document.createElement("a");
      a.href = URL.createObjectURL(await res.blob()); a.download = "verifai-extension.zip"; a.click();
      URL.revokeObjectURL(a.href); setState("done");
    } catch { setState("error"); }
  };
  const steps = [
    L("Download the zip and unzip it.", "zip ডাউনলোড করে আনজিপ করুন।"),
    L("Open chrome://extensions (or edge://extensions).", "chrome://extensions (বা edge://extensions) খুলুন।"),
    L("Turn on Developer mode (top right).", "ডানদিকের উপরে Developer mode চালু করুন।"),
    L("Click \"Load unpacked\" and choose the unzipped folder.", "\"Load unpacked\" চেপে আনজিপ করা ফোল্ডারটি বেছে নিন।"),
  ];
  return (
    <div>
      <PageHeader eyebrow={L("Browser extension · Beta", "ব্রাউজার এক্সটেনশন · বেটা")} title={L("Check a video without leaving the page", "পেজ না ছেড়েই ভিডিও যাচাই")} intro={L("A beta you install by hand. It is not on the Chrome Web Store.", "হাতে ইনস্টল করার বেটা সংস্করণ। এটি Chrome Web Store-এ নেই।")} />
      <Section>
        <button onClick={download} disabled={state === "busy"} className="btn-primary">
          {state === "done" ? <Check className="h-4 w-4" aria-hidden /> : <Download className="h-4 w-4" aria-hidden />}
          {state === "done" ? L("Downloaded", "ডাউনলোড হয়েছে") : state === "busy" ? L("Preparing…", "প্রস্তুত হচ্ছে…") : L("Download extension (.zip)", "এক্সটেনশন ডাউনলোড (.zip)")}
        </button>
        <p role="status" aria-live="polite" className="mt-2 text-sm text-fake">{state === "error" ? L("Download failed. Please try again.", "ডাউনলোড হয়নি। আবার চেষ্টা করুন।") : ""}</p>
      </Section>
      <Section title={L("Drag and drop on any site", "যেকোনো সাইটে টেনে আনুন")}>
        <div className="surface rounded-2xl p-6 text-sm text-muted-foreground max-w-3xl">
          <p>{L("Turn the extension on for a site in its popup. A small VerifAI drop zone appears in the corner. Drag any image or video from the page onto it to get the verdict, fake percentage and a link to the full signed report.", "পপআপে কোনো সাইটের জন্য এক্সটেনশন চালু করুন। কোণে একটি ছোট VerifAI ড্রপ জোন আসবে। পেজের যেকোনো ছবি বা ভিডিও তাতে টেনে আনলে রায়, ভুয়ার শতাংশ ও পূর্ণ স্বাক্ষরিত রিপোর্টের লিংক পাবেন।")}</p>
          <p className="mt-2">{L("Images are turned into a 3-second clip in your browser, because the model reads video. Each check uses your own API key.", "মডেল ভিডিও পড়ে বলে ছবিগুলো আপনার ব্রাউজারে ৩ সেকেন্ডের ক্লিপে রূপান্তর হয়। প্রতিটি যাচাই আপনার নিজের API কী ব্যবহার করে।")}</p>
        </div>
      </Section>
      <Section title={L("Install in 4 steps", "৪ ধাপে ইনস্টল")}>
        <ol className="grid gap-4 md:grid-cols-4">{steps.map((s, i) => <li key={s} className="surface rounded-2xl p-5"><p className="font-mono text-highlight">{i + 1}</p><p className="mt-2 text-sm">{s}</p></li>)}</ol>
        <p className="mt-4 text-sm text-muted-foreground">{L("Sign in or register on VerifAI, create your account API key on the Developers page, and paste it into the extension popup. Account credits apply; admins are not charged.", "VerifAI-এ সাইন ইন বা নিবন্ধন করুন, Developers পেজে আপনার অ্যাকাউন্টের API কী তৈরি করে এক্সটেনশন পপআপে দিন। অ্যাকাউন্টের ক্রেডিট প্রযোজ্য; অ্যাডমিনদের চার্জ হয় না।")}</p>
      </Section>
      <Section>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="surface rounded-2xl p-6">
            <h2 className="font-display text-xl font-semibold">{L("Privacy", "গোপনীয়তা")}</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground list-disc pl-5">
              <li>{L("Opt-in per site: checks run only when you click Check or drop media into the enabled drop zone.", "প্রতি সাইটে অনুমতি: Check চাপলে বা চালু ড্রপ জোনে মিডিয়া ফেললেই শুধু যাচাই হয়।")}</li>
              <li>{L("The Check button captures up to 5 seconds. Drag-and-drop sends the selected file (up to 25 MB), not the page. Images become 3-second still-frame clips; image accuracy is not validated.", "Check বোতাম সর্বোচ্চ ৫ সেকেন্ড ধারণ করে। টেনে আনলে নির্বাচিত ফাইল (২৫ MB পর্যন্ত) পাঠানো হয়, পেজ নয়। ছবি ৩ সেকেন্ডের স্থির-ফ্রেম ক্লিপ হয়; ছবির নির্ভুলতা যাচাই করা হয়নি।")}</li>
              <li>{L("The clip is deleted after analysis, like on the website. No browsing history is read.", "ওয়েবসাইটের মতোই বিশ্লেষণের পর ক্লিপ মুছে ফেলা হয়। ব্রাউজিং ইতিহাস পড়া হয় না।")}</li>
            </ul>
          </div>
          <div className="surface rounded-2xl p-6">
            <h2 className="font-display text-xl font-semibold">{L("Limits", "সীমাবদ্ধতা")}</h2>
            <ul className="mt-3 space-y-2 text-sm text-muted-foreground list-disc pl-5">
              <li>{L("Protected players (Netflix-style DRM) and some cross-origin videos cannot be captured.", "সুরক্ষিত প্লেয়ার (DRM) ও কিছু ক্রস-অরিজিন ভিডিও ধরা যায় না।")}</li>
              <li>{L("Chromium browsers only (Chrome, Edge, Brave). No Firefox or mobile yet.", "শুধু Chromium ব্রাউজার (Chrome, Edge, Brave)। এখনো Firefox বা মোবাইল নয়।")}</li>
              <li>{L("Uses your API key's hourly limit. Results are automated estimates, not proof.", "আপনার API কী-এর ঘণ্টাভিত্তিক সীমা ব্যবহার করে। ফলাফল স্বয়ংক্রিয় অনুমান, প্রমাণ নয়।")}</li>
              <li>{L("Beta: expect rough edges.", "বেটা: কিছু ত্রুটি থাকতে পারে।")}</li>
            </ul>
          </div>
        </div>
      </Section>
    </div>
  );
}
