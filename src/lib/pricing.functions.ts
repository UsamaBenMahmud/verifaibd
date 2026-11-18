import { createServerFn } from "@tanstack/react-start";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

/** Public: pricing rules are not secret and power the pre-upload estimate. */
export const getPricingRules = createServerFn({ method: "GET" }).handler(async () => {
  const { getPricing } = await import("@/lib/pricing.server");
  return getPricing();
});

export const getWallet = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data } = await supabaseAdmin.rpc("credit_balance", { _user: context.userId });
    return { balance: Math.max(0, (data as number) ?? 0) };
  });
