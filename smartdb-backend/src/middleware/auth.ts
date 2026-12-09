import {createHash, timingSafeEqual} from 'crypto';
import type {NextFunction, Request, Response} from 'express';
import {config} from '../config/env';
import {getDemoDevice, type DeviceCtx} from '../models/deviceModel';

//Middleware hands the device to controllers through res.locals
export const deviceOf = (res:Response) => res.locals.device as DeviceCtx;

// Hash both sides given(api key get from the http) expected(api key configure in env) so buffer always have the same length(same length is a must wherelse throw error), then compare 
const sha = (s:string) => createHash('sha256').update(s).digest();
const sameSecret = (given: string, expected: string) => timingSafeEqual(sha(given), sha(expected));

//Esp32: 
export async function deviceAuth(req: Request, res:Response, next: NextFunction){
    const key = req.header('x-device-key') ?? '';
    if(!key || !sameSecret(key, config.deviceApiKey)) return void res.status(401).json({error: 'unauthorized'});
    res.locals.device = await getDemoDevice();
    next();
}

//Mobile app
export async function appAuth(req: Request, res: Response, next: NextFunction){
    const key = req.header('x-app-key') ?? '';
    if(!key || !sameSecret(key, config.appApiKey)) return void res.status(401).json({error: 'unauthorized'});
    res.locals.device = await getDemoDevice();
    next();
}