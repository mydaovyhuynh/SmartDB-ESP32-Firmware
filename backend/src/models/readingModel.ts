import type {Timestamp as FsTimestamp} from 'firebase-admin/firestore';
import {FieldValue, Timestamp} from '../config/firebase';
import type { DeviceCtx } from './deviceModel';
import type {Grid, ThermalStats} from './schema';


export async function addToHourlyRollup(dev: DeviceCtx, now: Date, v:{current:number; power:number; maxTempC?:number}){
    const hourStart = new Date(Math.floor(now.getTime() / (1000 * 60 * 60)) * (1000 * 60 * 60));
    const ref = dev.ref.collection('hourly').doc(hourStart.toISOString().slice(0, 13)); //pointer
    await ref.set({ //create the document if it doesn't exist, or update it if it does
        ts: Timestamp.fromDate(hourStart),
        n: FieldValue.increment(1),
        sumCurrent: FieldValue.increment(v.current),
        sumPower: FieldValue.increment(v.power),
       ...(v.maxTempC !== undefined ? {nTemp: FieldValue.increment(1), sumTemperature: FieldValue.increment(v.maxTempC)} : {}),
    }, {merge:true});
}
export interface HourlyRollup{
    ts: Date;
    n: number;
    nTemp: number;
    sumCurrent: number;
    sumPower: number;
    sumTemperature: number;
}
export async function getHourlyRollup(dev: DeviceCtx, sinceMs:number): Promise<HourlyRollup[]>{
    const snap = await dev.ref.collection('hourly').where('ts', '>=', new Date(sinceMs)).orderBy('ts').get();
    return snap.docs.map((d) =>{
        const x = d.data();
        return {
            ts: (x.ts as FsTimestamp).toDate(),
            n: x.n?? 0,
            nTemp: x.nTemp?? 0,
            sumCurrent: x.sumCurrent?? 0,
            sumPower: x.sumPower?? 0,
            sumTemperature: x.sumTemperature?? 0
        }
    });
}
//The newest thermal frame (1 doc, overwriiten every time a new frame is received) is stored in the 'latest' doc in the 'thermal' collection. This function retrieves it.
export const saveLatestThermalFrame = (dev: DeviceCtx, grid: Grid, stats: ThermalStats, at:FsTimestamp) => {
    return dev.ref.collection('thermal').doc('latest').set({
        ...grid,
        ...stats,
        updatedAt: at
    });
}

export type ThermalFrame = Grid & ThermalStats & {updatedAt: Date};


export async function getLatestThermalFrame(dev: DeviceCtx): Promise<ThermalFrame | null>{
    const d = await dev.ref.collection('thermal').doc('latest').get();
    if(!d.exists) return null;
    const x = d.data()!;
    return {
        width: x.width,
        height: x.height,
        pixel: x.pixel,
        minC: x.minC,
        maxC: x.maxC,
        avgC: x.avgC,
        hotspot: x.hotspot,
        updatedAt: (x.updatedAt as FsTimestamp).toDate()
    }
}

//Roboflow result 
export const addPrediction = (dev: DeviceCtx, data: Record<string, unknown>) => {
    return dev.ref.collection('predictions').add(data)};