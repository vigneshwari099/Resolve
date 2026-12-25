import http from 'node:http';
import type { AddressInfo } from 'node:net';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../server';
import type { TokenVerifier } from '../server/authMiddleware';
import { redactSensitiveString, redactSensitiveData } from '../server/security';
import { detectEvidenceSignature } from '../server/evidenceValidator';

let server: http.Server;
let baseUrl: string;

const mockTokenVerifier: TokenVerifier = async (token: string) => {
  if (token === 'valid-verified-token') {
    return {
      uid: 'user-verified-123',
      email: 'verified@example.com',
      email_verified: true,
    } as DecodedIdToken;
  }
  if (token === 'valid-unverified-token') {
    return {
      uid: 'user-unverified-456',
      email: 'unverified@example.com',
      email_verified: false,
    } as DecodedIdToken;
  }
  if (token === 'rate-limit-user-token') {
    return {
      uid: 'user-ratelimit-789',
      email: 'ratelimit@example.com',
      email_verified: true,
    } as DecodedIdToken;
  }
  if (token === 'expired-token') {
    const err = new Error('Firebase ID token has expired') as Error & { code: string };
    err.code = 'auth/id-token-expired';
    throw err;
  }
  if (token === 'revoked-token') {
    const err = new Error('Firebase ID token has been revoked') as Error & { code: string };
    err.code = 'auth/id-token-revoked';
    throw err;
  }
  const err = new Error('Invalid Firebase ID token') as Error & { code: string };
  err.code = 'auth/argument-error';
  throw err;
};

beforeAll(async () => {
  const app = createApiApp({ tokenVerifier: mockTokenVerifier });
  server = http.createServer(app);
  await new Promise<void>((resolve) => {
    server.listen(0, '127.0.0.1', () => resolve());
  });
  const addr = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

afterAll(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

describe('Server-Side Security & Auth Middleware (Executable Runtime Tests)', () => {
  it('exposes /api/health and /api/sarvam/status without leaking secrets or env values', async () => {
    const healthRes = await fetch(`${baseUrl}/api/health`);
    expect(healthRes.status).toBe(200);
    const healthBody = await healthRes.json();
    expect(healthBody.status).toBe('ok');
    expect(JSON.stringify(healthBody)).not.toContain('SARVAM_API_KEY');

    const sarvamRes = await fetch(`${baseUrl}/api/sarvam/status`);
    expect(sarvamRes.status).toBe(200);
    const sarvamBody = await sarvamRes.json();
    expect(sarvamBody.provider).toBe('Sarvam AI');
    expect(typeof sarvamBody.configured).toBe('boolean');
    expect(JSON.stringify(sarvamBody)).not.toContain('api-subscription-key');
  });

  it('rejects unauthenticated requests to /api/auth/me with 401 MISSING_AUTH_TOKEN', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.error).toBe('MISSING_AUTH_TOKEN');
  });

  it('rejects expired and revoked Firebase ID tokens cleanly', async () => {
    const expRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer expired-token' },
    });
    expect(expRes.status).toBe(401);
    expect((await expRes.json()).error).toBe('SESSION_EXPIRED');

    const revRes = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer revoked-token' },
    });
    expect(revRes.status).toBe(401);
    expect((await revRes.json()).error).toBe('ACCOUNT_REVOKED_OR_DISABLED');
  });

  it('rejects unverified email accounts with 403 EMAIL_NOT_VERIFIED', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me`, {
      headers: { Authorization: 'Bearer valid-unverified-token' },
    });
    expect(res.status).toBe(403);
    const body = await res.json();
    expect(body.error).toBe('EMAIL_NOT_VERIFIED');
  });

  it('derives authenticated UID strictly from verified token and honestly discloses revocationChecked=false', async () => {
    const res = await fetch(`${baseUrl}/api/auth/me?uid=attacker-uid`, {
      headers: {
        Authorization: 'Bearer valid-verified-token',
        'x-user-id': 'attacker-uid',
      },
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.authenticated).toBe(true);
    expect(body.uid).toBe('user-verified-123');
    expect(body.emailVerified).toBe(true);
    expect(body.verificationMode).toBe('jwt_signature_only_no_revocation_check');
    expect(body.revocationChecked).toBe(false);
    expect(body.disabledAccountChecked).toBe(false);
  });

  it('blocks unauthenticated (401) and unverified (403) access across ALL paid /api/sarvam/* endpoints', async () => {
    const protectedEndpoints = [
      '/api/sarvam/connectivity-test',
      '/api/sarvam/tts',
      '/api/sarvam/stt',
      '/api/sarvam/classify',
      '/api/sarvam/translate',
      '/api/sarvam/document/extract',
    ];

    for (const endpoint of protectedEndpoints) {
      const unauthRes = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      expect(unauthRes.status).toBe(401);

      const unverifiedRes = await fetch(`${baseUrl}${endpoint}`, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer valid-unverified-token',
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({}),
      });
      expect(unverifiedRes.status).toBe(403);
    }
  });

  it('enforces explicit consent before transient evidence validation', async () => {
    const form = new FormData();
    const pdfBytes = Buffer.from('%PDF-1.7\n%ResolveTest\n', 'utf8');
    form.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'receipt.pdf');
    form.append('consentToSarvamTransmission', 'false');

    const res = await fetch(`${baseUrl}/api/evidence/validate-transient`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-verified-token' },
      body: form,
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.error).toBe('CONSENT_REQUIRED');
  });

  it('blocks spoofed executables disguised with .pdf MIME/extension via magic-byte validation', async () => {
    const form = new FormData();
    const fakePdf = new Uint8Array([0x4d, 0x5a, 0x90, 0x00, 0x03, 0x00, 0x00, 0x00, 0x04, 0x00, 0x00, 0x00]);
    form.append('file', new Blob([fakePdf], { type: 'application/pdf' }), 'invoice.pdf');
    form.append('consentToSarvamTransmission', 'true');

    const res = await fetch(`${baseUrl}/api/evidence/validate-transient`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-verified-token' },
      body: form,
    });
    expect(res.status).toBe(415);
    const body = await res.json();
    expect(body.error).toBe('FILE_SIGNATURE_MISMATCH');
  });

  it('rejects evidence files exceeding the 5 MB limit with 413', async () => {
    const form = new FormData();
    const oversized = new Uint8Array(5 * 1024 * 1024 + 64);
    oversized.set([0x25, 0x50, 0x44, 0x46, 0x2d], 0);
    form.append('file', new Blob([oversized], { type: 'application/pdf' }), 'huge.pdf');
    form.append('consentToSarvamTransmission', 'true');

    const res = await fetch(`${baseUrl}/api/evidence/validate-transient`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-verified-token' },
      body: form,
    });
    expect(res.status).toBe(413);
    const body = await res.json();
    expect(body.error).toBe('FILE_TOO_LARGE');
  });

  it('validates genuine PDF transiently in memory and returns SHA-256 with cloudSynced=false', async () => {
    const form = new FormData();
    const pdfBytes = Buffer.from('%PDF-1.7\n%ResolveTest\n', 'utf8');
    form.append('file', new Blob([pdfBytes], { type: 'application/pdf' }), 'PNR_Receipt.pdf');
    form.append('consentToSarvamTransmission', 'true');

    const res = await fetch(`${baseUrl}/api/evidence/validate-transient`, {
      method: 'POST',
      headers: { Authorization: 'Bearer valid-verified-token' },
      body: form,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ownerUid).toBe('user-verified-123');
    expect(body.mimeType).toBe('application/pdf');
    expect(body.fileType).toBe('pdf');
    expect(body.fileSha256).toMatch(/^[a-f0-9]{64}$/);
    expect(body.cloudSynced).toBe(false);
    expect(body.processingStatus).toBe('pending');
    expect(body.extractionSource).toBe('none');
    expect(body.sarvamTransmitted).toBe(false);
  });

  it('detects PDF, JPEG, PNG, and WebP magic-byte signatures accurately', () => {
    expect(detectEvidenceSignature(Buffer.from('%PDF-1.4'))).toBe('application/pdf');
    expect(detectEvidenceSignature(Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10]))).toBe(
      'image/jpeg'
    );
    expect(
      detectEvidenceSignature(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))
    ).toBe('image/png');
    expect(detectEvidenceSignature(Buffer.from('RIFF\x00\x00\x00\x00WEBP'))).toBe('image/webp');
    expect(detectEvidenceSignature(Buffer.from('<html>not a pdf</html>'))).toBeNull();
  });

  it('enforces per-user rate limiting on protected routes (returns 429 after 30 req/min)', async () => {
    let hit429 = false;
    for (let i = 0; i < 33; i++) {
      const res = await fetch(`${baseUrl}/api/auth/me`, {
        headers: { Authorization: 'Bearer rate-limit-user-token' },
      });
      if (res.status === 429) {
        hit429 = true;
        break;
      }
    }
    expect(hit429).toBe(true);
  });

  it('redacts Bearer tokens, API keys, emails, and card-like digits from server logs', () => {
    const raw =
      'Authorization: Bearer eyJhbGciOiJSUzI1NiJ9.secret.sig for user ananya@example.com card 4111-2222-3333-4444';
    const redacted = redactSensitiveString(raw);
    expect(redacted).not.toContain('eyJhbGci');
    expect(redacted).not.toContain('ananya@example.com');
    expect(redacted).not.toContain('4111-2222-3333-4444');
    expect(redacted).toContain('[REDACTED]');

    const obj = redactSensitiveData({
      apiKey: 'sk_live_secret_value',
      authorization: 'Bearer abc.def.ghi',
      safeField: 'RS-2026-1001',
    }) as Record<string, unknown>;
    expect(obj.apiKey).toBe('[REDACTED]');
    expect(obj.authorization).toBe('[REDACTED]');
    expect(obj.safeField).toBe('RS-2026-1001');
  });
});
