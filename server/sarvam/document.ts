import { SarvamApiError, sarvamFetchJson } from './client.ts';
import {
  SUPPORTED_SARVAM_LOCALES,
  type SarvamConfig,
  type SarvamDocumentExtractInput,
  type SarvamDocumentExtractResult,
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
  pages_processed?: number;
  error_message?: string;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function sortByOptionalNumericField<T>(items: T[], fieldNames: string[]): T[] {
  const withIndex = items.map((item, idx) => {
    let sortKey: number | null = null;
    if (item && typeof item === 'object' && !Array.isArray(item)) {
      const record = item as Record<string, unknown>;
      for (const field of fieldNames) {
        const val = record[field];
        if (typeof val === 'number' && Number.isFinite(val)) {
          sortKey = val;
          break;
        }
      }
    }
    return { item, idx, sortKey };
  });

  if (withIndex.every((entry) => entry.sortKey === null)) {
    return items;
  }

  return withIndex
    .sort((a, b) => {
      if (a.sortKey !== null && b.sortKey !== null) return a.sortKey - b.sortKey;
      if (a.sortKey !== null) return -1;
      if (b.sortKey !== null) return 1;
      return a.idx - b.idx;
    })
    .map((entry) => entry.item);
}

/**
 * Extracts clean, reading-order OCR text from Sarvam Document AI `/doc-ai/v1/job/{id}/results`
 * JSON payloads, supporting both top-level markdown/text responses and the documented
 * `documents[] -> pages[] -> blocks[]` layout-block hierarchy.
 *
 * Never falls back to raw `JSON.stringify` metadata dumps.
 */
export function extractTextFromResultsPayload(payload: unknown, depth = 0): string {
  if (!payload || depth > 8) return '';
  if (typeof payload === 'string') return payload.trim();

  if (Array.isArray(payload)) {
    return payload
      .map((item) => extractTextFromResultsPayload(item, depth + 1))
      .filter(Boolean)
      .join('\n')
      .trim();
  }

  if (typeof payload === 'object') {
    const obj = payload as Record<string, unknown>;

    // 1. Direct string text fields (e.g., markdown / block text / page content)
    for (const key of ['markdown', 'md', 'content', 'text', 'output', 'raw_text']) {
      if (typeof obj[key] === 'string' && (obj[key] as string).trim()) {
        return (obj[key] as string).trim();
      }
    }

    // 2. Documented Sarvam /doc-ai/v1/job/{id}/results `documents` array
    if (Array.isArray(obj.documents) && obj.documents.length > 0) {
      const docsText = obj.documents
        .map((doc) => extractTextFromResultsPayload(doc, depth + 1))
        .filter(Boolean)
        .join('\n\n')
        .trim();
      if (docsText) return docsText;
    }

    // 3. Per-page structures (`pages` sorted by page_num / page_number / page_index)
    if (Array.isArray(obj.pages) && obj.pages.length > 0) {
      const sortedPages = sortByOptionalNumericField(obj.pages, [
        'page_num',
        'page_number',
        'page_index',
        'page',
      ]);
      const pagesText = sortedPages
        .map((page) => extractTextFromResultsPayload(page, depth + 1))
        .filter(Boolean)
        .join('\n\n')
        .trim();
      if (pagesText) return pagesText;
    }

    // 4. Layout blocks (`blocks` / `elements` / `lines` / `items` sorted by reading_order)
    for (const listKey of ['blocks', 'elements', 'lines', 'items', 'results']) {
      const arr = obj[listKey];
      if (Array.isArray(arr) && arr.length > 0) {
        const sorted = sortByOptionalNumericField(arr, ['reading_order', 'order', 'index']);
        const joined = sorted
          .map((entry) => extractTextFromResultsPayload(entry, depth + 1))
          .filter(Boolean)
          .join('\n')
          .trim();
        if (joined) return joined;
      }
    }

    // 5. Nested wrapper object (`result`, `data`, `document`, `output`)
    for (const nestedKey of ['result', 'data', 'document', 'output']) {
      const nested = obj[nestedKey];
      if (nested && typeof nested === 'object') {
        const nestedText = extractTextFromResultsPayload(nested, depth + 1);
        if (nestedText) return nestedText;
      }
    }
  }

  return '';
}

function countPagesFromResultsPayload(payload: unknown): number | undefined {
  if (!payload || typeof payload !== 'object') return undefined;
  const obj = payload as Record<string, unknown>;
  if (obj.usage && typeof obj.usage === 'object') {
    const usage = obj.usage as Record<string, unknown>;
    if (typeof usage.pages_processed === 'number' && usage.pages_processed > 0) {
      return usage.pages_processed;
    }
    if (typeof usage.total_pages === 'number' && usage.total_pages > 0) {
      return usage.total_pages;
    }
  }
  if (Array.isArray(obj.documents)) {
    let total = 0;
    for (const doc of obj.documents) {
      if (doc && typeof doc === 'object' && Array.isArray((doc as Record<string, unknown>).pages)) {
        total += ((doc as Record<string, unknown>).pages as unknown[]).length;
      }
    }
    if (total > 0) return total;
  }
  if (Array.isArray(obj.pages) && obj.pages.length > 0) {
    return obj.pages.length;
  }
  return undefined;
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

  const hasExistingJobId =
    typeof input.existingJobId === 'string' &&
    /^[a-zA-Z0-9_-]{8,128}$/.test(input.existingJobId.trim());

  if (!hasExistingJobId) {
    if (!input.fileBuffer || input.fileBuffer.byteLength === 0) {
      throw new SarvamApiError({
        code: 'SARVAM_INVALID_INPUT',
        stage: 'doc_ai_validate',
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
        stage: 'doc_ai_validate',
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
        stage: 'doc_ai_validate',
        httpStatus: 415,
        retryable: false,
        endpoint: DOC_PARSE_ENDPOINT,
        model,
        latencyMs: 0,
        safeMessage: 'Unsupported document MIME type. Allowed: PDF, JPEG, PNG, WebP.',
      });
    }
  }

  const docLanguage = input.languageCode || 'en-IN';
  if (!SUPPORTED_SARVAM_LOCALES.includes(docLanguage)) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      stage: 'doc_ai_validate',
      httpStatus: 400,
      retryable: false,
      endpoint: DOC_PARSE_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: `Unsupported language_code. Supported: ${SUPPORTED_SARVAM_LOCALES.join(', ')}.`,
    });
  }

  let jobId: string;
  let jobState: string;
  let finalHttpStatus = 200;

  if (hasExistingJobId) {
    jobId = input.existingJobId!.trim();
    jobState = 'pending';
  } else {
    const form = new FormData();
    const blob = new Blob([new Uint8Array(input.fileBuffer)], { type: input.mimeType });
    form.append('file', blob, input.fileName || 'document.pdf');
    form.append('language', docLanguage);
    form.append('output_format', input.outputFormat || 'md');
    form.append('model', model);

    const extraHeaders: Record<string, string> = {};
    if (
      typeof input.idempotencyKey === 'string' &&
      /^[a-zA-Z0-9_-]{8,128}$/.test(input.idempotencyKey.trim())
    ) {
      extraHeaders['Idempotency-Key'] = input.idempotencyKey.trim();
    }

    const createRes = await sarvamFetchJson<RawDocJobCreateResponse>({
      method: 'POST',
      endpoint: DOC_PARSE_ENDPOINT,
      model,
      stage: 'doc_ai_submit',
      extraHeaders,
      body: form,
      timeoutMs: 25_000,
      maxRetries: 0,
      fetchImpl: deps?.fetchImpl,
      config: deps?.config,
    });

    finalHttpStatus = createRes.httpStatus;
    const returnedJobId = createRes.data?.job_id;
    if (typeof returnedJobId !== 'string' || !returnedJobId.trim()) {
      throw new SarvamApiError({
        code: 'SARVAM_INVALID_RESPONSE',
        stage: 'doc_ai_submit',
        httpStatus: createRes.httpStatus,
        retryable: false,
        endpoint: DOC_PARSE_ENDPOINT,
        model,
        latencyMs: Date.now() - startedAt,
        safeMessage: 'Sarvam Document AI did not return a job_id.',
      });
    }

    jobId = returnedJobId.trim();
    jobState = String(createRes.data?.status || createRes.data?.job_state || 'pending').toLowerCase();
  }

  const maxPollAttempts = deps?.maxPollAttempts ?? 24;
  const pollIntervalMs = deps?.pollIntervalMs ?? 1500;
  let totalPages: number | undefined;
  let pollAttempts = 0;

  while (
    pollAttempts < maxPollAttempts &&
    !['completed', 'partially_completed', 'failed', 'rejected'].includes(jobState)
  ) {
    pollAttempts += 1;
    // Skip delay on first poll when resuming an existing job ID
    if (pollIntervalMs > 0 && !(hasExistingJobId && pollAttempts === 1)) {
      await sleep(pollIntervalMs);
    }

    const statusRes = await sarvamFetchJson<RawDocJobStatusResponse>({
      method: 'GET',
      endpoint: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/status`,
      model,
      stage: 'doc_ai_poll',
      timeoutMs: 15_000,
      maxRetries: 1,
      fetchImpl: deps?.fetchImpl,
      config: deps?.config,
    });

    jobState = String(statusRes.data?.status || statusRes.data?.job_state || jobState).toLowerCase();
    if (typeof statusRes.data?.total_pages === 'number') {
      totalPages = statusRes.data.total_pages;
    } else if (typeof statusRes.data?.pages_processed === 'number') {
      totalPages = statusRes.data.pages_processed;
    }
    if (jobState === 'failed' || jobState === 'rejected') {
      throw new SarvamApiError({
        code: 'SARVAM_DOCUMENT_JOB_FAILED',
        providerCode: jobState.toUpperCase(),
        stage: 'doc_ai_poll',
        jobId,
        httpStatus: statusRes.httpStatus,
        retryable: false,
        endpoint: `/doc-ai/v1/job/${jobId}/status`,
        model,
        latencyMs: Date.now() - startedAt,
        safeMessage: statusRes.data?.error_message || `Document AI job ended in state: ${jobState}`,
      });
    }
  }

  if (jobState !== 'completed' && jobState !== 'partially_completed') {
    throw new SarvamApiError({
      code: 'SARVAM_DOCUMENT_POLL_TIMEOUT',
      providerCode: jobState.toUpperCase(),
      stage: 'doc_ai_poll',
      jobId,
      httpStatus: 504,
      retryable: true,
      endpoint: `/doc-ai/v1/job/${jobId}/status`,
      model,
      latencyMs: Date.now() - startedAt,
      safeMessage: `Document AI is still processing (state: ${jobState}). Retry to fetch the completed result without re-uploading.`,
    });
  }

  let resultsRes;
  try {
    resultsRes = await sarvamFetchJson<unknown>({
      method: 'GET',
      endpoint: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
      model,
      stage: 'doc_ai_results',
      timeoutMs: 20_000,
      maxRetries: 1,
      fetchImpl: deps?.fetchImpl,
      config: deps?.config,
    });
  } catch (err) {
    // Handle transient 409 RESULTS_NOT_READY right after status transitions to completed
    if (err instanceof SarvamApiError && err.detail.httpStatus === 409) {
      await sleep(1000);
      resultsRes = await sarvamFetchJson<unknown>({
        method: 'GET',
        endpoint: `/doc-ai/v1/job/${encodeURIComponent(jobId)}/results`,
        model,
        stage: 'doc_ai_results',
        timeoutMs: 20_000,
        maxRetries: 0,
        fetchImpl: deps?.fetchImpl,
        config: deps?.config,
      });
    } else if (err instanceof SarvamApiError) {
      throw new SarvamApiError({
        ...err.detail,
        jobId,
        stage: err.detail.stage ?? 'doc_ai_results',
      });
    } else {
      throw err;
    }
  }

  finalHttpStatus = resultsRes.httpStatus;
  const extractedText = extractTextFromResultsPayload(resultsRes.data);
  const resultsPageCount = countPagesFromResultsPayload(resultsRes.data);
  const boundedText = extractedText.slice(0, 16_000);

  return {
    jobId,
    model,
    endpoint: DOC_PARSE_ENDPOINT,
    jobState,
    extractedText: boundedText,
    extractedTextPreview: boundedText.slice(0, 280),
    extractedLength: boundedText.length,
    httpStatus: finalHttpStatus,
    latencyMs: Date.now() - startedAt,
    pollAttempts,
    usage: {
      pagesProcessed: totalPages ?? resultsPageCount ?? 1,
    },
  };
}
