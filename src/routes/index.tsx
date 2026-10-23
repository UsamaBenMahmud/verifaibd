import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowRight, ShieldAlert, MessageSquareWarning, Scale } from "lucide-react";
import { GridBackground } from "@/components/brand/GridBackground";
import { KaggleButton } from "@/components/nav/KaggleButton";
import { useLang, t, useT } from "@/lib/i18n";

const TITLE = "VerifAI | Deepfake Detection";
const DESC =
  "A compact deepfake detector distilled from four expert teachers across frame, video, and audio signals, with explanations in Bangla and English.";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: TITLE },
      { name: "description", content: DESC },
      { property: "og:title", content: TITLE },
      { property: "og:description", content: DESC },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { name: "twitter:title", content: TITLE },
      { name: "twitter:description", content: DESC },
    ],
  }),
  component: Home,
});

const AUC = [
  { name: "LAV-DF", v: 99.94 },
  { name: "DiffusionFace", v: 99.88 },
  { name: "DFDC", v: 96.87 },
  { name: "FaceForensics++", v: 68.97 },
];

function Section({ id, title, children }: { id: string; title: string; children: React.ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20 mx-auto max-w-6xl px-4 sm:px-6 py-16 sm:py-20">
      <h2 className="font-display text-3xl sm:text-4xl font-bold max-w-3xl">{title}</h2>
      <div className="mt-8">{children}</div>
    </section>
  );
}

function Home() {
  const { lang } = useLang();
  const tr = useT();
  const L = (en: string, bn: string) => t(en, bn, lang);

  return (
    <div>
      {/* HERO */}
      <section id="overview" className="relative overflow-hidden scroll-mt-20">
        <GridBackground />
        <div className="relative mx-auto max-w-6xl px-4 sm:px-6 pt-20 pb-16 sm:pt-28 sm:pb-24">
          <span className="inline-flex flex-wrap items-center gap-2 rounded-full border border-cyan/40 bg-cyan/5 px-3 py-1 text-xs font-mono text-cyan">
            International AI Builders Congress <span className="opacity-60">·</span> CivicSphere AI · TrustID
          </span>
          <h1 className="mt-6 font-display text-4xl sm:text-6xl font-bold leading-tight max-w-4xl">
            {L("Verify the media. Protect the identity.", "মিডিয়া যাচাই করুন। পরিচয় রক্ষা করুন।")}
          </h1>
          <p className="mt-6 text-lg text-muted-foreground max-w-2xl">
            {L(
              "VerifAI is a compact deepfake detector distilled from four expert teachers across frame, video, and audio signals, with explanations in Bangla and English.",
              "VerifAI একটি কমপ্যাক্ট ডিপফেক ডিটেক্টর, যা ফ্রেম, ভিডিও ও অডিও সংকেতের চারটি বিশেষজ্ঞ শিক্ষক মডেল থেকে ডিস্টিল করা, এবং বাংলা ও ইংরেজিতে ব্যাখ্যা দেয়।",
            )}
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link to="/detect" className="inline-flex items-center gap-2 rounded-md bg-cyan text-[color:var(--bg-deep)] px-5 py-2.5 text-sm font-semibold min-h-[44px]">
              {tr("cta.demo")} <ArrowRight className="h-4 w-4" />
            </Link>
            <KaggleButton variant="outline" className="min-h-[44px]" />
          </div>
        </div>
      </section>

      {/* PROBLEM */}
      <Section id="problem" title={L("Deepfakes spread faster than they can be checked", "ডিপফেক যাচাইয়ের চেয়ে দ্রুত ছড়ায়")}>
        <div className="grid gap-4 md:grid-cols-3">
          {[
            { icon: ShieldAlert, en: "Fraud and impersonation", bn: "প্রতারণা ও ছদ্মবেশ", den: "Fake faces and voices are used to defeat identity checks and steal money.", dbn: "ভুয়া মুখ ও কণ্ঠ ব্যবহার করে পরিচয় যাচাই এড়ানো এবং অর্থ চুরি করা হয়।" },
            { icon: MessageSquareWarning, en: "Misinformation", bn: "ভুল তথ্য", den: "Manipulated video travels through WhatsApp and Facebook before anyone can verify it, often in Bangla.", dbn: "বিকৃত ভিডিও যাচাইয়ের আগেই হোয়াটসঅ্যাপ ও ফেসবুকে ছড়িয়ে পড়ে, প্রায়ই বাংলায়।" },
            { icon: Scale, en: "Eroding trust", bn: "আস্থার ক্ষয়", den: "Real media can be dismissed as fake, and fake media believed as real.", dbn: "আসল মিডিয়াকে ভুয়া বলে উড়িয়ে দেওয়া যায়, আর ভুয়াকে আসল বলে বিশ্বাস করা হয়।" },
          ].map((c) => (
            <div key={c.en} className="glass rounded-xl p-6">
              <c.icon className="h-6 w-6 text-cyan" />
              <h3 className="mt-4 font-display text-lg font-semibold">{L(c.en, c.bn)}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{L(c.den, c.dbn)}</p>
            </div>
          ))}
        </div>
      </Section>

      {/* HOW */}
      <Section id="how" title={L("Multi-teacher knowledge distillation", "মাল্টি-টিচার নলেজ ডিস্টিলেশন")}>
        <p className="text-muted-foreground max-w-3xl">
          {L(
            "Four specialist teachers (two frame teachers, one video teacher, one audio teacher) are run once offline and their outputs are cached. A single compact EfficientNet-B2 student (17.9M parameters) is then trained from those cached outputs, so training is faster, cheaper, and reproducible.",
            "চারটি বিশেষজ্ঞ শিক্ষক মডেল (দুটি ফ্রেম, একটি ভিডিও, একটি অডিও) একবার অফলাইনে চালিয়ে তাদের আউটপুট সংরক্ষণ করা হয়। এরপর সেই সংরক্ষিত আউটপুট থেকে একটি কমপ্যাক্ট EfficientNet-B2 স্টুডেন্ট মডেল (১৭.৯M প্যারামিটার) প্রশিক্ষণ দেওয়া হয়, ফলে প্রশিক্ষণ দ্রুত, সাশ্রয়ী ও পুনরুৎপাদনযোগ্য।",
          )}
        </p>
        <ol className="mt-8 grid gap-3 sm:grid-cols-2 lg:grid-cols-6">
          {[
            L("Input media", "ইনপুট মিডিয়া"),
            L("Frame / Video / Audio teachers (offline, run once)", "ফ্রেম / ভিডিও / অডিও শিক্ষক (অফলাইন, একবার)"),
            L("Cached outputs", "সংরক্ষিত আউটপুট"),
            L("Student model", "স্টুডেন্ট মডেল"),
            L("Real / Fake + confidence", "আসল / ভুয়া + আস্থা"),
            L("Bangla + English explanation", "বাংলা + ইংরেজি ব্যাখ্যা"),
          ].map((s, i) => (
            <li key={i} className="glass rounded-lg p-4 text-sm">
              <span className="font-mono text-xs text-cyan">{String(i + 1).padStart(2, "0")}</span>
              <div className="mt-1">{s}</div>
            </li>
          ))}
        </ol>
        <p className="mt-6 text-sm text-muted-foreground">
          {L(
            "Trained on DFDC, DiffusionFace, FaceForensics++, and LAV-DF. Celeb-DF and WildDeepfake were held out as unseen test sets.",
            "DFDC, DiffusionFace, FaceForensics++ ও LAV-DF-এ প্রশিক্ষিত। Celeb-DF ও WildDeepfake অদেখা টেস্ট সেট হিসেবে আলাদা রাখা হয়েছে।",
          )}
        </p>
      </Section>

      {/* RESULTS */}
      <Section id="results" title={L("Results on held-out in-domain data", "আলাদা রাখা ইন-ডোমেইন ডেটায় ফলাফল")}>
        <div className="grid gap-3 grid-cols-2 lg:grid-cols-5">
          {[
            ["98.98%", L("Pooled AUC", "পুলড AUC")],
            ["96.41%", L("Accuracy", "নির্ভুলতা")],
            ["97.59%", "F1"],
            ["3.5%", L("Equal Error Rate", "ইকুয়াল এরর রেট")],
            ["91.41%", L("Macro AUC (domains weighted equally)", "ম্যাক্রো AUC (ডোমেইন সমান ওজনে)")],
          ].map(([v, l]) => (
            <div key={l} className="glass rounded-xl p-4">
              <div className="font-mono text-2xl text-cyan">{v}</div>
              <div className="mt-1 text-xs text-muted-foreground">{l}</div>
            </div>
          ))}
        </div>

        <div className="mt-8 glass rounded-xl p-6">
          <h3 className="font-display font-semibold">{L("AUC by dataset", "ডেটাসেট অনুযায়ী AUC")}</h3>
          <div className="mt-5 space-y-4">
            {AUC.map((d) => (
              <div key={d.name} className="grid grid-cols-[110px_1fr_60px] sm:grid-cols-[140px_1fr_70px] items-center gap-3 text-sm">
                <span className="text-muted-foreground truncate">{d.name}</span>
                <div className="h-3 rounded-full bg-muted overflow-hidden" role="img" aria-label={`${d.name} AUC ${d.v}%`}>
                  <div className="h-full bg-cyan rounded-full" style={{ width: `${d.v}%` }} />
                </div>
                <span className="font-mono text-right">{d.v}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="mt-6 grid gap-3 sm:grid-cols-3">
          {[
            ["17.9M", L("parameters", "প্যারামিটার")],
            ["~8.7×", L("smaller than the four teachers combined", "চারটি শিক্ষক মডেলের সম্মিলিত আকারের চেয়ে ছোট")],
            ["~24.7×", L("less GPU time than running all four", "চারটি চালানোর চেয়ে কম GPU সময়")],
          ].map(([v, l]) => (
            <div key={l} className="glass rounded-xl p-5">
              <div className="font-mono text-2xl text-cyan">{v}</div>
              <div className="mt-1 text-sm text-muted-foreground">{l}</div>
            </div>
          ))}
        </div>
        <p className="mt-4 text-xs text-muted-foreground">
          {L(
            "Pooled AUC is dominated by the large, near-saturated domains; macro AUC weights each domain equally.",
            "পুলড AUC বড় ও প্রায় স্যাচুরেটেড ডোমেইন দ্বারা প্রভাবিত; ম্যাক্রো AUC প্রতিটি ডোমেইনকে সমান ওজন দেয়।",
          )}
        </p>
      </Section>

      {/* LIMITATIONS */}
      <Section id="limitations" title={L("What we are open about", "যেসব বিষয়ে আমরা স্বচ্ছ")}>
        <div className="grid gap-8 md:grid-cols-2">
          <div>
            <h3 className="font-display text-lg font-semibold">{L("Limitations", "সীমাবদ্ধতা")}</h3>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground list-disc pl-5">
              <li>{L("Limited cross-dataset generalization (Celeb-DF AUC 70.37%, WildDeepfake AUC 49.28%, both unseen in training).", "সীমিত ক্রস-ডেটাসেট সাধারণীকরণ (Celeb-DF AUC ৭০.৩৭%, WildDeepfake AUC ৪৯.২৮%, দুটিই প্রশিক্ষণে অদেখা)।")}</li>
              <li>{L("In current tests the student relies mostly on frame cues; the audio and temporal branches add little at inference.", "বর্তমান পরীক্ষায় স্টুডেন্ট মডেল মূলত ফ্রেম সংকেতের উপর নির্ভর করে; অডিও ও টেম্পোরাল শাখা ইনফারেন্সে সামান্য যোগ করে।")}</li>
              <li>{L("Not yet defended against adversarial attacks.", "এখনও অ্যাডভারসারিয়াল আক্রমণের বিরুদ্ধে সুরক্ষিত নয়।")}</li>
            </ul>
          </div>
          <div>
            <h3 className="font-display text-lg font-semibold">{L("Roadmap", "রোডম্যাপ")}</h3>
            <ul className="mt-4 space-y-3 text-sm text-muted-foreground list-disc pl-5">
              <li>{L("Face-cropped input and multi-seed evaluation", "ফেস-ক্রপড ইনপুট ও মাল্টি-সিড মূল্যায়ন")}</li>
              <li>{L("Stronger cross-dataset generalization", "শক্তিশালী ক্রস-ডেটাসেট সাধারণীকরণ")}</li>
              <li>{L("Real-time inference", "রিয়েল-টাইম ইনফারেন্স")}</li>
              <li>{L("Web platform, mobile app, and API", "ওয়েব প্ল্যাটফর্ম, মোবাইল অ্যাপ ও API")}</li>
            </ul>
          </div>
        </div>
      </Section>

      {/* MODEL & TEAM */}
      <Section id="model" title={L("Model & Team", "মডেল ও টিম")}>
        <div className="grid gap-4 md:grid-cols-2">
          <div className="glass rounded-xl p-6">
            <h3 className="font-display text-lg font-semibold">{L("Research model", "গবেষণা মডেল")}</h3>
            <p className="mt-2 text-sm text-muted-foreground">
              {L("The distilled EfficientNet-B2 student described above is published on Kaggle.", "উপরে বর্ণিত ডিস্টিলড EfficientNet-B2 স্টুডেন্ট মডেলটি Kaggle-এ প্রকাশিত।")}
            </p>
            <KaggleButton className="mt-5" />
          </div>
          <div className="glass rounded-xl p-6">
            <h3 className="font-display text-lg font-semibold">Team JUSTNova</h3>
            <ul className="mt-3 space-y-1 text-sm">
              <li>Syed Azmul Hasan</li>
              <li>Md. Ahsan Khan</li>
              <li>Usama Ben Mahmud</li>
            </ul>
            <p className="mt-3 text-sm text-muted-foreground">Jashore University of Science and Technology</p>
          </div>
        </div>
      </Section>
    </div>
  );
}
