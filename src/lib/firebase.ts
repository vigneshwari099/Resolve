import { initializeApp, getApps, getApp, type FirebaseApp } from 'firebase/app';
import {
  browserLocalPersistence,
  browserSessionPersistence,
  getAuth,
  GoogleAuthProvider,
  inMemoryPersistence,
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

export type FirebasePersistenceMode = 'local' | 'session' | 'memory' | 'default';

export interface AuthRuntimeEnvironment {
  initialized: boolean;
  appCount: number;
  hasRequiredConfig: boolean;
  projectId: string;
  authDomain: string;
  hostname: string;
  origin: string;
  isEmbeddedIframe: boolean;
  isSecureContext: boolean;
  persistenceMode: FirebasePersistenceMode;
}

const rawEnv =
  typeof import.meta !== 'undefined' && import.meta.env
    ? import.meta.env
    : ({} as Record<string, string | undefined>);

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
let activePersistenceMode: FirebasePersistenceMode = 'default';

function detectEmbeddedIframe(): boolean {
  if (typeof window === 'undefined') {
    return false;
  }
  try {
    return window.self !== window.top;
  } catch {
    // Accessing window.top throws a SecurityError when embedded inside a cross-origin iframe.
    return true;
  }
}

async function configureAuthPersistence(authInstance: Auth): Promise<FirebasePersistenceMode> {
  try {
    await setPersistence(authInstance, browserLocalPersistence);
    activePersistenceMode = 'local';
    return 'local';
  } catch {
    // Restricted storage (e.g. embedded preview iframe or private browsing): fall back cleanly.
  }

  try {
    await setPersistence(authInstance, browserSessionPersistence);
    activePersistenceMode = 'session';
    return 'session';
  } catch {
    // Session storage also unavailable: fall back to in-memory persistence so auth does not crash.
  }

  try {
    await setPersistence(authInstance, inMemoryPersistence);
    activePersistenceMode = 'memory';
    return 'memory';
  } catch {
    activePersistenceMode = 'default';
    return 'default';
  }
}

if (isFirebaseConfigured) {
  // Guarantee single Firebase application initialization across the lifecycle.
  firebaseApp = getApps().length > 0 ? getApp() : initializeApp(firebaseClientConfig);
  firebaseAuth = getAuth(firebaseApp);
  firestoreDb = getFirestore(firebaseApp);
  googleAuthProvider = new GoogleAuthProvider();
  googleAuthProvider.setCustomParameters({ prompt: 'select_account' });

  // Configure persistent authentication sessions across refreshes with safe storage fallbacks.
  if (typeof window !== 'undefined') {
    void configureAuthPersistence(firebaseAuth);
  }
}

/**
 * Returns sanitized runtime diagnostics for troubleshooting Firebase Auth without
 * ever exposing API keys, app IDs, tokens, or user PII.
 */
export function getAuthRuntimeEnvironment(): AuthRuntimeEnvironment {
  const hasWindow = typeof window !== 'undefined';
  return {
    initialized: Boolean(firebaseApp && firebaseAuth),
    appCount: getApps().length,
    hasRequiredConfig: isFirebaseConfigured,
    projectId: firebaseClientConfig.projectId,
    authDomain: firebaseClientConfig.authDomain,
    hostname: hasWindow ? window.location.hostname : '',
    origin: hasWindow ? window.location.origin : '',
    isEmbeddedIframe: detectEmbeddedIframe(),
    isSecureContext: hasWindow ? Boolean(window.isSecureContext) : false,
    persistenceMode: activePersistenceMode,
  };
}

export interface FirestoreRuntimeEnvironment {
  initialized: boolean;
  isConfigured: boolean;
  projectId: string;
  databaseId: string;
}

/**
 * Returns sanitized runtime diagnostics for Cloud Firestore without
 * exposing API keys, app IDs, tokens, or user PII.
 */
export function getFirestoreRuntimeEnvironment(): FirestoreRuntimeEnvironment {
  const activeDbId =
    firestoreDb &&
    typeof firestoreDb === 'object' &&
    '_databaseId' in firestoreDb &&
    typeof (firestoreDb as { _databaseId?: { database?: string } })._databaseId?.database ===
      'string'
      ? (firestoreDb as { _databaseId: { database: string } })._databaseId.database || '(default)'
      : '(default)';

  return {
    initialized: Boolean(firebaseApp && firestoreDb),
    isConfigured: isFirebaseConfigured,
    projectId: firebaseClientConfig.projectId || 'unconfigured',
    databaseId: activeDbId,
  };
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
