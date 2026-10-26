// POST /api/sandbox-key — issues a short-lived per-visitor sandbox key (shown once, stored hashed).
import { createFileRoute } from "@tanstack/react-router";
import { SANDBOX_KEY_TTL_MINUTES, SANDBOX_KEYS_PER_HOUR } from "@/lib/apiLimits";

const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" } });

export const Route = createFileRoute("/api/sandbox-key")({
  staticData: { sitemap: false },
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { sha256Hex, b64url } = await import("@/lib/receiptCrypto");
        const ip = request.headers.get("cf-connecting-ip") ?? request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "unknown";
        const clientHash = await sha256Hex(new TextEncoder().encode(`${process.env.RECEIPT_SIGNING_SEED ?? ""}|sbx|${ip}`));
        const since = new Date(Date.now() - 3600_000).toISOString();
        const { count } = await supabaseAdmin.from("sandbox_keys").select("id", { count: "exact", head: true }).eq("client_hash", clientHash).gte("created_at", since);
        if ((count ?? 0) >= SANDBOX_KEYS_PER_HOUR) return json({ error: `Limit reached: ${SANDBOX_KEYS_PER_HOUR} sandbox keys per hour.` }, 429);
        const raw = `vfai_test_${b64url(crypto.getRandomValues(new Uint8Array(18)))}`;
        const expires = new Date(Date.now() + SANDBOX_KEY_TTL_MINUTES * 60_000).toISOString();
        const { error } = await supabaseAdmin.from("sandbox_keys").insert({ key_hash: await sha256Hex(new TextEncoder().encode(raw)), client_hash: clientHash, expires_at: expires });
        if (error) return json({ error: "Could not create sandbox key" }, 500);
        return json({ key: raw, expires_at: expires });
      },
    },
  },
});
