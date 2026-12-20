import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

export interface McpRpcClient {
  rpc: (
    fn: string,
    args?: Record<string, unknown>,
  ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>;
}

export interface SupabasePublicConfig {
  url: string;
  publishableKey: string;
}

/**
 * Resolves only public/publishable Supabase configuration for MCP.
 * Never reads or requires SUPABASE_SERVICE_ROLE_KEY.
 */
export function getSupabasePublicConfig(): SupabasePublicConfig {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || "").trim();
  const publishableKey = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
    ""
  ).trim();

  if (!url || !publishableKey) {
    const missing = [
      ...(!url ? ["SUPABASE_URL"] : []),
      ...(!publishableKey ? ["SUPABASE_PUBLISHABLE_KEY"] : []),
    ];
    throw new Error(`Missing public Supabase configuration: ${missing.join(", ")}.`);
  }

  return { url: url.replace(/\/+$/, ""), publishableKey };
}

/**
 * Creates a stateless, request-scoped Supabase client authenticated as the
 * caller's JWT under the `authenticated` role (enforcing Postgres RLS).
 */
export function createUserScopedSupabaseClient(accessToken: string): SupabaseClient<Database> {
  const { url, publishableKey } = getSupabasePublicConfig();
  return createClient<Database>(url, publishableKey, {
    global: {
      headers: {
        Authorization: `Bearer ${accessToken}`,
      },
    },
    auth: {
      storage: undefined,
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}

/** Adapts a typed Supabase client to call new auth.uid()-scoped MCP RPCs without `any`. */
export function asMcpRpcClient(client: SupabaseClient<Database>): McpRpcClient {
  return {
    rpc: (fn, args) =>
      (
        client.rpc as unknown as (
          name: string,
          params?: Record<string, unknown>,
        ) => PromiseLike<{ data: unknown; error: { message?: string } | null }>
      )(fn, args),
  };
}
