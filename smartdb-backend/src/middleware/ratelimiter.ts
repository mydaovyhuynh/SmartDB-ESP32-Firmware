import {rateLimit} from "express-rate-limit";

export const deviceLimiter = rateLimit({windowMs: 60_000, limit: 30});

export const appLimiter = rateLimit({windowMs: 60_000, limit: 120});