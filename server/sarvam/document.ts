import { SarvamApiError, sarvamFetchJson } from './client.ts';
import type {
  SarvamConfig,
  SarvamDocumentExtractInput,
  SarvamDocumentExtractResult,
} from './types.ts';

export const DEFAULT_DOCUMENT_MODEL = 'sarvam-vision-v1';
const DOC_PARSE_ENDPOINT = '/doc-ai/v1/job/parse';
const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_DOC_MIMES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

interface RawDocJobCreateResponse {
  job_id?: string;
  status?: string;
  job_state?: string;
}

interface RawDocJobStatusResponse {
  job_id?: string;
  status?: string;
  job_state?: string;
  total_pages?: number;
  error_message?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function extractTextFromResultsPayload(payload: unknown): string {
  if (!payload) return '';
  if (typeof payload === 'string') return payload;
  if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;
    for (const key of ['markdown', 'content', 'text', 'output']) {
      if (typeof obj[key] === 'string' && (obj[key] as string).trim()) {
        return obj[key] as string;
      }
    }
    if (Array.isArray(obj.pages)) {
      return obj.pages
        .map((p) => extractTextFromResultsPayload(p))
        .filter(Boolean)
        .join('\n')
        .trim();
    }
    if (Array.isArray(obj.results)) {
      return obj.results
        .map((r) => extractTextFromResultsPayload(r))
        .filter(Boolean)
        .join('\n')
        .trim();
    }
    if (Array.isArray(obj.blocks)) {
      return obj.blocks
        .map((b) => extractTextFromResultsPayload(b))
        .filter(Boolean)
        .join(' ')
        .trim();
    }
    return JSON.stringify(obj).slice(0, 400);
  }
  return '';
}

export async function extractDocumentWithSarvam(
  input: SarvamDocumentExtractInput,
  deps?: {
    fetchImpl?: typeof fetch;
    config?: SarvamConfig;
    maxPollAttempts?: number;
    pollIntervalMs?: number;
  }
): Promise<SarvamDocumentExtractResult> {
  const startedAt = Date.now();
  const model = DEFAULT_DOCUMENT_MODEL;

  if (!input.fileBuffer || input.fileBuffer.byteLength === 0) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: DOC_PARSE_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: 'Document payload is empty.',
    });
  }

  if (input.fileBuffer.byteLength > MAX_DOC_BYTES) {
    throw new SarvamApiError({
      code: 'SARVAM_PAYLOAD_TOO_LARGE',
      httpStatus: 413,
      retryable: false,
      endpoint: DOC_PARSE_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: 'Document exceeds the 5 MB maximum limit.',
    });
  }

  if (!ALLOWED_DOC_MIMES.includes(input.mimeType as (typeof ALLOWED_DOC_MIMES)[number])) {
    throw new SarvamApiError({
      code: 'SARVAM_UNSUPPORTED_MEDIA',
      httpStatus: 415,
      retryable: false,
      endpoint: DOC_PARSE_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: 'Unsupported document MIME type. Allowed: PDF, JPEG, PNG, WebP.',
    });
  }

  const form = new FormData();
  const blob = new Blob([new Uint8Array(input.fileBuffer)], { type: input.mimeType });
  form.append('file', blob, input.fileName || 'document.pdf');
  form.append('language', input.languageCode || 'en-IN');
  form.append('output_format', input.outputFormat || 'md');

  const createRes = await sarvamFetchJson<RawDocJobCreateResponse>({
    method: 'POST',
    endpoint: DOC_PARSE_ENDPOINT,
    model,
    body: form,
    timeoutMs: 20_000,
    maxRetries: 0,
    fetchImpl: deps?.fetchImpl,
    config: deps?.config,
  });

  const jobId = createRes.data?.job_id;
  if (typeof jobId !== 'string' || !jobId.trim()) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_RESPONSE',
      httpStatus: createRes.httpStatus,
      retryable: false,
      endpoint: DOC_PARSE_ENDPOINT,
      model,
      latencyMs: Date.now() - startedAt,
      safeMessage: 'Sarvam Document AI did not return a job_id.',
    });
  }

  const maxPollAttempts = deps?.maxPollAttempts ?? 8;
  const pollIntervalMs = deps?.pollIntervalMs ?? 1200;
  let jobState = String(createRes.data?.status || createRes.data?.job_state || 'pending').toLowerCase();
  let totalPages: number | undefined;
  let pollAttempts = 0;

  while (
    pollAttempts < maxPollAttempts &&
    !['completed', 'partially_completed', 'failed', 'rejected'].includes(jobState)
  ) {
    pollAttempts += 1;
    if (pollIntervalMs > 0) {
      await sleep(pollIntervalMs);
    }

    const statusRes = await sarvamFetchJson<RawDocJobStatusResponse>({
      method: 'GET',
      endpoint: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      model,
      timeoutMs: 12_000,
      maxRetries: 0,
      fetchImpl: deps?.fetchImpl,
      config: deps?.config,
    });

    jobState = String(statusRes.data?.status || statusRes.data?.job_state || jobState).toLowerCase();
    if (typeof statusRes.data?.total_pages === 'number') {
      totalPages = statusRes.data.total_pages;
    }
    if (jobState === 'failed' || jobState === 'rejected') {
      throw new SarvamApiError({
        code: 'SARVAM_DOCUMENT_JOB_FAILED',
        httpStatus: statusRes.httpStatus,
        retryable: false,
        endpoint: `/doc-ai/v1/job/${jobId}/status`,
        model,
        latencyMs: Date.now() - startedAt,
        safeMessage: statusRes.data?.error_message || `Document AI job ended in state: ${jobState}`,
      });
    }
  }

  let extractedText = '';
  let finalHttpStatus = createRes.httpStatus;

  if (jobState === 'completed' || jobState === 'partially_completed') {
    const resultsRes = await sarvamFetchJson<unknown>({
      method: 'GET',
      endpoint: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
      model,
      timeoutMs: 15_000,
      maxRetries: 0,
      fetchImpl: deps?.fetchImpl,
      config: deps?.config,
    });
    finalHttpStatus = resultsRes.httpStatus;
    extractedText = extractTextFromResultsPayload(resultsRes.data);
  }

  return {
    jobId,
    model,
    endpoint: DOC_PARSE_ENDPOINT,
    jobState,
    extractedTextPreview: extractedText.slice(0, 280),
    extractedLength: extractedText.length,
    httpStatus: finalHttpStatus,
    latencyMs: Date.now() - startedAt,
    pollAttempts,
    usage: {
      pagesProcessed: totalPages ?? 1,
    },
  };
}
