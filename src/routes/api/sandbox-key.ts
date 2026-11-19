// Retired anonymous sandbox issuance; account-owned API keys are required.
import { createFileRoute } from "@tanstack/react-router";
import { LOGIN_REQUIRED } from "@/lib/analysisAccess";

export const Route = createFileRoute("/api/sandbox-key")({
  staticData: { sitemap: false },
  server: { handlers: { POST: async () => new Response(JSON.stringify(LOGIN_REQUIRED), {
    status: 401, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
  }) } },
});
