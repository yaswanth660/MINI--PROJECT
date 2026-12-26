const { initializeApp, cert } = require("firebase-admin/app");
const { getFirestore } = require("firebase-admin/firestore");
const { getAuth } = require("firebase-admin/auth");
const { getStorage } = require("firebase-admin/storage");

let serviceAccount;

// Prefer environment variable in production hosts (e.g., Render free tier),
// falling back to the local service account file for development.
if (process.env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    serviceAccount = JSON.parse(process.env.FIREBASE_SERVICE_ACCOUNT_JSON);
} else {
    serviceAccount = require("./college-complaint-system-cb4bd-firebase-adminsdk-fbsvc-410a4c8cff.json");
}

const app = initializeApp({
    credential: cert(serviceAccount)
});

const db = getFirestore(app);
const auth = getAuth(app);
const storage = getStorage(app);

module.exports = {
    db,
    auth,
    storage
};
