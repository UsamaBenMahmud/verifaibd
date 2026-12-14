import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { WebStandardStreamableHTTPServerTransport } from "@modelcontextprotocol/sdk/server/webStandardStreamableHttp.js";
import type {
  jsonSchemaValidator,
  JsonSchemaType,
  JsonSchemaValidator,
  JsonSchemaValidatorResult,
} from "@modelcontextprotocol/sdk/validation/types.js";
import { z } from "zod";
import type { McpAuthContext, VerifAiMcpDeps } from "./types";

export const VERIFAI_MCP_SERVER_INFO = {
  name: "verifai-mcp",
  version: "1.0.0",
} as const;

/**
 * Edge-safe JSON Schema validator stub that avoids `eval` / `new Function` in
 * Cloudflare Workers (`AjvJsonSchemaValidator` is never instantiated).
 * All tool inputs are validated strictly with Zod schemas by `McpServer`.
 */
const workersSafeJsonSchemaValidator: jsonSchemaValidator = {
  getValidator<T>(_schema: JsonSchemaType): JsonSchemaValidator<T> {
    return (input: unknown): JsonSchemaValidatorResult<T> => ({
      valid: true,
      data: input as T,
      errorMessage: undefined,
    });
  },
};

export type CreateVerifAiMcpServerOptions = {
  /** Extension hook for internal `/api/chat` tool registration in Milestone 2+. */
  registerExtraTools?: (server: McpServer, ctx: McpAuthContext) => void;
};

function jsonToolResult(payload: unknown, isError = false) {
  return {
    ...(isError ? { isError: true } : {}),
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

/**
 * Reusable MCP server factory bound to a server-verified `McpAuthContext`.
 * User identity (`ctx.userId`) is injected strictly from server authentication
 * and is never accepted as an LLM-controlled tool argument.
 */
export function createVerifAiMcpServer(
  ctx: McpAuthContext,
  deps: VerifAiMcpDeps,
  options?: CreateVerifAiMcpServerOptions,
): McpServer {
  if (!ctx.userId || !ctx.userId.trim()) {
    throw new Error("MCP server requires an authenticated userId.");
  }

  const server = new McpServer(VERIFAI_MCP_SERVER_INFO, {
    capabilities: { tools: {} },
    jsonSchemaValidator: workersSafeJsonSchemaValidator,
  });

  server.registerTool(
    "check_model_status",
    {
      title: "Check Model Status",
      description:
        "Check live availability of VerifAI's Hugging Face deepfake detector Space (online, waking, or offline).",
      inputSchema: z.object({}).strict(),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      const status = await deps.checkModelStatus();
      return jsonToolResult(status);
    },
  );

  server.registerTool(
    "get_credit_balance",
    {
      title: "Get Credit Balance",
      description:
        "Get the authenticated user's current VerifAI credit balance and non-expired credit breakdown.",
      inputSchema: z.object({}).strict(),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () => {
      const balance = await deps.getCreditBalance(ctx.userId);
      return jsonToolResult(balance);
    },
  );

  server.registerTool(
    "quote_video_analysis",
    {
      title: "Quote Video Analysis",
      description:
        "Estimate credits required to analyze a video based on dimensions (width, height), duration in seconds, and optional byte size, compared against the authenticated user's balance.",
      inputSchema: z
        .object({
          width: z.number().int().min(1).max(10000),
          height: z.number().int().min(1).max(10000),
          seconds: z.number().positive().max(3600),
          bytes: z
            .number()
            .int()
            .positive()
            .max(1024 * 1024 * 1024)
            .optional(),
        })
        .strict(),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      const quote = await deps.quoteVideoAnalysis(ctx.userId, {
        width: args.width,
        height: args.height,
        seconds: args.seconds,
        bytes: args.bytes,
      });
      return jsonToolResult(quote, !quote.ok);
    },
  );

  server.registerTool(
    "get_verification_receipt",
    {
      title: "Get Verification Receipt",
      description:
        "Fetch a signed verification receipt belonging to the authenticated user by receipt UUID.",
      inputSchema: z
        .object({
          receipt_id: z.string().uuid(),
        })
        .strict(),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async (args) => {
      const receipt = await deps.getVerificationReceipt(ctx.userId, args.receipt_id);
      if (!receipt) {
        return jsonToolResult(
          { error: "NOT_FOUND", message: "Receipt not found or access denied." },
          true,
        );
      }
      return jsonToolResult(receipt);
    },
  );

  options?.registerExtraTools?.(server, ctx);
  return server;
}

/**
 * Handles a single Streamable HTTP MCP POST request in stateless mode
 * (compatible with Cloudflare Workers and TanStack Start server routes).
 */
export async function handleStatelessMcpRequest(
  request: Request,
  ctx: McpAuthContext,
  deps: VerifAiMcpDeps,
  options?: CreateVerifAiMcpServerOptions,
): Promise<Response> {
  const server = createVerifAiMcpServer(ctx, deps, options);
  const transport = new WebStandardStreamableHTTPServerTransport({
    sessionIdGenerator: undefined,
    enableJsonResponse: true,
  });

  try {
    await server.connect(transport);
    return await transport.handleRequest(request, {
      authInfo: {
        token: ctx.authType,
        clientId: ctx.userId,
        scopes: [],
        extra: {
          userId: ctx.userId,
          authType: ctx.authType,
          apiKeyId: ctx.apiKeyId ?? null,
        },
      },
    });
  } finally {
    await Promise.allSettled([transport.close(), server.close()]);
  }
}
