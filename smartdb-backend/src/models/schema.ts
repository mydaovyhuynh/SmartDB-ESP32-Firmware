import {z} from "zod";

export interface Grid {width: number, height: number, pixels: number[]};
export interface ThermalStats {minC: number, maxC: number, avgC: number, hotspot: {x: number, y: number}};
 
//WHAT THE ESP32 SENDS TO POST/api/ingest
//The ESP32 might send current readings frequently but only send thermal data when it has a new frame.

export const ingestSchema = z.object({
    current: z.number().min(0).max(200),
    circuit: z.string().max(60).optional(),
    thermal: z.object({
        width: z.number().int().min(1).max(64),
        height: z.number().int().min(1).max(64),
        pixels: z.array(z.number().min(-40).max(300)).max(4096),

    }).refine((data)=> data.pixels.length === data.width *data.height, "pixels.length must equal width*height").optional(),

    // Optional verdict from an edge model (e.g. Isolation Forest on the device)
    anomaly: z.object({
    type: z.literal("current_anomaly"),
    severity: z.enum(["warning", "critical"]),
    value: z.number().optional(),
    unit: z.string().max(8).optional(),
  }).optional(),
});

export type IngestData = z.infer<typeof ingestSchema>;

export const pushTokenSchema = z.object({
    token: z.string().max(20).max(4096),
    language: z.enum(['en', 'kh']).default('en'),
});

export const periodSchema = z.enum(['day', 'week', 'month']);   
export type Period = z.infer<typeof periodSchema>;