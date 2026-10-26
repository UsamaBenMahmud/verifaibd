import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, Fingerprint, Landmark, Newspaper, Smartphone, ShieldCheck, Trash2, FileSignature } from "lucide-react";
import { GridBackground } from "@/components/brand/GridBackground";
import { KaggleButton } from "@/components/nav/KaggleButton";
import { DeepfakeVisual } from "@/components/home/DeepfakeVisual";
import { Reveal, Section, Planned } from "@/components/ui-kit";
import { useLang, t, useT } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/")({
  head: () =>
    pageHead(
      "VerifAI | Privacy-preserving deepfake defense",
      "Deepfake detection for sovereign digital identity: consent first, media deleted after analysis, and a signed receipt you can verify yourself.",
    ),
  component: Home,
});

function Home() {
  const { lang } = useLang();
  const tr = useT();
  const L = (en: string, bn: string) => t(en, bn, lang);

  return (
    <div>
      <section className="relative overflow-hidden">
        <GridBackground />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-20 pb-16 sm:pt-28 sm:pb-24 grid gap-10 lg:grid-cols-2 lg:items-center">
          <div>
            <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-cyan/40 bg-cyan/5 px-3 py-1 text-xs font-mono text-cyan">
              International AI Builders Congress · {L("Trust with data protection", "ডেটা সুরক্ষার সাথে আস্থা")}
            </span>
            <h1 className="mt-6 font-display text-4xl sm:text-6xl font-bold leading-tight">
              {L("Privacy-preserving deepfake defense for sovereign digital identity.", "সার্বভৌম ডিজিটাল পরিচয়ের জন্য গোপনীয়তা-রক্ষাকারী ডিপফেক প্রতিরক্ষা।")}
            </h1>
            <p className="mt-6 text-lg text-muted-foreground max-w-2xl">
              {L(
                "Check a video with your consent. We delete the media right after analysis and give you a signed receipt that anyone can verify, without ever seeing your file.",
                "আপনার সম্মতিতে ভিডিও যাচাই করুন। বিশ্লেষণের পরপরই আমরা মিডিয়া মুছে ফেলি এবং একটি স্বাক্ষরিত রসিদ দিই, যা আপনার ফাইল না দেখেই যে কেউ যাচাই করতে পারে।",
              )}
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link to="/detect" className="inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-5 py-2.5 text-sm font-semibold min-h-[44px]">
                {tr("cta.demo")} <ArrowRight className="h-4 w-4" />
              </Link>
              <KaggleButton variant="outline" className="min-h-[44px]" />
            </div>
          </div>
          <Reveal>
            <DeepfakeVisual />
          </Reveal>
        </div>
      </section>

      <Section title={L("How your data is handled", "আপনার ডেটা কীভাবে পরিচালিত হয়")}>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: ShieldCheck, en: "Consent first", bn: "আগে সম্মতি", den: "A plain Bangla and English consent card before every upload.", dbn: "প্রতিটি আপলোডের আগে সহজ বাংলা ও ইংরেজিতে সম্মতি কার্ড।" },
            { icon: Trash2, en: "Process and delete", bn: "বিশ্লেষণ ও মুছে ফেলা", den: "Media is discarded right after analysis. Only a hash and the verdict are kept.", dbn: "বিশ্লেষণের পরপরই মিডিয়া মুছে ফেলা হয়। শুধু হ্যাশ ও ফলাফল রাখা হয়।" },
            { icon: FileSignature, en: "Signed receipt", bn: "স্বাক্ষরিত রসিদ", den: "An Ed25519-signed receipt you can check in your browser. Tamper-evident, not a blockchain.", dbn: "Ed25519 স্বাক্ষরিত রসিদ, যা ব্রাউজারেই যাচাই করা যায়। টেম্পার-এভিডেন্ট, ব্লকচেইন নয়।" },
          ].map((c) => (
            <Reveal key={c.en} className="glass rounded-2xl p-6">
              <c.icon className="h-6 w-6 text-cyan" />
              <h3 className="mt-4 font-display text-lg font-semibold">{L(c.en, c.bn)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{L(c.den, c.dbn)}</p>
            </Reveal>
          ))}
        </div>
      </Section>

      <Section title={L("Use cases", "ব্যবহারের ক্ষেত্র")}>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { icon: Fingerprint, en: "Identity onboarding (eKYC)", bn: "পরিচয় অনবোর্ডিং (eKYC)", den: "Detect deepfake injection in selfie and video checks.", dbn: "সেলফি ও ভিডিও যাচাইয়ে ডিপফেক ইনজেকশন শনাক্ত করুন।", wide: true },
            { icon: Landmark, en: "Government e-services", bn: "সরকারি ই-সেবা", den: "Verify media submitted by citizens.", dbn: "নাগরিকদের জমা দেওয়া মিডিয়া যাচাই করুন।" },
            { icon: Newspaper, en: "Newsrooms and fact-checkers", bn: "নিউজরুম ও ফ্যাক্ট-চেকার", den: "Verify before publishing.", dbn: "প্রকাশের আগে যাচাই করুন।" },
            { icon: Smartphone, en: "Citizens", bn: "নাগরিক", den: "Check a suspicious Bangla WhatsApp or Facebook video.", dbn: "সন্দেহজনক বাংলা হোয়াটসঅ্যাপ বা ফেসবুক ভিডিও যাচাই করুন।", wide: true },
          ].map((c) => (
            <Reveal key={c.en} className={`glass rounded-2xl p-6 ${c.wide ? "lg:col-span-2" : "lg:col-span-1"} sm:col-span-1`}>
              <c.icon className="h-6 w-6 text-cyan" />
              <h3 className="mt-4 font-display text-lg font-semibold">{L(c.en, c.bn)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{L(c.den, c.dbn)}</p>
            </Reveal>
          ))}
        </div>
      </Section>

      <Section title={L("The model", "মডেল")}>
        <div className="grid gap-4 md:grid-cols-3">
          <Reveal className="glass rounded-2xl p-6 md:col-span-2">
            <p className="text-muted-foreground">
              {L(
                "Four specialist teachers are run once offline and cached. A compact 17.9M-parameter EfficientNet-B2 student is trained from those outputs.",
                "চারটি বিশেষজ্ঞ শিক্ষক মডেল একবার অফলাইনে চালিয়ে সংরক্ষণ করা হয়। সেই আউটপুট থেকে ১৭.৯M প্যারামিটারের একটি কমপ্যাক্ট EfficientNet-B2 স্টুডেন্ট প্রশিক্ষিত।",
              )}
            </p>
            <Link to="/model" className="mt-4 inline-flex items-center gap-1 text-sm text-cyan hover:underline">{L("Read the model card", "মডেল কার্ড পড়ুন")} <ArrowRight className="h-4 w-4" /></Link>
          </Reveal>
          <Reveal className="glass rounded-2xl p-6">
            <div className="font-mono text-3xl text-cyan">98.98%</div>
            <div className="mt-1 text-sm text-muted-foreground">{L("Pooled AUC (held-out, in-domain)", "পুলড AUC (আলাদা রাখা, ইন-ডোমেইন)")}</div>
            <div className="mt-4 font-mono text-xl">70.37%</div>
            <div className="text-sm text-muted-foreground">{L("Celeb-DF (unseen) — generalization is limited", "Celeb-DF (অদেখা) — সাধারণীকরণ সীমিত")}</div>
          </Reveal>
        </div>
      </Section>

      <Section id="roadmap" title={L("Sovereignty roadmap", "সার্বভৌমত্ব রোডম্যাপ")}>
        <p className="text-muted-foreground max-w-2xl">{L("None of these exist yet. They are what we plan to build next.", "এগুলোর কোনোটিই এখনও নেই। এগুলো আমাদের পরবর্তী পরিকল্পনা।")}</p>
        <ul className="mt-6 grid gap-3 sm:grid-cols-2">
          {[
            L("On-device inference with a quantized student model", "কোয়ান্টাইজড স্টুডেন্ট মডেল দিয়ে ডিভাইসেই ইনফারেন্স"),
            L("Federated learning for fraud signals", "প্রতারণা সংকেতের জন্য ফেডারেটেড লার্নিং"),
            L("Zero-knowledge selective disclosure", "জিরো-নলেজ সিলেক্টিভ ডিসক্লোজার"),
            L("Public-ledger anchoring of receipt hashes", "রসিদ হ্যাশ পাবলিক লেজারে অ্যাঙ্করিং"),
          ].map((s) => (
            <li key={s} className="glass rounded-xl p-4 flex items-center justify-between gap-3 text-sm">
              <span>{s}</span> <Planned label={L("Planned", "পরিকল্পিত")} />
            </li>
          ))}
        </ul>
      </Section>
    </div>
  );
}
