import type { NextFunction, Request, Response } from 'express';
import { getApp, getApps, initializeApp } from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { safeServerLog } from './security.ts';

export interface VerifiedAuthUser {
  uid: string;
  email: string | null;
  emailVerified: true;
  authTime?: number;
  /**
   * Honest disclosure of server-side verification scope:
   * With checkRevoked=false (no GCP service account / IAM credentials),
   * Firebase ID tokens are verified locally via Google public JWKS keys
   * (signature, aud, iss, exp, iat, email_verified), but revoked refresh tokens
   * and disabled accounts are NOT queried in real time until ID token expiry (<= 1 hr).
   */
  verificationMode: 'jwt_signature_only_no_revocation_check' | 'revocation_checked';
  revocationChecked: boolean;
  disabledAccountChecked: boolean;
}

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedAuthUser;
}

export type TokenVerifier = (idToken: string) => Promise<DecodedIdToken>;

function getFirebaseAdminAuth() {
  const projectId =
    process.env.VITE_FIREBASE_PROJECT_ID ||
    process.env.FIREBASE_PROJECT_ID ||
    'resolve-ai-6a70f';

  // Local RS256 ID token verification requires only projectId (no service account private keys).
  // Real-time revocation/disabled-account checks require IAM credentials and checkRevoked=true.
  const adminApp = getApps().length > 0 ? getApp() : initializeApp({ projectId });
  return getAuth(adminApp);
}

export const defaultFirebaseTokenVerifier: TokenVerifier = async (idToken: string) => {
  const auth = getFirebaseAdminAuth();
  // checkRevoked = false: verifies RS256 signature, expiry, issuer, audience locally.
  // Does NOT detect revoked tokens or disabled accounts before natural token expiry.
  return auth.verifyIdToken(idToken, false);
};

export function createRequireVerifiedFirebaseAuth(
  verifier: TokenVerifier = defaultFirebaseTokenVerifier,
  options?: { revocationChecked?: boolean }
) {
  const revocationChecked = Boolean(options?.revocationChecked);

  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    const authHeader = req.headers.authorization;
    if (!authHeader || !authHeader.startsWith('Bearer ')) {
      res.status(401).json({
        error: 'MISSING_AUTH_TOKEN',
        message: 'Authentication required. Please sign in to continue.',
      });
      return;
    }

    const token = authHeader.slice('Bearer '.length).trim();
    if (!token || token.length > 8192) {
      res.status(401).json({
        error: 'INVALID_AUTH_TOKEN',
        message: 'Authentication token is malformed.',
      });
      return;
    }

    try {
      const decoded = await verifier(token);

      if (!decoded || typeof decoded.uid !== 'string' || decoded.uid.trim().length === 0) {
        res.status(401).json({
          error: 'INVALID_AUTH_TOKEN',
          message: 'Unable to determine authenticated user identity.',
        });
        return;
      }

      // Explicitly enforce verified email on every protected API call
      if (decoded.email_verified !== true) {
        res.status(403).json({
          error: 'EMAIL_NOT_VERIFIED',
          message: 'Please verify your email address before accessing protected features.',
        });
        return;
      }

      // User identity is derived strictly from the verified token — never from request body or params
      req.authUser = {
        uid: decoded.uid,
        email: typeof decoded.email === 'string' ? decoded.email : null,
        emailVerified: true,
        authTime: typeof decoded.auth_time === 'number' ? decoded.auth_time : undefined,
        verificationMode: revocationChecked
          ? 'revocation_checked'
          : 'jwt_signature_only_no_revocation_check',
        revocationChecked,
        disabledAccountChecked: revocationChecked,
      };

      next();
    } catch (error) {
      const code = (error as { code?: string })?.code || 'auth/invalid-id-token';
      safeServerLog('warn', 'firebase_id_token_rejected', { code });

      if (code === 'auth/id-token-expired') {
        res.status(401).json({
          error: 'SESSION_EXPIRED',
          message: 'Your session has expired. Please sign in again.',
        });
        return;
      }

      if (code === 'auth/id-token-revoked' || code === 'auth/user-disabled') {
        res.status(401).json({
          error: 'ACCOUNT_REVOKED_OR_DISABLED',
          message: 'Your session has been revoked or your account is disabled. Please sign in again.',
        });
        return;
      }

      res.status(401).json({
        error: 'INVALID_AUTH_TOKEN',
        message: 'Authentication token could not be verified.',
      });
    }
  };
}

export const requireVerifiedFirebaseAuth = createRequireVerifiedFirebaseAuth();
