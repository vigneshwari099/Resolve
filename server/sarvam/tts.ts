import { SarvamApiError, sarvamFetchJson } from './client.ts';
import {
  SUPPORTED_SARVAM_LOCALES,
  type SarvamConfig,
  type SarvamTTSInput,
  type SarvamTTSResult,
} from './types.ts';

export const DEFAULT_TTS_MODEL = 'bulbul:v3';
export const FALLBACK_TTS_MODELS = ['bulbul:v3', 'bulbul:v2'] as const;
const TTS_ENDPOINT = '/text-to-speech';
const MAX_TTS_CHARS = 2500;

interface RawSarvamTTSResponse {
  request_id?: string;
  audios?: string[];
}

export async function synthesizeSarvamSpeech(
  input: SarvamTTSInput,
  deps?: { fetchImpl?: typeof fetch; config?: SarvamConfig }
): Promise<SarvamTTSResult> {
  const text = (input.text || '').trim();
  if (!text || text.length > MAX_TTS_CHARS) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: TTS_ENDPOINT,
      model: input.model || DEFAULT_TTS_MODEL,
      latencyMs: 0,
      safeMessage: `TTS text must be between 1 and ${MAX_TTS_CHARS} characters.`,
    });
  }

  if (!SUPPORTED_SARVAM_LOCALES.includes(input.languageCode)) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: TTS_ENDPOINT,
      model: input.model || DEFAULT_TTS_MODEL,
      latencyMs: 0,
      safeMessage: `Unsupported language_code. Supported: ${SUPPORTED_SARVAM_LOCALES.join(', ')}.`,
    });
  }

  const model = input.model || DEFAULT_TTS_MODEL;
  const speaker = input.speaker || (model === 'bulbul:v3' ? 'priya' : 'anushka');
  const sampleRate = input.sampleRate || 22050;

  // Sarvam REST /text-to-speech accepts `text` + `target_language_code` (and `inputs` array in v2).
  // Try official v3 payload first; if 422 indicates legacy `inputs`/`target_language_code` schema, adapt cleanly.
  const primaryBody =
    model === 'bulbul:v3'
      ? {
          text,
          target_language_code: input.languageCode,
          model,
          speaker,
          speech_sample_rate: sampleRate,
        }
      : {
          inputs: [text],
          target_language_code: input.languageCode,
          model,
          speaker,
          speech_sample_rate: sampleRate,
        };

  let res;
  try {
    res = await sarvamFetchJson<RawSarvamTTSResponse>({
      method: 'POST',
      endpoint: TTS_ENDPOINT,
      model,
      contentType: 'application/json',
      body: JSON.stringify(primaryBody),
      timeoutMs: 18_000,
      fetchImpl: deps?.fetchImpl,
      config: deps?.config,
    });
  } catch (err) {
    if (
      err instanceof SarvamApiError &&
      err.detail.httpStatus === 422 &&
      model === 'bulbul:v3'
    ) {
      // Retry once with `language_code` field name per docs.sarvam.ai v3 variant
      res = await sarvamFetchJson<RawSarvamTTSResponse>({
        method: 'POST',
        endpoint: TTS_ENDPOINT,
        model,
        contentType: 'application/json',
        body: JSON.stringify({
          text,
          language_code: input.languageCode,
          model,
          speaker,
          speech_sample_rate: sampleRate,
        }),
        timeoutMs: 18_000,
        fetchImpl: deps?.fetchImpl,
        config: deps?.config,
      });
    } else {
      throw err;
    }
  }

  const audioBase64 = Array.isArray(res.data?.audios) ? res.data.audios[0] : '';
  if (typeof audioBase64 !== 'string' || audioBase64.length < 16) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_RESPONSE',
      httpStatus: res.httpStatus,
      retryable: false,
      endpoint: TTS_ENDPOINT,
      model,
      latencyMs: res.latencyMs,
      safeMessage: 'Sarvam TTS returned an empty or malformed audios payload.',
    });
  }

  const audioByteLength = Buffer.from(audioBase64, 'base64').byteLength;

  return {
    requestId: res.requestId,
    model,
    endpoint: TTS_ENDPOINT,
    languageCode: input.languageCode,
    audioBase64,
    audioByteLength,
    httpStatus: res.httpStatus,
    latencyMs: res.latencyMs,
    usage: {
      inputCharacters: text.length,
      audioBytes: audioByteLength,
    },
  };
}
