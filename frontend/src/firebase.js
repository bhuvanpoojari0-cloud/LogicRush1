import { getApp, getApps, initializeApp } from "firebase/app";
import { getAnalytics, isSupported as isAnalyticsSupported } from "firebase/analytics";
import { getAuth } from "firebase/auth";
import { getFirestore } from "firebase/firestore";

function cleanEnvValue(value) {
  if (typeof value !== "string") return value;
  const trimmed = value.trim();
  if (
    (trimmed.startsWith('"') && trimmed.endsWith('"')) ||
    (trimmed.startsWith("'") && trimmed.endsWith("'"))
  ) {
    return trimmed.slice(1, -1).trim();
  }
  return trimmed;
}

export const firebaseConfig = {
  apiKey: cleanEnvValue(import.meta.env.VITE_FIREBASE_API_KEY),
  authDomain: cleanEnvValue(import.meta.env.VITE_FIREBASE_AUTH_DOMAIN),
  projectId: cleanEnvValue(import.meta.env.VITE_FIREBASE_PROJECT_ID),
  storageBucket: cleanEnvValue(import.meta.env.VITE_FIREBASE_STORAGE_BUCKET),
  messagingSenderId: cleanEnvValue(import.meta.env.VITE_FIREBASE_MESSAGING_SENDER_ID),
  appId: cleanEnvValue(import.meta.env.VITE_FIREBASE_APP_ID),
  measurementId: cleanEnvValue(import.meta.env.VITE_FIREBASE_MEASUREMENT_ID),
};

function isConfiguredValue(value) {
  return Boolean(
    value &&
      typeof value === "string" &&
      value.trim().length > 0 &&
      !value.trim().toLowerCase().startsWith("your_")
  );
}

/** Return true once the required Firebase Web App env vars are configured. */
export function isFirebaseConfigured() {
  return (
    isConfiguredValue(firebaseConfig.apiKey) &&
    isConfiguredValue(firebaseConfig.authDomain) &&
    isConfiguredValue(firebaseConfig.projectId) &&
    isConfiguredValue(firebaseConfig.appId)
  );
}

/** Initialize and return the Firebase App instance, or null if env vars are missing. */
export function initializeFirebaseIfConfigured() {
  if (!isFirebaseConfigured()) {
    return null;
  }
  return getApps().length > 0 ? getApp() : initializeApp(firebaseConfig);
}

export const app = initializeFirebaseIfConfigured();
export const auth = app ? getAuth(app) : null;
export const db = app ? getFirestore(app) : null;

/** Return the initialized Firebase App instance or throw a clear config error. */
export function getFirebaseApp() {
  const initialized = initializeFirebaseIfConfigured();
  if (!initialized) {
    throw new Error(
      "Firebase environment variables are missing or unconfigured in frontend/.env.local"
    );
  }
  return initialized;
}

/** Return the Firebase Auth instance for the configured Firebase App. */
export function getFirebaseAuth() {
  return auth ?? getAuth(getFirebaseApp());
}

/** Return the Cloud Firestore instance for the configured Firebase App. */
export function getFirebaseDb() {
  return db ?? getFirestore(getFirebaseApp());
}

/** Initialize Firebase Analytics in supported browser environments when measurementId is set. */
export async function getFirebaseAnalytics() {
  if (
    typeof window === "undefined" ||
    !isFirebaseConfigured() ||
    !isConfiguredValue(firebaseConfig.measurementId)
  ) {
    return null;
  }
  if (!(await isAnalyticsSupported())) {
    return null;
  }
  return getAnalytics(getFirebaseApp());
}
