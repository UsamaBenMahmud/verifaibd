import type { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { z } from "zod";
import { WEB_MAX_BYTES, WEB_MAX_SECONDS } from "@/lib/apiLimits";
import { ALLOWED_IMAGE_MIME_TYPES, IMAGE_MAX_BYTES } from "./imageForensics";
import { createVerifAiMcpServer } from "@/lib/mcp/server";
import type { McpAuthContext, VerifAiMcpDeps } from "@/lib/mcp/types";
import { HF_SPACE_ID } from "@/lib/links";
import { CHAT_TOOL_REGISTRY } from "./tools";

function textPayload(payload: unknown, isError = false) {
  return {
    ...(isError ? { isError: true } : {}),
    content: [{ type: "text" as const, text: JSON.stringify(payload, null, 2) }],
  };
}

/**
 * Registers internal `/chat` UI/navigation/planned tool stubs onto a
 * `VerifAiMcpServer` instance via the `registerExtraTools` extension hook,
 * preserving full compatibility between internal `/chat` and external `/api/mcp`.
 */
export function registerChatExtensionTools(server: McpServer, _ctx: McpAuthContext): void {
  server.registerTool(
    "open_video_deepfake_uploader",
    {
      title: "Open Video Deepfake Uploader",
      description:
        "Returns UI prompt metadata to open the in-chat video uploader backed by VerifAI's Hugging Face detector.",
      inputSchema: z.object({}).strict(),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () =>
      textPayload({
        kind: "video_upload_prompt",
        modelId: HF_SPACE_ID,
        maxBytes: WEB_MAX_BYTES,
        maxSeconds: WEB_MAX_SECONDS,
        acceptedTypes: ["video/mp4", "video/quicktime", "video/webm"],
      }),
  );

  server.registerTool(
    "analyze_image_forensics",
    {
      title: "Open AI Image Forensics Uploader",
      description:
        "Returns UI prompt metadata to open the in-chat image forensics uploader (JPEG, PNG, WebP) backed by Apache-2.0 open-source AI detection and container metadata checks.",
      inputSchema: z.object({}).strict(),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () =>
      textPayload({
        kind: "image_upload_prompt",
        modelId: HF_SPACE_ID,
        license: "VerifAI Checkpoint",
        maxBytes: IMAGE_MAX_BYTES,
        acceptedTypes: [...ALLOWED_IMAGE_MIME_TYPES],
      }),
  );

  server.registerTool(
    "website_navigation_helper",
    {
      title: "Website Navigation Helper",
      description: "Returns canonical VerifAI website routes for a user topic.",
      inputSchema: z.object({ topic: z.string().max(80) }).strict(),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async ({ topic }) =>
      textPayload({
        topic,
        routes: ["/chat", "/analyze", "/analyze-image", "/pricing", "/model", "/trust", "/status"],
      }),
  );

  server.registerTool(
    "list_chat_tool_capabilities",
    {
      title: "List Chat Tool Capabilities",
      description:
        "Lists active and Planned VerifAI chat tools (including future image forensics and DB account ops).",
      inputSchema: z.object({}).strict(),
      annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
    },
    async () =>
      textPayload({
        tools: CHAT_TOOL_REGISTRY.map((t) => ({
          id: t.id,
          category: t.category,
          status: t.status,
          creditRule: t.creditRule,
        })),
      }),
  );
}

/**
 * Creates a unified internal MCP server for `/chat` when Lovable Cloud DB auth
 * is connected, reusing `createVerifAiMcpServer` + `registerChatExtensionTools`.
 */
export function createInternalChatMcpServer(ctx: McpAuthContext, deps: VerifAiMcpDeps): McpServer {
  return createVerifAiMcpServer(ctx, deps, {
    registerExtraTools: registerChatExtensionTools,
  });
}
