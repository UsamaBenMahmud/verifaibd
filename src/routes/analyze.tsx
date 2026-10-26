import { createFileRoute } from "@tanstack/react-router";
import { pageHead, ogFor } from "@/lib/seo";
import { Analyzer } from "@/components/analyze/Analyzer";

export const Route = createFileRoute("/analyze")({
  staticData: { sitemap: true },
  head: () => pageHead("Analyze a video | VerifAI", "Upload a short video (max 25 MB, 30 s) with consent. Our Hugging Face model estimates if it is a deepfake; media is deleted after analysis.", "/analyze", ogFor("analyze")),
  component: () => <div className="mx-auto max-w-6xl px-4 sm:px-6 py-10 pb-28 md:pb-10"><Analyzer /></div>,
});
