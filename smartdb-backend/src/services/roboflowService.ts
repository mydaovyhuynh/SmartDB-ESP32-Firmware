import { config } from "../config/env";

export interface Detection { class: string; confidence: number; x?: number; y?: number; width?: number; height?: number }
export interface AiResult { model: string; detections: Detection[]; topClass: string | null; topConfidence: number | null }

export const roboflowEnabled = () => Boolean(config.roboflowApiKey && config.roboflowModel);

/** Sends one PNG to your Roboflow model. The API key never leaves this server. */
export async function inferThermal(png: Buffer): Promise<AiResult> {
  if (!config.roboflowApiKey || !config.roboflowModel) throw new Error("roboflow_not_configured");

  const res = await fetch(`https://serverless.roboflow.com/${config.roboflowModel}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${config.roboflowApiKey}`, "Content-Type": "application/x-www-form-urlencoded" },
    body: png.toString("base64"),
    signal: AbortSignal.timeout(8000), // never let a slow external service hang us
  });
  if (!res.ok) throw new Error(`roboflow_http_${res.status}`);
  return normalize(config.roboflowModel, (await res.json()) as Record<string, any>); //notednoted
}

/** Handles object-detection (array) and classification (object) answers. */
export function normalize(model: string, json: Record<string, any>): AiResult {
  let detections: Detection[] = [];
  const p = json?.predictions;
  if (Array.isArray(p)) {
    detections = p
      .filter((d) => typeof d?.confidence === "number")
      .map((d) => ({ class: String(d.class ?? "unknown"), confidence: d.confidence, x: d.x, y: d.y, width: d.width, height: d.height }));
  } else if (p && typeof p === "object") {
    detections = Object.entries(p).map(([cls, v]) => ({ class: cls, confidence: Number((v as any)?.confidence ?? 0) }));
  }
  detections.sort((a, b) => b.confidence - a.confidence);
  return { model, detections, topClass: detections[0]?.class ?? null, topConfidence: detections[0]?.confidence ?? null };
}