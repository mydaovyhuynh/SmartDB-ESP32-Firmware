import type { DocumentData, DocumentReference } from "firebase-admin/firestore";
import { config } from "../config/env";
import { db, Timestamp } from "../config/firebase";

/** A device document plus its reference. In demo mode it is loaded ONCE and then kept in memory. */
export type DeviceCtx = { id: string; ref: DocumentReference; data: DocumentData };
export type Status = "online" | "stale" | "offline";

const devices = () => db.collection("devices");

/*
 * QUOTA SAVER: this server is the only thing that writes the device, so it can keep the newest copy in memory.
 * Requests read from memory (0 Firestore reads). Changes are applied in memory at once, and copied to Firestore
 * either immediately (updateDevice, for rare important changes) or in batches (patchDevice + flushDevice).
 */
let cached: DeviceCtx | null = null;
let dirty: Record<string, unknown> = {}; // changes not yet saved to Firestore
let lastFlush = 0;

/** "latest.current" -> data.latest.current = value */
function applyLocally(data: DocumentData, fields: Record<string, unknown>) {
  for (const [path, value] of Object.entries(fields)) {
    const parts = path.split(".");
    let o: any = data;
    for (const p of parts.slice(0, -1)) {
      if (typeof o[p] !== "object" || o[p] === null) o[p] = {};
      o = o[p];
    }
    o[parts[parts.length - 1]] = value;
  }
}

/** Demo mode: exactly one device. `fresh = true` re-reads it from Firestore (only the tests need that). */
export async function getDemoDevice(fresh = false): Promise<DeviceCtx> {
  if (cached && !fresh) return cached;
  const ref = devices().doc(config.deviceId);
  const snap = await ref.get();
  let data: DocumentData;
  if (snap.exists) {
    data = snap.data()!;
  } else {
    data = { name: config.deviceName, status: "offline", createdAt: Timestamp.now() };
    await ref.set(data);
  }
  if (cached) cached.data = data; // keep the same object so everyone holding it sees the update
  else cached = { id: ref.id, ref, data };
  return cached;
}

export async function listAllDevices(): Promise<DeviceCtx[]> {
  return (await devices().get()).docs.map((d) => ({ id: d.id, ref: d.ref, data: d.data() ?? {} }));
}

/** Important change (a status change): applied in memory AND written to Firestore right now. */
export async function updateDevice(dev: DeviceCtx, fields: Record<string, unknown>) {
  applyLocally(dev.data, fields);
  for (const k of Object.keys(fields)) delete dirty[k]; // this newer value replaces any waiting one
  await dev.ref.update(fields);
}

/** Routine change (every reading): applied in memory now, saved to Firestore later by flushDevice. */
export function patchDevice(dev: DeviceCtx, fields: Record<string, unknown>) {
  applyLocally(dev.data, fields);
  Object.assign(dirty, fields);
}

/** Copies waiting changes to Firestore, at most once per SAVE_EVERY_SEC (or always when `force`). Never throws. */
export async function flushDevice(force = false) {
  if (!cached || Object.keys(dirty).length === 0) return;
  if (!force && Date.now() - lastFlush < config.saveEverySec * 1000) return;
  const batch = dirty;
  dirty = {};
  lastFlush = Date.now();
  try {
    await cached.ref.update(batch);
  } catch (e) {
    dirty = { ...batch, ...dirty }; // keep it and try again next time (for example after the daily quota resets)
    console.error("could not save device state:", e instanceof Error ? e.message : e);
  }
}

export const setAlertCooldown = (dev: DeviceCtx, key: string, at: FirebaseFirestore.Timestamp) =>
  patchDevice(dev, { [`cooldowns.${key}`]: at });
