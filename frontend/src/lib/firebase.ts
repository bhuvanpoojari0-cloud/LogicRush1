import { getApp, getApps, initializeApp, type FirebaseApp } from "firebase/app";
import { getAuth, type Auth } from "firebase/auth";
import { getFirestore, type Firestore } from "firebase/firestore";

const firebaseConfig = {
  apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
  authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
  projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
  storageBucket: import.meta.env.VITE_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID,
  appId: import.meta.env.VITE_FIREBASE_APP_ID,
};

function isConfiguredValue(value: string | undefined): value is string {
  return Boolean(
    value &&
      value.trim().length > 0 &&
      !value.trim().toLowerCase().startsWith("your_")
  );
}

/** Return true once all required Firebase Web App env vars are configured. */
export function isFirebaseConfigured(): boolean {
  return (
    isConfiguredValue(firebaseConfig.apiKey) &&
    isConfiguredValue(firebaseConfig.authDomain) &&
    isConfiguredValue(firebaseConfig.projectId) &&
    isConfiguredValue(firebaseConfig.appId)
  );
}

/** Initialize Firebase on startup when env vars are set; returns null otherwise. */
export function initializeFirebaseIfConfigured(): FirebaseApp | null {
  if (!isFirebaseConfigured()) {
    return null;
  }
  return getFirebaseApp();
}

/** Return the initialized Firebase App instance (safe across Vite HMR). */
export function getFirebaseApp(): FirebaseApp {
  if (!isFirebaseConfigured()) {
    throw new Error(
      "Firebase environment variables are missing or unconfigured in frontend/.env.local"
    );
  }
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

/** Return the Firebase Auth client for the configured Firebase App. */
export function getFirebaseAuth(): Auth {
  return getAuth(getFirebaseApp());
}

/** Return the Cloud Firestore client for the configured Firebase App. */
export function getFirebaseDb(): Firestore {
  return getFirestore(getFirebaseApp());
}
