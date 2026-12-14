import {
  DEFAULT_PRICING,
  quote,
  type MediaInfo,
  type PricingRules,
  type Quote,
} from "@/lib/pricingEngine";
import type { ChatCreditPreviewSnapshot } from "./types";

export const ORDINARY_MESSAGE_BUNDLE_SIZE = 10;
export const ORDINARY_MESSAGE_BUNDLE_CREDITS = 2;

export const CHAT_PRICING_POLICY = {
  mode: "demo_preview" as const,
  ordinaryBundleSize: ORDINARY_MESSAGE_BUNDLE_SIZE,
  ordinaryBundleCredits: ORDINARY_MESSAGE_BUNDLE_CREDITS,
  realDeductionsEnabled: false,
} as const;

/**
 * Future database integration contract for connecting `/chat` to Lovable Cloud
 * `withCredits` / `credit_ledger` once authentication is configured.
 */
export interface ChatCreditLedgerAdapter {
  readonly mode: "demo_preview" | "live_ledger";
  readonly realDeductionsEnabled: boolean;
  summarizeSession: (input: {
    ordinaryMessages: number;
    taskCredits: number;
  }) => ChatCreditPreviewSnapshot;
  quoteTask: (
    media: MediaInfo,
    rules?: PricingRules,
  ) => Quote & { mode: "demo_preview"; real_credits_deducted: 0 };
  /** Reserved for future DB-backed ordinary message bundle metering (no-op in demo mode). */
  recordOrdinaryMessage?: (input: {
    userId: string;
    messageNumber: number;
  }) => Promise<{ chargedCredits: number }>;
}

/**
 * Estimates credits for ordinary conversational messages using the rule:
 * 2 credits per 10 ordinary messages (ceiling per 10-message block).
 * Returns 0 real deductions until database authentication is connected.
 */
export function estimateOrdinaryMessageCredits(ordinaryMessages: number): {
  ordinaryMessages: number;
  bundlesUsed: number;
  credits: number;
  remainingInCurrentBundle: number;
} {
  const safeCount = Math.max(
    0,
    Math.floor(Number.isFinite(ordinaryMessages) ? ordinaryMessages : 0),
  );
  if (safeCount === 0) {
    return {
      ordinaryMessages: 0,
      bundlesUsed: 0,
      credits: 0,
      remainingInCurrentBundle: ORDINARY_MESSAGE_BUNDLE_SIZE,
    };
  }
  const bundlesUsed = Math.ceil(safeCount / ORDINARY_MESSAGE_BUNDLE_SIZE);
  const mod = safeCount % ORDINARY_MESSAGE_BUNDLE_SIZE;
  return {
    ordinaryMessages: safeCount,
    bundlesUsed,
    credits: bundlesUsed * ORDINARY_MESSAGE_BUNDLE_CREDITS,
    remainingInCurrentBundle: mod === 0 ? 0 : ORDINARY_MESSAGE_BUNDLE_SIZE - mod,
  };
}

/**
 * Estimates task-based credits using the website's single source of truth
 * in `pricingEngine.ts` (`quote`).
 */
export function estimateChatTaskCredits(
  media: MediaInfo,
  rules: PricingRules = DEFAULT_PRICING,
): Quote & { mode: "demo_preview"; real_credits_deducted: 0 } {
  const result = quote(rules, media);
  return {
    ...result,
    mode: "demo_preview",
    real_credits_deducted: 0,
  };
}

export function summarizeSessionCredits(input: {
  ordinaryMessages: number;
  taskCredits: number;
}): ChatCreditPreviewSnapshot {
  const msgEst = estimateOrdinaryMessageCredits(input.ordinaryMessages);
  const safeTaskCredits = Math.max(
    0,
    Math.floor(Number.isFinite(input.taskCredits) ? input.taskCredits : 0),
  );

  return {
    mode: "demo_preview",
    realCreditsDeducted: 0,
    bundleSize: ORDINARY_MESSAGE_BUNDLE_SIZE,
    bundleCost: ORDINARY_MESSAGE_BUNDLE_CREDITS,
    ordinaryMessages: msgEst.ordinaryMessages,
    ordinaryMessageCredits: msgEst.credits,
    remainingInCurrentBundle: msgEst.remainingInCurrentBundle,
    taskCredits: safeTaskCredits,
    totalPreviewCredits: msgEst.credits + safeTaskCredits,
  };
}

/** Default local/demo credit adapter: zero real database writes or deductions. */
export const demoCreditLedgerAdapter: ChatCreditLedgerAdapter = {
  mode: "demo_preview",
  realDeductionsEnabled: false,
  summarizeSession: summarizeSessionCredits,
  quoteTask: estimateChatTaskCredits,
  recordOrdinaryMessage: async () => ({ chargedCredits: 0 }),
};
