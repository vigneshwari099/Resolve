import { SarvamApiError, sarvamFetchJson } from './client.ts';
import {
  SUPPORTED_SARVAM_LOCALES,
  type SarvamConfig,
  type SarvamSTTInput,
  type SarvamSTTResult,
} from './types.ts';

export const DEFAULT_STT_MODEL = 'saaras:v3';
const STT_ENDPOINT = '/speech-to-text';
export const MAX_STT_AUDIO_BYTES = 5 * 1024 * 1024;
export const ALLOWED_AUDIO_MIME_TYPES = [
  'audio/wav',
  'audio/x-wav',
  'audio/wave',
  'audio/mpeg',
  'audio/mp3',
  'audio/ogg',
  'audio/webm',
  'audio/flac',
  'audio/mp4',
  'audio/aac',
] as const;

interface RawSarvamSTTResponse {
  request_id?: string;
  transcript?: string;
  language_code?: string | null;
  language_probability?: number | null;
}

export async function transcribeSarvamSpeech(
  input: SarvamSTTInput,
  deps?: { fetchImpl?: typeof fetch; config?: SarvamConfig }
): Promise<SarvamSTTResult> {
  const model = input.model || DEFAULT_STT_MODEL;

  if (!input.audioBuffer || input.audioBuffer.byteLength === 0) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: STT_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: 'Audio payload is empty.',
    });
  }

  if (input.audioBuffer.byteLength > MAX_STT_AUDIO_BYTES) {
    throw new SarvamApiError({
      code: 'SARVAM_PAYLOAD_TOO_LARGE',
      httpStatus: 413,
      retryable: false,
      endpoint: STT_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: 'Audio file exceeds the 5 MB maximum limit.',
    });
  }

  const normalizedMime = (input.mimeType || 'audio/wav').split(';')[0].trim().toLowerCase();
  if (
    !ALLOWED_AUDIO_MIME_TYPES.includes(
      normalizedMime as (typeof ALLOWED_AUDIO_MIME_TYPES)[number]
    )
  ) {
    throw new SarvamApiError({
      code: 'SARVAM_UNSUPPORTED_MEDIA',
      httpStatus: 415,
      retryable: false,
      endpoint: STT_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: 'Unsupported audio MIME type. Allowed: WAV, MP3, OGG, WebM, FLAC, AAC.',
    });
  }

  const requestedLang = input.languageCode || 'unknown';
  if (
    requestedLang !== 'unknown' &&
    !SUPPORTED_SARVAM_LOCALES.includes(requestedLang)
  ) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: STT_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: `Unsupported language_code. Supported: ${SUPPORTED_SARVAM_LOCALES.join(', ')}, unknown.`,
    });
  }

  const form = new FormData();
  const blob = new Blob([new Uint8Array(input.audioBuffer)], { type: normalizedMime });
  form.append('file', blob, input.fileName || 'audio.wav');
  form.append('model', model);
  form.append('language_code', requestedLang);
  if (input.mode && model.startsWith('saaras:')) {
    form.append('mode', input.mode);
  }

  const res = await sarvamFetchJson<RawSarvamSTTResponse>({
    method: 'POST',
    endpoint: STT_ENDPOINT,
    model,
    body: form,
    timeoutMs: 20_000,
    fetchImpl: deps?.fetchImpl,
    config: deps?.config,
  });

  if (typeof res.data?.transcript !== 'string') {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_RESPONSE',
      httpStatus: res.httpStatus,
      retryable: false,
      endpoint: STT_ENDPOINT,
      model,
      latencyMs: res.latencyMs,
      safeMessage: 'Sarvam STT response did not include a transcript string.',
    });
  }

  return {
    requestId: res.requestId,
    model,
    endpoint: STT_ENDPOINT,
    transcript: res.data.transcript,
    detectedLanguageCode: res.data.language_code ?? null,
    languageProbability:
      typeof res.data.language_probability === 'number' ? res.data.language_probability : null,
    httpStatus: res.httpStatus,
    latencyMs: res.latencyMs,
    usage: {
      audioBytes: input.audioBuffer.byteLength,
    },
  };
}
