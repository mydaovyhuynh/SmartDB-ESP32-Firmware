import { Router } from "express";
import { receiveReading } from "../controllers/deviceController";
import { deviceAuth } from "../middlewares/auth";
import { deviceLimiter } from "../middlewares/rateLimiters";
import { validateBody } from "../middlewares/validate";
import { ingestSchema } from "../models/schemas";

export const deviceRoutes = Router();

// Order matters: limit → who are you? → is the body valid? → do the work
deviceRoutes.post("/ingest", deviceLimiter, deviceAuth, validateBody(ingestSchema), receiveReading);
