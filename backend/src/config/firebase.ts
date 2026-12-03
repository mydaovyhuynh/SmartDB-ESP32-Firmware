import { initializeApp, getApps, cert, applicationDefault } from "firebase-admin/app";
import { getFirestore, FieldValue, Timestamp } from "firebase-admin/firestore";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";
import {config} from './env';


const firebaseApp = getApps().length
  ? getApps()[0]
  : initializeApp({
      credential: config.serviceAccountJson
        ? cert(JSON.parse(config.serviceAccountJson))
        : applicationDefault(),
    });

export const db = getFirestore(firebaseApp);

db.settings({ ignoreUndefinedProperties: true });

export const auth = getAuth(firebaseApp);
export const messaging = getMessaging(firebaseApp);
export { FieldValue, Timestamp };