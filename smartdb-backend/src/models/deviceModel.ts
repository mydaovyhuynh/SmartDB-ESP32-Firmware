
import type {
  DocumentData,
  DocumentReference,
} from "firebase-admin/firestore";

import { db, Timestamp } from "../config/firebase";
import { config } from "../config/env";

export type DeviceCtx = {
  id: string;
  ref: DocumentReference;
  data: DocumentData;
};

export type Status = "online" | "stale" | "offline";

const devices = () => db.collection("devices");

let cachedDevice: DeviceCtx | null = null;
let loadingDevice: Promise<DeviceCtx> | null = null;

function toCtx(
  ref: DocumentReference,
  data: DocumentData
): DeviceCtx {
  return {
    id: ref.id,
    ref,
    data,
  };
}

export async function getDemoDevice(): Promise<DeviceCtx> {
  if (cachedDevice) return cachedDevice;

  // Prevent multiple simultaneous initialization reads.
  if (loadingDevice) return loadingDevice;

  loadingDevice = (async () => {
    const ref = devices().doc(config.deviceId);
    const snap = await ref.get();

    if (snap.exists) {
      cachedDevice = toCtx(ref, snap.data() ?? {});
      return cachedDevice;
    }

    const data: DocumentData = {
      name: config.deviceName,
      status: "offline",
      createdAt: Timestamp.now(),
    };

    await ref.create(data);

    cachedDevice = toCtx(ref, data);
    return cachedDevice;
  })();

  try {
    return await loadingDevice;
  } finally {
    loadingDevice = null;
  }
}

export async function listAllDevice(): Promise<DeviceCtx[]> {
  return [await getDemoDevice()];
}

export async function updateDevice(
  dev: DeviceCtx,
  fields: Record<string, unknown>
) {
  await dev.ref.update(fields);

  // Synchronize the in-memory context with Firestore updates.
  for (const [path, value] of Object.entries(fields)) {
    const parts = path.split(".");
    let current = dev.data;

    for (const part of parts.slice(0, -1)) {
      if (
        !current[part] ||
        typeof current[part] !== "object" ||
        Array.isArray(current[part])
      ) {
        current[part] = {};
      }

      current = current[part] as DocumentData;
    }

    current[parts[parts.length - 1]] = value;
  }
}

export async function setAlertCooldown(
  dev: DeviceCtx,
  key: string,
  at: FirebaseFirestore.Timestamp
) {
  await updateDevice(dev, {
    [`cooldown.${key}`]: at,
  });
}
