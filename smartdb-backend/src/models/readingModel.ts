
import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { FieldValue, Timestamp } from "../config/firebase";
import type { DeviceCtx } from "./deviceModel";
import type { Grid, ThermalStats } from "./schema";

export async function addToHourlyRollup(
  dev: DeviceCtx,
  now: Date,
  v: { current: number; power: number; maxTempC?: number }
) {
  const hourStart = new Date(
    Math.floor(now.getTime() / (1000 * 60 * 60)) * (1000 * 60 * 60)
  );

  const ref = dev.ref
    .collection("hourly")
    .doc(hourStart.toISOString().slice(0, 13));

  await ref.set(
    {
      ts: Timestamp.fromDate(hourStart),
      n: FieldValue.increment(1),
      sumCurrent: FieldValue.increment(v.current),
      sumPower: FieldValue.increment(v.power),
      ...(v.maxTempC !== undefined
        ? {
            nTemp: FieldValue.increment(1),
            sumTemperature: FieldValue.increment(v.maxTempC),
          }
        : {}),
    },
    { merge: true }
  );
}

export interface HourlyRollup {
  ts: Date;
  n: number;
  nTemp: number;
  sumCurrent: number;
  sumPower: number;
  sumTemperature: number;
}

export async function getHourlyRollup(
  dev: DeviceCtx,
  sinceMs: number
): Promise<HourlyRollup[]> {
  const snap = await dev.ref
    .collection("hourly")
    .where("ts", ">=", new Date(sinceMs))
    .orderBy("ts")
    .get();

  return snap.docs.map((d) => {
    const x = d.data();

    return {
      ts: (x.ts as FsTimestamp).toDate(),
      n: x.n ?? 0,
      nTemp: x.nTemp ?? 0,
      sumCurrent: x.sumCurrent ?? 0,
      sumPower: x.sumPower ?? 0,
      sumTemperature: x.sumTemperature ?? 0,
    };
  });
}

// ---------------- THERMAL FRAME CACHE ----------------

export type ThermalFrame = Grid & ThermalStats & {
  updatedAt: Date;
};

const THERMAL_CACHE_TTL_MS = 30_000;

type ThermalCacheEntry = {
  frame: ThermalFrame | null;
  expiresAt: number;
};

const thermalCache = new Map<string, ThermalCacheEntry>();
const thermalLoading = new Map<string, Promise<ThermalFrame | null>>();
const thermalVersions = new Map<string, number>();

function makeThermalFrame(
  data: Record<string, unknown>
): ThermalFrame {
  return {
    width: data.width as number,
    height: data.height as number,
    pixels: data.pixels as Grid["pixels"],
    minC: data.minC as number,
    maxC: data.maxC as number,
    avgC: data.avgC as number,
    hotspot: data.hotspot as ThermalStats["hotspot"],
    updatedAt: (data.updatedAt as FsTimestamp).toDate(),
  };
}

function updateThermalCache(dev: DeviceCtx, frame: ThermalFrame | null) {
  thermalVersions.set(
    dev.id,
    (thermalVersions.get(dev.id) ?? 0) + 1
  );

  thermalCache.set(dev.id, {
    frame,
    expiresAt: Date.now() + THERMAL_CACHE_TTL_MS,
  });
}

// Save the newest thermal frame and immediately update memory.
export async function saveLatestThermalFrame(
  dev: DeviceCtx,
  grid: Grid,
  stats: ThermalStats,
  at: FsTimestamp
) {
  const data = {
    ...grid,
    ...stats,
    updatedAt: at,
  };

  await dev.ref.collection("thermal").doc("latest").set(data);

  updateThermalCache(dev, {
    ...grid,
    ...stats,
    updatedAt: at.toDate(),
  });
}

// Read cached data first; use Firestore only when necessary.
export async function getLatestThermalFrame(
  dev: DeviceCtx
): Promise<ThermalFrame | null> {
  const cached = thermalCache.get(dev.id);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.frame;
  }

  const existing = thermalLoading.get(dev.id);
  if (existing) return existing;

  const version = thermalVersions.get(dev.id) ?? 0;

  let request!: Promise<ThermalFrame | null>;

  request = (async () => {
    try {
      const d = await dev.ref.collection("thermal").doc("latest").get();

      const frame = d.exists
        ? makeThermalFrame(d.data() as Record<string, unknown>)
        : null;

      if ((thermalVersions.get(dev.id) ?? 0) === version) {
        thermalCache.set(dev.id, {
          frame,
          expiresAt: Date.now() + THERMAL_CACHE_TTL_MS,
        });
      }

      return frame;
    } finally {
      if (thermalLoading.get(dev.id) === request) {
        thermalLoading.delete(dev.id);
      }
    }
  })();

  thermalLoading.set(dev.id, request);

  return request;
}

// Roboflow result
export const addPrediction = (
  dev: DeviceCtx,
  data: Record<string, unknown>
) => {
  return dev.ref.collection("predictions").add(data);
};
