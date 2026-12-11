// Tests the functions that use Firestore, on a SEPARATE test device that is deleted afterwards.
// Run: npm run check:db      (needs your real Firebase credentials in .env)
process.env.DEVICE_ID = "sdb-test-check"; // set BEFORE the config loads: never touch the real demo device
import assert from "node:assert/strict";

let passed = 0, failed = 0;
async function check(name: string, fn: () => Promise<void>) {
  try { await fn(); passed++; console.log(`  ok    ${name}`); }
  catch (e) { failed++; console.log(`  FAIL  ${name}\n        ${(e as Error).message.split("\n")[0]}`); }
}

function fakeGrid(hot: boolean): number[] {
  const pixels: number[] = [];
  for (let y = 0; y < 24; y++) for (let x = 0; x < 32; x++) {
    pixels.push(+(28 + (hot ? 50 * Math.exp(-((x - 20) ** 2 + (y - 10) ** 2) / 18) : 0)).toFixed(1));
  }
  return pixels;
}

async function main() {
  const { config } = await import("../config/env");
  assert.equal(config.deviceId, "sdb-test-check", "refusing to run against the real device");
  const { db, Timestamp } = await import("../config/firebase");
  const devices = await import("../models/deviceModel");
  const readings = await import("../models/readingModel");
  const alertModel = await import("../models/alertModel");
  const { createAlert } = await import("../services/alertService");
  const { processReading } = await import("../services/ingestService");
  const { buildHome, history } = await import("../services/insightsService");
  const { roboflowEnabled } = await import("../services/roboflowService");

  const testRef = db.collection("devices").doc("sdb-test-check");
  await db.recursiveDelete(testRef); // clean start
  console.log("Using test device devices/sdb-test-check (deleted at the end)\n");

  console.log("config/firebase.ts + models/deviceModel.ts");
  let dev = await devices.getDemoDevice();
  await check("getDemoDevice creates the document on first call", async () => {
    assert.equal(dev.id, "sdb-test-check"); assert.equal(dev.data.status, "offline");
    assert.ok((await testRef.get()).exists);
  });
  await check("getDemoDevice returns the same device the second time", async () => {
    assert.equal((await devices.getDemoDevice()).id, dev.id);
  });
  await check("updateDevice changes a nested field", async () => {
    await devices.updateDevice(dev, { "latest.current": 5 });
    assert.equal(dev.data.latest.current, 5); // memory is updated at once
    assert.equal((await devices.getDemoDevice(true)).data.latest.current, 5); // and so is Firestore (fresh read)
  });
  await check("listAllDevices includes the test device", async () => {
    assert.ok((await devices.listAllDevices()).some((d) => d.id === "sdb-test-check"));
  });
  await check("patchDevice changes memory at once and flushDevice copies it to Firestore", async () => {
    devices.patchDevice(dev, { "latest.power": 1.5 });
    assert.equal(dev.data.latest.power, 1.5);
    await devices.flushDevice(true);
    assert.equal((await devices.getDemoDevice(true)).data.latest.power, 1.5);
  });
  await check("setAlertCooldown stores a timestamp", async () => {
    devices.setAlertCooldown(dev, "demo_key", Timestamp.now());
    await devices.flushDevice(true);
    assert.ok((await devices.getDemoDevice(true)).data.cooldowns.demo_key);
  });

  console.log("\nmodels/readingModel.ts");
  const stats = { minC: 28, maxC: 78, avgC: 31, hotspot: { x: 20, y: 10 } };
  await check("addToHourlyRollup adds up readings; getHourlyRollups reads them", async () => {
    await readings.addToHourlyRollup(dev, new Date(), { current: 8, power: 1.84, maxTempC: 40 });
    await readings.addToHourlyRollup(dev, new Date(), { current: 10, power: 2.3, maxTempC: 50 });
    const r = await readings.getHourlyRollups(dev, Date.now() - 3 * 3600_000);
    assert.equal(r.length, 1); assert.equal(r[0].n, 2); assert.equal(r[0].sumCurrent, 18); assert.equal(r[0].nTemp, 2);
  });
  await check("flushHourly writes one document for the hour", async () => {
    await readings.flushHourly(dev);
    const snap = await testRef.collection("hourly").get();
    assert.equal(snap.size, 1); assert.equal(snap.docs[0].data()!.n, 2);
  });
  await check("saveLatestThermal / getLatestThermal round trip", async () => {
    await readings.saveLatestThermal(dev, { width: 32, height: 24, pixels: fakeGrid(true) }, stats, Timestamp.now());
    const f = await readings.getLatestThermal(dev);
    assert.ok(f && f.pixels.length === 768 && f.maxC === 78);
    assert.ok((await testRef.collection("thermal").doc("latest").get()).exists); // the first frame is also saved to Firestore
  });
  await check("addPrediction stores a document", async () => {
    await readings.addPrediction(dev, { createdAt: Timestamp.now(), model: "test/1", detections: [], status: "ok" });
    assert.equal((await testRef.collection("predictions").get()).size, 1);
  });

  console.log("\nmodels/alertModel.ts");
  let alertId = "";
  await check("insertAlert + listRecentAlerts", async () => {
    alertId = await alertModel.insertAlert(dev, { type: "current", severity: "warning", value: 17, unit: "A", location: "x" }, "rule", Timestamp.now());
    const list = await alertModel.listRecentAlerts(dev);
    assert.equal(list.length, 1); assert.equal(list[0].id, alertId); assert.equal(list[0].reviewed, false);
  });
  await check("markReviewed flips the flag; unknown id returns false", async () => {
    assert.equal(await alertModel.markReviewed(dev, alertId), true);
    assert.equal((await alertModel.listRecentAlerts(dev))[0].reviewed, true);
    assert.equal((await testRef.collection("alerts").doc(alertId).get()).data()!.reviewed, true); // saved in Firestore too
    assert.equal(await alertModel.markReviewed(dev, "does-not-exist"), false);
  });

  console.log("\nservices/alertService.ts (createAlert)");
  dev = await devices.getDemoDevice();
  const lost = { type: "connection_lost" as const, severity: "warning" as const, location: "Smart DB gateway" };
  await check("createAlert saves the first alert", async () => {
    assert.ok(await createAlert(dev, lost, "system"));
  });
  await check("createAlert blocks a repeat within the cooldown (even after reloading from Firestore)", async () => {
    await devices.flushDevice(true);
    assert.equal(await createAlert(await devices.getDemoDevice(true), lost, "system"), null);
  });

  console.log("\nservices/ingestService.ts (processReading)");
  const N = config.alertConfirmCount;
  await check(`a 22 A reading needs ${N} in a row before an alert, then creates exactly one`, async () => {
    // a brand-new device starts "offline", and its first reading would add a "connection restored" alert, so start online
    await devices.updateDevice(await devices.getDemoDevice(), { status: "online" });
    let created = 0;
    for (let i = 0; i < N; i++) {
      const r = await processReading(await devices.getDemoDevice(), { current: 22 });
      if (i < N - 1) assert.equal(r.summary.alertsCreated, 0);
      created += r.summary.alertsCreated;
    }
    assert.equal(created, 1);
  });
  await check("thermal frames update latest.thermal, the saved grid and raise a temperature alert", async () => {
    let created = 0, first = true;
    for (let i = 0; i < N; i++) {
      const r = await processReading(await devices.getDemoDevice(), { current: 8, thermal: { width: 32, height: 24, pixels: fakeGrid(true) } });
      if (first) { assert.equal(r.summary.aiQueued, roboflowEnabled()); first = false; }
      assert.equal(r.summary.thermal, true);
      created += r.summary.alertsCreated;
    }
    assert.ok(created >= 1, "no temperature alert was created");
    const d = await devices.getDemoDevice();
    assert.ok(d.data.latest.thermal.maxC > 60); assert.equal(d.data.status, "online");
    assert.ok((await alertModel.listRecentAlerts(d)).some((a) => a.type === "temperature"));
  });

  await check("state survives a restart: after flushing, a fresh read from Firestore has the latest values", async () => {
    const mem = await devices.getDemoDevice();
    await devices.flushDevice(true);
    const fresh = (await testRef.get()).data()!;
    assert.equal(fresh.latest.current, mem.data.latest.current);
    assert.equal(fresh.status, "online");
  });

  console.log("\nservices/insightsService.ts");
  await check("buildHome returns mode, metrics, score and alerts", async () => {
    const h = await buildHome(await devices.getDemoDevice());
    assert.equal(h.device.status, "online"); assert.equal(h.mode, "critical");
    assert.equal(h.metrics.current, 8); assert.ok(h.metrics.maxTempC! > 60);
    assert.ok(h.score.value < 100); assert.ok(h.latestAlerts.length >= 1); assert.ok(h.unreviewedCount >= 1);
  });
  await check("history('day') returns 6 chart points per series", async () => {
    const hist = await history(await devices.getDemoDevice(), "day");
    assert.equal(hist.readings.current.length, 6); assert.equal(hist.readings.temperature.length, 6);
  });

  await db.recursiveDelete(testRef);
  console.log(`\n${passed} passed, ${failed} failed (test device deleted)`);
  process.exit(failed ? 1 : 0);
}

main().catch((e) => { console.error("check:db crashed:", e); process.exit(1); });
