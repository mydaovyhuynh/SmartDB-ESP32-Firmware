import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { config } from "../config/env";
import { Timestamp } from "../config/firebase";
import { flushDevice, getDemoDevice, updateDevice, type Status } from "../models/deviceModel";
import { createAlert } from "./alertService";

/** Pure rule: how long since the last reading decides online / stale / offline. */
export function nextStatus(lastSeenMs: number, nowMs: number): Status {
  const ageSec = (nowMs - lastSeenMs) / 1000;
  return ageSec >= config.offlineAfterSec ? "offline" : ageSec >= config.staleAfterSec ? "stale" : "online";
}

/** Marks a silent device stale/offline (works on the in-memory copy, so it costs no reads). Run a single instance. */
export async function checkDevices() {
  const dev = await getDemoDevice();
  const lastSeen = (dev.data.lastSeen as FsTimestamp | undefined)?.toMillis();
  if (lastSeen) {
    const next = nextStatus(lastSeen, Date.now());
    const prev = (dev.data.status ?? "online") as Status;
    if (next !== prev) {
      await updateDevice(dev, { status: next, statusChangedAt: Timestamp.now() });
      if (next === "offline") {
        await createAlert(dev, { type: "connection_lost", severity: "warning", location: "Smart DB gateway" }, "system");
      }
    }
  }
  await flushDevice(); // also saves the last readings if the ESP32 has gone quiet
}

export function startMonitor() {
  const run = () => checkDevices().catch((e) => console.error("device check failed", e));
  setInterval(run, 60_000);
  run();
}
