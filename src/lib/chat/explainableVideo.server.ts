import {
  parseExplainableVideoResponse,
  type ExplainableVideoAnalysis,
} from "@/lib/chat/videoTemporal";

const DEFAULT_SPACE_URL = "https://aahsann-verifai-deepfake-detector.hf.space";

export async function callExplainableVideoEndpoint(
  file: File,
  options?: {
    spaceUrl?: string;
    fetchFn?: typeof fetch;
    timeoutMs?: number;
  },
): Promise<ExplainableVideoAnalysis> {
  const spaceUrl = (options?.spaceUrl ?? process.env.HF_SPACE_URL ?? DEFAULT_SPACE_URL)
    .trim()
    .replace(/\/+$/, "");
  const fetchFn = options?.fetchFn ?? fetch;
  const timeoutMs = options?.timeoutMs ?? 20_000;

  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);

  try {
    const form = new FormData();
    form.append("files", file, file.name || "video.mp4");

    const uploadRes = await fetchFn(`${spaceUrl}/gradio_api/upload`, {
      method: "POST",
      body: form,
      signal: ctrl.signal,
    });
    if (!uploadRes.ok) {
      return {
        status: "unavailable",
        reason: `Explainable upload failed (${uploadRes.status}).`,
        frames: [],
      };
    }
    const uploadedPaths = (await uploadRes.json()) as string[];
    const serverPath = uploadedPaths?.[0];
    if (!serverPath) {
      return { status: "unavailable", reason: "No uploaded path returned.", frames: [] };
    }

    const callRes = await fetchFn(`${spaceUrl}/gradio_api/call/analyze_explainable`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        data: [{ video: { path: serverPath, meta: { _type: "gradio.FileData" } } }],
      }),
      signal: ctrl.signal,
    });
    if (!callRes.ok) {
      return {
        status: "unavailable",
        reason: `Explainable call failed (${callRes.status}).`,
        frames: [],
      };
    }
    const { event_id } = (await callRes.json()) as { event_id?: string };
    if (!event_id) {
      return { status: "unavailable", reason: "Missing Gradio event_id.", frames: [] };
    }

    const sseRes = await fetchFn(`${spaceUrl}/gradio_api/call/analyze_explainable/${event_id}`, {
      method: "GET",
      signal: ctrl.signal,
    });
    if (!sseRes.ok) {
      return {
        status: "unavailable",
        reason: `Explainable SSE failed (${sseRes.status}).`,
        frames: [],
      };
    }
    const sseText = await sseRes.text();
    const lines = sseText.split(/\r?\n/);
    const completeIdx = lines.findIndex((l) => l.trim() === "event: complete");
    const dataLine =
      completeIdx >= 0
        ? lines.slice(completeIdx + 1).find((l) => l.startsWith("data: "))
        : lines.reverse().find((l) => l.startsWith("data: "));
    if (!dataLine) {
      return { status: "unavailable", reason: "Empty explainable SSE stream.", frames: [] };
    }
    const parsed = JSON.parse(dataLine.slice(6)) as unknown;
    const rawItem = Array.isArray(parsed) ? parsed[0] : parsed;
    const normalized = typeof rawItem === "string" ? JSON.parse(rawItem) : rawItem;
    return parseExplainableVideoResponse(normalized);
  } catch {
    return {
      status: "unavailable",
      reason: "Explainable analysis timed out or failed.",
      frames: [],
    };
  } finally {
    clearTimeout(timer);
  }
}
