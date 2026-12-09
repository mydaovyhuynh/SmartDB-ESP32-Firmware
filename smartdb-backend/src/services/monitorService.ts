import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { config } from "../config/env";
import { Timestamp } from "../config/firebase";
import { listAllDevice, updateDevice, type Status } from "../models/deviceModel";
import { createAlert } from "./alertService";

/** Pure rule: how long since the last reading decides online / stale / offline. */
export function nextStatus(lastSeenMs: number, nowMs: number): Status {
  const ageSec = (nowMs - lastSeenMs) / 1000;
  return ageSec >= config.offlineAfterSec ? "offline" : ageSec >= config.staleAfterSec ? "stale" : "online";
}

/** Marks silent devices stale/offline. Run a single instance (or move this to Cloud Scheduler). */
export async function checkDevices() {
  const now = Date.now();
  for (const dev of await listAllDevice()) {
    const lastSeen = (dev.data.lastSeen as FsTimestamp | undefined)?.toMillis();
    if (!lastSeen) continue;

    const next = nextStatus(lastSeen, now);
    const prev = (dev.data.status ?? "online") as Status;
    if (next === prev) continue;

    await updateDevice(dev, { status: next, statusChangedAt: Timestamp.now() });
    if (next === "offline") {
      await createAlert({ ...dev, data: { ...dev.data, status: next } },
        { type: "connection_lost", severity: "warning", location: "Smart DB gateway" }, "system");
    }
  }
}

export function startMonitor() {
  const run = () => checkDevices().catch((e) => console.error("device check failed", e));
  setInterval(run, 60_000);
  run();
}