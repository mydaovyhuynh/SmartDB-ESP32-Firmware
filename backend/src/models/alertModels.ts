import type {Timestamp as FsTimestamp} from "firebase-admin/firestore";
import {FieldValue} from "../config/firebase";
import type {DeviceCtx} from "./deviceModel";
import { ref } from "process";

export type Severity = 'info'| 'warning' | 'critical';
export type AlertType = 'temperature' | 'current' | 'thermal_hotspot' | 'current_anomaly' | 'connection_lost'|'connection_restored' ;
export type AlertSource = 'rule' | 'edge'| 'ai'| 'system';


export interface Candidate {
    type: AlertType, 
    severity: Severity, 
    value?: number; unit?: string, 
    label?: string, 
    location: string, 
    };

    //alert structure after it has been retrieved from firestore. It has an id and a reviewed flag, and the createdAt timestamp is converted to a Date object.
export interface AlertRecord{
    id: string; 
    type: AlertType; 
    severity: Severity; 
    value: number|null; 
    unit: string|null; 
    label: string|null;
    location: string;
    reviewed: boolean;
    createdAt: Date;
}

export async function insertAlert(dev: DeviceCtx, c: Candidate, source: AlertSource, createdAt: FsTimestamp): Promise<string>{
    const ref = dev.ref.collection('alerts').doc();
    await ref.set({...c, 
        value: c.value ?? null,
        unit: c.unit ?? null,
        label: c.label ?? null,
        reviewed: false,
        source,
        createdAt
    });
    return ref.id;
}

export async function listRecentAlerts(dev: DeviceCtx, limit=50): Promise<AlertRecord[]>{
    const snap = await dev.ref.collection('alerts').orderBy('createdAt', 'desc').limit(limit).get();
    return snap.docs.map((d)=>{
        const x = d.data();
        return {
            id: d.id,
            type: x.type,
            severity: x.severity,
            value: x.value ?? null,
            unit: x.unit ?? null,
            label: x.label ?? null,
            location: x.location,
            reviewed: !!x.reviewed,
            createdAt: (x.createdAt as FsTimestamp).toDate()
        }

    });
}

export async function markAlertReviewed(dev: DeviceCtx, alertId: string): Promise<boolean>{
    const ref = dev.ref.collection('alerts').doc(alertId);
    if(!(await ref.get()).exists) return false;
    await ref.update({reviewed:true, 
        reviewedAt: FieldValue.serverTimestamp()});
    return true;
    
}
//The json shape the mobile app recieves
export const toAlertJson = (a: AlertRecord)=>({...a,
    createdAt: a.createdAt.toISOString()
});
