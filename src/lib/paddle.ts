import { resolvePaddlePrice } from "@/lib/billing.functions";
const clientToken = import.meta.env.VITE_PAYMENTS_CLIENT_TOKEN as string | undefined;
declare global { interface Window { Paddle: any } }
export function getPaddleEnvironment(): "sandbox" | "live" { return clientToken?.startsWith("test_") ? "sandbox" : "live"; }
let ready: Promise<void> | null = null;
export function initializePaddle() {
  if (ready) return ready;
  if (!clientToken) return Promise.reject(new Error("Payments are not configured"));
  ready = new Promise<void>((resolve, reject) => {
    const s = document.createElement("script");
    s.src = "https://cdn.paddle.com/paddle/v2/paddle.js";
    s.onload = () => { window.Paddle.Environment.set(getPaddleEnvironment() === "sandbox" ? "sandbox" : "production"); window.Paddle.Initialize({ token: clientToken }); resolve(); };
    s.onerror = () => { ready = null; reject(new Error("Could not load checkout")); };
    document.head.appendChild(s);
  });
  return ready;
}
export async function openCheckout(o: { priceId: string; quantity?: number; email?: string; userId: string; teamId?: string }) {
  await initializePaddle();
  const id = await resolvePaddlePrice({ data: { priceId: o.priceId, environment: getPaddleEnvironment() } });
  window.Paddle.Checkout.open({
    items: [{ priceId: id, quantity: o.quantity ?? 1 }],
    customer: o.email ? { email: o.email } : undefined,
    customData: { userId: o.userId, ...(o.teamId ? { teamId: o.teamId } : {}) },
    settings: { displayMode: "overlay", successUrl: `${window.location.origin}/account?checkout=success`, allowLogout: false, variant: "one-page" },
  });
}
