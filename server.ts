import express from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { fileURLToPath } from 'url';
import dotenv from 'dotenv';
import {
  createRequireVerifiedFirebaseAuth,
  type AuthenticatedRequest,
  type TokenVerifier,
} from './server/authMiddleware.ts';
import {
  transientEvidenceUpload,
  validateTransientEvidence,
} from './server/evidenceValidator.ts';
import {
  createRateLimiter,
  requestTimeout,
  safeErrorHandler,
  safeServerLog,
} from './server/security.ts';
import { loadSarvamConfig, SarvamApiError } from './server/sarvam/client.ts';
import { runBoundedSarvamConnectivitySuite } from './server/sarvam/connectivity.ts';
import { DEFAULT_DOCUMENT_MODEL, extractDocumentWithSarvam } from './server/sarvam/document.ts';
import { classifyGrievanceWithSarvam, DEFAULT_LLM_MODEL } from './server/sarvam/llm.ts';
import { DEFAULT_STT_MODEL, MAX_STT_AUDIO_BYTES, transcribeSarvamSpeech } from './server/sarvam/stt.ts';
import { DEFAULT_TRANSLATE_MODEL, translateWithSarvam } from './server/sarvam/translate.ts';
import { DEFAULT_TTS_MODEL, synthesizeSarvamSpeech } from './server/sarvam/tts.ts';
import type { SarvamConnectivityReport, SarvamLocaleCode } from './server/sarvam/types.ts';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';
const REPORT_SNAPSHOT_PATH = path.resolve(__dirname, 'server/sarvam/last-connectivity-report.json');
const ONE_TIME_PROBE_SENTINEL = path.resolve(__dirname, '.sarvam-probe-once');

const transientAudioUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_STT_AUDIO_BYTES,
    files: 1,
  },
});

function readSavedConnectivityReport(): SarvamConnectivityReport | null {
  try {
    if (!fs.existsSync(REPORT_SNAPSHOT_PATH)) return null;
    const raw = fs.readFileSync(REPORT_SNAPSHOT_PATH, 'utf8');
    const parsed = JSON.parse(raw) as SarvamConnectivityReport;
    if (parsed && parsed.syntheticOnly === true && parsed.capabilities) {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

function saveSanitizedConnectivityReport(report: SarvamConnectivityReport): void {
  try {
    fs.writeFileSync(REPORT_SNAPSHOT_PATH, JSON.stringify(report, null, 2), 'utf8');
  } catch (err) {
    safeServerLog('warn', 'sarvam_report_snapshot_write_failed', {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

function handleSarvamRouteError(res: express.Response, error: unknown): void {
  if (error instanceof SarvamApiError) {
    const status =
      error.detail.httpStatus && error.detail.httpStatus >= 400 && error.detail.httpStatus < 600
        ? error.detail.httpStatus
        : error.detail.code === 'SARVAM_TIMEOUT'
          ? 504
          : error.detail.code === 'SARVAM_NOT_CONFIGURED'
            ? 503
            : 502;
    res.status(status).json({
      error: error.detail.code,
      message: error.detail.safeMessage,
      endpoint: error.detail.endpoint,
      model: error.detail.model,
      latencyMs: error.detail.latencyMs,
      retryable: error.detail.retryable,
    });
    return;
  }

  res.status(502).json({
    error: 'SARVAM_REQUEST_FAILED',
    message: 'Unable to complete Sarvam AI request.',
  });
}

export function createApiApp(options?: {
  tokenVerifier?: TokenVerifier;
  sarvamFetchImpl?: typeof fetch;
}) {
  const app = express();
  app.set('trust proxy', 1);

  let latestConnectivityReport: SarvamConnectivityReport | null = readSavedConnectivityReport();

  // Strict JSON body limit and bounded request timeout for API endpoints
  app.use('/api', (req, res, next) => {
    const isLongRunningSarvam =
      req.path === '/sarvam/connectivity-test' || req.path === '/sarvam/document/extract';
    return requestTimeout(isLongRunningSarvam ? 60_000 : 20_000)(req, res, next);
  });
  app.use('/api', express.json({ limit: '1mb' }));

  const requireVerifiedAuth = createRequireVerifiedFirebaseAuth(options?.tokenVerifier);

  const perUserRateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 30,
    keyResolver: (req) => {
      const authReq = req as AuthenticatedRequest;
      return authReq.authUser?.uid ? `uid:${authReq.authUser.uid}` : `ip:${req.ip || 'unknown'}`;
    },
  });

  const paidAiRateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 12,
    keyResolver: (req) => {
      const authReq = req as AuthenticatedRequest;
      return authReq.authUser?.uid ? `ai:uid:${authReq.authUser.uid}` : `ai:ip:${req.ip || 'unknown'}`;
    },
  });

  const connectivityProbeRateLimit = createRateLimiter({
    windowMs: 5 * 60_000,
    maxRequests: 2,
    keyResolver: (req) => {
      const authReq = req as AuthenticatedRequest;
      return authReq.authUser?.uid
        ? `probe:uid:${authReq.authUser.uid}`
        : `probe:ip:${req.ip || 'unknown'}`;
    },
  });

  const publicStatusRateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 60,
    keyResolver: (req) => `ip:${req.ip || 'unknown'}`,
  });

  // Health & runtime phase metadata (never exposes secrets)
  app.get('/api/health', publicStatusRateLimit, (_req, res) => {
    res.json({
      status: 'ok',
      service: 'resolve-ai-web',
      phase: 'phase-2b-hardened-security-and-live-sarvam',
      runtime: 'nodejs-express',
      timestamp: new Date().toISOString(),
    });
  });

  // Read-only Sarvam AI integration health & latest sanitized connectivity report (zero keys, zero paid calls)
  app.get('/api/sarvam/status', publicStatusRateLimit, (_req, res) => {
    const config = loadSarvamConfig();
    if (!latestConnectivityReport) {
      latestConnectivityReport = readSavedConnectivityReport();
    }

    const report = latestConnectivityReport;
    const defaultStatus = config.configured ? 'credentials_configured' : 'integration_blocked';

    res.json({
      provider: 'Sarvam AI',
      configured: config.configured,
      baseUrlHost: config.baseUrlHost,
      mode: !config.configured
        ? 'integration_blocked'
        : report
          ? report.overallStatus
          : 'credentials_configured',
      capabilities: report
        ? report.capabilities
        : {
            tts: {
              capability: 'tts',
              label: 'Text-to-Speech (TTS)',
              status: defaultStatus,
              model: DEFAULT_TTS_MODEL,
              endpoint: '/text-to-speech',
              supportedLanguages: ['en-IN', 'ta-IN', 'hi-IN'],
              lastTestedAt: null,
              avgLatencyMs: null,
              usage: null,
              errorMessage: config.configured ? null : 'SARVAM_API_KEY is not configured.',
            },
            stt: {
              capability: 'stt',
              label: 'Speech-to-Text (STT)',
              status: defaultStatus,
              model: DEFAULT_STT_MODEL,
              endpoint: '/speech-to-text',
              supportedLanguages: ['en-IN', 'ta-IN', 'hi-IN'],
              lastTestedAt: null,
              avgLatencyMs: null,
              usage: null,
              errorMessage: config.configured ? null : 'SARVAM_API_KEY is not configured.',
            },
            llm: {
              capability: 'llm',
              label: 'LLM Reasoning & Classification',
              status: defaultStatus,
              model: DEFAULT_LLM_MODEL,
              endpoint: '/v2/chat/completions',
              supportedLanguages: ['en-IN', 'ta-IN', 'hi-IN'],
              lastTestedAt: null,
              avgLatencyMs: null,
              usage: null,
              errorMessage: config.configured ? null : 'SARVAM_API_KEY is not configured.',
            },
            translate: {
              capability: 'translate',
              label: 'Multilingual Translation',
              status: defaultStatus,
              model: DEFAULT_TRANSLATE_MODEL,
              endpoint: '/translate',
              supportedLanguages: ['en-IN', 'ta-IN', 'hi-IN'],
              lastTestedAt: null,
              avgLatencyMs: null,
              usage: null,
              errorMessage: config.configured ? null : 'SARVAM_API_KEY is not configured.',
            },
            document: {
              capability: 'document',
              label: 'Document Intelligence',
              status: defaultStatus,
              model: DEFAULT_DOCUMENT_MODEL,
              endpoint: '/doc-ai/v1/job/parse',
              supportedLanguages: ['en-IN', 'ta-IN', 'hi-IN'],
              lastTestedAt: null,
              avgLatencyMs: null,
              usage: null,
              errorMessage: config.configured ? null : 'SARVAM_API_KEY is not configured.',
            },
          },
      lastConnectivityReport: report,
      notice: !config.configured
        ? 'SARVAM_API_KEY is not configured in the server runtime.'
        : report
          ? `Phase 2B Live Connectivity: Last synthetic connectivity verification ran at ${report.testedAt} (overall status: ${report.overallStatus}).`
          : 'SARVAM_API_KEY is isolated server-side. Sign in with a verified account to run a bounded synthetic connectivity check.',
    });
  });

  // Firebase Auth configuration readiness (returns booleans only, never credential values)
  app.get('/api/auth/status', publicStatusRateLimit, (_req, res) => {
    const configured = Boolean(
      process.env.VITE_FIREBASE_API_KEY &&
        process.env.VITE_FIREBASE_AUTH_DOMAIN &&
        process.env.VITE_FIREBASE_PROJECT_ID &&
        process.env.VITE_FIREBASE_APP_ID
    );
    res.json({
      provider: 'Firebase Authentication',
      configured,
      mode: configured ? 'live_ready' : 'unconfigured',
      supportedMethods: ['google', 'email_password', 'email_verification', 'password_reset'],
      serverTokenVerificationMode: 'jwt_signature_only_no_revocation_check',
    });
  });

  // Protected session verification endpoint (honestly discloses non-revocation-checked JWT mode)
  app.get('/api/auth/me', requireVerifiedAuth, perUserRateLimit, (req: AuthenticatedRequest, res) => {
    res.json({
      authenticated: true,
      uid: req.authUser!.uid,
      email: req.authUser!.email,
      emailVerified: req.authUser!.emailVerified,
      verificationMode: req.authUser!.verificationMode,
      revocationChecked: req.authUser!.revocationChecked,
      disabledAccountChecked: req.authUser!.disabledAccountChecked,
    });
  });

  // =========================================================================
  // AUTHENTICATED SARVAM AI ROUTES (Strictly protected by verified Firebase Auth)
  // =========================================================================

  // Bounded synthetic connectivity test suite (max 2 runs / 5 min per verified user)
  app.post(
    '/api/sarvam/connectivity-test',
    requireVerifiedAuth,
    connectivityProbeRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        safeServerLog('info', 'sarvam_connectivity_test_started', { uid: req.authUser!.uid });
        const report = await runBoundedSarvamConnectivitySuite({
          fetchImpl: options?.sarvamFetchImpl,
        });
        latestConnectivityReport = report;
        saveSanitizedConnectivityReport(report);
        safeServerLog('info', 'sarvam_connectivity_test_completed', {
          uid: req.authUser!.uid,
          runId: report.runId,
          overallStatus: report.overallStatus,
        });
        res.status(200).json(report);
      } catch (error) {
        handleSarvamRouteError(res, error);
      }
    }
  );

  // Sarvam TTS (authenticated)
  app.post(
    '/api/sarvam/tts',
    requireVerifiedAuth,
    paidAiRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const text = typeof req.body?.text === 'string' ? req.body.text : '';
        const languageCode = (req.body?.languageCode || 'en-IN') as SarvamLocaleCode;
        const speaker = typeof req.body?.speaker === 'string' ? req.body.speaker : undefined;
        const result = await synthesizeSarvamSpeech(
          { text, languageCode, speaker },
          { fetchImpl: options?.sarvamFetchImpl }
        );
        safeServerLog('info', 'sarvam_tts_completed', {
          uid: req.authUser!.uid,
          model: result.model,
          languageCode: result.languageCode,
          latencyMs: result.latencyMs,
          audioBytes: result.audioByteLength,
        });
        res.status(200).json(result);
      } catch (error) {
        handleSarvamRouteError(res, error);
      }
    }
  );

  // Sarvam STT (authenticated, memory-only multipart upload, zero disk write)
  app.post(
    '/api/sarvam/stt',
    requireVerifiedAuth,
    paidAiRateLimit,
    transientAudioUpload.single('file'),
    async (req: AuthenticatedRequest, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          error: 'MISSING_AUDIO_FILE',
          message: 'Please attach an audio file (WAV, MP3, OGG, WebM, FLAC; max 5 MB).',
        });
        return;
      }

      try {
        const languageCode = (req.body?.languageCode || 'unknown') as SarvamLocaleCode | 'unknown';
        const result = await transcribeSarvamSpeech(
          {
            audioBuffer: file.buffer,
            mimeType: file.mimetype,
            fileName: file.originalname,
            languageCode,
            mode: 'transcribe',
          },
          { fetchImpl: options?.sarvamFetchImpl }
        );
        safeServerLog('info', 'sarvam_stt_completed', {
          uid: req.authUser!.uid,
          model: result.model,
          latencyMs: result.latencyMs,
          audioBytes: result.usage.audioBytes,
        });
        res.status(200).json(result);
      } catch (error) {
        handleSarvamRouteError(res, error);
      } finally {
        file.buffer = Buffer.alloc(0);
      }
    }
  );

  // Sarvam LLM Structured Grievance Classification (authenticated)
  app.post(
    '/api/sarvam/classify',
    requireVerifiedAuth,
    paidAiRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const text = typeof req.body?.text === 'string' ? req.body.text : '';
        const languageCode = (req.body?.languageCode || 'en-IN') as SarvamLocaleCode;
        const result = await classifyGrievanceWithSarvam(
          { text, languageCode },
          { fetchImpl: options?.sarvamFetchImpl }
        );
        safeServerLog('info', 'sarvam_llm_classify_completed', {
          uid: req.authUser!.uid,
          model: result.model,
          latencyMs: result.latencyMs,
          totalTokens: result.usage.totalTokens,
        });
        res.status(200).json(result);
      } catch (error) {
        handleSarvamRouteError(res, error);
      }
    }
  );

  // Sarvam Translation (authenticated)
  app.post(
    '/api/sarvam/translate',
    requireVerifiedAuth,
    paidAiRateLimit,
    async (req: AuthenticatedRequest, res) => {
      try {
        const input = typeof req.body?.input === 'string' ? req.body.input : '';
        const sourceLanguageCode = (req.body?.sourceLanguageCode || 'auto') as
          | SarvamLocaleCode
          | 'auto';
        const targetLanguageCode = (req.body?.targetLanguageCode || 'en-IN') as SarvamLocaleCode;
        const result = await translateWithSarvam(
          { input, sourceLanguageCode, targetLanguageCode },
          { fetchImpl: options?.sarvamFetchImpl }
        );
        safeServerLog('info', 'sarvam_translate_completed', {
          uid: req.authUser!.uid,
          model: result.model,
          latencyMs: result.latencyMs,
        });
        res.status(200).json(result);
      } catch (error) {
        handleSarvamRouteError(res, error);
      }
    }
  );

  // Sarvam Document Intelligence (authenticated, explicit consent, magic-byte validated, zero persistence)
  app.post(
    '/api/sarvam/document/extract',
    requireVerifiedAuth,
    paidAiRateLimit,
    transientEvidenceUpload.single('file'),
    async (req: AuthenticatedRequest, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          error: 'MISSING_FILE',
          message: 'Please attach a PDF, JPEG, PNG, or WebP document (max 5 MB).',
        });
        return;
      }

      const consent =
        req.body?.consentToSarvamTransmission === 'true' ||
        req.body?.consentToSarvamTransmission === true;

      const validation = validateTransientEvidence({
        buffer: file.buffer,
        declaredMimeType: file.mimetype,
        originalName: file.originalname,
        consentToSarvamTransmission: consent,
      });

      if (!validation.ok) {
        file.buffer = Buffer.alloc(0);
        res.status(validation.statusCode).json({
          error: validation.error,
          message: validation.message,
        });
        return;
      }

      try {
        const languageCode = (req.body?.languageCode || 'en-IN') as SarvamLocaleCode;
        const extracted = await extractDocumentWithSarvam(
          {
            fileBuffer: file.buffer,
            fileName: validation.metadata.sanitizedName,
            mimeType: validation.metadata.mimeType,
            languageCode,
            outputFormat: 'md',
          },
          { fetchImpl: options?.sarvamFetchImpl }
        );
        safeServerLog('info', 'sarvam_document_extract_completed', {
          uid: req.authUser!.uid,
          model: extracted.model,
          jobState: extracted.jobState,
          latencyMs: extracted.latencyMs,
        });
        res.status(200).json({
          ownerUid: req.authUser!.uid,
          fileMetadata: validation.metadata,
          extraction: extracted,
          persistedToCloud: false,
        });
      } catch (error) {
        handleSarvamRouteError(res, error);
      } finally {
        file.buffer = Buffer.alloc(0);
      }
    }
  );

  // Protected transient evidence validation endpoint (no disk write, no cloud storage)
  app.post(
    '/api/evidence/validate-transient',
    requireVerifiedAuth,
    perUserRateLimit,
    transientEvidenceUpload.single('file'),
    (req: AuthenticatedRequest, res) => {
      const file = req.file;
      if (!file) {
        res.status(400).json({
          error: 'MISSING_FILE',
          message: 'Please attach a PDF, JPEG, PNG, or WebP document (max 5 MB).',
        });
        return;
      }

      const consent =
        req.body?.consentToSarvamTransmission === 'true' ||
        req.body?.consentToSarvamTransmission === true;

      const result = validateTransientEvidence({
        buffer: file.buffer,
        declaredMimeType: file.mimetype,
        originalName: file.originalname,
        consentToSarvamTransmission: consent,
      });

      // Release in-memory buffer reference immediately
      file.buffer = Buffer.alloc(0);

      if (!result.ok) {
        res.status(result.statusCode).json({
          error: result.error,
          message: result.message,
        });
        return;
      }

      safeServerLog('info', 'transient_evidence_validated', {
        uid: req.authUser!.uid,
        mimeType: result.metadata.mimeType,
        sizeBytes: result.metadata.sizeBytes,
      });

      res.status(200).json({
        ownerUid: req.authUser!.uid,
        ...result.metadata,
      });
    }
  );

  app.use('/api', safeErrorHandler);
  return app;
}

async function runOneTimeDevProbeIfScheduled() {
  if (isProduction) return;
  if (!fs.existsSync(ONE_TIME_PROBE_SENTINEL)) return;

  // Immediately delete sentinel BEFORE calling Sarvam so it can never repeat automatically
  try {
    fs.unlinkSync(ONE_TIME_PROBE_SENTINEL);
  } catch {
    return;
  }

  safeServerLog('info', 'sarvam_one_time_dev_probe_triggered');
  try {
    const report = await runBoundedSarvamConnectivitySuite();
    saveSanitizedConnectivityReport(report);
    safeServerLog('info', 'sarvam_one_time_dev_probe_saved', {
      runId: report.runId,
      overallStatus: report.overallStatus,
      probeCount: report.probes.length,
    });
  } catch (err) {
    safeServerLog('error', 'sarvam_one_time_dev_probe_failed', {
      message: err instanceof Error ? err.message : String(err),
    });
  }
}

async function startServer() {
  const app = createApiApp();

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    app.use(express.static(distPath));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distPath, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    safeServerLog('info', 'server_started', {
      port: PORT,
      env: isProduction ? 'production' : 'development',
    });
    void runOneTimeDevProbeIfScheduled();
  });
}

const isDirectEntry =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(__filename);

if (isDirectEntry) {
  startServer().catch((err) => {
    safeServerLog('error', 'server_boot_failed', {
      message: err instanceof Error ? err.message : String(err),
    });
    process.exit(1);
  });
}
