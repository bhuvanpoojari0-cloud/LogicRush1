import type { Analytics } from "firebase/analytics";
import type { FirebaseApp } from "firebase/app";
import type { Auth } from "firebase/auth";
import type { Firestore } from "firebase/firestore";

export const firebaseConfig: {
  apiKey: string | undefined;
  authDomain: string | undefined;
  projectId: string | undefined;
  storageBucket: string | undefined;
  messagingSenderId: string | undefined;
  appId: string | undefined;
  measurementId: string | undefined;
};

export const app: FirebaseApp | null;
export const auth: Auth | null;
export const db: Firestore | null;

export function isFirebaseConfigured(): boolean;
export function initializeFirebaseIfConfigured(): FirebaseApp | null;
export function getFirebaseApp(): FirebaseApp;
export function getFirebaseAuth(): Auth;
export function getFirebaseDb(): Firestore;
export function getFirebaseAnalytics(): Promise<Analytics | null>;
