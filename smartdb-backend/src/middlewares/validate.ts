import type { NextFunction, Request, Response } from "express";
import type { ZodTypeAny } from "zod";

/** Checks req.body against a zod schema. Bad data never reaches the controller. */
export const validateBody = (schema: ZodTypeAny) => (req: Request, res: Response, next: NextFunction) => {
  const result = schema.safeParse(req.body);
  if (!result.success) {
    console.warn("  rejected body:", JSON.stringify(result.error.flatten().fieldErrors)); // so you can see WHY the ESP32's data was refused
    return void res.status(400).json({ error: "invalid_payload", details: result.error.flatten() });
  }
  req.body = result.data; // cleaned version, with defaults applied
  next();
};
