import { SarvamApiError, sarvamFetchJson } from './client.ts';
import {
  SUPPORTED_SARVAM_LOCALES,
  type SarvamConfig,
  type SarvamTranslateInput,
  type SarvamTranslateResult,
} from './types.ts';

export const DEFAULT_TRANSLATE_MODEL = 'mayura:v1';
const TRANSLATE_ENDPOINT = '/translate';
const MAX_TRANSLATE_CHARS = 1000;

interface RawSarvamTranslateResponse {
  request_id?: string;
  translated_text?: string;
  source_language_code?: string;
}

export async function translateWithSarvam(
  input: SarvamTranslateInput,
  deps?: { fetchImpl?: typeof fetch; config?: SarvamConfig }
): Promise<SarvamTranslateResult> {
  const text = (input.input || '').trim();
  const model = input.model || DEFAULT_TRANSLATE_MODEL;

  if (!text || text.length > MAX_TRANSLATE_CHARS) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: TRANSLATE_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: `Translation input must be between 1 and ${MAX_TRANSLATE_CHARS} characters.`,
    });
  }

  if (!SUPPORTED_SARVAM_LOCALES.includes(input.targetLanguageCode)) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: TRANSLATE_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: `Unsupported target_language_code. Supported: ${SUPPORTED_SARVAM_LOCALES.join(', ')}.`,
    });
  }

  const sourceLang = input.sourceLanguageCode || 'auto';
  if (sourceLang !== 'auto' && !SUPPORTED_SARVAM_LOCALES.includes(sourceLang)) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: TRANSLATE_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: `Unsupported source_language_code. Supported: ${SUPPORTED_SARVAM_LOCALES.join(', ')}, auto.`,
    });
  }

  const res = await sarvamFetchJson<RawSarvamTranslateResponse>({
    method: 'POST',
    endpoint: TRANSLATE_ENDPOINT,
    model,
    contentType: 'application/json',
    body: JSON.stringify({
      input: text,
      source_language_code: input.sourceLanguageCode || 'auto',
      target_language_code: input.targetLanguageCode,
      model,
      mode: input.mode || 'formal',
    }),
    timeoutMs: 15_000,
    fetchImpl: deps?.fetchImpl,
    config: deps?.config,
  });

  if (typeof res.data?.translated_text !== 'string' || !res.data.translated_text.trim()) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_RESPONSE',
      httpStatus: res.httpStatus,
      retryable: false,
      endpoint: TRANSLATE_ENDPOINT,
      model,
      latencyMs: res.latencyMs,
      safeMessage: 'Sarvam Translate returned an empty translated_text field.',
    });
  }

  return {
    requestId: res.requestId,
    model,
    endpoint: TRANSLATE_ENDPOINT,
    sourceLanguageCode: res.data.source_language_code || input.sourceLanguageCode,
    targetLanguageCode: input.targetLanguageCode,
    translatedText: res.data.translated_text,
    httpStatus: res.httpStatus,
    latencyMs: res.latencyMs,
    usage: {
      inputCharacters: text.length,
    },
  };
}
