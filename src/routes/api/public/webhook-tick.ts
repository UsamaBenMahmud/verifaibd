// Called by pg_cron every minute to retry due webhook deliveries.
import { createFileRoute } from "@tanstack/react-router";

export const Route = createFileRoute("/api/public/webhook-tick")({
  staticData: { sitemap: false },
  server: { handlers: { POST: async ({ request }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: pend } = await supabaseAdmin.from("webhook_deliveries").select("id", { count: "exact", head: true }).eq("status", "pending");
    void pend; void request;
    const { deliverDue } = await import("@/lib/credits.server");
    return Response.json(await deliverDue(50));
  } } },
});
