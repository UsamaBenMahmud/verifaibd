import { authenticateMcpRequestWithDeps, type McpAuthDeps } from "./auth.server";
import { handleStatelessMcpRequest } from "./server";
import type { VerifAiMcpDeps } from "./types";

export const MCP_CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers":
    "Content-Type, Accept, Authorization, x-api-key, Mcp-Protocol-Version",
};

function withCors(response: Response): Response {
  const headers = new Headers(response.headers);
  for (const [k, v] of Object.entries(MCP_CORS_HEADERS)) {
    headers.set(k, v);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

function jsonRpcError(
  status: number,
  code: number,
  message: string,
  extraHeaders?: Record<string, string>,
): Response {
  return new Response(
    JSON.stringify({
      jsonrpc: "2.0",
      error: { code, message },
      id: null,
    }),
    {
      status,
      headers: {
        "Content-Type": "application/json",
        ...MCP_CORS_HEADERS,
        ...extraHeaders,
      },
    },
  );
}

/**
 * Creates a stateless Web Standard HTTP handler for `/api/mcp`.
 * Authenticates via request-scoped Supabase JWT or `mcp-bridge` live API key
 * before dispatching to MCP transport, with zero local service-role key usage.
 */
export function createMcpHttpHandler(deps?: { authDeps?: McpAuthDeps; mcpDeps?: VerifAiMcpDeps }) {
  return {
    options: async () => new Response(null, { status: 204, headers: MCP_CORS_HEADERS }),
    rejectStateless: async (request: Request) => {
      const auth = await authenticateMcpRequestWithDeps(request, deps?.authDeps);
      if (!auth.ok) {
        const extra = auth.status === 429 ? { "Retry-After": "60" } : undefined;
        return jsonRpcError(auth.status, -32001, auth.error, extra);
      }
      return jsonRpcError(405, -32000, "Method not allowed in stateless mode.", {
        Allow: "POST, OPTIONS",
      });
    },
    post: async (request: Request) => {
      try {
        const auth = await authenticateMcpRequestWithDeps(request, deps?.authDeps);
        if (!auth.ok) {
          const extra = auth.status === 429 ? { "Retry-After": "60" } : undefined;
          return jsonRpcError(auth.status, -32001, auth.error, extra);
        }
        const resolvedMcpDeps = deps?.mcpDeps ?? auth.mcpDeps;
        if (!resolvedMcpDeps) {
          return jsonRpcError(500, -32603, "MCP dependencies unavailable.");
        }
        const response = await handleStatelessMcpRequest(request, auth.context, resolvedMcpDeps);
        return withCors(response);
      } catch (err) {
        console.error(
          "MCP request failed:",
          err instanceof Error ? err.message.slice(0, 120) : "error",
        );
        return jsonRpcError(500, -32603, "Internal server error");
      }
    },
  };
}
