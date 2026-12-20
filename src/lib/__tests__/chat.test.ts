import { describe, expect, it } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { ChatReportCard } from "../../components/chat/ChatReportCard";
import { ChatVideoUploader } from "../../components/chat/ChatVideoUploader";
import { WEB_MAX_BYTES } from "../apiLimits";
import {
  demoCreditLedgerAdapter,
  estimateChatTaskCredits,
  estimateOrdinaryMessageCredits,
  summarizeSessionCredits,
} from "../chat/creditsArchitecture";
import { detectChatLanguage, normalizeDigits, resolveChatLanguage } from "../chat/language";
import { createInternalChatMcpServer } from "../chat/mcpAdapter";
import { routeChatMessage } from "../chat/toolRouter";
import { CHAT_TOOL_REGISTRY } from "../chat/tools";
import {
  ChatVideoValidationError,
  normalizeVideoMimeType,
  verifyChatVideoInMemory,
} from "../chat/videoDetection.server";
import type { VerifAiMcpDeps } from "../mcp/types";
import { HF_MODEL } from "../pipeline.server";

describe("Chat language detection (English, Bangla, Banglish, context fallback)", () => {
  it("detects English, Bangla Unicode, Banglish, and short context follow-ups", () => {
    expect(detectChatLanguage("Check if this video is a deepfake")).toBe("en");
    expect(detectChatLanguage("এই ভিডিওটি কি ডিপফেক? যাচাই করতে চাই")).toBe("bn");
    expect(detectChatLanguage("ei video ta fake naki asol check koro")).toBe("banglish");
    expect(detectChatLanguage("1080p 20s video te koto credit lagbe?")).toBe("banglish");
    expect(detectChatLanguage("keno?", "en")).toBe("banglish");
    expect(detectChatLanguage("why?", "bn")).toBe("bn");
    expect(resolveChatLanguage("hello", "bn")).toBe("bn");
    expect(normalizeDigits("১০৮০p ২০ সেকেন্ড")).toBe("1080p 20 সেকেন্ড");
  });
});

describe("Chat credit architecture (demo preview, 0 real deductions)", () => {
  it("charges 2 preview credits per 10 ordinary messages and uses website pricingEngine for tasks", async () => {
    expect(estimateOrdinaryMessageCredits(0)).toEqual({
      ordinaryMessages: 0,
      bundlesUsed: 0,
      credits: 0,
      remainingInCurrentBundle: 10,
    });
    expect(estimateOrdinaryMessageCredits(1)).toEqual({
      ordinaryMessages: 1,
      bundlesUsed: 1,
      credits: 2,
      remainingInCurrentBundle: 9,
    });
    expect(estimateOrdinaryMessageCredits(10)).toEqual({
      ordinaryMessages: 10,
      bundlesUsed: 1,
      credits: 2,
      remainingInCurrentBundle: 0,
    });
    expect(estimateOrdinaryMessageCredits(11)).toEqual({
      ordinaryMessages: 11,
      bundlesUsed: 2,
      credits: 4,
      remainingInCurrentBundle: 9,
    });

    const quote720 = estimateChatTaskCredits({
      kind: "video",
      width: 1280,
      height: 720,
      seconds: 10,
      bytes: 1_000_000,
    });
    expect(quote720).toMatchObject({
      ok: true,
      credits: 1,
      mode: "demo_preview",
      real_credits_deducted: 0,
    });

    const quote1080 = estimateChatTaskCredits({
      kind: "video",
      width: 1920,
      height: 1080,
      seconds: 20,
      bytes: 5_000_000,
    });
    expect(quote1080).toMatchObject({
      ok: true,
      credits: 4,
      mode: "demo_preview",
      real_credits_deducted: 0,
    });

    expect(summarizeSessionCredits({ ordinaryMessages: 12, taskCredits: 4 })).toEqual({
      mode: "demo_preview",
      realCreditsDeducted: 0,
      bundleSize: 10,
      bundleCost: 2,
      ordinaryMessages: 12,
      ordinaryMessageCredits: 4,
      remainingInCurrentBundle: 8,
      taskCredits: 4,
      totalPreviewCredits: 8,
    });

    expect(demoCreditLedgerAdapter.mode).toBe("demo_preview");
    expect(demoCreditLedgerAdapter.realDeductionsEnabled).toBe(false);
    expect(
      await demoCreditLedgerAdapter.recordOrdinaryMessage?.({ userId: "u1", messageNumber: 1 }),
    ).toEqual({ chargedCredits: 0 });
  });
});

describe("Natural-language tool calling, context, & extensible registry", () => {
  const onlineDeps = {
    checkModelStatus: async () => ({
      status: "online" as const,
      model: HF_MODEL,
      space_url: "https://aahsann-verifai-deepfake-detector.hf.space",
      checked_at: "2026-12-14T12:00:00Z",
    }),
  };

  const offlineDeps = {
    checkModelStatus: async () => ({
      status: "offline" as const,
      model: HF_MODEL,
      space_url: "https://aahsann-verifai-deepfake-detector.hf.space",
      checked_at: "2026-12-14T12:00:00Z",
    }),
  };

  it("triggers in-chat video uploader in English, Bangla, and Banglish", async () => {
    for (const [msg, expectedLang] of [
      ["Please check if this video is deepfake", "en"],
      ["এই ভিডিওটি আসল নাকি ডিপফেক যাচাই করুন", "bn"],
      ["ei video ta fake naki check koro", "banglish"],
    ] as const) {
      const res = await routeChatMessage({ message: msg }, onlineDeps);
      expect(res.language).toBe(expectedLang);
      expect(res.responseMode).toBe("deterministic_tool_router");
      expect(res.toolCalls[0]?.toolId).toBe("open_video_deepfake_uploader");
      expect(res.toolResults[0]).toMatchObject({
        kind: "video_upload_prompt",
        modelId: HF_MODEL,
      });
      expect(res.estimatedMessageBundleCost.realCreditsDeducted).toBe(0);
    }
  });

  it("resolves quote-vs-verify overlap cleanly across EN, BN, and Banglish", async () => {
    for (const [msg, expectedLang] of [
      ["How many credits to verify a 1080p 20s video?", "en"],
      ["একটি ১০৮০p ২০ সেকেন্ড ভিডিও যাচাই করতে কত ক্রেডিট লাগবে?", "bn"],
      ["1080p 20s video check korte koto credit lagbe?", "banglish"],
      ["1920x1080 20s video quote", "en"],
    ] as const) {
      const res = await routeChatMessage({ message: msg }, onlineDeps);
      expect(res.language).toBe(expectedLang);
      expect(res.toolCalls[0]?.toolId).toBe("quote_video_analysis");
      expect(res.toolResults[0]).toMatchObject({
        kind: "video_quote",
        ok: true,
        credits: 4,
        height: 1080,
        seconds: 20,
        real_credits_deducted: 0,
      });
    }
  });

  it("handles mocked Hugging Face online and offline status responses", async () => {
    const statusOnline = await routeChatMessage(
      { message: "Is the Hugging Face model online?" },
      onlineDeps,
    );
    expect(statusOnline.toolCalls[0]?.toolId).toBe("check_model_status");
    expect(statusOnline.toolResults[0]).toMatchObject({
      kind: "model_status",
      status: "online",
      model: HF_MODEL,
    });

    const statusOffline = await routeChatMessage({ message: "HF মডেল কি এখন চালু?" }, offlineDeps);
    expect(statusOffline.language).toBe("bn");
    expect(statusOffline.toolResults[0]).toMatchObject({
      kind: "model_status",
      status: "offline",
      model: HF_MODEL,
    });
  });

  it("uses sessionContext for follow-up explanations of mocked video verdicts", async () => {
    const followUp = await routeChatMessage(
      {
        message: "keno?",
        sessionContext: {
          lastLanguage: "banglish",
          lastVideoVerdict: "UNCERTAIN",
          lastFakeProbability: 0.51,
          lastTrustScore: 49,
        },
      },
      onlineDeps,
    );
    expect(followUp.language).toBe("banglish");
    expect(followUp.reply).toContain("UNCERTAIN");
    expect(followUp.reply).toContain("51.0%");
    expect(followUp.estimatedMessageBundleCost.realCreditsDeducted).toBe(0);
  });

  it("activates in-chat image forensics uploader, handles follow-ups, and keeps DB account tools as Planned", async () => {
    for (const [msg, expectedLang] of [
      ["Is this image AI generated?", "en"],
      ["Has this image been AI edited?", "en"],
      ["Show suspicious regions in this image.", "en"],
      ["এই ছবিটি কি এআই দিয়ে বানানো? যাচাই করুন", "bn"],
      ["ei chobi ta fake naki check koro", "banglish"],
    ] as const) {
      const imgRes = await routeChatMessage({ message: msg }, onlineDeps);
      expect(imgRes.language).toBe(expectedLang);
      expect(imgRes.toolCalls[0]).toMatchObject({
        toolId: "analyze_image_forensics",
        status: "active",
      });
      expect(imgRes.toolResults[0]).toMatchObject({
        kind: "image_upload_prompt",
        modelId: "aahsann/verifai-deepfake-detector",
        license: "VerifAI Checkpoint",
      });
    }

    const followUp = await routeChatMessage(
      {
        message: "Explain the suspicious regions and heatmap score",
        sessionContext: {
          lastToolId: "analyze_image_forensics",
          lastImageAssessment: "LIKELY_AI_GENERATED",
          lastImageAiProbability: 0.91,
          lastImageManipulationProbability: 0.91,
          lastImageFaceStatus: "detected_fake",
          lastImageModelId: "aahsann/verifai-deepfake-detector",
          lastImageInferenceStatus: "completed",
        },
      },
      onlineDeps,
    );
    expect(followUp.reply).toContain("LIKELY_AI_GENERATED");
    expect(followUp.reply).toContain("91.0%");
    expect(followUp.reply).toContain("detected_fake");
    expect(followUp.estimatedMessageBundleCost.realCreditsDeducted).toBe(0);

    const accRes = await routeChatMessage(
      { message: "Show my receipt and credit balance" },
      onlineDeps,
    );
    expect(accRes.toolCalls[0]).toMatchObject({
      toolId: "website_account_operations",
      status: "planned",
    });
    expect(accRes.toolResults[0]).toMatchObject({
      kind: "planned_feature",
      label: "Planned",
    });

    const plannedIds = CHAT_TOOL_REGISTRY.filter((t) => t.status === "planned").map((t) => t.id);
    expect(plannedIds).toEqual(["website_account_operations"]);
  });

  it("bridges internal chat tools onto VerifAiMcpServer cleanly", async () => {
    const fakeMcpDeps: VerifAiMcpDeps = {
      checkModelStatus: onlineDeps.checkModelStatus,
      getCreditBalance: async () => ({ unlimited: false, balance: 0, breakdown: [] }),
      quoteVideoAnalysis: async () => ({
        ok: true,
        credits: 1,
        detail: "1 × 1",
        limits: { max_bytes: WEB_MAX_BYTES, max_seconds: 30 },
        current_balance: 0,
        unlimited: false,
        sufficient_credits: false,
      }),
      getVerificationReceipt: async () => null,
    };

    const server = createInternalChatMcpServer(
      { userId: "11111111-1111-4111-8111-111111111111", authType: "supabase_jwt", apiKeyId: null },
      fakeMcpDeps,
    );
    const client = new Client({ name: "chat-internal-qa", version: "1.0.0" });
    const [ct, st] = InMemoryTransport.createLinkedPair();
    await Promise.all([server.connect(st), client.connect(ct)]);
    try {
      const listed = await client.listTools();
      const names = listed.tools.map((t) => t.name);
      expect(names).toContain("check_model_status");
      expect(names).toContain("quote_video_analysis");
      expect(names).toContain("open_video_deepfake_uploader");
      expect(names).toContain("analyze_image_forensics");
      expect(names).toContain("list_chat_tool_capabilities");

      const caps = await client.callTool({ name: "list_chat_tool_capabilities", arguments: {} });
      const first = (caps.content as Array<{ text?: string }>)[0]?.text ?? "{}";
      expect(JSON.parse(first).tools.length).toBe(CHAT_TOOL_REGISTRY.length);
    } finally {
      await Promise.allSettled([client.close(), server.close()]);
    }
  });
});

describe("Mocked in-chat Hugging Face video detection (no real uploads, no DB, no Kaggle)", () => {
  it("normalizes WebM codec MIME parameters and enforces upload validation", async () => {
    expect(normalizeVideoMimeType("video/webm;codecs=vp8")).toBe("video/webm");
    expect(normalizeVideoMimeType("VIDEO/MP4 ; charset=binary")).toBe("video/mp4");

    const emptyFile = new File([], "empty.mp4", { type: "video/mp4" });
    await expect(verifyChatVideoInMemory({ file: emptyFile })).rejects.toThrow(
      ChatVideoValidationError,
    );

    const badType = new File([new Uint8Array([1, 2, 3])], "notes.txt", { type: "text/plain" });
    await expect(verifyChatVideoInMemory({ file: badType })).rejects.toMatchObject({ status: 415 });

    const tooBig = {
      name: "huge.mp4",
      type: "video/mp4",
      size: WEB_MAX_BYTES + 1,
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as File;
    await expect(verifyChatVideoInMemory({ file: tooBig })).rejects.toMatchObject({ status: 413 });

    const codecWebm = new File([new Uint8Array([0, 1, 2, 3, 4, 5])], "clip.webm", {
      type: "video/webm;codecs=vp8",
    });
    const res = await verifyChatVideoInMemory(
      { file: codecWebm, width: 1280, height: 720, seconds: 5 },
      {
        classify: async () => ({
          fake: 0.18,
          real: 0.82,
          raw: { data: [{ score: 0.18, frames_analyzed: 12 }] },
        }),
      },
    );
    expect(res.verdict).toBe("LIKELY_REAL");
  });

  it("handles mocked REAL, FAKE, and UNCERTAIN verdicts without DB persistence or real credits", async () => {
    const sampleBytes = new File([new Uint8Array([0, 1, 2, 3, 4, 5])], "mock.mp4", {
      type: "video/mp4",
    });

    const cases = [
      { fake: 0.12, expectedVerdict: "LIKELY_REAL" as const, expectedTrust: 88 },
      { fake: 0.89, expectedVerdict: "LIKELY_FAKE" as const, expectedTrust: 11 },
      { fake: 0.51, expectedVerdict: "UNCERTAIN" as const, expectedTrust: 49 },
    ];

    for (const c of cases) {
      const outcome = await verifyChatVideoInMemory(
        { file: sampleBytes, width: 1920, height: 1080, seconds: 15 },
        {
          classify: async () => ({
            fake: c.fake,
            real: 1 - c.fake,
            raw: {
              data: [
                {
                  score: c.fake,
                  frames_analyzed: 16,
                  resolution: "1920x1080",
                  duration_s: 15,
                  audio_used: false,
                  signals: { visual: c.fake, temporal: c.fake },
                },
              ],
            },
          }),
        },
      );

      expect(outcome.verdict).toBe(c.expectedVerdict);
      expect(outcome.trust_score).toBe(c.expectedTrust);
      expect(outcome.model_version).toBe(HF_MODEL);
      expect(outcome.persisted_to_db).toBe(false);
      expect(outcome.credit_preview).toMatchObject({
        mode: "demo_preview",
        estimated_credits: 4,
        real_credits_deducted: 0,
      });
      expect(outcome.media_sha256).toHaveLength(64);
      expect(outcome.summary.en.length).toBeGreaterThan(10);
      expect(outcome.summary.bn.length).toBeGreaterThan(10);
      expect(outcome.summary.banglish.length).toBeGreaterThan(10);
    }
  });

  it("propagates Hugging Face loading and unavailable errors safely", async () => {
    const sampleBytes = new File([new Uint8Array([0, 1, 2, 3])], "mock.mp4", {
      type: "video/mp4",
    });

    await expect(
      verifyChatVideoInMemory(
        { file: sampleBytes },
        {
          classify: async () => {
            throw new Error("HF_LOADING:Space is waking up");
          },
        },
      ),
    ).rejects.toThrow("HF_LOADING:");

    await expect(
      verifyChatVideoInMemory(
        { file: sampleBytes },
        {
          classify: async () => {
            throw new Error("HF_UNAVAILABLE:upstream error");
          },
        },
      ),
    ).rejects.toThrow("HF_UNAVAILABLE:");
  });

  it("renders mocked REAL, FAKE, and UNCERTAIN report cards and uploader UI across languages", () => {
    const uploaderBn = renderToStaticMarkup(
      createElement(ChatVideoUploader, { lang: "bn", onResult: () => {} }),
    );
    expect(uploaderBn).toContain(HF_MODEL);
    expect(uploaderBn).toContain("ভিডিও বাছুন");

    const basePayload = {
      media_sha256: "a".repeat(64),
      model_version: HF_MODEL,
      processing_ms: 1420,
      media_deleted_at: "2026-12-14T12:00:00Z",
      summary: { en: "summary", bn: "সারাংশ", banglish: "summary" },
      credit_preview: {
        mode: "demo_preview" as const,
        estimated_credits: 4,
        detail: "2 × 2",
        real_credits_deducted: 0 as const,
      },
      persisted_to_db: false as const,
    };

    const realHtml = renderToStaticMarkup(
      createElement(ChatReportCard, {
        lang: "en",
        fileName: "mock-real.mp4",
        result: {
          ...basePayload,
          verdict: "LIKELY_REAL",
          trust_score: 88,
          fake_probability: 0.12,
          real_probability: 0.88,
          report: { verdict: "real", score: 0.12, model_version: HF_MODEL, frames_analyzed: 16 },
        },
      }),
    );
    expect(realHtml).toContain("Likely Real");
    expect(realHtml).toContain("88/100");
    expect(realHtml).toContain("0 deducted");

    const fakeHtml = renderToStaticMarkup(
      createElement(ChatReportCard, {
        lang: "bn",
        fileName: "mock-fake.mp4",
        result: {
          ...basePayload,
          verdict: "LIKELY_FAKE",
          trust_score: 11,
          fake_probability: 0.89,
          real_probability: 0.11,
          report: { verdict: "fake", score: 0.89, model_version: HF_MODEL },
        },
      }),
    );
    expect(fakeHtml).toContain("সম্ভবত ভুয়া");
    expect(fakeHtml).toContain("89.0%");

    const uncertainHtml = renderToStaticMarkup(
      createElement(ChatReportCard, {
        lang: "banglish",
        fileName: "mock-uncertain.webm",
        result: {
          ...basePayload,
          verdict: "UNCERTAIN",
          trust_score: 49,
          fake_probability: 0.51,
          real_probability: 0.49,
          report: { verdict: "uncertain", score: 0.51, model_version: HF_MODEL },
        },
      }),
    );
    expect(uncertainHtml).toContain("Onishchit");
    expect(uncertainHtml).toContain("Model Confidence");
  });
});
