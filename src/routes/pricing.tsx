import { createFileRoute, Link } from "@tanstack/react-router";
import { Check, ArrowRight } from "lucide-react";
import {
  Accordion,
  AccordionContent,
  AccordionItem,
  AccordionTrigger,
} from "@/components/ui/accordion";

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing & API — VerifAI" },
      { name: "description", content: "Simple, transparent pricing. Free for citizens of Bangladesh. Built to scale for newsrooms and enterprises." },
      { property: "og:title", content: "VerifAI Pricing — Free for Citizens" },
      { property: "og:description", content: "Citizen (free), Pro (newsrooms), and Enterprise tiers with dedicated API access." },
    ],
  }),
  component: PricingPage,
});

type Tier = {
  name: string;
  badge: string;
  badgeCls: string;
  price: string;
  priceSub?: string;
  subtitle: string;
  features: string[];
  cta: string;
  href: string;
  highlight?: boolean;
  external?: boolean;
};

const TIERS: Tier[] = [
  {
    name: "Citizen",
    badge: "Most Popular",
    badgeCls: "border-cyan/40 bg-cyan/15 text-cyan",
    price: "৳0 / Free",
    subtitle: "For individuals in Bangladesh",
    features: [
      "50 scans / month",
      "Video, image & audio detection",
      "Bangla + English AI explanations",
      "Community access",
      "Cyber law guidance",
    ],
    cta: "Try Free",
    href: "/login",
    highlight: true,
  },
  {
    name: "Pro",
    badge: "For Newsrooms",
    badgeCls: "border-violet/40 bg-violet/15 text-violet",
    price: "$15 / month",
    priceSub: "৳1,650",
    subtitle: "For individual journalists & fact-checkers",
    features: [
      "500 scans / month",
      "Priority processing (no cold-start delay)",
      "PDF reports with letterhead",
      "Bulk upload (up to 10 videos)",
      "Email support",
    ],
    cta: "Start Pro Trial",
    href: "/login",
  },
  {
    name: "Enterprise",
    badge: "Custom",
    badgeCls: "border-[#FFB800]/40 bg-[#FFB800]/15 text-[#FFB800]",
    price: "Contact Us",
    subtitle: "For organizations, platforms & government agencies",
    features: [
      "Unlimited scans",
      "Dedicated API access + SLA",
      "Custom model fine-tuning on regional data",
      "White-label dashboard",
      "Dedicated account manager",
    ],
    cta: "Contact Sales",
    href: "mailto:hello@verifai.bd",
    external: true,
  },
];

const FAQ = [
  {
    q: "Is the free tier really free forever?",
    a: "Yes. The Citizen tier is permanently free for individuals in Bangladesh — no credit card required. We believe access to truth shouldn't depend on ability to pay.",
  },
  {
    q: "What counts as a 'scan'?",
    a: "Each video, image, or audio file you submit for deepfake analysis counts as one scan. Re-analyzing the same file does not consume an extra scan within the same day.",
  },
  {
    q: "Can I cancel anytime?",
    a: "Yes. Paid plans can be cancelled at any time from your account settings. You'll keep Pro features until the end of your current billing period.",
  },
  {
    q: "Do you offer discounts for nonprofits/NGOs?",
    a: "Absolutely. Bangladeshi nonprofits, fact-checking organizations, and academic researchers are eligible for substantial discounts — contact hello@verifai.bd for details.",
  },
];

function PricingPage() {
  return (
    <main className="mx-auto max-w-7xl px-6 py-12">
      <header className="text-center mb-12">
        <h1 className="font-display text-4xl sm:text-5xl font-bold">Simple, Transparent Pricing</h1>
        <p className="mt-2 text-xl font-bangla text-cyan/90">সহজ ও স্বচ্ছ মূল্য নির্ধারণ</p>
        <p className="mt-4 text-muted-foreground max-w-2xl mx-auto">
          Free for citizens. Built to scale for newsrooms and enterprises.
        </p>
      </header>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {TIERS.map((t) => (
          <div
            key={t.name}
            className={`relative rounded-xl border bg-[#161B22] p-6 flex flex-col transition hover:-translate-y-1 ${
              t.highlight ? "border-cyan shadow-[0_0_40px_-15px_rgba(0,212,255,0.6)]" : "border-[color:var(--border)] hover:border-cyan/60"
            }`}
          >
            <div className="flex items-center justify-between">
              <h3 className="font-display text-xl font-semibold">{t.name}</h3>
              <span className={`text-[10px] font-mono uppercase tracking-widest rounded-full border px-2 py-1 ${t.badgeCls}`}>
                {t.badge}
              </span>
            </div>
            <p className="mt-2 text-sm text-muted-foreground">{t.subtitle}</p>
            <div className="mt-6">
              <div className="text-3xl font-display font-bold text-foreground">{t.price}</div>
              {t.priceSub && <div className="mt-1 text-xs text-muted-foreground font-mono">{t.priceSub}</div>}
            </div>
            <ul className="mt-6 space-y-3 flex-1">
              {t.features.map((f) => (
                <li key={f} className="flex items-start gap-2 text-sm">
                  <Check className="h-4 w-4 text-cyan shrink-0 mt-0.5" />
                  <span>{f}</span>
                </li>
              ))}
            </ul>
            <div className="mt-8">
              {t.external ? (
                <a
                  href={t.href}
                  className="inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-md border border-cyan/40 px-5 text-sm font-semibold text-cyan hover:bg-cyan/10 transition"
                >
                  {t.cta} <ArrowRight className="h-4 w-4" />
                </a>
              ) : (
                <Link
                  to={t.href}
                  className={`inline-flex w-full min-h-[48px] items-center justify-center gap-2 rounded-md px-5 text-sm font-semibold transition ${
                    t.highlight
                      ? "bg-cyan text-[color:var(--bg-deep)] glow-cyan hover:glow-cyan-strong"
                      : "border border-cyan/40 text-cyan hover:bg-cyan/10"
                  }`}
                >
                  {t.cta} <ArrowRight className="h-4 w-4" />
                </Link>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* FAQ */}
      <section className="mt-20 max-w-3xl mx-auto">
        <h2 className="font-display text-2xl sm:text-3xl font-bold text-center">Frequently asked</h2>
        <Accordion type="single" collapsible className="mt-6">
          {FAQ.map((f, i) => (
            <AccordionItem key={i} value={`item-${i}`}>
              <AccordionTrigger className="text-left">{f.q}</AccordionTrigger>
              <AccordionContent className="text-muted-foreground leading-relaxed">{f.a}</AccordionContent>
            </AccordionItem>
          ))}
        </Accordion>
      </section>

      {/* API SECTION */}
      <section className="mt-20">
        <div className="text-center">
          <h2 className="font-display text-2xl sm:text-3xl font-bold">Build with VerifAI API</h2>
          <p className="mt-2 text-muted-foreground">
            Integrate deepfake detection into your platform in minutes.
          </p>
        </div>
        <div className="mt-8 max-w-3xl mx-auto rounded-xl border border-cyan/30 bg-[#0B1019] p-6 font-mono text-xs sm:text-sm overflow-x-auto">
          <pre className="text-foreground/90 leading-relaxed">{`curl -X POST https://api.verifai.bd/v1/detect \\
  -H "Authorization: Bearer $VERIFAI_API_KEY" \\
  -H "Content-Type: application/json" \\
  -d '{
    "video_url": "https://example.com/video.mp4",
    "language": "bn"
  }'

# Response
{
  "verdict": "FAKE",
  "confidence": 0.943,
  "trust_score": 6,
  "explanation_bn": "এই ভিডিওটি ডিপফেক হতে পারে...",
  "explanation_en": "This video shows signs of face-swap manipulation..."
}`}</pre>
        </div>
        <div className="mt-6 text-center">
          <Link
            to="/docs"
            className="inline-flex min-h-[48px] items-center gap-2 rounded-md border border-cyan/40 px-5 text-sm font-semibold text-cyan hover:bg-cyan/10 transition"
          >
            View Full API Docs <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </section>
    </main>
  );
}
