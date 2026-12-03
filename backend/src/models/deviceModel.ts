import type { DocumentData, DocumentReference} from "firebase-admin/firestore";
import {db, Timestamp} from "../config/firebase";
import {config} from "../config/env";

export type DeviceCtx = {id:string, ref:DocumentReference, data:DocumentData};
export type Status = 'online' | 'stale' | 'offline';

const devices = () => db.collection ('devices'); //db name device
const toCtx = (d: FirebaseFirestore.DocumentSnapshot): DeviceCtx =>({
    id: d.id,
    ref: d.ref,
    data:d.data() ?? {}
});

//Demo mode: have only 1 device. Load it and create the doc on the first call
export async function getDemoDevice(): Promise<DeviceCtx>{
    const ref = devices().doc(config.deviceId);
    const snap = await ref.get();
    if(snap.exists) return toCtx(snap);

    const data = {name: config.deviceName, status:"offline", createdAt: Timestamp.now()};
    await ref.set(data);
    return {id: ref.id, ref,data};
}

export async function listAllDevice(): Promise<DeviceCtx[]>{
    return(await devices().get()).docs.map(toCtx);
}

export const updateDevice = (dev: DeviceCtx, fields:Record<string, unknown>) =>
    dev.ref.update(fields);

export const setAlertCooldown = (dev: DeviceCtx, key: string, at:FirebaseFirestore.Timestamp)=>{
    dev.ref.update({[`cooldown.${key}`]:at});
}
