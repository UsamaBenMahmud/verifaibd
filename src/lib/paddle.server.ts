import { Environment, Paddle, EventName } from "@paddle/paddle-node-sdk";
const getEnv = (key: string): string => { const v = process.env[key]; if (!v) throw new Error(`${key} is not configured`); return v; };
export { EventName };
export type PaddleEnv = "sandbox" | "live";
const GATEWAY_BASE_URL = "https://connector-gateway.lovable.dev/paddle";
export function getConnectionApiKey(env: PaddleEnv): string { return env === "sandbox" ? getEnv("PADDLE_SANDBOX_API_KEY") : getEnv("PADDLE_LIVE_API_KEY"); }
export function getPaddleClient(env: PaddleEnv): Paddle {
  const k = getConnectionApiKey(env);
  return new Paddle(k, { environment: GATEWAY_BASE_URL as unknown as Environment, customHeaders: { "X-Connection-Api-Key": k, "Lovable-API-Key": getEnv("LOVABLE_API_KEY") } });
}
export async function gatewayFetch(env: PaddleEnv, path: string, init?: RequestInit): Promise<Response> {
  const k = getConnectionApiKey(env);
  return fetch(`${GATEWAY_BASE_URL}${path}`, { ...init, headers: { "Content-Type": "application/json", "X-Connection-Api-Key": k, "Lovable-API-Key": getEnv("LOVABLE_API_KEY"), ...init?.headers } });
}
export function getWebhookSecret(env: PaddleEnv): string { return env === "sandbox" ? getEnv("PAYMENTS_SANDBOX_WEBHOOK_SECRET") : getEnv("PAYMENTS_LIVE_WEBHOOK_SECRET"); }
export async function verifyWebhook(req: Request, env: PaddleEnv) {
  const signature = req.headers.get("paddle-signature");
  const body = await req.text();
  if (!signature || !body) throw new Error("Missing signature or body");
  return await getPaddleClient(env).webhooks.unmarshal(body, getWebhookSecret(env), signature);
}
