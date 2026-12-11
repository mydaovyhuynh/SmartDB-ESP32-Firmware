import { PNG } from "pngjs";
import { config } from "../config/env";
import type { Grid, ThermalStats } from "../models/schemas";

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

/* ───────── Colour palettes: position 0 = coldest, 1 = hottest ───────── */
type Stops = [number, [number, number, number]][];
export type PaletteName = "ironbow" | "rainbow" | "whitehot" | "blackhot";
export const PALETTE_NAMES: PaletteName[] = ["ironbow", "rainbow", "whitehot", "blackhot"];

const PALETTES: Record<PaletteName, Stops> = {
  ironbow: [[0, [0, 0, 30]], [0.25, [80, 0, 130]], [0.5, [200, 30, 60]], [0.75, [250, 160, 20]], [1, [255, 255, 210]]],
  rainbow: [[0, [0, 0, 255]], [0.25, [0, 255, 255]], [0.5, [0, 255, 0]], [0.75, [255, 255, 0]], [1, [255, 0, 0]]],
  whitehot: [[0, [0, 0, 0]], [1, [255, 255, 255]]],
  blackhot: [[0, [255, 255, 255]], [1, [0, 0, 0]]],
};

function colorAt(stops: Stops, t: number): [number, number, number] {
  for (let i = 1; i < stops.length; i++) {
    const [t1, c1] = stops[i];
    if (t <= t1) {
      const [t0, c0] = stops[i - 1];
      const f = (t - t0) / (t1 - t0 || 1);
      return [0, 1, 2].map((k) => Math.round(c0[k] + (c1[k] - c0[k]) * f)) as [number, number, number];
    }
  }
  return stops[stops.length - 1][1];
}

/** 256 ready-made colours, so painting 300,000 pixels stays fast */
const lutFor = (name: PaletteName) => Array.from({ length: 256 }, (_, i) => colorAt(PALETTES[name], i / 255));

/* ───────── Painting the grid as a PNG for Roboflow ───────── */
export interface RenderOptions {
  palette: PaletteName; smooth: boolean; upscale: number;
  scale: "auto" | "fixed"; minC: number; maxC: number; flipX: boolean; flipY: boolean;
}

/** The settings from .env. Tests and the compare script can override any of them. */
export const defaultRenderOptions = (): RenderOptions => ({
  palette: config.thermalPalette, smooth: config.thermalSmooth, upscale: config.thermalUpscale,
  scale: config.thermalScale, minC: config.thermalMinC, maxC: config.thermalMaxC,
  flipX: config.thermalFlipX, flipY: config.thermalFlipY,
});

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export function renderPng(grid: Grid, stats: ThermalStats, overrides: Partial<RenderOptions> = {}): Buffer {
  const o = { ...defaultRenderOptions(), ...overrides };
  const lo = o.scale === "fixed" ? o.minC : stats.minC;
  const hi = o.scale === "fixed" ? o.maxC : stats.maxC;
  const span = hi - lo || 1;
  const lut = lutFor(o.palette);

  // temperature at a grid cell (column x, row y), with edges clamped and optional mirroring
  const at = (gx: number, gy: number) => {
    const x = Math.min(grid.width - 1, Math.max(0, gx));
    const y = Math.min(grid.height - 1, Math.max(0, gy));
    return grid.pixels[(o.flipY ? grid.height - 1 - y : y) * grid.width + (o.flipX ? grid.width - 1 - x : x)];
  };

  const png = new PNG({ width: grid.width * o.upscale, height: grid.height * o.upscale });
  for (let y = 0; y < png.height; y++) {
    for (let x = 0; x < png.width; x++) {
      let v: number;
      if (o.smooth) {
        // bilinear: blend the 4 nearest temperatures (then colour), which looks like a real thermal camera
        const sx = (x + 0.5) / o.upscale - 0.5, sy = (y + 0.5) / o.upscale - 0.5;
        const x0 = Math.floor(sx), y0 = Math.floor(sy), tx = sx - x0, ty = sy - y0;
        v = lerp(lerp(at(x0, y0), at(x0 + 1, y0), tx), lerp(at(x0, y0 + 1), at(x0 + 1, y0 + 1), tx), ty);
      } else {
        v = at(Math.floor(x / o.upscale), Math.floor(y / o.upscale)); // blocky squares
      }
      const t = Math.min(1, Math.max(0, (v - lo) / span));
      const [r, g, b] = lut[Math.round(t * 255)];
      const i = (y * png.width + x) * 4;
      png.data[i] = r; png.data[i + 1] = g; png.data[i + 2] = b; png.data[i + 3] = 255;
    }
  }
  return PNG.sync.write(png);
}
