import { createFileRoute } from "@tanstack/react-router";
import { ChatWorkspace } from "@/components/chat/ChatWorkspace";
import { ogFor, pageHead } from "@/lib/seo";

export const Route = createFileRoute("/chat")({
  staticData: { sitemap: true },
  head: () =>
    pageHead(
      "AI Chat | VerifAI",
      "Chat in English, Bangla, or Banglish to run in-memory video deepfake verification via VerifAI's Hugging Face model and inspect task credit estimates.",
      "/chat",
      ogFor("analyze"),
    ),
  component: ChatWorkspace,
});
