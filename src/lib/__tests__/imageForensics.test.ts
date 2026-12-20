import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChatImageReportCard } from "../../components/chat/ChatImageReportCard";
import { ChatImageUploader } from "../../components/chat/ChatImageUploader";
import {
  ChatImageValidationError,
  detectImageFormatFromBytes,
  IMAGE_MAX_BYTES,
  inspectImageContainerSignals,
  mapImageClassificationScores,
  parseImageDimensions,
} from "../chat/imageForensics";
import {
  analyzeChatImageInMemory,
  createFastApiImageSpaceAdapter,
  createHfRouterDualImageAdapter,
  createVerifaiSpaceImageAdapter,
  HF_ROUTER_DUAL_MODELS,
  VERIFAI_UNIFIED_IMAGE_MODEL,
} from "../chat/imageForensics.server";

function concatBytes(...chunks: Uint8Array[]): Uint8Array<ArrayBuffer> {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(new ArrayBuffer(total));
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function makePngChunk(type: string, data: Uint8Array): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(12 + data.length));
  const len = data.length;
  out[0] = (len >>> 24) & 0xff;
  out[1] = (len >>> 16) & 0xff;
  out[2] = (len >>> 8) & 0xff;
  out[3] = len & 0xff;
  out[4] = type.charCodeAt(0);
  out[5] = type.charCodeAt(1);
  out[6] = type.charCodeAt(2);
  out[7] = type.charCodeAt(3);
  out.set(data, 8);
  return out;
}

function makePngBytes(
  width: number,
  height: number,
  options?: { textChunk?: string; idatNoise?: string },
): Uint8Array<ArrayBuffer> {
  const sig = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = new Uint8Array(13);
  ihdrData[0] = (width >>> 24) & 0xff;
  ihdrData[1] = (width >>> 16) & 0xff;
  ihdrData[2] = (width >>> 8) & 0xff;
  ihdrData[3] = width & 0xff;
  ihdrData[4] = (height >>> 24) & 0xff;
  ihdrData[5] = (height >>> 16) & 0xff;
  ihdrData[6] = (height >>> 8) & 0xff;
  ihdrData[7] = height & 0xff;
  ihdrData[8] = 8; // bit depth
  ihdrData[9] = 2; // RGB
  const chunks: Uint8Array[] = [sig, makePngChunk("IHDR", ihdrData)];
  if (options?.textChunk) {
    chunks.push(makePngChunk("tEXt", new TextEncoder().encode(options.textChunk)));
  }
  if (options?.idatNoise) {
    chunks.push(makePngChunk("IDAT", new TextEncoder().encode(options.idatNoise)));
  }
  chunks.push(makePngChunk("IEND", new Uint8Array(0)));
  return concatBytes(...chunks);
}

function makeJpegBytes(
  width: number,
  height: number,
  extraComment?: string,
): Uint8Array<ArrayBuffer> {
  const soi = new Uint8Array([0xff, 0xd8]);
  // DQT segment: FF DB 00 04 00 00
  const dqt = new Uint8Array([0xff, 0xdb, 0x00, 0x04, 0x00, 0x00]);
  // SOF0 segment: FF C0 00 0B 08 <H_hi> <H_lo> <W_hi> <W_lo> 01 01 11 00
  const sof0 = new Uint8Array([
    0xff,
    0xc0,
    0x00,
    0x0b,
    0x08,
    (height >> 8) & 0xff,
    height & 0xff,
    (width >> 8) & 0xff,
    width & 0xff,
    0x01,
    0x01,
    0x11,
    0x00,
  ]);
  const commentBytes = extraComment
    ? concatBytes(
        new Uint8Array([0xff, 0xfe, 0x00, extraComment.length + 2]),
        new TextEncoder().encode(extraComment),
      )
    : new Uint8Array(0);
  const eoi = new Uint8Array([0xff, 0xd9]);
  return concatBytes(soi, dqt, commentBytes, sof0, eoi);
}

function makeWebpLossyBytes(width: number, height: number): Uint8Array {
  // RIFF (4) + size (4) + WEBP (4) + "VP8 " (4) + chunkSize (4) + frameTag(3) + 9D 01 2A + w(2) + h(2)
  const buf = new Uint8Array(30);
  buf.set([0x52, 0x49, 0x46, 0x46], 0); // RIFF
  buf.set([0x57, 0x45, 0x42, 0x50], 8); // WEBP
  buf.set([0x56, 0x50, 0x38, 0x20], 12); // VP8
  buf.set([0x9d, 0x01, 0x2a], 23);
  buf[26] = width & 0xff;
  buf[27] = (width >> 8) & 0x3f;
  buf[28] = height & 0xff;
  buf[29] = (height >> 8) & 0x3f;
  return buf;
}

describe("Image format detection, geometry parsing & container forensics", () => {
  it("detects valid JPEG, PNG, and WebP magic bytes and parses dimensions", () => {
    const png = makePngBytes(1280, 720);
    expect(detectImageFormatFromBytes(png)).toBe("png");
    expect(parseImageDimensions(png, "png")).toEqual({ width: 1280, height: 720 });

    const jpg = makeJpegBytes(1920, 1080);
    expect(detectImageFormatFromBytes(jpg)).toBe("jpeg");
    expect(parseImageDimensions(jpg, "jpeg")).toEqual({ width: 1920, height: 1080 });

    const webp = makeWebpLossyBytes(640, 480);
    expect(detectImageFormatFromBytes(webp)).toBe("webp");
    expect(parseImageDimensions(webp, "webp")).toEqual({ width: 640, height: 480 });

    expect(detectImageFormatFromBytes(new TextEncoder().encode("not an image"))).toBeNull();
  });

  it("extracts factual metadata chunk indicators without false positives from pixel streams", () => {
    const aiPng = makePngBytes(512, 512, { textChunk: "parameters\0ComfyUI workflow prompt" });
    const aiSignals = inspectImageContainerSignals(aiPng, "png");
    expect(aiSignals.hasAiGeneratorMetadata).toBe(true);
    expect(aiSignals.indicators.some((i) => i.code === "ai_generator_metadata_tag")).toBe(true);
    expect(aiSignals.indicators.some((i) => i.code === "exif_metadata_absent")).toBe(true);

    // Compressed IDAT payload accidentally containing ASCII words must NOT trigger metadata false positives
    const cleanPngWithNoiseIdat = makePngBytes(512, 512, {
      idatNoise: "ComfyUI Adobe Photoshop c2pa",
    });
    const cleanSignals = inspectImageContainerSignals(cleanPngWithNoiseIdat, "png");
    expect(cleanSignals.hasAiGeneratorMetadata).toBe(false);
    expect(cleanSignals.hasEditorMetadata).toBe(false);
    expect(cleanSignals.hasC2paCredentials).toBe(false);

    const editedJpg = makeJpegBytes(1024, 768, "Exif\u0000\u0000 Adobe Photoshop c2pa");
    const editSignals = inspectImageContainerSignals(editedJpg, "jpeg");
    expect(editSignals.hasEditorMetadata).toBe(true);
    expect(editSignals.hasC2paCredentials).toBe(true);
    expect(editSignals.hasExifCameraBlock).toBe(true);
    expect(editSignals.indicators.some((i) => i.code === "jpeg_encoding_structure")).toBe(true);
  });

  it("maps open-source Apache-2.0 model labels and flags ambiguous bands safely", () => {
    expect(
      mapImageClassificationScores([
        { label: "ai", score: 0.91 },
        { label: "hum", score: 0.09 },
      ]),
    ).toMatchObject({
      status: "mapped",
      assessment: "LIKELY_AI_GENERATED",
      aiProbability: 0.91,
    });

    expect(
      mapImageClassificationScores([
        { label: "Realism", score: 0.87 },
        { label: "Deepfake", score: 0.13 },
      ]),
    ).toMatchObject({
      status: "mapped",
      assessment: "LIKELY_HUMAN_CAPTURED",
      aiProbability: 0.13,
    });

    expect(
      mapImageClassificationScores([
        { label: "AI-generated", score: 0.52 },
        { label: "human", score: 0.48 },
      ]),
    ).toMatchObject({
      status: "mapped",
      assessment: "UNCERTAIN",
    });

    expect(
      mapImageClassificationScores([
        { label: "LABEL_0", score: 0.8 },
        { label: "LABEL_1", score: 0.2 },
      ]),
    ).toMatchObject({
      status: "ambiguous",
      aiProbability: null,
      assessment: "UNCERTAIN",
    });
  });
});

describe("In-memory AI image forensics service & pluggable HF adapters", () => {
  it("rejects empty, unsupported, spoofed-header, undersized, and oversized files", async () => {
    const mockAdapter = createVerifaiSpaceImageAdapter({
      fetchFn: async () => new Response("{}", { status: 200 }),
    });

    const empty = new File([], "empty.png", { type: "image/png" });
    await expect(
      analyzeChatImageInMemory({ file: empty }, { adapter: mockAdapter }),
    ).rejects.toThrow(ChatImageValidationError);

    const gif = new File(
      [new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61]).buffer],
      "anim.gif",
      {
        type: "image/gif",
      },
    );
    await expect(
      analyzeChatImageInMemory({ file: gif }, { adapter: mockAdapter }),
    ).rejects.toMatchObject({ status: 415 });

    const spoofedJpg = new File(
      [new TextEncoder().encode("<html>fake</html>").buffer],
      "spoof.jpg",
      {
        type: "image/jpeg",
      },
    );
    await expect(
      analyzeChatImageInMemory({ file: spoofedJpg }, { adapter: mockAdapter }),
    ).rejects.toMatchObject({ status: 415 });

    const mimeMismatch = new File([makePngBytes(200, 200)], "wrong.jpg", { type: "image/jpeg" });
    await expect(
      analyzeChatImageInMemory({ file: mimeMismatch }, { adapter: mockAdapter }),
    ).rejects.toMatchObject({ status: 415 });

    const tiny = new File([makePngBytes(16, 16)], "tiny.png", { type: "image/png" });
    await expect(
      analyzeChatImageInMemory({ file: tiny }, { adapter: mockAdapter }),
    ).rejects.toMatchObject({ status: 422 });

    const tooLarge = {
      name: "huge.png",
      type: "image/png",
      size: IMAGE_MAX_BYTES + 1,
      arrayBuffer: async () => new ArrayBuffer(0),
    } as unknown as File;
    await expect(
      analyzeChatImageInMemory({ file: tooLarge }, { adapter: mockAdapter }),
    ).rejects.toMatchObject({ status: 413 });
  });

  it("handles real face, manipulated face, non-face INCONCLUSIVE, and temporal-only Space fallback without fabrication", async () => {
    const pngFile = new File([makePngBytes(1024, 1024)], "sample.png", { type: "image/png" });

    function makeMockSpaceFetch(opts: {
      hasImageEndpoint?: boolean;
      ssePayload?: unknown;
      configStatus?: number;
    }): typeof fetch {
      return async (input) => {
        const url = String(input);
        if (url.endsWith("/config")) {
          if (opts.configStatus && opts.configStatus !== 200) {
            return new Response("err", { status: opts.configStatus });
          }
          return new Response(
            JSON.stringify({
              dependencies: [
                { api_name: "analyze", inputs: [2, 3] },
                ...(opts.hasImageEndpoint !== false
                  ? [{ api_name: "analyze_image", inputs: [10, 11] }]
                  : []),
              ],
              components: [
                { id: 2, type: "file" },
                { id: 10, type: "file" },
              ],
            }),
            { status: 200 },
          );
        }
        if (url.endsWith("/gradio_api/upload")) {
          return new Response(JSON.stringify(["/tmp/gradio/uploaded.png"]), { status: 200 });
        }
        if (url.endsWith("/gradio_api/call/analyze_image")) {
          return new Response(JSON.stringify({ event_id: "evt_123" }), { status: 200 });
        }
        if (url.endsWith("/gradio_api/call/analyze_image/evt_123")) {
          return new Response(`event: complete\ndata: ${JSON.stringify(opts.ssePayload)}\n\n`, {
            status: 200,
          });
        }
        throw new Error(`Unexpected URL called: ${url}`);
      };
    }

    // 1. Manipulated / deepfake face image via unified Space /analyze_image
    const fakeRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createVerifaiSpaceImageAdapter({
          fetchFn: makeMockSpaceFetch({
            ssePayload: [
              {
                label: "FAKE",
                confidences: [
                  { label: "FAKE", score: 0.91 },
                  { label: "REAL", score: 0.09 },
                ],
              },
              {
                status: "success",
                prediction: "FAKE",
                fake_probability: 0.91,
                real_probability: 0.09,
                face_cropped: true,
                modalities_used: ["frame"],
              },
            ],
          }),
        }),
      },
    );
    expect(fakeRes.authenticity_assessment).toBe("LIKELY_AI_GENERATED");
    expect(fakeRes.ai_generated_probability).toBe(0.91);
    expect(fakeRes.model_info.model_id).toBe(VERIFAI_UNIFIED_IMAGE_MODEL.modelId);
    expect(fakeRes.model_info.classification_scope).toBe("face_deepfake_frame_branch");
    expect(fakeRes.model_info.pixel_localization_supported).toBe(false);
    expect(fakeRes.persisted_to_db).toBe(false);
    expect(fakeRes.credit_preview.real_credits_deducted).toBe(0);
    expect(fakeRes.media_sha256).toHaveLength(64);

    // 2. Real face image via unified Space /analyze_image
    const realRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createVerifaiSpaceImageAdapter({
          fetchFn: makeMockSpaceFetch({
            ssePayload: [
              {
                label: "REAL",
                confidences: [
                  { label: "REAL", score: 0.92 },
                  { label: "FAKE", score: 0.08 },
                ],
              },
              {
                status: "success",
                prediction: "REAL",
                fake_probability: 0.08,
                real_probability: 0.92,
                face_cropped: true,
                modalities_used: ["frame"],
              },
            ],
          }),
        }),
      },
    );
    expect(realRes.authenticity_assessment).toBe("LIKELY_HUMAN_CAPTURED");
    expect(realRes.human_probability).toBe(0.92);

    // 3. Normal / non-face photograph -> Space returns inconclusive -> INCONCLUSIVE (no fabrication!)
    const noFaceRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createVerifaiSpaceImageAdapter({
          fetchFn: makeMockSpaceFetch({
            ssePayload: [
              null,
              {
                status: "inconclusive",
                reason: "no_face_detected",
                prediction: "INCONCLUSIVE",
                face_cropped: false,
                message: "No face detected for face-deepfake screening; returning INCONCLUSIVE.",
              },
            ],
          }),
        }),
      },
    );
    expect(noFaceRes.authenticity_assessment).toBe("INCONCLUSIVE");
    expect(noFaceRes.ai_generated_probability).toBeNull();
    expect(noFaceRes.confidence).toBeNull();
    expect(noFaceRes.model_info.inference_status).toBe("inconclusive_input");

    // 4. Space exposing ONLY temporal video /analyze -> refuses temporal fabrication, returns INCONCLUSIVE
    const temporalOnlyRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createVerifaiSpaceImageAdapter({
          fetchFn: makeMockSpaceFetch({ hasImageEndpoint: false }),
        }),
      },
    );
    expect(temporalOnlyRes.authenticity_assessment).toBe("INCONCLUSIVE");
    expect(temporalOnlyRes.ai_generated_probability).toBeNull();
    expect(temporalOnlyRes.model_info.inference_status).toBe("upstream_unavailable");

    // 5. Cold start / unavailable (503) -> honest INCONCLUSIVE
    const coldRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createVerifaiSpaceImageAdapter({
          fetchFn: makeMockSpaceFetch({ configStatus: 503 }),
        }),
      },
    );
    expect(coldRes.authenticity_assessment).toBe("INCONCLUSIVE");
    expect(coldRes.model_info.inference_status).toBe("model_loading");
  });

  it("renders ChatImageUploader and ChatImageReportCard with preview, heatmap, and face assessment", () => {
    const upBn = renderToStaticMarkup(
      createElement(ChatImageUploader, { lang: "bn", onResult: () => {} }),
    );
    expect(upBn).toContain("ছবি বাছুন");
    expect(upBn).toContain("VerifAI Checkpoint");
    expect(upBn).not.toContain("Coming Soon");

    const inconclusiveHtml = renderToStaticMarkup(
      createElement(ChatImageReportCard, {
        lang: "en",
        fileName: "photo.webp",
        previewUrl: "blob:http://localhost/sample-preview",
        result: {
          authenticity_assessment: "INCONCLUSIVE",
          ai_generated_probability: null,
          manipulation_probability: null,
          human_probability: null,
          confidence: null,
          face_manipulation_assessment: {
            status: "no_face_or_inconclusive",
            label_en: "No Face Detected / Inconclusive",
            label_bn: "মুখমণ্ডল পাওয়া যায়নি / অমীমাংসিত",
            detail_en: "No detectable face met threshold.",
            detail_bn: "মুখমণ্ডল পাওয়া যায়নি।",
          },
          heatmap: {
            rows: 2,
            cols: 2,
            cells: [0.2, 0.85, 0.1, 0.4],
            method: "spatial_laplacian_energy",
            disclaimer_en: "Client-side spatial high-frequency variance overlay.",
            disclaimer_bn: "স্প্যাশিয়াল হাই-ফ্রিকোয়েন্সি ওভারলে।",
          },
          format: "webp",
          mime_type: "image/webp",
          width: 640,
          height: 480,
          bytes: 4096,
          media_sha256: "b".repeat(64),
          media_deleted_at: "2026-12-14T15:00:00Z",
          processing_ms: 45,
          manipulation_indicators: [
            {
              code: "model_inconclusive_input",
              label_en: "Model Inference Unavailable (No Score Fabricated)",
              label_bn: "মডেল ইনফারেন্স অনুপলব্ধ",
              detail_en: "No face detected.",
              detail_bn: "মুখমণ্ডল পাওয়া যায়নি।",
              severity: "warning",
              source: "model_classifier",
            },
          ],
          limitations: {
            en: ["Face deepfake frame branch only."],
            bn: ["শুধুমাত্র ফেস-ডিপফেক ফ্রেম শাখা।"],
          },
          model_info: {
            provider: "Hugging Face Space (aahsann/verifai-deepfake-detector)",
            adapter_id: "hf-space-verifai-frame",
            model_id: "aahsann/verifai-deepfake-detector",
            license: "VerifAI Research Checkpoint",
            commercial_use_allowed: false,
            classification_scope: "face_deepfake_frame_branch",
            pixel_localization_supported: false,
            inference_status: "inconclusive_input",
            latency_ms: 45,
          },
          summary: { en: "Inconclusive", bn: "অমীমাংসিত", banglish: "Inconclusive" },
          credit_preview: {
            mode: "demo_preview",
            estimated_credits: 1,
            detail: "0.3 MP",
            real_credits_deducted: 0,
          },
          persisted_to_db: false,
        },
      }),
    );

    expect(inconclusiveHtml).toContain("Inconclusive");
    expect(inconclusiveHtml).toContain("Unavailable");
    expect(inconclusiveHtml).toContain("0 deducted");
    expect(inconclusiveHtml).toContain("VerifAI Research Checkpoint");
  });

  it("handles dual-model FastAPI Space responses, disagreement, and POSSIBLE_MANIPULATION without merging scores", async () => {
    const pngFile = new File([makePngBytes(512, 512)], "edited.png", { type: "image/png" });

    // Missing URL -> INCONCLUSIVE without calling fetch
    let called = false;
    const noUrlRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createFastApiImageSpaceAdapter({
          spaceUrl: "",
          fetchFn: async () => {
            called = true;
            return new Response("{}", { status: 200 });
          },
        }),
      },
    );
    expect(called).toBe(false);
    expect(noUrlRes.forensic_verdict).toBe("INCONCLUSIVE");

    // Model disagreement: low AI-generated prob (0.14), high manipulation prob (0.87) -> POSSIBLE_MANIPULATION
    const manipRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createFastApiImageSpaceAdapter({
          spaceUrl: "https://example-image-space.hf.space",
          fetchFn: async () =>
            new Response(
              JSON.stringify({
                status: "completed",
                verdict: "POSSIBLE_MANIPULATION",
                disagreement: true,
                ai_generated: { ai_probability: 0.14, human_probability: 0.86 },
                manipulation_screening: { manipulation_probability: 0.87 },
                localization: {
                  supported: false,
                  reason: "Whole-image CPU classifiers only.",
                },
              }),
              { status: 200 },
            ),
        }),
      },
    );
    expect(manipRes.forensic_verdict).toBe("POSSIBLE_MANIPULATION");
    expect(manipRes.model_disagreement).toBe(true);
    expect(manipRes.ai_generated_probability).toBe(0.14);
    expect(manipRes.manipulation_probability).toBe(0.87);
    expect(manipRes.localization?.supported).toBe(false);
    expect(manipRes.credit_preview.real_credits_deducted).toBe(0);
  });

  it("runs dual-model HF Inference Router independently and handles auth, quota (402), 429, and 503 safely", async () => {
    const pngFile = new File([makePngBytes(512, 512)], "router-test.png", { type: "image/png" });

    // 1. Missing HF_API_TOKEN -> fast-fails cleanly as INCONCLUSIVE without calling fetch
    let called = false;
    const missingTokRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createHfRouterDualImageAdapter({
          token: null,
          fetchFn: async () => {
            called = true;
            return new Response("[]", { status: 200 });
          },
        }),
      },
    );
    expect(called).toBe(false);
    expect(missingTokRes.forensic_verdict).toBe("INCONCLUSIVE");
    expect(missingTokRes.model_info.inference_status).toBe("auth_required");

    // 2. Original camera photo -> LIKELY_AUTHENTIC
    const authRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createHfRouterDualImageAdapter({
          token: "hf_test_router_token",
          fetchFn: async (input) => {
            const u = String(input);
            if (u === HF_ROUTER_DUAL_MODELS.aiGenerated.endpointUrl) {
              return new Response(
                JSON.stringify([
                  { label: "hum", score: 0.94 },
                  { label: "ai", score: 0.06 },
                ]),
                { status: 200 },
              );
            }
            return new Response(
              JSON.stringify([
                { label: "Realism", score: 0.91 },
                { label: "Deepfake", score: 0.09 },
              ]),
              { status: 200 },
            );
          },
        }),
      },
    );
    expect(authRes.forensic_verdict).toBe("LIKELY_AUTHENTIC");
    expect(authRes.ai_generated_probability).toBe(0.06);
    expect(authRes.manipulation_probability).toBe(0.09);
    expect(authRes.model_disagreement).toBe(false);

    // 3. Disagreement (AI-gen=0.15, Manipulation=0.86) -> POSSIBLE_MANIPULATION + model_disagreement
    const disagreeRes = await analyzeChatImageInMemory(
      { file: pngFile },
      {
        adapter: createHfRouterDualImageAdapter({
          token: "hf_test_router_token",
          fetchFn: async (input) => {
            const u = String(input);
            if (u === HF_ROUTER_DUAL_MODELS.aiGenerated.endpointUrl) {
              return new Response(
                JSON.stringify([
                  { label: "ai", score: 0.15 },
                  { label: "hum", score: 0.85 },
                ]),
                { status: 200 },
              );
            }
            return new Response(
              JSON.stringify([
                { label: "Deepfake", score: 0.86 },
                { label: "Realism", score: 0.14 },
              ]),
              { status: 200 },
            );
          },
        }),
      },
    );
    expect(disagreeRes.forensic_verdict).toBe("POSSIBLE_MANIPULATION");
    expect(disagreeRes.model_disagreement).toBe(true);
    expect(disagreeRes.ai_generated_probability).toBe(0.15);
    expect(disagreeRes.manipulation_probability).toBe(0.86);

    // 4. Error statuses 401 / 402 / 429 / 503 -> INCONCLUSIVE without fabricating scores
    for (const [status, expectedStatus] of [
      [401, "auth_required"],
      [402, "quota_or_payment_required"],
      [429, "upstream_unavailable"],
      [503, "model_loading"],
    ] as const) {
      const errRes = await analyzeChatImageInMemory(
        { file: pngFile },
        {
          adapter: createHfRouterDualImageAdapter({
            token: "hf_test_router_token",
            fetchFn: async () => new Response("err", { status }),
          }),
        },
      );
      expect(errRes.forensic_verdict).toBe("INCONCLUSIVE");
      expect(errRes.ai_generated_probability).toBeNull();
      expect(errRes.model_info.inference_status).toBe(expectedStatus);
    }
  });
});
