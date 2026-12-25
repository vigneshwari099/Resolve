import { SarvamApiError, sarvamFetchJson } from './client.ts';
import type {
  GrievanceClassificationOutput,
  SarvamConfig,
  SarvamLLMClassifyInput,
  SarvamLLMClassifyResult,
} from './types.ts';

export const DEFAULT_LLM_MODEL = 'sarvam-105b';
const PRIMARY_CHAT_ENDPOINT = '/v2/chat/completions';
const FALLBACK_CHAT_ENDPOINT = '/v1/chat/completions';
const MAX_INPUT_CHARS = 4000;

const ALLOWED_CATEGORIES = [
  'Failed Payment',
  'Delayed Refund',
  'Incorrect Billing',
  'Consumer Dispute',
] as const;

const ALLOWED_URGENCIES = ['low', 'medium', 'high'] as const;

interface RawChatCompletionResponse {
  id?: string;
  model?: string;
  choices?: Array<{
    message?: {
      content?: string | null;
      reasoning_content?: string | null;
    };
  }>;
  usage?: {
    prompt_tokens?: number;
    completion_tokens?: number;
    total_tokens?: number;
  };
}

function extractJsonObject(rawContent: string): Record<string, unknown> {
  const trimmed = rawContent.trim();
  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;
  const firstBrace = candidate.indexOf('{');
  const lastBrace = candidate.lastIndexOf('}');
  if (firstBrace === -1 || lastBrace === -1 || lastBrace <= firstBrace) {
    throw new Error('Model response did not contain a valid JSON object.');
  }
  const parsed = JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Parsed JSON is not an object.');
  }
  return parsed as Record<string, unknown>;
}

export function validateGrievanceClassification(
  raw: Record<string, unknown>
): GrievanceClassificationOutput {
  const category = ALLOWED_CATEGORIES.includes(
    raw.category as (typeof ALLOWED_CATEGORIES)[number]
  )
    ? (raw.category as GrievanceClassificationOutput['category'])
    : 'Consumer Dispute';

  const merchant =
    typeof raw.merchant === 'string' && raw.merchant.trim().length > 0
      ? raw.merchant.trim().slice(0, 160)
      : 'Unspecified Merchant';

  const rawAmount = raw.disputedAmountInr;
  const disputedAmountInr =
    typeof rawAmount === 'number' && Number.isFinite(rawAmount) && rawAmount >= 0
      ? Math.round(rawAmount * 100) / 100
      : null;

  const urgency = ALLOWED_URGENCIES.includes(
    raw.urgency as (typeof ALLOWED_URGENCIES)[number]
  )
    ? (raw.urgency as GrievanceClassificationOutput['urgency'])
    : 'medium';

  const recommendedAuthority =
    typeof raw.recommendedAuthority === 'string' && raw.recommendedAuthority.trim().length > 0
      ? raw.recommendedAuthority.trim().slice(0, 240)
      : 'Merchant Grievance Officer';

  const missingInformation = Array.isArray(raw.missingInformation)
    ? raw.missingInformation
        .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
        .map((x) => x.trim().slice(0, 180))
        .slice(0, 6)
    : [];

  const summary =
    typeof raw.summary === 'string' && raw.summary.trim().length > 0
      ? raw.summary.trim().slice(0, 600)
      : 'Consumer grievance classified for structured review.';

  return {
    category,
    merchant,
    disputedAmountInr,
    urgency,
    recommendedAuthority,
    missingInformation,
    summary,
  };
}

export async function classifyGrievanceWithSarvam(
  input: SarvamLLMClassifyInput,
  deps?: { fetchImpl?: typeof fetch; config?: SarvamConfig }
): Promise<SarvamLLMClassifyResult> {
  const text = (input.text || '').trim();
  const model = input.model || DEFAULT_LLM_MODEL;

  if (!text || text.length > MAX_INPUT_CHARS) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_INPUT',
      httpStatus: 400,
      retryable: false,
      endpoint: PRIMARY_CHAT_ENDPOINT,
      model,
      latencyMs: 0,
      safeMessage: `Classification input must be between 1 and ${MAX_INPUT_CHARS} characters.`,
    });
  }

  const requestBody = JSON.stringify({
    model,
    temperature: 0.1,
    max_tokens: 450,
    response_format: { type: 'json_object' },
    messages: [
      {
        role: 'system',
        content:
          'You are a consumer grievance classifier for India. Return strictly a single JSON object with keys: category ("Failed Payment" | "Delayed Refund" | "Incorrect Billing" | "Consumer Dispute"), merchant (string), disputedAmountInr (number or null), urgency ("low" | "medium" | "high"), recommendedAuthority (string), missingInformation (array of short strings), summary (short neutral string). Output valid JSON only.',
      },
      {
        role: 'user',
        content: text,
      },
    ],
  });

  let endpoint = PRIMARY_CHAT_ENDPOINT;
  let res;
  try {
    res = await sarvamFetchJson<RawChatCompletionResponse>({
      method: 'POST',
      endpoint,
      model,
      contentType: 'application/json',
      body: requestBody,
      timeoutMs: 22_000,
      fetchImpl: deps?.fetchImpl,
      config: deps?.config,
    });
  } catch (err) {
    if (err instanceof SarvamApiError && err.detail.httpStatus === 404) {
      endpoint = FALLBACK_CHAT_ENDPOINT;
      res = await sarvamFetchJson<RawChatCompletionResponse>({
        method: 'POST',
        endpoint,
        model,
        contentType: 'application/json',
        body: requestBody,
        timeoutMs: 22_000,
        fetchImpl: deps?.fetchImpl,
        config: deps?.config,
      });
    } else {
      throw err;
    }
  }

  const content = res.data?.choices?.[0]?.message?.content;
  if (typeof content !== 'string' || !content.trim()) {
    throw new SarvamApiError({
      code: 'SARVAM_INVALID_RESPONSE',
      httpStatus: res.httpStatus,
      retryable: false,
      endpoint,
      model: res.data?.model || model,
      latencyMs: res.latencyMs,
      safeMessage: 'Sarvam LLM response did not include assistant message content.',
    });
  }

  let classification: GrievanceClassificationOutput;
  try {
    const parsedObj = extractJsonObject(content);
    classification = validateGrievanceClassification(parsedObj);
  } catch (parseErr) {
    throw new SarvamApiError({
      code: 'SARVAM_SCHEMA_VALIDATION_FAILED',
      httpStatus: res.httpStatus,
      retryable: false,
      endpoint,
      model: res.data?.model || model,
      latencyMs: res.latencyMs,
      safeMessage:
        parseErr instanceof Error
          ? `LLM output failed structured JSON validation: ${parseErr.message}`
          : 'LLM output failed structured JSON validation.',
    });
  }

  return {
    requestId: res.requestId || res.data?.id || null,
    model: res.data?.model || model,
    endpoint,
    classification,
    httpStatus: res.httpStatus,
    latencyMs: res.latencyMs,
    usage: {
      promptTokens: res.data?.usage?.prompt_tokens,
      completionTokens: res.data?.usage?.completion_tokens,
      totalTokens: res.data?.usage?.total_tokens,
      inputCharacters: text.length,
    },
  };
}
