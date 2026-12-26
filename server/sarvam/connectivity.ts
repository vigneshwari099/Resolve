import crypto from 'crypto';
import { loadSarvamConfig, SarvamApiError } from './client.ts';
import { extractDocumentWithSarvam, DEFAULT_DOCUMENT_MODEL } from './document.ts';
import { classifyGrievanceWithSarvam, DEFAULT_LLM_MODEL } from './llm.ts';
import { transcribeSarvamSpeech, DEFAULT_STT_MODEL } from './stt.ts';
import { translateWithSarvam, DEFAULT_TRANSLATE_MODEL } from './translate.ts';
import { synthesizeSarvamSpeech, DEFAULT_TTS_MODEL } from './tts.ts';
import {
  SUPPORTED_SARVAM_LOCALES,
  type SarvamCapabilityStatus,
  type SarvamCapabilitySummary,
  type SarvamConfig,
  type SarvamConnectivityReport,
  type SarvamLocaleCode,
  type SarvamProbeItem,
} from './types.ts';

/**
 * Generates a minimal, standards-compliant synthetic PDF receipt in memory
 * containing strictly synthetic test data (zero real user information).
 */
export function buildSyntheticReceiptPdfBuffer(): Buffer {
  const textLines = [
    'SYNTHETIC TEST RECEIPT - RESOLVE AI',
    'Merchant: Synthetic Cloud Rail Co',
    'Invoice ID: SYN-2026-0001',
    'Date: 24 Dec 2026',
    'Amount: INR 1250.00',
    'Status: Synthetic Refund Pending',
  ];

  const streamBody = [
    'BT',
    '/F1 12 Tf',
    '50 750 Td',
    '18 TL',
    ...textLines.map((line, i) => (i === 0 ? `(${line}) Tj` : `T* (${line}) Tj`)),
    'ET',
  ].join('\n');

  const objects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    '3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n',
    `4 0 obj\n<< /Length ${Buffer.byteLength(streamBody, 'utf8')} >>\nstream\n${streamBody}\nendstream\nendobj\n`,
    '5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n',
  ];

  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [0];
  for (const obj of objects) {
    offsets.push(Buffer.byteLength(pdf, 'utf8'));
    pdf += obj;
  }

  const xrefOffset = Buffer.byteLength(pdf, 'utf8');
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (let i = 1; i < offsets.length; i += 1) {
    pdf += `${String(offsets[i]).padStart(10, '0')} 00000 n \n`;
  }
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  return Buffer.from(pdf, 'utf8');
}

function classifyErrorStatus(err: SarvamApiError): SarvamCapabilityStatus {
  if (err.detail.code === 'SARVAM_NOT_CONFIGURED' || err.detail.code === 'SARVAM_AUTH_ERROR') {
    return 'integration_blocked';
  }
  if (err.detail.httpStatus === 404 || err.detail.code === 'SARVAM_ENDPOINT_OR_MODEL_NOT_FOUND') {
    return 'feature_unavailable';
  }
  return 'feature_unavailable';
}

function summarizeCapability(
  capability: SarvamCapabilitySummary['capability'],
  label: string,
  defaultModel: string,
  defaultEndpoint: string,
  supportedLanguages: string[],
  probes: SarvamProbeItem[],
  configured: boolean
): SarvamCapabilitySummary {
  const relevant = probes.filter((p) => p.capability === capability);
  if (relevant.length === 0) {
    return {
      capability,
      label,
      status: configured ? 'credentials_configured' : 'integration_blocked',
      model: defaultModel,
      endpoint: defaultEndpoint,
      supportedLanguages,
      lastTestedAt: null,
      avgLatencyMs: null,
      usage: null,
      errorMessage: configured ? null : 'SARVAM_API_KEY is not configured.',
    };
  }

  const passed = relevant.filter((p) => p.status === 'feature_tested');
  const blocked = relevant.filter((p) => p.status === 'integration_blocked');
  const latencies = relevant
    .map((p) => p.latencyMs)
    .filter((n): n is number => typeof n === 'number' && n >= 0);

  const status: SarvamCapabilityStatus =
    passed.length === relevant.length
      ? 'feature_tested'
      : passed.length > 0
        ? 'api_connected'
        : blocked.length > 0
          ? 'integration_blocked'
          : 'feature_unavailable';

  const firstFailure = relevant.find((p) => p.errorMessage);
  const firstUsage = relevant.find((p) => p.usage)?.usage || null;

  return {
    capability,
    label,
    status,
    model: relevant[0].model,
    endpoint: relevant[0].endpoint,
    supportedLanguages,
    lastTestedAt: relevant[relevant.length - 1].testedAt,
    avgLatencyMs:
      latencies.length > 0
        ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length)
        : null,
    usage: firstUsage,
    errorMessage: firstFailure ? firstFailure.errorMessage : null,
  };
}

const SYNTHETIC_TTS_PHRASES: Record<SarvamLocaleCode, string> = {
  'en-IN': 'Synthetic test. My refund of one thousand rupees is delayed.',
  'ta-IN': 'சோதனை செய்தி. எனது ஆயிரம் ரூபாய் பணம் இன்னும் திரும்ப வரவில்லை.',
  'hi-IN': 'परीक्षण संदेश। मेरा एक हजार रुपये का रिफंड अभी तक नहीं आया है।',
  'te-IN': 'పరీక్ష సందేశం. నా వెయ్యి రూపాయల రీఫండ్ ఇంకా రాలేదు.',
  'kn-IN': 'ಪರೀಕ್ಷಾ ಸಂದೇಶ. ನನ್ನ ಒಂದು ಸಾವಿರ ರೂಪಾಯಿ ಮರುಪಾವತಿ ಇನ್ನೂ ಬಂದಿಲ್ಲ.',
  'ml-IN': 'പരീക്ഷണ സന്ദേശം. എന്റെ ആയിരം രൂപയുടെ റീഫണ്ട് ഇതുവരെ ലഭിച്ചിട്ടില്ല.',
  'bn-IN': 'পরীক্ষামূলক বার্তা। আমার এক হাজার টাকার রিফান্ড এখনো আসেনি।',
  'mr-IN': 'चाचणी संदेश. माझा एक हजार रुपयांचा रिफंड अजून आलेला नाही.',
  'gu-IN': 'પરીક્ષણ સંદેશ. મારું એક હજાર રૂપિયાનું રિફંડ હજુ સુધી આવ્યું નથી.',
  'pa-IN': 'ਟੈਸਟ ਸੁਨੇਹਾ। ਮੇਰਾ ਇੱਕ ਹਜ਼ਾਰ ਰੁਪਏ ਦਾ ਰਿਫੰਡ ਅਜੇ ਤੱਕ ਨਹੀਂ ਆਇਆ।',
  'od-IN': 'ପରୀକ୍ଷା ବାର୍ତ୍ତା। ମୋର ଏକ ହଜାର ଟଙ୍କାର ରିଫଣ୍ଡ ଏପର୍ଯ୍ୟନ୍ତ ଆସିନାହିଁ।',
};

/**
 * Runs a strictly bounded, low-cost synthetic connectivity suite against live Sarvam APIs:
 * - TTS (EN, TA, HI) -> feeds the generated synthetic WAV audio directly into STT (EN, TA, HI)
 * - LLM structured grievance classification (1 call)
 * - Translation EN -> TA (1 call)
 * - Document AI parse on a tiny programmatically-generated synthetic PDF receipt (1 job)
 *
 * Uses zero real user data and never fabricates successful outcomes.
 */
export async function runBoundedSarvamConnectivitySuite(deps?: {
  fetchImpl?: typeof fetch;
  config?: SarvamConfig;
}): Promise<SarvamConnectivityReport> {
  const config = deps?.config || loadSarvamConfig();
  const runId = `probe_${crypto.randomBytes(4).toString('hex')}`;
  const testedAt = new Date().toISOString();
  const probes: SarvamProbeItem[] = [];
  const generatedAudioByLocale: Partial<Record<SarvamLocaleCode, Buffer>> = {};

  if (!config.configured) {
    return buildUnconfiguredReport(config, runId, testedAt);
  }

  // 1. TTS probes (EN, TA, HI)
  for (const locale of ['en-IN', 'ta-IN', 'hi-IN'] as const) {
    try {
      const tts = await synthesizeSarvamSpeech(
        {
          text: SYNTHETIC_TTS_PHRASES[locale],
          languageCode: locale,
        },
        { fetchImpl: deps?.fetchImpl, config }
      );
      generatedAudioByLocale[locale] = Buffer.from(tts.audioBase64, 'base64');
      probes.push({
        id: `tts-${locale}`,
        capability: 'tts',
        label: `Text-to-Speech (${locale})`,
        locale,
        status: 'feature_tested',
        model: tts.model,
        endpoint: tts.endpoint,
        httpStatus: tts.httpStatus,
        latencyMs: tts.latencyMs,
        usage: tts.usage,
        sanitizedPreview: `Generated ${tts.audioByteLength} bytes WAV audio`,
        errorCode: null,
        errorMessage: null,
        testedAt: new Date().toISOString(),
      });
    } catch (err) {
      const apiErr =
        err instanceof SarvamApiError
          ? err
          : new SarvamApiError({
              code: 'SARVAM_UNEXPECTED_ERROR',
              httpStatus: null,
              retryable: false,
              endpoint: '/text-to-speech',
              model: DEFAULT_TTS_MODEL,
              latencyMs: 0,
              safeMessage: err instanceof Error ? err.message : 'TTS probe failed',
            });
      probes.push({
        id: `tts-${locale}`,
        capability: 'tts',
        label: `Text-to-Speech (${locale})`,
        locale,
        status: classifyErrorStatus(apiErr),
        model: apiErr.detail.model,
        endpoint: apiErr.detail.endpoint,
        httpStatus: apiErr.detail.httpStatus,
        latencyMs: apiErr.detail.latencyMs,
        usage: null,
        sanitizedPreview: null,
        errorCode: apiErr.detail.code,
        errorMessage: apiErr.detail.safeMessage,
        testedAt: new Date().toISOString(),
      });
    }
  }

  // 2. STT probes (EN, TA, HI) using synthetic audio returned by TTS
  for (const locale of ['en-IN', 'ta-IN', 'hi-IN'] as const) {
    const audioBuf = generatedAudioByLocale[locale];
    if (!audioBuf || audioBuf.byteLength === 0) {
      probes.push({
        id: `stt-${locale}`,
        capability: 'stt',
        label: `Speech-to-Text (${locale})`,
        locale,
        status: 'feature_unavailable',
        model: DEFAULT_STT_MODEL,
        endpoint: '/speech-to-text',
        httpStatus: null,
        latencyMs: null,
        usage: null,
        sanitizedPreview: null,
        errorCode: 'SYNTHETIC_AUDIO_UNAVAILABLE',
        errorMessage: 'Skipped STT probe because synthetic TTS audio was not generated for this locale.',
        testedAt: new Date().toISOString(),
      });
      continue;
    }

    try {
      const stt = await transcribeSarvamSpeech(
        {
          audioBuffer: audioBuf,
          mimeType: 'audio/wav',
          fileName: `synthetic_${locale}.wav`,
          languageCode: locale,
          mode: 'transcribe',
        },
        { fetchImpl: deps?.fetchImpl, config }
      );
      probes.push({
        id: `stt-${locale}`,
        capability: 'stt',
        label: `Speech-to-Text (${locale})`,
        locale,
        status: 'feature_tested',
        model: stt.model,
        endpoint: stt.endpoint,
        httpStatus: stt.httpStatus,
        latencyMs: stt.latencyMs,
        usage: stt.usage,
        sanitizedPreview: `Transcript (${stt.transcript.length} chars): "${stt.transcript.slice(0, 90)}"`,
        errorCode: null,
        errorMessage: null,
        testedAt: new Date().toISOString(),
      });
    } catch (err) {
      const apiErr =
        err instanceof SarvamApiError
          ? err
          : new SarvamApiError({
              code: 'SARVAM_UNEXPECTED_ERROR',
              httpStatus: null,
              retryable: false,
              endpoint: '/speech-to-text',
              model: DEFAULT_STT_MODEL,
              latencyMs: 0,
              safeMessage: err instanceof Error ? err.message : 'STT probe failed',
            });
      probes.push({
        id: `stt-${locale}`,
        capability: 'stt',
        label: `Speech-to-Text (${locale})`,
        locale,
        status: classifyErrorStatus(apiErr),
        model: apiErr.detail.model,
        endpoint: apiErr.detail.endpoint,
        httpStatus: apiErr.detail.httpStatus,
        latencyMs: apiErr.detail.latencyMs,
        usage: null,
        sanitizedPreview: null,
        errorCode: apiErr.detail.code,
        errorMessage: apiErr.detail.safeMessage,
        testedAt: new Date().toISOString(),
      });
    }
  }

  // 3. LLM structured grievance classification probe (1 synthetic call)
  try {
    const llm = await classifyGrievanceWithSarvam(
      {
        text: 'Synthetic test case: I paid INR 2400 via UPI to Synthetic Rail Express 12 days ago. The booking failed immediately, money was debited, and no refund has arrived.',
        languageCode: 'en-IN',
      },
      { fetchImpl: deps?.fetchImpl, config }
    );
    probes.push({
      id: 'llm-classify-en',
      capability: 'llm',
      label: 'Structured Grievance Classification (JSON)',
      locale: 'en-IN',
      status: 'feature_tested',
      model: llm.model,
      endpoint: llm.endpoint,
      httpStatus: llm.httpStatus,
      latencyMs: llm.latencyMs,
      usage: llm.usage,
      sanitizedPreview: `category=${llm.classification.category}, merchant=${llm.classification.merchant}, amount=${llm.classification.disputedAmountInr ?? 'null'}, urgency=${llm.classification.urgency}`,
      errorCode: null,
      errorMessage: null,
      testedAt: new Date().toISOString(),
    });
  } catch (err) {
    const apiErr =
      err instanceof SarvamApiError
        ? err
        : new SarvamApiError({
            code: 'SARVAM_UNEXPECTED_ERROR',
            httpStatus: null,
            retryable: false,
            endpoint: '/v2/chat/completions',
            model: DEFAULT_LLM_MODEL,
            latencyMs: 0,
            safeMessage: err instanceof Error ? err.message : 'LLM probe failed',
          });
    probes.push({
      id: 'llm-classify-en',
      capability: 'llm',
      label: 'Structured Grievance Classification (JSON)',
      locale: 'en-IN',
      status: classifyErrorStatus(apiErr),
      model: apiErr.detail.model,
      endpoint: apiErr.detail.endpoint,
      httpStatus: apiErr.detail.httpStatus,
      latencyMs: apiErr.detail.latencyMs,
      usage: null,
      sanitizedPreview: null,
      errorCode: apiErr.detail.code,
      errorMessage: apiErr.detail.safeMessage,
      testedAt: new Date().toISOString(),
    });
  }

  // 4. Translation probe (EN -> TA, 1 synthetic call)
  try {
    const tr = await translateWithSarvam(
      {
        input: 'Please process my pending refund within five working days.',
        sourceLanguageCode: 'en-IN',
        targetLanguageCode: 'ta-IN',
      },
      { fetchImpl: deps?.fetchImpl, config }
    );
    probes.push({
      id: 'translate-en-ta',
      capability: 'translate',
      label: 'Translation (en-IN -> ta-IN)',
      locale: 'en-IN -> ta-IN',
      status: 'feature_tested',
      model: tr.model,
      endpoint: tr.endpoint,
      httpStatus: tr.httpStatus,
      latencyMs: tr.latencyMs,
      usage: tr.usage,
      sanitizedPreview: `Translated (${tr.translatedText.length} chars): "${tr.translatedText.slice(0, 90)}"`,
      errorCode: null,
      errorMessage: null,
      testedAt: new Date().toISOString(),
    });
  } catch (err) {
    const apiErr =
      err instanceof SarvamApiError
        ? err
        : new SarvamApiError({
            code: 'SARVAM_UNEXPECTED_ERROR',
            httpStatus: null,
            retryable: false,
            endpoint: '/translate',
            model: DEFAULT_TRANSLATE_MODEL,
            latencyMs: 0,
            safeMessage: err instanceof Error ? err.message : 'Translate probe failed',
          });
    probes.push({
      id: 'translate-en-ta',
      capability: 'translate',
      label: 'Translation (en-IN -> ta-IN)',
      locale: 'en-IN -> ta-IN',
      status: classifyErrorStatus(apiErr),
      model: apiErr.detail.model,
      endpoint: apiErr.detail.endpoint,
      httpStatus: apiErr.detail.httpStatus,
      latencyMs: apiErr.detail.latencyMs,
      usage: null,
      sanitizedPreview: null,
      errorCode: apiErr.detail.code,
      errorMessage: apiErr.detail.safeMessage,
      testedAt: new Date().toISOString(),
    });
  }

  // 5. Document AI probe (synthetic single-page PDF receipt)
  try {
    const pdfBuf = buildSyntheticReceiptPdfBuffer();
    const docRes = await extractDocumentWithSarvam(
      {
        fileBuffer: pdfBuf,
        fileName: 'synthetic_receipt_test.pdf',
        mimeType: 'application/pdf',
        languageCode: 'en-IN',
        outputFormat: 'md',
      },
      { fetchImpl: deps?.fetchImpl, config, maxPollAttempts: 8, pollIntervalMs: 1200 }
    );
    const completed =
      docRes.jobState === 'completed' || docRes.jobState === 'partially_completed';
    probes.push({
      id: 'document-parse-pdf',
      capability: 'document',
      label: 'Document Intelligence (Synthetic PDF Receipt)',
      locale: 'en-IN',
      status: completed ? 'feature_tested' : 'api_connected',
      model: docRes.model,
      endpoint: docRes.endpoint,
      httpStatus: docRes.httpStatus,
      latencyMs: docRes.latencyMs,
      usage: docRes.usage,
      sanitizedPreview: `jobState=${docRes.jobState}, polls=${docRes.pollAttempts}, extractedChars=${docRes.extractedLength}`,
      errorCode: completed ? null : 'SARVAM_DOCUMENT_POLL_PENDING',
      errorMessage: completed
        ? null
        : `Job accepted (state=${docRes.jobState}) but did not complete within bounded poll window.`,
      testedAt: new Date().toISOString(),
    });
  } catch (err) {
    const apiErr =
      err instanceof SarvamApiError
        ? err
        : new SarvamApiError({
            code: 'SARVAM_UNEXPECTED_ERROR',
            httpStatus: null,
            retryable: false,
            endpoint: '/doc-ai/v1/job/parse',
            model: DEFAULT_DOCUMENT_MODEL,
            latencyMs: 0,
            safeMessage: err instanceof Error ? err.message : 'Document AI probe failed',
          });
    probes.push({
      id: 'document-parse-pdf',
      capability: 'document',
      label: 'Document Intelligence (Synthetic PDF Receipt)',
      locale: 'en-IN',
      status: classifyErrorStatus(apiErr),
      model: apiErr.detail.model,
      endpoint: apiErr.detail.endpoint,
      httpStatus: apiErr.detail.httpStatus,
      latencyMs: apiErr.detail.latencyMs,
      usage: null,
      sanitizedPreview: null,
      errorCode: apiErr.detail.code,
      errorMessage: apiErr.detail.safeMessage,
      testedAt: new Date().toISOString(),
    });
  }

  const allSupportedLocales = [...SUPPORTED_SARVAM_LOCALES];
  const capabilities = {
    tts: summarizeCapability(
      'tts',
      'Text-to-Speech (TTS)',
      DEFAULT_TTS_MODEL,
      '/text-to-speech',
      allSupportedLocales,
      probes,
      true
    ),
    stt: summarizeCapability(
      'stt',
      'Speech-to-Text (STT)',
      DEFAULT_STT_MODEL,
      '/speech-to-text',
      allSupportedLocales,
      probes,
      true
    ),
    llm: summarizeCapability(
      'llm',
      'LLM Reasoning & Classification',
      DEFAULT_LLM_MODEL,
      '/v2/chat/completions',
      allSupportedLocales,
      probes,
      true
    ),
    translate: summarizeCapability(
      'translate',
      'Multilingual Translation',
      DEFAULT_TRANSLATE_MODEL,
      '/translate',
      allSupportedLocales,
      probes,
      true
    ),
    document: summarizeCapability(
      'document',
      'Document Intelligence',
      DEFAULT_DOCUMENT_MODEL,
      '/doc-ai/v1/job/parse',
      allSupportedLocales,
      probes,
      true
    ),
  };

  const statuses = Object.values(capabilities).map((c) => c.status);
  const overallStatus: SarvamCapabilityStatus = statuses.every((s) => s === 'feature_tested')
    ? 'feature_tested'
    : statuses.some((s) => s === 'feature_tested' || s === 'api_connected')
      ? 'api_connected'
      : statuses.some((s) => s === 'integration_blocked')
        ? 'integration_blocked'
        : 'feature_unavailable';

  return {
    runId,
    testedAt,
    syntheticOnly: true,
    configured: true,
    baseUrlHost: config.baseUrlHost,
    overallStatus,
    capabilities,
    probes,
  };
}

function buildUnconfiguredReport(
  config: SarvamConfig,
  runId: string,
  testedAt: string
): SarvamConnectivityReport {
  const allSupportedLocales = [...SUPPORTED_SARVAM_LOCALES];
  return {
    runId,
    testedAt,
    syntheticOnly: true,
    configured: false,
    baseUrlHost: config.baseUrlHost,
    overallStatus: 'integration_blocked',
    capabilities: {
      tts: summarizeCapability('tts', 'Text-to-Speech (TTS)', DEFAULT_TTS_MODEL, '/text-to-speech', allSupportedLocales, [], false),
      stt: summarizeCapability('stt', 'Speech-to-Text (STT)', DEFAULT_STT_MODEL, '/speech-to-text', allSupportedLocales, [], false),
      llm: summarizeCapability('llm', 'LLM Reasoning & Classification', DEFAULT_LLM_MODEL, '/v2/chat/completions', allSupportedLocales, [], false),
      translate: summarizeCapability('translate', 'Multilingual Translation', DEFAULT_TRANSLATE_MODEL, '/translate', allSupportedLocales, [], false),
      document: summarizeCapability('document', 'Document Intelligence', DEFAULT_DOCUMENT_MODEL, '/doc-ai/v1/job/parse', allSupportedLocales, [], false),
    },
    probes: [],
  };
}
