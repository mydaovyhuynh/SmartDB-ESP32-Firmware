import type { Request, Response } from "express";
import { deviceOf } from "../middleware/auth";
import { listRecentAlerts, markAlertReviewed, toAlertJson } from "../models/alertModels";

/** GET /api/alerts?severity=critical|warning (each item has everything the alert screen needs) */
export async function listAlerts(req: Request, res: Response) {
  const severity = typeof req.query.severity === "string" ? req.query.severity : null;
  const alerts = (await listRecentAlerts(deviceOf(res))).filter((a) => !severity || a.severity === severity);
  res.json({ alerts: alerts.map(toAlertJson) });
}

/** POST /api/alerts/:id/review */
export async function reviewAlert(req: Request, res: Response) {
  const found = await markAlertReviewed(deviceOf(res), String(req.params.id));
  if (!found) return void res.status(404).json({ error: "not_found" });
  res.json({ ok: true });
}