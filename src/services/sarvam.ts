/**
 * Sarvam AI Browser Client Wrapper (Phase 2B Live Server-Side Integration)
 *
 * All live Sarvam AI calls execute exclusively through authenticated server-side
 * Express routes (/api/sarvam/*) with verified Firebase ID tokens.
 * SARVAM_API_KEY never touches browser code.
 * Gemini is NOT used as the product's runtime AI engine.
 */

import type { AppLanguage } from '@/src/theme/tokens';
import {
  LANGUAGE_REGISTRY,
  type SarvamLocaleCode as CentralizedSarvamLocaleCode,
} from '@/src/i18n/languages';
import { firebaseAuthService } from '@/src/services/firebaseAuth';
import type {
  IntakeTurnRequestPayload,
  IntakeTurnResponsePayload,
} from '@/src/types/grievanceIntake';
import type {
  GenerateComplaintRequestPayload,
  GenerateComplaintResponsePayload,
  StructuredEvidenceExtraction,
  TranslateComplaintResponsePayload,
} from '@/src/types/evidenceComplaint';

export type SarvamLocaleCode = CentralizedSarvamLocaleCode;

export interface LiveEvidenceExtractResponse {
  correlationId?: string;
  ownerUid: string;
  caseId: string | null;
  reusedCompletedOcrJob?: boolean;
  fileMetadata: {
    sanitizedName: string;
    mimeType: string;
    sizeBytes: number;
    sha256Hex?: string;
    fileSha256?: string;
  };
  ocrMeta: {
    jobId: string;
    model: string;
    jobState: string;
    pagesProcessed: number;
    latencyMs: number;
  };
  structuredExtraction: StructuredEvidenceExtraction;
  persistedToCloud: false;
  storageNotice: string;
}

export class SarvamClientError extends Error {
  readonly code: string;
  readonly providerCode: string;
  readonly stage: string;
  readonly operation: string;
  readonly correlationId: string | null;
  readonly ocrJobId: string | null;
  readonly status: number;
  readonly retryable: boolean;
  readonly isSessionExpired: boolean;

  constructor(params: {
    message: string;
    code?: string;
    providerCode?: string | null;
    stage?: string | null;
    operation?: string | null;
    correlationId?: string | null;
    ocrJobId?: string | null;
    status?: number;
    retryable?: boolean;
  }) {
    super(params.message);
    this.name = 'SarvamClientError';
    this.code = params.code ?? 'REQUEST_FAILED';
    this.providerCode = params.providerCode ?? this.code;
    this.stage = params.stage ?? 'api_request';
    this.operation = params.operation ?? 'sarvam_request';
    this.correlationId = params.correlationId ?? null;
    this.ocrJobId = params.ocrJobId ?? null;
    this.status = params.status ?? 500;
    this.retryable = params.retryable ?? (this.status >= 500 || this.status === 429);
    this.isSessionExpired =
      this.status === 401 ||
      this.code === 'SESSION_EXPIRED' ||
      this.code === 'MISSING_AUTH_TOKEN' ||
      this.code === 'ACCOUNT_REVOKED_OR_DISABLED';
  }
}

export interface LiveSTTResponse {
  transcript: string;
  languageCode: string;
  latencyMs: number;
}

export interface LiveTTSResponse {
  audioBase64: string;
  contentType: string;
  latencyMs: number;
}

export interface LiveTranslateResponse {
  translatedText: string;
  sourceLanguageCode: string;
  targetLanguageCode: string;
  latencyMs: number;
}

export type SarvamCapabilityStatus =
  | 'credentials_configured'
  | 'api_connected'
  | 'model_accessible'
  | 'feature_tested'
  | 'feature_unavailable'
  | 'integration_blocked';

export const LANGUAGE_TO_SARVAM_LOCALE: Record<AppLanguage, SarvamLocaleCode> =
  LANGUAGE_REGISTRY.reduce(
    (acc, item) => {
      acc[item.code] = item.sarvamLocale;
      return acc;
    },
    {} as Record<AppLanguage, SarvamLocaleCode>
  );

export interface SarvamUsageMetrics {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  inputCharacters?: number;
  audioBytes?: number;
  pagesProcessed?: number;
}

export interface SarvamProbeItem {
  id: string;
  capability: 'tts' | 'stt' | 'llm' | 'translate' | 'document';
  label: string;
  locale: string;
  status: SarvamCapabilityStatus;
  model: string;
  endpoint: string;
  httpStatus: number | null;
  latencyMs: number | null;
  usage: SarvamUsageMetrics | null;
  sanitizedPreview: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  testedAt: string;
}

export interface SarvamCapabilitySummary {
  capability: 'tts' | 'stt' | 'llm' | 'translate' | 'document';
  label: string;
  status: SarvamCapabilityStatus;
  model: string;
  endpoint: string;
  supportedLanguages: string[];
  lastTestedAt: string | null;
  avgLatencyMs: number | null;
  usage: SarvamUsageMetrics | null;
  errorMessage: string | null;
}

export interface SarvamConnectivityReport {
  runId: string;
  testedAt: string;
  syntheticOnly: true;
  configured: boolean;
  baseUrlHost: string;
  overallStatus: SarvamCapabilityStatus;
  capabilities: Record<'tts' | 'stt' | 'llm' | 'translate' | 'document', SarvamCapabilitySummary>;
  probes: SarvamProbeItem[];
}

export interface SarvamServiceStatus {
  provider: 'Sarvam AI';
  configured: boolean;
  baseUrlHost: string;
  mode: SarvamCapabilityStatus;
  capabilities: Record<'tts' | 'stt' | 'llm' | 'translate' | 'document', SarvamCapabilitySummary> | null;
  lastConnectivityReport: SarvamConnectivityReport | null;
  notice: string;
}

export interface SarvamSTTRequest {
  audioBlob?: Blob;
  locale: SarvamLocaleCode;
  sampleRateHz?: number;
}

export interface SarvamSTTResponse {
  transcript: string;
  detectedLocale: SarvamLocaleCode;
  confidence: number;
  isPreviewSynthetic: boolean;
  provider: string;
}

export interface SarvamTTSRequest {
  text: string;
  locale: SarvamLocaleCode;
  speaker?: string;
}

export interface SarvamTTSResponse {
  audioUrl: string | null;
  durationEstimateMs: number;
  isPreviewSynthetic: boolean;
  provider: string;
}

export interface SarvamDocumentExtractionRequest {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
}

export interface SarvamDocumentExtractionResponse {
  fileName: string;
  extractedFields: Record<string, string>;
  redactedPIIFields: string[];
  isPreviewSynthetic: boolean;
  provider: string;
}

export interface SarvamWorkflowStage {
  id: string;
  title: string;
  engine: string;
  description: string;
  status: 'pending' | 'active' | 'complete';
}

const PREVIEW_TRANSCRIPTS: Record<SarvamLocaleCode, string> = LANGUAGE_REGISTRY.reduce(
  (acc, item) => {
    acc[item.sarvamLocale] = item.sampleTranscript;
    return acc;
  },
  {} as Record<SarvamLocaleCode, string>
);

async function getBearerHeaders(): Promise<Record<string, string>> {
  const token = await firebaseAuthService.getIdToken();
  if (!token) {
    throw new SarvamClientError({
      message: 'Your session has expired. Please sign in again to continue.',
      code: 'SESSION_EXPIRED',
      status: 401,
      retryable: false,
    });
  }
  return {
    Authorization: `Bearer ${token}`,
  };
}

async function parseApiError(
  res: Response,
  fallbackMessage: string,
  operation = 'sarvam_request'
): Promise<SarvamClientError> {
  try {
    const body = (await res.json()) as {
      error?: string;
      providerCode?: string;
      stage?: string;
      operation?: string;
      correlationId?: string | null;
      ocrJobId?: string | null;
      message?: string;
      retryable?: boolean;
    };
    const code = body.error || `HTTP_${res.status}`;
    return new SarvamClientError({
      message: body.message || fallbackMessage,
      code,
      providerCode: body.providerCode || code,
      stage: body.stage || (res.status === 401 || res.status === 403 ? 'auth_verify' : 'server_response'),
      operation: body.operation || operation,
      correlationId: typeof body.correlationId === 'string' ? body.correlationId : null,
      ocrJobId: typeof body.ocrJobId === 'string' ? body.ocrJobId : null,
      status: res.status,
      retryable:
        typeof body.retryable === 'boolean'
          ? body.retryable
          : res.status >= 500 || res.status === 429,
    });
  } catch {
    return new SarvamClientError({
      message: fallbackMessage,
      code: `HTTP_${res.status}`,
      providerCode: `HTTP_${res.status}`,
      stage: 'server_response_parse',
      operation,
      status: res.status,
      retryable: res.status >= 500 || res.status === 429,
    });
  }
}

export const sarvamClient = {
  async getStatus(): Promise<SarvamServiceStatus> {
    try {
      const response = await fetch('/api/sarvam/status');
      if (response.ok) {
        const data = await response.json();
        return {
          provider: 'Sarvam AI',
          configured: Boolean(data.configured),
          baseUrlHost: String(data.baseUrlHost || 'api.sarvam.ai'),
          mode: (data.mode || 'integration_blocked') as SarvamCapabilityStatus,
          capabilities: data.capabilities || null,
          lastConnectivityReport: data.lastConnectivityReport || null,
          notice:
            data.notice ||
            'Sarvam AI server-side integration status retrieved.',
        };
      }
    } catch {
      // Network unavailable
    }
    return {
      provider: 'Sarvam AI',
      configured: false,
      baseUrlHost: 'api.sarvam.ai',
      mode: 'integration_blocked',
      capabilities: null,
      lastConnectivityReport: null,
      notice: 'Unable to reach server-side /api/sarvam/status endpoint.',
    };
  },

  async runLiveConnectivityTest(): Promise<
    | { ok: true; report: SarvamConnectivityReport }
    | { ok: false; error: string }
  > {
    try {
      const headers = await getBearerHeaders();
      const response = await fetch('/api/sarvam/connectivity-test', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
        },
      });
      const data = await response.json();
      if (!response.ok) {
        return {
          ok: false,
          error: data?.message || `Connectivity test failed (HTTP ${response.status}).`,
        };
      }
      return { ok: true, report: data as SarvamConnectivityReport };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Unable to execute live connectivity test.',
      };
    }
  },

  /**
   * Executes a live authenticated conversational grievance intake turn via /api/intake/turn.
   */
  async runIntakeTurnLive(
    payload: IntakeTurnRequestPayload,
    signal?: AbortSignal
  ): Promise<IntakeTurnResponsePayload> {
    const headers = await getBearerHeaders();
    let response: Response;
    try {
      response = await fetch('/api/intake/turn', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new SarvamClientError({
          message: 'Request was cancelled.',
          code: 'REQUEST_ABORTED',
          status: 499,
          retryable: true,
        });
      }
      throw new SarvamClientError({
        message: 'Unable to connect to the assistant right now. Please check your connection and try again.',
        code: 'NETWORK_ERROR',
        status: 503,
        retryable: true,
      });
    }

    if (!response.ok) {
      throw await parseApiError(
        response,
        'Unable to process your grievance details right now. Please try again.'
      );
    }

    return (await response.json()) as IntakeTurnResponsePayload;
  },

  /**
   * Transcribes recorded user speech via the authenticated server-side /api/sarvam/stt endpoint.
   */
  async transcribeSpeechLive(params: {
    audioBlob: Blob;
    locale: SarvamLocaleCode;
    filename?: string;
    signal?: AbortSignal;
  }): Promise<LiveSTTResponse> {
    const headers = await getBearerHeaders();
    const formData = new FormData();
    formData.append('file', params.audioBlob, params.filename || 'voice-input.webm');
    formData.append('languageCode', params.locale);

    let response: Response;
    try {
      response = await fetch('/api/sarvam/stt', {
        method: 'POST',
        headers,
        body: formData,
        signal: params.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new SarvamClientError({
          message: 'Voice transcription was cancelled.',
          code: 'REQUEST_ABORTED',
          status: 499,
          retryable: true,
        });
      }
      throw new SarvamClientError({
        message: 'Voice transcription is temporarily unreachable. You can retry or type your message.',
        code: 'NETWORK_ERROR',
        status: 503,
        retryable: true,
      });
    }

    if (!response.ok) {
      throw await parseApiError(
        response,
        'Unable to transcribe your voice recording right now. Please try again or type your issue.'
      );
    }

    const data = (await response.json()) as {
      transcript?: string;
      languageCode?: string;
      latencyMs?: number;
    };
    return {
      transcript: (data.transcript ?? '').trim(),
      languageCode: data.languageCode ?? params.locale,
      latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : 0,
    };
  },

  /**
   * Generates spoken assistant audio via the authenticated server-side /api/sarvam/tts endpoint.
   */
  async synthesizeSpeechLive(params: {
    text: string;
    locale: SarvamLocaleCode;
    signal?: AbortSignal;
  }): Promise<LiveTTSResponse> {
    const headers = await getBearerHeaders();
    let response: Response;
    try {
      response = await fetch('/api/sarvam/tts', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          text: params.text.slice(0, 1200),
          languageCode: params.locale,
        }),
        signal: params.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new SarvamClientError({
          message: 'Audio playback was cancelled.',
          code: 'REQUEST_ABORTED',
          status: 499,
          retryable: true,
        });
      }
      throw new SarvamClientError({
        message: 'Audio playback is temporarily unavailable.',
        code: 'NETWORK_ERROR',
        status: 503,
        retryable: true,
      });
    }

    if (!response.ok) {
      throw await parseApiError(response, 'Unable to generate audio playback right now.');
    }

    const data = (await response.json()) as {
      audioBase64?: string;
      contentType?: string;
      latencyMs?: number;
    };
    if (!data.audioBase64) {
      throw new SarvamClientError({
        message: 'No audio data was returned.',
        code: 'EMPTY_AUDIO',
        status: 502,
        retryable: true,
      });
    }
    return {
      audioBase64: data.audioBase64,
      contentType: data.contentType || 'audio/wav',
      latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : 0,
    };
  },

  /**
   * Translates text via the authenticated server-side /api/sarvam/translate endpoint.
   */
  async translateTextLive(params: {
    input: string;
    sourceLanguageCode: SarvamLocaleCode;
    targetLanguageCode: SarvamLocaleCode;
    signal?: AbortSignal;
  }): Promise<LiveTranslateResponse> {
    const headers = await getBearerHeaders();
    let response: Response;
    try {
      response = await fetch('/api/sarvam/translate', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          input: params.input.slice(0, 950),
          sourceLanguageCode: params.sourceLanguageCode,
          targetLanguageCode: params.targetLanguageCode,
        }),
        signal: params.signal,
      });
    } catch {
      throw new SarvamClientError({
        message: 'Translation is temporarily unavailable.',
        code: 'NETWORK_ERROR',
        status: 503,
        retryable: true,
      });
    }

    if (!response.ok) {
      throw await parseApiError(response, 'Unable to translate right now.');
    }

    const data = (await response.json()) as {
      translatedText?: string;
      sourceLanguageCode?: string;
      targetLanguageCode?: string;
      latencyMs?: number;
    };
    return {
      translatedText: (data.translatedText ?? '').trim(),
      sourceLanguageCode: data.sourceLanguageCode ?? params.sourceLanguageCode,
      targetLanguageCode: data.targetLanguageCode ?? params.targetLanguageCode,
      latencyMs: typeof data.latencyMs === 'number' ? data.latencyMs : 0,
    };
  },

  /**
   * Phase 3B / 3B.1: Uploads a single evidence file transiently to /api/evidence/extract
   * for Sarvam Vision OCR + Sarvam 105B structured field extraction.
   */
  async extractEvidenceDocumentLive(params: {
    file: File;
    caseId?: string | null;
    languageCode: SarvamLocaleCode;
    consentToSarvamTransmission: boolean;
    idempotencyKey?: string;
    existingOcrJobId?: string | null;
    signal?: AbortSignal;
  }): Promise<LiveEvidenceExtractResponse> {
    const headers = await getBearerHeaders();
    const formData = new FormData();
    formData.append('file', params.file, params.file.name);
    formData.append('languageCode', params.languageCode);
    formData.append('consentToSarvamTransmission', String(params.consentToSarvamTransmission));
    if (params.caseId) {
      formData.append('caseId', params.caseId);
    }
    if (params.idempotencyKey) {
      formData.append('idempotencyKey', params.idempotencyKey);
    }
    if (params.existingOcrJobId) {
      formData.append('existingOcrJobId', params.existingOcrJobId);
    }

    let response: Response;
    try {
      response = await fetch('/api/evidence/extract', {
        method: 'POST',
        headers,
        body: formData,
        signal: params.signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new SarvamClientError({
          message: 'Document extraction was cancelled.',
          code: 'REQUEST_ABORTED',
          providerCode: 'ABORT_ERROR',
          stage: 'client_transport',
          operation: 'evidence_extract',
          status: 499,
          retryable: true,
        });
      }
      const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
      const errTag =
        err instanceof Error && err.name
          ? err.name.replace(/[^a-zA-Z0-9_]/g, '').slice(0, 40)
          : 'FETCH_ERROR';
      throw new SarvamClientError({
        message: offline
          ? 'Your browser appears to be offline. Reconnect and retry document analysis.'
          : 'The evidence extraction request did not complete (server connection interrupted or timed out). Please retry.',
        code: offline ? 'BROWSER_OFFLINE' : 'TRANSPORT_ERROR',
        providerCode: offline ? 'OFFLINE' : errTag,
        stage: 'client_transport',
        operation: 'evidence_extract',
        status: 503,
        retryable: true,
      });
    }

    if (!response.ok) {
      throw await parseApiError(
        response,
        'Unable to extract details from this document right now. You can retry or enter details manually.',
        'evidence_extract'
      );
    }

    return (await response.json()) as LiveEvidenceExtractResponse;
  },

  /**
   * Phase 3B: Generates a structured consumer complaint draft via Sarvam 105B
   * (/api/complaints/generate) across all 4 grievance categories.
   */
  async generateComplaintDraftLive(
    payload: GenerateComplaintRequestPayload,
    signal?: AbortSignal
  ): Promise<GenerateComplaintResponsePayload> {
    const headers = await getBearerHeaders();
    let response: Response;
    try {
      response = await fetch('/api/complaints/generate', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify(payload),
        signal,
      });
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        throw new SarvamClientError({
          message: 'Complaint generation was cancelled.',
          code: 'REQUEST_ABORTED',
          status: 499,
          retryable: true,
        });
      }
      throw new SarvamClientError({
        message: 'Unable to reach complaint drafting service right now. Please retry.',
        code: 'NETWORK_ERROR',
        status: 503,
        retryable: true,
      });
    }

    if (!response.ok) {
      throw await parseApiError(
        response,
        'Unable to generate your complaint draft right now. Please try again.'
      );
    }

    return (await response.json()) as GenerateComplaintResponsePayload;
  },

  /**
   * Phase 3B: Translates a complaint draft using Sarvam Mayura (/api/complaints/translate)
   * while preserving merchant names, transaction references/UTRs, INR amounts, and dates.
   */
  async translateComplaintDraftLive(params: {
    recipient: string;
    subject: string;
    body: string;
    sourceLanguage: AppLanguage;
    targetLanguage: AppLanguage;
    preserveEntities?: string[];
    signal?: AbortSignal;
  }): Promise<TranslateComplaintResponsePayload> {
    const headers = await getBearerHeaders();
    let response: Response;
    try {
      response = await fetch('/api/complaints/translate', {
        method: 'POST',
        headers: {
          ...headers,
          'Content-Type': 'application/json',
          Accept: 'application/json',
        },
        body: JSON.stringify({
          recipient: params.recipient,
          subject: params.subject,
          body: params.body,
          sourceLanguage: params.sourceLanguage,
          targetLanguage: params.targetLanguage,
          preserveEntities: params.preserveEntities ?? [],
        }),
        signal: params.signal,
      });
    } catch {
      throw new SarvamClientError({
        message: 'Complaint translation service is temporarily unreachable. Please retry.',
        code: 'NETWORK_ERROR',
        status: 503,
        retryable: true,
      });
    }

    if (!response.ok) {
      throw await parseApiError(
        response,
        'Unable to translate this complaint draft right now.'
      );
    }

    return (await response.json()) as TranslateComplaintResponsePayload;
  },

  /**
   * Explicit Demo Mode synthetic preview helper (used only in Demo Mode).
   */
  async transcribeSpeech(req: SarvamSTTRequest): Promise<SarvamSTTResponse> {
    return {
      transcript: PREVIEW_TRANSCRIPTS[req.locale] || PREVIEW_TRANSCRIPTS['en-IN'],
      detectedLocale: req.locale,
      confidence: 0.96,
      isPreviewSynthetic: true,
      provider: 'sarvam-stt-demo-preview',
    };
  },

  async synthesizeSpeech(req: SarvamTTSRequest): Promise<SarvamTTSResponse> {
    return {
      audioUrl: null,
      durationEstimateMs: Math.max(1800, req.text.length * 42),
      isPreviewSynthetic: true,
      provider: 'sarvam-tts-demo-preview',
    };
  },

  async extractDocumentEvidence(
    req: SarvamDocumentExtractionRequest
  ): Promise<SarvamDocumentExtractionResponse> {
    return {
      fileName: req.fileName,
      extractedFields: {
        Document: req.fileName,
        Reference: 'PNR-AL8942 / TXN-20261201',
        AmountDetected: '₹14,850',
        DateDetected: '01 Dec 2026',
      },
      redactedPIIFields: ['Last 4 digits of card masked', 'Phone number masked'],
      isPreviewSynthetic: true,
      provider: 'sarvam-document-demo-preview',
    };
  },

  getWorkflowStages(): SarvamWorkflowStage[] {
    return [
      {
        id: 'extract',
        title: 'Organizing your details & receipts',
        engine: 'Step 1 · Details & receipts',
        description:
          'Groups your issue summary, reference numbers, dates, and attached receipts while keeping personal details private.',
        status: 'pending',
      },
      {
        id: 'verify',
        title: 'Checking timelines & amounts',
        engine: 'Step 2 · Dates & amounts',
        description:
          'Reviews payment dates, cancellation confirmations, and standard refund turnaround windows.',
        status: 'pending',
      },
      {
        id: 'policy',
        title: 'Matching consumer protections',
        engine: 'Step 3 · Consumer guidance',
        description:
          'Highlights relevant consumer guidelines and escalation desks for your dispute category.',
        status: 'pending',
      },
      {
        id: 'draft',
        title: 'Preparing your complaint draft',
        engine: 'Step 4 · Editable draft',
        description:
          'Prepares a clear, editable grievance letter and checklist for your review and explicit approval.',
        status: 'pending',
      },
    ];
  },
};
