/**
 * Live Firebase Authentication Service (Phase 2A)
 *
 * Uses the official Firebase Web SDK configured via:
 * - VITE_FIREBASE_API_KEY
 * - VITE_FIREBASE_AUTH_DOMAIN
 * - VITE_FIREBASE_PROJECT_ID
 * - VITE_FIREBASE_APP_ID
 *
 * Synthetic demo profiles exist strictly for explicitly entered Demo Mode
 * and are never returned as real authenticated sessions.
 */

import {
  createUserWithEmailAndPassword,
  deleteUser,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type Unsubscribe,
  type User,
} from 'firebase/auth';
import {
  firebaseAuth,
  getAuthRuntimeEnvironment,
  googleAuthProvider,
  isFirebaseConfigured,
} from '@/src/lib/firebase';

export const RESEND_COOLDOWN_SECONDS = 60;

export interface AuthUserProfile {
  uid: string;
  displayName: string;
  email: string;
  emailVerified: boolean;
  photoURL?: string | null;
  provider: 'demo' | 'google' | 'password';
  isDemoMode: boolean;
}

export interface AuthActionResult {
  ok: boolean;
  configured: boolean;
  code?: string;
  message: string;
  hint?: string;
  requiresEmailVerification?: boolean;
  requiresRecentLogin?: boolean;
  user?: AuthUserProfile;
}

export interface MappedAuthError {
  code: string;
  message: string;
  hint?: string;
  isSessionExpired: boolean;
  isDuplicateAccount: boolean;
  requiresRecentLogin: boolean;
}

export interface AuthErrorContext {
  hostname?: string;
  isEmbeddedIframe?: boolean;
  projectId?: string;
}

/**
 * Logs sanitized Firebase Auth error diagnostics in development without ever
 * exposing credentials, API keys, tokens, emails, or passwords.
 */
export function logSanitizedAuthDiagnostic(
  action: string,
  code: string,
  context?: AuthErrorContext
): void {
  const isDev =
    typeof import.meta !== 'undefined' &&
    Boolean((import.meta as { env?: { DEV?: boolean } }).env?.DEV);
  if (!isDev || typeof console === 'undefined') {
    return;
  }

  const env = getAuthRuntimeEnvironment();
  console.warn('[Resolve Auth]', {
    action,
    code: code || 'auth/unknown',
    hostname: context?.hostname ?? env.hostname,
    isEmbeddedIframe: context?.isEmbeddedIframe ?? env.isEmbeddedIframe,
    projectId: context?.projectId ?? env.projectId,
    persistenceMode: env.persistenceMode,
  });
}

export function mapFirebaseAuthError(
  error: unknown,
  context?: AuthErrorContext
): MappedAuthError {
  const rawCode =
    typeof error === 'object' && error !== null && 'code' in error
      ? String((error as { code?: unknown }).code || '')
      : '';

  const runtime = getAuthRuntimeEnvironment();
  const hostname = context?.hostname ?? runtime.hostname;
  const isEmbeddedIframe = context?.isEmbeddedIframe ?? runtime.isEmbeddedIframe;
  const projectId = context?.projectId ?? (runtime.projectId || 'resolve-ai-6a70f');

  switch (rawCode) {
    case 'auth/email-already-in-use':
      return {
        code: rawCode,
        message:
          'An account with this email already exists. Please sign in instead or reset your password.',
        isSessionExpired: false,
        isDuplicateAccount: true,
        requiresRecentLogin: false,
      };
    case 'auth/account-exists-with-different-credential':
      return {
        code: rawCode,
        message:
          'An account already exists with this email using a different sign-in method.',
        hint: 'Sign in with your original email and password, or use the provider you registered with.',
        isSessionExpired: false,
        isDuplicateAccount: true,
        requiresRecentLogin: false,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return {
        code: rawCode,
        message: 'Invalid email or password. Please check your credentials and try again.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/invalid-email':
      return {
        code: rawCode,
        message: 'Please enter a valid email address.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/weak-password':
      return {
        code: rawCode,
        message: 'Please choose a stronger password (at least 8 characters recommended).',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/user-token-expired':
    case 'auth/id-token-expired':
    case 'auth/invalid-user-token':
      return {
        code: rawCode,
        message: 'Your session has expired. Please sign in again to continue.',
        isSessionExpired: true,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/requires-recent-login':
      return {
        code: rawCode,
        message:
          'For your security, please sign out and sign in again before deleting your account.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: true,
      };
    case 'auth/unauthorized-domain':
      return {
        code: rawCode,
        message: hostname
          ? `Google Sign-In is not authorized for "${hostname}" in Firebase project ${projectId}.`
          : 'This application hostname is not listed under Firebase Authentication → Settings → Authorized domains.',
        hint: hostname
          ? `Add "${hostname}" in Firebase Console → Authentication → Settings → Authorized domains, then retry.`
          : 'Add your current app hostname in Firebase Console → Authentication → Settings → Authorized domains.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/operation-not-allowed':
      return {
        code: rawCode,
        message: 'Google Sign-In is currently disabled for this Firebase project.',
        hint: `Enable Google under Firebase Console → Authentication → Sign-in method for project ${projectId}.`,
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/popup-blocked':
      return {
        code: rawCode,
        message: 'Your browser blocked the Google sign-in popup window.',
        hint: isEmbeddedIframe
          ? 'Embedded previews often block OAuth popups. Open Resolve directly in a standalone browser tab and allow popups for this site.'
          : 'Allow popups for this site in your browser address bar and try again.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/popup-closed-by-user':
      return {
        code: rawCode,
        message: 'Google sign-in was cancelled before completion.',
        hint: 'Click the Google sign-in button again when you are ready to continue.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/cancelled-popup-request':
      return {
        code: rawCode,
        message: 'Another sign-in window was opened before the previous request finished.',
        hint: 'Wait a moment and click Google sign-in once.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/operation-not-supported-in-this-environment':
    case 'auth/web-storage-unsupported':
      return {
        code: rawCode,
        message: 'Google sign-in popup cannot complete inside this restricted browser environment.',
        hint: isEmbeddedIframe
          ? 'Open Resolve in a standalone browser tab (outside the embedded preview) with cookies and web storage enabled.'
          : 'Ensure cookies and browser storage are enabled, then retry in a standard browser tab.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/invalid-api-key':
    case 'auth/app-not-authorized':
      return {
        code: rawCode,
        message: 'Firebase authentication configuration could not be verified.',
        hint: `Confirm the web API key and authorized domains match Firebase project ${projectId}.`,
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/internal-error':
      return {
        code: rawCode,
        message: 'Google sign-in encountered an unexpected authentication error.',
        hint: isEmbeddedIframe
          ? 'If you are using an embedded preview, open Resolve in a standalone browser tab and verify this hostname is authorized in Firebase Console.'
          : 'Check your connection, verify browser cookies are enabled, and retry.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/too-many-requests':
      return {
        code: rawCode,
        message: 'Too many authentication attempts. Please wait a moment before trying again.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/network-request-failed':
      return {
        code: rawCode,
        message: 'Network error while contacting Google or Firebase Authentication.',
        hint: 'Check your internet connection and disable any strict tracker or popup blocker blocking accounts.google.com.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    case 'auth/user-disabled':
      return {
        code: rawCode,
        message: 'This account has been disabled. Contact support if you believe this is an error.',
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
    default:
      return {
        code: rawCode || 'auth/unknown',
        message: 'Authentication could not be completed. Please try again.',
        hint: isEmbeddedIframe
          ? 'If signing in inside an embedded preview, try opening Resolve in a standalone browser tab.'
          : undefined,
        isSessionExpired: false,
        isDuplicateAccount: false,
        requiresRecentLogin: false,
      };
  }
}

export function getRemainingCooldownSeconds(
  lastSentAtMs: number | null,
  nowMs: number = Date.now(),
  cooldownSeconds: number = RESEND_COOLDOWN_SECONDS
): number {
  if (!lastSentAtMs || lastSentAtMs <= 0) {
    return 0;
  }
  const elapsedSeconds = Math.floor((nowMs - lastSentAtMs) / 1000);
  return Math.max(0, cooldownSeconds - elapsedSeconds);
}

export function toAuthUserProfile(firebaseUser: User): AuthUserProfile {
  const hasGoogleProvider = Array.isArray(firebaseUser.providerData)
    ? firebaseUser.providerData.some((p) => p?.providerId === 'google.com')
    : false;
  const provider: AuthUserProfile['provider'] = hasGoogleProvider ? 'google' : 'password';

  return {
    uid: firebaseUser.uid,
    displayName:
      firebaseUser.displayName?.trim() ||
      firebaseUser.email?.split('@')[0] ||
      'Resolve User',
    email: firebaseUser.email || '',
    emailVerified: Boolean(firebaseUser.emailVerified),
    photoURL: firebaseUser.photoURL?.trim() || null,
    provider,
    isDemoMode: false,
  };
}

let lastVerificationEmailSentAtMs: number | null = null;
let googlePopupInFlight = false;

export const firebaseAuthService = {
  get isConfigured(): boolean {
    return isFirebaseConfigured && Boolean(firebaseAuth);
  },

  subscribeToAuthState(callback: (user: AuthUserProfile | null) => void): Unsubscribe {
    if (!firebaseAuth) {
      callback(null);
      return () => {};
    }
    return onAuthStateChanged(firebaseAuth, (fbUser) => {
      callback(fbUser ? toAuthUserProfile(fbUser) : null);
    });
  },

  async signUpWithEmail(
    fullName: string,
    email: string,
    password: string
  ): Promise<AuthActionResult> {
    if (!firebaseAuth) {
      return {
        ok: false,
        configured: false,
        code: 'auth/unconfigured',
        message: 'Firebase Authentication environment variables are not configured.',
      };
    }

    const trimmedName = fullName.trim();
    const trimmedEmail = email.trim();

    if (!trimmedName || !trimmedEmail || password.length < 8) {
      return {
        ok: false,
        configured: true,
        code: 'auth/invalid-input',
        message: 'Enter your full name, a valid email address, and a password of at least 8 characters.',
      };
    }

    try {
      const credential = await createUserWithEmailAndPassword(
        firebaseAuth,
        trimmedEmail,
        password
      );
      await updateProfile(credential.user, { displayName: trimmedName });
      await sendEmailVerification(credential.user);
      lastVerificationEmailSentAtMs = Date.now();

      return {
        ok: true,
        configured: true,
        requiresEmailVerification: !credential.user.emailVerified,
        user: toAuthUserProfile(credential.user),
        message: `Account created. A verification link has been sent to ${trimmedEmail}. Please verify your email before accessing the workspace.`,
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      logSanitizedAuthDiagnostic('signUpWithEmail', mapped.code);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
        hint: mapped.hint,
      };
    }
  },

  async signInWithEmail(email: string, password: string): Promise<AuthActionResult> {
    if (!firebaseAuth) {
      return {
        ok: false,
        configured: false,
        code: 'auth/unconfigured',
        message: 'Firebase Authentication environment variables are not configured.',
      };
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !password) {
      return {
        ok: false,
        configured: true,
        code: 'auth/invalid-input',
        message: 'Please enter both your email address and password.',
      };
    }

    try {
      const credential = await signInWithEmailAndPassword(
        firebaseAuth,
        trimmedEmail,
        password
      );
      const profile = toAuthUserProfile(credential.user);
      return {
        ok: true,
        configured: true,
        requiresEmailVerification: !profile.emailVerified,
        user: profile,
        message: profile.emailVerified
          ? 'Signed in successfully.'
          : 'Please verify your email address before opening your workspace.',
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      logSanitizedAuthDiagnostic('signInWithEmail', mapped.code);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
        hint: mapped.hint,
      };
    }
  },

  async signInWithGoogle(): Promise<AuthActionResult> {
    if (!firebaseAuth || !googleAuthProvider) {
      logSanitizedAuthDiagnostic('signInWithGoogle', 'auth/unconfigured');
      return {
        ok: false,
        configured: false,
        code: 'auth/unconfigured',
        message: 'Firebase Google Authentication is not configured.',
        hint: 'Verify VITE_FIREBASE_API_KEY, VITE_FIREBASE_AUTH_DOMAIN, VITE_FIREBASE_PROJECT_ID, and VITE_FIREBASE_APP_ID are set.',
      };
    }

    if (googlePopupInFlight) {
      const mapped = mapFirebaseAuthError({ code: 'auth/cancelled-popup-request' });
      logSanitizedAuthDiagnostic('signInWithGoogle', mapped.code);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
        hint: mapped.hint,
      };
    }

    googlePopupInFlight = true;
    try {
      const credential = await signInWithPopup(firebaseAuth, googleAuthProvider);
      const profile = toAuthUserProfile(credential.user);
      return {
        ok: true,
        configured: true,
        requiresEmailVerification: !profile.emailVerified,
        user: profile,
        message: 'Signed in with Google.',
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      logSanitizedAuthDiagnostic('signInWithGoogle', mapped.code);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
        hint: mapped.hint,
      };
    } finally {
      googlePopupInFlight = false;
    }
  },

  getVerificationCooldownSeconds(): number {
    return getRemainingCooldownSeconds(lastVerificationEmailSentAtMs);
  },

  async resendVerificationEmail(): Promise<AuthActionResult> {
    if (!firebaseAuth || !firebaseAuth.currentUser) {
      return {
        ok: false,
        configured: Boolean(firebaseAuth),
        code: 'auth/no-current-user',
        message: 'Please sign in first to resend a verification email.',
      };
    }

    const remaining = getRemainingCooldownSeconds(lastVerificationEmailSentAtMs);
    if (remaining > 0) {
      return {
        ok: false,
        configured: true,
        code: 'auth/cooldown-active',
        message: `Please wait ${remaining} seconds before requesting another verification email.`,
      };
    }

    try {
      await sendEmailVerification(firebaseAuth.currentUser);
      lastVerificationEmailSentAtMs = Date.now();
      return {
        ok: true,
        configured: true,
        message: `Verification email resent to ${firebaseAuth.currentUser.email}.`,
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
      };
    }
  },

  async reloadCurrentUser(): Promise<AuthActionResult> {
    if (!firebaseAuth || !firebaseAuth.currentUser) {
      return {
        ok: false,
        configured: Boolean(firebaseAuth),
        code: 'auth/no-current-user',
        message: 'No active session found. Please sign in again.',
      };
    }

    try {
      await reload(firebaseAuth.currentUser);
      await firebaseAuth.currentUser.getIdToken(true);
      const profile = toAuthUserProfile(firebaseAuth.currentUser);
      return {
        ok: true,
        configured: true,
        requiresEmailVerification: !profile.emailVerified,
        user: profile,
        message: profile.emailVerified
          ? 'Email verified! Opening your workspace.'
          : 'Your email is still unverified. Click the link in your inbox and try again.',
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
      };
    }
  },

  async sendPasswordReset(email: string): Promise<AuthActionResult> {
    if (!firebaseAuth) {
      return {
        ok: false,
        configured: false,
        code: 'auth/unconfigured',
        message: 'Firebase Authentication is not configured.',
      };
    }

    const trimmedEmail = email.trim();
    if (!trimmedEmail) {
      return {
        ok: false,
        configured: true,
        code: 'auth/invalid-email',
        message: 'Enter your email address first so we can send a password reset link.',
      };
    }

    try {
      await sendPasswordResetEmail(firebaseAuth, trimmedEmail);
      return {
        ok: true,
        configured: true,
        message: `If an account exists for ${trimmedEmail}, a password reset link has been sent.`,
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
      };
    }
  },

  async getIdToken(forceRefresh = false): Promise<string | null> {
    if (!firebaseAuth || !firebaseAuth.currentUser) {
      return null;
    }
    try {
      return await firebaseAuth.currentUser.getIdToken(forceRefresh);
    } catch {
      return null;
    }
  },

  async logout(): Promise<AuthActionResult> {
    if (!firebaseAuth) {
      return {
        ok: true,
        configured: false,
        message: 'Signed out locally.',
      };
    }

    try {
      await signOut(firebaseAuth);
      return {
        ok: true,
        configured: true,
        message: 'Signed out safely.',
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
      };
    }
  },

  async deleteCurrentAuthUser(): Promise<AuthActionResult> {
    if (!firebaseAuth || !firebaseAuth.currentUser) {
      return {
        ok: false,
        configured: Boolean(firebaseAuth),
        code: 'auth/no-current-user',
        message: 'No authenticated account is currently signed in.',
      };
    }

    try {
      await deleteUser(firebaseAuth.currentUser);
      return {
        ok: true,
        configured: true,
        message: 'Your Firebase Authentication account has been permanently deleted.',
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        requiresRecentLogin: mapped.requiresRecentLogin,
        message: mapped.message,
      };
    }
  },

  async updateDisplayName(newName: string): Promise<AuthActionResult> {
    const trimmed = newName.trim().slice(0, 120);
    if (!trimmed) {
      return {
        ok: false,
        configured: Boolean(firebaseAuth),
        code: 'auth/invalid-input',
        message: 'Please enter a valid display name.',
      };
    }

    if (!firebaseAuth || !firebaseAuth.currentUser) {
      return {
        ok: false,
        configured: Boolean(firebaseAuth),
        code: 'auth/no-current-user',
        message: 'No active session found. Please sign in again.',
      };
    }

    try {
      await updateProfile(firebaseAuth.currentUser, { displayName: trimmed });
      const profile = toAuthUserProfile(firebaseAuth.currentUser);
      return {
        ok: true,
        configured: true,
        user: { ...profile, displayName: trimmed },
        message: 'Profile name updated.',
      };
    } catch (error) {
      const mapped = mapFirebaseAuthError(error);
      logSanitizedAuthDiagnostic('updateDisplayName', mapped.code);
      return {
        ok: false,
        configured: true,
        code: mapped.code,
        message: mapped.message,
      };
    }
  },

  createDemoProfile(): AuthUserProfile {
    return {
      uid: 'demo-synthetic-user',
      displayName: 'Ananya Krishnan (Demo)',
      email: 'demo@resolve.local',
      emailVerified: false,
      photoURL: null,
      provider: 'demo',
      isDemoMode: true,
    };
  },
};
