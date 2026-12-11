import { rateLimit } from "express-rate-limit";

// The ESP32 should post about every 10 s, so 30 per minute is plenty.
export const deviceLimiter = rateLimit({ windowMs: 60_000, limit: 30 });

export const appLimiter = rateLimit({ windowMs: 60_000, limit: 120 });
