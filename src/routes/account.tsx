import { createFileRoute } from "@tanstack/react-router";
import { AccountPage } from "@/components/account/AccountPage";

export const Route = createFileRoute("/account")({
  staticData: { sitemap: false },
  ssr: false,
  head: () => ({ meta: [{ title: "Your account | VerifAI" }, { name: "description", content: "Your VerifAI credits, plan, verification history and billing." }, { property: "og:title", content: "Your account | VerifAI" }, { property: "og:description", content: "Credits, plan, history and billing." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: () => <AccountPage redirect="/account" />,
});
