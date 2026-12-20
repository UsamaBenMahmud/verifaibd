import type { Report } from "@/lib/report";

export type McpAuthContext = {
  userId: string;
  authType: "supabase_jwt" | "api_key";
  apiKeyId?: string | null;
};

export type McpModelStatus = {
  status: "online" | "waking" | "offline";
  model: string;
  space_url: string;
  checked_at: string;
};

export type McpCreditBreakdownItem = {
  source: string;
  remaining: number;
  next_expiry: string | null;
};

export type McpCreditBalance = {
  unlimited: boolean;
  balance: number;
  breakdown: McpCreditBreakdownItem[];
};

export type McpVideoQuoteInput = {
  width: number;
  height: number;
  seconds: number;
  bytes?: number;
};

export type McpQuoteResult =
  | {
      ok: true;
      credits: number;
      detail: string;
      limits: { max_bytes: number; max_seconds: number };
      current_balance: number;
      unlimited: boolean;
      sufficient_credits: boolean;
    }
  | {
      ok: false;
      error: string;
      detail: string;
      limits: { max_bytes: number; max_seconds: number };
    };

export type McpReceiptRecord = {
  id: string;
  media_sha256: string;
  verdict: string;
  score: number;
  model_version: string;
  created_at: string;
  analyzed_at: string | null;
  media_deleted_at: string | null;
  signed_at: string | null;
  source: string | null;
  report: Report | Record<string, unknown> | null;
  signature: string;
  key_id: string;
  signed_payload: string;
};

export interface VerifAiMcpDeps {
  checkModelStatus: () => Promise<McpModelStatus>;
  getCreditBalance: (userId: string) => Promise<McpCreditBalance>;
  quoteVideoAnalysis: (userId: string, input: McpVideoQuoteInput) => Promise<McpQuoteResult>;
  getVerificationReceipt: (userId: string, receiptId: string) => Promise<McpReceiptRecord | null>;
}
