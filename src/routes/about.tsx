import { createFileRoute } from "@tanstack/react-router";
import { PageHeader, Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/about")({
  staticData: { sitemap: true },
  head: () => pageHead("About | VerifAI", "The VerifAI team at Jashore University of Science and Technology, our mission and why we build Bangla-first.", "/about"),
  component: About,
});

function About() {
  const { lang } = useLang();
  const L = (en: string, bn: string) => t(en, bn, lang);
  const team = ["Syed Azmul Hasan", "Md. Ahsan Khan", "Usama Ben Mahmud"];
  return (
    <div>
      <PageHeader eyebrow={L("About", "আমাদের কথা")} title={L("Built in Bangladesh, for people who need answers fast", "বাংলাদেশে তৈরি, যাদের দ্রুত উত্তর দরকার তাদের জন্য")} intro={L("A student team at Jashore University of Science and Technology.", "যশোর বিজ্ঞান ও প্রযুক্তি বিশ্ববিদ্যালয়ের একটি শিক্ষার্থী দল।")} />
      <Section title={L("Team", "দল")}>
        <ul className="grid gap-4 sm:grid-cols-3">{team.map((n) => <li key={n} className="surface rounded-2xl p-6"><p className="font-semibold">{n}</p><p className="text-sm text-muted-foreground mt-1">Jashore University of Science and Technology</p></li>)}</ul>
      </Section>
      <Section title={L("Mission", "লক্ষ্য")}>
        <p className="text-muted-foreground max-w-3xl">{L("Give citizens, newsrooms and institutions a private, honest screening tool for manipulated video — one that says what it doesn't know and never keeps your media.", "নাগরিক, নিউজরুম ও প্রতিষ্ঠানকে বিকৃত ভিডিও যাচাইয়ের একটি গোপনীয় ও সৎ টুল দেওয়া—যা নিজের অজানা স্বীকার করে এবং আপনার মিডিয়া রাখে না।")}</p>
      </Section>
      <Section title={L("Why Bangla-first", "কেন বাংলা-প্রথম")}>
        <p className="text-muted-foreground max-w-3xl">{L("Most deepfake tools speak only English, while manipulated clips spread in Bangla on everyday messaging apps. Results, explanations and next steps are written in Bangla first so that the people most exposed can act on them.", "বেশিরভাগ ডিপফেক টুল শুধু ইংরেজিতে, অথচ বিকৃত ক্লিপ বাংলায় প্রতিদিনের মেসেজিং অ্যাপে ছড়ায়। তাই ফলাফল, ব্যাখ্যা ও করণীয় আগে বাংলায় লেখা, যাতে সবচেয়ে ঝুঁকিতে থাকা মানুষ ব্যবস্থা নিতে পারেন।")}</p>
      </Section>
    </div>
  );
}
