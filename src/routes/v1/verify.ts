// POST /v1/verify — legacy alias of /v1/analyze (same handler).
import { createFileRoute } from "@tanstack/react-router";
import { analyzeApiHandler, optionsHandler } from "@/lib/apiHandler.server";

export const Route = createFileRoute("/v1/verify")({
  staticData: { sitemap: false },
  server: { handlers: { OPTIONS: optionsHandler, POST: analyzeApiHandler } },
});
