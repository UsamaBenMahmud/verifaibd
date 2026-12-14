import type { Report } from "@/lib/report";

export type ChatLanguage = "en" | "bn" | "banglish";
export type ChatLanguagePreference = "auto" | ChatLanguage;

export type ChatToolCategory =
  "video_detection" | "system_status" | "pricing" | "image_forensics" | "website_ops";

export type ChatToolStatus = "active" | "planned";

export type ChatToolCallRecord = {
  toolId: string;
  category: ChatToolCategory;
  status: ChatToolStatus;
  reason: string;
};

export type ChatVideoVerdict = "LIKELY_FAKE" | "LIKELY_REAL" | "UNCERTAIN";

export type ChatVideoAnalysisPayload = {
  verdict: ChatVideoVerdict;
  trust_score: number;
  fake_probability: number;
  real_probability: number;
  media_sha256: string;
  model_version: string;
  processing_ms: number;
  media_deleted_at: string;
  report: Report;
  summary: {
    en: string;
    bn: string;
    banglish: string;
  };
  credit_preview: {
    mode: "demo_preview";
    estimated_credits: number;
    detail: string;
    real_credits_deducted: 0;
  };
  persisted_to_db: false;
};

export type ChatHistoryItem = {
  role: "user" | "assistant";
  text: string;
  lang?: ChatLanguage;
  toolId?: string;
};

export type ChatSessionContext = {
  lastLanguage?: ChatLanguage;
  lastToolId?: string;
  lastVideoVerdict?: ChatVideoVerdict;
  lastFakeProbability?: number;
  lastTrustScore?: number;
  lastQuote?: {
    height: number;
    seconds: number;
    credits: number;
  };
};

export type ChatToolResult =
  | {
      kind: "video_upload_prompt";
      modelId: string;
      maxBytes: number;
      maxSeconds: number;
      acceptedTypes: string[];
    }
  | {
      kind: "model_status";
      status: "online" | "waking" | "offline";
      model: string;
      space_url: string;
      checked_at: string;
    }
  | {
      kind: "video_quote";
      ok: boolean;
      credits?: number;
      detail: string;
      width: number;
      height: number;
      seconds: number;
      mode: "demo_preview";
      real_credits_deducted: 0;
    }
  | {
      kind: "navigation_links";
      links: Array<{ to: string; label_en: string; label_bn: string }>;
    }
  | {
      kind: "planned_feature";
      toolId: string;
      category: ChatToolCategory;
      label: "Planned";
      fallbackTo?: string;
    };

export type ChatCreditPreviewSnapshot = {
  mode: "demo_preview";
  realCreditsDeducted: 0;
  bundleSize: number;
  bundleCost: number;
  ordinaryMessages: number;
  ordinaryMessageCredits: number;
  remainingInCurrentBundle: number;
  taskCredits: number;
  totalPreviewCredits: number;
};

export type ChatApiResponse = {
  reply: string;
  language: ChatLanguage;
  toolCalls: ChatToolCallRecord[];
  toolResults: ChatToolResult[];
  creditType: "ordinary_message" | "task_action";
  estimatedMessageBundleCost: {
    bundleSize: number;
    bundleCost: number;
    realCreditsDeducted: 0;
    mode: "demo_preview";
  };
  responseMode: "deterministic_tool_router";
};
