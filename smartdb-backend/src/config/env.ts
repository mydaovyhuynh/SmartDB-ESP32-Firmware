import "dotenv/config";
import { z } from "zod";

const text = z.string().optional().transform((v)=> v || undefined);

const env = z.object({
    PORT: z.coerce.number().default(3000),
    FIREBASE_SERVICE_ACCOUNT_JSON: text,
    FIREBASE_WEB_API_KEY: text,
    DEVICE_ID: z.string().regex(/^[A-Za-z0-9_-]{3,64}$/).default("sdb-kh-00418"),
    DEVICE_NAME: z.string().default("Smart DB — Main"),
    DEVICE_API_KEY: z.string().min(16, "DEVICE_API_KEY must be at least 16 characters"),
    APP_API_KEY: z.string().min(16, "APP_API_KEY must be at least 16 characters"),
    MAINS_VOLTAGE: z.coerce.number().default(230),
    STALE_AFTER_SEC: z.coerce.number().default(180),
    OFFLINE_AFTER_SEC: z.coerce.number().default(900),
    ALERT_COOLDOWN_SEC: z.coerce.number().default(600),
    ALERT_CONFIRM_COUNT: z.coerce.number().int().min(1).default(2),
    ROBOFLOW_API_KEY: text,
    ROBOFLOW_MODEL: text,
    ROBOFLOW_MIN_CONFIDENCE:z.coerce.number().min(0).max(1).default(0.5),
    AI_INTERVAL_SEC:z.coerce.number().default(30),
    THERMAL_SCALE: z.enum(['auto','fixed']).default('auto'),
    THERMAL_MIN_C: z.coerce.number().default(20),
  THERMAL_MAX_C: z.coerce.number().default(100),
  THERMAL_UPSCALE: z.coerce.number().int().min(1).max(20).default(10),
}).parse(process.env);

export const config = {
    port: env.PORT,
    serviceAccountJson: env.FIREBASE_SERVICE_ACCOUNT_JSON,
    firebaseWebApiKey: env.FIREBASE_WEB_API_KEY,
    deviceId: env.DEVICE_ID,
    deviceName: env.DEVICE_NAME,
    deviceApiKey: env.DEVICE_API_KEY,
    appApiKey: env.APP_API_KEY,
    mainsVoltage: env.MAINS_VOLTAGE,
    staleAfterSec: env.STALE_AFTER_SEC,
    offlineAfterSec: env.OFFLINE_AFTER_SEC,
    alertCooldownSec: env.ALERT_COOLDOWN_SEC,
    alertConfirmCount: env.ALERT_CONFIRM_COUNT,
    roboflowModel: env.ROBOFLOW_MODEL,
    roboflowApiKey: env.ROBOFLOW_API_KEY,
    roboflowMinConfidence: env.ROBOFLOW_MIN_CONFIDENCE,
    aiIntervalSec: env.AI_INTERVAL_SEC,
    thermalScale: env.THERMAL_SCALE,
    thermalMinC: env.THERMAL_MIN_C,
    thermalMaxC: env.THERMAL_MAX_C,
    thermalUpscale: env.THERMAL_UPSCALE         
};