// TEMPORARY diagnostic route — inspects the raw Sightengine `genai` response
// to verify whether per-generator scores (`type.ai_generators`) are returned
// for this account. Will be removed after diagnosis.
import { createFileRoute } from "@tanstack/react-router";

const SIGHTENGINE_ENDPOINT = "https://api.sightengine.com/1.0/check.json";

export const Route = createFileRoute("/api/sightengine-probe")({
  server: {
    handlers: {
      GET: async ({ request }) => {
        const user = process.env.SIGHTENGINE_USER;
        const secret = process.env.SIGHTENGINE_SECRET;
        if (!user || !secret) {
          return Response.json({ ok: false, error: "missing credentials" }, { status: 500 });
        }
        const reqUrl = new URL(request.url);
        const img = reqUrl.searchParams.get("img") || "https://sightengine.com/assets/img/genai/flux.webp";
        const models = reqUrl.searchParams.get("models") || "genai";
        const qs = new URLSearchParams({ models, url: img, api_user: user, api_secret: secret });
        for (const [k, v] of reqUrl.searchParams.entries()) {
          if (k !== "img" && k !== "models") qs.set(k, v);
        }
        const res = await fetch(`${SIGHTENGINE_ENDPOINT}?${qs.toString()}`);
        const txt = await res.text();
        let parsed: unknown = null;
        try { parsed = JSON.parse(txt); } catch { /* keep raw */ }
        const type = (parsed as { type?: Record<string, unknown> } | null)?.type ?? null;
        return Response.json({
          ok: res.ok,
          status: res.status,
          typeKeys: type ? Object.keys(type) : null,
          type,
          raw: parsed ? undefined : txt.slice(0, 500),
        });
      },
    },
  },
});
