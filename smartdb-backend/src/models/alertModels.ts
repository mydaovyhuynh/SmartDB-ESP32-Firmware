
import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { FieldValue } from "../config/firebase";
import type { DeviceCtx } from "./deviceModel";

export type Severity = "info" | "warning" | "critical";

export type AlertType =
  | "temperature"
  | "current"
  | "thermal_hotspot"
  | "current_anomaly"
  | "connection_lost"
  | "connection_restored";

export type AlertSource = "rule" | "edge" | "ai" | "system";

export interface Candidate {
  type: AlertType;
  severity: Severity;
  value?: number;
  unit?: string;
  label?: string;
  location: string;
}

export interface AlertRecord {
  id: string;
  type: AlertType;
  severity: Severity;
  value: number | null;
  unit: string | null;
  label: string | null;
  location: string;
  reviewed: boolean;
  createdAt: Date;
}

const ALERT_CACHE_TTL_MS = 30_000;

type AlertCacheEntry = {
  expiresAt: number;
  data: AlertRecord[];
};

const alertCache = new Map<string, AlertCacheEntry>();
const alertLoading = new Map<string, Promise<AlertRecord[]>>();
const alertVersions = new Map<string, number>();

function cacheKey(dev: DeviceCtx, limit: number) {
  return `${dev.id}:${limit}`;
}

export function invalidateAlertCache(dev: DeviceCtx) {
  const prefix = `${dev.id}:`;

  // Invalidate every cached limit for this device.
  for (const key of alertCache.keys()) {
    if (key.startsWith(prefix)) alertCache.delete(key);
  }

  for (const key of alertLoading.keys()) {
    if (key.startsWith(prefix)) alertLoading.delete(key);
  }

  alertVersions.set(dev.id, (alertVersions.get(dev.id) ?? 0) + 1);
}

export async function insertAlert(
  dev: DeviceCtx,
  c: Candidate,
  source: AlertSource,
  createdAt: FsTimestamp
): Promise<string> {
  const ref = dev.ref.collection("alerts").doc();

  await ref.set({
    ...c,
    value: c.value ?? null,
    unit: c.unit ?? null,
    label: c.label ?? null,
    reviewed: false,
    source,
    createdAt,
  });

  invalidateAlertCache(dev);

  return ref.id;
}

export async function listRecentAlerts(
  dev: DeviceCtx,
  limit = 50
): Promise<AlertRecord[]> {
  const key = cacheKey(dev, limit);
  const cached = alertCache.get(key);

  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  const existingRequest = alertLoading.get(key);
  if (existingRequest) return existingRequest;

  const version = alertVersions.get(dev.id) ?? 0;

  let request!: Promise<AlertRecord[]>;

  request = (async () => {
    try {
      const snap = await dev.ref
        .collection("alerts")
        .orderBy("createdAt", "desc")
        .limit(limit)
        .get();

      const alerts: AlertRecord[] = snap.docs.map((d) => {
        const x = d.data();

        return {
          id: d.id,
          type: x.type,
          severity: x.severity,
          value: x.value ?? null,
          unit: x.unit ?? null,
          label: x.label ?? null,
          location: x.location,
          reviewed: !!x.reviewed,
          createdAt: (x.createdAt as FsTimestamp).toDate(),
        };
      });

      // Don't cache an old result if a new alert was created
      // or reviewed while this request was running.
      if ((alertVersions.get(dev.id) ?? 0) === version) {
        alertCache.set(key, {
          data: alerts,
          expiresAt: Date.now() + ALERT_CACHE_TTL_MS,
        });
      }

      return alerts;
    } finally {
      if (alertLoading.get(key) === request) {
        alertLoading.delete(key);
      }
    }
  })();

  alertLoading.set(key, request);

  return request;
}

export async function markAlertReviewed(
  dev: DeviceCtx,
  alertId: string
): Promise<boolean> {
  const ref = dev.ref.collection("alerts").doc(alertId);

  if (!(await ref.get()).exists) return false;

  await ref.update({
    reviewed: true,
    reviewedAt: FieldValue.serverTimestamp(),
  });

  invalidateAlertCache(dev);

  return true;
}

export const toAlertJson = (a: AlertRecord) => ({
  ...a,
  createdAt: a.createdAt.toISOString(),
});
