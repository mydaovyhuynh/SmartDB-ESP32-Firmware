import { PNG } from "pngjs";
import { config } from "../config/env";
import type { Grid, ThermalStats } from "../models/schema";

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Cheap, AI-free numbers from the MLX90640's 768 temperatures: hottest, coldest, average, hotspot position. */
export function analyzeGrid({ width, pixels }: Grid): ThermalStats {
  let min = Infinity, max = -Infinity, sum = 0, maxIndex = 0;
  pixels.forEach((v, i) => {
    sum += v;
    if (v < min) min = v;
    if (v > max) { max = v; maxIndex = i; }
  });
  return {
    minC: round1(min), maxC: round1(max), avgC: round1(sum / pixels.length),
    hotspot: { x: maxIndex % width, y: Math.floor(maxIndex / width) },
  };
}

// "Ironbow"-style palette: cold = dark blue/purple, hot = yellow/white.
// TODO: replace with the SAME palette your Roboflow training images used.
const STOPS: [number, [number, number, number]][] = [
  [0, [0, 0, 30]], [0.25, [80, 0, 130]], [0.5, [200, 30, 60]], [0.75, [250, 160, 20]], [1, [255, 255, 210]],
];

function colorAt(t: number): [number, number, number] {
  for (let i = 1; i < STOPS.length; i++) {
    const [t1, c1] = STOPS[i];
    if (t <= t1) {
      const [t0, c0] = STOPS[i - 1];
      const f = (t - t0) / (t1 - t0 || 1);
      return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * f)) as [number, number, number];
    }
  }
  return STOPS[STOPS.length - 1][1];
}

/** Paints the grid as a PNG (each temperature pixel becomes a block of colour) for Roboflow. */
export function renderPng(grid: Grid, stats: ThermalStats): Buffer {
  const scale = config.thermalUpscale;
  const lo = config.thermalScale === "fixed" ? config.thermalMinC : stats.minC;
  const hi = config.thermalScale === "fixed" ? config.thermalMaxC : stats.maxC;
  const span = hi - lo || 1;

  const png = new PNG({ width: grid.width * scale, height: grid.height * scale });
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      const src = Math.floor(y / scale) * grid.width + Math.floor(x / scale);
      const t = Math.min(1, Math.max(0, (grid.pixels[src] - lo) / span));
      const [r, g, b] = colorAt(t);
      const i = (y * png.width + x) * 4;
      png.data[i] = r; png.data[i + 1] = g; png.data[i + 2] = b; png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}