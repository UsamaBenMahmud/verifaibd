import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/AuthPage";

export const Route = createFileRoute("/login")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [{ title: "Sign in | VerifAI" }, { name: "description", content: "Sign in to verify images and videos with VerifAI. New accounts get 10 free credits." }, { property: "og:title", content: "Sign in | VerifAI" }, { property: "og:description", content: "Verify images and videos with VerifAI. 10 free credits." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <AuthPage mode="in" />,
});
