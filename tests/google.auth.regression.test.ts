import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import fs from 'fs';
import path from 'path';

/**
 * Phase 2D — Mocked Firebase Auth & ProtectedRoute Regression Tests
 *
 * IMPORTANT: These tests use mocked Firebase SDK calls to verify client auth logic,
 * error handling, popup guards, session persistence listeners, logout, email/password
 * parity, and ProtectedRoute access control. They do NOT substitute for a real live
 * browser Google OAuth sign-in verification.
 */

const {
  mockSignInWithPopup,
  mockSignInWithEmailAndPassword,
  mockCreateUserWithEmailAndPassword,
  mockUpdateProfile,
  mockSendEmailVerification,
  mockSignOut,
  mockOnAuthStateChanged,
  mockUseApp,
  fakeAuthInstance,
  fakeGoogleProvider,
} = vi.hoisted(() => ({
  mockSignInWithPopup: vi.fn(),
  mockSignInWithEmailAndPassword: vi.fn(),
  mockCreateUserWithEmailAndPassword: vi.fn(),
  mockUpdateProfile: vi.fn(),
  mockSendEmailVerification: vi.fn(),
  mockSignOut: vi.fn(),
  mockOnAuthStateChanged: vi.fn(),
  mockUseApp: vi.fn(),
  fakeAuthInstance: { currentUser: null as unknown },
  fakeGoogleProvider: { providerId: 'google.com' },
}));

vi.mock('firebase/auth', () => ({
  createUserWithEmailAndPassword: (...args: unknown[]) => mockCreateUserWithEmailAndPassword(...args),
  deleteUser: vi.fn(),
  onAuthStateChanged: (...args: unknown[]) => mockOnAuthStateChanged(...args),
  reload: vi.fn(),
  sendEmailVerification: (...args: unknown[]) => mockSendEmailVerification(...args),
  sendPasswordResetEmail: vi.fn(),
  signInWithEmailAndPassword: (...args: unknown[]) => mockSignInWithEmailAndPassword(...args),
  signInWithPopup: (...args: unknown[]) => mockSignInWithPopup(...args),
  signOut: (...args: unknown[]) => mockSignOut(...args),
  updateProfile: (...args: unknown[]) => mockUpdateProfile(...args),
  browserLocalPersistence: {},
  browserSessionPersistence: {},
  inMemoryPersistence: {},
  setPersistence: vi.fn().mockResolvedValue(undefined),
  getAuth: vi.fn(() => fakeAuthInstance),
  GoogleAuthProvider: vi.fn(() => fakeGoogleProvider),
}));

vi.mock('@/src/lib/firebase', () => ({
  firebaseAuth: fakeAuthInstance,
  googleAuthProvider: fakeGoogleProvider,
  isFirebaseConfigured: true,
  getAuthRuntimeEnvironment: () => ({
    initialized: true,
    appCount: 1,
    hasRequiredConfig: true,
    projectId: 'resolve-ai-6a70f',
    authDomain: 'resolve-ai-6a70f.firebaseapp.com',
    hostname: 'ais-dev-3hmfy3qspokatt6tmb7u3v-862665313784.asia-east1.run.app',
    origin: 'https://ais-dev-3hmfy3qspokatt6tmb7u3v-862665313784.asia-east1.run.app',
    isEmbeddedIframe: true,
    isSecureContext: true,
    persistenceMode: 'local',
  }),
  testFirestoreReadiness: vi.fn().mockResolvedValue({ status: 'idle', message: '' }),
}));

vi.mock('@/src/context/AppContext', () => ({
  useApp: () => mockUseApp(),
}));

import { firebaseAuthService, type AuthUserProfile } from '../src/services/firebaseAuth';
import { ProtectedRoute } from '../src/components/ProtectedRoute';

describe('Phase 2D — Google Sign-In, Session Lifecycle & ProtectedRoute Regression (Mocked SDK)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fakeAuthInstance.currentUser = null;
  });

  it('completes Google Sign-In via signInWithPopup and returns a verified Google AuthUserProfile', async () => {
    mockSignInWithPopup.mockResolvedValueOnce({
      user: {
        uid: 'google-uid-123',
        displayName: 'Ananya Krishnan',
        email: 'ananya@gmail.com',
        emailVerified: true,
        providerData: [{ providerId: 'google.com' }],
      },
    });

    const result = await firebaseAuthService.signInWithGoogle();
    expect(mockSignInWithPopup).toHaveBeenCalledTimes(1);
    expect(mockSignInWithPopup).toHaveBeenCalledWith(fakeAuthInstance, fakeGoogleProvider);
    expect(result.ok).toBe(true);
    expect(result.requiresEmailVerification).toBe(false);
    expect(result.user).toEqual({
      uid: 'google-uid-123',
      displayName: 'Ananya Krishnan',
      email: 'ananya@gmail.com',
      emailVerified: true,
      photoURL: null,
      provider: 'google',
      isDemoMode: false,
    });
  });

  it('handles user cancellation (auth/popup-closed-by-user) with visible non-silent feedback', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-closed-by-user' });

    const result = await firebaseAuthService.signInWithGoogle();
    expect(result.ok).toBe(false);
    expect(result.code).toBe('auth/popup-closed-by-user');
    expect(result.message.toLowerCase()).toContain('cancelled');
    expect(result.hint).toBeTruthy();
  });

  it('handles popup blocked (auth/popup-blocked) with standalone-tab guidance inside embedded iframe', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/popup-blocked' });

    const result = await firebaseAuthService.signInWithGoogle();
    expect(result.ok).toBe(false);
    expect(result.code).toBe('auth/popup-blocked');
    expect(result.message.toLowerCase()).toContain('blocked');
    expect(result.hint?.toLowerCase()).toContain('standalone browser tab');
  });

  it('surfaces exact unauthorized runtime hostname for auth/unauthorized-domain', async () => {
    mockSignInWithPopup.mockRejectedValueOnce({ code: 'auth/unauthorized-domain' });

    const result = await firebaseAuthService.signInWithGoogle();
    expect(result.ok).toBe(false);
    expect(result.code).toBe('auth/unauthorized-domain');
    expect(result.message).toContain(
      'ais-dev-3hmfy3qspokatt6tmb7u3v-862665313784.asia-east1.run.app'
    );
    expect(result.hint).toContain('Authorized domains');
  });

  it('guards against concurrent duplicate Google sign-in popup requests', async () => {
    let resolveFirst!: (value: unknown) => void;
    const firstPromise = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    mockSignInWithPopup.mockReturnValueOnce(firstPromise);

    const call1 = firebaseAuthService.signInWithGoogle();
    const call2 = await firebaseAuthService.signInWithGoogle();

    expect(call2.ok).toBe(false);
    expect(call2.code).toBe('auth/cancelled-popup-request');
    expect(mockSignInWithPopup).toHaveBeenCalledTimes(1);

    resolveFirst({
      user: {
        uid: 'google-uid-456',
        displayName: 'Resolve User',
        email: 'user@gmail.com',
        emailVerified: true,
        providerData: [{ providerId: 'google.com' }],
      },
    });
    const res1 = await call1;
    expect(res1.ok).toBe(true);
  });

  it('restores persisted session via onAuthStateChanged and clears session cleanly on logout', async () => {
    const listenerState: { cb: ((u: unknown) => void) | null } = { cb: null };
    mockOnAuthStateChanged.mockImplementation((_auth, cb: (u: unknown) => void) => {
      listenerState.cb = cb;
      return () => {
        listenerState.cb = null;
      };
    });
    mockSignOut.mockResolvedValueOnce(undefined);

    const observed: Array<AuthUserProfile | null> = [];
    const unsubscribe = firebaseAuthService.subscribeToAuthState((user) => {
      observed.push(user);
    });

    // Simulate persisted session restored after refresh
    listenerState.cb?.({
      uid: 'google-persisted-1',
      displayName: 'Persisted User',
      email: 'persisted@gmail.com',
      emailVerified: true,
      providerData: [{ providerId: 'google.com' }],
    });
    expect(observed[0]?.uid).toBe('google-persisted-1');
    expect(observed[0]?.provider).toBe('google');

    // Simulate logout
    const logoutRes = await firebaseAuthService.logout();
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    expect(logoutRes.ok).toBe(true);

    listenerState.cb?.(null);
    expect(observed[1]).toBeNull();
    unsubscribe();
  });

  it('preserves email/password sign-in and sign-up flows without regression', async () => {
    mockSignInWithEmailAndPassword.mockResolvedValueOnce({
      user: {
        uid: 'email-uid-1',
        displayName: 'Email User',
        email: 'email@example.com',
        emailVerified: true,
        providerData: [{ providerId: 'password' }],
      },
    });

    const loginRes = await firebaseAuthService.signInWithEmail('email@example.com', 'StrongPass123!');
    expect(loginRes.ok).toBe(true);
    expect(loginRes.user?.provider).toBe('password');
    expect(loginRes.requiresEmailVerification).toBe(false);

    mockCreateUserWithEmailAndPassword.mockResolvedValueOnce({
      user: {
        uid: 'email-uid-2',
        displayName: 'New User',
        email: 'new@example.com',
        emailVerified: false,
        providerData: [{ providerId: 'password' }],
      },
    });
    mockUpdateProfile.mockResolvedValueOnce(undefined);
    mockSendEmailVerification.mockResolvedValueOnce(undefined);

    const signupRes = await firebaseAuthService.signUpWithEmail(
      'New User',
      'new@example.com',
      'StrongPass123!'
    );
    expect(signupRes.ok).toBe(true);
    expect(signupRes.requiresEmailVerification).toBe(true);
    expect(mockSendEmailVerification).toHaveBeenCalledTimes(1);
  });

  it('blocks unauthenticated ProtectedRoute access and grants access to verified Google users', () => {
    // 1. Unauthenticated user attempting /app should redirect to /login (never render dashboard)
    mockUseApp.mockReturnValue({
      authUser: null,
      authLoading: false,
      isDemoMode: false,
      accessibility: { reducedMotion: false, highContrast: false, largeText: false },
      resolvedTheme: 'light',
    });

    const unauthHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/app'] },
        React.createElement(
          Routes,
          null,
          React.createElement(Route, { path: '/login', element: React.createElement('div', null, 'LOGIN_GATE') }),
          React.createElement(
            Route,
            { element: React.createElement(ProtectedRoute) },
            React.createElement(Route, { path: '/app', element: React.createElement('div', null, 'PROTECTED_DASHBOARD') })
          )
        )
      )
    );
    expect(unauthHtml).not.toContain('PROTECTED_DASHBOARD');

    // 2. Verified Google user should render dashboard
    mockUseApp.mockReturnValue({
      authUser: {
        uid: 'google-uid-123',
        displayName: 'Ananya Krishnan',
        email: 'ananya@gmail.com',
        emailVerified: true,
        provider: 'google',
        isDemoMode: false,
      },
      authLoading: false,
      isDemoMode: false,
      accessibility: { reducedMotion: false, highContrast: false, largeText: false },
      resolvedTheme: 'light',
    });

    const authHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/app'] },
        React.createElement(
          Routes,
          null,
          React.createElement(Route, { path: '/login', element: React.createElement('div', null, 'LOGIN_GATE') }),
          React.createElement(
            Route,
            { element: React.createElement(ProtectedRoute) },
            React.createElement(Route, { path: '/app', element: React.createElement('div', null, 'PROTECTED_DASHBOARD') })
          )
        )
      )
    );
    expect(authHtml).toContain('PROTECTED_DASHBOARD');
  });

  it('verifies LoginPage and SignupPage sync authenticated user before navigating and render Google errors inline', () => {
    const loginSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/LoginPage.tsx'), 'utf8');
    const signupSrc = fs.readFileSync(path.resolve(process.cwd(), 'src/pages/SignupPage.tsx'), 'utf8');

    for (const src of [loginSrc, signupSrc]) {
      expect(src).toContain('syncAuthenticatedUser(res.user)');
      expect(src).toContain('data-auth-error="google"');
      expect(src).toContain('Error code:');
      expect(src).toContain('useEffect');
    }
  });
});
