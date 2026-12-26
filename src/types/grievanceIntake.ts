/**
 * Phase 3A: Typed, Versioned Structured Grievance Intake Model,
 * Category Field Schemas, Controlled Workflow State Machine, and Safety Guards.
 *
 * Shared cleanly between the Express backend (/server/sarvam/intake.ts)
 * and the React frontend (/src/pages/GrievanceIntakePage.tsx & firestoreRepository.ts).
 * Zero Node-only or browser-only runtime dependencies.
 */

import { APP_LANGUAGES, type AppLanguage } from '../i18n/languages.ts';

export const GRIEVANCE_SCHEMA_VERSION = '1.0.0' as const;

export type GrievanceCategory =
  | 'Failed Payment'
  | 'Delayed Refund'
  | 'Incorrect Billing'
  | 'Consumer Dispute';

export const GRIEVANCE_CATEGORIES: readonly GrievanceCategory[] = [
  'Failed Payment',
  'Delayed Refund',
  'Incorrect Billing',
  'Consumer Dispute',
] as const;

export type SupportedIntakeLanguage = AppLanguage;

export const SUPPORTED_INTAKE_LANGUAGES: readonly SupportedIntakeLanguage[] = APP_LANGUAGES;

export type IntakeWorkflowState =
  | 'INITIAL'
  | 'COLLECTING'
  | 'CLARIFYING'
  | 'REVIEW_REQUIRED'
  | 'CONFIRMED'
  | 'SAVING'
  | 'SAVED'
  | 'CANCELLED'
  | 'ERROR';

export const ALLOWED_INTAKE_TRANSITIONS: Record<
  IntakeWorkflowState,
  readonly IntakeWorkflowState[]
> = {
  INITIAL: ['COLLECTING', 'CLARIFYING', 'REVIEW_REQUIRED', 'CANCELLED', 'ERROR'],
  COLLECTING: ['COLLECTING', 'CLARIFYING', 'REVIEW_REQUIRED', 'CANCELLED', 'ERROR'],
  CLARIFYING: ['COLLECTING', 'CLARIFYING', 'REVIEW_REQUIRED', 'CANCELLED', 'ERROR'],
  REVIEW_REQUIRED: ['COLLECTING', 'CLARIFYING', 'REVIEW_REQUIRED', 'CONFIRMED', 'CANCELLED', 'ERROR'],
  CONFIRMED: ['REVIEW_REQUIRED', 'SAVING', 'CANCELLED', 'ERROR'],
  SAVING: ['SAVED', 'ERROR', 'CONFIRMED'],
  SAVED: [],
  CANCELLED: ['INITIAL'],
  ERROR: ['INITIAL', 'COLLECTING', 'CLARIFYING', 'REVIEW_REQUIRED', 'CONFIRMED', 'CANCELLED'],
} as const;

export function canTransitionIntakeState(
  from: IntakeWorkflowState,
  to: IntakeWorkflowState
): boolean {
  return ALLOWED_INTAKE_TRANSITIONS[from].includes(to);
}

export function transitionIntakeState(
  from: IntakeWorkflowState,
  to: IntakeWorkflowState
): IntakeWorkflowState {
  if (!canTransitionIntakeState(from, to)) {
    throw new Error(`Invalid intake state transition: ${from} -> ${to}`);
  }
  return to;
}

export const UNKNOWN_FACT = 'unknown' as const;
export type UnknownFactMarker = typeof UNKNOWN_FACT;

export type IntakeFactKey =
  | 'subcategory'
  | 'merchant'
  | 'amountPaise'
  | 'expectedAmountPaise'
  | 'paymentMethod'
  | 'transactionReference'
  | 'invoiceOrOrderNumber'
  | 'transactionDate'
  | 'amountDebited'
  | 'beneficiaryReceived'
  | 'refundRequestDate'
  | 'promisedTimeline'
  | 'currentRefundStatus'
  | 'billingPeriod'
  | 'discrepancyNature'
  | 'productOrService'
  | 'purchaseDate'
  | 'problemNature'
  | 'previousAttempts'
  | 'desiredOutcome';

export type IntakeFactValue = string | number | boolean | UnknownFactMarker | null;

export type IntakeFactsMap = Partial<Record<IntakeFactKey, IntakeFactValue>>;

export interface CategoryFieldDefinition {
  key: IntakeFactKey;
  label: string;
  required: boolean;
  valueType: 'string' | 'paise' | 'boolean' | 'date';
  hint: string;
}

export const CATEGORY_FIELD_DEFINITIONS: Record<
  GrievanceCategory,
  readonly CategoryFieldDefinition[]
> = {
  'Failed Payment': [
    {
      key: 'transactionDate',
      label: 'Transaction date',
      required: true,
      valueType: 'date',
      hint: 'When the payment was attempted',
    },
    {
      key: 'amountPaise',
      label: 'Transaction amount',
      required: true,
      valueType: 'paise',
      hint: 'Amount attempted or debited in INR',
    },
    {
      key: 'paymentMethod',
      label: 'Payment method',
      required: true,
      valueType: 'string',
      hint: 'UPI, debit card, credit card, net banking, or wallet',
    },
    {
      key: 'merchant',
      label: 'Merchant or beneficiary',
      required: true,
      valueType: 'string',
      hint: 'Merchant, app, or recipient name',
    },
    {
      key: 'transactionReference',
      label: 'Transaction reference',
      required: false,
      valueType: 'string',
      hint: 'UTR, UPI ref, or order ID if available',
    },
    {
      key: 'amountDebited',
      label: 'Debited from account',
      required: true,
      valueType: 'boolean',
      hint: 'Whether money left your account',
    },
    {
      key: 'beneficiaryReceived',
      label: 'Received by merchant or beneficiary',
      required: true,
      valueType: 'boolean',
      hint: 'Whether the merchant or recipient confirmed receiving it',
    },
    {
      key: 'previousAttempts',
      label: 'Previous complaint attempts',
      required: false,
      valueType: 'string',
      hint: 'Any support tickets, bank calls, or replies so far',
    },
  ],
  'Delayed Refund': [
    {
      key: 'merchant',
      label: 'Merchant or provider',
      required: true,
      valueType: 'string',
      hint: 'Merchant, airline, store, or platform name',
    },
    {
      key: 'transactionReference',
      label: 'Original order or transaction reference',
      required: false,
      valueType: 'string',
      hint: 'Order ID, booking ref, or payment ID if available',
    },
    {
      key: 'amountPaise',
      label: 'Expected refund amount',
      required: true,
      valueType: 'paise',
      hint: 'Refund amount due in INR',
    },
    {
      key: 'refundRequestDate',
      label: 'Cancellation or refund request date',
      required: true,
      valueType: 'date',
      hint: 'When the order was cancelled or refund requested',
    },
    {
      key: 'promisedTimeline',
      label: 'Promised refund timeline',
      required: false,
      valueType: 'string',
      hint: 'e.g., 5–7 business days, if stated',
    },
    {
      key: 'currentRefundStatus',
      label: 'Current refund status',
      required: true,
      valueType: 'string',
      hint: 'Pending, processing, marked completed, or no update',
    },
    {
      key: 'previousAttempts',
      label: 'Previous communication',
      required: false,
      valueType: 'string',
      hint: 'Prior emails, chats, or support reference numbers',
    },
  ],
  'Incorrect Billing': [
    {
      key: 'merchant',
      label: 'Service provider',
      required: true,
      valueType: 'string',
      hint: 'Telecom, utility, subscription, or hospital/service name',
    },
    {
      key: 'transactionReference',
      label: 'Invoice or billing reference',
      required: false,
      valueType: 'string',
      hint: 'Invoice, bill, or account reference if available',
    },
    {
      key: 'billingPeriod',
      label: 'Billing period',
      required: true,
      valueType: 'string',
      hint: 'Month, cycle, or statement date range',
    },
    {
      key: 'expectedAmountPaise',
      label: 'Expected amount',
      required: true,
      valueType: 'paise',
      hint: 'What you expected to be billed in INR',
    },
    {
      key: 'amountPaise',
      label: 'Actual amount charged',
      required: true,
      valueType: 'paise',
      hint: 'What was actually billed or charged in INR',
    },
    {
      key: 'discrepancyNature',
      label: 'Nature of billing discrepancy',
      required: true,
      valueType: 'string',
      hint: 'Duplicate charge, overcharge, cancelled plan billed, etc.',
    },
    {
      key: 'previousAttempts',
      label: 'Previous dispute attempts',
      required: false,
      valueType: 'string',
      hint: 'Prior calls, emails, or billing disputes raised',
    },
  ],
  'Consumer Dispute': [
    {
      key: 'productOrService',
      label: 'Product or service',
      required: true,
      valueType: 'string',
      hint: 'What product or service was purchased',
    },
    {
      key: 'merchant',
      label: 'Seller or provider',
      required: true,
      valueType: 'string',
      hint: 'Seller, brand, or platform name',
    },
    {
      key: 'purchaseDate',
      label: 'Purchase date',
      required: true,
      valueType: 'date',
      hint: 'When you purchased or booked it',
    },
    {
      key: 'amountPaise',
      label: 'Amount paid',
      required: true,
      valueType: 'paise',
      hint: 'Total amount paid in INR',
    },
    {
      key: 'problemNature',
      label: 'Nature of problem',
      required: true,
      valueType: 'string',
      hint: 'Defective item, wrong delivery, poor service, etc.',
    },
    {
      key: 'previousAttempts',
      label: 'Previous resolution attempts',
      required: false,
      valueType: 'string',
      hint: 'Warranty claim, seller chat, or support response',
    },
    {
      key: 'desiredOutcome',
      label: 'Desired outcome',
      required: true,
      valueType: 'string',
      hint: 'Full refund, replacement, repair, or billing reversal',
    },
  ],
};

export interface RelevantDates {
  transactionDate: string | null;
  refundRequestDate: string | null;
  purchaseDate: string | null;
  billingPeriod: string | null;
  promisedTimeline: string | null;
}

export interface IntakeConversationTurn {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  originalText?: string;
  translatedText?: string | null;
  language: SupportedIntakeLanguage;
  timestamp: string;
  inputMode?: 'voice' | 'text' | 'system';
  askedFieldKey?: IntakeFactKey | null;
}

export interface StructuredGrievanceRecord {
  caseId: string;
  idempotencyKey: string;
  ownerUid: string;
  category: GrievanceCategory | null;
  subcategory: string | null;
  originalDescription: string;
  translatedDescription: string | null;
  preferredLanguage: SupportedIntakeLanguage;
  merchant: string | null;
  transactionReference: string | null;
  relevantDates: RelevantDates;
  amountPaise: number | null;
  expectedAmountPaise: number | null;
  currency: 'INR';
  userConfirmedFacts: IntakeFactsMap;
  aiExtractedFacts: IntakeFactsMap;
  missingInformation: IntakeFactKey[];
  askedFieldKeys: IntakeFactKey[];
  previousResolutionAttempts: string | null;
  desiredOutcome: string | null;
  intakeStatus: IntakeWorkflowState;
  createdAt: string;
  updatedAt: string;
  schemaVersion: typeof GRIEVANCE_SCHEMA_VERSION;
}

export interface PersistedIntakeSummary {
  schemaVersion: string;
  category: GrievanceCategory;
  subcategory: string | null;
  preferredLanguage: SupportedIntakeLanguage;
  originalDescription: string;
  translatedDescription: string | null;
  merchant: string | null;
  transactionReference: string | null;
  amountPaise: number | null;
  expectedAmountPaise: number | null;
  currency: 'INR';
  relevantDates: RelevantDates;
  confirmedFacts: IntakeFactsMap;
  missingInformation: IntakeFactKey[];
  previousResolutionAttempts: string | null;
  desiredOutcome: string | null;
  confirmedAt: string;
}

export interface IntakeTurnRequestPayload {
  userMessage: string;
  preferredLanguage: SupportedIntakeLanguage;
  inputMode: 'voice' | 'text';
  currentRecord: StructuredGrievanceRecord;
  conversationHistory: Array<{
    role: 'user' | 'assistant';
    text: string;
  }>;
  userSkippedField?: IntakeFactKey | null;
}

export interface IntakeTurnResponsePayload {
  assistantReply: string;
  category: GrievanceCategory | null;
  subcategory: string | null;
  categoryConfidence: 'high' | 'medium' | 'low';
  extractedFacts: IntakeFactsMap;
  translatedDescription: string | null;
  nextQuestionField: IntakeFactKey | null;
  nextState: IntakeWorkflowState;
  readyForReview: boolean;
  missingInformation: IntakeFactKey[];
  progressPercent: number;
  safetyNotice?: string | null;
  model: string;
  latencyMs: number;
}

// ---------------------------------------------------------------------------
// Sensitive Credential & Prompt-Safety Guards
// ---------------------------------------------------------------------------

const CREDENTIAL_SOLICITATION_PATTERNS: readonly RegExp[] = [
  /\b(?:otp|one[\s-]?time[\s-]?pass(?:code|word))\b/i,
  /\b(?:cvv|cvc|cid|security\s+code)\b/i,
  /\b(?:atm\s*pin|upi\s*pin|mpin|card\s*pin|enter\s+your\s+pin|share\s+your\s+pin)\b/i,
  /\b(?:password|passphrase|login\s+credentials|net\s*banking\s+password)\b/i,
  /\b(?:full\s+(?:(?:debit|credit)\s+)?card\s+number|16[\s-]?digit\s+card(?:\s+number)?)\b/i,
  /\b(?:aadhaar|aadhar)\s*(?:number|id|card)?\b/i,
  /\b(?:pan\s+number|pan\s+card\s+number)\b/i,
];

/**
 * Returns true if AI output attempts to ask for or mention prohibited sensitive
 * financial credentials (OTP, PIN, CVV, password, full card number, Aadhaar/PAN).
 */
export function containsSensitiveCredentialRequest(text: string): boolean {
  if (!text) return false;
  return CREDENTIAL_SOLICITATION_PATTERNS.some((pattern) => pattern.test(text));
}

/**
 * Redacts raw card numbers (13-19 consecutive digits) or explicit CVV/OTP/PIN
 * tokens before persisting or logging user-supplied text.
 */
export function redactSensitiveUserData(text: string): string {
  if (!text) return '';
  return text
    .replace(/\b(?:\d{4}[ -]){3}\d{1,7}\b|\b\d{13,19}\b/g, '[redacted-card-number]')
    .replace(
      /\b(otp|cvv|cvc|pin|mpin|password)\b(?:\s*(?:is|:|=|-))?\s*[a-zA-Z0-9]{3,12}\b/gi,
      '$1: [redacted]'
    );
}

export function isValidGrievanceCategory(value: unknown): value is GrievanceCategory {
  return typeof value === 'string' && (GRIEVANCE_CATEGORIES as readonly string[]).includes(value);
}

export function isValidIntakeLanguage(value: unknown): value is SupportedIntakeLanguage {
  return (
    typeof value === 'string' &&
    (SUPPORTED_INTAKE_LANGUAGES as readonly string[]).includes(value)
  );
}

export function generateIntakeIdempotencyKey(): string {
  const bytes = new Uint8Array(12);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i += 1) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `intake_${hex}`;
}

export function deterministicCaseIdFromIdempotencyKey(idempotencyKey: string): string {
  const sanitized = idempotencyKey.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 64);
  return `case_${sanitized || 'intake_default'}`;
}

export function createInitialIntakeRecord(params: {
  ownerUid: string;
  preferredLanguage: SupportedIntakeLanguage;
  preselectedCategory?: GrievanceCategory | null;
  initialDescription?: string;
  idempotencyKey?: string;
}): StructuredGrievanceRecord {
  const now = new Date().toISOString();
  const idempotencyKey = params.idempotencyKey || generateIntakeIdempotencyKey();
  const category = params.preselectedCategory ?? null;
  const record: StructuredGrievanceRecord = {
    caseId: deterministicCaseIdFromIdempotencyKey(idempotencyKey),
    idempotencyKey,
    ownerUid: params.ownerUid,
    category,
    subcategory: null,
    originalDescription: (params.initialDescription ?? '').trim(),
    translatedDescription: null,
    preferredLanguage: params.preferredLanguage,
    merchant: null,
    transactionReference: null,
    relevantDates: {
      transactionDate: null,
      refundRequestDate: null,
      purchaseDate: null,
      billingPeriod: null,
      promisedTimeline: null,
    },
    amountPaise: null,
    expectedAmountPaise: null,
    currency: 'INR',
    userConfirmedFacts: {},
    aiExtractedFacts: {},
    missingInformation: [],
    askedFieldKeys: [],
    previousResolutionAttempts: null,
    desiredOutcome: null,
    intakeStatus: 'INITIAL',
    createdAt: now,
    updatedAt: now,
    schemaVersion: GRIEVANCE_SCHEMA_VERSION,
  };
  record.missingInformation = computeMissingFields(record);
  return record;
}

export function hasFactValue(value: IntakeFactValue | undefined): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === 'string') return value.trim().length > 0;
  if (typeof value === 'number') return Number.isFinite(value) && value >= 0;
  if (typeof value === 'boolean') return true;
  return false;
}

/**
 * Resolves the effective value of a fact key.
 * User-confirmed facts ALWAYS take precedence over AI-extracted facts.
 */
export function getEffectiveFactValue(
  record: StructuredGrievanceRecord,
  key: IntakeFactKey
): IntakeFactValue | undefined {
  if (Object.prototype.hasOwnProperty.call(record.userConfirmedFacts, key)) {
    const confirmed = record.userConfirmedFacts[key];
    if (confirmed !== undefined) return confirmed;
  }
  if (Object.prototype.hasOwnProperty.call(record.aiExtractedFacts, key)) {
    return record.aiExtractedFacts[key];
  }
  return undefined;
}

/**
 * Computes which fields for the active category are still missing.
 * Explicitly marked 'unknown' values count as resolved so the user is never re-asked.
 */
export function computeMissingFields(record: StructuredGrievanceRecord): IntakeFactKey[] {
  if (!record.category) return [];
  const defs = CATEGORY_FIELD_DEFINITIONS[record.category];
  const missing: IntakeFactKey[] = [];
  for (const def of defs) {
    const val = getEffectiveFactValue(record, def.key);
    if (!hasFactValue(val)) {
      missing.push(def.key);
    }
  }
  return missing;
}

export function computeRequiredMissingFields(record: StructuredGrievanceRecord): IntakeFactKey[] {
  if (!record.category) return [];
  const defs = CATEGORY_FIELD_DEFINITIONS[record.category];
  const missing: IntakeFactKey[] = [];
  for (const def of defs) {
    if (!def.required) continue;
    const val = getEffectiveFactValue(record, def.key);
    if (!hasFactValue(val)) {
      missing.push(def.key);
    }
  }
  return missing;
}

export function computeIntakeProgress(record: StructuredGrievanceRecord): number {
  if (!record.category) {
    return record.originalDescription.trim().length > 0 ? 15 : 5;
  }
  const defs = CATEGORY_FIELD_DEFINITIONS[record.category];
  const requiredDefs = defs.filter((d) => d.required);
  if (requiredDefs.length === 0) return 100;
  let answeredRequired = 0;
  for (const def of requiredDefs) {
    if (hasFactValue(getEffectiveFactValue(record, def.key))) {
      answeredRequired += 1;
    }
  }
  const base = 15; // category identified
  const pct = base + Math.round((answeredRequired / requiredDefs.length) * 85);
  return Math.min(100, Math.max(5, pct));
}

function syncRecordProjections(record: StructuredGrievanceRecord): StructuredGrievanceRecord {
  const strOrNull = (key: IntakeFactKey): string | null => {
    const v = getEffectiveFactValue(record, key);
    if (v === UNKNOWN_FACT) return UNKNOWN_FACT;
    return typeof v === 'string' && v.trim() ? v.trim() : null;
  };
  const paiseOrNull = (key: IntakeFactKey): number | null => {
    const v = getEffectiveFactValue(record, key);
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000_000 ? v : null;
  };

  return {
    ...record,
    subcategory: strOrNull('subcategory'),
    merchant: strOrNull('merchant'),
    transactionReference: strOrNull('transactionReference'),
    amountPaise: paiseOrNull('amountPaise'),
    expectedAmountPaise: paiseOrNull('expectedAmountPaise'),
    relevantDates: {
      transactionDate: strOrNull('transactionDate'),
      refundRequestDate: strOrNull('refundRequestDate'),
      purchaseDate: strOrNull('purchaseDate'),
      billingPeriod: strOrNull('billingPeriod'),
      promisedTimeline: strOrNull('promisedTimeline'),
    },
    previousResolutionAttempts: strOrNull('previousAttempts'),
    desiredOutcome: strOrNull('desiredOutcome'),
    missingInformation: computeMissingFields(record),
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Safely merges AI-extracted facts into the structured record.
 * INVARIANT: AI output NEVER overwrites any field already confirmed by the user.
 * INVARIANT: AI output NEVER overwrites originalDescription or ownerUid.
 */
export function mergeAiExtractionSafely(
  record: StructuredGrievanceRecord,
  extraction: {
    category?: GrievanceCategory | null;
    subcategory?: string | null;
    extractedFacts?: IntakeFactsMap;
    translatedDescription?: string | null;
    askedFieldKey?: IntakeFactKey | null;
    nextState?: IntakeWorkflowState;
  }
): StructuredGrievanceRecord {
  const nextAiFacts: IntakeFactsMap = { ...record.aiExtractedFacts };

  if (extraction.extractedFacts) {
    for (const [rawKey, rawValue] of Object.entries(extraction.extractedFacts)) {
      const key = rawKey as IntakeFactKey;
      // NEVER overwrite a user-confirmed fact!
      if (Object.prototype.hasOwnProperty.call(record.userConfirmedFacts, key)) {
        continue;
      }
      if (!hasFactValue(rawValue)) {
        continue;
      }
      if (typeof rawValue === 'string') {
        nextAiFacts[key] = redactSensitiveUserData(rawValue).slice(0, 400);
      } else {
        nextAiFacts[key] = rawValue;
      }
    }
  }

  if (
    extraction.subcategory &&
    !Object.prototype.hasOwnProperty.call(record.userConfirmedFacts, 'subcategory')
  ) {
    nextAiFacts.subcategory = redactSensitiveUserData(extraction.subcategory).slice(0, 120);
  }

  const nextAsked = [...record.askedFieldKeys];
  if (extraction.askedFieldKey && !nextAsked.includes(extraction.askedFieldKey)) {
    nextAsked.push(extraction.askedFieldKey);
  }

  // Only adopt AI category if none is set yet
  const resolvedCategory = record.category ?? extraction.category ?? null;

  let nextStatus = record.intakeStatus;
  if (extraction.nextState && canTransitionIntakeState(record.intakeStatus, extraction.nextState)) {
    nextStatus = extraction.nextState;
  }

  const merged: StructuredGrievanceRecord = {
    ...record,
    category: resolvedCategory,
    translatedDescription:
      extraction.translatedDescription !== undefined && extraction.translatedDescription !== null
        ? redactSensitiveUserData(extraction.translatedDescription).slice(0, 2000)
        : record.translatedDescription,
    aiExtractedFacts: nextAiFacts,
    askedFieldKeys: nextAsked,
    intakeStatus: nextStatus,
  };

  return syncRecordProjections(merged);
}

/**
 * Records an explicit user-confirmed fact (e.g., from inline editing on review
 * or marking a field as unknown). Always supersedes AI extraction.
 */
export function applyUserConfirmedFact(
  record: StructuredGrievanceRecord,
  key: IntakeFactKey,
  value: IntakeFactValue
): StructuredGrievanceRecord {
  const sanitized: IntakeFactValue =
    typeof value === 'string' && value !== UNKNOWN_FACT
      ? redactSensitiveUserData(value).trim().slice(0, 400) || null
      : value;

  const nextConfirmed: IntakeFactsMap = { ...record.userConfirmedFacts };
  const nextAi: IntakeFactsMap = { ...record.aiExtractedFacts };

  if (sanitized === null) {
    delete nextConfirmed[key];
    delete nextAi[key];
  } else {
    nextConfirmed[key] = sanitized;
    // Remove superseded AI value so provenance is unambiguously user_confirmed
    delete nextAi[key];
  }

  const updated: StructuredGrievanceRecord = {
    ...record,
    userConfirmedFacts: nextConfirmed,
    aiExtractedFacts: nextAi,
  };

  return syncRecordProjections(updated);
}

export function applyUserCategoryChange(
  record: StructuredGrievanceRecord,
  category: GrievanceCategory
): StructuredGrievanceRecord {
  return syncRecordProjections({
    ...record,
    category,
  });
}

/**
 * Promotes all remaining effective facts into userConfirmedFacts when the user
 * explicitly checks the confirmation box on the Review & Confirmation screen.
 */
export function finalizeUserConfirmation(
  record: StructuredGrievanceRecord
): StructuredGrievanceRecord {
  const confirmed: IntakeFactsMap = { ...record.userConfirmedFacts };
  for (const [key, val] of Object.entries(record.aiExtractedFacts)) {
    const k = key as IntakeFactKey;
    if (!Object.prototype.hasOwnProperty.call(confirmed, k) && hasFactValue(val)) {
      confirmed[k] = val;
    }
  }
  const nextStatus = canTransitionIntakeState(record.intakeStatus, 'CONFIRMED')
    ? 'CONFIRMED'
    : record.intakeStatus;

  return syncRecordProjections({
    ...record,
    userConfirmedFacts: confirmed,
    intakeStatus: nextStatus,
  });
}

// ---------------------------------------------------------------------------
// Currency, Display & Firestore Persistence Serialization Helpers
// ---------------------------------------------------------------------------

export function formatPaiseToInr(paise: number | null | undefined): string {
  if (typeof paise !== 'number' || !Number.isFinite(paise) || paise <= 0) {
    return 'Not specified';
  }
  const rupees = paise / 100;
  const hasFraction = paise % 100 !== 0;
  return `₹${rupees.toLocaleString('en-IN', {
    minimumFractionDigits: hasFraction ? 2 : 0,
    maximumFractionDigits: 2,
  })}`;
}

export function parseInrToPaise(input: string | number | null | undefined): number | null {
  if (typeof input === 'number') {
    if (!Number.isFinite(input) || input < 0) return null;
    // Heuristic: caller passing rupees float vs integer paise should use explicit helpers;
    // parseInrToPaise always expects INR rupees.
    const paise = Math.round(input * 100);
    return paise <= 1_000_000_000 ? paise : null;
  }
  if (typeof input !== 'string') return null;
  const cleaned = input.replace(/[₹,\s]/g, '').replace(/^(?:rs\.?|inr)/i, '');
  if (!cleaned || !/^\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const rupees = Number.parseFloat(cleaned);
  if (!Number.isFinite(rupees) || rupees < 0) return null;
  const paise = Math.round(rupees * 100);
  return paise <= 1_000_000_000 ? paise : null;
}

export function deriveDefaultAuthorityForCategory(category: GrievanceCategory): string {
  switch (category) {
    case 'Failed Payment':
      return 'Bank / UPI Payment Service Provider & RBI CMS';
    case 'Delayed Refund':
      return 'Merchant Grievance Officer / National Consumer Helpline';
    case 'Incorrect Billing':
      return 'Service Provider Billing Grievance Desk';
    case 'Consumer Dispute':
      return 'Seller Grievance Officer / National Consumer Helpline';
  }
}

export function buildCaseTitleFromRecord(record: StructuredGrievanceRecord): string {
  const category = record.category ?? 'Consumer Dispute';
  const merchant =
    record.merchant && record.merchant !== UNKNOWN_FACT ? record.merchant : null;
  const amount =
    typeof record.amountPaise === 'number' && record.amountPaise > 0
      ? formatPaiseToInr(record.amountPaise)
      : null;

  const parts: string[] = [category];
  if (merchant) parts.push(`— ${merchant}`);
  if (amount) parts.push(`(${amount})`);
  return parts.join(' ').slice(0, 240);
}

export function buildHumanReadableCaseSummary(
  record: StructuredGrievanceRecord,
  options?: { omitVoiceTranscript?: boolean }
): string {
  const omitVoiceTranscript = Boolean(options?.omitVoiceTranscript);
  const lines: string[] = [];
  const category = record.category ?? 'Consumer Dispute';
  lines.push(`Category: ${category}${record.subcategory && record.subcategory !== UNKNOWN_FACT ? ` (${record.subcategory})` : ''}`);

  if (record.merchant && record.merchant !== UNKNOWN_FACT) {
    lines.push(`Merchant / Provider: ${record.merchant}`);
  }
  if (typeof record.amountPaise === 'number' && record.amountPaise > 0) {
    lines.push(`Amount: ${formatPaiseToInr(record.amountPaise)}`);
  }
  if (typeof record.expectedAmountPaise === 'number' && record.expectedAmountPaise > 0) {
    lines.push(`Expected Amount: ${formatPaiseToInr(record.expectedAmountPaise)}`);
  }
  if (record.transactionReference && record.transactionReference !== UNKNOWN_FACT) {
    lines.push(`Reference: ${record.transactionReference}`);
  }
  if (!omitVoiceTranscript) {
    if (record.originalDescription.trim()) {
      lines.push(`Original Statement: ${redactSensitiveUserData(record.originalDescription.trim())}`);
    }
    if (
      record.translatedDescription &&
      record.translatedDescription.trim() &&
      record.translatedDescription.trim() !== record.originalDescription.trim()
    ) {
      lines.push(`English Translation: ${redactSensitiveUserData(record.translatedDescription.trim())}`);
    }
  } else {
    lines.push('Statement: Confirmed structured details saved (voice transcript omitted per privacy preference).');
  }
  if (record.previousResolutionAttempts && record.previousResolutionAttempts !== UNKNOWN_FACT) {
    lines.push(`Previous Attempts: ${record.previousResolutionAttempts}`);
  }
  if (record.desiredOutcome && record.desiredOutcome !== UNKNOWN_FACT) {
    lines.push(`Desired Outcome: ${record.desiredOutcome}`);
  }

  return lines.join('\n').slice(0, 3900);
}

const STRUCTURED_MARKER = 'RESOLVE_INTAKE_V1:';

export function buildPersistedIntakeSummary(
  record: StructuredGrievanceRecord,
  options?: { omitVoiceTranscript?: boolean }
): PersistedIntakeSummary {
  const omitVoiceTranscript = Boolean(options?.omitVoiceTranscript);
  const confirmedFacts: IntakeFactsMap = { ...record.userConfirmedFacts };
  return {
    schemaVersion: record.schemaVersion,
    category: record.category ?? 'Consumer Dispute',
    subcategory: record.subcategory,
    preferredLanguage: record.preferredLanguage,
    originalDescription: omitVoiceTranscript
      ? ''
      : redactSensitiveUserData(record.originalDescription).slice(0, 1000),
    translatedDescription: omitVoiceTranscript
      ? null
      : record.translatedDescription
        ? redactSensitiveUserData(record.translatedDescription).slice(0, 1000)
        : null,
    merchant: record.merchant,
    transactionReference: record.transactionReference,
    amountPaise: record.amountPaise,
    expectedAmountPaise: record.expectedAmountPaise,
    currency: 'INR',
    relevantDates: { ...record.relevantDates },
    confirmedFacts,
    missingInformation: [...record.missingInformation],
    previousResolutionAttempts: record.previousResolutionAttempts,
    desiredOutcome: record.desiredOutcome,
    confirmedAt: new Date().toISOString(),
  };
}

/**
 * Encodes a confirmed structured intake summary inside a Firestore timeline
 * details string (<= 3,900 chars) so it stays 100% compatible with existing
 * deployed Phase 2B firestore.rules without weakening or altering any rules.
 */
export function encodeStructuredIntakeTimelineDetails(
  summary: PersistedIntakeSummary
): string {
  const payload = JSON.stringify(summary);
  const full = `${STRUCTURED_MARKER}${payload}`;
  if (full.length <= 3900) {
    return full;
  }
  // Gracefully trim long descriptions if needed while keeping JSON valid
  const trimmed: PersistedIntakeSummary = {
    ...summary,
    originalDescription: summary.originalDescription.slice(0, 450),
    translatedDescription: summary.translatedDescription
      ? summary.translatedDescription.slice(0, 450)
      : null,
  };
  return `${STRUCTURED_MARKER}${JSON.stringify(trimmed)}`.slice(0, 3950);
}

/**
 * Parses a confirmed structured intake summary back from a Firestore timeline entry.
 */
export function decodeStructuredIntakeTimelineDetails(
  details: string | undefined | null
): PersistedIntakeSummary | null {
  if (!details || !details.startsWith(STRUCTURED_MARKER)) {
    return null;
  }
  try {
    const rawJson = details.slice(STRUCTURED_MARKER.length);
    const parsed = JSON.parse(rawJson) as Partial<PersistedIntakeSummary>;
    if (!parsed || !isValidGrievanceCategory(parsed.category)) {
      return null;
    }
    return {
      schemaVersion: typeof parsed.schemaVersion === 'string' ? parsed.schemaVersion : GRIEVANCE_SCHEMA_VERSION,
      category: parsed.category,
      subcategory: typeof parsed.subcategory === 'string' ? parsed.subcategory : null,
      preferredLanguage: isValidIntakeLanguage(parsed.preferredLanguage)
        ? parsed.preferredLanguage
        : 'en',
      originalDescription: typeof parsed.originalDescription === 'string' ? parsed.originalDescription : '',
      translatedDescription:
        typeof parsed.translatedDescription === 'string' ? parsed.translatedDescription : null,
      merchant: typeof parsed.merchant === 'string' ? parsed.merchant : null,
      transactionReference:
        typeof parsed.transactionReference === 'string' ? parsed.transactionReference : null,
      amountPaise:
        typeof parsed.amountPaise === 'number' && Number.isInteger(parsed.amountPaise)
          ? parsed.amountPaise
          : null,
      expectedAmountPaise:
        typeof parsed.expectedAmountPaise === 'number' && Number.isInteger(parsed.expectedAmountPaise)
          ? parsed.expectedAmountPaise
          : null,
      currency: 'INR',
      relevantDates: {
        transactionDate: parsed.relevantDates?.transactionDate ?? null,
        refundRequestDate: parsed.relevantDates?.refundRequestDate ?? null,
        purchaseDate: parsed.relevantDates?.purchaseDate ?? null,
        billingPeriod: parsed.relevantDates?.billingPeriod ?? null,
        promisedTimeline: parsed.relevantDates?.promisedTimeline ?? null,
      },
      confirmedFacts:
        parsed.confirmedFacts && typeof parsed.confirmedFacts === 'object'
          ? parsed.confirmedFacts
          : {},
      missingInformation: Array.isArray(parsed.missingInformation)
        ? (parsed.missingInformation as IntakeFactKey[])
        : [],
      previousResolutionAttempts:
        typeof parsed.previousResolutionAttempts === 'string'
          ? parsed.previousResolutionAttempts
          : null,
      desiredOutcome:
        typeof parsed.desiredOutcome === 'string' ? parsed.desiredOutcome : null,
      confirmedAt: typeof parsed.confirmedAt === 'string' ? parsed.confirmedAt : '',
    };
  } catch {
    return null;
  }
}

export function getFieldLabel(category: GrievanceCategory | null, key: IntakeFactKey): string {
  if (category) {
    const match = CATEGORY_FIELD_DEFINITIONS[category].find((d) => d.key === key);
    if (match) return match.label;
  }
  const fallback: Record<IntakeFactKey, string> = {
    subcategory: 'Subcategory',
    merchant: 'Merchant or provider',
    amountPaise: 'Amount',
    expectedAmountPaise: 'Expected amount',
    paymentMethod: 'Payment method',
    transactionReference: 'Transaction or order reference',
    invoiceOrOrderNumber: 'Order or invoice number',
    transactionDate: 'Transaction date',
    amountDebited: 'Debited from account',
    beneficiaryReceived: 'Received by merchant',
    refundRequestDate: 'Cancellation or refund date',
    promisedTimeline: 'Promised timeline',
    currentRefundStatus: 'Current refund status',
    billingPeriod: 'Billing period',
    discrepancyNature: 'Billing discrepancy',
    productOrService: 'Product or service',
    purchaseDate: 'Purchase date',
    problemNature: 'Nature of problem',
    previousAttempts: 'Previous attempts',
    desiredOutcome: 'Desired outcome',
  };
  return fallback[key] ?? key;
}

export function formatFactValueForDisplay(
  key: IntakeFactKey,
  value: IntakeFactValue | undefined
): string {
  if (value === undefined || value === null) return 'Not provided';
  if (value === UNKNOWN_FACT) return 'Not available / Unknown';
  if (key === 'amountPaise' || key === 'expectedAmountPaise') {
    return typeof value === 'number' ? formatPaiseToInr(value) : String(value);
  }
  if (typeof value === 'boolean') {
    return value ? 'Yes' : 'No';
  }
  return String(value);
}
