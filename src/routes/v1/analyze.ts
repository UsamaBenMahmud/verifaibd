// POST /v1/analyze — developer API. Header: x-api-key. Body: multipart "file".
import { createFileRoute } from "@tanstack/react-router";
import { analyzeApiHandler, optionsHandler } from "@/lib/apiHandler.server";

export const Route = createFileRoute("/v1/analyze")({
  staticData: { sitemap: false },
  server: { handlers: { OPTIONS: optionsHandler, POST: analyzeApiHandler } },
});
