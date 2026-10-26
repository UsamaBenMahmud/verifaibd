import { createFileRoute } from "@tanstack/react-router";
import { publicKeySet } from "@/lib/receipts.server";

export const Route = createFileRoute("/.well-known/verifai-keys.json")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      GET: async () =>
        new Response(JSON.stringify(await publicKeySet(), null, 2), {
          headers: { "Content-Type": "application/json", "Access-Control-Allow-Origin": "*", "Cache-Control": "public, max-age=300" },
        }),
    },
  },
});
