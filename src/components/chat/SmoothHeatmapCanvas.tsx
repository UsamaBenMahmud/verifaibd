import { useEffect, useRef } from "react";

/**
 * 6-stop Turbo/Ironbow-style thermal camera color lookup:
 * Dark navy/purple -> Deep blue -> Cyan/Green -> Yellow -> Orange/Red -> Bright Yellow/White
 */
const THERMAL_STOPS: Array<[number, [number, number, number]]> = [
  [0.0, [13, 8, 41]],
  [0.2, [30, 64, 175]],
  [0.42, [6, 182, 212]],
  [0.58, [34, 197, 94]],
  [0.75, [234, 179, 8]],
  [0.9, [239, 68, 68]],
  [1.0, [255, 250, 220]],
];

function sampleThermalLUT(t: number): [number, number, number, number] {
  const v = Math.max(0, Math.min(1, t));
  if (v < 0.04) return [0, 0, 0, 0];
  for (let i = 0; i < THERMAL_STOPS.length - 1; i += 1) {
    const [t0, c0] = THERMAL_STOPS[i];
    const [t1, c1] = THERMAL_STOPS[i + 1];
    if (v >= t0 && v <= t1) {
      const k = (v - t0) / Math.max(1e-6, t1 - t0);
      const r = Math.round(c0[0] + (c1[0] - c0[0]) * k);
      const g = Math.round(c0[1] + (c1[1] - c0[1]) * k);
      const b = Math.round(c0[2] + (c1[2] - c0[2]) * k);
      const a = Math.round(Math.min(235, 35 + v * 200));
      return [r, g, b, a];
    }
  }
  return [255, 250, 220, 235];
}

export function SmoothHeatmapCanvas({
  cells,
  rows,
  cols,
  opacity,
}: {
  cells: number[];
  rows: number;
  cols: number;
  opacity: number;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas || rows <= 0 || cols <= 0) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;

    // 1. Write raw scalar intensities into a tiny grayscale offscreen canvas
    const rawOff = document.createElement("canvas");
    rawOff.width = cols;
    rawOff.height = rows;
    const rawCtx = rawOff.getContext("2d");
    if (!rawCtx) return;

    const rawImg = rawCtx.createImageData(cols, rows);
    for (let i = 0; i < rows * cols; i += 1) {
      const val = Math.round(Math.max(0, Math.min(1, cells[i] ?? 0)) * 255);
      rawImg.data[i * 4] = val;
      rawImg.data[i * 4 + 1] = val;
      rawImg.data[i * 4 + 2] = val;
      rawImg.data[i * 4 + 3] = 255;
    }
    rawCtx.putImageData(rawImg, 0, 0);

    // 2. Upsample with bilinear/bicubic + controlled Gaussian smoothing
    const smoothOff = document.createElement("canvas");
    smoothOff.width = w;
    smoothOff.height = h;
    const smoothCtx = smoothOff.getContext("2d");
    if (!smoothCtx) return;

    smoothCtx.imageSmoothingEnabled = true;
    smoothCtx.imageSmoothingQuality = "high";
    smoothCtx.filter = "blur(10px)";
    smoothCtx.drawImage(rawOff, 0, 0, w, h);
    smoothCtx.filter = "none";

    // 3. Map smoothed scalar field through the continuous thermal LUT
    const smoothed = smoothCtx.getImageData(0, 0, w, h);
    const out = ctx.createImageData(w, h);
    for (let i = 0; i < w * h; i += 1) {
      const intensity = smoothed.data[i * 4] / 255;
      const [r, g, b, a] = sampleThermalLUT(intensity);
      out.data[i * 4] = r;
      out.data[i * 4 + 1] = g;
      out.data[i * 4 + 2] = b;
      out.data[i * 4 + 3] = a;
    }
    ctx.putImageData(out, 0, 0);
  }, [cells, rows, cols]);

  return (
    <canvas
      ref={canvasRef}
      width={256}
      height={256}
      aria-label="Heuristic Thermal Spatial Variance — Not Proof of Manipulation"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ opacity }}
    />
  );
}
