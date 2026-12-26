/**
 * Owner-Scoped Duplicate Detection, 3-Way Intake Classification & Legacy Reconciliation
 *
 * Detects exact and potential duplicate grievances using normalized owner-scoped
 * matching across transaction reference/UTR, merchant/beneficiary, integer paise
 * amount, transaction date, payment method, and grievance category.
 *
 * Design principles:
 * - Never auto-merges, auto-archives, or auto-deletes any grievance case.
 * - Classifies every intake into EXACT_DUPLICATE, POTENTIAL_DUPLICATE, or UNIQUE.
 * - EXACT_DUPLICATE blocks duplicate case creation and routes the user to the
 *   existing retained case (following duplicateOfCaseId when matched via an
 *   archived record).
 * - POTENTIAL_DUPLICATE surfaces a side-by-side comparison so the user can open
 *   the existing case or explicitly confirm a separate transaction.
 * - Legacy duplicate reconciliation groups active cases even when transaction
 *   references are missing/placeholder or dates differ in format, prioritizing
 *   cases that already retain archived duplicates.
 * - Generates privacy-safe salted SHA-256 lock IDs (zero raw UTR/PII stored).
 */

import type { GrievanceCase } from '@/src/data/syntheticDemoData';
import {
  UNKNOWN_FACT,
  formatPaiseToInr,
  type GrievanceCategory,
  type StructuredGrievanceRecord,
} from '@/src/types/grievanceIntake';

export type DuplicateMatchKind =
  | 'same_intake_session'
  | 'exact_reference'
  | 'same_order_item'
  | 'matching_details'
  | 'legacy_missing_reference'
  | 'legacy_mismatched_reference';

export type DuplicateClassification =
  | 'EXACT_DUPLICATE'
  | 'CLARIFICATION_REQUIRED'
  | 'POTENTIAL_DUPLICATE'
  | 'UNIQUE';

export type ClarificationIdentifierKey =
  | 'transactionReference'
  | 'orderNumber'
  | 'affectedItem'
  | 'transactionDate';

export interface PotentialDuplicateMatch {
  caseId: string;
  referenceCode: string;
  merchant: string;
  category: GrievanceCategory;
  amountPaise: number;
  transactionReference: string | null;
  orderNumber?: string | null;
  affectedItem?: string | null;
  transactionDate: string | null;
  paymentMethod: string | null;
  status: GrievanceCase['status'];
  createdAt: string;
  matchKind: DuplicateMatchKind;
  classification: Exclude<DuplicateClassification, 'UNIQUE'>;
  matchedFields: string[];
  explanation: string;
  matchedViaArchived?: boolean;
  viaArchivedCaseId?: string | null;
  viaArchivedReferenceCode?: string | null;
}

export interface IntakeDuplicateAssessment {
  classification: DuplicateClassification;
  matches: PotentialDuplicateMatch[];
  exactMatch: PotentialDuplicateMatch | null;
  primaryMatch: PotentialDuplicateMatch | null;
  reliableLockId: string | null;
  lookupLockIds?: string[];
  requiresClarification?: boolean;
  missingDistinguishingIdentifiers?: ClarificationIdentifierKey[];
  checkedCaseCount: number;
  source: 'local_cache' | 'firestore_live' | 'cached_fallback';
}

export interface DuplicateCaseComparisonItem {
  caseId: string;
  referenceCode: string;
  merchant: string;
  category: GrievanceCategory;
  amountPaise: number;
  transactionReference: string | null;
  hasReliableReference: boolean;
  transactionDate: string | null;
  paymentMethod: string | null;
  status: GrievanceCase['status'];
  createdAt: string;
  cleanable: boolean;
  retainedArchivedRefs: string[];
}

export interface DuplicateCaseGroup {
  groupKey: string;
  merchant: string;
  category: GrievanceCategory;
  amountPaise: number;
  transactionReference: string | null;
  transactionDate: string | null;
  matchKind: DuplicateMatchKind;
  cases: GrievanceCase[];
  caseDetails: Record<string, DuplicateCaseComparisonItem>;
  retainedArchivedByCaseId: Record<string, Array<{ id: string; referenceCode: string }>>;
  missingReferenceCount: number;
  recommendedKeepCaseId: string;
  cleanableDuplicateIds: string[];
}

export interface DashboardCaseMetrics {
  activeCount: number;
  resolvedCount: number;
  archivedCount: number;
  visibleTotalCount: number;
  storedTotalCount: number;
  totalCount: number;
  disputedTotalRupees: number;
  disputedTotalPaise: number;
  recoveredTotalRupees: number;
  recoveredTotalPaise: number;
  actionNeededCount: number;
}

// ---------------------------------------------------------------------------
// Pure-TypeScript Synchronous SHA-256 (FIPS 180-4) for Deterministic Lock IDs
// ---------------------------------------------------------------------------

const SHA256_K = new Uint32Array([
  0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
  0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
  0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
  0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
  0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
  0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
  0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
  0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2,
]);

function utf8ToBytes(str: string): Uint8Array {
  if (typeof TextEncoder !== 'undefined') {
    return new TextEncoder().encode(str);
  }
  const bytes: number[] = [];
  for (let i = 0; i < str.length; i++) {
    let code = str.charCodeAt(i);
    if (code < 0x80) {
      bytes.push(code);
    } else if (code < 0x800) {
      bytes.push(0xc0 | (code >> 6), 0x80 | (code & 0x3f));
    } else if (code >= 0xd800 && code <= 0xdbff && i + 1 < str.length) {
      const next = str.charCodeAt(++i);
      code = 0x10000 + (((code & 0x3ff) << 10) | (next & 0x3ff));
      bytes.push(
        0xf0 | (code >> 18),
        0x80 | ((code >> 12) & 0x3f),
        0x80 | ((code >> 6) & 0x3f),
        0x80 | (code & 0x3f)
      );
    } else {
      bytes.push(0xe0 | (code >> 12), 0x80 | ((code >> 6) & 0x3f), 0x80 | (code & 0x3f));
    }
  }
  return new Uint8Array(bytes);
}

export function sha256Hex(input: string): string {
  const data = utf8ToBytes(input);
  const bitLen = data.length * 8;
  const paddedLen = Math.ceil((data.length + 9) / 64) * 64;
  const padded = new Uint8Array(paddedLen);
  padded.set(data);
  padded[data.length] = 0x80;

  const view = new DataView(padded.buffer);
  const highBits = Math.floor(bitLen / 0x100000000);
  const lowBits = bitLen >>> 0;
  view.setUint32(paddedLen - 8, highBits, false);
  view.setUint32(paddedLen - 4, lowBits, false);

  let h0 = 0x6a09e667;
  let h1 = 0xbb67ae85;
  let h2 = 0x3c6ef372;
  let h3 = 0xa54ff53a;
  let h4 = 0x510e527f;
  let h5 = 0x9b05688c;
  let h6 = 0x1f83d9ab;
  let h7 = 0x5be0cd19;

  const w = new Uint32Array(64);

  for (let offset = 0; offset < paddedLen; offset += 64) {
    for (let i = 0; i < 16; i++) {
      w[i] = view.getUint32(offset + i * 4, false);
    }
    for (let i = 16; i < 64; i++) {
      const s0 =
        ((w[i - 15] >>> 7) | (w[i - 15] << 25)) ^
        ((w[i - 15] >>> 18) | (w[i - 15] << 14)) ^
        (w[i - 15] >>> 3);
      const s1 =
        ((w[i - 2] >>> 17) | (w[i - 2] << 15)) ^
        ((w[i - 2] >>> 19) | (w[i - 2] << 13)) ^
        (w[i - 2] >>> 10);
      w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
    }

    let a = h0;
    let b = h1;
    let c = h2;
    let d = h3;
    let e = h4;
    let f = h5;
    let g = h6;
    let h = h7;

    for (let i = 0; i < 64; i++) {
      const S1 = ((e >>> 6) | (e << 26)) ^ ((e >>> 11) | (e << 21)) ^ ((e >>> 25) | (e << 7));
      const ch = (e & f) ^ (~e & g);
      const temp1 = (h + S1 + ch + SHA256_K[i] + w[i]) >>> 0;
      const S0 = ((a >>> 2) | (a << 30)) ^ ((a >>> 13) | (a << 19)) ^ ((a >>> 22) | (a << 10));
      const maj = (a & b) ^ (a & c) ^ (b & c);
      const temp2 = (S0 + maj) >>> 0;

      h = g;
      g = f;
      f = e;
      e = (d + temp1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temp1 + temp2) >>> 0;
    }

    h0 = (h0 + a) >>> 0;
    h1 = (h1 + b) >>> 0;
    h2 = (h2 + c) >>> 0;
    h3 = (h3 + d) >>> 0;
    h4 = (h4 + e) >>> 0;
    h5 = (h5 + f) >>> 0;
    h6 = (h6 + g) >>> 0;
    h7 = (h7 + h) >>> 0;
  }

  return [h0, h1, h2, h3, h4, h5, h6, h7]
    .map((n) => n.toString(16).padStart(8, '0'))
    .join('');
}

// ---------------------------------------------------------------------------
// Multilingual Digit, Merchant, Transaction Reference, Date & Payment Normalization
// ---------------------------------------------------------------------------

const INDIC_DIGIT_BASES = [
  0x0966, // Devanagari (Hindi / Marathi)
  0x09e6, // Bengali
  0x0a66, // Gurmukhi (Punjabi)
  0x0ae6, // Gujarati
  0x0b66, // Odia
  0x0be6, // Tamil
  0x0c66, // Telugu
  0x0ce6, // Kannada
  0x0d66, // Malayalam
];

export function normalizeIndicDigits(value: string): string {
  if (!value) return '';
  let out = '';
  for (let i = 0; i < value.length; i++) {
    const code = value.charCodeAt(i);
    let converted: string | null = null;
    for (const base of INDIC_DIGIT_BASES) {
      if (code >= base && code <= base + 9) {
        converted = String(code - base);
        break;
      }
    }
    out += converted ?? value[i];
  }
  return out;
}

const GENERIC_MERCHANTS = new Set([
  '',
  'unknown',
  'unspecified provider',
  'unspecified',
  'merchant',
  'store',
  'company',
  'provider',
  'vendor',
  'seller',
  'n/a',
  'na',
  'none',
  'nil',
  'not available',
  'not provided',
  'not shared',
  'not known',
  'not recorded',
]);

const MERCHANT_LEGAL_SUFFIX_RE =
  /\b(?:private limited|pvt ltd|pvt|limited|ltd|incorporated|inc|llp|llc|corp|corporation|india)\b/g;

export function normalizeMerchantName(value: string | null | undefined): string {
  if (!value || value === UNKNOWN_FACT) return '';
  const digitsNormalized = normalizeIndicDigits(value.normalize('NFKC')).toLowerCase();
  const base = digitsNormalized
    .replace(
      /[^a-z0-9\u0900-\u097f\u0980-\u09ff\u0a00-\u0a7f\u0a80-\u0aff\u0b00-\u0b7f\u0b80-\u0bff\u0c00-\u0c7f\u0c80-\u0cff\u0d00-\u0d7f\s]/g,
      ' '
    )
    .replace(/\s+/g, ' ')
    .trim();
  if (!base || GENERIC_MERCHANTS.has(base)) return '';

  const withoutLegal = base.replace(MERCHANT_LEGAL_SUFFIX_RE, ' ').replace(/\s+/g, ' ').trim();
  const finalNorm = withoutLegal.length >= 2 ? withoutLegal : base;
  return GENERIC_MERCHANTS.has(finalNorm) ? '' : finalNorm;
}

const REFERENCE_PLACEHOLDERS = new Set([
  'unknown',
  'none',
  'nil',
  'null',
  'na',
  'notavailable',
  'notprovided',
  'notshared',
  'notknown',
  'notrecorded',
  'notsure',
  'donthave',
  'donothave',
  'haveno',
  'noreference',
  'noref',
  'noutr',
  'noid',
  'noneavailable',
  'unavailable',
  'missing',
  'pending',
  'notapplicable',
  'unspecified',
  'tbd',
  'upi',
  'card',
  'bank',
  'netbanking',
  'wallet',
  'cash',
  'gpay',
  'googlepay',
  'phonepe',
  'paytm',
  'bhim',
  'online',
  'failed',
  'payment',
  'refund',
  'transaction',
  'reference',
  'order',
  'utr',
  'rrn',
  'txnid',
  'orderid',
]);

const REFERENCE_PREFIX_RE =
  /^(?:utrno|utrnumber|utrid|utr|rrnno|rrn|refno|refnum|referenceid|referenceno|ref|txnid|txnno|txn|transactionid|transactionno|orderid|orderno|order|paymentid|payid|id)\s*[:#-]?\s*/i;

const REFERENCE_TRAILING_NOISE_RE =
  /\s*(?:\((?:upi|gpay|google\s*pay|phonepe|paytm|bhim|card|netbanking|neft|imps|rtgs|wallet)\)|(?:via|through|using|on)\s+(?:upi|gpay|google\s*pay|phonepe|paytm|bhim|card|netbanking|neft|imps|rtgs|wallet))\s*$/i;

const REFERENCE_NON_ID_PHRASE_RE =
  /\b(?:not\s+available|not\s+provided|not\s+recorded|not\s+shared|not\s+sure|don'?t\s+have|do\s+not\s+have|no\s+utr|no\s+ref|no\s+reference|yesterday|today|rupees?|debited|failed\s+payment)\b/i;

const RESOLVE_CASE_REF_RE = /^rs[-_\s]?20\d{2}[-_\s]?\d{4,8}$/i;
const CURRENCY_AMOUNT_REF_RE =
  /^(?:(?:rs\.?|inr|rupees?|₹)\s*\d[\d,]*(?:\.\d{1,2})?|\d{1,3}(?:,\d{2,3})+(?:\.\d{1,2})?)$/i;

/**
 * Normalizes a transaction reference / UTR / RRN / Order ID while filtering out
 * placeholder phrases ("Not provided", "Don't have", "UPI", etc.), dates,
 * currency amounts, Resolve's own RS-YYYY case codes, and natural-language
 * sentences, while canonicalizing multilingual digits and label prefixes.
 */
export function normalizeTransactionReference(value: string | null | undefined): string | null {
  if (!value || value === UNKNOWN_FACT) return null;
  const rawNormalized = normalizeIndicDigits(value.normalize('NFKC')).trim();
  if (!rawNormalized) return null;

  // Reject Resolve's own generated case reference codes (e.g. RS-2026-397678)
  if (RESOLVE_CASE_REF_RE.test(rawNormalized)) {
    return null;
  }

  // Reject pure currency / formatted amount strings (e.g. "₹2,499", "INR 2499", "2,499.00")
  if (CURRENCY_AMOUNT_REF_RE.test(rawNormalized)) {
    return null;
  }

  // Reject date strings (e.g. "24 Dec 2026", "2026-12-24", "24/12/2026")
  if (parseNormalizedDate(rawNormalized).canonicalIso !== null) {
    return null;
  }

  // Reject natural-language disclaimer sentences (e.g. "Don't have UTR for 2499")
  if (REFERENCE_NON_ID_PHRASE_RE.test(rawNormalized)) {
    return null;
  }

  const normalizedInput = rawNormalized.replace(REFERENCE_TRAILING_NOISE_RE, '').trim();
  if (!normalizedInput) return null;

  // Reject free-form sentences (3+ space-separated words) unless explicitly prefixed with a clean token
  const wordTokens = normalizedInput.split(/\s+/).filter(Boolean);
  if (wordTokens.length >= 3 && !REFERENCE_PREFIX_RE.test(normalizedInput)) {
    return null;
  }

  const compactAll = normalizedInput.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (compactAll.length < 4 || REFERENCE_PLACEHOLDERS.has(compactAll)) {
    return null;
  }

  // Strip explicit label prefixes like "UTR:", "Ref #", "RRN ", "Order ID " when
  // the remaining core still looks like a real identifier (>= 6 chars with >= 4 digits).
  const prefixStripped = normalizedInput
    .replace(REFERENCE_PREFIX_RE, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

  const digitCountStripped = (prefixStripped.match(/\d/g) || []).length;
  const candidate =
    prefixStripped.length >= 6 && digitCountStripped >= 4 ? prefixStripped : compactAll;

  if (candidate.length < 4 || REFERENCE_PLACEHOLDERS.has(candidate)) {
    return null;
  }
  return candidate;
}

/**
 * Returns true strictly when a transaction reference is strong enough to serve
 * as an unambiguous unique transaction identifier (e.g. UTR, RRN, Order ID,
 * Payment ID) for blocking exact duplicates and atomic duplicateLocks.
 */
export function isReliableTransactionReference(value: string | null | undefined): boolean {
  const norm = normalizeTransactionReference(value);
  if (!norm) return false;
  const digits = (norm.match(/\d/g) || []).length;
  // Standard UTR/RRN/Txn/Order IDs have >= 6 chars with >= 4 digits, or >= 8 chars with >= 2 digits
  return (norm.length >= 6 && digits >= 4) || (norm.length >= 8 && digits >= 2);
}

export function classifyReferenceFormat(
  rawDisplay: string | null,
  refNorm: string | null
): 'order_or_invoice' | 'payment_utr' | 'other' {
  const raw = (rawDisplay || '').trim().toLowerCase();
  const norm = (refNorm || '').toLowerCase();
  if (
    /^(?:#\s*)?(?:ord|order|inv|invoice|bill|booking|pnr|ticket|awb|shp|shipment|po)\b/i.test(raw) ||
    /^(?:ord|inv|bill|pnr|bkg|awb|shp)/.test(norm)
  ) {
    return 'order_or_invoice';
  }
  if (/^(?:utr|rrn|upi|imps|neft|rtgs|pay|txn|arn)\b/i.test(raw) || /^\d{10,22}$/.test(norm)) {
    return 'payment_utr';
  }
  return 'other';
}

const GENERIC_ITEM_PLACEHOLDERS = new Set([
  'unknown',
  'not provided',
  'not available',
  'n/a',
  'na',
  'none',
  'nil',
  'item',
  'product',
  'service',
  'order',
  'payment',
  'refund',
  'failed payment',
  'delayed refund',
  'incorrect billing',
  'consumer dispute',
]);

export function normalizeAffectedItem(value: string | null | undefined): string {
  if (!value || value === UNKNOWN_FACT) return '';
  const cleaned = normalizeIndicDigits(value.normalize('NFKC'))
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]+/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length < 2 || GENERIC_ITEM_PLACEHOLDERS.has(cleaned)) {
    return '';
  }
  return cleaned;
}

export function areAffectedItemsClearlyDistinct(
  itemA: string | null | undefined,
  itemB: string | null | undefined
): boolean {
  const a = normalizeAffectedItem(itemA);
  const b = normalizeAffectedItem(itemB);
  if (!a || !b) return false;
  if (a === b || a.includes(b) || b.includes(a)) return false;
  return true;
}

const ALL_LEGACY_LOCK_CATEGORIES: readonly GrievanceCategory[] = [
  'Failed Payment',
  'Delayed Refund',
  'Incorrect Billing',
  'Consumer Dispute',
];

function areReferencesNearMatch(refA: string, refB: string): boolean {
  if (!refA || !refB) return false;
  if (refA === refB) return true;
  if (
    refA.length >= 6 &&
    refB.length >= 6 &&
    (refA.includes(refB) || refB.includes(refA))
  ) {
    return true;
  }
  if (refA.length === refB.length && refA.length >= 8) {
    let diffs = 0;
    for (let i = 0; i < refA.length; i++) {
      if (refA[i] !== refB[i]) {
        diffs += 1;
        if (diffs > 2) return false;
      }
    }
    return diffs <= 2;
  }
  return false;
}

/**
 * Computes a deterministic, owner-scoped, category-independent, privacy-safe
 * Firestore document ID for `/users/{uid}/duplicateLocks/{lockId}` without
 * storing raw UTRs, order numbers, or PII.
 *
 * - Payment references / UTRs / RRNs lock strictly by `(uid, normRef)` across
 *   ALL grievance categories so the same payment cannot be filed twice under
 *   different categories (e.g., Failed Payment vs Delayed Refund).
 * - Order numbers with a specific affected order item lock by
 *   `(uid, normOrder, normItem)` so multiple distinct items under one order
 *   are supported while duplicates of the same order + item are blocked.
 *
 * Output strictly satisfies `^txref_[a-f0-9]{40}$` under untouched firestore.rules.
 * Returns null if the reference is missing or not reliable.
 */
export function computeReliableDuplicateLockId(
  uid: string | null | undefined,
  _category: GrievanceCategory | null | undefined,
  transactionReference: string | null | undefined,
  options?: {
    affectedItem?: string | null;
    referenceKind?: 'order_or_invoice' | 'payment_utr' | 'other';
  }
): string | null {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) return null;
  if (!isReliableTransactionReference(transactionReference)) return null;
  const normRef = normalizeTransactionReference(transactionReference);
  if (!normRef) return null;

  const refKind =
    options?.referenceKind ?? classifyReferenceFormat(transactionReference ?? null, normRef);
  const normItem =
    refKind === 'order_or_invoice' ? normalizeAffectedItem(options?.affectedItem) : '';

  const seed = normItem
    ? `resolve_dup_orditem_v2|${cleanUid}|ord|${normRef}|item|${normItem}`
    : `resolve_dup_tx_v2|${cleanUid}|ref|${normRef}`;

  const digest = sha256Hex(seed);
  return `txref_${digest.slice(0, 40)}`;
}

/**
 * Computes legacy v1 category-scoped lock IDs (`resolve_dup_v1|uid|ref|cat|ref`)
 * for backward-compatible reads against locks written prior to category-independent
 * v2 locking.
 */
export function computeLegacyCategoryLockIds(
  uid: string | null | undefined,
  transactionReference: string | null | undefined
): string[] {
  const cleanUid = (uid || '').trim();
  if (!cleanUid) return [];
  if (!isReliableTransactionReference(transactionReference)) return [];
  const normRef = normalizeTransactionReference(transactionReference);
  if (!normRef) return [];

  return ALL_LEGACY_LOCK_CATEGORIES.map((cat) => {
    const normCat = cat.toLowerCase().trim();
    const digest = sha256Hex(`resolve_dup_v1|${cleanUid}|ref|${normCat}|${normRef}`);
    return `txref_${digest.slice(0, 40)}`;
  });
}

export interface DuplicateLockPlan {
  primaryLockId: string;
  lookupLockIds: string[];
  effectiveReference: string;
  referenceKind: 'order_or_invoice' | 'payment_utr' | 'other';
}

/**
 * Builds the canonical lock plan for a grievance intake record:
 *  - Prefers a reliable payment reference / UTR when present (category-independent).
 *  - Falls back to a reliable order / invoice number (scoped by affected item when provided).
 *  - Includes legacy v1 category lock IDs in `lookupLockIds` so pre-existing locks
 *    continue to block cross-category duplicates atomically.
 */
export function computeDuplicateLockPlanForRecord(
  uid: string | null | undefined,
  record: Pick<
    StructuredGrievanceRecord,
    'category' | 'transactionReference' | 'userConfirmedFacts' | 'aiExtractedFacts' | 'subcategory'
  >
): DuplicateLockPlan | null {
  const paymentRef = extractRecordPaymentReference(record);
  const orderRef = extractRecordOrderNumber(record);
  const affectedItem = extractRecordAffectedItem(record);

  if (paymentRef && isReliableTransactionReference(paymentRef)) {
    const primaryLockId = computeReliableDuplicateLockId(uid, record.category, paymentRef, {
      referenceKind: 'payment_utr',
    });
    if (!primaryLockId) return null;
    const legacyIds = computeLegacyCategoryLockIds(uid, paymentRef);
    const lookupLockIds = Array.from(new Set([primaryLockId, ...legacyIds]));
    return {
      primaryLockId,
      lookupLockIds,
      effectiveReference: paymentRef,
      referenceKind: 'payment_utr',
    };
  }

  if (orderRef && isReliableTransactionReference(orderRef)) {
    const primaryLockId = computeReliableDuplicateLockId(uid, record.category, orderRef, {
      affectedItem,
      referenceKind: 'order_or_invoice',
    });
    if (!primaryLockId) return null;
    const normItem = normalizeAffectedItem(affectedItem);
    // Only check legacy whole-order v1 locks when no specific distinct order item was supplied
    const legacyIds = normItem ? [] : computeLegacyCategoryLockIds(uid, orderRef);
    const lookupLockIds = Array.from(new Set([primaryLockId, ...legacyIds]));
    return {
      primaryLockId,
      lookupLockIds,
      effectiveReference: orderRef,
      referenceKind: 'order_or_invoice',
    };
  }

  return null;
}

// ---------------------------------------------------------------------------
// Date & Payment Method Normalization
// ---------------------------------------------------------------------------

const MONTH_MAP: Record<string, number> = {
  jan: 1,
  january: 1,
  feb: 2,
  february: 2,
  mar: 3,
  march: 3,
  apr: 4,
  april: 4,
  may: 5,
  jun: 6,
  june: 6,
  jul: 7,
  july: 7,
  aug: 8,
  august: 8,
  sep: 9,
  sept: 9,
  september: 9,
  oct: 10,
  october: 10,
  nov: 11,
  november: 11,
  dec: 12,
  december: 12,
};

const RELATIVE_DATE_RE =
  /\b(today|yesterday|tonight|this morning|last night|last week|last month|days?\s+ago|hours?\s+ago|weeks?\s+ago|aaj|kal|parso|indru|netru)\b/i;

export interface ParsedNormalizedDate {
  canonicalIso: string | null;
  isRelative: boolean;
  display: string | null;
}

function formatIsoDate(year: number, month: number, day: number): string | null {
  if (year < 2000 || year > 2100 || month < 1 || month > 12 || day < 1 || day > 31) {
    return null;
  }
  const d = new Date(Date.UTC(year, month - 1, day));
  if (
    d.getUTCFullYear() !== year ||
    d.getUTCMonth() !== month - 1 ||
    d.getUTCDate() !== day
  ) {
    return null;
  }
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function parseNormalizedDate(value: string | null | undefined): ParsedNormalizedDate {
  if (!value || value === UNKNOWN_FACT) {
    return { canonicalIso: null, isRelative: false, display: null };
  }
  const trimmed = normalizeIndicDigits(value.normalize('NFKC')).trim();
  if (!trimmed) {
    return { canonicalIso: null, isRelative: false, display: null };
  }
  const lower = trimmed.toLowerCase();
  if (
    lower === 'unknown' ||
    lower === 'not provided' ||
    lower === 'not available' ||
    lower === 'n/a' ||
    lower === 'none'
  ) {
    return { canonicalIso: null, isRelative: false, display: null };
  }
  if (RELATIVE_DATE_RE.test(lower)) {
    return { canonicalIso: null, isRelative: true, display: trimmed };
  }

  // ISO YYYY-MM-DD or YYYY/MM/DD (also accepts ISO timestamp prefixes)
  const isoMatch = trimmed.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})(?:$|T|\s)/);
  if (isoMatch) {
    const iso = formatIsoDate(Number(isoMatch[1]), Number(isoMatch[2]), Number(isoMatch[3]));
    if (iso) return { canonicalIso: iso, isRelative: false, display: trimmed };
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD.MM.YYYY
  const dmyMatch = trimmed.match(/^(\d{1,2})[./-](\d{1,2})[./-](\d{4})$/);
  if (dmyMatch) {
    const iso = formatIsoDate(Number(dmyMatch[3]), Number(dmyMatch[2]), Number(dmyMatch[1]));
    if (iso) return { canonicalIso: iso, isRelative: false, display: trimmed };
  }

  // DD Mon YYYY / DD Month YYYY (e.g. "24 Dec 2026", "24th December, 2026")
  const dMonY = trimmed.match(/^(\d{1,2})(?:st|nd|rd|th)?[\s,-]+([a-zA-Z]{3,9})[\s,-]+(\d{4})$/);
  if (dMonY) {
    const monthNum = MONTH_MAP[dMonY[2].toLowerCase()];
    if (monthNum) {
      const iso = formatIsoDate(Number(dMonY[3]), monthNum, Number(dMonY[1]));
      if (iso) return { canonicalIso: iso, isRelative: false, display: trimmed };
    }
  }

  // Mon DD, YYYY / Month DD YYYY (e.g. "Dec 24, 2026")
  const monDY = trimmed.match(/^([a-zA-Z]{3,9})[\s.-]+(\d{1,2})(?:st|nd|rd|th)?[\s,-]+(\d{4})$/);
  if (monDY) {
    const monthNum = MONTH_MAP[monDY[1].toLowerCase()];
    if (monthNum) {
      const iso = formatIsoDate(Number(monDY[3]), monthNum, Number(monDY[2]));
      if (iso) return { canonicalIso: iso, isRelative: false, display: trimmed };
    }
  }

  return { canonicalIso: null, isRelative: false, display: trimmed };
}

export function normalizeDateString(value: string | null | undefined): string | null {
  const parsed = parseNormalizedDate(value);
  if (parsed.canonicalIso) return parsed.canonicalIso;
  if (parsed.isRelative || !parsed.display) return null;
  return parsed.display.toLowerCase().replace(/\s+/g, ' ');
}

function isoDaysApart(isoA: string | null, isoB: string | null): number | null {
  if (!isoA || !isoB) return null;
  const msA = Date.parse(`${isoA}T00:00:00Z`);
  const msB = Date.parse(`${isoB}T00:00:00Z`);
  if (!Number.isFinite(msA) || !Number.isFinite(msB)) return null;
  return Math.abs(Math.round((msA - msB) / 86_400_000));
}

export function normalizePaymentMethod(value: string | null | undefined): string | null {
  if (!value || value === UNKNOWN_FACT) return null;
  const lower = value.normalize('NFKC').toLowerCase();
  if (
    /\b(upi|gpay|google\s*pay|phonepe|paytm|bhim|cred\s*upi|amazon\s*pay\s*upi)\b/.test(lower) ||
    /यूपीआई|யுபிஐ|యూపీఐ|ಯುಪಿಐ|യുപിഐ|ইউপিআই|યુપીઆઈ|ਯੂਪੀਆਈ|ୟୁପିଆଇ/.test(lower)
  ) {
    return 'UPI';
  }
  if (/\b(credit\s*card|debit\s*card|visa|mastercard|rupay|amex|card)\b/.test(lower)) {
    return 'Card';
  }
  if (/\b(net\s*banking|netbanking|neft|imps|rtgs|bank\s*transfer|ecs|nach)\b/.test(lower)) {
    return 'Bank Transfer / NetBanking';
  }
  if (/\b(wallet|mobikwik|freecharge|amazon\s*pay|paytm\s*wallet)\b/.test(lower)) {
    return 'Wallet';
  }
  if (/\b(cash|cod|cash\s*on\s*delivery)\b/.test(lower)) {
    return 'Cash / COD';
  }
  return null;
}

function getScriptBucket(text: string): 'latin' | 'indic' | 'mixed' | 'empty' {
  if (!text) return 'empty';
  const hasLatin = /[a-z]/.test(text);
  const hasIndic = /[\u0900-\u0d7f]/.test(text);
  if (hasLatin && hasIndic) return 'mixed';
  if (hasIndic) return 'indic';
  if (hasLatin) return 'latin';
  return 'empty';
}

// ---------------------------------------------------------------------------
// Case & Record Field Extractors
// ---------------------------------------------------------------------------

export function getCaseAmountPaise(c: GrievanceCase): number {
  if (typeof c.disputedAmountPaise === 'number' && Number.isFinite(c.disputedAmountPaise)) {
    return Math.max(0, Math.round(c.disputedAmountPaise));
  }
  if (typeof c.structuredIntake?.amountPaise === 'number' && Number.isFinite(c.structuredIntake.amountPaise)) {
    return Math.max(0, Math.round(c.structuredIntake.amountPaise));
  }
  if (typeof c.disputedAmount === 'number' && Number.isFinite(c.disputedAmount)) {
    return Math.max(0, Math.round(c.disputedAmount * 100));
  }
  return 0;
}

function extractLineFieldFromSummary(summary: string, labelPattern: RegExp): string | null {
  if (!summary) return null;
  const match = summary.match(labelPattern);
  const val = match?.[1]?.trim();
  return val && val !== UNKNOWN_FACT ? val : null;
}

export function extractNormalizedCaseMerchant(c: GrievanceCase): string {
  return (
    normalizeMerchantName(c.structuredIntake?.merchant) ||
    normalizeMerchantName(c.merchant)
  );
}

export function extractCaseTransactionReference(c: GrievanceCase): string | null {
  const fromIntake = c.structuredIntake?.transactionReference;
  if (fromIntake && fromIntake !== UNKNOWN_FACT && fromIntake.trim()) {
    return fromIntake.trim();
  }
  const fromConfirmedFact = c.structuredIntake?.confirmedFacts?.transactionReference;
  if (
    typeof fromConfirmedFact === 'string' &&
    fromConfirmedFact !== UNKNOWN_FACT &&
    fromConfirmedFact.trim()
  ) {
    return fromConfirmedFact.trim();
  }
  return extractLineFieldFromSummary(c.summary || '', /^(?:Reference|UTR|Transaction Reference|Order ID):\s*(.+)$/im);
}

export function extractCaseTransactionDate(c: GrievanceCase): string | null {
  const dates = c.structuredIntake?.relevantDates;
  if (dates) {
    const candidate =
      dates.transactionDate ||
      dates.refundRequestDate ||
      dates.purchaseDate ||
      dates.billingPeriod ||
      null;
    if (candidate && candidate !== UNKNOWN_FACT && candidate.trim()) {
      return candidate.trim();
    }
  }
  const factDate = c.structuredIntake?.confirmedFacts?.transactionDate;
  if (typeof factDate === 'string' && factDate !== UNKNOWN_FACT && factDate.trim()) {
    return factDate.trim();
  }
  return extractLineFieldFromSummary(c.summary || '', /^(?:Transaction Date|Date|Purchase Date):\s*(.+)$/im);
}

export function extractCasePaymentMethod(c: GrievanceCase): string | null {
  const facts = c.structuredIntake?.confirmedFacts;
  const fromFact = typeof facts?.paymentMethod === 'string' ? facts.paymentMethod : null;
  const normFact = normalizePaymentMethod(fromFact);
  if (normFact) return normFact;

  const fromDesc = normalizePaymentMethod(
    [
      c.structuredIntake?.originalDescription || '',
      c.structuredIntake?.translatedDescription || '',
      c.summary || '',
    ].join(' ')
  );
  return fromDesc;
}

export function extractRecordTransactionDate(record: StructuredGrievanceRecord): string | null {
  const dates = record.relevantDates;
  const candidate =
    dates.transactionDate ||
    dates.refundRequestDate ||
    dates.purchaseDate ||
    dates.billingPeriod ||
    null;
  return candidate && candidate !== UNKNOWN_FACT && candidate.trim() ? candidate.trim() : null;
}

export function extractRecordPaymentMethod(record: StructuredGrievanceRecord): string | null {
  const fromFact =
    typeof record.userConfirmedFacts?.paymentMethod === 'string'
      ? record.userConfirmedFacts.paymentMethod
      : null;
  const normFact = normalizePaymentMethod(fromFact);
  if (normFact) return normFact;

  return normalizePaymentMethod(
    [record.originalDescription || '', record.translatedDescription || ''].join(' ')
  );
}

function cleanFactCandidate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed === UNKNOWN_FACT) return null;
  const lower = trimmed.toLowerCase();
  if (
    lower === 'unknown' ||
    lower === 'not provided' ||
    lower === 'not available' ||
    lower === 'n/a' ||
    lower === 'none'
  ) {
    return null;
  }
  return trimmed;
}

export function extractRecordAffectedItem(
  record: Pick<StructuredGrievanceRecord, 'userConfirmedFacts' | 'aiExtractedFacts' | 'subcategory'>
): string | null {
  const confirmed = (record.userConfirmedFacts ?? {}) as Record<string, unknown>;
  const extracted = (record.aiExtractedFacts ?? {}) as Record<string, unknown>;
  const candidates = [
    confirmed.affectedItem,
    confirmed.orderItem,
    confirmed.itemName,
    confirmed.productOrService,
    extracted.affectedItem,
    extracted.orderItem,
    extracted.productOrService,
    record.subcategory,
  ];
  for (const cand of candidates) {
    const cleaned = cleanFactCandidate(cand);
    if (cleaned && normalizeAffectedItem(cleaned)) {
      return cleaned;
    }
  }
  return null;
}

export function extractCaseAffectedItem(c: GrievanceCase): string | null {
  const confirmed = (c.structuredIntake?.confirmedFacts ?? {}) as Record<string, unknown>;
  const candidates = [
    confirmed.affectedItem,
    confirmed.orderItem,
    confirmed.itemName,
    confirmed.productOrService,
    c.structuredIntake?.subcategory,
  ];
  for (const cand of candidates) {
    const cleaned = cleanFactCandidate(cand);
    if (cleaned && normalizeAffectedItem(cleaned)) {
      return cleaned;
    }
  }
  return null;
}

export function extractRecordOrderNumber(
  record: Pick<StructuredGrievanceRecord, 'transactionReference' | 'userConfirmedFacts' | 'aiExtractedFacts'>
): string | null {
  const confirmed = (record.userConfirmedFacts ?? {}) as Record<string, unknown>;
  const extracted = (record.aiExtractedFacts ?? {}) as Record<string, unknown>;
  const explicitOrder =
    cleanFactCandidate(confirmed.invoiceOrOrderNumber) ??
    cleanFactCandidate(confirmed.orderNumber) ??
    cleanFactCandidate(extracted.invoiceOrOrderNumber) ??
    cleanFactCandidate(extracted.orderNumber);
  if (explicitOrder && isReliableTransactionReference(explicitOrder)) {
    return explicitOrder;
  }
  const txRef = cleanFactCandidate(record.transactionReference);
  if (txRef && isReliableTransactionReference(txRef)) {
    const norm = normalizeTransactionReference(txRef);
    if (classifyReferenceFormat(txRef, norm) === 'order_or_invoice') {
      return txRef;
    }
  }
  return null;
}

export function extractCaseOrderNumber(c: GrievanceCase): string | null {
  const confirmed = (c.structuredIntake?.confirmedFacts ?? {}) as Record<string, unknown>;
  const explicitOrder =
    cleanFactCandidate(confirmed.invoiceOrOrderNumber) ??
    cleanFactCandidate(confirmed.orderNumber);
  if (explicitOrder && isReliableTransactionReference(explicitOrder)) {
    return explicitOrder;
  }
  const txRef = extractCaseTransactionReference(c);
  if (txRef && isReliableTransactionReference(txRef)) {
    const norm = normalizeTransactionReference(txRef);
    if (classifyReferenceFormat(txRef, norm) === 'order_or_invoice') {
      return txRef;
    }
  }
  return null;
}

export function extractRecordPaymentReference(
  record: Pick<StructuredGrievanceRecord, 'transactionReference' | 'userConfirmedFacts' | 'aiExtractedFacts'>
): string | null {
  const txRef = cleanFactCandidate(record.transactionReference);
  if (txRef && isReliableTransactionReference(txRef)) {
    const norm = normalizeTransactionReference(txRef);
    if (classifyReferenceFormat(txRef, norm) !== 'order_or_invoice') {
      return txRef;
    }
  }
  const confirmed = (record.userConfirmedFacts ?? {}) as Record<string, unknown>;
  const refundRef = cleanFactCandidate(confirmed.refundReference);
  if (refundRef && isReliableTransactionReference(refundRef)) {
    return refundRef;
  }
  return null;
}

export function extractCasePaymentReference(c: GrievanceCase): string | null {
  const txRef = extractCaseTransactionReference(c);
  if (txRef && isReliableTransactionReference(txRef)) {
    const norm = normalizeTransactionReference(txRef);
    if (classifyReferenceFormat(txRef, norm) !== 'order_or_invoice') {
      return txRef;
    }
  }
  const confirmed = (c.structuredIntake?.confirmedFacts ?? {}) as Record<string, unknown>;
  const refundRef = cleanFactCandidate(confirmed.refundReference);
  if (refundRef && isReliableTransactionReference(refundRef)) {
    return refundRef;
  }
  return null;
}

// ---------------------------------------------------------------------------
// Case Lifecycle Eligibility Helpers
// ---------------------------------------------------------------------------

/**
 * Returns true when a case has been archived (e.g. non-destructive duplicate draft archival).
 * Archived cases remain preserved in full for audit/history, but are excluded from active
 * dashboard metrics, open-case counts, and follow-up actions.
 */
export function isCaseArchived(c: GrievanceCase): boolean {
  return (
    c.status === 'Archived' ||
    c.lifecycleStage === 'archived_duplicate' ||
    Boolean(c.archivedAt)
  );
}

/**
 * Returns true strictly for unapproved Phase 3A intake-only draft cases that
 * have zero complaint drafts, zero approvals, and are not already archived —
 * eligible for user-approved non-destructive duplicate archival without
 * violating approved-case or resolved-case immutability.
 */
export function isCaseDraftOnlyCleanable(c: GrievanceCase): boolean {
  if (isCaseArchived(c)) return false;
  if (c.duplicateOfCaseId) return false;
  const stage = c.lifecycleStage ?? 'draft_prepared';
  const complaintVer = c.latestComplaintVersion ?? 0;
  const approvedVer = c.latestApprovedVersion ?? 0;
  return (
    c.status === 'Action Needed' &&
    stage === 'draft_prepared' &&
    complaintVer === 0 &&
    approvedVer === 0 &&
    !c.latestApprovalId
  );
}

export const isCaseArchivableDuplicateDraft = isCaseDraftOnlyCleanable;

// ---------------------------------------------------------------------------
// 3-Way Proactive Duplicate Classification (EXACT_DUPLICATE / POTENTIAL_DUPLICATE / UNIQUE)
// ---------------------------------------------------------------------------

/**
 * Evaluates a grievance intake record against the owner's full case portfolio
 * (including archived cases, following `duplicateOfCaseId` to guide users to
 * their retained active case) and classifies it strictly into:
 *  - EXACT_DUPLICATE: Same deterministic intake caseId OR same reliable
 *    transaction reference/UTR + same grievance -> BLOCK creation.
 *  - POTENTIAL_DUPLICATE: Matching merchant/amount/category/date/payment details
 *    without conclusive identity -> show comparison & require explicit
 *    Separate Transaction confirmation.
 *  - UNIQUE: Allow normal case creation.
 */
export function classifyIntakeDuplicate(
  record: StructuredGrievanceRecord,
  existingCases: readonly GrievanceCase[],
  options?: {
    source?: IntakeDuplicateAssessment['source'];
    includeSameCaseId?: boolean;
  }
): IntakeDuplicateAssessment {
  const intakeCategory = record.category ?? 'Consumer Dispute';
  const intakeMerchantNorm = normalizeMerchantName(record.merchant);
  const intakeMerchantScript = getScriptBucket(intakeMerchantNorm);
  const intakeRefDisplay =
    record.transactionReference && record.transactionReference !== UNKNOWN_FACT
      ? record.transactionReference.trim()
      : null;
  const intakePaymentRefDisplay = extractRecordPaymentReference(record);
  const intakePaymentRefNorm = normalizeTransactionReference(intakePaymentRefDisplay);
  const intakePaymentRefReliable = isReliableTransactionReference(intakePaymentRefDisplay);

  const intakeOrderDisplay = extractRecordOrderNumber(record);
  const intakeOrderNorm = normalizeTransactionReference(intakeOrderDisplay);
  const intakeOrderReliable = isReliableTransactionReference(intakeOrderDisplay);

  const intakeItemDisplay = extractRecordAffectedItem(record);
  const intakeItemNorm = normalizeAffectedItem(intakeItemDisplay);

  const intakeAmountPaise =
    typeof record.amountPaise === 'number' && Number.isFinite(record.amountPaise)
      ? Math.max(0, Math.round(record.amountPaise))
      : 0;
  const intakeDateDisplay = extractRecordTransactionDate(record);
  const intakeDateParsed = parseNormalizedDate(intakeDateDisplay);
  const intakePaymentMethod = extractRecordPaymentMethod(record);

  const lockPlan = computeDuplicateLockPlanForRecord(record.ownerUid, record);
  const reliableLockId = lockPlan?.primaryLockId ?? null;
  const lookupLockIds = lockPlan?.lookupLockIds ?? [];

  const byId = new Map<string, GrievanceCase>();
  for (const item of existingCases) {
    byId.set(item.id, item);
  }

  // Map targetCaseId -> strongest match so archived duplicates pointing to an
  // already-matched retained case collapse cleanly onto the retained active case.
  const matchByTargetId = new Map<string, PotentialDuplicateMatch>();

  const upsertMatch = (candidate: PotentialDuplicateMatch) => {
    const existing = matchByTargetId.get(candidate.caseId);
    if (!existing) {
      matchByTargetId.set(candidate.caseId, candidate);
      return;
    }
    const rank = (m: PotentialDuplicateMatch): number => {
      let score = m.classification === 'EXACT_DUPLICATE' ? 100 : 10;
      if (m.matchKind === 'same_intake_session') score += 50;
      if (m.matchKind === 'exact_reference') score += 35;
      if (m.matchKind === 'same_order_item') score += 30;
      if (!m.matchedViaArchived) score += 5;
      score += m.matchedFields.length;
      return score;
    };
    if (rank(candidate) > rank(existing)) {
      matchByTargetId.set(candidate.caseId, candidate);
    }
  };

  for (const existing of existingCases) {
    const archived = isCaseArchived(existing);
    const retainedTarget =
      archived && existing.duplicateOfCaseId
        ? byId.get(existing.duplicateOfCaseId) ?? null
        : null;

    // Resolve the case we should present to the user (active retained case whenever available)
    const displayTarget =
      retainedTarget && !isCaseArchived(retainedTarget) ? retainedTarget : existing;

    // 1. Same deterministic intake caseId
    if (existing.id === record.caseId) {
      if (options?.includeSameCaseId && !archived) {
        upsertMatch({
          caseId: existing.id,
          referenceCode: existing.referenceCode,
          merchant: existing.merchant,
          category: existing.category,
          amountPaise: getCaseAmountPaise(existing),
          transactionReference: extractCaseTransactionReference(existing),
          orderNumber: extractCaseOrderNumber(existing),
          affectedItem: extractCaseAffectedItem(existing),
          transactionDate: extractCaseTransactionDate(existing),
          paymentMethod: extractCasePaymentMethod(existing),
          status: existing.status,
          createdAt: existing.createdAt,
          matchKind: 'same_intake_session',
          classification: 'EXACT_DUPLICATE',
          matchedFields: ['Intake session'],
          explanation: `This grievance is already saved as ${existing.referenceCode}.`,
        });
      }
      continue;
    }

    const existingAmountPaise = getCaseAmountPaise(existing);
    const existingMerchantNorm = extractNormalizedCaseMerchant(existing);
    const existingMerchantScript = getScriptBucket(existingMerchantNorm);
    const existingPaymentRefDisplay = extractCasePaymentReference(existing);
    const existingPaymentRefNorm = normalizeTransactionReference(existingPaymentRefDisplay);
    const existingPaymentRefReliable = isReliableTransactionReference(existingPaymentRefDisplay);

    const existingOrderDisplay = extractCaseOrderNumber(existing);
    const existingOrderNorm = normalizeTransactionReference(existingOrderDisplay);
    const existingOrderReliable = isReliableTransactionReference(existingOrderDisplay);

    const existingItemDisplay = extractCaseAffectedItem(existing);
    const existingItemNorm = normalizeAffectedItem(existingItemDisplay);

    const existingDateDisplay = extractCaseTransactionDate(existing);
    const existingDateParsed = parseNormalizedDate(existingDateDisplay);
    const existingPaymentMethod = extractCasePaymentMethod(existing);

    const sameCategory = existing.category === intakeCategory;
    const sameMerchant = Boolean(intakeMerchantNorm) && existingMerchantNorm === intakeMerchantNorm;
    const sameAmount = intakeAmountPaise > 0 && existingAmountPaise === intakeAmountPaise;
    const samePaymentMethod =
      Boolean(intakePaymentMethod) && existingPaymentMethod === intakePaymentMethod;

    // 2. Reliable Payment Reference / UTR / RRN match — CATEGORY-INDEPENDENT!
    // Submitting the same payment transaction under a different category (e.g.
    // Failed Payment vs Delayed Refund) MUST still be identified as the same grievance.
    if (
      intakePaymentRefReliable &&
      existingPaymentRefReliable &&
      intakePaymentRefNorm &&
      existingPaymentRefNorm &&
      intakePaymentRefNorm === existingPaymentRefNorm
    ) {
      const matchedFields = ['Transaction reference'];
      if (sameCategory) matchedFields.push('Category');
      if (sameMerchant) matchedFields.push('Merchant');
      if (sameAmount) matchedFields.push('Amount');
      if (
        intakeDateParsed.canonicalIso &&
        existingDateParsed.canonicalIso &&
        intakeDateParsed.canonicalIso === existingDateParsed.canonicalIso
      ) {
        matchedFields.push('Date');
      }
      if (samePaymentMethod) matchedFields.push('Payment method');

      const viaArchived = archived && Boolean(retainedTarget && !isCaseArchived(retainedTarget));
      upsertMatch({
        caseId: displayTarget.id,
        referenceCode: displayTarget.referenceCode,
        merchant: displayTarget.merchant,
        category: displayTarget.category,
        amountPaise: getCaseAmountPaise(displayTarget),
        transactionReference:
          extractCaseTransactionReference(displayTarget) ?? existingPaymentRefDisplay,
        orderNumber: extractCaseOrderNumber(displayTarget) ?? existingOrderDisplay,
        affectedItem: extractCaseAffectedItem(displayTarget) ?? existingItemDisplay,
        transactionDate: extractCaseTransactionDate(displayTarget) ?? existingDateDisplay,
        paymentMethod: extractCasePaymentMethod(displayTarget) ?? existingPaymentMethod,
        status: displayTarget.status,
        createdAt: displayTarget.createdAt,
        matchKind: 'exact_reference',
        classification: 'EXACT_DUPLICATE',
        matchedFields,
        explanation: viaArchived
          ? `Matches your existing case ${displayTarget.referenceCode} with the same transaction reference (${existingPaymentRefDisplay}).`
          : `Matches existing case ${displayTarget.referenceCode} with the same transaction reference (${existingPaymentRefDisplay}).`,
        matchedViaArchived: viaArchived,
        viaArchivedCaseId: viaArchived ? existing.id : null,
        viaArchivedReferenceCode: viaArchived ? existing.referenceCode : null,
      });
      continue;
    }

    // Distinct reliable payment references ALWAYS represent separate legitimate transactions —
    // even when merchant, amount, date, and category are identical!
    if (
      intakePaymentRefReliable &&
      existingPaymentRefReliable &&
      intakePaymentRefNorm &&
      existingPaymentRefNorm &&
      intakePaymentRefNorm !== existingPaymentRefNorm
    ) {
      continue;
    }

    // 3. Reliable Order / Invoice Number comparison (supports multiple items under one order)
    if (
      intakeOrderReliable &&
      existingOrderReliable &&
      intakeOrderNorm &&
      existingOrderNorm &&
      intakeOrderNorm === existingOrderNorm
    ) {
      // Multiple distinct items under one order -> legitimately distinct consumer issues!
      if (areAffectedItemsClearlyDistinct(intakeItemDisplay, existingItemDisplay)) {
        continue;
      }

      const bothMissingItem = !intakeItemNorm && !existingItemNorm;
      const sameItem =
        Boolean(intakeItemNorm && existingItemNorm) &&
        (intakeItemNorm === existingItemNorm ||
          intakeItemNorm.includes(existingItemNorm) ||
          existingItemNorm.includes(intakeItemNorm));
      const viaArchived = archived && Boolean(retainedTarget && !isCaseArchived(retainedTarget));

      if (sameItem || bothMissingItem) {
        const matchedFields = ['Order number'];
        if (sameItem) matchedFields.push('Affected item');
        if (sameMerchant) matchedFields.push('Merchant');
        if (sameAmount) matchedFields.push('Amount');
        if (sameCategory) matchedFields.push('Category');

        upsertMatch({
          caseId: displayTarget.id,
          referenceCode: displayTarget.referenceCode,
          merchant: displayTarget.merchant,
          category: displayTarget.category,
          amountPaise: getCaseAmountPaise(displayTarget),
          transactionReference:
            extractCaseTransactionReference(displayTarget) ?? existingOrderDisplay,
          orderNumber: extractCaseOrderNumber(displayTarget) ?? existingOrderDisplay,
          affectedItem: extractCaseAffectedItem(displayTarget) ?? existingItemDisplay,
          transactionDate: extractCaseTransactionDate(displayTarget) ?? existingDateDisplay,
          paymentMethod: extractCasePaymentMethod(displayTarget) ?? existingPaymentMethod,
          status: displayTarget.status,
          createdAt: displayTarget.createdAt,
          matchKind: sameItem ? 'same_order_item' : 'exact_reference',
          classification: 'EXACT_DUPLICATE',
          matchedFields,
          explanation: `Matches existing case ${displayTarget.referenceCode} for order ${existingOrderDisplay}${
            sameItem && existingItemDisplay ? ` (${existingItemDisplay})` : ''
          }.`,
          matchedViaArchived: viaArchived,
          viaArchivedCaseId: viaArchived ? existing.id : null,
          viaArchivedReferenceCode: viaArchived ? existing.referenceCode : null,
        });
        continue;
      }

      // Same order number, but one record specifies an affected item and the other does not ->
      // ask clarification instead of blindly blocking or duplicating!
      if (!archived || (retainedTarget && !isCaseArchived(retainedTarget))) {
        const matchedFields = ['Order number'];
        if (sameMerchant) matchedFields.push('Merchant');
        if (sameAmount) matchedFields.push('Amount');
        upsertMatch({
          caseId: displayTarget.id,
          referenceCode: displayTarget.referenceCode,
          merchant: displayTarget.merchant,
          category: displayTarget.category,
          amountPaise: getCaseAmountPaise(displayTarget),
          transactionReference:
            extractCaseTransactionReference(displayTarget) ?? existingOrderDisplay,
          orderNumber: extractCaseOrderNumber(displayTarget) ?? existingOrderDisplay,
          affectedItem: extractCaseAffectedItem(displayTarget) ?? existingItemDisplay,
          transactionDate: extractCaseTransactionDate(displayTarget) ?? existingDateDisplay,
          paymentMethod: extractCasePaymentMethod(displayTarget) ?? existingPaymentMethod,
          status: displayTarget.status,
          createdAt: displayTarget.createdAt,
          matchKind: 'same_order_item',
          classification: 'CLARIFICATION_REQUIRED',
          matchedFields,
          explanation: `Order ${existingOrderDisplay} already appears in case ${displayTarget.referenceCode}. Clarify whether this is the same item or a different item in the order.`,
          matchedViaArchived: viaArchived,
          viaArchivedCaseId: viaArchived ? existing.id : null,
          viaArchivedReferenceCode: viaArchived ? existing.referenceCode : null,
        });
      }
      continue;
    }

    // Distinct reliable order numbers (with no matching payment ref) -> distinct purchases!
    if (
      intakeOrderReliable &&
      existingOrderReliable &&
      intakeOrderNorm &&
      existingOrderNorm &&
      intakeOrderNorm !== existingOrderNorm
    ) {
      continue;
    }

    // For archived cases without an active retained target, skip detail-only clarification prompts
    if (archived && (!retainedTarget || isCaseArchived(retainedTarget))) {
      continue;
    }

    // Distinct affected items with no shared payment ref -> separate purchases/issues!
    if (areAffectedItemsClearlyDistinct(intakeItemDisplay, existingItemDisplay)) {
      continue;
    }

    // 4. Missing or ambiguous identifiers: same merchant + same amount without distinguishing
    // payment reference, order number, affected item, or distinct canonical date ->
    // Do NOT classify as a duplicate solely on merchant/amount/date; request targeted clarification!
    const bothHaveCanonicalDates = Boolean(
      intakeDateParsed.canonicalIso && existingDateParsed.canonicalIso
    );
    const canonicalDatesMatch =
      bothHaveCanonicalDates &&
      intakeDateParsed.canonicalIso === existingDateParsed.canonicalIso;

    if (sameMerchant && sameAmount) {
      if (bothHaveCanonicalDates && !canonicalDatesMatch) {
        continue;
      }

      const matchedFields = ['Merchant', 'Amount'];
      if (sameCategory) matchedFields.push('Category');
      if (canonicalDatesMatch) matchedFields.push('Transaction date');
      if (samePaymentMethod) matchedFields.push('Payment method');

      const viaArchived = archived && Boolean(retainedTarget && !isCaseArchived(retainedTarget));
      upsertMatch({
        caseId: displayTarget.id,
        referenceCode: displayTarget.referenceCode,
        merchant: displayTarget.merchant,
        category: displayTarget.category,
        amountPaise: getCaseAmountPaise(displayTarget),
        transactionReference: extractCaseTransactionReference(displayTarget),
        orderNumber: extractCaseOrderNumber(displayTarget),
        affectedItem: extractCaseAffectedItem(displayTarget),
        transactionDate: extractCaseTransactionDate(displayTarget) ?? existingDateDisplay,
        paymentMethod: extractCasePaymentMethod(displayTarget) ?? existingPaymentMethod,
        status: displayTarget.status,
        createdAt: displayTarget.createdAt,
        matchKind: 'matching_details',
        classification: 'CLARIFICATION_REQUIRED',
        matchedFields,
        explanation: `Case ${displayTarget.referenceCode} has the same merchant and amount (${displayTarget.merchant} · ${formatPaiseToInr(getCaseAmountPaise(displayTarget))}${
          canonicalDatesMatch && existingDateDisplay ? ` · ${existingDateDisplay}` : ''
        }). Confirm whether this is a follow-up or provide a payment reference, order number, or item detail.`,
        matchedViaArchived: viaArchived,
        viaArchivedCaseId: viaArchived ? existing.id : null,
        viaArchivedReferenceCode: viaArchived ? existing.referenceCode : null,
      });
      continue;
    }

    // Cross-script or missing-merchant ambiguity when exact amount + exact canonical date match
    const crossScriptMerchants =
      intakeMerchantScript !== 'empty' &&
      existingMerchantScript !== 'empty' &&
      intakeMerchantScript !== existingMerchantScript;
    const missingOneMerchant = !intakeMerchantNorm || !existingMerchantNorm;

    if (
      sameAmount &&
      canonicalDatesMatch &&
      (crossScriptMerchants || (missingOneMerchant && (sameCategory || samePaymentMethod)))
    ) {
      const matchedFields = ['Amount', 'Transaction date'];
      if (sameCategory) matchedFields.push('Category');
      if (samePaymentMethod) matchedFields.push('Payment method');

      const viaArchived = archived && Boolean(retainedTarget && !isCaseArchived(retainedTarget));
      upsertMatch({
        caseId: displayTarget.id,
        referenceCode: displayTarget.referenceCode,
        merchant: displayTarget.merchant,
        category: displayTarget.category,
        amountPaise: getCaseAmountPaise(displayTarget),
        transactionReference: extractCaseTransactionReference(displayTarget),
        orderNumber: extractCaseOrderNumber(displayTarget),
        affectedItem: extractCaseAffectedItem(displayTarget),
        transactionDate: extractCaseTransactionDate(displayTarget) ?? existingDateDisplay,
        paymentMethod: extractCasePaymentMethod(displayTarget) ?? existingPaymentMethod,
        status: displayTarget.status,
        createdAt: displayTarget.createdAt,
        matchKind: 'matching_details',
        classification: 'CLARIFICATION_REQUIRED',
        matchedFields,
        explanation: `Case ${displayTarget.referenceCode} has the same amount and date (${displayTarget.merchant} · ${formatPaiseToInr(getCaseAmountPaise(displayTarget))} · ${existingDateDisplay}). Confirm whether this is a follow-up or add distinguishing details.`,
        matchedViaArchived: viaArchived,
        viaArchivedCaseId: viaArchived ? existing.id : null,
        viaArchivedReferenceCode: viaArchived ? existing.referenceCode : null,
      });
    }
  }

  const matches = Array.from(matchByTargetId.values()).sort((a, b) => {
    if (a.classification !== b.classification) {
      return a.classification === 'EXACT_DUPLICATE' ? -1 : 1;
    }
    if (a.matchKind === 'same_intake_session' && b.matchKind !== 'same_intake_session') return -1;
    if (b.matchKind === 'same_intake_session' && a.matchKind !== 'same_intake_session') return 1;
    if (a.matchKind === 'exact_reference' && b.matchKind !== 'exact_reference') return -1;
    if (b.matchKind === 'exact_reference' && a.matchKind !== 'exact_reference') return 1;
    if (a.matchKind === 'same_order_item' && b.matchKind !== 'same_order_item') return -1;
    if (b.matchKind === 'same_order_item' && a.matchKind !== 'same_order_item') return 1;
    return b.matchedFields.length - a.matchedFields.length;
  });

  const exactMatch = matches.find((m) => m.classification === 'EXACT_DUPLICATE') ?? null;
  const classification: DuplicateClassification = exactMatch
    ? 'EXACT_DUPLICATE'
    : matches.length > 0
      ? 'CLARIFICATION_REQUIRED'
      : 'UNIQUE';

  const missingDistinguishingIdentifiers: ClarificationIdentifierKey[] = [];
  if (classification === 'CLARIFICATION_REQUIRED') {
    if (!intakePaymentRefReliable) missingDistinguishingIdentifiers.push('transactionReference');
    if (!intakeOrderReliable) missingDistinguishingIdentifiers.push('orderNumber');
    if (!intakeItemNorm) missingDistinguishingIdentifiers.push('affectedItem');
    if (!intakeDateParsed.canonicalIso) missingDistinguishingIdentifiers.push('transactionDate');
  }

  return {
    classification,
    matches,
    exactMatch,
    primaryMatch: matches[0] ?? null,
    reliableLockId,
    lookupLockIds,
    requiresClarification: classification === 'CLARIFICATION_REQUIRED',
    missingDistinguishingIdentifiers,
    checkedCaseCount: existingCases.length,
    source: options?.source ?? 'local_cache',
  };
}

/**
 * Backward-compatible wrapper returning the ranked list of duplicate matches
 * for an intake record against the authenticated user's existing cases.
 */
export function detectPotentialDuplicatesForIntake(
  record: StructuredGrievanceRecord,
  existingCases: readonly GrievanceCase[]
): PotentialDuplicateMatch[] {
  return classifyIntakeDuplicate(record, existingCases, {
    includeSameCaseId: false,
  }).matches;
}

// ---------------------------------------------------------------------------
// Portfolio & Legacy Duplicate Reconciliation Grouping (My Cases)
// ---------------------------------------------------------------------------

/**
 * Groups potential duplicate active records within the authenticated user's
 * My Cases portfolio for user-approved non-destructive duplicate archival.
 *
 * Legacy reconciliation enhancements:
 * - Detects legacy duplicate records even when transaction references are
 *   missing or placeholders (e.g. "Not provided") and even when dates differ
 *   in format, are relative, or were entered on separate days.
 * - Preserves existing archived records and prioritizes cases that ALREADY
 *   retain archived duplicates (`duplicateOfCaseId`) as `recommendedKeepCaseId`.
 * - Never automatically archives, merges, or deletes any case.
 */
export function findDuplicateCaseGroups(cases: readonly GrievanceCase[]): DuplicateCaseGroup[] {
  interface CaseSig {
    item: GrievanceCase;
    refDisplay: string | null;
    refNorm: string | null;
    refReliable: boolean;
    merchantNorm: string;
    amountPaise: number;
    dateDisplay: string | null;
    dateParsed: ParsedNormalizedDate;
    paymentMethod: string | null;
    cleanable: boolean;
  }

  // Track existing archived duplicates pointing to each active retained case ID
  // (also maps referenceCode defensively if a legacy record ever linked via code)
  const archivedByRetainedId = new Map<string, Array<{ id: string; referenceCode: string }>>();
  const activeIdByRefCode = new Map<string, string>();
  for (const item of cases) {
    if (!isCaseArchived(item) && item.referenceCode) {
      activeIdByRefCode.set(item.referenceCode.trim().toUpperCase(), item.id);
    }
  }
  for (const item of cases) {
    if (isCaseArchived(item) && item.duplicateOfCaseId) {
      const targetKey =
        activeIdByRefCode.get(item.duplicateOfCaseId.trim().toUpperCase()) ??
        item.duplicateOfCaseId;
      const list = archivedByRetainedId.get(targetKey) ?? [];
      list.push({ id: item.id, referenceCode: item.referenceCode });
      archivedByRetainedId.set(targetKey, list);
    }
  }

  const visibleCases = cases.filter((item) => !isCaseArchived(item));
  const sigs: CaseSig[] = visibleCases.map((item) => {
    const refDisplay = extractCaseTransactionReference(item);
    const dateDisplay = extractCaseTransactionDate(item);
    return {
      item,
      refDisplay,
      refNorm: normalizeTransactionReference(refDisplay),
      refReliable: isReliableTransactionReference(refDisplay),
      merchantNorm: extractNormalizedCaseMerchant(item),
      amountPaise: getCaseAmountPaise(item),
      dateDisplay,
      dateParsed: parseNormalizedDate(dateDisplay),
      paymentMethod: extractCasePaymentMethod(item),
      cleanable: isCaseDraftOnlyCleanable(item),
    };
  });

  const arePairPotentialDuplicates = (
    a: CaseSig,
    b: CaseSig
  ): DuplicateMatchKind | null => {
    const sameCategory =
      (a.item.category || '').trim().toLowerCase() ===
      (b.item.category || '').trim().toLowerCase();
    const sameMerchant = Boolean(a.merchantNorm) && a.merchantNorm === b.merchantNorm;
    const sameAmount = a.amountPaise > 0 && a.amountPaise === b.amountPaise;
    const eitherAnchorsArchived =
      (archivedByRetainedId.get(a.item.id)?.length ?? 0) > 0 ||
      (archivedByRetainedId.get(b.item.id)?.length ?? 0) > 0;

    // 1. Reliable transaction reference comparison
    if (a.refReliable && b.refReliable && a.refNorm && b.refNorm) {
      if (a.refNorm === b.refNorm) return 'exact_reference';

      // Both carry different reliable references. Keep genuine separate transactions
      // (distinct bank UTRs with no archived-duplicate chain) unflagged, while still
      // surfacing user-reviewed reconciliation when merchant + category + exact amount
      // are identical AND either:
      //  - One case ALREADY retains archived duplicates for this exact grievance and the
      //    other is an unapproved draft (legacy duplicate chain), OR
      //  - One record captured an Order/Invoice ID while the other captured a Payment UTR, OR
      //  - The two references are near-matches (substring or <= 2 character typo).
      if (sameCategory && sameMerchant && sameAmount && (a.cleanable || b.cleanable)) {
        const formatA = classifyReferenceFormat(a.refDisplay, a.refNorm);
        const formatB = classifyReferenceFormat(b.refDisplay, b.refNorm);
        const isCrossFormat =
          (formatA === 'order_or_invoice' && formatB === 'payment_utr') ||
          (formatA === 'payment_utr' && formatB === 'order_or_invoice');
        const isNearRef = areReferencesNearMatch(a.refNorm, b.refNorm);

        if (eitherAnchorsArchived || isCrossFormat || isNearRef) {
          return 'legacy_mismatched_reference';
        }
      }

      // Otherwise treat as distinct transactions
      return null;
    }

    // 2. Category + normalized merchant + exact positive integer paise amount
    if (!sameCategory || !sameMerchant || !sameAmount) return null;

    const bothCanonicalDates = Boolean(a.dateParsed.canonicalIso && b.dateParsed.canonicalIso);
    const sameCanonicalDate =
      bothCanonicalDates && a.dateParsed.canonicalIso === b.dateParsed.canonicalIso;

    // Identical canonical date -> standard matching_details
    if (sameCanonicalDate) {
      return 'matching_details';
    }

    // At least one date missing or relative (or legacy missing transaction reference)
    if (!bothCanonicalDates) {
      return !a.refReliable || !b.refReliable ? 'legacy_missing_reference' : 'matching_details';
    }

    // Both have different canonical dates, AND at least one lacks a reliable reference:
    // Surface as a legacy missing-reference reconciliation candidate if they are close in time
    // (<= 45 days), OR both are unapproved drafts, OR one already anchors archived duplicates.
    const daysDiff = isoDaysApart(a.dateParsed.canonicalIso, b.dateParsed.canonicalIso);

    if (
      (!a.refReliable || !b.refReliable) &&
      (eitherAnchorsArchived || (a.cleanable && b.cleanable) || (daysDiff !== null && daysDiff <= 45))
    ) {
      return 'legacy_missing_reference';
    }

    return null;
  };

  // Connected-components clustering for potential duplicates
  const visited = new Set<number>();
  const groups: DuplicateCaseGroup[] = [];

  for (let i = 0; i < sigs.length; i++) {
    if (visited.has(i)) continue;
    const componentIndices: number[] = [i];
    visited.add(i);
    let groupMatchKind: DuplicateMatchKind = 'matching_details';

    for (let ptr = 0; ptr < componentIndices.length; ptr++) {
      const currIdx = componentIndices[ptr];
      for (let j = 0; j < sigs.length; j++) {
        if (visited.has(j)) continue;
        const matchKind = arePairPotentialDuplicates(sigs[currIdx], sigs[j]);
        if (matchKind) {
          if (matchKind === 'exact_reference') {
            groupMatchKind = 'exact_reference';
          } else if (
            (matchKind === 'legacy_missing_reference' ||
              matchKind === 'legacy_mismatched_reference') &&
            groupMatchKind !== 'exact_reference'
          ) {
            groupMatchKind = matchKind;
          }
          visited.add(j);
          componentIndices.push(j);
        }
      }
    }

    if (componentIndices.length < 2) continue;

    const componentSigs = componentIndices.map((idx) => sigs[idx]);
    const groupCases = componentSigs.map((s) => s.item);

    // Ranking order for recommendedKeepCaseId:
    // 1. Non-draft / further-progressed cases (cannot be archived)
    // 2. Cases that ALREADY have archived duplicates pointing to them (preserve retained-case chain!)
    // 3. Highest progress (approvals, complaint versions, evidence, timeline, reliable reference)
    // 4. Deterministic referenceCode tie-breaker
    const sorted = [...groupCases].sort((a, b) => {
      const aCleanable = isCaseDraftOnlyCleanable(a) ? 1 : 0;
      const bCleanable = isCaseDraftOnlyCleanable(b) ? 1 : 0;
      if (aCleanable !== bCleanable) return aCleanable - bCleanable;

      const aRetainedCount = archivedByRetainedId.get(a.id)?.length ?? 0;
      const bRetainedCount = archivedByRetainedId.get(b.id)?.length ?? 0;
      if (aRetainedCount !== bRetainedCount) return bRetainedCount - aRetainedCount;

      const aHasReliableRef = isReliableTransactionReference(extractCaseTransactionReference(a)) ? 2 : 0;
      const bHasReliableRef = isReliableTransactionReference(extractCaseTransactionReference(b)) ? 2 : 0;

      const aProgress =
        (a.latestApprovedVersion ?? 0) * 10 +
        (a.latestComplaintVersion ?? 0) * 5 +
        a.evidence.length +
        a.timeline.length +
        aHasReliableRef;
      const bProgress =
        (b.latestApprovedVersion ?? 0) * 10 +
        (b.latestComplaintVersion ?? 0) * 5 +
        b.evidence.length +
        b.timeline.length +
        bHasReliableRef;
      if (aProgress !== bProgress) return bProgress - aProgress;
      return a.referenceCode.localeCompare(b.referenceCode);
    });

    const primary = sorted[0];
    const cleanableDuplicateIds = sorted
      .slice(1)
      .filter((c) => isCaseDraftOnlyCleanable(c))
      .map((c) => c.id);

    const firstRef =
      sorted
        .map((c) => extractCaseTransactionReference(c))
        .find((v): v is string => Boolean(v && isReliableTransactionReference(v))) ||
      sorted.map((c) => extractCaseTransactionReference(c)).find((v): v is string => Boolean(v)) ||
      null;

    const firstDate =
      sorted.map((c) => extractCaseTransactionDate(c)).find((v): v is string => Boolean(v)) ||
      null;

    const caseDetails: Record<string, DuplicateCaseComparisonItem> = {};
    const retainedArchivedByCaseId: Record<string, Array<{ id: string; referenceCode: string }>> = {};
    let missingReferenceCount = 0;

    for (const c of sorted) {
      const refVal = extractCaseTransactionReference(c);
      const hasReliable = isReliableTransactionReference(refVal);
      if (!hasReliable) missingReferenceCount += 1;
      const retainedList = archivedByRetainedId.get(c.id) ?? [];
      if (retainedList.length > 0) {
        retainedArchivedByCaseId[c.id] = retainedList;
      }
      caseDetails[c.id] = {
        caseId: c.id,
        referenceCode: c.referenceCode,
        merchant: c.merchant,
        category: c.category,
        amountPaise: getCaseAmountPaise(c),
        transactionReference: hasReliable ? refVal : null,
        hasReliableReference: hasReliable,
        transactionDate: extractCaseTransactionDate(c),
        paymentMethod: extractCasePaymentMethod(c),
        status: c.status,
        createdAt: c.createdAt,
        cleanable: isCaseDraftOnlyCleanable(c),
        retainedArchivedRefs: retainedList.map((r) => r.referenceCode),
      };
    }

    groups.push({
      groupKey:
        groupMatchKind === 'exact_reference' && firstRef
          ? `ref:${normalizeTransactionReference(firstRef)}`
          : `sig:${primary.category.toLowerCase()}|${normalizeMerchantName(primary.merchant)}|${getCaseAmountPaise(primary)}|${primary.id}`,
      merchant: primary.merchant,
      category: primary.category,
      amountPaise: getCaseAmountPaise(primary),
      transactionReference: firstRef && isReliableTransactionReference(firstRef) ? firstRef : null,
      transactionDate: firstDate,
      matchKind: groupMatchKind,
      cases: sorted,
      caseDetails,
      retainedArchivedByCaseId,
      missingReferenceCount,
      recommendedKeepCaseId: primary.id,
      cleanableDuplicateIds,
    });
  }

  return groups;
}

/**
 * Shared dashboard/portfolio metric calculation so HomePage and MyCasesPage
 * always display accurate, synchronized counts and INR totals.
 *
 * Archived duplicate cases are strictly excluded from active counts, open-case
 * totals, disputed INR totals, and recovered totals, while remaining counted
 * in `archivedCount` and `storedTotalCount` (distinguishing visible portfolio
 * metrics from stored-record counts).
 */
export function computeDashboardCaseMetrics(cases: readonly GrievanceCase[]): DashboardCaseMetrics {
  const archived = cases.filter((c) => isCaseArchived(c));
  const visible = cases.filter((c) => !isCaseArchived(c));
  const active = visible.filter((c) => c.status !== 'Resolved');
  const resolved = visible.filter((c) => c.status === 'Resolved');
  const disputedTotalPaise = active.reduce((sum, c) => sum + getCaseAmountPaise(c), 0);
  const recoveredTotalPaise = resolved.reduce((sum, c) => sum + getCaseAmountPaise(c), 0);

  return {
    activeCount: active.length,
    resolvedCount: resolved.length,
    archivedCount: archived.length,
    visibleTotalCount: visible.length,
    storedTotalCount: cases.length,
    totalCount: visible.length,
    disputedTotalPaise,
    disputedTotalRupees: Math.round(disputedTotalPaise / 100),
    recoveredTotalPaise,
    recoveredTotalRupees: Math.round(recoveredTotalPaise / 100),
    actionNeededCount: active.filter((c) => c.status === 'Action Needed').length,
  };
}
