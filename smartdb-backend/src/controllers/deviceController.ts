import type { Request, Response } from "express";
import type { IngestBody } from "../models/schemas";
import { deviceOf } from "../middlewares/auth";
import { processReading } from "../services/ingestService";

/** POST /api/ingest: the ESP32 reports a reading. */
export async function receiveReading(req: Request, res: Response) {
  const result = await processReading(deviceOf(res), req.body as IngestBody);
  res.status(202).json(result.summary); // reply first, so the ESP32 never waits for AI
  result.afterResponse?.();
}
