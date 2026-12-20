import type { Report } from "@/lib/report";
import type {
  ImageAuthenticityAssessment,
  ImageForensicsModelInfo,
  ImageManipulationIndicator,
  SupportedImageFormat,
  SupportedImageMime,
} from "./imageForensics";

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

export type ChatImageReceiptSummary = {
  id: string;
  verdict: "LIKELY_FAKE" | "LIKELY_REAL" | "UNCERTAIN";
  score: number;
  model_version: string;
  created_at: string;
  analyzed_at: string;
  signed_at: string;
  signature: string;
  key_id: string;
  signed_payload: string;
};

export type ChatImageHeatmap = {
  rows: number;
  cols: number;
  cells: number[];
  method: "spatial_laplacian_energy";
  disclaimer_en: string;
  disclaimer_bn: string;
};

export type ChatImageFaceAssessment = {
  status:
    "detected_fake" | "detected_real" | "uncertain" | "no_face_or_inconclusive" | "not_evaluated";
  label_en: string;
  label_bn: string;
  detail_en: string;
  detail_bn: string;
};

export type ChatImageForensicVerdict =
  "LIKELY_AUTHENTIC" | "LIKELY_AI_GENERATED" | "POSSIBLE_MANIPULATION" | "INCONCLUSIVE";

export type ChatImageAnalysisPayload = {
  authenticity_assessment: ImageAuthenticityAssessment;
  forensic_verdict?: ChatImageForensicVerdict;
  model_disagreement?: boolean;
  ai_generated_probability: number | null;
  manipulation_probability: number | null;
  human_probability: number | null;
  confidence: number | null;
  face_manipulation_assessment: ChatImageFaceAssessment;
  heatmap?: ChatImageHeatmap | null;
  localization?: {
    supported: boolean;
    reason?: string;
    status?: string;
    model_id?: string;
    license?: string;
    threshold?: number;
    estimated_suspicious_area_pct?: number;
    regions?: Array<{
      id: number;
      bbox_norm: [number, number, number, number];
      area_pct: number;
      mean_probability: number;
    }>;
    heatmap_png_data_url?: string;
    binary_mask_png_data_url?: string;
    limitations?: string[];
  };
  format: SupportedImageFormat;
  mime_type: SupportedImageMime;
  width: number;
  height: number;
  bytes: number;
  media_sha256: string;
  media_deleted_at: string;
  processing_ms: number;
  manipulation_indicators: ImageManipulationIndicator[];
  limitations: {
    en: string[];
    bn: string[];
  };
  model_info: ImageForensicsModelInfo;
  summary: {
    en: string;
    bn: string;
    banglish: string;
  };
  credit_preview: {
    mode: "demo_preview" | "live_enforced";
    estimated_credits: number | null;
    detail: string;
    real_credits_deducted: number;
  };
  persisted_to_db: boolean;
  report_id?: string | null;
  receipt?: ChatImageReceiptSummary | null;
  credits_remaining?: number;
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
  lastImageAssessment?: ImageAuthenticityAssessment;
  lastImageAiProbability?: number | null;
  lastImageManipulationProbability?: number | null;
  lastImageFaceStatus?: ChatImageFaceAssessment["status"];
  lastImageModelId?: string;
  lastImageInferenceStatus?: ImageForensicsModelInfo["inference_status"];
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
      kind: "image_upload_prompt";
      modelId: string;
      license: string;
      maxBytes: number;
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
