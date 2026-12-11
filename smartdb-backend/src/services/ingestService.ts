import { config } from "../config/env";
import { Timestamp } from "../config/firebase";
import { flushDevice, patchDevice, updateDevice, type DeviceCtx } from "../models/deviceModel";
import { addToHourlyRollup, saveLatestThermal } from "../models/readingModel";
import type { IngestBody } from "../models/schemas";
import { runThermalAi, shouldRunAi } from "./aiService";
import { createAlert, evaluate, updateStrikes } from "./alertService";
import { analyzeGrid } from "./thermalService";

/**
 * Everything that happens when the ESP32 posts a reading:
 * analyse thermal grid → save latest + history → apply alert rules → maybe queue AI.
 * Returns what to tell the ESP32, plus an optional job to run AFTER the reply is sent.
 */
export async function processReading(dev: DeviceCtx, b: IngestBody) {
  const now = new Date(); // always server time: the ESP32 clock can't be trusted
  const nowTs = Timestamp.fromDate(now);
  const wasOffline = dev.data.status === "offline";
  const statusChanged = dev.data.status !== "online"; // stale/offline/new -> online is worth saving right away

  // No voltage sensor: power is an ESTIMATE (assumed mains voltage x measured current)
  const power = +((config.mainsVoltage * b.current) / 1000).toFixed(2);
  const grid = b.thermal;
  const stats = grid ? analyzeGrid(grid) : null;

  const { strikes, confirmed } = updateStrikes(
    dev.data.strikes,
    evaluate({ current: b.current, maxTempC: stats?.maxC, circuit: b.circuit }),
    stats ? [] : ["temperature"],
  );
  const runAi = stats ? shouldRunAi(dev, stats.maxC, now.getTime()) : false;

  const fields: Record<string, unknown> = {
    status: "online", lastSeen: nowTs, strikes,
    "latest.current": b.current, "latest.power": power, "latest.powerIsEstimate": true, "latest.circuit": b.circuit ?? null,
  };
  if (stats) fields["latest.thermal"] = { ...stats, at: nowTs };
  if (runAi) fields.lastAiAt = nowTs; // claim the slot now so overlapping requests don't all call Roboflow

  // Routine readings stay in memory and are saved in batches (quota saver); a status change is saved at once
  if (statusChanged) await updateDevice(dev, fields);
  else patchDevice(dev, fields);

  const writes: Promise<unknown>[] = [addToHourlyRollup(dev, now, { current: b.current, power, maxTempC: stats?.maxC })];
  if (grid && stats) writes.push(saveLatestThermal(dev, grid, stats, nowTs));
  await Promise.all(writes);
  await flushDevice(); // copies the device state to Firestore at most once per SAVE_EVERY_SEC

  let alertsCreated = 0;
  const count = (id: string | null) => { if (id) alertsCreated++; };
  if (wasOffline) count(await createAlert(dev, { type: "connection_restored", severity: "info", location: "Smart DB gateway" }, "system"));
  for (const c of confirmed) count(await createAlert(dev, c, "rule"));
  if (b.event) count(await createAlert(dev, { ...b.event, location: b.circuit ?? "Main circuit" }, "edge"));

  return {
    summary: { ok: true, thermal: !!stats, aiQueued: runAi, alertsCreated },
    afterResponse: runAi && grid && stats ? () => { void runThermalAi(dev, grid, stats); } : undefined,
  };
}
