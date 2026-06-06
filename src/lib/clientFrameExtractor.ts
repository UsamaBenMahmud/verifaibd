// Extracts evenly-spaced frames from a video File in the browser via <video> + <canvas>.
// Returns 6 frame data URLs (JPEG) and 6 center-cropped "face preview" data URLs.

export type ExtractedFrames = {
  originals: Array<{ dataUrl: string; t: number }>;
  cropped: Array<{ dataUrl: string; t: number }>;
};

export async function extractFrames(file: File, count = 6): Promise<ExtractedFrames> {
  return new Promise((resolve, reject) => {
    const video = document.createElement("video");
    video.preload = "auto";
    video.muted = true;
    video.crossOrigin = "anonymous";
    const objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;

    const cleanup = () => URL.revokeObjectURL(objectUrl);

    video.addEventListener("loadedmetadata", () => {
      const duration = Number.isFinite(video.duration) && video.duration > 0 ? video.duration : 0;
      const times = Array.from({ length: count }, (_, i) => duration > 0 ? ((i + 1) / (count + 1)) * duration : i * 0.1);
      const originals: Array<{ dataUrl: string; t: number }> = [];
      const cropped: Array<{ dataUrl: string; t: number }> = [];

      const canvas = document.createElement("canvas");
      const cropCanvas = document.createElement("canvas");
      const W = 240, H = 135, CROP = 128;
      canvas.width = W; canvas.height = H;
      cropCanvas.width = CROP; cropCanvas.height = CROP;

      let i = 0;
      const onSeeked = () => {
        try {
          const ctx = canvas.getContext("2d");
          const cctx = cropCanvas.getContext("2d");
          if (ctx && cctx) {
            ctx.drawImage(video, 0, 0, W, H);
            originals.push({ dataUrl: canvas.toDataURL("image/jpeg", 0.7), t: times[i] });

            // Center crop ~ face region heuristic: middle 60% of frame, slightly upper
            const vw = video.videoWidth || W;
            const vh = video.videoHeight || H;
            const side = Math.min(vw, vh) * 0.55;
            const sx = (vw - side) / 2;
            const sy = Math.max(0, vh * 0.18);
            cctx.drawImage(video, sx, sy, side, side, 0, 0, CROP, CROP);
            cropped.push({ dataUrl: cropCanvas.toDataURL("image/jpeg", 0.7), t: times[i] });
          }
        } catch {
          /* ignore individual frame errors */
        }
        i += 1;
        if (i >= times.length) {
          video.removeEventListener("seeked", onSeeked);
          cleanup();
          resolve({ originals, cropped });
        } else {
          video.currentTime = times[i];
        }
      };
      video.addEventListener("seeked", onSeeked);
      video.currentTime = times[0];
    }, { once: true });

    video.addEventListener("error", () => {
      cleanup();
      reject(new Error("Could not load video for frame extraction"));
    }, { once: true });
  });
}

export function formatTime(t: number): string {
  if (!Number.isFinite(t)) return "00:00";
  const m = Math.floor(t / 60);
  const s = Math.floor(t % 60);
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}
