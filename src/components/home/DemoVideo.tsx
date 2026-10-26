import { Upload, ShieldCheck, Cpu, FileText, BadgeCheck, PlayCircle } from "lucide-react";
import { useLang, t } from "@/lib/i18n";
import { DEMO_VIDEO_URL } from "@/lib/links";

/** "Watch the 90-second demo" — shows a placeholder until DEMO_VIDEO_URL is set. */
export function DemoVideo() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const steps = [
    [Upload, L("Upload", "আপলোড"), L("Drop a short MP4, MOV or WebM clip.", "ছোট MP4, MOV বা WebM ক্লিপ দিন।")],
    [ShieldCheck, L("Consent", "সম্মতি"), L("Agree that the file is analysed and then deleted.", "ফাইল বিশ্লেষণের পর মুছে ফেলা হবে—সম্মতি দিন।")],
    [Cpu, L("Analysis", "বিশ্লেষণ"), L("The Hugging Face model returns fake and real probabilities.", "Hugging Face মডেল ভুয়া ও আসল সম্ভাবনা দেয়।")],
    [FileText, L("Report", "রিপোর্ট"), L("Score ring, verdict, plain-language explanation and limits.", "স্কোর রিং, ফলাফল, সহজ ব্যাখ্যা ও সীমাবদ্ধতা।")],
    [BadgeCheck, L("Receipt check", "রসিদ যাচাই"), L("Verify the Ed25519 signature and drop the file to match its hash.", "Ed25519 স্বাক্ষর যাচাই করুন এবং ফাইল দিয়ে হ্যাশ মেলান।")],
  ] as const;
  return (
    <div className="grid gap-6 lg:grid-cols-[1.4fr_1fr] items-start">
      <div className="surface rounded-2xl overflow-hidden aspect-video">
        {DEMO_VIDEO_URL ? (
          <iframe src={DEMO_VIDEO_URL} title={L("VerifAI 90-second demo", "VerifAI ৯০ সেকেন্ডের ডেমো")} className="h-full w-full" loading="lazy" allow="encrypted-media; picture-in-picture" allowFullScreen />
        ) : (
          <div className="h-full w-full grid place-items-center text-center p-6">
            <div>
              <PlayCircle className="mx-auto h-12 w-12 text-highlight" aria-hidden />
              <p className="mt-3 font-semibold">{L("Demo video coming soon", "ডেমো ভিডিও শীঘ্রই আসছে")}</p>
              <p className="text-sm text-muted-foreground">{L("Until then, follow the captioned walkthrough.", "ততক্ষণ পাশের ধাপগুলো দেখুন।")}</p>
            </div>
          </div>
        )}
      </div>
      <ol className="space-y-3">
        {steps.map(([Icon, title, body], i) => (
          <li key={title} className="flex gap-3">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl border border-border font-mono text-xs" aria-hidden>{i + 1}</span>
            <div><p className="font-medium flex items-center gap-2"><Icon className="h-4 w-4 text-highlight" aria-hidden />{title}</p><p className="text-sm text-muted-foreground">{body}</p></div>
          </li>
        ))}
      </ol>
    </div>
  );
}
