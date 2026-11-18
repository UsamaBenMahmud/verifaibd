import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Fingerprint, Landmark, Newspaper, Smartphone, Upload, ShieldCheck, Cpu, FileSignature } from "lucide-react";
import { HfButton, KaggleButton } from "@/components/nav/KaggleButton";
import { DeepfakeVisual } from "@/components/home/DeepfakeVisual";
import { Analyzer } from "@/components/analyze/Analyzer";
import { Reveal, Section } from "@/components/ui-kit";
import { ImpactStats } from "@/components/home/ImpactStats";
import { DemoVideo } from "@/components/home/DemoVideo";
import { CaseWalkthrough } from "@/components/home/CaseWalkthrough";
import { DEMO_VIDEO_URL } from "@/lib/links";
import { useLang, t, useT } from "@/lib/i18n";
import { pageHead, ogFor, SITE } from "@/lib/seo";

export const Route = createFileRoute("/")({
  staticData: { sitemap: true },
  head: () => ({
    ...pageHead(
      "VerifAI | Verify the media. Protect the identity.",
      "Upload a short video and get an automated deepfake estimate from our distilled model, with a signed receipt and media deleted after analysis.",
      "/",
      ogFor("home"),
    ),
    scripts: [{
      type: "application/ld+json",
      children: JSON.stringify({
        "@context": "https://schema.org",
        "@type": "SoftwareApplication",
        name: "VerifAI",
        applicationCategory: "SecurityApplication",
        operatingSystem: "Web",
        url: SITE,
        description: "Automated deepfake estimates for short videos, with signed receipts. Media is deleted after analysis.",
        offers: { "@type": "Offer", price: "0", priceCurrency: "USD" },
      }),
    }],
  }),
  component: Home,
});

function Home() {
  const { lang } = useLang();
  const tr = useT();
  const L = (en: string, bn: string) => t(en, bn, lang);

  const stats = [
    ["98.98%", L("Pooled AUC", "পুলড AUC")],
    ["96.41%", L("Accuracy", "নির্ভুলতা")],
    ["97.59%", "F1"],
    ["3.5%", "EER"],
    ["91.41%", L("Macro AUC", "ম্যাক্রো AUC")],
    ["17.9M", L("Parameters", "প্যারামিটার")],
    ["≈8.7×", L("Smaller than the four teachers", "চার শিক্ষক মডেলের চেয়ে ছোট")],
    ["≈24.7×", L("Less GPU time than the teachers", "শিক্ষকদের চেয়ে কম GPU সময়")],
  ] as const;

  return (
    <div>
      <section className="relative overflow-hidden">
        <div className="absolute inset-0 hero-glow" aria-hidden />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-12 pb-12 sm:pt-16 sm:pb-16">
          <div className="max-w-3xl">
            <span className="inline-flex rounded-full border border-border px-3 py-1 text-xs text-muted-foreground">
              International AI Builders Congress · CivicSphere AI · TrustID
            </span>
            <h1 className="mt-6 font-display text-4xl sm:text-5xl font-bold leading-[1.05]">
              {L("Verify the media. Protect the identity.", "মিডিয়া যাচাই করুন। পরিচয় সুরক্ষিত রাখুন।")}
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-xl">
              {L("Upload a short video. Our distilled deepfake model on Hugging Face gives an automated estimate, the media is deleted, and you get a signed report.",
                "একটি ছোট ভিডিও আপলোড করুন। Hugging Face-এ আমাদের ডিস্টিলড ডিপফেক মডেল স্বয়ংক্রিয় অনুমান দেয়, মিডিয়া মুছে ফেলা হয়, আর আপনি পান স্বাক্ষরিত রিপোর্ট।")}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <a href="#analyzer" className="btn-primary">{tr("cta.analyze")} <ArrowRight className="h-4 w-4" /></a>
              <HfButton className="min-h-[44px]" />
            </div>
          </div>
          <div className="mt-10 pb-20 md:pb-0"><Analyzer showTitle={false} /></div>
        </div>
      </section>

      <section aria-labelledby="privacy-promise" className="border-y border-border bg-card">
        <div className="mx-auto max-w-6xl px-4 sm:px-6 py-12 grid gap-6 md:grid-cols-[1.4fr_1fr] md:items-center">
          <div>
            <p className="font-mono text-xs uppercase tracking-widest text-primary">{L("Our promise", "আমাদের প্রতিশ্রুতি")}</p>
            <h2 id="privacy-promise" className="mt-3 font-display text-3xl sm:text-4xl font-bold">
              {L("Checked, then deleted. Never stored.", "যাচাই, তারপর মুছে ফেলা। কখনো সংরক্ষণ নয়।")}
            </h2>
            <p className="mt-4 text-muted-foreground max-w-xl">
              {L("Your video is analyzed in memory and discarded the moment the result is ready. We keep only a fingerprint (hash), the verdict and the score — never the video itself.",
                "আপনার ভিডিও মেমরিতে বিশ্লেষণ হয় এবং ফলাফল তৈরি হওয়ামাত্র মুছে যায়। আমরা শুধু একটি ফিঙ্গারপ্রিন্ট (হ্যাশ), রায় ও স্কোর রাখি — ভিডিওটি কখনো নয়।")}
            </p>
          </div>
          <ul className="grid gap-3 text-sm">
            {[["Length, resolution and size read automatically", "দৈর্ঘ্য, রেজোলিউশন ও আকার স্বয়ংক্রিয়ভাবে পড়া হয়"], ["Video deleted right after analysis", "বিশ্লেষণের পরপরই ভিডিও মুছে ফেলা হয়"], ["No copy saved on our server", "আমাদের সার্ভারে কোনো কপি রাখা হয় না"]].map(([en, bn]) => (
              <li key={en} className="flex items-center gap-3 rounded-xl border border-border bg-background px-4 py-3"><ShieldCheck className="h-5 w-5 text-primary shrink-0" aria-hidden />{L(en, bn)}</li>
            ))}
          </ul>
        </div>
      </section>

      <Section id="demo" title={DEMO_VIDEO_URL ? L("Watch the 90-second demo", "৯০ সেকেন্ডের ডেমো দেখুন") : L("From upload to receipt", "আপলোড থেকে রসিদ পর্যন্ত")}>
        <DemoVideo />
      </Section>

      <Section title={L("How detection works", "শনাক্তকরণ যেভাবে কাজ করে")}>
        <Reveal><DeepfakeVisual /></Reveal>
      </Section>

      <Section id="how" title={L("How it works", "কীভাবে কাজ করে")}>
        <ol className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Upload, en: "Upload with consent", bn: "সম্মতিসহ আপলোড", den: "Choose a video up to 25 MB and 30 seconds, and tick consent.", dbn: "২৫ MB ও ৩০ সেকেন্ড পর্যন্ত ভিডিও বাছুন ও সম্মতি দিন।" },
            { icon: Cpu, en: "Model analyzes", bn: "মডেল বিশ্লেষণ করে", den: "Our Hugging Face Space runs the distilled detector.", dbn: "আমাদের Hugging Face Space ডিস্টিলড ডিটেক্টর চালায়।" },
            { icon: ShieldCheck, en: "Media deleted", bn: "মিডিয়া মুছে ফেলা", den: "We drop the file right after analysis; only its hash is kept.", dbn: "বিশ্লেষণের পরপরই ফাইল বাদ; শুধু হ্যাশ রাখা হয়।" },
            { icon: FileSignature, en: "Signed report", bn: "স্বাক্ষরিত রিপোর্ট", den: "A shareable report with an Ed25519 receipt anyone can check.", dbn: "Ed25519 রসিদসহ শেয়ারযোগ্য রিপোর্ট, যে কেউ যাচাই করতে পারে।" },
          ].map((c, i) => (
            <li key={c.en}><Reveal className="surface rounded-2xl p-6 h-full">
              <span className="font-mono text-xs text-highlight">{String(i + 1).padStart(2, "0")}</span>
              <c.icon className="mt-3 h-6 w-6 text-highlight" aria-hidden />
              <h3 className="mt-3 font-display text-lg font-semibold">{L(c.en, c.bn)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{L(c.den, c.dbn)}</p>
            </Reveal></li>
          ))}
        </ol>
      </Section>

      <Section title={L("Where it helps", "কোথায় কাজে লাগে")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Fingerprint, en: "eKYC onboarding", bn: "eKYC অনবোর্ডিং", den: "Screen selfie videos for face manipulation before human review.", dbn: "মানব পর্যালোচনার আগে সেলফি ভিডিওতে মুখ বিকৃতি যাচাই।", wide: true },
            { icon: Landmark, en: "Government e-services", bn: "সরকারি ই-সেবা", den: "Check media citizens submit.", dbn: "নাগরিকদের জমা দেওয়া মিডিয়া যাচাই।" },
            { icon: Newspaper, en: "Newsrooms", bn: "নিউজরুম", den: "Check before publishing.", dbn: "প্রকাশের আগে যাচাই।" },
            { icon: Smartphone, en: "Citizens", bn: "নাগরিক", den: "Check a suspicious WhatsApp or Facebook video.", dbn: "সন্দেহজনক হোয়াটসঅ্যাপ বা ফেসবুক ভিডিও যাচাই।", wide: true },
          ].map((c) => (
            <Reveal key={c.en} className={`surface rounded-2xl p-6 ${c.wide ? "lg:col-span-2" : ""}`}>
              <c.icon className="h-6 w-6 text-highlight" aria-hidden />
              <h3 className="mt-4 font-display text-lg font-semibold">{L(c.en, c.bn)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{L(c.den, c.dbn)}</p>
            </Reveal>
          ))}
        </div>
      </Section>

      <Section id="results" title={L("Results", "ফলাফল")}>
        <p className="text-muted-foreground max-w-2xl">{L("Held-out, in-domain test results of the research model.", "গবেষণা মডেলের আলাদা রাখা, ইন-ডোমেইন পরীক্ষার ফলাফল।")}</p>
        <div className="mt-6 grid gap-3 grid-cols-2 lg:grid-cols-4">
          {stats.map(([v, l]) => (
            <Reveal key={l} className="surface rounded-2xl p-5">
              <div className="font-display text-3xl font-bold text-highlight">{v}</div>
              <div className="mt-1 text-sm text-muted-foreground">{l}</div>
            </Reveal>
          ))}
        </div>
      </Section>

      <Section id="case" title={L("Case walkthrough", "কেস ওয়াকথ্রু")}>
        <CaseWalkthrough />
      </Section>

      <ImpactStats title={L("Real usage so far", "এ পর্যন্ত আসল ব্যবহার")} />

      <Section title={L("Image checks and browser extension", "ছবি যাচাই ও ব্রাউজার এক্সটেনশন")}>
        <p className="text-sm text-muted-foreground max-w-2xl">{L("Check an image with the same Hugging Face model as a still-frame clip, or drag media into the extension's drop zone. Results appear as signed reports. Image checks are experimental: video-model accuracy does not establish image accuracy.", "একই Hugging Face মডেলে স্থির-ফ্রেম ক্লিপ হিসেবে ছবি যাচাই করুন, বা এক্সটেনশনের ড্রপ জোনে মিডিয়া টানুন। ফলাফল স্বাক্ষরিত রিপোর্টে আসে। ছবি যাচাই পরীক্ষামূলক: ভিডিও মডেলের নির্ভুলতা ছবির নির্ভুলতা প্রমাণ করে না।")}</p>
        <div className="flex flex-wrap gap-3 mt-5"><Link to="/analyze-image" className="btn-primary">{L("Analyze an image", "ছবি বিশ্লেষণ")}</Link><Link to="/extension" className="btn-secondary">{L("Browser extension · Beta", "ব্রাউজার এক্সটেনশন · বেটা")}</Link></div>
      </Section>

      <Section title={L("What we are open about", "আমরা যা খোলাখুলি বলি")}>
        <div className="grid gap-4 md:grid-cols-3">
          <div className="surface rounded-2xl p-6 md:col-span-2">
            <ul className="space-y-3 text-sm text-muted-foreground">
              <li>{L("On unseen data the model is much weaker: Celeb-DF AUC 70.37%, WildDeepfake AUC 49.28%.", "অদেখা ডেটায় মডেল অনেক দুর্বল: Celeb-DF AUC ৭০.৩৭%, WildDeepfake AUC ৪৯.২৮%।")}</li>
              <li>{L("It does not detect every deepfake and is not robust to adversarial attacks.", "এটি সব ডিপফেক শনাক্ত করে না এবং অ্যাডভারসারিয়াল আক্রমণে সুরক্ষিত নয়।")}</li>
              <li>{L("Every verdict is an automated estimate, not proof.", "প্রতিটি ফলাফল স্বয়ংক্রিয় অনুমান, প্রমাণ নয়।")}</li>
              <li>{L("The Hugging Face host briefly handles the video during analysis; its own file handling is outside our control.", "বিশ্লেষণের সময় Hugging Face হোস্ট সংক্ষেপে ভিডিওটি পায়; তাদের ফাইল ব্যবস্থাপনা আমাদের নিয়ন্ত্রণের বাইরে।")}</li>
            </ul>
          </div>
          <div className="surface rounded-2xl p-6 flex flex-col gap-3">
            <p className="text-sm text-muted-foreground">{L("Read the full model card and try the model yourself.", "পূর্ণ মডেল কার্ড পড়ুন ও নিজে মডেল চালান।")}</p>
            <Link to="/model" className="btn-secondary">{L("Model card", "মডেল কার্ড")}</Link>
            <KaggleButton />
          </div>
        </div>
      </Section>
    </div>
  );
}
