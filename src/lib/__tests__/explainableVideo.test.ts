import { describe, expect, it, vi } from "vitest";
import { callExplainableVideoEndpoint } from "@/lib/chat/explainableVideo.server";

describe("callExplainableVideoEndpoint", () => {
  it("uploads video, calls /analyze_explainable with VideoData, and parses frames", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify(["/tmp/gradio/v.mp4"]), { status: 200 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ event_id: "evt-123" }), { status: 200 }))
      .mockResolvedValueOnce(
        new Response(
          `event: complete\ndata: ${JSON.stringify([
            {
              status: "ok",
              kind: "model_attribution_heatmap",
              frames: [
                {
                  timestamp_sec: 0.0,
                  faces: [{ track_id: 1, box: [208, 131, 130, 196], confidence: 0.8999 }],
                  attribution_label: "Model Attribution Heatmap",
                  heatmap_shape: [512, 512],
                },
              ],
            },
          ])}\n\n`,
          { status: 200 },
        ),
      );

    const file = new File([new Uint8Array([1, 2, 3])], "face.mp4", { type: "video/mp4" });
    const res = await callExplainableVideoEndpoint(file, {
      spaceUrl: "https://example.hf.space",
      fetchFn: fetchMock as unknown as typeof fetch,
    });

    expect(fetchMock).toHaveBeenCalledTimes(3);
    expect(res.status).toBe("ok");
    expect(res.frames).toHaveLength(1);
    expect(res.frames[0].faces[0].track_id).toBe(1);
  });

  it("returns unavailable gracefully on network error", async () => {
    const fetchMock = vi.fn().mockRejectedValueOnce(new Error("timeout"));
    const file = new File([new Uint8Array([1, 2, 3])], "face.mp4", { type: "video/mp4" });
    const res = await callExplainableVideoEndpoint(file, {
      spaceUrl: "https://example.hf.space",
      fetchFn: fetchMock as unknown as typeof fetch,
    });
    expect(res.status).toBe("unavailable");
    expect(res.frames).toEqual([]);
  });
});
