import admin from "firebase-admin";
import { config } from "./env";

if (!admin.apps.length) {
  admin.initializeApp({
    credential: config.serviceAccountJson
      ? admin.credential.cert(JSON.parse(config.serviceAccountJson))
      : admin.credential.applicationDefault(),
  });
}

export const db = admin.firestore();
// Firestore rejects `undefined` values; this skips them instead of crashing a request.
db.settings({ ignoreUndefinedProperties: true });

export const auth = admin.auth();
export const messaging = admin.messaging();
export const FieldValue = admin.firestore.FieldValue;
export const Timestamp = admin.firestore.Timestamp;
