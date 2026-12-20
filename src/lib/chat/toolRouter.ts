import { WEB_MAX_BYTES, WEB_MAX_SECONDS } from "@/lib/apiLimits";
import { HF_SPACE_ID } from "@/lib/links";
import { DEFAULT_PRICING } from "@/lib/pricingEngine";
import { CHAT_PRICING_POLICY, estimateChatTaskCredits } from "./creditsArchitecture";
import { ALLOWED_IMAGE_MIME_TYPES, IMAGE_MAX_BYTES } from "./imageForensics";
import { normalizeDigits, resolveChatLanguage } from "./language";
import type {
  ChatApiResponse,
  ChatHistoryItem,
  ChatLanguage,
  ChatLanguagePreference,
  ChatSessionContext,
  ChatToolCallRecord,
  ChatToolResult,
} from "./types";

export interface ChatRouterDeps {
  checkModelStatus: () => Promise<{
    status: "online" | "waking" | "offline";
    model: string;
    space_url: string;
    checked_at: string;
  }>;
}

function tr(lang: ChatLanguage, en: string, bn: string, banglish: string): string {
  if (lang === "bn") return bn;
  if (lang === "banglish") return banglish;
  return en;
}

function parseQuoteParams(
  text: string,
  fallback?: ChatSessionContext["lastQuote"],
): { width: number; height: number; seconds: number } {
  const norm = normalizeDigits(text).toLowerCase();

  let width = fallback
    ? fallback.height === 1080
      ? 1920
      : fallback.height === 480
        ? 854
        : 1280
    : 1280;
  let height = fallback?.height ?? 720;

  const dimMatch = /\b(\d{3,4})\s*[x×]\s*(\d{3,4})\b/.exec(norm);
  if (dimMatch) {
    width = Math.max(1, Math.min(10000, Number(dimMatch[1])));
    height = Math.max(1, Math.min(10000, Number(dimMatch[2])));
  } else if (/\b(1080p?|full\s*hd|fhd)\b/.test(norm)) {
    width = 1920;
    height = 1080;
  } else if (/\b(480p?|sd)\b/.test(norm)) {
    width = 854;
    height = 480;
  } else if (/\b(720p?|hd)\b/.test(norm)) {
    width = 1280;
    height = 720;
  } else if (/\b(4k|2160p?)\b/.test(norm)) {
    width = 3840;
    height = 2160;
  }

  let seconds = fallback?.seconds ?? 10;
  const secMatch = /(\d+(?:\.\d+)?)\s*(?:seconds|second|secs|sec|s|সেকেন্ড|সেঃ)(?=$|[\s.,!?])/i.exec(
    norm,
  );
  const minMatch = /(\d+(?:\.\d+)?)\s*(?:minutes|minute|mins|min|m|মিনিট)(?=$|[\s.,!?])/i.exec(
    norm,
  );
  if (secMatch) {
    seconds = Math.max(1, Math.min(3600, Math.round(Number(secMatch[1]))));
  } else if (minMatch) {
    seconds = Math.max(1, Math.min(3600, Math.round(Number(minMatch[1]) * 60)));
  }

  return { width, height, seconds };
}

function hasAny(text: string, patterns: RegExp[]): boolean {
  return patterns.some((re) => re.test(text));
}

export async function routeChatMessage(
  input: {
    message: string;
    languagePreference?: ChatLanguagePreference;
    history?: ChatHistoryItem[];
    sessionContext?: ChatSessionContext;
  },
  deps: ChatRouterDeps,
): Promise<ChatApiResponse> {
  const rawMessage = input.message.trim();
  const contextLang =
    input.sessionContext?.lastLanguage ??
    [...(input.history ?? [])].reverse().find((h) => h.lang)?.lang ??
    "en";
  const lang = resolveChatLanguage(rawMessage, input.languagePreference ?? "auto", contextLang);
  const norm = normalizeDigits(rawMessage).toLowerCase();

  const toolCalls: ChatToolCallRecord[] = [];
  const toolResults: ChatToolResult[] = [];

  const mentionsVideo = hasAny(norm, [
    /\bvideo\b/,
    /\bclip\b/,
    /\bmp4\b/,
    /\bmov\b/,
    /\bwebm\b/,
    /ভিডিও/,
    /ক্লিপ/,
  ]);
  const mentionsImage = hasAny(norm, [
    /\bimage\b/,
    /\bphoto\b/,
    /\bpicture\b/,
    /\bpic\b/,
    /\bjpg\b/,
    /\bjpeg\b/,
    /\bpng\b/,
    /\bwebp\b/,
    /\bforensic(?:s)?\b/,
    /\bedit(?:ed)?\b/,
    /\bmanipulat(?:ed|ion)\b/,
    /\bchobi\b/,
    /\bchhobi\b/,
    /ছবি/,
    /ফটো/,
    /ফরেনসিক/,
  ]);
  const wantsUploadExplicit = hasAny(norm, [/\bupload\b/, /\bdrop\b/, /আপলোড/]);
  const wantsVerify = hasAny(norm, [
    /\bdeepfake\b/,
    /\bfake\b/,
    /\breal\b/,
    /\bauthentic\b/,
    /\bcheck\b/,
    /\bverify\b/,
    /\banalyze\b/,
    /\bdetect\b/,
    /\bscan\b/,
    /\bupload\b/,
    /\basol\b/,
    /\bashol\b/,
    /\bnokol\b/,
    /\bbhua\b/,
    /\bvuya\b/,
    /\bmittha\b/,
    /\bshotti\b/,
    /\bsotti\b/,
    /\bjaachai\b/,
    /\bjachai\b/,
    /ডিপফেক/,
    /যাচাই/,
    /চেক/,
    /আসল/,
    /নকল/,
    /ভুয়া|ভুয়া/,
    /শনাক্ত/,
  ]);
  const asksQuoteOrPricing = hasAny(norm, [
    /\bcredit\b/,
    /\bcredits\b/,
    /\bcost\b/,
    /\bprice\b/,
    /\bpricing\b/,
    /\bquote\b/,
    /\bfee\b/,
    /\bhow\s+many\b/,
    /\bhow\s+much\b/,
    /\bkoto\b/,
    /\btaka\b/,
    /\bkh[oa]roch\b/,
    /\bda?am\b/,
    /\bhish?ab\b/,
    /ক্রেডিট/,
    /খরচ/,
    /মূল্য/,
    /দাম/,
    /হিসাব/,
    /কত/,
  ]);
  const asksModelStatus = hasAny(norm, [
    /\bstatus\b/,
    /\bonline\b/,
    /\boffline\b/,
    /\bwaking\b/,
    /\bhugging\s*face\b/,
    /\bhf\b/,
    /\bspace\b/,
    /স্ট্যাটাস/,
    /অনলাইন/,
    /অফলাইন/,
    /চালু/,
  ]);
  const asksAccountOrReceipt = hasAny(norm, [
    /\bmy\s+balance\b/,
    /\bmy\s+credits\b/,
    /\bmy\s+receipt\b/,
    /\breceipt\b/,
    /\baccount\b/,
    /\bamar\s+credit\b/,
    /\bamar\s+balance\b/,
    /ব্যালেন্স/,
    /রিসিপ্ট/,
    /অ্যাকাউন্ট/,
  ]);
  const asksExplainLastResult = hasAny(norm, [
    /\bwhy\b/,
    /\bexplain\b/,
    /\bmeaning\b/,
    /\bmean\b/,
    /\bscore\b/,
    /\bthreshold\b/,
    /\bconfirm\b/,
    /\bkeno\b/,
    /\bbujhao\b/,
    /\bbujhie\b/,
    /\btahole\b/,
    /কেন/,
    /বোঝান|বুঝিয়ে/,
    /তাহলে/,
    /স্কোর/,
  ]);
  const asksKaggleOrModel = hasAny(norm, [/\bkaggle\b/, /\bmodel\b/, /মডেল/]);
  const asksPrivacy = hasAny(norm, [
    /\bprivacy\b/,
    /\bdelete\b/,
    /\bstore\b/,
    /\bkeep\b/,
    /\bsafe\b/,
    /গোপনীয়তা|গোপনীয়তা/,
    /ডিলিট/,
    /সংরক্ষণ/,
  ]);
  const asksGreetingOrThanks = hasAny(norm, [
    /^(?:hi|hello|hey|salam|assalamu\s*alaikum|thanks|thank\s+you|dhonnobad)\b/,
    /হ্যালো|হাই|সালাম|ধন্যবাদ|কেমন\s+আছ/,
  ]);
  const asksNavOrDocs = hasAny(norm, [
    /\bapi\b/,
    /\bdeveloper\b/,
    /\bdevelopers\b/,
    /\bextension\b/,
    /\bpage\b/,
    /\blink\b/,
    /এপিআই/,
    /ডেভেলপার/,
    /এক্সটেনশন/,
  ]);

  const baseMessageBundle = {
    bundleSize: CHAT_PRICING_POLICY.ordinaryBundleSize,
    bundleCost: CHAT_PRICING_POLICY.ordinaryBundleCredits,
    realCreditsDeducted: 0 as const,
    mode: "demo_preview" as const,
  };

  // 1. Follow-up explanation about the most recent video verdict in session context
  if (
    input.sessionContext?.lastVideoVerdict &&
    asksExplainLastResult &&
    !wantsUploadExplicit &&
    !asksQuoteOrPricing &&
    !asksModelStatus
  ) {
    const verdict = input.sessionContext.lastVideoVerdict;
    const pct =
      input.sessionContext.lastFakeProbability !== undefined
        ? `${(input.sessionContext.lastFakeProbability * 100).toFixed(1)}%`
        : "N/A";

    return {
      reply: tr(
        lang,
        `Your last analyzed video returned ${verdict} (fake probability ${pct}). VerifAI maps <=40% fake probability to LIKELY_REAL, 40%-60% to UNCERTAIN (human review recommended), and >=60% to LIKELY_FAKE using Hugging Face model ${HF_SPACE_ID}.`,
        `আপনার সর্বশেষ যাচাইকৃত ভিডিওর ফলাফল ${verdict} (ভুয়া সম্ভাবনা ${pct})। VerifAI-তে <=৪০% হলে LIKELY_REAL, ৪০%-৬০% হলে UNCERTAIN (মানব যাচাই প্রস্তাবিত), এবং >=৬০% হলে LIKELY_FAKE দেখানো হয় (মডেল: ${HF_SPACE_ID})।`,
        `Apnar last analyzed video-r result ${verdict} (fake probability ${pct}). VerifAI-te <=40% hole LIKELY_REAL, 40%-60% hole UNCERTAIN (human review lagte pare), ar >=60% hole LIKELY_FAKE dekhay (model: ${HF_SPACE_ID}).`,
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "ordinary_message",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  const asksImageFollowup = hasAny(norm, [
    /\bwhy\b/,
    /\bexplain\b/,
    /\bmeaning\b/,
    /\bmean\b/,
    /\bscore\b/,
    /\bheatmap\b/,
    /\bregion\b/,
    /\bregions\b/,
    /\bsuspicious\b/,
    /\bmetadata\b/,
    /\bexif\b/,
    /\blimitation/,
    /\bconfidence\b/,
    /\bkeno\b/,
    /\bbujhao\b/,
    /কেন/,
    /বোঝান|বুঝিয়ে/,
    /হিটম্যাপ/,
    /মেটাডেটা/,
  ]);

  // 1b. Follow-up explanation about the most recent image forensic report in session context
  if (
    input.sessionContext?.lastToolId === "analyze_image_forensics" &&
    input.sessionContext?.lastImageAssessment &&
    asksImageFollowup &&
    !wantsUploadExplicit &&
    !asksQuoteOrPricing &&
    !asksModelStatus &&
    !mentionsVideo
  ) {
    const assess = input.sessionContext.lastImageAssessment;
    const manipPct =
      input.sessionContext.lastImageManipulationProbability !== undefined &&
      input.sessionContext.lastImageManipulationProbability !== null
        ? `${(input.sessionContext.lastImageManipulationProbability * 100).toFixed(1)}%`
        : "N/A";
    const modelId = input.sessionContext.lastImageModelId ?? HF_SPACE_ID;
    const infStatus = input.sessionContext.lastImageInferenceStatus ?? "unknown";
    const faceStatus = input.sessionContext.lastImageFaceStatus ?? "not_evaluated";

    return {
      reply: tr(
        lang,
        `Your last image report returned ${assess} (manipulation probability: ${manipPct}, face screening: ${faceStatus}, status: ${infStatus}, model: ${modelId}). Note: the suspicious-region overlay highlights local spatial high-frequency variance computed in browser memory rather than neural pixel segmentation masks, and container metadata signals alone never prove tampering.`,
        `আপনার সর্বশেষ ছবি ফরেনসিক্স রিপোর্টের ফলাফল ${assess} (ম্যানিপুলেশন সম্ভাবনা: ${manipPct}, ফেস স্ক্রিনিং: ${faceStatus}, অবস্থা: ${infStatus}, মডেল: ${modelId})। উল্লেখ্য, সাসপিশাস রিজিয়ন হিটম্যাপ ব্রাউজার মেমরিতে লোকাল স্প্যাশিয়াল ফ্রিকোয়েন্সি পার্থক্য দেখায় এবং মেটাডেটা এককভাবে পরিবর্তনের চূড়ান্ত প্রমাণ নয়।`,
        `Apnar last image report-er result ${assess} (manipulation probability: ${manipPct}, face screening: ${faceStatus}, status: ${infStatus}, model: ${modelId}). Heatmap overlay local spatial frequency variance dekhay ar container metadata eka tampering prove kore na.`,
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "ordinary_message",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  // 2. Model status intent
  if (asksModelStatus && !wantsVerify) {
    const status = await deps.checkModelStatus();
    toolCalls.push({
      toolId: "check_model_status",
      category: "system_status",
      status: "active",
      reason: "Checked live Hugging Face Space availability",
    });
    toolResults.push({
      kind: "model_status",
      ...status,
    });

    const statusWord =
      status.status === "online"
        ? tr(lang, "online", "অনলাইন", "online ache")
        : status.status === "waking"
          ? tr(lang, "waking up", "চালু হচ্ছে", "wake up hocche")
          : tr(lang, "offline / unreachable", "অফলাইন / পাওয়া যায়নি", "offline / unreachable");

    return {
      reply: tr(
        lang,
        `VerifAI's Hugging Face detector (${status.model}) is currently ${statusWord}. Note: the Kaggle showcase model is never used for live detection.`,
        `VerifAI-এর Hugging Face ডিটেক্টর (${status.model}) বর্তমানে ${statusWord}। উল্লেখ্য, লাইভ শনাক্তকরণে কখনোই Kaggle শোকেস মডেল ব্যবহার করা হয় না।`,
        `VerifAI-er Hugging Face detector (${status.model}) ekhon ${statusWord}. Live detection-e kokhono Kaggle showcase model use kora hoy na.`,
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "ordinary_message",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  // 3. Account / receipt lookup (Planned until DB auth is connected)
  if (asksAccountOrReceipt && !mentionsVideo) {
    toolCalls.push({
      toolId: "website_account_operations",
      category: "website_ops",
      status: "planned",
      reason: "Database authentication is not connected yet in local mode",
    });
    toolResults.push({
      kind: "planned_feature",
      toolId: "website_account_operations",
      category: "website_ops",
      label: "Planned",
      fallbackTo: "/account",
    });
    toolResults.push({
      kind: "navigation_links",
      links: [
        { to: "/pricing", label_en: "Pricing & Credits", label_bn: "মূল্য ও ক্রেডিট" },
        { to: "/trust", label_en: "Trust & Receipts", label_bn: "ট্রাস্ট ও রিসিপ্ট" },
      ],
    });

    return {
      reply: tr(
        lang,
        "Live account balances and signed receipt lookups are Planned for when Lovable Cloud database authentication is connected. In local demo mode, no real credits are deducted (policy preview: 2 credits per 10 ordinary messages + task-based video pricing).",
        "Lovable Cloud ডেটাবেস অথেনটিকেশন যুক্ত হলে লাইভ ব্যালেন্স ও রিসিপ্ট দেখা যাবে (Planned)। এখন লোকাল ডেমো মোডে কোনো আসল ক্রেডিট কাটা হচ্ছে না (নীতি: প্রতি ১০ সাধারণ মেসেজে ২ ক্রেডিট এবং কাজের ধরন অনুযায়ী ভিডিও মূল্য)।",
        "Lovable Cloud database auth connect hole live balance ar receipt lookup kaj korbe (Planned). Ekhon local demo mode-e kono real credit kata hocche na (rule: 10 ta ordinary message-e 2 credit ar video task onujayi quote).",
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "ordinary_message",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  // 4. Pricing / credit quote intent (takes precedence over generic verify words unless user asked to upload)
  if (asksQuoteOrPricing && !wantsUploadExplicit) {
    const params = parseQuoteParams(rawMessage, input.sessionContext?.lastQuote);
    const quoteRes = estimateChatTaskCredits(
      {
        kind: "video",
        width: params.width,
        height: params.height,
        seconds: params.seconds,
        bytes: 1,
      },
      DEFAULT_PRICING,
    );
    toolCalls.push({
      toolId: "quote_video_analysis",
      category: "pricing",
      status: "active",
      reason: "Calculated task-based video estimate using pricingEngine.ts",
    });
    toolResults.push({
      kind: "video_quote",
      ok: quoteRes.ok,
      credits: quoteRes.ok ? quoteRes.credits : undefined,
      detail: quoteRes.detail,
      width: params.width,
      height: params.height,
      seconds: params.seconds,
      mode: "demo_preview",
      real_credits_deducted: 0,
    });

    const summary = quoteRes.ok
      ? tr(
          lang,
          `For a ${params.height}p, ${params.seconds}s video, the website pricing rule estimates ${quoteRes.credits} credit(s) (${quoteRes.detail}). Ordinary chat messages follow 2 credits per 10 messages. No real credits are deducted while database auth is disconnected.`,
          `${params.height}p, ${params.seconds} সেকেন্ডের ভিডিওর জন্য ওয়েবসাইটের প্রাইসিং অনুযায়ী আনুমানিক ${quoteRes.credits} ক্রেডিট (${quoteRes.detail})। সাধারণ চ্যাটে প্রতি ১০ মেসেজে ২ ক্রেডিট। ডেটাবেস অথেনটিকেশন যুক্ত না হওয়া পর্যন্ত কোনো আসল ক্রেডিট কাটা হবে না।`,
          `${params.height}p, ${params.seconds}s video-r jonno website pricing onujayi ${quoteRes.credits} credit lagbe (${quoteRes.detail}). Sadharon chat-e 10 ta message-e 2 credit. DB auth connect na howa porjonto kono real credit kata hobe na.`,
        )
      : tr(
          lang,
          `That specification is outside supported limits: ${quoteRes.detail}. Ordinary chat messages are previewed at 2 credits per 10 messages (0 real deductions in demo mode).`,
          `এই ভিডিও স্পেসিফিকেশন সমর্থিত সীমার বাইরে: ${quoteRes.detail}।`,
          `Ei spec supported limit-er baire: ${quoteRes.detail}.`,
        );

    return {
      reply: summary,
      language: lang,
      toolCalls,
      toolResults,
      creditType: "ordinary_message",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  const wantsRegionOrForensics = hasAny(norm, [
    /\bsuspicious\b/,
    /\bregion\b/,
    /\bregions\b/,
    /\bheatmap\b/,
    /\bedited\b/,
    /\bmanipulation\b/,
    /\bmanipulated\b/,
    /\bai\s*generated\b/,
    /\bface\b/,
  ]);

  // 5. Direct in-chat image forensics intent -> open inline image uploader
  if (
    mentionsImage &&
    (wantsVerify || wantsUploadExplicit || wantsRegionOrForensics) &&
    !mentionsVideo
  ) {
    const imageModelId = HF_SPACE_ID;
    toolCalls.push({
      toolId: "analyze_image_forensics",
      category: "image_forensics",
      status: "active",
      reason: "User requested in-chat image forensics / manipulation analysis",
    });
    toolResults.push({
      kind: "image_upload_prompt",
      modelId: imageModelId,
      license: "VerifAI Checkpoint",
      maxBytes: IMAGE_MAX_BYTES,
      acceptedTypes: [...ALLOWED_IMAGE_MIME_TYPES],
    });

    return {
      reply: tr(
        lang,
        `Upload an image below (JPEG, PNG, or WebP, max 10 MB). It runs in-memory image forensics (${imageModelId} + container metadata + client-side spatial variance heatmap) right inside this chat with 0 real credits charged during testing.`,
        `নিচে একটি ছবি আপলোড করুন (JPEG, PNG বা WebP, সর্বোচ্চ ১০ MB)। এটি চ্যাটের ভেতরেই মেমরিতে ইমেজ ফরেনসিক্স (${imageModelId} + মেটাডেটা যাচাই + স্প্যাশিয়াল ভ্যারিয়েন্স হিটম্যাপ) চালাবে; টেস্টিংয়ে কোনো ক্রেডিট কাটা হবে না।`,
        `Niche ekta chobi upload korun (JPEG, PNG ba WebP, max 10 MB). Eta chat-er bhetorei in-memory image forensics (${imageModelId} + metadata inspection + spatial variance heatmap) run korbe; testing-e kono credit kata hobe na.`,
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "task_action",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  // 6. Video deepfake verification intent -> show in-chat upload widget
  if ((mentionsVideo && wantsVerify) || wantsUploadExplicit || (wantsVerify && !mentionsImage)) {
    toolCalls.push({
      toolId: "open_video_deepfake_uploader",
      category: "video_detection",
      status: "active",
      reason: "User requested video deepfake detection in chat",
    });
    toolResults.push({
      kind: "video_upload_prompt",
      modelId: HF_SPACE_ID,
      maxBytes: WEB_MAX_BYTES,
      maxSeconds: WEB_MAX_SECONDS,
      acceptedTypes: ["video/mp4", "video/quicktime", "video/webm"],
    });

    return {
      reply: tr(
        lang,
        "Upload your video below (MP4, MOV, or WebM, max 25 MB and 30 s). I will run it through VerifAI's live Hugging Face detector (aahsann/verifai-deepfake-detector) in memory and delete it immediately after scoring. Demo mode: 0 real credits deducted.",
        "নিচে আপনার ভিডিও আপলোড করুন (MP4, MOV বা WebM, সর্বোচ্চ ২৫ MB এবং ৩০ সেকেন্ড)। আমি VerifAI-এর নিজস্ব Hugging Face ডিটেক্টর (aahsann/verifai-deepfake-detector) দিয়ে মেমরিতে যাচাই করে সাথে সাথেই ফাইলটি মুছে ফেলব। ডেমো মোডে কোনো আসল ক্রেডিট কাটা হবে না।",
        "Niche apnar video upload korun (MP4, MOV ba WebM, max 25 MB ar 30 s). Ami VerifAI-er nijossho Hugging Face detector (aahsann/verifai-deepfake-detector) diye memory-te check kore sathe sathei delete kore debo. Demo mode-e kono real credit kata hobe na.",
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "task_action",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  // 7. Model / Kaggle clarification
  if (asksKaggleOrModel) {
    toolCalls.push({
      toolId: "website_navigation_helper",
      category: "website_ops",
      status: "active",
      reason: "Provided VerifAI model architecture and route links",
    });
    toolResults.push({
      kind: "navigation_links",
      links: [
        { to: "/model", label_en: "Model Card", label_bn: "মডেল কার্ড" },
        { to: "/architecture", label_en: "Architecture", label_bn: "আর্কিটেকচার" },
      ],
    });

    return {
      reply: tr(
        lang,
        "Live deepfake checks always use our deployed Hugging Face Space model (aahsann/verifai-deepfake-detector). The Kaggle model is a published research showcase and is never used for actual detection.",
        "লাইভ ডিপফেক যাচাইয়ে সবসময় আমাদের Hugging Face Space মডেল (aahsann/verifai-deepfake-detector) ব্যবহার করা হয়। Kaggle মডেলটি শুধু গবেষণার শোকেস, প্রকৃত শনাক্তকরণে ব্যবহার হয় না।",
        "Live deepfake detection-e shobshomoy amader Hugging Face Space model (aahsann/verifai-deepfake-detector) use kora hoy. Kaggle model sudhu research showcase, actual detection-e use hoy na.",
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "ordinary_message",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  // 8. Privacy explanation
  if (asksPrivacy) {
    toolCalls.push({
      toolId: "website_navigation_helper",
      category: "website_ops",
      status: "active",
      reason: "Explained process-and-delete privacy guarantees",
    });
    toolResults.push({
      kind: "navigation_links",
      links: [
        { to: "/trust", label_en: "Trust Center", label_bn: "ট্রাস্ট সেন্টার" },
        { to: "/privacy", label_en: "Privacy Policy", label_bn: "গোপনীয়তা নীতি" },
      ],
    });

    return {
      reply: tr(
        lang,
        "VerifAI follows a strict process-and-delete design: uploaded videos stay in memory only during inference and are dropped right after analysis. Right now in local demo mode, nothing is stored in the database either.",
        "VerifAI কঠোর process-and-delete নীতি মেনে চলে: আপলোড করা ভিডিও কেবল বিশ্লেষণের সময় মেমরিতে থাকে এবং সাথে সাথেই মুছে ফেলা হয়। ডেমো মোডে ডেটাবেসেও কিছু সংরক্ষণ করা হচ্ছে না।",
        "VerifAI strict process-and-delete follow kore: upload kora video sudhu analysis-er shomoy memory-te thake ar sathe sathei delete hoye jay. Ekhon demo mode-e database-eo kichu save hoy na.",
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "ordinary_message",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  // 9. Greetings / Thanks
  if (asksGreetingOrThanks) {
    return {
      reply: tr(
        lang,
        "Hello! I am VerifAI Assistant. Ask me to check if a video is a deepfake, inspect Hugging Face detector status, or calculate credit quotes in English, বাংলা, or Banglish.",
        "হ্যালো! আমি VerifAI অ্যাসিস্ট্যান্ট। ভিডিও ডিপফেক যাচাই করতে, Hugging Face মডেলের স্ট্যাটাস দেখতে বা ক্রেডিট হিসাব জানতে আমাকে বলুন।",
        "Assalamu alaikum / Hello! Ami VerifAI Assistant. Video deepfake check korte, Hugging Face status dekhte, ba credit quote jante bolte paren.",
      ),
      language: lang,
      toolCalls,
      toolResults,
      creditType: "ordinary_message",
      estimatedMessageBundleCost: baseMessageBundle,
      responseMode: "deterministic_tool_router",
    };
  }

  // 10. Website navigation / general help
  if (asksNavOrDocs) {
    toolCalls.push({
      toolId: "website_navigation_helper",
      category: "website_ops",
      status: "active",
      reason: "Suggested relevant VerifAI routes",
    });
    toolResults.push({
      kind: "navigation_links",
      links: [
        { to: "/analyze", label_en: "Full Analyzer", label_bn: "পূর্ণ বিশ্লেষক" },
        { to: "/pricing", label_en: "Pricing", label_bn: "মূল্য" },
        { to: "/developers", label_en: "Developers & API", label_bn: "ডেভেলপার ও API" },
        { to: "/status", label_en: "System Status", label_bn: "সিস্টেম স্ট্যাটাস" },
      ],
    });
  }

  return {
    reply: tr(
      lang,
      "I am VerifAI Assistant. You can talk to me in English, বাংলা, or Banglish! Ask me to check if a video is a deepfake, check Hugging Face model status, or estimate video credit costs. (Demo mode: 2 credits / 10 ordinary messages preview, 0 real deductions.)",
      "আমি VerifAI অ্যাসিস্ট্যান্ট। আপনি আমার সাথে বাংলা, English বা Banglish-এ কথা বলতে পারেন! কোনো ভিডিও ডিপফেক কিনা যাচাই করতে, Hugging Face মডেলের স্ট্যাটাস দেখতে বা ক্রেডিট খরচ জানতে আমাকে বলুন। (ডেমো মোডে কোনো আসল ক্রেডিট কাটা হচ্ছে না।)",
      "Ami VerifAI Assistant. Apni amar sathe Bangla, English ba Banglish-e kotha bolte paren! Kono video deepfake naki check korte, Hugging Face model status dekhte, ba koto credit lagbe jante bolte paren. (Demo mode: kono real credit kata hocche na.)",
    ),
    language: lang,
    toolCalls,
    toolResults,
    creditType: "ordinary_message",
    estimatedMessageBundleCost: baseMessageBundle,
    responseMode: "deterministic_tool_router",
  };
}
