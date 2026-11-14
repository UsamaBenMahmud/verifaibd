import { createFileRoute } from "@tanstack/react-router";
import { Analyzer } from "@/components/analyze/Analyzer";
import { Section } from "@/components/ui-kit";
import { useLang, t } from "@/lib/i18n";
import { pageHead } from "@/lib/seo";

export const Route = createFileRoute("/analyze-image")({
  staticData: { sitemap: true },
  head: () => pageHead("Image analysis | VerifAI", "Check a face image with VerifAI's Hugging Face video model using a repeated still-frame clip. An experimental estimate, not proof.", "/analyze-image"),
  component: ImageAnalysis,
});

function ImageAnalysis() {
  const { lang } = useLang();
  return <Section>
    <p className="mb-5 text-sm text-muted-foreground">{t("Experimental image check: your image becomes a 3-second still-frame clip in this browser. The detector was trained for videos, so image accuracy is not validated. The signed receipt fingerprints that converted clip, not the original image.", "পরীক্ষামূলক ছবি যাচাই: এই ব্রাউজারে ছবিটি ৩ সেকেন্ডের স্থির-ফ্রেম ক্লিপ হয়। ডিটেক্টর ভিডিওর জন্য প্রশিক্ষিত, তাই ছবির নির্ভুলতা যাচাই করা হয়নি। স্বাক্ষরিত রসিদটি রূপান্তরিত ক্লিপের ফিঙ্গারপ্রিন্ট, মূল ছবির নয়।", lang)}</p>
    <Analyzer mode="image" />
  </Section>;
}