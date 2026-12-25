import { describe, expect, it } from 'vitest';
import {
  getRemainingCooldownSeconds,
  mapFirebaseAuthError,
  RESEND_COOLDOWN_SECONDS,
} from '../src/services/firebaseAuth';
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

  it('maps unauthorized domain clearly for Firebase Console troubleshooting', () => {
    const domainErr = mapFirebaseAuthError({ code: 'auth/unauthorized-domain' });
    expect(domainErr.message).toContain('Authorized domains');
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
