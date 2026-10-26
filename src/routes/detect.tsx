import { createFileRoute, redirect } from "@tanstack/react-router";

// Old URL kept working: /detect → /analyze
export const Route = createFileRoute("/detect")({
  staticData: { sitemap: false },
  beforeLoad: () => {
    throw redirect({ to: "/analyze", statusCode: 301 });
  },
});
