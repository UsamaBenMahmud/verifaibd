import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/AuthPage";

export const Route = createFileRoute("/signup")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [{ title: "Create a free account | VerifAI" }, { name: "description", content: "Create a free account to verify images and videos with VerifAI. New accounts get 10 free credits." }, { property: "og:title", content: "Create a free account | VerifAI" }, { property: "og:description", content: "Verify images and videos with VerifAI. 10 free credits." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <AuthPage mode="up" />,
});
