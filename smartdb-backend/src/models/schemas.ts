import { z } from "zod";

/* Plain TypeScript shapes used across the backend */
export interface Grid { width: number; height: number; pixels: number[] }
export interface ThermalStats { minC: number; maxC: number; avgC: number; hotspot: { x: number; y: number } }

/*
 * What the ESP32 may send to POST /api/ingest (PROVISIONAL until the firmware is final).
 * `current` is always present; `thermal` only on cycles with a new MLX90640 frame.
 */
export const ingestSchema = z.object({
  current: z.number().min(0).max(200),                       // amps (RMS)
  circuit: z.string().max(60).optional(),
  thermal: z.object({
    width: z.number().int().min(1).max(64),                  // MLX90640: 32
    height: z.number().int().min(1).max(64),                 // MLX90640: 24
    pixels: z.array(z.number().min(-40).max(300)).max(4096), // °C, row by row, no NaN/null
  }).refine((t) => t.pixels.length === t.width * t.height, "pixels.length must equal width*height").optional(),
  // Optional verdict from an edge model (e.g. Isolation Forest on the device)
  event: z.object({
    type: z.literal("current_anomaly"),
    severity: z.enum(["warning", "critical"]),
    value: z.number().optional(),
    unit: z.string().max(8).optional(),
  }).optional(),
});
export type IngestBody = z.infer<typeof ingestSchema>;

export const periodSchema = z.enum(["day", "week", "month"]);
export type Period = z.infer<typeof periodSchema>;
