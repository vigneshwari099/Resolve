import {
  SUPPORTED_SARVAM_LOCALES as CENTRAL_SARVAM_LOCALES,
  type SarvamLocaleCode as CentralSarvamLocaleCode,
} from '../../src/i18n/languages.ts';

export type SarvamLocaleCode = CentralSarvamLocaleCode;

export const SUPPORTED_SARVAM_LOCALES: readonly SarvamLocaleCode[] = CENTRAL_SARVAM_LOCALES;

export type SarvamCapabilityStatus =
  | 'credentials_configured'
  | 'api_connected'
  | 'model_accessible'
  | 'feature_tested'
  | 'feature_unavailable'
  | 'integration_blocked';

export interface SarvamUsageMetrics {
  promptTokens?: number;
  completionTokens?: number;
  totalTokens?: number;
  inputCharacters?: number;
  audioBytes?: number;
  pagesProcessed?: number;
}

export interface SarvamConfig {
  apiKey: string;
  baseUrl: string;
  baseUrlHost: string;
  configured: boolean;
}

export interface SarvamErrorDetail {
  code: string;
  providerCode?: string | null;
  stage?: string | null;
  jobId?: string | null;
  httpStatus: number | null;
  retryable: boolean;
  endpoint: string;
  model: string;
  latencyMs: number;
  safeMessage: string;
}

export interface SarvamTTSInput {
  text: string;
  languageCode: SarvamLocaleCode;
  model?: string;
  speaker?: string;
  sampleRate?: 8000 | 16000 | 22050 | 24000;
}

export interface SarvamTTSResult {
  requestId: string | null;
  model: string;
  endpoint: string;
  languageCode: SarvamLocaleCode;
  audioBase64: string;
  audioByteLength: number;
  httpStatus: number;
  latencyMs: number;
  usage: SarvamUsageMetrics;
}

export interface SarvamSTTInput {
  audioBuffer: Buffer;
  mimeType: string;
  fileName: string;
  languageCode: SarvamLocaleCode | 'unknown';
  model?: string;
  mode?: 'transcribe' | 'translate' | 'verbatim' | 'translit' | 'codemix';
}

export interface SarvamSTTResult {
  requestId: string | null;
  model: string;
  endpoint: string;
  transcript: string;
  detectedLanguageCode: string | null;
  languageProbability: number | null;
  httpStatus: number;
  latencyMs: number;
  usage: SarvamUsageMetrics;
}

export interface GrievanceClassificationOutput {
  category: 'Failed Payment' | 'Delayed Refund' | 'Incorrect Billing' | 'Consumer Dispute';
  merchant: string;
  disputedAmountInr: number | null;
  urgency: 'low' | 'medium' | 'high';
  recommendedAuthority: string;
  missingInformation: string[];
  summary: string;
}

export interface SarvamLLMClassifyInput {
  text: string;
  languageCode?: SarvamLocaleCode;
  model?: string;
}

export interface SarvamLLMClassifyResult {
  requestId: string | null;
  model: string;
  endpoint: string;
  classification: GrievanceClassificationOutput;
  httpStatus: number;
  latencyMs: number;
  usage: SarvamUsageMetrics;
}

export interface SarvamTranslateInput {
  input: string;
  sourceLanguageCode: SarvamLocaleCode | 'auto';
  targetLanguageCode: SarvamLocaleCode;
  model?: string;
  mode?: 'formal' | 'modern-colloquial' | 'classic-colloquial' | 'code-mixed';
}

export interface SarvamTranslateResult {
  requestId: string | null;
  model: string;
  endpoint: string;
  sourceLanguageCode: string;
  targetLanguageCode: SarvamLocaleCode;
  translatedText: string;
  httpStatus: number;
  latencyMs: number;
  usage: SarvamUsageMetrics;
}

export interface SarvamDocumentExtractInput {
  fileBuffer: Buffer;
  fileName: string;
  mimeType: string;
  languageCode?: SarvamLocaleCode;
  outputFormat?: 'md' | 'html' | 'json';
  idempotencyKey?: string;
  existingJobId?: string;
}

export interface SarvamDocumentExtractResult {
  jobId: string;
  model: string;
  endpoint: string;
  jobState: string;
  extractedText?: string;
  extractedTextPreview: string;
  extractedLength: number;
  httpStatus: number;
  latencyMs: number;
  pollAttempts: number;
  usage: SarvamUsageMetrics;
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
