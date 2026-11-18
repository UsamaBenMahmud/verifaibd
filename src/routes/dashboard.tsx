import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "@/components/account/AccountPage";

export const Route = createFileRoute("/dashboard")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [{ title: "Dashboard | VerifAI" }, { name: "description", content: "Your VerifAI credits, plan, verification history and billing." }, { property: "og:title", content: "Dashboard | VerifAI" }, { property: "og:description", content: "Credits, plan, history and billing." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <AccountPage redirect="/dashboard" />,
});
