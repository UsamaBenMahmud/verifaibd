// GET /api/hf-status — pings the Hugging Face Space and reports online / waking / offline.
import { createFileRoute } from "@tanstack/react-router";
import { HF_SPACE_BASE } from "@/lib/pipeline.server";

export const Route = createFileRoute("/api/hf-status")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () => {
        let status: "online" | "waking" | "offline" = "offline";
        try {
          const res = await fetch(`${HF_SPACE_BASE}/gradio_api/info`, { signal: AbortSignal.timeout(8000) });
          if (res.ok) status = "online";
          else if (res.status === 503 || res.status === 504 || res.status === 502) status = "waking";
        } catch (e) {
          status = e instanceof Error && e.name === "TimeoutError" ? "waking" : "offline";
        }
        return new Response(JSON.stringify({ status, checked_at: new Date().toISOString() }), {
          headers: { "Content-Type": "application/json", "Cache-Control": "public, max-age=60" },
        });
      },
    },
  },
});
