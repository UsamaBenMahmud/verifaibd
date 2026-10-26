import { createFileRoute, redirect } from "@tanstack/react-router";

// Old receipt links kept working: /verify/:id → /report/:id
export const Route = createFileRoute("/verify/$id")({
  staticData: { sitemap: false },
  beforeLoad: ({ params }) => {
    throw redirect({ to: "/report/$id", params: { id: params.id }, statusCode: 301 });
  },
});
