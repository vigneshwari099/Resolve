/**
 * Sarvam AI Browser Client Wrapper (Phase 2B Live Server-Side Integration)
 *
 * All live Sarvam AI calls execute exclusively through authenticated server-side
 * Express routes (/api/sarvam/*) with verified Firebase ID tokens.
 * SARVAM_API_KEY never touches browser code.
 * Gemini is NOT used as the product's runtime AI engine.
 */

import type { AppLanguage } from '@/src/theme/tokens';
import { firebaseAuthService } from '@/src/services/firebaseAuth';

export type SarvamLocaleCode = 'en-IN' | 'ta-IN' | 'hi-IN';

export type SarvamCapabilityStatus =
  | 'credentials_configured'
  | 'api_connected'
  | 'model_accessible'
  | 'feature_tested'
  | 'feature_unavailable'
  | 'integration_blocked';

export const LANGUAGE_TO_SARVAM_LOCALE: Record<AppLanguage, SarvamLocaleCode> = {
  en: 'en-IN',
  ta: 'ta-IN',
  hi: 'hi-IN',
};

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

const PREVIEW_TRANSCRIPTS: Record<SarvamLocaleCode, string> = {
  'en-IN':
    'My flight booking refund of ₹14,850 with AeroLink Airways has been pending for 23 days even though I received a cancellation confirmation email.',
  'ta-IN':
    'AeroLink விமான டிக்கெட் ரத்து செய்த ₹14,850 பணம் 23 நாட்களாகியும் இன்னும் என் வங்கி கணக்கிற்கு திரும்ப வரவில்லை.',
  'hi-IN':
    'AeroLink फ्लाइट कैंसल हुए 23 दिन हो गए हैं, लेकिन ₹14,850 का रिफंड अभी तक मेरे बैंक खाते में नहीं आया है।',
};

async function getBearerHeaders(): Promise<Record<string, string>> {
  const token = await firebaseAuthService.getIdToken();
  if (!token) {
    throw new Error('Please sign in with a verified account to run live Sarvam AI requests.');
  }
  return {
    Authorization: `Bearer ${token}`,
  };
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
