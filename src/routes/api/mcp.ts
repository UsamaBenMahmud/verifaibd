// POST /api/mcp — authenticated stateless Streamable HTTP MCP endpoint.
import { createFileRoute } from "@tanstack/react-router";
import { createMcpHttpHandler } from "@/lib/mcp/http.server";

const handler = createMcpHttpHandler();

export const Route = createFileRoute("/api/mcp")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      OPTIONS: () => handler.options(),
      GET: ({ request }) => handler.rejectStateless(request),
      DELETE: ({ request }) => handler.rejectStateless(request),
      POST: ({ request }) => handler.post(request),
    },
  },
});
