import admin from 'firebase-admin';
import { HttpError } from '../middleware/errorHandler.js';
import { env, isFirebaseConfigured } from './env.js';
import { previewFirestore } from './previewStore.js';

let initialized = false;
let firestoreConfigured = false;

export function initializeFirebaseAdmin(): void {
  if (initialized || admin.apps.length > 0) {
    initialized = true;
    return;
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    admin.initializeApp({
      credential: admin.credential.applicationDefault(),
      storageBucket: env.firebaseStorageBucket || undefined,
    });
    initialized = true;
    return;
  }

  if (isFirebaseConfigured()) {
    admin.initializeApp({
      credential: admin.credential.cert({
        projectId: env.firebaseProjectId,
        clientEmail: env.firebaseClientEmail,
        privateKey: env.firebasePrivateKey,
      }),
      storageBucket: env.firebaseStorageBucket || undefined,
    });
    initialized = true;
    return;
  }

  console.warn(
    '[Firebase Admin] Credentials not configured. Set GOOGLE_APPLICATION_CREDENTIALS or FIREBASE_PROJECT_ID / FIREBASE_CLIENT_EMAIL / FIREBASE_PRIVATE_KEY in server/.env.'
  );
}

function assertFirebaseReady(): void {
  if (!isFirebaseConfigured() && admin.apps.length === 0) {
    throw new HttpError(
      503,
      'Firebase database is not configured on the server. Add your Firebase credentials to server/.env and restart the server.'
    );
  }
  initializeFirebaseAdmin();
}

export function getAuthAdmin() {
  assertFirebaseReady();
  return admin.auth();
}

export function getFirestoreAdmin(): admin.firestore.Firestore {
  if (!isFirebaseConfigured() && admin.apps.length === 0) {
    return previewFirestore as unknown as admin.firestore.Firestore;
  }
  assertFirebaseReady();
  const db = admin.firestore();
  if (!firestoreConfigured) {
    db.settings({ ignoreUndefinedProperties: true });
    firestoreConfigured = true;
  }
  return db;
}

export function getStorageAdmin() {
  assertFirebaseReady();
  return admin.storage();
}
