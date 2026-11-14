// POST /api/public/webhook-tick — called by pg_cron every minute to retry due webhook deliveries.
// Only re-sends already-queued, signed payloads to URLs their owners registered; returns counts only.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/webhook-tick")({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    if (!request.headers.get("authorization")?.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
    const { deliverDue } = await import("@/lib/credits.server");
    return Response.json(await deliverDue(50));
  } } },
});
