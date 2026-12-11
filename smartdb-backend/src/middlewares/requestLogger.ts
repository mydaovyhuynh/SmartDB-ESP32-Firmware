import type { NextFunction, Request, Response } from "express";

/** Prints one line per request, e.g.  10:42:07 POST /api/ingest -> 202 (31 ms). Your window into what the ESP32 and the app are doing. */
export function requestLogger(req: Request, res: Response, next: NextFunction) {
  const start = Date.now();
  res.on("finish", () => {
    console.log(`${new Date().toLocaleTimeString()} ${req.method} ${req.originalUrl} -> ${res.statusCode} (${Date.now() - start} ms)`);
  });
  next();
}
