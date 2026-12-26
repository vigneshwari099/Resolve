import { redactSensitiveString, safeServerLog } from '../security.ts';
import type { SarvamConfig, SarvamErrorDetail } from './types.ts';

const DEFAULT_SARVAM_BASE_URL = 'https://api.sarvam.ai';
const DEFAULT_TIMEOUT_MS = 15_000;
const MAX_RETRY_AFTER_MS = 2_000;

export class SarvamApiError extends Error {
  public readonly detail: SarvamErrorDetail;

  constructor(detail: SarvamErrorDetail) {
    super(detail.safeMessage);
    this.name = 'SarvamApiError';
    this.detail = detail;
  }
}

export function loadSarvamConfig(env: NodeJS.ProcessEnv = process.env): SarvamConfig {
  const apiKey = (env.SARVAM_API_KEY || '').trim();
  const rawBaseUrl = (env.SARVAM_API_BASE_URL || DEFAULT_SARVAM_BASE_URL).trim();

  let normalizedBaseUrl = DEFAULT_SARVAM_BASE_URL;
  let baseUrlHost = 'api.sarvam.ai';

  try {
    const parsed = new URL(rawBaseUrl);
    if (parsed.protocol === 'https:') {
      normalizedBaseUrl = `${parsed.origin}${parsed.pathname}`.replace(/\/+$/, '');
      baseUrlHost = parsed.host;
    }
  } catch {
    normalizedBaseUrl = DEFAULT_SARVAM_BASE_URL;
    baseUrlHost = 'api.sarvam.ai';
  }

  return {
    apiKey,
    baseUrl: normalizedBaseUrl,
    baseUrlHost,
    configured: apiKey.length > 0,
  };
}

export function sanitizeProviderError(raw: unknown): string {
  const str = typeof raw === 'string' ? raw : JSON.stringify(raw || '');
  const redacted = redactSensitiveString(str)
    .replace(/sk_[a-zA-Z0-9_-]{8,}/g, '[REDACTED_KEY]')
    .replace(/https?:\/\/[^\s"'<>]+/gi, '[REDACTED_URL]')
    .replace(/\s+/g, ' ')
    .trim();
  return redacted.slice(0, 260) || 'Provider request failed.';
}

export interface SarvamFetchOptions {
  method: 'GET' | 'POST';
  endpoint: string;
  model: string;
  body?: string | FormData;
  contentType?: string;
  extraHeaders?: Record<string, string>;
  stage?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetchImpl?: typeof fetch;
  config?: SarvamConfig;
}

export interface SarvamHttpResponse<T = unknown> {
  httpStatus: number;
  latencyMs: number;
  data: T;
  requestId: string | null;
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function isRetryableStatus(status: number): boolean {
  return status === 429 || status === 502 || status === 503 || status === 504;
}

function mapStatusToErrorCode(status: number): string {
  if (status === 401 || status === 403) return 'SARVAM_AUTH_ERROR';
  if (status === 404) return 'SARVAM_ENDPOINT_OR_MODEL_NOT_FOUND';
  if (status === 400 || status === 422) return 'SARVAM_VALIDATION_ERROR';
  if (status === 429) return 'SARVAM_RATE_LIMITED';
  if (status >= 500) return 'SARVAM_UPSTREAM_ERROR';
  return 'SARVAM_REQUEST_ERROR';
}

export async function sarvamFetchJson<T = unknown>(
  opts: SarvamFetchOptions
): Promise<SarvamHttpResponse<T>> {
  const config = opts.config || loadSarvamConfig();
  const fetchFn = opts.fetchImpl || fetch;
  const timeoutMs = opts.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = Math.min(Math.max(0, opts.maxRetries ?? 1), 2);
  const endpointPath = opts.endpoint.startsWith('/') ? opts.endpoint : `/${opts.endpoint}`;
  const url = `${config.baseUrl}${endpointPath}`;

  if (!config.configured) {
    throw new SarvamApiError({
      code: 'SARVAM_NOT_CONFIGURED',
      httpStatus: null,
      retryable: false,
      endpoint: endpointPath,
      model: opts.model,
      latencyMs: 0,
      safeMessage: 'SARVAM_API_KEY is not configured in the server runtime.',
    });
  }

  let attempt = 0;

  while (true) {
    const startMs = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    try {
      const headers: Record<string, string> = {
        'api-subscription-key': config.apiKey,
        Accept: 'application/json',
        ...(opts.extraHeaders || {}),
      };
      if (opts.contentType) {
        headers['Content-Type'] = opts.contentType;
      }

      const response = await fetchFn(url, {
        method: opts.method,
        headers,
        body: opts.body,
        signal: controller.signal,
      });

      const latencyMs = Date.now() - startMs;
      const rawText = await response.text();
      let parsed: unknown = null;
      try {
        parsed = rawText ? JSON.parse(rawText) : {};
      } catch {
        parsed = { raw: rawText.slice(0, 300) };
      }

      if (!response.ok) {
        const retryable = isRetryableStatus(response.status);
        const providerMsg =
          typeof (parsed as { error?: { message?: string } })?.error?.message === 'string'
            ? (parsed as { error: { message: string } }).error.message
            : typeof (parsed as { detail?: unknown })?.detail === 'string'
              ? (parsed as { detail: string }).detail
              : typeof (parsed as { message?: string })?.message === 'string'
                ? (parsed as { message: string }).message
                : rawText;

        if (retryable && attempt < maxRetries) {
          attempt += 1;
          const retryAfterHeader = response.headers.get('retry-after');
          const retryAfterSec = retryAfterHeader ? Number(retryAfterHeader) : NaN;
          const delayMs = Number.isFinite(retryAfterSec)
            ? Math.min(Math.max(250, retryAfterSec * 1000), MAX_RETRY_AFTER_MS)
            : Math.min(400 * attempt, MAX_RETRY_AFTER_MS);
          safeServerLog('warn', 'sarvam_retry_scheduled', {
            endpoint: endpointPath,
            model: opts.model,
            httpStatus: response.status,
            attempt,
            delayMs,
          });
          clearTimeout(timer);
          await sleep(delayMs);
          continue;
        }

        const rawProviderCode =
          typeof (parsed as { error?: { code?: string } })?.error?.code === 'string'
            ? (parsed as { error: { code: string } }).error.code
            : typeof (parsed as { code?: string })?.code === 'string'
              ? (parsed as { code: string }).code
              : null;

        throw new SarvamApiError({
          code: mapStatusToErrorCode(response.status),
          providerCode: rawProviderCode ? rawProviderCode.slice(0, 80) : null,
          stage: opts.stage ?? null,
          httpStatus: response.status,
          retryable,
          endpoint: endpointPath,
          model: opts.model,
          latencyMs,
          safeMessage: sanitizeProviderError(providerMsg),
        });
      }

      const requestId =
        response.headers.get('x-request-id') ||
        (typeof (parsed as { request_id?: string })?.request_id === 'string'
          ? (parsed as { request_id: string }).request_id
          : null);

      return {
        httpStatus: response.status,
        latencyMs,
        data: parsed as T,
        requestId,
      };
    } catch (error) {
      clearTimeout(timer);
      const latencyMs = Date.now() - startMs;

      if (error instanceof SarvamApiError) {
        throw error;
      }

      const isTimeout = error instanceof Error && error.name === 'AbortError';
      if (attempt < maxRetries) {
        attempt += 1;
        safeServerLog('warn', 'sarvam_network_retry', {
          endpoint: endpointPath,
          model: opts.model,
          isTimeout,
          attempt,
        });
        await sleep(350 * attempt);
        continue;
      }

      throw new SarvamApiError({
        code: isTimeout ? 'SARVAM_TIMEOUT' : 'SARVAM_NETWORK_ERROR',
        providerCode: isTimeout ? 'ABORT_TIMEOUT' : 'FETCH_FAILED',
        stage: opts.stage ?? null,
        httpStatus: null,
        retryable: true,
        endpoint: endpointPath,
        model: opts.model,
        latencyMs,
        safeMessage: isTimeout
          ? `Sarvam request timed out after ${timeoutMs} ms.`
          : sanitizeProviderError(error instanceof Error ? error.message : 'Network error'),
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
