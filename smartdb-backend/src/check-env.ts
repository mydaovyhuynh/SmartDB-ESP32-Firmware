import "dotenv/config";

console.log("path:", process.env.GOOGLE_APPLICATION_CREDENTIALS);
console.log("json set:", !!process.env.FIREBASE_SERVICE_ACCOUNT_JSON);