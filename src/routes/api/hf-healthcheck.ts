// GET /api/hf-healthcheck — verifies the configured HF_API_TOKEN without
// touching any user file. Returns a small JSON status payload that the UI
// (Detect page button + admin status page) can render. Never echoes the token.
import { createFileRoute } from "@tanstack/react-router";

const CORS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
} as const;

const HF_MODEL = "aahsann/4-teachers-fuse-deepfake-detector";
const HF_URL = `https://router.huggingface.co/hf-inference/models/${HF_MODEL}`;

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { "Content-Type": "application/json", ...CORS },
  });
}

function cleanedToken(raw: string) {
  return raw
    .trim()
    .replace(/^Authorization:\s*/i, "")
    .replace(/^Bearer\s+/i, "")
    .trim();
}

function tokenShapeValid(raw: string) {
  return /^hf_[A-Za-z0-9_\-]+$/.test(cleanedToken(raw));
}

function tokenHint(raw: string) {
  const t = cleanedToken(raw);
  if (!t) return "empty";
  if (/^https?:\/\//i.test(t)) return "looks like a URL, not a token";
  if (!t.startsWith("hf_")) return "missing hf_ prefix";
  if (t.length < 20) return "too short";
  return "invalid format";
}

export const Route = createFileRoute("/api/hf-healthcheck")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: CORS }),

      GET: async () => {
        const raw = process.env.HF_API_TOKEN ?? "";
        if (!raw) {
          return json({
            ok: false,
            status: "missing",
            code: 500,
            message: "HF_API_TOKEN is not configured.",
            fix: "Add HF_API_TOKEN in Lovable Cloud → Secrets. Use a Hugging Face Access Token that starts with hf_.",
          }, 500);
        }
        if (!tokenShapeValid(raw)) {
          return json({
            ok: false,
            status: "invalid_shape",
            code: 401,
            message: `HF_API_TOKEN is malformed (${tokenHint(raw)}).`,
            fix: "Replace HF_API_TOKEN with a real Hugging Face Access Token from huggingface.co → Settings → Access Tokens. It must start with hf_ and contain no URL, no 'Bearer', no whitespace.",
          }, 401);
        }

        const token = cleanedToken(raw);
        try {
          const whoRes = await fetch("https://huggingface.co/api/whoami-v2", {
            method: "GET",
            headers: { Authorization: `Bearer ${token}`, Accept: "application/json" },
          });

          if (whoRes.status === 401 || whoRes.status === 403) {
            return json({
              ok: false,
              status: "unauthorized",
              code: 401,
              message: "Hugging Face rejected the token (401/403).",
              fix: "Rotate HF_API_TOKEN: go to huggingface.co → Settings → Access Tokens → New token (role: Read, with 'Make calls to Inference Providers' enabled), then update the HF_API_TOKEN secret with the new hf_… value.",
            }, 401);
          }

          if (!whoRes.ok) {
            return json({
              ok: false,
              status: "hf_unavailable",
              code: 503,
              message: `Hugging Face whoami returned ${whoRes.status}.`,
              fix: "Hugging Face is temporarily unreachable. Try again shortly.",
            }, 503);
          }

          const who = (await whoRes.json().catch(() => ({}))) as {
            name?: string;
            type?: string;
            auth?: { accessToken?: { role?: string; displayName?: string } };
          };

          let modelReachable = true;
          let inferenceReady = true;
          let inferenceMessage = "Inference endpoint accepted the token.";
          try {
            const r = await fetch(`https://huggingface.co/api/models/${HF_MODEL}`, {
              headers: { Authorization: `Bearer ${token}` },
            });
            modelReachable = r.ok;
          } catch {
            modelReachable = false;
          }

          try {
            const probe = await fetch(HF_URL, {
              method: "POST",
              headers: {
                Authorization: `Bearer ${token}`,
                "Content-Type": "image/jpeg",
                Accept: "application/json",
              },
              body: new Uint8Array([255, 216, 255, 217]),
            });
            const probeBody = await probe.text().catch(() => "");
            if (probe.status === 401 || probe.status === 403) {
              return json({
                ok: false,
                status: "unauthorized",
                code: 401,
                message: "Hugging Face accepted whoami but rejected inference calls for HF_API_TOKEN.",
                fix: "Rotate HF_API_TOKEN with a token that has 'Make calls to Inference Providers' enabled, then retry.",
              }, 401);
            }
            if (probe.status === 400 && /not supported by provider|unsupported|provider/i.test(probeBody)) {
              inferenceReady = false;
              inferenceMessage = "The configured model is not supported by the current Hugging Face inference provider.";
            } else if (probe.status >= 500) {
              inferenceReady = false;
              inferenceMessage = `Hugging Face inference endpoint returned ${probe.status}.`;
            }
          } catch (err) {
            inferenceReady = false;
            inferenceMessage = `Could not reach the inference endpoint: ${err instanceof Error ? err.message : String(err)}`;
          }

          if (!inferenceReady) {
            return json({
              ok: false,
              status: "inference_unavailable",
              code: 503,
              message: inferenceMessage,
              fix: "HF_API_TOKEN is valid, but /api/analyze-image cannot run this model through the current provider. Use a Hugging Face model/endpoint that supports image-classification inference or update the route to call the correct Space/API for this model.",
              user: who.name ?? null,
              tokenRole: who.auth?.accessToken?.role ?? null,
              tokenName: who.auth?.accessToken?.displayName ?? null,
              model: HF_MODEL,
              modelReachable,
              inferenceReady,
              checkedAt: new Date().toISOString(),
            }, 503);
          }

          return json({
            ok: true,
            status: "valid",
            code: 200,
            message: `Hugging Face authenticated as ${who.name ?? "user"}.`,
            user: who.name ?? null,
            tokenRole: who.auth?.accessToken?.role ?? null,
            tokenName: who.auth?.accessToken?.displayName ?? null,
            model: HF_MODEL,
            modelReachable,
            inferenceReady,
            checkedAt: new Date().toISOString(),
          });
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          return json({
            ok: false,
            status: "network_error",
            code: 503,
            message: `Could not reach Hugging Face: ${message}`,
            fix: "Network error reaching huggingface.co. Try again in a moment.",
          }, 503);
        }
      },
    },
  },
});
