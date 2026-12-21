import { useEffect, useRef } from "react";

function valueToBlueYellowRed(v: number): [number, number, number, number] {
  const t = Math.max(0, Math.min(1, v));
  if (t < 0.05) return [0, 0, 0, 0];
  let r = 0;
  let g = 0;
  let b = 0;
  if (t < 0.5) {
    const k = t / 0.5;
    r = Math.round(255 * k);
    g = Math.round(255 * k);
    b = Math.round(255 * (1 - k));
  } else {
    const k = (t - 0.5) / 0.5;
    r = 255;
    g = Math.round(255 * (1 - k));
    b = 0;
  }
  const a = Math.round(Math.min(230, t * 230));
  return [r, g, b, a];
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

    const off = document.createElement("canvas");
    off.width = cols;
    off.height = rows;
    const offCtx = off.getContext("2d");
    if (!offCtx) return;

    const imgData = offCtx.createImageData(cols, rows);
    for (let i = 0; i < rows * cols; i += 1) {
      const [r, g, b, a] = valueToBlueYellowRed(cells[i] ?? 0);
      imgData.data[i * 4] = r;
      imgData.data[i * 4 + 1] = g;
      imgData.data[i * 4 + 2] = b;
      imgData.data[i * 4 + 3] = a;
    }
    offCtx.putImageData(imgData, 0, 0);

    ctx.clearRect(0, 0, canvas.width, canvas.height);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(off, 0, 0, canvas.width, canvas.height);
  }, [cells, rows, cols]);

  return (
    <canvas
      ref={canvasRef}
      width={256}
      height={256}
      aria-label="Spatial Variance Heatmap — Not Proof of Manipulation"
      className="pointer-events-none absolute inset-0 h-full w-full"
      style={{ opacity }}
    />
  );
}
