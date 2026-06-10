// GET /api/hf-healthcheck — verifies the Hugging Face Space is reachable.
// The deepfake model is a Gradio Space (not an Inference API model), so we
// probe the Space root and report a simple status the UI can render.
import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
} as const;

const HF_MODEL = "aahsann/4-teachers-fuse-deepfake-detector";
const HF_SPACE_BASE = "https://aahsann-4-teachers-fuse-deepfake-detector.hf.space";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function cleanedToken(raw: string) {
  return raw.trim().replace(/^Authorization:\s*/i, "").replace(/^Bearer\s+/i, "").trim();
}

export const Route = createFileRoute("/api/hf-healthcheck")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      GET: async () => {
        const rawToken = process.env.HF_API_TOKEN ?? process.env.HF_TOKEN ?? "";
        const token = cleanedToken(rawToken);
        const hasToken = token.startsWith("hf_");
        const authHeader: Record<string, string> = hasToken ? { Authorization: `Bearer ${token}` } : {};

        try {
          const ctrl = new AbortController();
          const timer = setTimeout(() => ctrl.abort(), 15_000);
          const probe = await fetch(`${HF_SPACE_BASE}/`, {
            method: "GET",
            headers: { Accept: "text/html", ...authHeader },
            signal: ctrl.signal,
          });
          clearTimeout(timer);

          const sleeping = probe.status === 503 || probe.status === 504;
          if (sleeping) {
            return json({
              ok: false,
              status: "sleeping",
              code: 503,
              message: "HF Space is sleeping (free tier). It needs 30–60s to wake up.",
              fix: "Click Analyze once to trigger a wake-up, wait ~60s, then try again.",
              model: HF_MODEL,
              space: HF_SPACE_BASE,
              tokenConfigured: hasToken,
              checkedAt: new Date().toISOString(),
            }, 503);
          }

          if (!probe.ok) {
            return json({
              ok: false,
              status: "error",
              code: probe.status,
              message: `HF Space returned ${probe.status}.`,
              fix: "Verify the Space exists and is public at " + HF_SPACE_BASE,
              model: HF_MODEL,
              space: HF_SPACE_BASE,
              tokenConfigured: hasToken,
              checkedAt: new Date().toISOString(),
            }, 502);
          }

          return json({
            ok: true,
            status: "reachable",
            code: 200,
            message: "Hugging Face Space is awake and reachable.",
            model: HF_MODEL,
            space: HF_SPACE_BASE,
            tokenConfigured: hasToken,
            checkedAt: new Date().toISOString(),
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return json({
            ok: false,
            status: "network_error",
            code: 503,
            message: `Could not reach HF Space: ${message}`,
            fix: "Network error reaching the Hugging Face Space. Try again in a moment.",
            model: HF_MODEL,
            space: HF_SPACE_BASE,
            tokenConfigured: hasToken,
          }, 503);
        }
      },
    },
  },
});
