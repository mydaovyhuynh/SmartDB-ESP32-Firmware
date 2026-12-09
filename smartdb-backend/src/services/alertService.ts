import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { config } from "../config/env";
import { Timestamp } from "../config/firebase";
import { LIMITS } from "../config/threshold";
import { insertAlert, type AlertSource, type AlertType, type Candidate } from "../models/alertModels";
import { setAlertCooldown, type DeviceCtx } from "../models/deviceModel";

//Check sensor readings against thresholds and return a list of candidates for alerts. The caller can then decide whether to create an alert or not, based on cooldowns and other factors.
export function evaluate(r: { current: number; maxTempC?: number; circuit?: string }): Candidate[] {
  const out: Candidate[] = [];
  const box = "Main distribution box";
  const circuit = r.circuit ?? "Main circuit";

  if (r.maxTempC !== undefined) {
    if (r.maxTempC >= LIMITS.temp.critical) out.push({ type: "temperature", severity: "critical", value: r.maxTempC, unit: "°C", location: box });
    else if (r.maxTempC >= LIMITS.temp.warning) out.push({ type: "temperature", severity: "warning", value: r.maxTempC, unit: "°C", location: box });
  }
  if (r.current >= LIMITS.current.critical) out.push({ type: "current", severity: "critical", value: r.current, unit: "A", location: circuit });
  else if (r.current >= LIMITS.current.warning) out.push({ type: "current", severity: "warning", value: r.current, unit: "A", location: circuit });
  return out;
}

const keyOf = (c: Candidate) => `${c.type}_${c.severity}`;

/**
 * checks whether a dangerous reading happens repeatedly before confirming an alert.
 * Debounce: a reading must look bad ALERT_CONFIRM_COUNT times in a row before it becomes an alert,
 * so one noisy sample doesn't wake anyone up. `unmeasured` = types this request carried no data for
 * (a current-only frame has no temperature), their counters are kept as they were.
 */


export function updateStrikes(
  prev: Record<string, number> | undefined,
  candidates: Candidate[],
  unmeasured: AlertType[] = []
) {
  const strikes: Record<string, number> = {};

  // Preserve counters only for measurements not included in this request.
  for (const [key, value] of Object.entries(prev ?? {})) {
    if (unmeasured.some((type) => key.startsWith(`${type}_`))) {
      strikes[key] = value;
    }
  }

  // A normal measured condition resets its previous strikes.
  // Only current candidates receive new strikes.
  for (const candidate of candidates) {
    const key = keyOf(candidate);
    strikes[key] = (prev?.[key] ?? 0) + 1;
  }

  const confirmed = candidates.filter(
    (candidate) =>
      strikes[keyOf(candidate)] >= config.alertConfirmCount
  );

  return { strikes, confirmed };
}

// export function updateStrikes(prev: Record<string, number> | undefined, candidates: Candidate[], unmeasured: AlertType[] = []) {
//   const strikes: Record<string, number> = {};
//   for (const [k, v] of Object.entries(prev ?? {})) if (unmeasured.some((t) => k.startsWith(`${t}_`))) strikes[k] = v;
//   for (const c of candidates) strikes[keyOf(c)] = (prev?.[keyOf(c)] ?? 0) + 1;
//   const confirmed = candidates.filter((c) => strikes[keyOf(c)] >= config.alertConfirmCount);
//   return { strikes, confirmed };
// }

/** Saves the alert, unless the same type+severity already fired within the cooldown. */
export async function createAlert(dev: DeviceCtx, c: Candidate, source: AlertSource): Promise<string | null> {
  const key = keyOf(c);
  const cooldowns = (dev.data.cooldowns ?? {}) as Record<string, FsTimestamp>;
  const last = cooldowns[key]?.toMillis() ?? 0;
  if (Date.now() - last < config.alertCooldownSec * 1000) return null;

  const now = Timestamp.now();
  const id = await insertAlert(dev, c, source, now);
  await setAlertCooldown(dev, key, now);
  dev.data.cooldowns = { ...cooldowns, [key]: now }; // keep our in-memory copy fresh

  return id;
}