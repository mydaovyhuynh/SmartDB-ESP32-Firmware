import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { FieldValue } from "../config/firebase";
import type { DeviceCtx } from "./deviceModel";

export type Severity = "info" | "warning" | "critical";
export type AlertType = "temperature" | "current" | "thermal_hotspot" | "current_anomaly" | "connection_lost" | "connection_restored";
export type AlertSource = "rule" | "edge" | "ai" | "system";

/** "Something looks wrong" before it is saved */
export interface Candidate { type: AlertType; severity: Severity; value?: number; unit?: string; label?: string; location: string }

/** An alert as read back from Firestore */
export interface AlertRecord {
  id: string; type: AlertType; severity: Severity; value: number | null; unit: string | null; label: string | null;
  location: string; reviewed: boolean; createdAt: Date;
}

/*
 * QUOTA SAVER: the newest 50 alerts are read from Firestore ONCE, then kept in memory.
 * New alerts and "reviewed" changes update the memory list too, so the app polling every few seconds costs 0 reads.
 */
const KEEP = 50;
const recentByDevice = new Map<string, AlertRecord[]>();

export async function insertAlert(dev: DeviceCtx, c: Candidate, source: AlertSource, createdAt: FsTimestamp): Promise<string> {
  const ref = dev.ref.collection("alerts").doc();
  await ref.set({ ...c, value: c.value ?? null, unit: c.unit ?? null, label: c.label ?? null, source, reviewed: false, createdAt });

  const list = recentByDevice.get(dev.id);
  if (list) {
    list.unshift({ id: ref.id, type: c.type, severity: c.severity, value: c.value ?? null, unit: c.unit ?? null, label: c.label ?? null, location: c.location, reviewed: false, createdAt: createdAt.toDate() });
    if (list.length > KEEP) list.length = KEEP;
  }
  return ref.id;
}

export async function listRecentAlerts(dev: DeviceCtx, limit = KEEP): Promise<AlertRecord[]> {
  let list = recentByDevice.get(dev.id);
  if (!list) {
    const snap = await dev.ref.collection("alerts").orderBy("createdAt", "desc").limit(KEEP).get();
    list = snap.docs.map((d) => {
      const x = d.data();
      return {
        id: d.id, type: x.type, severity: x.severity, value: x.value ?? null, unit: x.unit ?? null, label: x.label ?? null,
        location: x.location, reviewed: !!x.reviewed, createdAt: (x.createdAt as FsTimestamp).toDate(),
      };
    });
    recentByDevice.set(dev.id, list);
  }
  return list.slice(0, limit);
}

/** Returns false if the alert doesn't exist. */
export async function markReviewed(dev: DeviceCtx, id: string): Promise<boolean> {
  const inMemory = recentByDevice.get(dev.id)?.find((a) => a.id === id);
  const ref = dev.ref.collection("alerts").doc(id);
  if (!inMemory && !(await ref.get()).exists) return false; // only ask Firestore when the alert isn't in memory
  await ref.update({ reviewed: true, reviewedAt: FieldValue.serverTimestamp() });
  if (inMemory) inMemory.reviewed = true;
  return true;
}

/** The JSON shape the mobile app receives */
export const toAlertJson = (a: AlertRecord) => ({ ...a, createdAt: a.createdAt.toISOString() });
