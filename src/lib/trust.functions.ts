import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

export const CONSENT_PURPOSE = "Deepfake detection of one uploaded media file";
export const CONSENT_RETENTION =
  "Media is deleted right after analysis. Only the SHA-256 hash, verdict, score, model version and timestamps are kept. No face database is built.";

export const recordConsent = createServerFn({ method: "POST" })
  .inputValidator((d: { language: string }) => z.object({ language: z.enum(["en", "bn"]) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: row, error } = await supabaseAdmin
      .from("consent_records")
      .insert({ purpose: CONSENT_PURPOSE, retention_text: CONSENT_RETENTION, language: data.language })
      .select("id,created_at")
      .single();
    if (error) throw new Error("Could not record consent");
    return row;
  });

export const getReceipt = createServerFn({ method: "GET" })
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r } = await supabaseAdmin
      .from("verification_receipts")
      .select("id,media_sha256,verdict,score,model_version,created_at,signature,key_id,signed_payload,consent_at,analyzed_at,media_deleted_at,signed_at,source,report")
      .eq("id", data.id)
      .maybeSingle();
    return r ?? null;
  });

export const deleteReceipt = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; token: string }) => z.object({ id: z.string().uuid(), token: z.string().min(10).max(100) }).parse(d))
  .handler(async ({ data }) => {
    const { sha256Hex } = await import("./receiptCrypto");
    const hash = await sha256Hex(new TextEncoder().encode(data.token));
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: rows, error } = await supabaseAdmin
      .from("verification_receipts")
      .delete()
      .eq("id", data.id)
      .eq("delete_token_hash", hash)
      .select("id");
    if (error || !rows?.length) throw new Error("Receipt not found or token invalid");
    return { deleted: true };
  });

// ---- Developer console (signed-in only) ----
export const listApiKeys = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { data } = await context.supabase
      .from("api_keys")
      .select("id,name,key_prefix,created_at,revoked_at")
      .order("created_at", { ascending: false });
    return data ?? [];
  });

export const createApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { name: string }) => z.object({ name: z.string().trim().min(1).max(60) }).parse(d))
  .handler(async ({ data, context }) => {
    const { sha256Hex, b64url } = await import("./receiptCrypto");
    const raw = `vfai_live_${b64url(crypto.getRandomValues(new Uint8Array(24)))}`;
    const hash = await sha256Hex(new TextEncoder().encode(raw));
    const { error } = await context.supabase
      .from("api_keys")
      .insert({ user_id: context.userId, name: data.name, key_prefix: raw.slice(0, 14), key_hash: hash });
    if (error) throw new Error("Could not create key");
    return { key: raw };
  });

export const revokeApiKey = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string }) => z.object({ id: z.string().uuid() }).parse(d))
  .handler(async ({ data, context }) => {
    const { error } = await context.supabase
      .from("api_keys")
      .update({ revoked_at: new Date().toISOString() })
      .eq("id", data.id);
    if (error) throw new Error("Could not revoke key");
    return { ok: true };
  });

export const submitFeedback = createServerFn({ method: "POST" })
  .inputValidator((d: { id: string; answer: string }) =>
    z.object({ id: z.string().uuid(), answer: z.enum(["yes", "no", "not_sure"]) }).parse(d))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: r } = await supabaseAdmin.from("verification_receipts").select("id").eq("id", data.id).maybeSingle();
    if (!r) throw new Error("Report not found");
    const { error } = await supabaseAdmin.from("report_feedback").insert({ receipt_id: data.id, answer: data.answer });
    if (error) throw new Error("Could not save feedback");
    return { ok: true };
  });
