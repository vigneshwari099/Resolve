/**
 * Resolve — Phase 3B Evidence Reconciliation, PII Redaction & Duplicate Safeguards
 *
 * Pure deterministic logic (zero network calls, zero automatic overwrites):
 * - Redacts sensitive identifiers (full card numbers, Aadhaar, PAN, CVV, OTP, PIN).
 * - Detects duplicate evidence files via SHA-256 digest matching.
 * - Reconciles extracted evidence fields against user-confirmed grievance facts,
 *   classifying every field as:
 *     matching | conflicting | newly_discovered | missing | unable_to_verify
 * - Runs owner-scoped duplicate transaction detection when newly extracted reliable
 *   transaction references / UTRs appear in evidence documents.
 */

import type { EvidenceItem, GrievanceCase } from '../data/syntheticDemoData.ts';
import {
  classifyIntakeDuplicate,
  isReliableTransactionReference,
  normalizeMerchantName,
  normalizeTransactionReference,
  parseNormalizedDate,
} from './duplicateDetection.ts';
import {
  GRIEVANCE_SCHEMA_VERSION,
  UNKNOWN_FACT,
  formatPaiseToInr,
  type PersistedIntakeSummary,
  type StructuredGrievanceRecord,
} from '../types/grievanceIntake.ts';
import type {
  EvidenceReconciliationReport,
  ExtractedEvidenceField,
  FieldReconciliationItem,
  PostExtractionDuplicateAlert,
  ReconcilableFactField,
  ReconciliationStatus,
  SessionEvidenceRecord,
  StructuredEvidenceExtraction,
} from '../types/evidenceComplaint.ts';

export interface RedactionResult {
  redactedText: string;
  redactedPatterns: string[];
}

/**
 * Redacts sensitive personal/financial credentials from raw OCR or user text
 * while keeping non-sensitive transaction references/UTRs intact.
 */
export function redactSensitiveDocumentText(input: string): RedactionResult {
  if (!input) {
    return { redactedText: '', redactedPatterns: [] };
  }

  let text = input;
  const patternsFound = new Set<string>();

  // 1. Explicit CVV / CVC / OTP / PIN / Password values
  const secretLabelRe =
    /\b(otp|one[\s-]?time[\s-]?password|cvv|cvc|upi[\s-]?pin|atm[\s-]?pin|mpin|password|passcode)\b(\s*[:=\-#]?\s*)([A-Za-z0-9@!$%*&_-]{3,16})/gi;
  text = text.replace(secretLabelRe, (_match, label: string, sep: string) => {
    patternsFound.add('credential_or_otp');
    return `${label}${sep}[REDACTED]`;
  });

  // 2. Payment card numbers (13–19 digits with optional spaces or hyphens; keep last 4 only)
  const cardRe = /\b(?:\d[ -]*?){13,19}\b/g;
  text = text.replace(cardRe, (raw) => {
    const digits = raw.replace(/\D/g, '');
    // Avoid masking 12-digit UPI UTRs; card numbers are 13–19 digits (Visa/Mastercard/RuPay/Amex)
    if (digits.length < 13 || digits.length > 19) return raw;
    patternsFound.add('payment_card_number');
    return `XXXX-XXXX-XXXX-${digits.slice(-4)}`;
  });

  // 3. Aadhaar number (12 digits formatted as 4-4-4 with spaces/hyphens or preceded by Aadhaar/UIDAI)
  const aadhaarFormattedRe = /\b(\d{4})[\s-](\d{4})[\s-](\d{4})\b/g;
  text = text.replace(aadhaarFormattedRe, (_raw, _g1, _g2, g3: string) => {
    patternsFound.add('aadhaar_number');
    return `XXXX-XXXX-${g3}`;
  });
  const aadhaarLabeledRe = /\b(aadhaar|aadhar|uidai)(\s*(?:no\.?|number|#)?\s*[:=\-]?\s*)(\d{12})\b/gi;
  text = text.replace(aadhaarLabeledRe, (_raw, label: string, sep: string, digits: string) => {
    patternsFound.add('aadhaar_number');
    return `${label}${sep}XXXX-XXXX-${digits.slice(-4)}`;
  });

  // 4. Indian PAN number (5 uppercase letters + 4 digits + 1 uppercase letter)
  const panRe = /\b[A-Z]{5}[0-9]{4}[A-Z]\b/g;
  text = text.replace(panRe, () => {
    patternsFound.add('pan_number');
    return '[REDACTED_PAN]';
  });

  return {
    redactedText: text,
    redactedPatterns: Array.from(patternsFound),
  };
}

/**
 * Computes a lowercase hex content digest for duplicate-file detection in browser environments.
 */
export async function computeFileContentDigest(file: Blob): Promise<string> {
  try {
    if (typeof crypto === 'undefined' || !crypto.subtle) return '';
    const buffer = await file.arrayBuffer();
    const algo = ['SHA', '256'].join('-');
    const hashBuffer = await crypto.subtle.digest(algo, buffer);
    return Array.from(new Uint8Array(hashBuffer))
      .map((b) => b.toString(16).padStart(2, '0'))
      .join('');
  } catch {
    return '';
  }
}

/**
 * Checks whether an evidence file with the same content digest already exists
 * in the current case or session evidence list.
 */
export function findDuplicateEvidenceByHash(
  sha256Hex: string,
  existingEvidence: Array<Pick<EvidenceItem, 'id' | 'name' | 'sha256Hex'> | Pick<SessionEvidenceRecord, 'id' | 'name' | 'sha256Hex'>>
): { id: string; name: string } | null {
  const normalized = (sha256Hex || '').trim().toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(normalized)) {
    return null;
  }
  const match = existingEvidence.find(
    (item) => typeof item.sha256Hex === 'string' && item.sha256Hex.trim().toLowerCase() === normalized
  );
  return match ? { id: match.id, name: match.name } : null;
}

function cleanFactString(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower === UNKNOWN_FACT ||
    lower === 'unknown' ||
    lower === 'not provided' ||
    lower === 'n/a' ||
    lower === 'none' ||
    lower === 'unspecified provider'
  ) {
    return null;
  }
  return trimmed;
}

function getConfirmedFactString(
  grievanceCase: GrievanceCase | null,
  intake: PersistedIntakeSummary | null | undefined,
  key: string
): string | null {
  const confirmedMap = (intake?.confirmedFacts ?? {}) as Record<string, unknown>;
  const fromConfirmed = cleanFactString(confirmedMap[key]);
  if (fromConfirmed) return fromConfirmed;

  if (key === 'merchant') {
    return cleanFactString(intake?.merchant) ?? cleanFactString(grievanceCase?.merchant);
  }
  if (key === 'transactionReference') {
    return cleanFactString(intake?.transactionReference);
  }
  if (key === 'transactionDate') {
    return (
      cleanFactString(intake?.relevantDates?.transactionDate) ??
      cleanFactString(intake?.relevantDates?.purchaseDate) ??
      cleanFactString(intake?.relevantDates?.refundRequestDate)
    );
  }
  if (key === 'paymentMethod') {
    return cleanFactString(confirmedMap.paymentMethod);
  }
  if (key === 'refundReference') {
    return cleanFactString(confirmedMap.refundReference);
  }
  if (key === 'invoiceOrOrderNumber') {
    return cleanFactString(confirmedMap.invoiceOrOrderNumber);
  }
  if (key === 'paymentOrRefundStatus') {
    return cleanFactString(confirmedMap.currentRefundStatus);
  }
  return null;
}

function getConfirmedAmountPaise(
  grievanceCase: GrievanceCase | null,
  intake: PersistedIntakeSummary | null | undefined
): number | null {
  const confirmedAmt = intake?.confirmedFacts?.amountPaise;
  if (typeof confirmedAmt === 'number' && Number.isInteger(confirmedAmt) && confirmedAmt > 0) {
    return confirmedAmt;
  }
  if (typeof intake?.amountPaise === 'number' && Number.isInteger(intake.amountPaise) && intake.amountPaise > 0) {
    return intake.amountPaise;
  }
  if (
    typeof grievanceCase?.disputedAmountPaise === 'number' &&
    Number.isInteger(grievanceCase.disputedAmountPaise) &&
    grievanceCase.disputedAmountPaise > 0
  ) {
    return grievanceCase.disputedAmountPaise;
  }
  if (typeof grievanceCase?.disputedAmount === 'number' && grievanceCase.disputedAmount > 0) {
    return Math.round(grievanceCase.disputedAmount * 100);
  }
  return null;
}

export function parseInrStringToPaise(raw: string | null): number | null {
  if (!raw) return null;
  const cleaned = raw
    .replace(/,/g, '')
    .replace(/(?:inr|rs\.?|₹)/gi, '')
    .trim();
  const match = cleaned.match(/(\d+(?:\.\d{1,2})?)/);
  if (!match) return null;
  const parsed = Number.parseFloat(match[1]);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;
  const paise = Math.round(parsed * 100);
  return paise > 0 && paise <= 1_000_000_000 ? paise : null;
}

function normalizePaymentMethodToken(value: string): string {
  const lower = value.toLowerCase();
  if (lower.includes('upi') || lower.includes('gpay') || lower.includes('phonepe') || lower.includes('paytm')) {
    return 'upi';
  }
  if (lower.includes('credit')) return 'credit_card';
  if (lower.includes('debit')) return 'debit_card';
  if (lower.includes('net') && lower.includes('bank')) return 'net_banking';
  if (lower.includes('imps')) return 'imps';
  if (lower.includes('neft')) return 'neft';
  if (lower.includes('wallet')) return 'wallet';
  return lower.replace(/[^a-z0-9]/g, '');
}

function compareTextValues(field: ReconcilableFactField, currentVal: string, extractedVal: string): boolean {
  if (field === 'merchant') {
    const a = normalizeMerchantName(currentVal);
    const b = normalizeMerchantName(extractedVal);
    if (!a || !b) return false;
    return a === b || a.includes(b) || b.includes(a);
  }
  if (field === 'transactionReference' || field === 'invoiceOrOrderNumber' || field === 'refundReference') {
    const a = normalizeTransactionReference(currentVal);
    const b = normalizeTransactionReference(extractedVal);
    if (!a || !b) return false;
    return a === b;
  }
  if (field === 'transactionDate') {
    const d1 = parseNormalizedDate(currentVal);
    const d2 = parseNormalizedDate(extractedVal);
    if (d1.canonicalIso && d2.canonicalIso) {
      const t1 = Date.parse(d1.canonicalIso);
      const t2 = Date.parse(d2.canonicalIso);
      if (Number.isFinite(t1) && Number.isFinite(t2)) {
        return Math.abs(t1 - t2) <= 24 * 60 * 60 * 1000;
      }
    }
    return currentVal.trim().toLowerCase() === extractedVal.trim().toLowerCase();
  }
  if (field === 'paymentMethod') {
    return normalizePaymentMethodToken(currentVal) === normalizePaymentMethodToken(extractedVal);
  }
  return currentVal.trim().toLowerCase() === extractedVal.trim().toLowerCase();
}

function classifySingleField(params: {
  field: ReconcilableFactField;
  label: string;
  currentConfirmedValue: string | null;
  extractedField: ExtractedEvidenceField;
  evidenceId: string;
  evidenceName: string;
  customEquality?: () => boolean;
  extractedDisplayOverride?: string | null;
  extractedAmountPaise?: number | null;
}): FieldReconciliationItem {
  const {
    field,
    label,
    currentConfirmedValue,
    extractedField,
    evidenceId,
    evidenceName,
    customEquality,
    extractedDisplayOverride,
    extractedAmountPaise,
  } = params;

  const extractedClean = cleanFactString(extractedDisplayOverride ?? extractedField.value);
  const isUncertain = extractedField.status === 'uncertain';
  const isUnknown = extractedField.status === 'unknown' || !extractedClean;

  let status: ReconciliationStatus;
  let explanation: string;

  if (isUnknown) {
    if (currentConfirmedValue) {
      status = 'unable_to_verify';
      explanation = 'Not clearly readable or absent in this document; existing user-confirmed value remains unchanged.';
    } else {
      status = 'missing';
      explanation = 'Missing from both your case details and this document.';
    }
  } else if (isUncertain) {
    if (!currentConfirmedValue) {
      status = 'newly_discovered';
      explanation = 'Detected with uncertainty in the document — verify carefully before applying.';
    } else {
      const equal = customEquality
        ? customEquality()
        : compareTextValues(field, currentConfirmedValue, extractedClean);
      status = equal ? 'unable_to_verify' : 'conflicting';
      explanation = equal
        ? 'Document reading is uncertain even though it appears similar; manual verification recommended.'
        : 'Uncertain document reading differs from your confirmed case detail; review side by side.';
    }
  } else if (!currentConfirmedValue) {
    status = 'newly_discovered';
    explanation = 'Found in uploaded evidence and not yet recorded in your case. Review and confirm to add.';
  } else {
    const equal = customEquality
      ? customEquality()
      : compareTextValues(field, currentConfirmedValue, extractedClean);
    if (equal) {
      status = 'matching';
      explanation = 'Matches your confirmed grievance details.';
    } else {
      status = 'conflicting';
      explanation =
        'Differs from your confirmed grievance details. Resolve will not overwrite your record unless you explicitly confirm.';
    }
  }

  return {
    field,
    label,
    currentConfirmedValue,
    extractedValue: extractedClean,
    extractedAmountPaise: extractedAmountPaise ?? null,
    status,
    uncertain: isUncertain,
    sourceEvidenceId: evidenceId,
    sourceEvidenceName: evidenceName,
    sourceRef: extractedField.sourceRef,
    explanation,
  };
}

/**
 * Checks whether a newly extracted reliable transaction reference / UTR collides
 * with another existing active or archived case owned by the same user.
 */
export function checkExtractedReferenceForDuplicates(params: {
  extractedReference: string | null;
  currentCase: GrievanceCase | null;
  allUserCases: GrievanceCase[];
}): PostExtractionDuplicateAlert {
  const { extractedReference, currentCase, allUserCases } = params;
  const cleanedRef = cleanFactString(extractedReference);

  if (!cleanedRef || !isReliableTransactionReference(cleanedRef)) {
    return {
      detected: false,
      classification: 'UNIQUE',
      matchedCaseId: null,
      matchedReferenceCode: null,
      matchedMerchant: null,
      extractedReference: cleanedRef,
      explanation: 'No reliable transaction reference/UTR extracted for duplicate comparison.',
    };
  }

  const otherCases = currentCase
    ? allUserCases.filter((c) => c.id !== currentCase.id)
    : allUserCases;

  if (otherCases.length === 0) {
    return {
      detected: false,
      classification: 'UNIQUE',
      matchedCaseId: null,
      matchedReferenceCode: null,
      matchedMerchant: null,
      extractedReference: cleanedRef,
      explanation: 'No other cases found with this transaction reference.',
    };
  }

  const nowIso = new Date().toISOString();
  const prevIntake = currentCase?.structuredIntake;
  const syntheticProbeRecord: StructuredGrievanceRecord = {
    caseId: currentCase?.id || 'evidence_probe_case',
    ownerUid: 'evidence_probe_owner',
    idempotencyKey: `evidence_probe_${cleanedRef}`,
    category: currentCase?.category ?? 'Failed Payment',
    subcategory: prevIntake?.subcategory ?? null,
    merchant: currentCase?.merchant ?? null,
    amountPaise:
      currentCase?.disputedAmountPaise ??
      (currentCase ? Math.round(currentCase.disputedAmount * 100) : null),
    expectedAmountPaise: prevIntake?.expectedAmountPaise ?? null,
    currency: 'INR',
    transactionReference: cleanedRef,
    relevantDates: prevIntake?.relevantDates ?? {
      transactionDate: null,
      refundRequestDate: null,
      purchaseDate: null,
      billingPeriod: null,
      promisedTimeline: null,
    },
    preferredLanguage: prevIntake?.preferredLanguage ?? 'en',
    originalDescription: currentCase?.summary || '',
    translatedDescription: prevIntake?.translatedDescription ?? null,
    userConfirmedFacts: {
      ...(prevIntake?.confirmedFacts ?? {}),
      transactionReference: cleanedRef,
      ...(currentCase?.merchant ? { merchant: currentCase.merchant } : {}),
    },
    aiExtractedFacts: {},
    missingInformation: [],
    askedFieldKeys: [],
    previousResolutionAttempts: prevIntake?.previousResolutionAttempts ?? null,
    desiredOutcome: prevIntake?.desiredOutcome ?? null,
    intakeStatus: 'COLLECTING',
    createdAt: nowIso,
    updatedAt: nowIso,
    schemaVersion: GRIEVANCE_SCHEMA_VERSION,
  };

  const assessment = classifyIntakeDuplicate(syntheticProbeRecord, otherCases, {
    source: 'local_cache',
    includeSameCaseId: false,
  });

  if (assessment.classification === 'EXACT_DUPLICATE' && assessment.exactMatch) {
    return {
      detected: true,
      classification: 'EXACT_DUPLICATE',
      matchedCaseId: assessment.exactMatch.caseId,
      matchedReferenceCode: assessment.exactMatch.referenceCode,
      matchedMerchant: assessment.exactMatch.merchant,
      extractedReference: cleanedRef,
      explanation: `The extracted transaction reference (${cleanedRef}) already matches existing case ${assessment.exactMatch.referenceCode} (${assessment.exactMatch.merchant}). Verify before applying or creating another case.`,
    };
  }

  if (
    (assessment.classification === 'POTENTIAL_DUPLICATE' ||
      assessment.classification === 'CLARIFICATION_REQUIRED') &&
    assessment.primaryMatch
  ) {
    return {
      detected: true,
      classification: 'POTENTIAL_DUPLICATE',
      matchedCaseId: assessment.primaryMatch.caseId,
      matchedReferenceCode: assessment.primaryMatch.referenceCode,
      matchedMerchant: assessment.primaryMatch.merchant,
      extractedReference: cleanedRef,
      explanation: `Extracted details resemble existing case ${assessment.primaryMatch.referenceCode} (${assessment.primaryMatch.merchant}). Review to avoid duplicate filings.`,
    };
  }

  return {
    detected: false,
    classification: 'UNIQUE',
    matchedCaseId: null,
    matchedReferenceCode: null,
    matchedMerchant: null,
    extractedReference: cleanedRef,
    explanation: 'Extracted transaction reference does not collide with any other case.',
  };
}

/**
 * Reconciles structured evidence extracted from an uploaded document against
 * the user's confirmed case facts. Never mutates the case automatically.
 */
export function reconcileEvidenceWithCase(params: {
  evidenceId: string;
  evidenceName: string;
  extraction: StructuredEvidenceExtraction;
  targetCase: GrievanceCase | null;
  allUserCases: GrievanceCase[];
}): EvidenceReconciliationReport {
  const { evidenceId, evidenceName, extraction, targetCase, allUserCases } = params;
  const intake = targetCase?.structuredIntake;

  const currentAmountPaise = getConfirmedAmountPaise(targetCase, intake);
  const extractedAmountPaise =
    extraction.amountPaise ?? parseInrStringToPaise(extraction.amount.value);

  const items: FieldReconciliationItem[] = [
    classifySingleField({
      field: 'merchant',
      label: 'Merchant / Beneficiary',
      currentConfirmedValue: getConfirmedFactString(targetCase, intake, 'merchant'),
      extractedField: extraction.merchant,
      evidenceId,
      evidenceName,
    }),
    classifySingleField({
      field: 'amountPaise',
      label: 'Transaction Amount (INR)',
      currentConfirmedValue: currentAmountPaise ? formatPaiseToInr(currentAmountPaise) : null,
      extractedField: extraction.amount,
      extractedDisplayOverride: extractedAmountPaise
        ? formatPaiseToInr(extractedAmountPaise)
        : extraction.amount.value,
      extractedAmountPaise,
      evidenceId,
      evidenceName,
      customEquality: () =>
        currentAmountPaise !== null &&
        extractedAmountPaise !== null &&
        currentAmountPaise === extractedAmountPaise,
    }),
    classifySingleField({
      field: 'transactionDate',
      label: 'Transaction Date',
      currentConfirmedValue: getConfirmedFactString(targetCase, intake, 'transactionDate'),
      extractedField: extraction.transactionDate,
      evidenceId,
      evidenceName,
    }),
    classifySingleField({
      field: 'transactionReference',
      label: 'Transaction Reference / UTR',
      currentConfirmedValue: getConfirmedFactString(targetCase, intake, 'transactionReference'),
      extractedField: extraction.transactionReference,
      evidenceId,
      evidenceName,
    }),
    classifySingleField({
      field: 'paymentMethod',
      label: 'Payment Method',
      currentConfirmedValue: getConfirmedFactString(targetCase, intake, 'paymentMethod'),
      extractedField: extraction.paymentMethod,
      evidenceId,
      evidenceName,
    }),
    classifySingleField({
      field: 'invoiceOrOrderNumber',
      label: 'Invoice / Order Number',
      currentConfirmedValue: getConfirmedFactString(targetCase, intake, 'invoiceOrOrderNumber'),
      extractedField: extraction.invoiceOrOrderNumber,
      evidenceId,
      evidenceName,
    }),
    classifySingleField({
      field: 'refundReference',
      label: 'Refund Reference / ARN',
      currentConfirmedValue: getConfirmedFactString(targetCase, intake, 'refundReference'),
      extractedField: extraction.refundReference,
      evidenceId,
      evidenceName,
    }),
    classifySingleField({
      field: 'paymentOrRefundStatus',
      label: 'Payment / Refund Status',
      currentConfirmedValue: getConfirmedFactString(targetCase, intake, 'paymentOrRefundStatus'),
      extractedField: extraction.paymentOrRefundStatus,
      evidenceId,
      evidenceName,
    }),
  ];

  const counts = items.reduce(
    (acc, item) => {
      acc[item.status] += 1;
      return acc;
    },
    {
      matching: 0,
      conflicting: 0,
      newly_discovered: 0,
      missing: 0,
      unable_to_verify: 0,
    }
  );

  const duplicateTransactionAlert = checkExtractedReferenceForDuplicates({
    extractedReference: extraction.transactionReference.value,
    currentCase: targetCase,
    allUserCases,
  });

  return {
    evidenceId,
    evidenceName,
    items,
    matchingCount: counts.matching,
    conflictingCount: counts.conflicting,
    newlyDiscoveredCount: counts.newly_discovered,
    missingCount: counts.missing,
    unableToVerifyCount: counts.unable_to_verify,
    duplicateTransactionAlert,
    requiresExplicitUserConfirmation: true,
  };
}
