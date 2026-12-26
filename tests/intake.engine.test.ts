import http from 'node:http';
import type { AddressInfo } from 'node:net';
import fs from 'node:fs';
import path from 'node:path';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createApiApp } from '../server';
import type { TokenVerifier } from '../server/authMiddleware';
import {
  buildIntakeSystemPrompt,
  runSarvamIntakeTurn,
  validateAndSanitizeIntakeAiOutput,
} from '../server/sarvam/intake';
import type { SarvamConfig } from '../server/sarvam/types';
import {
  CATEGORY_FIELD_DEFINITIONS,
  GRIEVANCE_CATEGORIES,
  GRIEVANCE_SCHEMA_VERSION,
  UNKNOWN_FACT,
  applyUserConfirmedFact,
  buildCaseTitleFromRecord,
  buildHumanReadableCaseSummary,
  buildPersistedIntakeSummary,
  canTransitionIntakeState,
  computeIntakeProgress,
  computeMissingFields,
  containsSensitiveCredentialRequest,
  createInitialIntakeRecord,
  decodeStructuredIntakeTimelineDetails,
  deterministicCaseIdFromIdempotencyKey,
  encodeStructuredIntakeTimelineDetails,
  finalizeUserConfirmation,
  formatPaiseToInr,
  getEffectiveFactValue,
  mergeAiExtractionSafely,
  parseInrToPaise,
  redactSensitiveUserData,
  transitionIntakeState,
} from '../src/types/grievanceIntake';

const TEST_SARVAM_CONFIG: SarvamConfig = {
  apiKey: 'test-key-isolated',
  baseUrl: 'https://api.sarvam.ai',
  baseUrlHost: 'api.sarvam.ai',
  configured: true,
};

function createJsonFetchMock(
  handler: (url: string, init?: RequestInit) => { status?: number; body: unknown }
): typeof fetch {
  return (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input.toString();
    const res = handler(url, init);
    const status = res.status ?? 200;
    const raw = typeof res.body === 'string' ? res.body : JSON.stringify(res.body);
    return new Response(raw, {
      status,
      headers: { 'Content-Type': 'application/json', 'x-request-id': 'req-test-3a' },
    });
  }) as typeof fetch;
}

describe('Phase 3A — Grievance Intake Schema, State Machine & Safety Guards', () => {
  it('enforces valid intake state machine transitions and rejects illegal shortcuts', () => {
    expect(transitionIntakeState('INITIAL', 'COLLECTING')).toBe('COLLECTING');
    expect(transitionIntakeState('COLLECTING', 'CLARIFYING')).toBe('CLARIFYING');
    expect(transitionIntakeState('CLARIFYING', 'REVIEW_REQUIRED')).toBe('REVIEW_REQUIRED');
    expect(transitionIntakeState('REVIEW_REQUIRED', 'CONFIRMED')).toBe('CONFIRMED');
    expect(transitionIntakeState('CONFIRMED', 'SAVING')).toBe('SAVING');
    expect(transitionIntakeState('SAVING', 'SAVED')).toBe('SAVED');
    expect(transitionIntakeState('COLLECTING', 'CANCELLED')).toBe('CANCELLED');
    expect(transitionIntakeState('ERROR', 'COLLECTING')).toBe('COLLECTING');

    // Must NEVER skip review & explicit confirmation before saving
    expect(canTransitionIntakeState('INITIAL', 'SAVED')).toBe(false);
    expect(canTransitionIntakeState('COLLECTING', 'SAVED')).toBe(false);
    expect(canTransitionIntakeState('REVIEW_REQUIRED', 'SAVING')).toBe(false);
    expect(canTransitionIntakeState('SAVED', 'COLLECTING')).toBe(false);

    expect(() => transitionIntakeState('REVIEW_REQUIRED', 'SAVING')).toThrow(
      /Invalid intake state transition/
    );
    expect(() => transitionIntakeState('COLLECTING', 'SAVED')).toThrow(
      /Invalid intake state transition/
    );
  });

  it('defines required category-specific fields for all 4 grievance categories', () => {
    expect(GRIEVANCE_CATEGORIES).toEqual([
      'Failed Payment',
      'Delayed Refund',
      'Incorrect Billing',
      'Consumer Dispute',
    ]);

    const failedPaymentKeys = CATEGORY_FIELD_DEFINITIONS['Failed Payment'].map((f) => f.key);
    expect(failedPaymentKeys).toEqual(
      expect.arrayContaining([
        'transactionDate',
        'amountPaise',
        'paymentMethod',
        'merchant',
        'transactionReference',
        'amountDebited',
        'beneficiaryReceived',
        'previousAttempts',
      ])
    );

    const delayedRefundKeys = CATEGORY_FIELD_DEFINITIONS['Delayed Refund'].map((f) => f.key);
    expect(delayedRefundKeys).toEqual(
      expect.arrayContaining([
        'merchant',
        'transactionReference',
        'amountPaise',
        'refundRequestDate',
        'promisedTimeline',
        'currentRefundStatus',
        'previousAttempts',
      ])
    );

    const incorrectBillingKeys = CATEGORY_FIELD_DEFINITIONS['Incorrect Billing'].map((f) => f.key);
    expect(incorrectBillingKeys).toEqual(
      expect.arrayContaining([
        'merchant',
        'transactionReference',
        'billingPeriod',
        'expectedAmountPaise',
        'amountPaise',
        'discrepancyNature',
        'previousAttempts',
      ])
    );

    const consumerDisputeKeys = CATEGORY_FIELD_DEFINITIONS['Consumer Dispute'].map((f) => f.key);
    expect(consumerDisputeKeys).toEqual(
      expect.arrayContaining([
        'productOrService',
        'merchant',
        'purchaseDate',
        'amountPaise',
        'problemNature',
        'previousAttempts',
        'desiredOutcome',
      ])
    );
  });

  it('prevents AI extraction from EVER overwriting user-confirmed facts', () => {
    let record = createInitialIntakeRecord({
      ownerUid: 'uid-user-1',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'My UPI payment of ₹2,499 failed yesterday.',
    });

    // User explicitly edits & confirms merchant and amount
    record = applyUserConfirmedFact(record, 'merchant', 'FreshMart Online');
    record = applyUserConfirmedFact(record, 'amountPaise', 249900);

    // Subsequent AI extraction tries to overwrite merchant & amount while adding paymentMethod
    const merged = mergeAiExtractionSafely(record, {
      extractedFacts: {
        merchant: 'Wrong AI Guess Store',
        amountPaise: 99900,
        paymentMethod: 'UPI',
      },
    });

    expect(getEffectiveFactValue(merged, 'merchant')).toBe('FreshMart Online');
    expect(getEffectiveFactValue(merged, 'amountPaise')).toBe(249900);
    expect(getEffectiveFactValue(merged, 'paymentMethod')).toBe('UPI');
    expect(merged.userConfirmedFacts.merchant).toBe('FreshMart Online');
    expect(merged.aiExtractedFacts.merchant).toBeUndefined();
    expect(merged.aiExtractedFacts.paymentMethod).toBe('UPI');
  });

  it('detects and blocks sensitive credential solicitation (OTP, PIN, CVV, password, card, Aadhaar/PAN)', () => {
    expect(containsSensitiveCredentialRequest('Please share the 6-digit OTP you received.')).toBe(true);
    expect(containsSensitiveCredentialRequest('Can you enter your UPI PIN to check?')).toBe(true);
    expect(containsSensitiveCredentialRequest('What is the CVV on the back of your card?')).toBe(true);
    expect(containsSensitiveCredentialRequest('Provide your full debit card number.')).toBe(true);
    expect(containsSensitiveCredentialRequest('Share your net banking password.')).toBe(true);
    expect(containsSensitiveCredentialRequest('Send your Aadhaar number.')).toBe(true);
    expect(containsSensitiveCredentialRequest('What was the merchant name and date?')).toBe(false);

    const scrubbed = redactSensitiveUserData(
      'My card 4111 2222 3333 4444 had OTP: 482910 and CVV 912 failed.'
    );
    expect(scrubbed).not.toContain('4111 2222 3333 4444');
    expect(scrubbed).not.toContain('482910');
    expect(scrubbed).not.toContain('912');
    expect(scrubbed).toContain('[redacted-card-number]');
  });

  it('converts INR accurately to integer paise and formats display cleanly', () => {
    expect(parseInrToPaise('₹2,499')).toBe(249900);
    expect(parseInrToPaise('2499.50')).toBe(249950);
    expect(parseInrToPaise('Rs. 14,850')).toBe(1485000);
    expect(parseInrToPaise('invalid')).toBeNull();
    expect(formatPaiseToInr(249900)).toBe('₹2,499');
    expect(formatPaiseToInr(249950)).toBe('₹2,499.50');
  });
});

describe('Phase 3A — End-to-End Acceptance Scenario & Intelligent Conversational Engine', () => {
  it('completes the ₹2,499 UPI Failed Payment acceptance scenario without duplicate questions or invented facts', async () => {
    // Turn 1: User selects Failed Payment and describes the exact acceptance statement
    let record = createInitialIntakeRecord({
      ownerUid: 'uid-consumer-1',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription:
        'My UPI payment of ₹2,499 failed yesterday, money was debited from my bank account, but the merchant says they did not receive it.',
    });

    const mockFetchTurn1 = createJsonFetchMock(() => ({
      body: {
        model: 'sarvam-105b',
        choices: [
          {
            message: {
              content: JSON.stringify({
                assistantReply:
                  'I understand your ₹2,499 UPI payment was debited yesterday without reaching the merchant. Which merchant or app were you paying?',
                category: 'Failed Payment',
                subcategory: 'UPI Debit Without Merchant Credit',
                categoryConfidence: 'high',
                extractedFacts: {
                  amountInr: 2499,
                  paymentMethod: 'UPI',
                  transactionDate: 'Yesterday',
                  amountDebited: true,
                  beneficiaryReceived: false,
                },
                translatedDescription: null,
                nextQuestionField: 'merchant',
                readyForReview: false,
              }),
            },
          },
        ],
      },
    }));

    const turn1 = await runSarvamIntakeTurn(
      {
        uid: 'uid-consumer-1',
        request: {
          userMessage: record.originalDescription,
          preferredLanguage: 'en',
          inputMode: 'text',
          currentRecord: record,
          conversationHistory: [],
        },
      },
      { fetchImpl: mockFetchTurn1, config: TEST_SARVAM_CONFIG }
    );

    expect(turn1.category).toBe('Failed Payment');
    expect(turn1.extractedFacts.amountPaise).toBe(249900);
    expect(turn1.extractedFacts.paymentMethod).toBe('UPI');
    expect(turn1.extractedFacts.amountDebited).toBe(true);
    expect(turn1.extractedFacts.beneficiaryReceived).toBe(false);
    expect(turn1.nextQuestionField).toBe('merchant');
    expect(turn1.readyForReview).toBe(false);
    expect(turn1.nextState).toBe('COLLECTING');

    record = mergeAiExtractionSafely(record, {
      category: turn1.category,
      subcategory: turn1.subcategory,
      extractedFacts: turn1.extractedFacts,
      askedFieldKey: turn1.nextQuestionField,
      nextState: turn1.nextState,
    });
    expect(record.amountPaise).toBe(249900);
    expect(record.askedFieldKeys).toContain('merchant');

    // Turn 2: User supplies merchant and says they don't have the transaction reference yet
    const mockFetchTurn2 = createJsonFetchMock(() => ({
      body: {
        model: 'sarvam-105b',
        choices: [
          {
            message: {
              content: JSON.stringify({
                assistantReply:
                  'Thank you. I have gathered all essential details for your ₹2,499 UPI failed payment to UrbanBasket. Please review and confirm the summary before saving.',
                category: 'Failed Payment',
                subcategory: 'UPI Debit Without Merchant Credit',
                categoryConfidence: 'high',
                extractedFacts: {
                  merchant: 'UrbanBasket',
                  transactionReference: 'unknown',
                },
                translatedDescription: null,
                nextQuestionField: null,
                readyForReview: true,
              }),
            },
          },
        ],
      },
    }));

    const turn2 = await runSarvamIntakeTurn(
      {
        uid: 'uid-consumer-1',
        request: {
          userMessage: "It was UrbanBasket. I don't have the UPI reference number handy right now.",
          preferredLanguage: 'en',
          inputMode: 'text',
          currentRecord: record,
          conversationHistory: [
            { role: 'user', text: record.originalDescription },
            { role: 'assistant', text: turn1.assistantReply },
          ],
        },
      },
      { fetchImpl: mockFetchTurn2, config: TEST_SARVAM_CONFIG }
    );

    expect(turn2.readyForReview).toBe(true);
    expect(turn2.nextState).toBe('REVIEW_REQUIRED');
    expect(turn2.extractedFacts.merchant).toBe('UrbanBasket');
    expect(turn2.extractedFacts.transactionReference).toBe(UNKNOWN_FACT);

    record = mergeAiExtractionSafely(record, {
      extractedFacts: turn2.extractedFacts,
      nextState: turn2.nextState,
    });

    // Review screen edit + explicit user confirmation
    record = applyUserConfirmedFact(record, 'previousAttempts', 'Chatted with UrbanBasket support');
    const confirmed = finalizeUserConfirmation(record);
    expect(confirmed.intakeStatus).toBe('CONFIRMED');
    expect(confirmed.schemaVersion).toBe(GRIEVANCE_SCHEMA_VERSION);
    expect(confirmed.merchant).toBe('UrbanBasket');
    expect(confirmed.amountPaise).toBe(249900);
    expect(confirmed.transactionReference).toBe(UNKNOWN_FACT);
    expect(buildCaseTitleFromRecord(confirmed)).toContain('Failed Payment');
    expect(buildCaseTitleFromRecord(confirmed)).toContain('UrbanBasket');
    expect(buildCaseTitleFromRecord(confirmed)).toContain('₹2,499');

    // Persistence round-trip (reload survival)
    const persisted = buildPersistedIntakeSummary(confirmed);
    const encoded = encodeStructuredIntakeTimelineDetails(persisted);
    expect(encoded.length).toBeLessThanOrEqual(4000);
    const decoded = decodeStructuredIntakeTimelineDetails(encoded);
    expect(decoded).not.toBeNull();
    expect(decoded?.category).toBe('Failed Payment');
    expect(decoded?.merchant).toBe('UrbanBasket');
    expect(decoded?.amountPaise).toBe(249900);
    expect(decoded?.confirmedFacts.paymentMethod).toBe('UPI');
    expect(decoded?.originalDescription).toContain('₹2,499');
  });

  it('auto-classifies Delayed Refund, Incorrect Billing, and Consumer Dispute when no category is preselected', async () => {
    const cases = [
      {
        text: 'AeroLink cancelled my ₹14,850 flight 20 days ago and refund is still pending.',
        expectedCategory: 'Delayed Refund' as const,
        extracted: { merchant: 'AeroLink', amountInr: 14850, currentRefundStatus: 'Pending' },
        nextField: 'refundRequestDate' as const,
      },
      {
        text: 'Broadband provider FiberNet billed me ₹1,998 instead of ₹999 for November.',
        expectedCategory: 'Incorrect Billing' as const,
        extracted: {
          merchant: 'FiberNet',
          amountInr: 1998,
          expectedAmountInr: 999,
          billingPeriod: 'November',
          discrepancyNature: 'Double charged',
        },
        nextField: null,
      },
      {
        text: 'Bought a mixer grinder from HomeTech for ₹3,500 last week and it stopped working.',
        expectedCategory: 'Consumer Dispute' as const,
        extracted: {
          productOrService: 'Mixer grinder',
          merchant: 'HomeTech',
          amountInr: 3500,
          problemNature: 'Defective product stopped working',
        },
        nextField: 'purchaseDate' as const,
      },
    ];

    for (const scenario of cases) {
      const record = createInitialIntakeRecord({
        ownerUid: 'uid-multi-cat',
        preferredLanguage: 'en',
        preselectedCategory: null,
        initialDescription: scenario.text,
      });

      const mockFetch = createJsonFetchMock(() => ({
        body: {
          model: 'sarvam-105b',
          choices: [
            {
              message: {
                content: JSON.stringify({
                  assistantReply: 'Got it. Could you share one more quick detail?',
                  category: scenario.expectedCategory,
                  categoryConfidence: 'high',
                  extractedFacts: scenario.extracted,
                  nextQuestionField: scenario.nextField,
                  readyForReview: scenario.nextField === null,
                }),
              },
            },
          ],
        },
      }));

      const res = await runSarvamIntakeTurn(
        {
          uid: 'uid-multi-cat',
          request: {
            userMessage: scenario.text,
            preferredLanguage: 'en',
            inputMode: 'text',
            currentRecord: record,
            conversationHistory: [],
          },
        },
        { fetchImpl: mockFetch, config: TEST_SARVAM_CONFIG }
      );

      expect(res.category).toBe(scenario.expectedCategory);
      if (scenario.expectedCategory === 'Incorrect Billing') {
        expect(res.extractedFacts.amountPaise).toBe(199800);
        expect(res.extractedFacts.expectedAmountPaise).toBe(99900);
        expect(res.readyForReview).toBe(true);
      }
    }
  });

  it('prevents duplicate questions when the AI mistakenly tries to re-ask an already supplied field', () => {
    let record = createInitialIntakeRecord({
      ownerUid: 'uid-nodup',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
    });
    record = applyUserConfirmedFact(record, 'amountPaise', 249900);
    record = applyUserConfirmedFact(record, 'paymentMethod', 'UPI');

    const validated = validateAndSanitizeIntakeAiOutput({
      rawJson: {
        assistantReply: 'How much was the payment amount?',
        category: 'Failed Payment',
        categoryConfidence: 'high',
        extractedFacts: {},
        nextQuestionField: 'amountPaise', // Already supplied!
        readyForReview: false,
      },
      currentRecord: record,
      preferredLanguage: 'en',
      model: 'sarvam-105b',
      latencyMs: 120,
    });

    expect(validated.nextQuestionField).not.toBe('amountPaise');
    expect(validated.nextQuestionField).toBe('transactionDate');
    expect(validated.assistantReply.toLowerCase()).toContain('transaction date');
  });

  it('neutralizes credential-soliciting AI responses and emits a safetyNotice', () => {
    const record = createInitialIntakeRecord({
      ownerUid: 'uid-safe',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
    });

    const validated = validateAndSanitizeIntakeAiOutput({
      rawJson: {
        assistantReply: 'Please enter your UPI PIN and the 6-digit OTP to verify the payment.',
        category: 'Failed Payment',
        categoryConfidence: 'high',
        extractedFacts: {},
        nextQuestionField: 'merchant',
        readyForReview: false,
      },
      currentRecord: record,
      preferredLanguage: 'en',
      model: 'sarvam-105b',
      latencyMs: 95,
    });

    expect(containsSensitiveCredentialRequest(validated.assistantReply)).toBe(false);
    expect(validated.safetyNotice).toContain('never asks for OTPs');
    expect(validated.assistantReply.toLowerCase()).toContain('merchant');
  });

  it('preserves original Tamil & Hindi statements distinctly and enriches with Mayura translation', async () => {
    const tamilText = 'நேற்று ₹2,499 UPI பணம் என் வங்கிக் கணக்கில் இருந்து கழிக்கப்பட்டது.';
    const record = createInitialIntakeRecord({
      ownerUid: 'uid-ta',
      preferredLanguage: 'ta',
      preselectedCategory: 'Failed Payment',
      initialDescription: tamilText,
    });

    let calledTranslate = false;
    const mockFetch = createJsonFetchMock((url) => {
      if (url.includes('/translate')) {
        calledTranslate = true;
        return {
          body: {
            translated_text: 'Yesterday ₹2,499 UPI payment was debited from my bank account.',
            source_language_code: 'ta-IN',
          },
        };
      }
      return {
        body: {
          model: 'sarvam-105b',
          choices: [
            {
              message: {
                content: JSON.stringify({
                  assistantReply: 'புரிந்தது. எந்த வணிகருக்கு பணம் செலுத்தினீர்கள்?',
                  category: 'Failed Payment',
                  categoryConfidence: 'high',
                  extractedFacts: {
                    amountInr: 2499,
                    paymentMethod: 'UPI',
                    transactionDate: 'நேற்று',
                    amountDebited: true,
                  },
                  translatedDescription: null,
                  nextQuestionField: 'merchant',
                  readyForReview: false,
                }),
              },
            },
          ],
        },
      };
    });

    const res = await runSarvamIntakeTurn(
      {
        uid: 'uid-ta',
        request: {
          userMessage: tamilText,
          preferredLanguage: 'ta',
          inputMode: 'voice',
          currentRecord: record,
          conversationHistory: [],
        },
      },
      { fetchImpl: mockFetch, config: TEST_SARVAM_CONFIG }
    );

    expect(calledTranslate).toBe(true);
    expect(res.assistantReply).toMatch(/[\u0B80-\u0BFF]/);
    expect(res.translatedDescription).toContain('₹2,499');

    const merged = mergeAiExtractionSafely(record, {
      extractedFacts: res.extractedFacts,
      translatedDescription: res.translatedDescription,
    });
    expect(merged.originalDescription).toBe(tamilText);
    expect(merged.translatedDescription).toContain('₹2,499');
    expect(buildHumanReadableCaseSummary(merged)).toContain(tamilText);
  });

  it('rejects malformed non-JSON AI responses cleanly as retryable SARVAM_SCHEMA_VALIDATION_FAILED', async () => {
    const record = createInitialIntakeRecord({
      ownerUid: 'uid-badjson',
      preferredLanguage: 'en',
    });

    const badFetch = createJsonFetchMock(() => ({
      body: {
        model: 'sarvam-105b',
        choices: [{ message: { content: 'Sorry, I am unable to format JSON right now!' } }],
      },
    }));

    await expect(
      runSarvamIntakeTurn(
        {
          uid: 'uid-badjson',
          request: {
            userMessage: 'My payment failed.',
            preferredLanguage: 'en',
            inputMode: 'text',
            currentRecord: record,
            conversationHistory: [],
          },
        },
        { fetchImpl: badFetch, config: TEST_SARVAM_CONFIG }
      )
    ).rejects.toThrow(/unreadable response/i);
  });

  it('embeds strict prompt-injection isolation instructions in the intake system prompt', () => {
    const prompt = buildIntakeSystemPrompt('en');
    expect(prompt).toContain('<untrusted_user_input>');
    expect(prompt).toContain('NEVER ask for OTPs');
    expect(prompt).toContain('NEVER overwrite facts already present in userConfirmedFacts');
    expect(prompt).toContain('AT MOST ONE');
  });
});

describe('Phase 3A — Express /api/intake/turn Runtime Security, Auth & Firestore Compatibility', () => {
  let server: http.Server;
  let baseUrl: string;
  let capturedUidInSarvamCall = '';

  const mockTokenVerifier: TokenVerifier = async (token: string) => {
    if (token === 'valid-verified-user-a') {
      return {
        uid: 'user-a-verified',
        email: 'usera@example.com',
        email_verified: true,
      } as DecodedIdToken;
    }
    if (token === 'valid-unverified') {
      return {
        uid: 'user-unverified',
        email: 'unverified@example.com',
        email_verified: false,
      } as DecodedIdToken;
    }
    const err = new Error('Token expired') as Error & { code: string };
    err.code = 'auth/id-token-expired';
    throw err;
  };

  beforeAll(async () => {
    process.env.SARVAM_API_KEY = process.env.SARVAM_API_KEY || 'test-key-for-mocked-fetch';
    const mockedSarvamFetch = createJsonFetchMock((_url, init) => {
      capturedUidInSarvamCall = typeof init?.body === 'string' ? init.body : '';
      return {
        body: {
          model: 'sarvam-105b',
          choices: [
            {
              message: {
                content: JSON.stringify({
                  assistantReply: 'Which merchant were you trying to pay?',
                  category: 'Failed Payment',
                  categoryConfidence: 'high',
                  extractedFacts: { amountInr: 2499, paymentMethod: 'UPI' },
                  nextQuestionField: 'merchant',
                  readyForReview: false,
                }),
              },
            },
          ],
        },
      };
    });

    const app = createApiApp({
      tokenVerifier: mockTokenVerifier,
      sarvamFetchImpl: mockedSarvamFetch,
    });
    server = http.createServer(app);
    await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', () => resolve()));
    const addr = server.address() as AddressInfo;
    baseUrl = `http://127.0.0.1:${addr.port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve, reject) =>
      server.close((err) => (err ? reject(err) : resolve()))
    );
  });

  it('rejects unauthenticated (401), expired (401), and unverified (403) requests to /api/intake/turn', async () => {
    const unauth = await fetch(`${baseUrl}/api/intake/turn`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userMessage: 'My payment failed' }),
    });
    expect(unauth.status).toBe(401);

    const expired = await fetch(`${baseUrl}/api/intake/turn`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer expired-token',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userMessage: 'My payment failed' }),
    });
    expect(expired.status).toBe(401);
    expect((await expired.json()).error).toBe('SESSION_EXPIRED');

    const unverified = await fetch(`${baseUrl}/api/intake/turn`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer valid-unverified',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userMessage: 'My payment failed' }),
    });
    expect(unverified.status).toBe(403);
    expect((await unverified.json()).error).toBe('EMAIL_NOT_VERIFIED');
  });

  it('validates request payload and completes an authenticated /api/intake/turn call cleanly', async () => {
    const emptyRes = await fetch(`${baseUrl}/api/intake/turn`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer valid-verified-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ userMessage: '   ' }),
    });
    expect(emptyRes.status).toBe(400);

    const validRes = await fetch(`${baseUrl}/api/intake/turn`, {
      method: 'POST',
      headers: {
        Authorization: 'Bearer valid-verified-user-a',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        userMessage: 'My ₹2,499 UPI payment failed.',
        preferredLanguage: 'en',
        inputMode: 'text',
        currentRecord: {
          ownerUid: 'spoofed-attacker-uid',
          category: 'Failed Payment',
          userConfirmedFacts: {},
          aiExtractedFacts: {},
          askedFieldKeys: [],
        },
        conversationHistory: [],
      }),
    });

    expect(validRes.status).toBe(200);
    const body = await validRes.json();
    expect(body.category).toBe('Failed Payment');
    expect(body.extractedFacts.amountPaise).toBe(249900);
    expect(body.nextQuestionField).toBe('merchant');
    expect(capturedUidInSarvamCall).not.toContain('spoofed-attacker-uid');
  });

  it('produces deterministic idempotent case IDs and Firestore fields 100% compatible with Phase 2B firestore.rules', () => {
    const key = 'intake_ab12cd34ef56';
    const caseId1 = deterministicCaseIdFromIdempotencyKey(key);
    const caseId2 = deterministicCaseIdFromIdempotencyKey(key);
    expect(caseId1).toBe(caseId2);
    expect(caseId1).toMatch(/^[a-zA-Z0-9_-]{1,128}$/);

    // Verify firestore.rules retains strict user ownership isolation on /users/{userId}/cases/{caseId}
    const rules = fs.readFileSync(path.join(process.cwd(), 'firestore.rules'), 'utf8');
    expect(rules).toContain('match /users/{userId}');
    expect(rules).toContain('match /cases/{caseId}');
    expect(rules).toContain('isVerifiedOwner(userId)');
    expect(rules).toContain('data.ownerId == userId');
    expect(rules).toContain('existing().ownerId == request.auth.uid');
    expect(rules).toContain('incoming().ownerId == existing().ownerId');

    // Verify progress & missing field calculations remain bounded
    const rec = createInitialIntakeRecord({
      ownerUid: 'user-a-verified',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
    });
    expect(computeIntakeProgress(rec)).toBeGreaterThanOrEqual(5);
    expect(computeMissingFields(rec).length).toBeGreaterThan(0);
  });
});
