import { describe, expect, it } from 'vitest';
import { loadSarvamConfig, sanitizeProviderError, SarvamApiError, sarvamFetchJson } from '../server/sarvam/client';
import { buildSyntheticReceiptPdfBuffer, runBoundedSarvamConnectivitySuite } from '../server/sarvam/connectivity';
import { extractDocumentWithSarvam } from '../server/sarvam/document';
import { classifyGrievanceWithSarvam, validateGrievanceClassification } from '../server/sarvam/llm';
import { transcribeSarvamSpeech } from '../server/sarvam/stt';
import { translateWithSarvam } from '../server/sarvam/translate';
import { synthesizeSarvamSpeech } from '../server/sarvam/tts';
import type { SarvamConfig } from '../server/sarvam/types';

const MOCK_CONFIG: SarvamConfig = {
  apiKey: 'sk_test_mock_key_never_logged_12345',
  baseUrl: 'https://api.sarvam.ai',
  baseUrlHost: 'api.sarvam.ai',
  configured: true,
};

function jsonResponse(body: unknown, status = 200, headers?: Record<string, string>): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json', ...(headers || {}) },
  });
}

describe('Sarvam AI Modular Server Integration Layer (Unit & Contract Tests)', () => {
  it('validates HTTPS base URL and redacts provider keys from error messages', () => {
    const cfg = loadSarvamConfig({
      SARVAM_API_KEY: 'sk_live_test_1234567890',
      SARVAM_API_BASE_URL: 'http://insecure.example.com',
    });
    expect(cfg.configured).toBe(true);
    // Rejects non-HTTPS URLs and falls back to official HTTPS origin
    expect(cfg.baseUrl).toBe('https://api.sarvam.ai');

    const safe = sanitizeProviderError('Auth failed for key sk_live_abcd12345678 and user test@example.com');
    expect(safe).not.toContain('sk_live_abcd12345678');
    expect(safe).not.toContain('test@example.com');
    expect(safe).toContain('[REDACTED_KEY]');
  });

  it('fails fast with SARVAM_NOT_CONFIGURED when API key is missing', async () => {
    const unconfigured: SarvamConfig = {
      apiKey: '',
      baseUrl: 'https://api.sarvam.ai',
      baseUrlHost: 'api.sarvam.ai',
      configured: false,
    };

    await expect(
      sarvamFetchJson({
        method: 'POST',
        endpoint: '/translate',
        model: 'mayura:v1',
        config: unconfigured,
      })
    ).rejects.toMatchObject({
      detail: { code: 'SARVAM_NOT_CONFIGURED', retryable: false },
    });
  });

  it('retries once on 429 rate-limit response and succeeds on second attempt', async () => {
    let attempts = 0;
    const mockFetch: typeof fetch = async () => {
      attempts += 1;
      if (attempts === 1) {
        return jsonResponse({ detail: 'Rate limit exceeded' }, 429, { 'retry-after': '0' });
      }
      return jsonResponse({
        request_id: 'req_tr_1',
        translated_text: 'வணக்கம்',
        source_language_code: 'en-IN',
      });
    };

    const res = await translateWithSarvam(
      {
        input: 'Hello',
        sourceLanguageCode: 'en-IN',
        targetLanguageCode: 'ta-IN',
      },
      { fetchImpl: mockFetch, config: MOCK_CONFIG }
    );
    expect(attempts).toBe(2);
    expect(res.httpStatus).toBe(200);
    expect(res.translatedText).toBe('வணக்கம்');
  });

  it('validates TTS, STT, LLM JSON classification, and Document AI polling cleanly', async () => {
    const fakeWav = Buffer.from('RIFF\x24\x00\x00\x00WAVEfmt synthetic_audio_bytes').toString('base64');

    const mockFetch: typeof fetch = async (input) => {
      const url = String(input);
      if (url.endsWith('/text-to-speech')) {
        return jsonResponse({ request_id: 'tts_1', audios: [fakeWav] });
      }
      if (url.endsWith('/speech-to-text')) {
        return jsonResponse({
          request_id: 'stt_1',
          transcript: 'Synthetic refund test',
          language_code: 'en-IN',
          language_probability: 0.99,
        });
      }
      if (url.endsWith('/v2/chat/completions')) {
        return jsonResponse({
          id: 'chat_1',
          model: 'sarvam-105b',
          choices: [
            {
              message: {
                content: JSON.stringify({
                  category: 'Delayed Refund',
                  merchant: 'Synthetic Rail Express',
                  disputedAmountInr: 2400,
                  urgency: 'high',
                  recommendedAuthority: 'Railways Nodal Grievance Officer',
                  missingInformation: ['UTR number'],
                  summary: 'Failed UPI payment not refunded after 12 days.',
                }),
              },
            },
          ],
          usage: { prompt_tokens: 120, completion_tokens: 64, total_tokens: 184 },
        });
      }
      if (url.endsWith('/translate')) {
        return jsonResponse({
          request_id: 'tr_1',
          translated_text: 'ஐந்து நாட்களில் பணத்தைத் திருப்பித் தரவும்.',
          source_language_code: 'en-IN',
        });
      }
      if (url.endsWith('/doc-ai/v1/job/parse')) {
        return jsonResponse({ job_id: 'job_syn_1', status: 'pending' });
      }
      if (url.endsWith('/doc-ai/v1/job/job_syn_1/status')) {
        return jsonResponse({ job_id: 'job_syn_1', status: 'completed', total_pages: 1 });
      }
      if (url.endsWith('/doc-ai/v1/job/job_syn_1/results')) {
        return jsonResponse({ markdown: 'SYNTHETIC TEST RECEIPT - INR 1250.00' });
      }
      return jsonResponse({ detail: 'Not found' }, 404);
    };

    // Individual service calls
    const tts = await synthesizeSarvamSpeech(
      { text: 'Test refund', languageCode: 'en-IN' },
      { fetchImpl: mockFetch, config: MOCK_CONFIG }
    );
    expect(tts.audioByteLength).toBeGreaterThan(10);

    const stt = await transcribeSarvamSpeech(
      {
        audioBuffer: Buffer.from(tts.audioBase64, 'base64'),
        mimeType: 'audio/wav',
        fileName: 'test.wav',
        languageCode: 'en-IN',
      },
      { fetchImpl: mockFetch, config: MOCK_CONFIG }
    );
    expect(stt.transcript).toBe('Synthetic refund test');

    const llm = await classifyGrievanceWithSarvam(
      { text: 'Refund of 2400 pending for 12 days' },
      { fetchImpl: mockFetch, config: MOCK_CONFIG }
    );
    expect(llm.classification.category).toBe('Delayed Refund');
    expect(llm.usage.totalTokens).toBe(184);

    const pdf = buildSyntheticReceiptPdfBuffer();
    expect(pdf.subarray(0, 5).toString('utf8')).toBe('%PDF-');
    const docRes = await extractDocumentWithSarvam(
      {
        fileBuffer: pdf,
        fileName: 'receipt.pdf',
        mimeType: 'application/pdf',
      },
      { fetchImpl: mockFetch, config: MOCK_CONFIG, maxPollAttempts: 3, pollIntervalMs: 0 }
    );
    expect(docRes.jobState).toBe('completed');
    expect(docRes.extractedLength).toBeGreaterThan(10);

    // Full synthetic connectivity suite
    const report = await runBoundedSarvamConnectivitySuite({
      fetchImpl: mockFetch,
      config: MOCK_CONFIG,
    });
    expect(report.syntheticOnly).toBe(true);
    expect(report.overallStatus).toBe('feature_tested');
    expect(report.probes.length).toBe(9);
  });

  it('rejects malformed non-JSON LLM responses with SARVAM_SCHEMA_VALIDATION_FAILED', async () => {
    const badFetch: typeof fetch = async () =>
      jsonResponse({
        id: 'chat_bad',
        model: 'sarvam-105b',
        choices: [{ message: { content: 'This is plain prose with no JSON.' } }],
      });

    await expect(
      classifyGrievanceWithSarvam(
        { text: 'My order was charged twice.' },
        { fetchImpl: badFetch, config: MOCK_CONFIG }
      )
    ).rejects.toBeInstanceOf(SarvamApiError);

    const validated = validateGrievanceClassification({
      category: 'InvalidCategory',
      merchant: '',
      disputedAmountInr: -10,
      urgency: 'extreme',
    });
    expect(validated.category).toBe('Consumer Dispute');
    expect(validated.disputedAmountInr).toBeNull();
    expect(validated.urgency).toBe('medium');
  });
});
