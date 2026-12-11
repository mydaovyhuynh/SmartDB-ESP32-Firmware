import type { NextFunction, Request, Response } from "express";

export function notFound(_req: Request, res: Response) {
  res.status(404).json({ error: "not_found" });
}

/** Express recognises an error handler by its FOUR parameters. Keep `_next` even though it's unused. */
export function errorHandler(err: unknown, _req: Request, res: Response, _next: NextFunction) {
  // Bad JSON (400) or a too-large body (413) is the client's fault, not ours
  const e = err as { status?: number; type?: string };
  if (e.status && e.status >= 400 && e.status < 500) return void res.status(e.status).json({ error: e.type ?? "bad_request" });
  console.error(err);
  res.status(500).json({ error: "internal" });
}
