// Tests every function that needs NO database. Run: npm run check:pure
import assert from "node:assert/strict";
import { config } from "../config/env";
import { LIMITS } from "../config/thresholds";
import { toAlertJson } from "../models/alertModel";
import { ingestSchema, periodSchema } from "../models/schemas";
import { errorHandler, notFound } from "../middlewares/errorHandler";
import { validateBody } from "../middlewares/validate";
import { shouldRunAi } from "../services/aiService";
import { evaluate, updateStrikes } from "../services/alertService";
import { deriveMode, safetyScore } from "../services/insightsService";
import { nextStatus } from "../services/monitorService";
import { normalize } from "../services/roboflowService";
import { roboflowEnabled } from "../services/roboflowService";
import { PNG } from "pngjs";
import { analyzeGrid, PALETTE_NAMES, renderPng } from "../services/thermalService";

let passed = 0, failed = 0;
function check(name: string, fn: () => void) {
  try { fn(); passed++; console.log(`  ok    ${name}`); }
  catch (e) { failed++; console.log(`  FAIL  ${name}\n        ${(e as Error).message.split("\n")[0]}`); }
}
const section = (t: string) => console.log(`\n${t}`);

// a tiny fake of Express's req/res, enough to call middleware directly
function fakeRes() {
  const r: any = { statusCode: 200, body: undefined };
  r.status = (c: number) => { r.statusCode = c; return r; };
  r.json = (b: unknown) => { r.body = b; return r; };
  return r;
}

section("config/");
check("env.ts: settings loaded with the right types", () => {
  assert.equal(typeof config.port, "number");
  assert.ok(config.deviceApiKey.length >= 16 && config.appApiKey.length >= 16);
  assert.ok(config.alertConfirmCount >= 1);
});
check("thresholds.ts: warning level is below critical level", () => {
  assert.ok(LIMITS.temp.warn < LIMITS.temp.crit);
  assert.ok(LIMITS.current.warn < LIMITS.current.crit);
});

section("models/schemas.ts");
check("ingestSchema accepts a normal current reading", () => assert.ok(ingestSchema.safeParse({ current: 8.4 }).success));
check("ingestSchema rejects a negative current", () => assert.ok(!ingestSchema.safeParse({ current: -1 }).success));
check("ingestSchema rejects a missing current", () => assert.ok(!ingestSchema.safeParse({}).success));
check("ingestSchema accepts a matching thermal grid", () =>
  assert.ok(ingestSchema.safeParse({ current: 1, thermal: { width: 2, height: 2, pixels: [20, 21, 22, 23] } }).success));
check("ingestSchema rejects pixels.length != width*height", () =>
  assert.ok(!ingestSchema.safeParse({ current: 1, thermal: { width: 2, height: 2, pixels: [20, 21, 22] } }).success));
check("ingestSchema rejects a pixel above 300 °C", () =>
  assert.ok(!ingestSchema.safeParse({ current: 1, thermal: { width: 1, height: 1, pixels: [301] } }).success));
check("periodSchema accepts day/week/month only", () => {
  assert.ok(periodSchema.safeParse("week").success);
  assert.ok(!periodSchema.safeParse("year").success);
});

section("models/alertModel.ts");
check("toAlertJson turns the Date into an ISO string", () => {
  const out = toAlertJson({ id: "a", type: "current", severity: "warning", value: 17, unit: "A", label: null, location: "x", reviewed: false, createdAt: new Date("2026-01-02T03:04:05Z") });
  assert.equal(out.createdAt, "2026-01-02T03:04:05.000Z");
});

section("services/alertService.ts");
check("evaluate: 22 A is a critical current candidate", () => {
  const r = evaluate({ current: 22 });
  assert.equal(r.length, 1); assert.equal(r[0].type, "current"); assert.equal(r[0].severity, "critical");
});
check("evaluate: 17 A is a warning", () => assert.equal(evaluate({ current: 17 })[0].severity, "warning"));
check("evaluate: 5 A is fine", () => assert.deepEqual(evaluate({ current: 5 }), []));
check("evaluate: 65 °C is a critical temperature", () => {
  const r = evaluate({ current: 5, maxTempC: 65 });
  assert.equal(r[0].type, "temperature"); assert.equal(r[0].severity, "critical");
});
check("evaluate: 50 °C is a warning, 30 °C is fine", () => {
  assert.equal(evaluate({ current: 5, maxTempC: 50 })[0].severity, "warning");
  assert.deepEqual(evaluate({ current: 5, maxTempC: 30 }), []);
});
check("evaluate: no thermal data means no temperature candidate", () =>
  assert.ok(!evaluate({ current: 5 }).some((c) => c.type === "temperature")));
check("updateStrikes: needs ALERT_CONFIRM_COUNT bad readings in a row", () => {
  const bad = evaluate({ current: 22 });
  let prev: Record<string, number> | undefined;
  for (let i = 1; i <= config.alertConfirmCount; i++) {
    const r = updateStrikes(prev, bad);
    assert.equal(r.confirmed.length, i >= config.alertConfirmCount ? 1 : 0);
    prev = r.strikes;
  }
});
check("updateStrikes: a good reading resets the counter", () => {
  const r1 = updateStrikes(undefined, evaluate({ current: 22 }));
  const r2 = updateStrikes(r1.strikes, evaluate({ current: 5 }));
  assert.deepEqual(r2.strikes, {});
});
check("updateStrikes: 'unmeasured' keeps temperature counters", () => {
  const hot = updateStrikes(undefined, evaluate({ current: 5, maxTempC: 70 }));
  const next = updateStrikes(hot.strikes, evaluate({ current: 5 }), ["temperature"]);
  assert.equal(next.strikes["temperature_critical"], 1);
});

section("services/thermalService.ts");
const grid = { width: 2, height: 2, pixels: [20, 30, 25, 40] };
check("analyzeGrid: min, max, average, hotspot position", () => {
  assert.deepEqual(analyzeGrid(grid), { minC: 20, maxC: 40, avgC: 28.8, hotspot: { x: 1, y: 1 } });
});
check("renderPng: valid PNG of the right size", () => {
  const png = renderPng(grid, analyzeGrid(grid));
  assert.equal(png.subarray(1, 4).toString(), "PNG");
  assert.equal(png.readUInt32BE(16), grid.width * config.thermalUpscale);
  assert.equal(png.readUInt32BE(20), grid.height * config.thermalUpscale);
});

check("renderPng: every palette gives a different picture", () => {
  const stats = analyzeGrid(grid);
  const pics = PALETTE_NAMES.map((palette) => renderPng(grid, stats, { palette }).toString("base64"));
  assert.equal(new Set(pics).size, PALETTE_NAMES.length);
});
check("renderPng: whitehot paints cold black and hot white; flipX mirrors it", () => {
  const strip = { width: 2, height: 1, pixels: [20, 40] };
  const px = (flipX: boolean) => PNG.sync.read(renderPng(strip, analyzeGrid(strip), { palette: "whitehot", smooth: false, upscale: 1, flipX, scale: "auto" })).data;
  assert.equal(px(false)[0], 0); assert.equal(px(false)[4], 255);   // [cold, hot]
  assert.equal(px(true)[0], 255); assert.equal(px(true)[4], 0);     // mirrored
});
check("renderPng: smooth and blocky are different pictures", () => {
  const stats = analyzeGrid(grid);
  assert.notEqual(renderPng(grid, stats, { smooth: true }).toString("base64"), renderPng(grid, stats, { smooth: false }).toString("base64"));
});

section("services/roboflowService.ts");
check("normalize: object-detection answer, sorted by confidence", () => {
  const r = normalize("p/1", { predictions: [{ class: "a", confidence: 0.4 }, { class: "b", confidence: 0.9, x: 1, y: 2, width: 3, height: 4 }] });
  assert.equal(r.topClass, "b"); assert.equal(r.topConfidence, 0.9); assert.equal(r.detections.length, 2);
});
check("normalize: classification answer", () => {
  const r = normalize("p/1", { predictions: { ok: { confidence: 0.2 }, hot: { confidence: 0.8 } } });
  assert.equal(r.topClass, "hot");
});
check("normalize: empty answer gives no detections", () => {
  const r = normalize("p/1", {});
  assert.deepEqual(r.detections, []); assert.equal(r.topClass, null);
});

section("services/aiService.ts");
check("shouldRunAi: only when Roboflow is configured; fresh device runs at once", () => {
  const fake: any = { data: {} };
  assert.equal(shouldRunAi(fake, 30, Date.now()), roboflowEnabled());
});

section("services/insightsService.ts");
check("deriveMode: offline and stale win over alerts", () => {
  assert.equal(deriveMode("offline", []), "offline");
  assert.equal(deriveMode("stale", [{ severity: "critical", reviewed: false }]), "stale");
});
check("deriveMode: unreviewed critical/warning alerts", () => {
  assert.equal(deriveMode("online", [{ severity: "critical", reviewed: false }]), "critical");
  assert.equal(deriveMode("online", [{ severity: "warning", reviewed: false }]), "warning");
});
check("deriveMode: reviewed alerts and none at all are normal", () => {
  assert.equal(deriveMode("online", [{ severity: "critical", reviewed: true }]), "normal");
  assert.equal(deriveMode("online", []), "normal");
});
check("safetyScore: 100 clean, drops per alert, never below 0", () => {
  assert.equal(safetyScore("online", []).value, 100);
  assert.equal(safetyScore("online", [{ severity: "critical", reviewed: false }]).value, 80);
  assert.equal(safetyScore("offline", []).value, 60);
  const many = Array.from({ length: 10 }, () => ({ severity: "critical" as const, reviewed: false }));
  assert.equal(safetyScore("offline", many).value, 0);
});

section("services/monitorService.ts");
check("nextStatus: online, stale, offline by silence time", () => {
  const now = 1_000_000_000;
  assert.equal(nextStatus(now - 1000, now), "online");
  assert.equal(nextStatus(now - (config.staleAfterSec + 1) * 1000, now), "stale");
  assert.equal(nextStatus(now - (config.offlineAfterSec + 1) * 1000, now), "offline");
});

section("middlewares/");
check("validateBody: bad body gets 400 and never reaches next()", () => {
  let nextCalled = false; const res = fakeRes();
  validateBody(ingestSchema)({ body: { current: -5 } } as any, res, () => { nextCalled = true; });
  assert.equal(res.statusCode, 400); assert.equal(res.body.error, "invalid_payload"); assert.equal(nextCalled, false);
});
check("validateBody: good body calls next()", () => {
  let nextCalled = false; const res = fakeRes();
  validateBody(ingestSchema)({ body: { current: 5 } } as any, res, () => { nextCalled = true; });
  assert.equal(nextCalled, true);
});
check("notFound answers 404", () => { const res = fakeRes(); notFound({} as any, res); assert.equal(res.statusCode, 404); });
check("errorHandler: client errors keep their status, others become 500", () => {
  const quiet = console.error; console.error = () => {};
  const a = fakeRes(); errorHandler({ status: 413, type: "entity.too.large" }, {} as any, a, () => {});
  const b = fakeRes(); errorHandler(new Error("boom"), {} as any, b, () => {});
  console.error = quiet;
  assert.equal(a.statusCode, 413); assert.equal(b.statusCode, 500);
});

console.log(`\n${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
