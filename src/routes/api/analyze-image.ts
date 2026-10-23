// POST /api/analyze-image — public demo endpoint.
// Process-and-delete: the uploaded video is hashed, sent to the model, and
// dropped from memory; only a signed receipt (hash + verdict) is stored.
import { createFileRoute } from "@tanstack/react-router";
import { runVerification } from "@/lib/receipts.server";

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
}

const UUID = /^[0-9a-f-]{36}$/i;

export const Route = createFileRoute("/api/analyze-image")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        try {
          const form = await request.formData();
          const original = form.get("original") ?? form.get("file");
          if (!(original instanceof File)) return json({ error: "No file provided" }, 400);
          if (original.size > 50 * 1024 * 1024) return json({ error: "Max 50MB" }, 400);
          const consentId = String(form.get("consent_id") ?? "");
          if (!UUID.test(consentId)) return json({ error: "Consent is required before analysis." }, 400);

          const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
          const { data: consent } = await supabaseAdmin.from("consent_records").select("id,created_at").eq("id", consentId).maybeSingle();
          if (!consent) return json({ error: "Consent record not found." }, 400);

          const out = await runVerification({
            file: original,
            consentId: consent.id,
            consentAt: consent.created_at,
            source: "web",
            withExplanation: true,
          });
          return json(out.analysis);
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          console.error("[analyze-image]", err);
          if (message.startsWith("HF_LOADING:")) return json({ error: "The model is waking up — please wait ~60s and try again." }, 503);
          if (message.startsWith("HF_UNAVAILABLE:")) return json({ error: message.replace("HF_UNAVAILABLE:", "") || "Model temporarily unavailable." }, 503);
          if (message.startsWith("HF_AUTH:")) return json({ error: "The model is temporarily unavailable." }, 401);
          return json({ error: "Analysis failed. Please try again." }, 502);
        }
      },
    },
  },
});
