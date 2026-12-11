import "dotenv/config";
import { z } from "zod";

const flag = (def: boolean) => z.enum(["true", "false"]).default(def ? "true" : "false").transform((v) => v === "true");

// Empty strings in .env should count as "not set"
const text = z.string().optional().transform((v) => v || undefined);

const env = z.object({
  PORT: z.coerce.number().default(3000),
  FIREBASE_SERVICE_ACCOUNT_JSON: text,
  // Demo mode: one device, two shared secrets (generate each with: openssl rand -hex 24)
  DEVICE_ID: z.string().regex(/^[A-Za-z0-9_-]{3,64}$/).default("sdb-kh-00418"),
  DEVICE_NAME: z.string().default("Smart DB — Main"),
  DEVICE_API_KEY: z.string().min(16, "DEVICE_API_KEY must be at least 16 characters"),
  APP_API_KEY: z.string().min(16, "APP_API_KEY must be at least 16 characters"),
  STALE_AFTER_SEC: z.coerce.number().default(180),
  OFFLINE_AFTER_SEC: z.coerce.number().default(900),
  ALERT_COOLDOWN_SEC: z.coerce.number().default(600),
  SAVE_EVERY_SEC: z.coerce.number().min(1).default(30), // how often the in-memory state is copied to Firestore (saves quota)
  ALERT_CONFIRM_COUNT: z.coerce.number().int().min(1).default(2),
  MAINS_VOLTAGE: z.coerce.number().default(230),
  ROBOFLOW_API_KEY: text,
  ROBOFLOW_MODEL: text,
  ROBOFLOW_MIN_CONFIDENCE: z.coerce.number().min(0).max(1).default(0.5),
  AI_INTERVAL_SEC: z.coerce.number().default(30),
  THERMAL_SCALE: z.enum(["auto", "fixed"]).default("fixed"), // fixed = the same temperature always gets the same colour
  THERMAL_MIN_C: z.coerce.number().default(20),
  THERMAL_MAX_C: z.coerce.number().default(100),
  THERMAL_UPSCALE: z.coerce.number().int().min(1).max(30).default(10),
  THERMAL_PALETTE: z.enum(["ironbow", "rainbow", "whitehot", "blackhot"]).default("ironbow"),
  THERMAL_SMOOTH: flag(true),   // true = smooth (bilinear) like a real thermal camera, false = visible blocks
  THERMAL_FLIP_X: flag(false),  // mirror left/right
  THERMAL_FLIP_Y: flag(false),  // flip top/bottom
}).parse(process.env);

export const config = {
  port: env.PORT,
  serviceAccountJson: env.FIREBASE_SERVICE_ACCOUNT_JSON,
  deviceId: env.DEVICE_ID,
  deviceName: env.DEVICE_NAME,
  deviceApiKey: env.DEVICE_API_KEY,
  appApiKey: env.APP_API_KEY,
  staleAfterSec: env.STALE_AFTER_SEC,
  offlineAfterSec: env.OFFLINE_AFTER_SEC,
  alertCooldownSec: env.ALERT_COOLDOWN_SEC,
  saveEverySec: env.SAVE_EVERY_SEC,
  alertConfirmCount: env.ALERT_CONFIRM_COUNT,
  mainsVoltage: env.MAINS_VOLTAGE,
  roboflowApiKey: env.ROBOFLOW_API_KEY,
  roboflowModel: env.ROBOFLOW_MODEL,
  roboflowMinConfidence: env.ROBOFLOW_MIN_CONFIDENCE,
  aiIntervalSec: env.AI_INTERVAL_SEC,
  thermalScale: env.THERMAL_SCALE,
  thermalMinC: env.THERMAL_MIN_C,
  thermalMaxC: env.THERMAL_MAX_C,
  thermalUpscale: env.THERMAL_UPSCALE,
  thermalPalette: env.THERMAL_PALETTE,
  thermalSmooth: env.THERMAL_SMOOTH,
  thermalFlipX: env.THERMAL_FLIP_X,
  thermalFlipY: env.THERMAL_FLIP_Y,
};
