import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { config } from "../config/env";
import { FieldValue, Timestamp } from "../config/firebase";
import { LIMITS } from "../config/thresholds";
import type { DeviceCtx } from "./deviceModel";
import type { Grid, ThermalStats } from "./schemas";

/* ═════════ Hourly totals (for the History charts) ═════════
 * QUOTA SAVER: readings are added up in memory and written to Firestore about once a minute (not on every reading).
 * The charts read from an in-memory copy of the last 30 days, loaded from Firestore once.
 */
const HOUR = 3600_000;
const KEEP_MS = 30 * 24 * HOUR;

interface HourAcc { n: number; nTemp: number; sumCurrent: number; sumPower: number; sumTemperature: number }
export interface HourlyRollup extends HourAcc { ts: Date }

const pending = new Map<number, HourAcc>();               // hour start (ms) -> totals not yet saved to Firestore
let hourlyCache: Map<number, HourlyRollup> | null = null; // the last 30 days, kept up to date in memory
let lastHourlyFlush = 0;

const empty = (): HourAcc => ({ n: 0, nTemp: 0, sumCurrent: 0, sumPower: 0, sumTemperature: 0 });
function addInto(a: HourAcc, b: HourAcc) {
  a.n += b.n; a.nTemp += b.nTemp; a.sumCurrent += b.sumCurrent; a.sumPower += b.sumPower; a.sumTemperature += b.sumTemperature;
}

export async function addToHourlyRollup(dev: DeviceCtx, now: Date, v: { current: number; power: number; maxTempC?: number }) {
  const hourMs = Math.floor(now.getTime() / HOUR) * HOUR;
  const add: HourAcc = { n: 1, nTemp: v.maxTempC !== undefined ? 1 : 0, sumCurrent: v.current, sumPower: v.power, sumTemperature: v.maxTempC ?? 0 };

  if (!pending.has(hourMs)) pending.set(hourMs, empty());
  addInto(pending.get(hourMs)!, add);
  if (hourlyCache) {
    if (!hourlyCache.has(hourMs)) hourlyCache.set(hourMs, { ts: new Date(hourMs), ...empty() });
    addInto(hourlyCache.get(hourMs)!, add);
  }
  if (now.getTime() - lastHourlyFlush >= config.saveEverySec * 2000) await flushHourly(dev); // about once a minute
}

/** Writes the waiting totals to Firestore (one write per hour that has new data). Never throws. */
export async function flushHourly(dev: DeviceCtx) {
  lastHourlyFlush = Date.now();
  const batch = [...pending];
  pending.clear();
  for (const [hourMs, acc] of batch) {
    try {
      await dev.ref.collection("hourly").doc(new Date(hourMs).toISOString().slice(0, 13)).set({
        ts: Timestamp.fromMillis(hourMs),
        n: FieldValue.increment(acc.n), nTemp: FieldValue.increment(acc.nTemp),
        sumCurrent: FieldValue.increment(acc.sumCurrent), sumPower: FieldValue.increment(acc.sumPower), sumTemperature: FieldValue.increment(acc.sumTemperature),
      }, { merge: true });
    } catch (e) {
      if (!pending.has(hourMs)) pending.set(hourMs, empty());
      addInto(pending.get(hourMs)!, acc); // keep it for the next try
      console.error("could not save hourly totals:", e instanceof Error ? e.message : e);
    }
  }
}

export async function getHourlyRollups(dev: DeviceCtx, sinceMs: number): Promise<HourlyRollup[]> {
  if (!hourlyCache) {
    const snap = await dev.ref.collection("hourly").where("ts", ">=", new Date(Date.now() - KEEP_MS)).orderBy("ts").get();
    const loaded = new Map<number, HourlyRollup>();
    for (const d of snap.docs) {
      const x = d.data();
      const ts = (x.ts as FsTimestamp).toDate();
      loaded.set(ts.getTime(), { ts, n: x.n ?? 0, nTemp: x.nTemp ?? 0, sumCurrent: x.sumCurrent ?? 0, sumPower: x.sumPower ?? 0, sumTemperature: x.sumTemperature ?? 0 });
    }
    for (const [hourMs, acc] of pending) { // add what Firestore doesn't have yet
      if (!loaded.has(hourMs)) loaded.set(hourMs, { ts: new Date(hourMs), ...empty() });
      addInto(loaded.get(hourMs)!, acc);
    }
    hourlyCache = loaded;
  }
  return [...hourlyCache.values()].filter((r) => r.ts.getTime() >= sinceMs).sort((a, b) => a.ts.getTime() - b.ts.getTime());
}

/* ═════════ Newest thermal frame (for the heat map) ═════════
 * QUOTA SAVER: the newest frame is kept in memory (the app reads it from there). It is copied to Firestore only
 * every SAVE_EVERY_SEC x 2 normally, or every SAVE_EVERY_SEC / 3 while the scene is hot.
 */
export type ThermalFrame = Grid & ThermalStats & { updatedAt: Date };
const thermalCache = new Map<string, ThermalFrame>();
let lastThermalSave = 0;

export async function saveLatestThermal(dev: DeviceCtx, grid: Grid, stats: ThermalStats, at: FsTimestamp) {
  thermalCache.set(dev.id, { ...grid, ...stats, updatedAt: at.toDate() });
  const hot = stats.maxC >= LIMITS.temp.warn;
  const everyMs = (hot ? config.saveEverySec / 3 : config.saveEverySec * 2) * 1000;
  if (at.toMillis() - lastThermalSave < everyMs) return;
  lastThermalSave = at.toMillis();
  try {
    await dev.ref.collection("thermal").doc("latest").set({ ...grid, ...stats, updatedAt: at });
  } catch (e) {
    lastThermalSave = 0; // try again on the next frame
    console.error("could not save thermal frame:", e instanceof Error ? e.message : e);
  }
}

export async function getLatestThermal(dev: DeviceCtx): Promise<ThermalFrame | null> {
  const hit = thermalCache.get(dev.id);
  if (hit) return hit;
  const d = await dev.ref.collection("thermal").doc("latest").get(); // only after a restart, until the first new frame
  if (!d.exists) return null;
  const x = d.data()!;
  const frame: ThermalFrame = { width: x.width, height: x.height, pixels: x.pixels, minC: x.minC, maxC: x.maxC, avgC: x.avgC, hotspot: x.hotspot, updatedAt: (x.updatedAt as FsTimestamp).toDate() };
  thermalCache.set(dev.id, frame);
  return frame;
}

/** Roboflow results worth keeping (only stored when something was detected). */
export const addPrediction = (dev: DeviceCtx, data: Record<string, unknown>) => dev.ref.collection("predictions").add(data);
