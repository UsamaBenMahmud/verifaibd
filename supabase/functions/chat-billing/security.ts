export const ALLOWED_CHAT_BILLING_ACTIONS = [
  "claim_welcome",
  "ordinary_question_reserve",
  "ordinary_question_finalize",
  "task_video_reserve",
  "task_video_finalize",
  "task_image_reserve",
  "task_image_finalize",
  "record_image_report",
] as const;

export type ChatBillingAction = (typeof ALLOWED_CHAT_BILLING_ACTIONS)[number];

export type SignedReceiptRecordInput = {
  id: string;
  verdict: "LIKELY_FAKE" | "LIKELY_REAL" | "UNCERTAIN";
  score: number;
  model_version: string;
  created_at: string;
  analyzed_at: string;
  signed_at: string;
  signature: string;
  key_id: string;
  signed_payload: string;
};

export type ValidatedChatBillingRequest =
  | { action: "claim_welcome" }
  | {
      action: "ordinary_question_reserve";
      session_id: string;
      client_message_id: string;
    }
  | {
      action: "ordinary_question_finalize";
      client_message_id: string;
      outcome: "consume" | "refund";
      ref_id?: string;
    }
  | {
      action: "task_video_reserve";
      job_id: string;
      width: number;
      height: number;
      seconds: number;
      bytes: number;
      confirmed_cost: number;
    }
  | {
      action: "task_video_finalize";
      job_id: string;
      outcome: "consume" | "refund";
      receipt_id?: string;
    }
  | {
      action: "task_image_reserve";
      job_id: string;
      width: number;
      height: number;
      bytes: number;
      confirmed_cost: number;
    }
  | {
      action: "task_image_finalize";
      job_id: string;
      outcome: "consume" | "refund";
      receipt_id?: string;
    }
  | {
      action: "record_image_report";
      job_id: string;
      media_sha256: string;
      authenticity_assessment:
        "LIKELY_AI_GENERATED" | "LIKELY_HUMAN_CAPTURED" | "UNCERTAIN" | "INCONCLUSIVE";
      ai_generated_probability: number | null;
      human_probability: number | null;
      confidence: number | null;
      format: "jpeg" | "png" | "webp";
      mime_type: "image/jpeg" | "image/png" | "image/webp";
      width: number;
      height: number;
      bytes: number;
      manipulation_indicators: unknown[];
      model_info: Record<string, unknown>;
      media_deleted_at: string;
      receipt?: SignedReceiptRecordInput | null;
    };

export type PricingRulesLike = {
  video_unit_seconds: number;
  video_multipliers: Record<string, number>;
  video_max_height: number;
  video_surcharge_enabled: boolean;
  video_surcharge_mb: number;
  image_tiers_mp: number[];
  image_tier_credits: number[];
  image_surcharge_enabled: boolean;
  image_surcharge_mb: number;
  max_aspect_ratio: number;
  welcome_credits: number;
};

export const DEFAULT_PRICING_RULES: PricingRulesLike = {
  video_unit_seconds: 10,
  video_multipliers: { "480": 1, "720": 1, "1080": 2 },
  video_max_height: 1080,
  video_surcharge_enabled: false,
  video_surcharge_mb: 15,
  image_tiers_mp: [2, 8],
  image_tier_credits: [1, 2, 3],
  image_surcharge_enabled: false,
  image_surcharge_mb: 5,
  max_aspect_ratio: 4,
  welcome_credits: 10,
};

const DISPOSABLE_DOMAINS = new Set([
  "mailinator.com",
  "guerrillamail.com",
  "10minutemail.com",
  "tempmail.com",
  "yopmail.com",
  "trashmail.com",
  "sharklasers.com",
  "getnada.com",
]);

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MB = 1024 * 1024;
const MAX_VIDEO_BYTES = 25 * MB;
const MAX_VIDEO_SECONDS = 30;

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
            if (typeof entry === "string" && entry.trim()) return entry.trim();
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
        // Fall through to single-key env vars.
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

export function extractBearerJwt(authorizationHeader: string | null): string | null {
  const raw = (authorizationHeader ?? "").trim();
  const match = /^Bearer\s+(.+)$/i.exec(raw);
  const token = match?.[1]?.trim() ?? "";
  return token.length > 0 && token.length <= 4096 ? token : null;
}

export function isDisposableEmail(email: string | null | undefined): boolean {
  const domain = String(email ?? "")
    .split("@")[1]
    ?.trim()
    .toLowerCase();
  return !domain || DISPOSABLE_DOMAINS.has(domain);
}

export function buildBundleIdempotencyKey(
  userId: string,
  bundleIndex: number,
  clientMessageId?: string,
): string {
  return clientMessageId
    ? `chat:bundle:${userId}:${bundleIndex}:${clientMessageId}`
    : `chat:bundle:${userId}:${bundleIndex}`;
}

export function buildVideoIdempotencyKey(userId: string, jobId: string): string {
  return `chat:video:${userId}:${jobId}`;
}

export function buildImageIdempotencyKey(userId: string, jobId: string): string {
  return `chat:image:${userId}:${jobId}`;
}

const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
const SHA256_RE = /^[0-9a-f]{64}$/;

export function quoteImageTaskCredits(
  rules: PricingRulesLike,
  input: { width: number; height: number; bytes: number },
): { ok: true; credits: number; detail: string } | { ok: false; error: string; detail: string } {
  if (!(input.width > 0 && input.height > 0) || input.bytes <= 0) {
    return { ok: false, error: "BAD_MEDIA", detail: "Could not read dimensions" };
  }
  if (input.bytes > MAX_IMAGE_BYTES || input.width > 10000 || input.height > 10000) {
    return {
      ok: false,
      error: "LIMIT_EXCEEDED",
      detail: "Image exceeds 10 MB or 10000px dimension limit.",
    };
  }
  if (
    Math.max(input.width, input.height) / Math.min(input.width, input.height) >
    rules.max_aspect_ratio
  ) {
    return {
      ok: false,
      error: "EXTREME_ASPECT",
      detail: `Aspect ratio over ${rules.max_aspect_ratio}:1 is not supported`,
    };
  }

  const mp = (input.width * input.height) / 1_000_000;
  let i = 0;
  while (i < rules.image_tiers_mp.length && mp > rules.image_tiers_mp[i]) i++;
  const base = rules.image_tier_credits[Math.min(i, rules.image_tier_credits.length - 1)] ?? 1;
  const sur = rules.image_surcharge_enabled && input.bytes > rules.image_surcharge_mb * MB ? 1 : 0;
  return {
    ok: true,
    credits: base + sur,
    detail: `${mp.toFixed(1)} MP${sur ? " + 1" : ""}`,
  };
}

export function quoteVideoTaskCredits(
  rules: PricingRulesLike,
  input: { width: number; height: number; seconds: number; bytes: number },
): { ok: true; credits: number; detail: string } | { ok: false; error: string; detail: string } {
  if (!(input.width > 0 && input.height > 0)) {
    return { ok: false, error: "BAD_MEDIA", detail: "Could not read dimensions" };
  }
  if (input.seconds > MAX_VIDEO_SECONDS || input.bytes > MAX_VIDEO_BYTES) {
    return {
      ok: false,
      error: "LIMIT_EXCEEDED",
      detail: "Video exceeds 25 MB or 30 seconds limit.",
    };
  }
  if (
    Math.max(input.width, input.height) / Math.min(input.width, input.height) >
    rules.max_aspect_ratio
  ) {
    return {
      ok: false,
      error: "EXTREME_ASPECT",
      detail: `Aspect ratio over ${rules.max_aspect_ratio}:1 is not supported`,
    };
  }

  const shorter = Math.min(input.width, input.height);
  const tiers = Object.keys(rules.video_multipliers)
    .map(Number)
    .sort((a, b) => a - b);
  let mult: number | null = null;
  for (const t of tiers) {
    if (shorter <= t && t <= rules.video_max_height) {
      mult = rules.video_multipliers[String(t)];
      break;
    }
  }
  if (mult === null) {
    return {
      ok: false,
      error: "UNSUPPORTED_RESOLUTION",
      detail: `Videos above ${rules.video_max_height}p are not supported yet`,
    };
  }

  const units = Math.max(1, Math.ceil(Math.max(0, input.seconds) / rules.video_unit_seconds));
  const sur = rules.video_surcharge_enabled && input.bytes > rules.video_surcharge_mb * MB ? 1 : 0;
  return {
    ok: true,
    credits: units * mult + sur,
    detail: `${units} × ${mult}${sur ? " + 1" : ""}`,
  };
}

export function validateChatBillingPayload(
  raw: unknown,
): { ok: true; payload: ValidatedChatBillingRequest } | { ok: false; status: 400; error: string } {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return { ok: false, status: 400, error: "Request body must be a JSON object." };
  }

  const obj = raw as Record<string, unknown>;
  if ("userId" in obj || "user_id" in obj) {
    return { ok: false, status: 400, error: "Client-supplied user identifiers are forbidden." };
  }

  const action = obj.action;
  if (
    typeof action !== "string" ||
    !(ALLOWED_CHAT_BILLING_ACTIONS as readonly string[]).includes(action)
  ) {
    return { ok: false, status: 400, error: "Unsupported chat billing action." };
  }

  const checkAllowedKeys = (allowed: string[]) => {
    const set = new Set(allowed);
    for (const k of Object.keys(obj)) {
      if (!set.has(k)) return `Unexpected field: ${k}`;
    }
    return null;
  };

  if (action === "claim_welcome") {
    const extra = checkAllowedKeys(["action"]);
    return extra ? { ok: false, status: 400, error: extra } : { ok: true, payload: { action } };
  }

  if (action === "ordinary_question_reserve") {
    const extra = checkAllowedKeys(["action", "session_id", "client_message_id"]);
    if (extra) return { ok: false, status: 400, error: extra };
    if (typeof obj.session_id !== "string" || !UUID_RE.test(obj.session_id)) {
      return { ok: false, status: 400, error: "Invalid session_id UUID." };
    }
    if (typeof obj.client_message_id !== "string" || !UUID_RE.test(obj.client_message_id)) {
      return { ok: false, status: 400, error: "Invalid client_message_id UUID." };
    }
    return {
      ok: true,
      payload: {
        action,
        session_id: obj.session_id,
        client_message_id: obj.client_message_id,
      },
    };
  }

  if (action === "ordinary_question_finalize") {
    const extra = checkAllowedKeys(["action", "client_message_id", "outcome", "ref_id"]);
    if (extra) return { ok: false, status: 400, error: extra };
    if (typeof obj.client_message_id !== "string" || !UUID_RE.test(obj.client_message_id)) {
      return { ok: false, status: 400, error: "Invalid client_message_id UUID." };
    }
    if (obj.outcome !== "consume" && obj.outcome !== "refund") {
      return { ok: false, status: 400, error: "outcome must be 'consume' or 'refund'." };
    }
    if (obj.ref_id !== undefined && (typeof obj.ref_id !== "string" || obj.ref_id.length > 120)) {
      return { ok: false, status: 400, error: "Invalid ref_id." };
    }
    return {
      ok: true,
      payload: {
        action,
        client_message_id: obj.client_message_id,
        outcome: obj.outcome,
        ...(typeof obj.ref_id === "string" ? { ref_id: obj.ref_id } : {}),
      },
    };
  }

  if (action === "task_video_reserve") {
    const extra = checkAllowedKeys([
      "action",
      "job_id",
      "width",
      "height",
      "seconds",
      "bytes",
      "confirmed_cost",
    ]);
    if (extra) return { ok: false, status: 400, error: extra };
    if (typeof obj.job_id !== "string" || !UUID_RE.test(obj.job_id)) {
      return { ok: false, status: 400, error: "Invalid job_id UUID." };
    }
    for (const numField of ["width", "height", "seconds", "bytes", "confirmed_cost"] as const) {
      const val = obj[numField];
      if (typeof val !== "number" || !Number.isFinite(val)) {
        return { ok: false, status: 400, error: `Invalid numeric field: ${numField}` };
      }
    }
    const width = Math.round(obj.width as number);
    const height = Math.round(obj.height as number);
    const bytes = Math.round(obj.bytes as number);
    const seconds = obj.seconds as number;
    const confirmedCost = Math.floor(obj.confirmed_cost as number);
    if (width < 1 || height < 1 || seconds <= 0 || bytes < 1 || confirmedCost < 0) {
      return { ok: false, status: 400, error: "Video dimensions/cost must be positive." };
    }
    return {
      ok: true,
      payload: {
        action,
        job_id: obj.job_id,
        width,
        height,
        seconds,
        bytes,
        confirmed_cost: confirmedCost,
      },
    };
  }

  if (action === "task_video_finalize" || action === "task_image_finalize") {
    const extra = checkAllowedKeys(["action", "job_id", "outcome", "receipt_id"]);
    if (extra) return { ok: false, status: 400, error: extra };
    if (typeof obj.job_id !== "string" || !UUID_RE.test(obj.job_id)) {
      return { ok: false, status: 400, error: "Invalid job_id UUID." };
    }
    if (obj.outcome !== "consume" && obj.outcome !== "refund") {
      return { ok: false, status: 400, error: "outcome must be 'consume' or 'refund'." };
    }
    if (
      obj.receipt_id !== undefined &&
      (typeof obj.receipt_id !== "string" || !UUID_RE.test(obj.receipt_id))
    ) {
      return { ok: false, status: 400, error: "Invalid receipt_id UUID." };
    }
    return {
      ok: true,
      payload: {
        action,
        job_id: obj.job_id,
        outcome: obj.outcome,
        ...(typeof obj.receipt_id === "string" ? { receipt_id: obj.receipt_id } : {}),
      },
    };
  }

  if (action === "task_image_reserve") {
    const extra = checkAllowedKeys([
      "action",
      "job_id",
      "width",
      "height",
      "bytes",
      "confirmed_cost",
    ]);
    if (extra) return { ok: false, status: 400, error: extra };
    if (typeof obj.job_id !== "string" || !UUID_RE.test(obj.job_id)) {
      return { ok: false, status: 400, error: "Invalid job_id UUID." };
    }
    for (const numField of ["width", "height", "bytes", "confirmed_cost"] as const) {
      const val = obj[numField];
      if (typeof val !== "number" || !Number.isFinite(val)) {
        return { ok: false, status: 400, error: `Invalid numeric field: ${numField}` };
      }
    }
    const width = Math.round(obj.width as number);
    const height = Math.round(obj.height as number);
    const bytes = Math.round(obj.bytes as number);
    const confirmedCost = Math.floor(obj.confirmed_cost as number);
    if (width < 32 || height < 32 || bytes < 1 || confirmedCost < 0) {
      return { ok: false, status: 400, error: "Image dimensions/cost out of bounds." };
    }
    return {
      ok: true,
      payload: {
        action,
        job_id: obj.job_id,
        width,
        height,
        bytes,
        confirmed_cost: confirmedCost,
      },
    };
  }

  // action === "record_image_report"
  const extra = checkAllowedKeys([
    "action",
    "job_id",
    "media_sha256",
    "authenticity_assessment",
    "ai_generated_probability",
    "human_probability",
    "confidence",
    "format",
    "mime_type",
    "width",
    "height",
    "bytes",
    "manipulation_indicators",
    "model_info",
    "media_deleted_at",
    "receipt",
  ]);
  if (extra) return { ok: false, status: 400, error: extra };
  if (typeof obj.job_id !== "string" || !UUID_RE.test(obj.job_id)) {
    return { ok: false, status: 400, error: "Invalid job_id UUID." };
  }
  if (typeof obj.media_sha256 !== "string" || !SHA256_RE.test(obj.media_sha256)) {
    return { ok: false, status: 400, error: "Invalid media_sha256 digest." };
  }
  const allowedAssessments = new Set([
    "LIKELY_AI_GENERATED",
    "LIKELY_HUMAN_CAPTURED",
    "UNCERTAIN",
    "INCONCLUSIVE",
  ]);
  if (
    typeof obj.authenticity_assessment !== "string" ||
    !allowedAssessments.has(obj.authenticity_assessment)
  ) {
    return { ok: false, status: 400, error: "Invalid authenticity_assessment." };
  }
  const validateProb = (v: unknown) =>
    v === null || (typeof v === "number" && Number.isFinite(v) && v >= 0 && v <= 1);
  if (
    !validateProb(obj.ai_generated_probability) ||
    !validateProb(obj.human_probability) ||
    !validateProb(obj.confidence)
  ) {
    return { ok: false, status: 400, error: "Probability fields must be null or 0..1." };
  }
  if (obj.format !== "jpeg" && obj.format !== "png" && obj.format !== "webp") {
    return { ok: false, status: 400, error: "Unsupported format." };
  }
  if (
    obj.mime_type !== "image/jpeg" &&
    obj.mime_type !== "image/png" &&
    obj.mime_type !== "image/webp"
  ) {
    return { ok: false, status: 400, error: "Unsupported mime_type." };
  }
  const width = Math.round(Number(obj.width));
  const height = Math.round(Number(obj.height));
  const bytes = Math.round(Number(obj.bytes));
  if (
    !Number.isFinite(width) ||
    !Number.isFinite(height) ||
    !Number.isFinite(bytes) ||
    width < 32 ||
    width > 10000 ||
    height < 32 ||
    height > 10000 ||
    bytes < 1 ||
    bytes > MAX_IMAGE_BYTES
  ) {
    return { ok: false, status: 400, error: "Invalid image dimensions or byte size." };
  }
  if (!Array.isArray(obj.manipulation_indicators) || obj.manipulation_indicators.length > 20) {
    return { ok: false, status: 400, error: "Invalid manipulation_indicators." };
  }
  if (!obj.model_info || typeof obj.model_info !== "object" || Array.isArray(obj.model_info)) {
    return { ok: false, status: 400, error: "Invalid model_info." };
  }
  if (typeof obj.media_deleted_at !== "string" || Number.isNaN(Date.parse(obj.media_deleted_at))) {
    return { ok: false, status: 400, error: "Invalid media_deleted_at timestamp." };
  }
  const serializedMeta = `${JSON.stringify(obj.manipulation_indicators)}${JSON.stringify(obj.model_info)}`;
  if (serializedMeta.length > 16384 || serializedMeta.toLowerCase().includes("data:image/")) {
    return { ok: false, status: 400, error: "Raw image bytes/data URLs are forbidden in reports." };
  }

  let validatedReceipt: SignedReceiptRecordInput | null | undefined = undefined;
  if (obj.receipt !== undefined && obj.receipt !== null) {
    if (typeof obj.receipt !== "object" || Array.isArray(obj.receipt)) {
      return { ok: false, status: 400, error: "Invalid receipt object." };
    }
    const r = obj.receipt as Record<string, unknown>;
    if (
      typeof r.id !== "string" ||
      !UUID_RE.test(r.id) ||
      (r.verdict !== "LIKELY_FAKE" && r.verdict !== "LIKELY_REAL" && r.verdict !== "UNCERTAIN") ||
      typeof r.score !== "number" ||
      !Number.isFinite(r.score) ||
      r.score < 0 ||
      r.score > 1 ||
      typeof r.model_version !== "string" ||
      typeof r.created_at !== "string" ||
      typeof r.analyzed_at !== "string" ||
      typeof r.signed_at !== "string" ||
      typeof r.signature !== "string" ||
      typeof r.key_id !== "string" ||
      typeof r.signed_payload !== "string" ||
      r.signed_payload.length > 2048
    ) {
      return { ok: false, status: 400, error: "Invalid signed receipt fields." };
    }
    validatedReceipt = {
      id: r.id,
      verdict: r.verdict,
      score: r.score,
      model_version: r.model_version.slice(0, 160),
      created_at: r.created_at,
      analyzed_at: r.analyzed_at,
      signed_at: r.signed_at,
      signature: r.signature.slice(0, 256),
      key_id: r.key_id.slice(0, 80),
      signed_payload: r.signed_payload,
    };
  }

  return {
    ok: true,
    payload: {
      action: "record_image_report",
      job_id: obj.job_id,
      media_sha256: obj.media_sha256,
      authenticity_assessment: obj.authenticity_assessment as ValidatedChatBillingRequest & {
        action: "record_image_report";
      } extends infer T
        ? T extends { authenticity_assessment: infer A }
          ? A
          : never
        : never,
      ai_generated_probability: obj.ai_generated_probability as number | null,
      human_probability: obj.human_probability as number | null,
      confidence: obj.confidence as number | null,
      format: obj.format,
      mime_type: obj.mime_type,
      width,
      height,
      bytes,
      manipulation_indicators: obj.manipulation_indicators,
      model_info: obj.model_info as Record<string, unknown>,
      media_deleted_at: obj.media_deleted_at,
      ...(validatedReceipt !== undefined ? { receipt: validatedReceipt } : {}),
    },
  };
}
