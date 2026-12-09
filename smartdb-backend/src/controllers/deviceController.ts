import type { Request, Response } from "express";
import type {IngestData} from "../models/schema";
import {deviceOf} from '../middleware/auth';
import {processReading} from "../services/ingestService";



export async function receiveReading(req: Request, res: Response){
    console.log("received: current =", req.body.current, "| thermal pixels =", req.body.thermal?.pixels.length ?? "none");
    const result = await processReading(deviceOf(res), req.body as IngestData);
    res.json(result.summary);
    if(result.afterResponse) result.afterResponse();
}