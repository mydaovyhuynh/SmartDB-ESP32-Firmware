import {Router} from "express";
import {receiveReading} from "../controllers/deviceController";
import {deviceAuth, appAuth} from "../middleware/auth";
import {deviceLimiter} from "../middleware/ratelimiter";
import {validateBody} from "../middleware/validate";
import {ingestSchema} from "../models/schema";

export const deviceRoutes = Router();

//order of handlers is important, first check the device api key, then validate the body, then process the reading
deviceRoutes.post("/ingest", deviceLimiter, deviceAuth, validateBody(ingestSchema), receiveReading); //only handle http post from the ESP32 device, not from the mobile app
