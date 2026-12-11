import type { Timestamp as FsTimestamp } from "firebase-admin/firestore";
import { config } from "../config/env";
import { Timestamp } from "../config/firebase";
import { LIMITS } from "../config/thresholds";
import { insertAlert, type AlertSource, type AlertType, type Candidate } from "../models/alertModel";
import { setAlertCooldown, type DeviceCtx } from "../models/deviceModel";

/** Pure rules: a reading goes in, a list of "this looks bad" candidates comes out. */
export function evaluate(r: { current: number; maxTempC?: number; circuit?: string }): Candidate[] {
  const out: Candidate[] = [];
  const box = "Main distribution box";
  const circuit = r.circuit ?? "Main circuit";

  if (r.maxTempC !== undefined) {
    if (r.maxTempC >= LIMITS.temp.crit) out.push({ type: "temperature", severity: "critical", value: r.maxTempC, unit: "°C", location: box });
    else if (r.maxTempC >= LIMITS.temp.warn) out.push({ type: "temperature", severity: "warning", value: r.maxTempC, unit: "°C", location: box });
  }
  if (r.current >= LIMITS.current.crit) out.push({ type: "current", severity: "critical", value: r.current, unit: "A", location: circuit });
  else if (r.current >= LIMITS.current.warn) out.push({ type: "current", severity: "warning", value: r.current, unit: "A", location: circuit });
  return out;
}

const keyOf = (c: Candidate) => `${c.type}_${c.severity}`;

/**
 * Debounce: a reading must look bad ALERT_CONFIRM_COUNT times in a row before it becomes an alert,
 * so one noisy sample doesn't wake anyone up. `unmeasured` = types this request carried no data for
 * (a current-only frame has no temperature), their counters are kept as they were.
 */
export function updateStrikes(prev: Record<string, number> | undefined, candidates: Candidate[], unmeasured: AlertType[] = []) {
  const strikes: Record<string, number> = {};
  for (const [k, v] of Object.entries(prev ?? {})) if (unmeasured.some((t) => k.startsWith(`${t}_`))) strikes[k] = v;
  for (const c of candidates) strikes[keyOf(c)] = (prev?.[keyOf(c)] ?? 0) + 1;
  const confirmed = candidates.filter((c) => strikes[keyOf(c)] >= config.alertConfirmCount);
  return { strikes, confirmed };
}

/** Saves the alert, unless the same type+severity already fired within the cooldown. */
export async function createAlert(dev: DeviceCtx, c: Candidate, source: AlertSource): Promise<string | null> {
  const key = keyOf(c);
  const cooldowns = (dev.data.cooldowns ?? {}) as Record<string, FsTimestamp>;
  const last = cooldowns[key]?.toMillis() ?? 0;
  if (Date.now() - last < config.alertCooldownSec * 1000) return null;

  const now = Timestamp.now();
  const id = await insertAlert(dev, c, source, now);
  setAlertCooldown(dev, key, now); // updates memory now, saved to Firestore with the next batch

  return id;
}
