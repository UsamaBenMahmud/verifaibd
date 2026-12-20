export const ALLOWED_BRIDGE_ACTIONS = [
  "auth_check",
  "credit_balance",
  "quote_context",
  "get_receipt",
] as const;

export type BridgeAction = (typeof ALLOWED_BRIDGE_ACTIONS)[number];

export type ValidatedBridgeRequest =
  | { action: "auth_check" }
  | { action: "credit_balance" }
  | { action: "quote_context" }
  | { action: "get_receipt"; receipt_id: string };

export const SAFE_RECEIPT_COLUMNS =
  "id,media_sha256,verdict,score,model_version,created_at,analyzed_at,media_deleted_at,signed_at,source,report,signature,key_id,signed_payload";

const SAFE_RECEIPT_FIELDS = SAFE_RECEIPT_COLUMNS.split(",");
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Resolves the privileged Supabase secret key inside Lovable Cloud / Supabase Edge Functions.
 * Supports modern `SUPABASE_SECRET_KEYS` (JSON object/array or string), `SUPABASE_SECRET_KEY`,
 * and legacy `SUPABASE_SERVICE_ROLE_KEY`. Never logs or returns key metadata.
 */
export function resolveSupabaseServiceKey(
  getEnv: (name: string) => string | undefined,
): string | null {
  const secretKeysRaw = (getEnv("SUPABASE_SECRET_KEYS") ?? "").trim();
  if (secretKeysRaw) {
    if (secretKeysRaw.startsWith("{") || secretKeysRaw.startsWith("[")) {
      try {
        const parsed = JSON.parse(secretKeysRaw) as unknown;
        if (parsed && typeof parsed === "object" && !Array.isArray(parsed)) {
          const map = parsed as Record<string, unknown>;
          for (const preferred of [
            "service_role",
            "SUPABASE_SERVICE_ROLE_KEY",
            "secret",
            "default",
          ]) {
            const candidate = map[preferred];
            if (typeof candidate === "string" && candidate.trim()) {
              return candidate.trim();
            }
          }
          for (const value of Object.values(map)) {
            if (typeof value === "string" && value.trim()) {
              return value.trim();
            }
          }
        } else if (Array.isArray(parsed)) {
          for (const entry of parsed) {
            if (typeof entry === "string" && entry.trim()) {
              return entry.trim();
            }
            if (entry && typeof entry === "object") {
              const rec = entry as Record<string, unknown>;
              const name = String(rec.name ?? rec.role ?? rec.key ?? "").toLowerCase();
              const val = rec.value ?? rec.secret ?? rec.token;
              if (
                typeof val === "string" &&
                val.trim() &&
                (!name || name.includes("service") || name.includes("secret"))
              ) {
                return val.trim();
              }
            }
          }
        }
      } catch {
        // Fall through to single-key env vars if JSON is malformed.
      }
    } else {
      return secretKeysRaw;
    }
  }

  for (const envName of ["SUPABASE_SECRET_KEY", "SUPABASE_SERVICE_ROLE_KEY"]) {
    const val = (getEnv(envName) ?? "").trim();
    if (val) return val;
  }

  return null;
}

export function validateApiKeyHeader(
  rawHeader: string | null,
): { ok: true; apiKey: string } | { ok: false; status: 401; error: string } {
  const apiKey = (rawHeader ?? "").trim();
  if (!apiKey) {
    return { ok: false, status: 401, error: "Missing x-api-key header." };
  }
  if (apiKey.length > 100) {
    return { ok: false, status: 401, error: "Invalid API key." };
  }
  if (apiKey.startsWith("vfai_test_")) {
    return {
      ok: false,
      status: 401,
      error: "Sandbox API keys are retired. Sign in and use a live API key.",
    };
  }
  if (!apiKey.startsWith("vfai_live_")) {
    return { ok: false, status: 401, error: "Invalid API key." };
  }
  return { ok: true, apiKey };
}

export async function sha256Hex(value: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

export function validateBridgePayload(
  raw: unknown,
): { ok: true; payload: ValidatedBridgeRequest } | { ok: false; status: 400; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, status: 400, error: "Request body must be a JSON object." };
  }

  const obj = raw as Record<string, unknown>;
  if ("userId" in obj || "user_id" in obj) {
    return { ok: false, status: 400, error: "Client-supplied user identifiers are not allowed." };
  }

  const action = obj.action;
  if (
    typeof action !== "string" ||
    !(ALLOWED_BRIDGE_ACTIONS as readonly string[]).includes(action)
  ) {
    return { ok: false, status: 400, error: "Unsupported or missing MCP bridge action." };
  }

  const allowedKeys =
    action === "get_receipt" ? new Set(["action", "receipt_id"]) : new Set(["action"]);
  for (const key of Object.keys(obj)) {
    if (!allowedKeys.has(key)) {
      return { ok: false, status: 400, error: `Unexpected field: ${key}` };
    }
  }

  if (action === "get_receipt") {
    const receiptId = obj.receipt_id;
    if (typeof receiptId !== "string" || !UUID_RE.test(receiptId)) {
      return { ok: false, status: 400, error: "Invalid receipt_id UUID." };
    }
    return { ok: true, payload: { action: "get_receipt", receipt_id: receiptId } };
  }

  return { ok: true, payload: { action: action as Exclude<BridgeAction, "get_receipt"> } };
}

export function pickSafeReceipt(raw: unknown): Record<string, unknown> | null {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return null;
  const src = raw as Record<string, unknown>;
  if (typeof src.id !== "string" || typeof src.media_sha256 !== "string") return null;

  const clean: Record<string, unknown> = {};
  for (const field of SAFE_RECEIPT_FIELDS) {
    clean[field] = field in src ? src[field] : null;
  }
  return clean;
}

export function createSlidingWindowLimiter(opts: { maxRequests: number; windowMs: number }) {
  const buckets = new Map<string, number[]>();

  return {
    check(key: string, now = Date.now()): { allowed: boolean; remaining: number } {
      const cutoff = now - opts.windowMs;
      const existing = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);
      if (existing.length >= opts.maxRequests) {
        buckets.set(key, existing);
        return { allowed: false, remaining: 0 };
      }
      existing.push(now);
      buckets.set(key, existing);

      if (buckets.size > 500) {
        for (const [k, list] of buckets.entries()) {
          if (list.every((ts) => ts <= cutoff)) buckets.delete(k);
        }
      }

      return { allowed: true, remaining: Math.max(0, opts.maxRequests - existing.length) };
    },
  };
}
