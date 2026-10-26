// POST /api/public/health-tick — called by the scheduler every 10 minutes; stores one model health row.
import { createFileRoute } from "@tanstack/react-router";
import { HF_SPACE_BASE } from "@/lib/pipeline.server";

export const Route = createFileRoute("/api/public/health-tick")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        if (!request.headers.get("authorization")?.startsWith("Bearer ")) return new Response("Unauthorized", { status: 401 });
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        // Ignore replays: at most one row per 5 minutes.
        const { data: last } = await supabaseAdmin.from("health_checks").select("checked_at").order("checked_at", { ascending: false }).limit(1).maybeSingle();
        if (last && Date.now() - new Date(last.checked_at).getTime() < 5 * 60_000) return Response.json({ skipped: true });
        const t0 = Date.now();
        let status = "offline";
        try {
          const res = await fetch(`${HF_SPACE_BASE}/gradio_api/info`, { signal: AbortSignal.timeout(10000) });
          status = res.ok ? "online" : [502, 503, 504].includes(res.status) ? "waking" : "offline";
        } catch (e) {
          status = e instanceof Error && e.name === "TimeoutError" ? "waking" : "offline";
        }
        await supabaseAdmin.from("health_checks").insert({ ok: status === "online", status, latency_ms: Date.now() - t0 });
        return Response.json({ status });
      },
    },
  },
});
