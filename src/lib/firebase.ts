import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  getAuth,
  GoogleAuthProvider,
  setPersistence,
  type Auth,
} from 'firebase/auth';
import { doc, getDocFromServer, getFirestore, type Firestore } from 'firebase/firestore';

export interface FirebaseClientConfig {
  apiKey: string;
  authDomain: string;
  projectId: string;
  appId: string;
}

const rawEnv = typeof import.meta !== 'undefined' && import.meta.env ? import.meta.env : ({} as Record<string, string | undefined>);

export const firebaseClientConfig: FirebaseClientConfig = {
  apiKey: String(rawEnv.VITE_FIREBASE_API_KEY || '').trim(),
  authDomain: String(rawEnv.VITE_FIREBASE_AUTH_DOMAIN || '').trim(),
  projectId: String(rawEnv.VITE_FIREBASE_PROJECT_ID || '').trim(),
  appId: String(rawEnv.VITE_FIREBASE_APP_ID || '').trim(),
};

export const isFirebaseConfigured: boolean = Boolean(
  firebaseClientConfig.apiKey &&
    firebaseClientConfig.authDomain &&
    firebaseClientConfig.projectId &&
    firebaseClientConfig.appId
);

let firebaseApp: FirebaseApp | null = null;
let firebaseAuth: Auth | null = null;
let firestoreDb: Firestore | null = null;
let googleAuthProvider: GoogleAuthProvider | null = null;

if (isFirebaseConfigured) {
  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseClientConfig);
  firebaseAuth = getAuth(firebaseApp);
  firestoreDb = getFirestore(firebaseApp);
  googleAuthProvider = new GoogleAuthProvider();
  googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

  // Configure persistent local authentication sessions across refreshes.
  if (typeof window !== 'undefined') {
    setPersistence(firebaseAuth, browserLocalPersistence).catch(() => {
      // Fall back to default SDK persistence if storage is restricted in private browsing.
    });
  }
}

export { firebaseApp, firebaseAuth, firestoreDb, googleAuthProvider };

export type FirestoreReadinessStatus =
  | 'idle'
  | 'checking'
  | 'ready'
  | 'permission_denied'
  | 'offline'
  | 'unconfigured';

export interface FirestoreReadinessResult {
  status: FirestoreReadinessStatus;
  message: string;
}

/**
 * Verifies live Cloud Firestore reachability and rules deployment for a verified user.
 * Never falls back to synthetic data on permission-denied or offline states.
 */
export async function testFirestoreReadiness(uid: string): Promise<FirestoreReadinessResult> {
  if (!isFirebaseConfigured || !firestoreDb) {
    return {
      status: 'unconfigured',
      message: 'Firebase client environment variables are not configured.',
    };
  }

  try {
    await getDocFromServer(doc(firestoreDb, 'users', uid));
    return {
      status: 'ready',
      message: 'Connected to Cloud Firestore.',
    };
  } catch (err: unknown) {
    const code = typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: string }).code) : '';
    const msg = err instanceof Error ? err.message : String(err);

    if (code === 'permission-denied' || msg.toLowerCase().includes('missing or insufficient permissions')) {
      return {
        status: 'permission_denied',
        message: 'You do not currently have access to cloud case storage.',
      };
    }

    if (
      code === 'unavailable' ||
      msg.toLowerCase().includes('client is offline') ||
      msg.toLowerCase().includes('failed to get document because the client is offline')
    ) {
      return {
        status: 'offline',
        message: 'Unable to connect. Please check your internet connection and try again.',
      };
    }

    return {
      status: 'offline',
      message: 'Unable to connect right now. Please try again.',
    };
  }
}
