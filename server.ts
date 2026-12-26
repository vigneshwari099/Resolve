import crypto from 'node:crypto';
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
import { runSarvamIntakeTurn } from './server/sarvam/intake.ts';
import { structureEvidenceFromOcrWithSarvam } from './server/sarvam/evidenceExtraction.ts';
import {
  generateComplaintDraftWithSarvam,
  translateComplaintDraftWithSarvam,
} from './server/sarvam/complaintDrafting.ts';
import {
  SUPPORTED_SARVAM_LOCALES,
  type SarvamConnectivityReport,
  type SarvamLocaleCode,
} from './server/sarvam/types.ts';
import {
  createInitialIntakeRecord,
  isValidGrievanceCategory,
  isValidIntakeLanguage,
  type IntakeFactKey,
  type IntakeTurnRequestPayload,
  type StructuredGrievanceRecord,
} from './src/types/grievanceIntake.ts';
import { isValidAppLanguage, type AppLanguage } from './src/i18n/languages.ts';
import type { GenerateComplaintRequestPayload } from './src/types/evidenceComplaint.ts';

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

function handleSarvamRouteError(
  res: express.Response,
  error: unknown,
  meta?: { correlationId?: string; operation?: string; defaultStage?: string }
): void {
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
      providerCode: error.detail.providerCode ?? error.detail.code,
      stage: error.detail.stage ?? meta?.defaultStage ?? 'provider_request',
      operation: meta?.operation ?? 'sarvam_request',
      correlationId: meta?.correlationId ?? null,
      ocrJobId: error.detail.jobId ?? null,
      httpStatus: status,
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
    providerCode: 'UNEXPECTED_ERROR',
    stage: meta?.defaultStage ?? 'provider_request',
    operation: meta?.operation ?? 'sarvam_request',
    correlationId: meta?.correlationId ?? null,
    httpStatus: 502,
    retryable: true,
    message: 'Unable to complete Sarvam AI request.',
  });
}

interface CachedOcrJobEntry {
  ownerUid: string;
  jobId: string;
  completedResult?: Awaited<ReturnType<typeof extractDocumentWithSarvam>>;
  cachedAt: number;
}

const OCR_CACHE_TTL_MS = 15 * 60 * 1000;
const MAX_OCR_CACHE_ENTRIES = 150;

export function createApiApp(options?: {
  tokenVerifier?: TokenVerifier;
  sarvamFetchImpl?: typeof fetch;
}) {
  const app = express();
  app.set('trust proxy', 1);

  let latestConnectivityReport: SarvamConnectivityReport | null = readSavedConnectivityReport();
  const ocrJobCache = new Map<string, CachedOcrJobEntry>();

  const pruneOcrCache = () => {
    const now = Date.now();
    for (const [k, entry] of ocrJobCache.entries()) {
      if (now - entry.cachedAt > OCR_CACHE_TTL_MS) {
        ocrJobCache.delete(k);
      }
    }
    while (ocrJobCache.size > MAX_OCR_CACHE_ENTRIES) {
      const oldestKey = ocrJobCache.keys().next().value;
      if (!oldestKey) break;
      ocrJobCache.delete(oldestKey);
    }
  };

  // Strict JSON body limit and bounded request timeout for API endpoints
  app.use('/api', (req, res, next) => {
    const timeoutMs =
      req.path === '/evidence/extract'
        ? 90_000
        : req.path === '/sarvam/connectivity-test' ||
            req.path === '/sarvam/document/extract' ||
            req.path === '/complaints/generate' ||
            req.path === '/complaints/translate'
          ? 60_000
          : req.path === '/intake/turn'
            ? 32_000
            : 20_000;
    return requestTimeout(timeoutMs)(req, res, next);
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
    maxRequests: 24,
    keyResolver: (req) => {
      const authReq = req as AuthenticatedRequest;
      return authReq.authUser?.uid ? `ai:uid:${authReq.authUser.uid}` : `ai:ip:${req.ip || 'unknown'}`;
    },
  });

  const intakeTurnRateLimit = createRateLimiter({
    windowMs: 60_000,
    maxRequests: 24,
    keyResolver: (req) => {
      const authReq = req as AuthenticatedRequest;
      return authReq.authUser?.uid
        ? `intake:uid:${authReq.authUser.uid}`
        : `intake:ip:${req.ip || 'unknown'}`;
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
              supportedLanguages: [...SUPPORTED_SARVAM_LOCALES],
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
              supportedLanguages: [...SUPPORTED_SARVAM_LOCALES],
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
              supportedLanguages: [...SUPPORTED_SARVAM_LOCALES],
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
              supportedLanguages: [...SUPPORTED_SARVAM_LOCALES],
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
              supportedLanguages: [...SUPPORTED_SARVAM_LOCALES],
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

  // Phase 3B / 3B.1: Authenticated Evidence Document OCR + Structured Extraction (memory-only, zero cloud file storage)
  app.post(
    '/api/evidence/extract',
    requireVerifiedAuth,
    paidAiRateLimit,
    transientEvidenceUpload.single('file'),
    async (req: AuthenticatedRequest, res) => {
      const correlationId = `ev_${crypto.randomBytes(6).toString('hex')}`;
      const uid = req.authUser?.uid;
      const file = req.file;
      if (!uid) {
        res.status(401).json({
          error: 'MISSING_AUTH_TOKEN',
          providerCode: 'MISSING_AUTH_TOKEN',
          stage: 'auth_verify',
          operation: 'evidence_extract',
          correlationId,
          httpStatus: 401,
          retryable: false,
          message: 'Verified authentication is required to process supporting evidence.',
        });
        return;
      }
      if (!file) {
        res.status(400).json({
          error: 'MISSING_FILE',
          providerCode: 'MISSING_FILE',
          stage: 'file_upload_parse',
          operation: 'evidence_extract',
          correlationId,
          httpStatus: 400,
          retryable: false,
          message: 'Please attach a PDF, JPG, or PNG evidence document (max 5 MB).',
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
          providerCode: validation.error,
          stage: 'file_validate',
          operation: 'evidence_extract',
          correlationId,
          httpStatus: validation.statusCode,
          retryable: false,
          message: validation.message,
        });
        return;
      }

      if (validation.metadata.mimeType === 'image/webp') {
        file.buffer = Buffer.alloc(0);
        res.status(415).json({
          error: 'UNSUPPORTED_OCR_FORMAT',
          providerCode: 'UNSUPPORTED_OCR_FORMAT',
          stage: 'file_validate',
          operation: 'evidence_extract',
          correlationId,
          httpStatus: 415,
          retryable: false,
          message:
            'Sarvam Document AI supports PDF, JPG, and PNG files. Please convert WebP images to PNG or JPG and retry.',
        });
        return;
      }

      const caseId =
        typeof req.body?.caseId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(req.body.caseId)
          ? req.body.caseId
          : null;
      const languageCode = (req.body?.languageCode || 'en-IN') as SarvamLocaleCode;
      const rawIdempotencyKey =
        typeof req.body?.idempotencyKey === 'string' &&
        /^[a-zA-Z0-9_-]{8,128}$/.test(req.body.idempotencyKey.trim())
          ? req.body.idempotencyKey.trim()
          : `${validation.metadata.fileSha256.slice(0, 32)}_${languageCode.replace(/[^a-zA-Z0-9]/g, '')}`;
      const requestedExistingJobId =
        typeof req.body?.existingOcrJobId === 'string' &&
        /^[a-zA-Z0-9_-]{8,128}$/.test(req.body.existingOcrJobId.trim())
          ? req.body.existingOcrJobId.trim()
          : null;

      pruneOcrCache();
      const digestCacheKey = `${uid}:${validation.metadata.fileSha256}:${languageCode}`;
      const cachedByDigest = ocrJobCache.get(digestCacheKey);
      const cachedByJobId = requestedExistingJobId
        ? ocrJobCache.get(`${uid}:job:${requestedExistingJobId}`)
        : undefined;

      let reusedCompletedOcrJob = false;

      try {
        let ocrResult: Awaited<ReturnType<typeof extractDocumentWithSarvam>>;

        if (cachedByDigest?.completedResult) {
          ocrResult = cachedByDigest.completedResult;
          reusedCompletedOcrJob = true;
        } else if (cachedByJobId?.completedResult) {
          ocrResult = cachedByJobId.completedResult;
          reusedCompletedOcrJob = true;
        } else {
          // Only resume a Sarvam job ID that was originally created by this same authenticated user
          const ownerVerifiedJobId =
            cachedByJobId && cachedByJobId.ownerUid === uid ? cachedByJobId.jobId : undefined;

          ocrResult = await extractDocumentWithSarvam(
            {
              fileBuffer: file.buffer,
              fileName: validation.metadata.sanitizedName,
              mimeType: validation.metadata.mimeType,
              languageCode,
              outputFormat: 'md',
              idempotencyKey: rawIdempotencyKey,
              existingJobId: ownerVerifiedJobId,
            },
            { fetchImpl: options?.sarvamFetchImpl }
          );

          const cacheEntry: CachedOcrJobEntry = {
            ownerUid: uid,
            jobId: ocrResult.jobId,
            completedResult: ocrResult,
            cachedAt: Date.now(),
          };
          ocrJobCache.set(digestCacheKey, cacheEntry);
          ocrJobCache.set(`${uid}:job:${ocrResult.jobId}`, cacheEntry);
        }

        const structuredExtraction = await structureEvidenceFromOcrWithSarvam(
          {
            uid,
            rawOcrText: ocrResult.extractedText ?? ocrResult.extractedTextPreview,
            documentName: validation.metadata.sanitizedName,
            documentLanguage: languageCode,
            ocrModel: ocrResult.model,
            jobState: ocrResult.jobState,
            pageCount: ocrResult.usage.pagesProcessed,
          },
          { fetchImpl: options?.sarvamFetchImpl }
        );

        safeServerLog('info', 'phase3b_evidence_extract_completed', {
          correlationId,
          uid,
          hasCaseId: Boolean(caseId),
          mimeType: validation.metadata.mimeType,
          sizeBytes: validation.metadata.sizeBytes,
          ocrModel: ocrResult.model,
          extractionModel: structuredExtraction.extractionModel,
          jobState: ocrResult.jobState,
          extractedChars: ocrResult.extractedLength,
          reusedCompletedOcrJob,
          latencyMs: ocrResult.latencyMs,
        });

        res.status(200).json({
          correlationId,
          ownerUid: uid,
          caseId,
          reusedCompletedOcrJob,
          fileMetadata: {
            ...validation.metadata,
            sha256Hex: validation.metadata.fileSha256,
          },
          ocrMeta: {
            jobId: ocrResult.jobId,
            model: ocrResult.model,
            jobState: ocrResult.jobState,
            pagesProcessed: ocrResult.usage.pagesProcessed ?? 1,
            latencyMs: ocrResult.latencyMs,
          },
          structuredExtraction,
          persistedToCloud: false,
          storageNotice:
            'Original file was processed in memory only and stays on your device. Verified metadata can be saved to Cloud Firestore.',
        });
      } catch (error) {
        if (error instanceof SarvamApiError && error.detail.jobId) {
          // Record pending job ID for this owner so retry can resume polling without creating a duplicate job
          ocrJobCache.set(`${uid}:job:${error.detail.jobId}`, {
            ownerUid: uid,
            jobId: error.detail.jobId,
            cachedAt: Date.now(),
          });
        }
        safeServerLog('warn', 'phase3b_evidence_extract_failed', {
          correlationId,
          uid,
          stage: error instanceof SarvamApiError ? error.detail.stage : 'unexpected',
          code: error instanceof SarvamApiError ? error.detail.code : 'SARVAM_REQUEST_FAILED',
          httpStatus: error instanceof SarvamApiError ? error.detail.httpStatus : 502,
        });
        handleSarvamRouteError(res, error, {
          correlationId,
          operation: 'evidence_extract',
          defaultStage: 'doc_ai_extract',
        });
      } finally {
        file.buffer = Buffer.alloc(0);
      }
    }
  );

  // Phase 3B: Authenticated Sarvam Complaint Drafting (all 4 grievance categories, zero hallucination)
  app.post(
    '/api/complaints/generate',
    requireVerifiedAuth,
    paidAiRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({
          error: 'MISSING_AUTH_TOKEN',
          message: 'Verified authentication is required to generate a complaint draft.',
        });
        return;
      }

      const body = req.body as Partial<GenerateComplaintRequestPayload> | undefined;
      if (!body || typeof body !== 'object') {
        res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'Please provide case details to generate a complaint draft.',
        });
        return;
      }

      const category = isValidGrievanceCategory(body.category)
        ? body.category
        : 'Consumer Dispute';
      const language: AppLanguage = isValidAppLanguage(body.language) ? body.language : 'en';
      const summary = typeof body.summary === 'string' ? body.summary.trim() : '';
      const merchant = typeof body.merchant === 'string' ? body.merchant.trim() : '';

      if (!summary && !merchant) {
        res.status(400).json({
          error: 'INSUFFICIENT_CASE_DETAILS',
          message: 'Provide at least a merchant name or grievance summary before drafting a complaint.',
        });
        return;
      }

      try {
        const draft = await generateComplaintDraftWithSarvam(
          {
            uid,
            request: {
              caseId:
                typeof body.caseId === 'string' && /^[a-zA-Z0-9_-]{1,128}$/.test(body.caseId)
                  ? body.caseId
                  : 'draft_case',
              category,
              language,
              draftKind:
                body.draftKind === 'follow_up' || body.draftKind === 'escalation'
                  ? body.draftKind
                  : 'initial',
              complainantName:
                typeof body.complainantName === 'string' ? body.complainantName.slice(0, 120) : 'Consumer',
              merchant: merchant.slice(0, 160),
              disputedAmountPaise:
                typeof body.disputedAmountPaise === 'number' && Number.isFinite(body.disputedAmountPaise)
                  ? Math.max(0, Math.min(1_000_000_000, Math.round(body.disputedAmountPaise)))
                  : 0,
              authority: typeof body.authority === 'string' ? body.authority.slice(0, 240) : undefined,
              summary: summary.slice(0, 3000),
              confirmedFacts:
                body.confirmedFacts && typeof body.confirmedFacts === 'object' && !Array.isArray(body.confirmedFacts)
                  ? body.confirmedFacts
                  : {},
              reviewedEvidence: Array.isArray(body.reviewedEvidence)
                ? body.reviewedEvidence.slice(0, 5)
                : [],
              missingInformation: Array.isArray(body.missingInformation)
                ? body.missingInformation.filter((m): m is string => typeof m === 'string').slice(0, 10)
                : [],
            },
          },
          { fetchImpl: options?.sarvamFetchImpl }
        );
        res.status(200).json(draft);
      } catch (error) {
        handleSarvamRouteError(res, error);
      }
    }
  );

  // Phase 3B: Authenticated Multilingual Complaint Translation via Sarvam Mayura (entity-preserving)
  app.post(
    '/api/complaints/translate',
    requireVerifiedAuth,
    paidAiRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({
          error: 'MISSING_AUTH_TOKEN',
          message: 'Verified authentication is required to translate a complaint draft.',
        });
        return;
      }

      const recipient = typeof req.body?.recipient === 'string' ? req.body.recipient.trim() : '';
      const subject = typeof req.body?.subject === 'string' ? req.body.subject.trim() : '';
      const bodyText = typeof req.body?.body === 'string' ? req.body.body.trim() : '';
      const sourceLanguage: AppLanguage = isValidAppLanguage(req.body?.sourceLanguage)
        ? req.body.sourceLanguage
        : 'en';
      const targetLanguage: AppLanguage = isValidAppLanguage(req.body?.targetLanguage)
        ? req.body.targetLanguage
        : 'en';
      const preserveEntities = Array.isArray(req.body?.preserveEntities)
        ? req.body.preserveEntities
            .filter((item: unknown): item is string => typeof item === 'string' && item.trim().length >= 2)
            .slice(0, 20)
        : [];

      if (!subject && !bodyText) {
        res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'Provide complaint text to translate.',
        });
        return;
      }

      try {
        const result = await translateComplaintDraftWithSarvam(
          {
            uid,
            recipient: recipient.slice(0, 240),
            subject: subject.slice(0, 300),
            body: bodyText.slice(0, 11_800),
            sourceLanguage,
            targetLanguage,
            preserveEntities,
          },
          { fetchImpl: options?.sarvamFetchImpl }
        );
        res.status(200).json(result);
      } catch (error) {
        handleSarvamRouteError(res, error);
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

  // Intelligent Multilingual Conversational Grievance Intake (authenticated, Sarvam 105B + Mayura)
  app.post(
    '/api/intake/turn',
    requireVerifiedAuth,
    intakeTurnRateLimit,
    async (req: AuthenticatedRequest, res) => {
      const uid = req.authUser?.uid;
      if (!uid) {
        res.status(401).json({
          error: 'MISSING_AUTH_TOKEN',
          message: 'Authentication is required for grievance intake.',
        });
        return;
      }

      const body = req.body as Partial<IntakeTurnRequestPayload> | undefined;
      const userMessage = typeof body?.userMessage === 'string' ? body.userMessage.trim() : '';
      if (!userMessage) {
        res.status(400).json({
          error: 'INVALID_REQUEST',
          message: 'Please provide a message to continue your grievance intake.',
        });
        return;
      }
      if (userMessage.length > 2500) {
        res.status(400).json({
          error: 'PAYLOAD_TOO_LARGE',
          message: 'Message exceeds the 2,500 character limit.',
        });
        return;
      }

      const preferredLanguage = isValidIntakeLanguage(body?.preferredLanguage)
        ? body.preferredLanguage
        : 'en';
      const inputMode: 'voice' | 'text' = body?.inputMode === 'voice' ? 'voice' : 'text';

      // Derive ownerUid strictly from verified Firebase Auth token — never trust client ownerUid
      const incomingRecord = body?.currentRecord;
      const baseRecord: StructuredGrievanceRecord = createInitialIntakeRecord({
        ownerUid: uid,
        preferredLanguage,
        preselectedCategory: isValidGrievanceCategory(incomingRecord?.category)
          ? incomingRecord.category
          : null,
        initialDescription:
          typeof incomingRecord?.originalDescription === 'string' &&
          incomingRecord.originalDescription.trim()
            ? incomingRecord.originalDescription.slice(0, 2500)
            : userMessage,
        idempotencyKey:
          typeof incomingRecord?.idempotencyKey === 'string' &&
          /^[a-zA-Z0-9_-]{6,64}$/.test(incomingRecord.idempotencyKey)
            ? incomingRecord.idempotencyKey
            : undefined,
      });

      if (incomingRecord && typeof incomingRecord === 'object') {
        if (
          incomingRecord.userConfirmedFacts &&
          typeof incomingRecord.userConfirmedFacts === 'object' &&
          !Array.isArray(incomingRecord.userConfirmedFacts)
        ) {
          baseRecord.userConfirmedFacts = { ...incomingRecord.userConfirmedFacts };
        }
        if (
          incomingRecord.aiExtractedFacts &&
          typeof incomingRecord.aiExtractedFacts === 'object' &&
          !Array.isArray(incomingRecord.aiExtractedFacts)
        ) {
          baseRecord.aiExtractedFacts = { ...incomingRecord.aiExtractedFacts };
        }
        if (Array.isArray(incomingRecord.askedFieldKeys)) {
          baseRecord.askedFieldKeys = incomingRecord.askedFieldKeys
            .filter((k): k is IntakeFactKey => typeof k === 'string')
            .slice(0, 30);
        }
        if (typeof incomingRecord.translatedDescription === 'string') {
          baseRecord.translatedDescription = incomingRecord.translatedDescription.slice(0, 2000);
        }
        if (typeof incomingRecord.subcategory === 'string') {
          baseRecord.subcategory = incomingRecord.subcategory.slice(0, 120);
        }
      }

      const conversationHistory = Array.isArray(body?.conversationHistory)
        ? body.conversationHistory
            .filter(
              (turn): turn is { role: 'user' | 'assistant'; text: string } =>
                Boolean(turn) &&
                (turn.role === 'user' || turn.role === 'assistant') &&
                typeof turn.text === 'string'
            )
            .slice(-12)
            .map((turn) => ({
              role: turn.role,
              text: turn.text.slice(0, 1200),
            }))
        : [];

      const userSkippedField =
        typeof body?.userSkippedField === 'string'
          ? (body.userSkippedField as IntakeFactKey)
          : null;

      try {
        const result = await runSarvamIntakeTurn(
          {
            request: {
              userMessage,
              preferredLanguage,
              inputMode,
              currentRecord: baseRecord,
              conversationHistory,
              userSkippedField,
            },
            uid,
          },
          { fetchImpl: options?.sarvamFetchImpl }
        );

        res.status(200).json(result);
      } catch (error) {
        handleSarvamRouteError(res, error);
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
