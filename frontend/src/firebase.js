import { initializeApp } from "firebase/app";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";
import { getStorage } from "firebase/storage";

const firebaseConfig = {
apiKey: "AIzaSyBXWVJvyG7wTeQUuNLM5lF8GKTvbMtmGrM",
  authDomain: "college-complaint-system-cb4bd.firebaseapp.com",
  projectId: "college-complaint-system-cb4bd",
  storageBucket: "college-complaint-system-cb4bd.firebasestorage.app",
  messagingSenderId: "675042508147",
  appId: "1:675042508147:web:e7d47b018ca82bba9cd906"
};

const app = initializeApp(firebaseConfig);

export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export default app;