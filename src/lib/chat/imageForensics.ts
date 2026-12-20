// Pure TypeScript image validation, dimension parsing, container forensics, and scoring helpers.
// Keeps image analysis strictly isolated from video detection (`videoDetection.server.ts`).

export const IMAGE_MAX_BYTES = 10 * 1024 * 1024; // 10 MB
export const IMAGE_MAX_MB = 10;
export const IMAGE_MIN_DIMENSION = 32;
export const IMAGE_MAX_DIMENSION = 10000;

export type SupportedImageFormat = "jpeg" | "png" | "webp";
export type SupportedImageMime = "image/jpeg" | "image/png" | "image/webp";

export const ALLOWED_IMAGE_MIME_TYPES: readonly SupportedImageMime[] = [
  "image/jpeg",
  "image/png",
  "image/webp",
];

export const FORMAT_TO_MIME: Record<SupportedImageFormat, SupportedImageMime> = {
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
};

export type ImageAuthenticityAssessment =
  "LIKELY_AI_GENERATED" | "LIKELY_HUMAN_CAPTURED" | "UNCERTAIN" | "INCONCLUSIVE";

export type ImageIndicatorSeverity = "info" | "neutral" | "warning";

export type ImageManipulationIndicator = {
  code: string;
  label_en: string;
  label_bn: string;
  detail_en: string;
  detail_bn: string;
  severity: ImageIndicatorSeverity;
  source: "container_metadata" | "pixel_geometry" | "model_classifier";
};

export type ImageForensicsModelInfo = {
  provider: string;
  adapter_id: string;
  model_id: string;
  license: string;
  commercial_use_allowed: boolean;
  classification_scope:
    "face_deepfake_frame_branch" | "whole_image_ai_vs_human" | "whole_image_deepfake_vs_realism";
  pixel_localization_supported: false;
  inference_status:
    | "completed"
    | "model_loading"
    | "auth_required"
    | "quota_or_payment_required"
    | "upstream_unavailable"
    | "inconclusive_input"
    | "ambiguous_output";
  latency_ms: number;
};

export class ChatImageValidationError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

export function normalizeImageMimeType(rawType: string): string {
  return rawType.split(";")[0].trim().toLowerCase();
}

export function detectImageFormatFromBytes(bytes: Uint8Array): SupportedImageFormat | null {
  if (bytes.length < 12) return null;

  // JPEG: FF D8 FF
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) {
    return "jpeg";
  }

  // PNG: 89 50 4E 47 0D 0A 1A 0A
  if (
    bytes[0] === 0x89 &&
    bytes[1] === 0x50 &&
    bytes[2] === 0x4e &&
    bytes[3] === 0x47 &&
    bytes[4] === 0x0d &&
    bytes[5] === 0x0a &&
    bytes[6] === 0x1a &&
    bytes[7] === 0x0a
  ) {
    return "png";
  }

  // WebP: RIFF <4 bytes> WEBP
  if (
    bytes[0] === 0x52 &&
    bytes[1] === 0x49 &&
    bytes[2] === 0x46 &&
    bytes[3] === 0x46 &&
    bytes[8] === 0x57 &&
    bytes[9] === 0x45 &&
    bytes[10] === 0x42 &&
    bytes[11] === 0x50
  ) {
    return "webp";
  }

  return null;
}

function readU16BE(b: Uint8Array, offset: number): number {
  return (b[offset] << 8) | b[offset + 1];
}

function readU16LE(b: Uint8Array, offset: number): number {
  return b[offset] | (b[offset + 1] << 8);
}

function readU32BE(b: Uint8Array, offset: number): number {
  return ((b[offset] << 24) | (b[offset + 1] << 16) | (b[offset + 2] << 8) | b[offset + 3]) >>> 0;
}

export function parseImageDimensions(
  bytes: Uint8Array,
  format: SupportedImageFormat,
): { width: number; height: number } | null {
  if (format === "png") {
    if (bytes.length < 24) return null;
    // Expect IHDR chunk right after 8-byte PNG signature
    const ihdr =
      bytes[12] === 0x49 && bytes[13] === 0x48 && bytes[14] === 0x44 && bytes[15] === 0x52;
    if (!ihdr) return null;
    const width = readU32BE(bytes, 16);
    const height = readU32BE(bytes, 20);
    return width > 0 && height > 0 ? { width, height } : null;
  }

  if (format === "jpeg") {
    let i = 2;
    while (i + 3 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      while (i < bytes.length && bytes[i] === 0xff) i += 1;
      if (i >= bytes.length) break;
      const marker = bytes[i];
      i += 1;
      if (
        marker === 0xd8 ||
        marker === 0xd9 ||
        marker === 0x00 ||
        (marker >= 0xd0 && marker <= 0xd7)
      ) {
        continue;
      }
      if (i + 1 >= bytes.length) break;
      const segLen = readU16BE(bytes, i);
      if (segLen < 2 || i + segLen > bytes.length) break;

      // SOF0..SOF3, SOF5..SOF7, SOF9..SOF11, SOF13..SOF15
      const isSof =
        (marker >= 0xc0 && marker <= 0xc3) ||
        (marker >= 0xc5 && marker <= 0xc7) ||
        (marker >= 0xc9 && marker <= 0xcb) ||
        (marker >= 0xcd && marker <= 0xcf);
      if (isSof && segLen >= 7 && i + 6 < bytes.length) {
        const height = readU16BE(bytes, i + 3);
        const width = readU16BE(bytes, i + 5);
        return width > 0 && height > 0 ? { width, height } : null;
      }
      i += segLen;
    }
    return null;
  }

  if (format === "webp") {
    if (bytes.length < 30) return null;
    const chunk = String.fromCharCode(bytes[12], bytes[13], bytes[14], bytes[15]);
    if (chunk === "VP8 " && bytes.length >= 30) {
      // Lossy VP8 bitstream keyframe header: 9D 01 2A at offset 23..25
      if (bytes[23] === 0x9d && bytes[24] === 0x01 && bytes[25] === 0x2a) {
        const width = readU16LE(bytes, 26) & 0x3fff;
        const height = readU16LE(bytes, 28) & 0x3fff;
        return width > 0 && height > 0 ? { width, height } : null;
      }
    } else if (chunk === "VP8L" && bytes.length >= 25 && bytes[20] === 0x2f) {
      const b1 = bytes[21];
      const b2 = bytes[22];
      const b3 = bytes[23];
      const b4 = bytes[24];
      const width = 1 + (((b2 & 0x3f) << 8) | b1);
      const height = 1 + (((b4 & 0x0f) << 10) | (b3 << 2) | ((b2 & 0xc0) >> 6));
      return width > 0 && height > 0 ? { width, height } : null;
    } else if (chunk === "VP8X" && bytes.length >= 30) {
      const width = 1 + (bytes[24] | (bytes[25] << 8) | (bytes[26] << 16));
      const height = 1 + (bytes[27] | (bytes[28] << 8) | (bytes[29] << 16));
      return width > 0 && height > 0 ? { width, height } : null;
    }
    return null;
  }

  return null;
}

const METADATA_CHUNK_MAX_BYTES = 262_144;

function extractContainerMetadataText(bytes: Uint8Array, format: SupportedImageFormat): string {
  const decoder = new TextDecoder("latin1");
  const segments: string[] = [];
  let totalRead = 0;

  const pushSlice = (start: number, end: number) => {
    if (start >= end || totalRead >= METADATA_CHUNK_MAX_BYTES) return;
    const boundedEnd = Math.min(end, start + (METADATA_CHUNK_MAX_BYTES - totalRead));
    totalRead += boundedEnd - start;
    segments.push(decoder.decode(bytes.subarray(start, boundedEnd)));
  };

  if (format === "png") {
    let offset = 8;
    while (offset + 8 <= bytes.length && totalRead < METADATA_CHUNK_MAX_BYTES) {
      const chunkLen = readU32BE(bytes, offset);
      const chunkType = String.fromCharCode(
        bytes[offset + 4],
        bytes[offset + 5],
        bytes[offset + 6],
        bytes[offset + 7],
      );
      const dataStart = offset + 8;
      const dataEnd = dataStart + chunkLen;
      if (dataEnd + 4 > bytes.length || chunkLen > bytes.length) break;
      // Inspect only PNG metadata/provenance chunks; skip compressed IDAT pixel payload.
      if (
        chunkType === "tEXt" ||
        chunkType === "iTXt" ||
        chunkType === "zTXt" ||
        chunkType === "eXIf" ||
        chunkType === "caBX"
      ) {
        pushSlice(dataStart, dataEnd);
      }
      if (chunkType === "IEND") break;
      offset = dataEnd + 4;
    }
    return segments.join("\n").toLowerCase();
  }

  if (format === "jpeg") {
    let i = 2;
    while (i + 3 < bytes.length && totalRead < METADATA_CHUNK_MAX_BYTES) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      while (i < bytes.length && bytes[i] === 0xff) i += 1;
      if (i >= bytes.length) break;
      const marker = bytes[i];
      i += 1;
      // Stop before SOS (FF DA) or EOI (FF D9) so compressed entropy data is never scanned.
      if (marker === 0xda || marker === 0xd9) break;
      if (marker === 0xd8 || marker === 0x00 || (marker >= 0xd0 && marker <= 0xd7)) {
        continue;
      }
      if (i + 1 >= bytes.length) break;
      const segLen = readU16BE(bytes, i);
      if (segLen < 2 || i + segLen > bytes.length) break;
      // APP0..APP15 (E0..EF) and COM (FE) carry metadata/EXIF/XMP/C2PA boxes.
      if ((marker >= 0xe0 && marker <= 0xef) || marker === 0xfe) {
        pushSlice(i + 2, i + segLen);
      }
      i += segLen;
    }
    return segments.join("\n").toLowerCase();
  }

  if (format === "webp") {
    let offset = 12;
    while (offset + 8 <= bytes.length && totalRead < METADATA_CHUNK_MAX_BYTES) {
      const chunkId = String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3],
      );
      const chunkSize =
        (bytes[offset + 4] |
          (bytes[offset + 5] << 8) |
          (bytes[offset + 6] << 16) |
          (bytes[offset + 7] << 24)) >>>
        0;
      const dataStart = offset + 8;
      const paddedSize = chunkSize + (chunkSize % 2);
      const nextOffset = dataStart + paddedSize;
      if (dataStart + chunkSize > bytes.length || nextOffset < offset) break;
      // Skip VP8/VP8L compressed image bitstreams; scan EXIF and XMP metadata chunks only.
      if (chunkId === "EXIF" || chunkId === "XMP ") {
        pushSlice(dataStart, dataStart + chunkSize);
      }
      offset = nextOffset;
    }
    return segments.join("\n").toLowerCase();
  }

  return "";
}

export function inspectImageContainerSignals(
  bytes: Uint8Array,
  format: SupportedImageFormat,
): {
  indicators: ImageManipulationIndicator[];
  hasAiGeneratorMetadata: boolean;
  hasEditorMetadata: boolean;
  hasC2paCredentials: boolean;
  hasExifCameraBlock: boolean;
} {
  const scan = extractContainerMetadataText(bytes, format);
  const indicators: ImageManipulationIndicator[] = [];

  const aiToolMatches: Array<[RegExp, string]> = [
    [/\bcomfyui\b/, "ComfyUI"],
    [/automatic1111|sd-webui/, "AUTOMATIC1111"],
    [/stable\s*diffusion/, "Stable Diffusion"],
    [/\bmidjourney\b/, "Midjourney"],
    [/\bdall[- ]?e\b/, "DALL-E"],
    [/adobe\s+firefly/, "Adobe Firefly"],
    [/\bblack\s*forest\s*labs\b|\bflux[.\-_ ]?1\b/, "FLUX"],
    [/\bimagen\b/, "Google Imagen"],
  ];
  const matchedAiTools = aiToolMatches.filter(([re]) => re.test(scan)).map(([, name]) => name);

  if (matchedAiTools.length > 0) {
    indicators.push({
      code: "ai_generator_metadata_tag",
      label_en: "AI Generator Metadata Present",
      label_bn: "এআই জেনারেটর মেটাডেটা পাওয়া গেছে",
      detail_en: `Container metadata chunks reference ${matchedAiTools.join(", ")}. Metadata tags are informative provenance signals only and are not standalone proof of manipulation (tags can be edited, inherited, or stripped).`,
      detail_bn: `ফাইলের মেটাডেটা চাঙ্কে ${matchedAiTools.join(", ")} উল্লেখ পাওয়া গেছে। মেটাডেটা কেবল একটি সহায়ক সংকেত, এককভাবে চূড়ান্ত প্রমাণ নয়।`,
      severity: "warning",
      source: "container_metadata",
    });
  }

  const editorMatches: Array<[RegExp, string]> = [
    [/adobe\s+photoshop/, "Adobe Photoshop"],
    [/adobe\s+lightroom/, "Adobe Lightroom"],
    [/\bgimp\b/, "GIMP"],
    [/\bphotopea\b/, "Photopea"],
    [/\bsnapseed\b/, "Snapseed"],
    [/\bpicsart\b/, "PicsArt"],
    [/\bcanva\b/, "Canva"],
    [/\btopaz\b/, "Topaz Labs"],
    [/xmp(?:mm)?:history|stEvt:action/i, "XMP Edit History"],
  ];
  const matchedEditors = editorMatches.filter(([re]) => re.test(scan)).map(([, name]) => name);

  if (matchedEditors.length > 0) {
    indicators.push({
      code: "editing_software_trace",
      label_en: "Post-Processing Software Trace",
      label_bn: "ইমেজ এডিটিং সফটওয়্যার চিহ্ন",
      detail_en: `Container metadata references ${matchedEditors.join(", ")}. Standard photo editing tools are common in legitimate workflows and do not by themselves prove deceptive manipulation.`,
      detail_bn: `মেটাডেটায় ${matchedEditors.join(", ")} উল্লেখ রয়েছে। স্বাভাবিক সম্পাদনাতেও এটি থাকতে পারে এবং এককভাবে প্রতারণার প্রমাণ নয়।`,
      severity: "info",
      source: "container_metadata",
    });
  }

  const hasC2paCredentials = /\bc2pa\b|\bc2ma\b|\bjumb\b|\bcabx\b/.test(scan);
  if (hasC2paCredentials) {
    indicators.push({
      code: "c2pa_marker_present",
      label_en: "C2PA / Content Credentials Marker",
      label_bn: "C2PA / কন্টেন্ট ক্রেডেনশিয়াল চিহ্ন",
      detail_en:
        "Embedded C2PA / JUMBF provenance box markers were found in container bytes (cryptographic manifest chain not verified offline).",
      detail_bn:
        "ফাইলে C2PA / JUMBF প্রভেন্যান্স মার্কার পাওয়া গেছে (অফলাইন ক্রিপ্টোগ্রাফিক চেইন যাচাই করা হয়নি)।",
      severity: "info",
      source: "container_metadata",
    });
  }

  const hasExifBlock =
    scan.includes("exif\u0000\u0000") || (format === "png" && scan.includes("exif"));
  indicators.push({
    code: hasExifBlock ? "exif_metadata_present" : "exif_metadata_absent",
    label_en: hasExifBlock ? "EXIF Metadata Block Present" : "Camera EXIF Metadata Absent",
    label_bn: hasExifBlock ? "EXIF মেটাডেটা উপস্থিত" : "ক্যামেরা EXIF মেটাডেটা অনুপস্থিত",
    detail_en: hasExifBlock
      ? "Container retains an EXIF header block (note: EXIF tags can be copied or forged)."
      : "No camera EXIF header found. Messaging apps, social platforms, screenshots, and AI exports commonly strip EXIF, so absence alone is inconclusive.",
    detail_bn: hasExifBlock
      ? "ফাইলে EXIF হেডার রয়েছে (মনে রাখবেন: EXIF তথ্য সম্পাদনা বা কপি করা সম্ভব)।"
      : "ক্যামেরা EXIF হেডার পাওয়া যায়নি। সোশ্যাল মিডিয়া বা স্ক্রিনশটেও EXIF মুছে যায়, তাই এটি এককভাবে প্রতারণার প্রমাণ নয়।",
    severity: "neutral",
    source: "container_metadata",
  });

  if (format === "jpeg") {
    let progressiveDetected = false;
    let dqtCount = 0;
    let i = 2;
    while (i + 3 < bytes.length) {
      if (bytes[i] !== 0xff) {
        i += 1;
        continue;
      }
      while (i < bytes.length && bytes[i] === 0xff) i += 1;
      if (i >= bytes.length) break;
      const marker = bytes[i];
      i += 1;
      if (
        marker === 0xd8 ||
        marker === 0xd9 ||
        marker === 0x00 ||
        (marker >= 0xd0 && marker <= 0xd7)
      ) {
        continue;
      }
      if (i + 1 >= bytes.length) break;
      const segLen = readU16BE(bytes, i);
      if (segLen < 2 || i + segLen > bytes.length) break;
      if (marker === 0xdb) dqtCount += 1;
      if (marker === 0xc2) progressiveDetected = true;
      i += segLen;
    }
    if (dqtCount > 0 || progressiveDetected) {
      indicators.push({
        code: "jpeg_encoding_structure",
        label_en: "JPEG Encoding Structure",
        label_bn: "JPEG এনকোডিং কাঠামো",
        detail_en: `Detected ${dqtCount} DQT marker(s), ${progressiveDetected ? "progressive (SOF2)" : "baseline (SOF0/other)"} encoding.`,
        detail_bn: `${dqtCount}টি DQT মার্কার এবং ${progressiveDetected ? "প্রগ্রেসিভ (SOF2)" : "বেসলাইন"} এনকোডিং পাওয়া গেছে।`,
        severity: "neutral",
        source: "container_metadata",
      });
    }
  }

  return {
    indicators,
    hasAiGeneratorMetadata: matchedAiTools.length > 0,
    hasEditorMetadata: matchedEditors.length > 0,
    hasC2paCredentials,
    hasExifCameraBlock: hasExifBlock,
  };
}

const AI_LABELS = new Set([
  "ai",
  "ai-generated",
  "ai_generated",
  "artificial",
  "fake",
  "deepfake",
  "synthetic",
  "generated",
]);

const HUMAN_LABELS = new Set(["hum", "human", "real", "realism", "natural", "authentic", "camera"]);

export function mapImageClassificationScores(scores: Array<{ label: string; score: number }>): {
  status: "mapped" | "ambiguous";
  aiProbability: number | null;
  humanProbability: number | null;
  confidence: number | null;
  assessment: ImageAuthenticityAssessment;
} {
  let aiProb: number | null = null;
  let humanProb: number | null = null;

  for (const item of scores) {
    if (typeof item?.label !== "string" || !Number.isFinite(item?.score)) continue;
    const normLabel = item.label.trim().toLowerCase();
    const clamped = Math.max(0, Math.min(1, item.score));
    if (AI_LABELS.has(normLabel)) {
      aiProb = aiProb === null ? clamped : Math.max(aiProb, clamped);
    } else if (HUMAN_LABELS.has(normLabel)) {
      humanProb = humanProb === null ? clamped : Math.max(humanProb, clamped);
    }
  }

  if (aiProb === null && humanProb !== null) {
    aiProb = Number((1 - humanProb).toFixed(4));
  } else if (humanProb === null && aiProb !== null) {
    humanProb = Number((1 - aiProb).toFixed(4));
  }

  if (aiProb === null || humanProb === null) {
    return {
      status: "ambiguous",
      aiProbability: null,
      humanProbability: null,
      confidence: null,
      assessment: "UNCERTAIN",
    };
  }

  const normalizedAi = Number(aiProb.toFixed(4));
  const normalizedHuman = Number(humanProb.toFixed(4));
  const confidence = Number(Math.max(normalizedAi, normalizedHuman).toFixed(4));

  let assessment: ImageAuthenticityAssessment = "UNCERTAIN";
  if (normalizedAi >= 0.6) {
    assessment = "LIKELY_AI_GENERATED";
  } else if (normalizedAi <= 0.4) {
    assessment = "LIKELY_HUMAN_CAPTURED";
  }

  return {
    status: "mapped",
    aiProbability: normalizedAi,
    humanProbability: normalizedHuman,
    confidence,
    assessment,
  };
}
