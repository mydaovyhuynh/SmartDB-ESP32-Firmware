import { evaluate } from "./alertService";
import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { listRecentAlerts, toAlertJson, type AlertRecord } from "../models/alertModels";
import type { DeviceCtx, Status } from "../models/deviceModel";
import { getHourlyRollup } from "../models/readingModel";
import type { Period } from "../models/schema";


type AlertRow = Pick<AlertRecord, "severity" | "reviewed">;
const iso = (t: unknown) => (t as FsTimestamp | undefined)?.toDate().toISOString() ?? null;

/** Maps device state + recent unreviewed alerts to the app's SystemMode ("loading"/"error" stay client-side). */
// export function deriveMode(status: Status, last24h: AlertRow[]) {
//   if (status === "offline") return "offline" as const;
//   if (status === "stale") return "stale" as const;
//   const open = last24h.filter((a) => !a.reviewed);
//   if (open.some((a) => a.severity === "critical")) return "critical" as const;
//   if (open.some((a) => a.severity === "warning")) return "warning" as const;
//   return "normal" as const;
// }


export function deriveMode(
  status: Status,
  current: number | null | undefined,
  maxTempC: number | null | undefined
) {
  if (status === "offline") return "offline" as const;
  if (status === "stale") return "stale" as const;

  const readings = evaluate({
    current: current ?? 0,
    maxTempC: maxTempC ?? undefined,
  });

  if (readings.some((r) => r.severity === "critical")) {
    return "critical" as const;
  }

  if (readings.some((r) => r.severity === "warning")) {
    return "warning" as const;
  }

  return "normal" as const;
}


/** Illustrative score, same caveat as the app: not a validated safety formula. */
export function safetyScore(status: Status, last24h: AlertRow[]) {
  let score = 100;
  for (const a of last24h) {
    if (a.reviewed) continue;
    score -= a.severity === "critical" ? 20 : a.severity === "warning" ? 10 : 0;
  }
  if (status === "stale") score -= 15;
  if (status === "offline") score -= 40;
  const value = Math.max(0, Math.min(100, score));
  return { value, label: value >= 80 ? "good" : value >= 50 ? "fair" : "attention" };
}

/** Everything the Home screen needs, ready to send as JSON. */
export async function buildHome(dev: DeviceCtx) {
  const alerts = await listRecentAlerts(dev);
  const last24h = alerts.filter((a) => a.createdAt.getTime() > Date.now() - 24 * 3600_000);
  const status = (dev.data.status ?? "offline") as Status;
  const l = dev.data.latest ?? {};
  const ai = dev.data.latestAi;

  return {
    device: { id: dev.id, name: dev.data.name ?? dev.id, status, lastSeen: iso(dev.data.lastSeen) },
    mode: deriveMode(status, l.current, l.thermal?.maxC),
    metrics: {
      current: l.current ?? null,
      power: l.power ?? null, powerIsEstimate: !!l.powerIsEstimate, // no voltage sensor: show as "estimated"
      maxTempC: l.thermal?.maxC ?? null, hotspot: l.thermal?.hotspot ?? null, thermalAt: iso(l.thermal?.at),
    },
    ai: ai ? { status: ai.status, topClass: ai.topClass ?? null, topConfidence: ai.topConfidence ?? null, hits: ai.hits ?? 0, at: iso(ai.at) } : null,
    score: safetyScore(status, last24h),
    latestAlerts: alerts.slice(0, 3).map(toAlertJson),
    unreviewedCount: alerts.filter((a) => !a.reviewed).length,
  };
}

const HOUR = 3600_000;
const PERIODS: Record<Period, { hours: number; buckets: number }> = {
  day: { hours: 24, buckets: 6 },     // 4 h each
  week: { hours: 168, buckets: 7 },   // 1 day each
  month: { hours: 720, buckets: 5 },  // ~6 days each
};

/** Averages the hourly totals into the bucket counts the app charts. */
export async function history(dev: DeviceCtx, period: Period) {
  const { hours, buckets } = PERIODS[period];
  const since = Date.now() - hours * HOUR;
  const rollups = await getHourlyRollup(dev, since);

  const size = (hours * HOUR) / buckets;
  const acc = Array.from({ length: buckets }, () => ({ n: 0, nTemp: 0, current: 0, power: 0, temperature: 0 }));
  for (const r of rollups) {
    const i = Math.min(buckets - 1, Math.floor((r.ts.getTime() - since) / size));
    if (i < 0) continue;
    acc[i].n += r.n; acc[i].current += r.sumCurrent; acc[i].power += r.sumPower;
    acc[i].nTemp += r.nTemp; acc[i].temperature += r.sumTemperature;
  }

  const series = (k: "current" | "power" | "temperature", digits: number) => {
    const raw = acc.map((b) => {
      const count = k === "temperature" ? b.nTemp : b.n;
      return count ? +(b[k] / count).toFixed(digits) : null;
    });
    const firstReal = raw.find((v) => v !== null);
    if (firstReal === undefined) return [] as number[];
    let prev = firstReal as number; // forward-fill gaps so the sparkline never sees nulls
    return raw.map((v) => (prev = v ?? prev));
  };

  return {
    period,
    bucketStarts: acc.map((_, i) => new Date(since + i * size).toISOString()),
    readings: { current: series("current", 1), power: series("power", 2), temperature: series("temperature", 1) },
  };
}

