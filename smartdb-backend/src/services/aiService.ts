import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { config } from "../config/env";
import { Timestamp } from "../config/firebase";
import { LIMITS } from "../config/threshold";
import { updateDevice, type DeviceCtx } from "../models/deviceModel";
import { addPrediction } from "../models/readingModel";
import type { Grid, ThermalStats } from "../models/schema";
import { createAlert } from "./alertService";
import { inferThermal, roboflowEnabled } from "./roboflowService";
import { renderPng } from "./thermalService";

/** Roboflow costs time and credits, so don't call it for every frame. */
export function shouldRunAi(dev: DeviceCtx, maxTempC: number, nowMs: number): boolean {
  if (!roboflowEnabled()) return false;
  const last = (dev.data.lastAiAt as FsTimestamp | undefined)?.toMillis() ?? 0;
  const ageSec = (nowMs - last) / 1000;
  return ageSec >= config.aiIntervalSec || (maxTempC >= LIMITS.temp.warning && ageSec >= 5);
}

/**
 * Runs AFTER the ESP32 already got its 202 reply, so a slow or failing Roboflow never blocks the device.
 * It never throws: failures are recorded as status "unavailable" for the app to show.
 */
export async function runThermalAi(dev: DeviceCtx, grid: Grid, stats: ThermalStats): Promise<void> {
  const now = Timestamp.now();
  try {
    const result = await inferThermal(renderPng(grid, stats));
    console.log("AI RESULT:", JSON.stringify(result, null, 2));
    console.log("MAX TEMPERATURE:", stats.maxC);
    console.log("CONFIDENCE THRESHOLD:", config.roboflowMinConfidence);
    const hits = result.detections.filter((d) => d.confidence >= config.roboflowMinConfidence);

    await updateDevice(dev, { latestAi: { at: now, status: "ok", topClass: result.topClass, topConfidence: result.topConfidence, hits: hits.length } });
    if (hits.length === 0) return;

    await addPrediction(dev, { createdAt: now, model: result.model, detections: result.detections, maxTempC: stats.maxC, status: "ok" });
    await createAlert(dev, {
      type: "thermal_hotspot",
      severity: stats.maxC >= LIMITS.temp.critical ? "critical" : "warning",
      value: stats.maxC, unit: "°C", label: hits[0].class, location: "Main distribution box",
    }, "ai");
  } catch (err) {
    const message = err instanceof Error ? err.message : "unknown";
    console.error("thermal AI failed:", message);
    await updateDevice(dev, { latestAi: { at: now, status: "unavailable", error: message } }).catch(() => {});
  }
}