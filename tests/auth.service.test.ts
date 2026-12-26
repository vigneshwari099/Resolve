import { describe, expect, it, vi } from 'vitest';
import {
  getRemainingCooldownSeconds,
  logSanitizedAuthDiagnostic,
  mapFirebaseAuthError,
  RESEND_COOLDOWN_SECONDS,
  toAuthUserProfile,
} from '../src/services/firebaseAuth';
import { getAuthRuntimeEnvironment } from '../src/lib/firebase';
import { formatINRFromPaise, rupeesToPaise } from '../src/lib/utils';

describe('Authentication Error Mapping, Verification Cooldown & Integer Paise Helpers', () => {
  it('maps duplicate account errors cleanly', () => {
    const dup = mapFirebaseAuthError({ code: 'auth/email-already-in-use' });
    expect(dup.isDuplicateAccount).toBe(true);
    expect(dup.isSessionExpired).toBe(false);
    expect(dup.message.toLowerCase()).toContain('already exists');

    const diffCred = mapFirebaseAuthError({
      code: 'auth/account-exists-with-different-credential',
    });
    expect(diffCred.isDuplicateAccount).toBe(true);
    expect(diffCred.hint?.toLowerCase()).toContain('original');
  });

  it('maps expired session tokens distinctly', () => {
    const expired = mapFirebaseAuthError({ code: 'auth/user-token-expired' });
    expect(expired.isSessionExpired).toBe(true);
    expect(expired.message.toLowerCase()).toContain('expired');
  });

  it('maps requires-recent-login for sensitive account deletion', () => {
    const recent = mapFirebaseAuthError({ code: 'auth/requires-recent-login' });
    expect(recent.requiresRecentLogin).toBe(true);
  });

  it('maps all required Google Sign-In & Firebase Auth error codes with actionable guidance', () => {
    const devHost = 'ais-dev-3hmfy3qspokatt6tmb7u3v-862665313784.asia-east1.run.app';

    const domainErr = mapFirebaseAuthError(
      { code: 'auth/unauthorized-domain' },
      { hostname: devHost, projectId: 'resolve-ai-6a70f', isEmbeddedIframe: true }
    );
    expect(domainErr.code).toBe('auth/unauthorized-domain');
    expect(domainErr.message).toContain(devHost);
    expect(domainErr.message).toContain('resolve-ai-6a70f');
    expect(domainErr.hint).toContain('Authorized domains');

    const disabledErr = mapFirebaseAuthError(
      { code: 'auth/operation-not-allowed' },
      { projectId: 'resolve-ai-6a70f' }
    );
    expect(disabledErr.code).toBe('auth/operation-not-allowed');
    expect(disabledErr.message.toLowerCase()).toContain('disabled');
    expect(disabledErr.hint).toContain('Sign-in method');

    const popupBlockedIframe = mapFirebaseAuthError(
      { code: 'auth/popup-blocked' },
      { isEmbeddedIframe: true }
    );
    expect(popupBlockedIframe.code).toBe('auth/popup-blocked');
    expect(popupBlockedIframe.hint?.toLowerCase()).toContain('standalone browser tab');

    const popupBlockedStandalone = mapFirebaseAuthError(
      { code: 'auth/popup-blocked' },
      { isEmbeddedIframe: false }
    );
    expect(popupBlockedStandalone.hint?.toLowerCase()).toContain('allow popups');

    const closedErr = mapFirebaseAuthError({ code: 'auth/popup-closed-by-user' });
    expect(closedErr.code).toBe('auth/popup-closed-by-user');
    expect(closedErr.message.toLowerCase()).toContain('cancelled');

    const cancelledReqErr = mapFirebaseAuthError({ code: 'auth/cancelled-popup-request' });
    expect(cancelledReqErr.code).toBe('auth/cancelled-popup-request');
    expect(cancelledReqErr.hint?.toLowerCase()).toContain('once');

    const networkErr = mapFirebaseAuthError({ code: 'auth/network-request-failed' });
    expect(networkErr.code).toBe('auth/network-request-failed');
    expect(networkErr.hint?.toLowerCase()).toContain('connection');

    const invalidKeyErr = mapFirebaseAuthError(
      { code: 'auth/invalid-api-key' },
      { projectId: 'resolve-ai-6a70f' }
    );
    expect(invalidKeyErr.code).toBe('auth/invalid-api-key');
    expect(invalidKeyErr.hint).toContain('resolve-ai-6a70f');

    const unsupportedEnvErr = mapFirebaseAuthError(
      { code: 'auth/operation-not-supported-in-this-environment' },
      { isEmbeddedIframe: true }
    );
    expect(unsupportedEnvErr.code).toBe('auth/operation-not-supported-in-this-environment');
    expect(unsupportedEnvErr.hint?.toLowerCase()).toContain('standalone browser tab');
  });

  it('detects Google provider accurately even on multi-provider accounts', () => {
    const profile = toAuthUserProfile({
      uid: 'u-google-1',
      displayName: 'Vigneshwari',
      email: 'user@example.com',
      emailVerified: true,
      providerData: [
        { providerId: 'password' },
        { providerId: 'google.com' },
      ],
    } as never);
    expect(profile.provider).toBe('google');
    expect(profile.emailVerified).toBe(true);
    expect(profile.isDemoMode).toBe(false);
  });

  it('never exposes API keys or app IDs in runtime diagnostics or sanitized logs', () => {
    const env = getAuthRuntimeEnvironment();
    const serialized = JSON.stringify(env);
    expect(serialized).not.toContain('apiKey');
    expect(serialized).not.toContain('appId');
    expect(serialized).not.toContain('AIza');

    const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    logSanitizedAuthDiagnostic('signInWithGoogle', 'auth/unauthorized-domain', {
      hostname: 'ais-dev-example.run.app',
      isEmbeddedIframe: true,
      projectId: 'resolve-ai-6a70f',
    });
    if (warnSpy.mock.calls.length > 0) {
      const logPayload = JSON.stringify(warnSpy.mock.calls[0]);
      expect(logPayload).toContain('auth/unauthorized-domain');
      expect(logPayload).not.toContain('apiKey');
      expect(logPayload).not.toContain('AIza');
    }
    warnSpy.mockRestore();
  });

  it('enforces verification email resend cooldown accurately', () => {
    const sentAt = 1_700_000_000_000;
    expect(getRemainingCooldownSeconds(null, sentAt)).toBe(0);
    expect(getRemainingCooldownSeconds(sentAt, sentAt + 15_000)).toBe(
      RESEND_COOLDOWN_SECONDS - 15
    );
    expect(getRemainingCooldownSeconds(sentAt, sentAt + 65_000)).toBe(0);
  });

  it('converts and formats integer paise without floating-point drift', () => {
    expect(rupeesToPaise(14850)).toBe(1485000);
    expect(rupeesToPaise(19.99)).toBe(1999);
    expect(rupeesToPaise(-50)).toBe(0);
    expect(formatINRFromPaise(1485000)).toBe('₹14,850');
    expect(formatINRFromPaise(1485075)).toBe('₹14,850.75');
  });
});
