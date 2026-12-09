import type { Request, Response } from "express";
import { deviceOf } from "../middleware/auth";
import { getLatestThermalFrame } from "../models/readingModel";
import { periodSchema } from "../models/schema";
import { buildHome, history } from "../services/insightService";

/** GET /api/home */
export async function getHome(_req: Request, res: Response) {
  res.json(await buildHome(deviceOf(res)));
}

/** GET /api/history?period=day|week|month */
export async function getHistory(req: Request, res: Response) {
  const period = periodSchema.safeParse(req.query.period ?? "day");
  if (!period.success) return void res.status(400).json({ error: "invalid_period" });
  res.json(await history(deviceOf(res), period.data));
}

/** GET /api/thermal/latest: the newest 32x24 grid, for drawing a heat map in the app. */
export async function getThermalLatest(_req: Request, res: Response) {
  const frame = await getLatestThermalFrame(deviceOf(res));
  if (!frame) return void res.status(404).json({ error: "no_thermal" });
  res.json({ ...frame, updatedAt: frame.updatedAt.toISOString(), ageSeconds: Math.round((Date.now() - frame.updatedAt.getTime()) / 1000) });
}