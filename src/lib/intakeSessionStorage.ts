/**
 * Minimized, Owner-Scoped Browser Session Storage for Grievance Intake
 *
 * Security & Privacy Hardening (Phase 3A):
 * - NEVER stores grievance payloads or conversation history in persistent `localStorage`.
 * - Uses `window.sessionStorage` (`resolve_intake_session_v2:`) strictly scoped to the
 *   authenticated user's UID (or demo scope) for same-session refresh and retry idempotency.
 * - Actively purges legacy `localStorage` entries (`resolve_intake_session_v1:*`).
 * - After successful persistence (`SAVED`), reduces stored state to an opaque session/receipt
 *   record ONLY (sessionId, caseId, idempotencyKey, savedResult) — zero grievance text or facts.
 * - Pre-save recovery omits conversation history (`messages`), raw audio, document contents,
 *   credentials (OTP, PIN, CVV, password), card numbers, Aadhaar, PAN, IFSC, and bank accounts.
 * - Enforces `privacy.keepVoiceTranscripts === false` by excluding voice-derived descriptions
 *   and translations from browser storage.
 */

import {
  GRIEVANCE_SCHEMA_VERSION,
  computeMissingFields,
  isValidGrievanceCategory,
  isValidIntakeLanguage,
  redactSensitiveUserData,
  type GrievanceCategory,
  type IntakeConversationTurn,
  type IntakeFactKey,
  type IntakeFactsMap,
  type IntakeWorkflowState,
  type StructuredGrievanceRecord,
  type SupportedIntakeLanguage,
} from '@/src/types/grievanceIntake';

export type IntakeSaveOutcome =
  | 'idle'
  | 'saved'
  | 'already_saved'
  | 'saved_refresh_failed'
  | 'save_failed';

export interface SavedCaseOutcomeMeta {
  caseId: string;
  referenceCode: string;
  outcome: 'saved' | 'already_saved' | 'saved_refresh_failed';
  savedAt: string;
  refreshErrorMessage?: string;
}

/**
 * In-memory shape returned to GrievanceIntakePage on restore.
 * Conversation history (`messages`) is NEVER persisted to browser storage and always restores empty.
 */
export interface PersistedIntakeSession {
  version: 2;
  ownerUid: string;
  sessionId: string;
  record: StructuredGrievanceRecord;
  messages: IntakeConversationTurn[];
  activeQuestionField: IntakeFactKey | null;
  savedResult: SavedCaseOutcomeMeta | null;
  originatedFromVoice?: boolean;
  updatedAt: string;
}

export interface SaveIntakeSessionOptions {
  keepVoiceTranscripts?: boolean;
  originatedFromVoice?: boolean;
  storage?: Storage | null;
  localStorage?: Storage | null;
}

interface StoredSavedReceiptPayload {
  version: 2;
  mode: 'saved_receipt';
  ownerUid: string;
  sessionId: string;
  caseId: string;
  idempotencyKey: string;
  preferredLanguage: SupportedIntakeLanguage;
  savedResult: SavedCaseOutcomeMeta;
  updatedAt: string;
}

interface StoredMinimizedDraftPayload {
  version: 2;
  mode: 'active_draft';
  ownerUid: string;
  sessionId: string;
  caseId: string;
  idempotencyKey: string;
  preferredLanguage: SupportedIntakeLanguage;
  category: GrievanceCategory | null;
  subcategory: string | null;
  intakeStatus: IntakeWorkflowState;
  activeQuestionField: IntakeFactKey | null;
  askedFieldKeys: IntakeFactKey[];
  missingInformation: IntakeFactKey[];
  originatedFromVoice: boolean;
  minimalConfirmedFacts: IntakeFactsMap;
  minimalAiFacts: IntakeFactsMap;
  redactedDescriptionPreview: string;
  redactedTranslationPreview: string | null;
  updatedAt: string;
}

type StoredSessionPayload = StoredSavedReceiptPayload | StoredMinimizedDraftPayload;

export const INTAKE_SESSION_STORAGE_PREFIX = 'resolve_intake_session_v2:';
export const LEGACY_INTAKE_LOCAL_STORAGE_PREFIX = 'resolve_intake_session_v1:';
const SAFE_ID_PATTERN = /^[a-zA-Z0-9_-]{1,128}$/;

export function generateIntakeSessionId(): string {
  const bytes = new Uint8Array(10);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
  } else {
    for (let i = 0; i < bytes.length; i++) {
      bytes[i] = Math.floor(Math.random() * 256);
    }
  }
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `sess_${hex}`;
}

export function getIntakeSessionStorageKey(ownerUid: string, isDemoMode: boolean): string {
  const safeScope = isDemoMode
    ? 'demo'
    : ownerUid.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 128) || 'anonymous';
  return `${INTAKE_SESSION_STORAGE_PREFIX}${safeScope}`;
}

/**
 * Redacts credentials, financial identifiers, identity numbers, and embedded
 * media/document payloads before anything is written to sessionStorage.
 */
export function redactSensitiveBrowserStorageText(text: string): string {
  if (!text) return '';
  return redactSensitiveUserData(text)
    // Strip data-URI audio/image/document payloads
    .replace(/data:(?:audio|video|image|application)\/[^;\s]+;base64,[A-Za-z0-9+/=]+/gi, '[redacted-media]')
    // Redact Aadhaar-like 12-digit sequences
    .replace(/\b\d{4}[\s-]?\d{4}[\s-]?\d{4}\b/g, '[redacted-id-number]')
    // Redact Indian PAN numbers
    .replace(/\b[A-Z]{5}\d{4}[A-Z]\b/gi, '[redacted-pan]')
    // Redact Indian IFSC codes
    .replace(/\b[A-Z]{4}0[A-Z0-9]{6}\b/gi, '[redacted-ifsc]')
    // Redact explicit bank account numbers
    .replace(
      /\b(?:bank\s+)?(?:account|a\/c|acct)(?:\s*(?:no\.?|number))?(?:\s*(?:is|:|=|-))?\s*\d{9,18}\b/gi,
      '[redacted-account]'
    )
    // Redact Bearer / JWT credentials
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [redacted]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[redacted-jwt]');
}

function sanitizeFactsForSessionStorage(facts: IntakeFactsMap | undefined): IntakeFactsMap {
  if (!facts || typeof facts !== 'object') return {};
  const cleaned: IntakeFactsMap = {};
  for (const [rawKey, rawVal] of Object.entries(facts)) {
    const key = rawKey as IntakeFactKey;
    if (rawVal === undefined || rawVal === null) continue;
    if (typeof rawVal === 'string') {
      const redacted = redactSensitiveBrowserStorageText(rawVal).trim().slice(0, 240);
      if (redacted) {
        cleaned[key] = redacted;
      }
    } else if (typeof rawVal === 'number' && Number.isFinite(rawVal)) {
      cleaned[key] = rawVal;
    } else if (typeof rawVal === 'boolean') {
      cleaned[key] = rawVal;
    }
  }
  return cleaned;
}

function resolveSessionStorage(explicit?: Storage | null): Storage | null {
  if (explicit !== undefined) return explicit;
  try {
    if (typeof window !== 'undefined' && window.sessionStorage) {
      return window.sessionStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function resolveLocalStorage(explicit?: Storage | null): Storage | null {
  if (explicit !== undefined) return explicit;
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function removeKeysByPrefixes(storage: Storage | null, prefixes: readonly string[]): number {
  if (!storage) return 0;
  let removed = 0;
  try {
    const keysToRemove: string[] = [];
    for (let i = 0; i < storage.length; i += 1) {
      const k = storage.key(i);
      if (k && prefixes.some((prefix) => k.startsWith(prefix))) {
        keysToRemove.push(k);
      }
    }
    for (const k of keysToRemove) {
      storage.removeItem(k);
      removed += 1;
    }
  } catch {
    // Ignore storage enumeration errors in restricted browsing contexts
  }
  return removed;
}

/**
 * Removes legacy persistent `localStorage` intake entries (`resolve_intake_session_v1:*`)
 * and any accidentally written v2 keys from `localStorage`. Never touches non-sensitive
 * UI preferences (`resolve_lang`, `resolve_appearance`).
 */
export function purgeLegacyLocalStorageIntakeSessions(
  explicitLocalStorage?: Storage | null
): number {
  const localStore = resolveLocalStorage(explicitLocalStorage);
  return removeKeysByPrefixes(localStore, [
    LEGACY_INTAKE_LOCAL_STORAGE_PREFIX,
    INTAKE_SESSION_STORAGE_PREFIX,
  ]);
}

/**
 * Clears ALL intake session records across both `sessionStorage` and `localStorage`
 * (used on logout, account deletion, account switching, and authentication loss).
 */
export function clearAllPersistedIntakeSessions(
  explicitSessionStorage?: Storage | null,
  explicitLocalStorage?: Storage | null
): void {
  const sessionStore = resolveSessionStorage(explicitSessionStorage);
  removeKeysByPrefixes(sessionStore, [
    INTAKE_SESSION_STORAGE_PREFIX,
    LEGACY_INTAKE_LOCAL_STORAGE_PREFIX,
  ]);
  purgeLegacyLocalStorageIntakeSessions(explicitLocalStorage);
}

function isValidSavedResult(candidate: unknown): candidate is SavedCaseOutcomeMeta {
  if (!candidate || typeof candidate !== 'object') return false;
  const s = candidate as Partial<SavedCaseOutcomeMeta>;
  return (
    typeof s.caseId === 'string' &&
    SAFE_ID_PATTERN.test(s.caseId) &&
    typeof s.referenceCode === 'string' &&
    s.referenceCode.length >= 4 &&
    (s.outcome === 'saved' ||
      s.outcome === 'already_saved' ||
      s.outcome === 'saved_refresh_failed') &&
    typeof s.savedAt === 'string'
  );
}

function isStorageLike(value: unknown): value is Storage {
  return (
    Boolean(value) &&
    typeof value === 'object' &&
    typeof (value as Storage).getItem === 'function' &&
    typeof (value as Storage).setItem === 'function' &&
    typeof (value as Storage).removeItem === 'function'
  );
}

function reconstructRecordFromMinimizedDraft(
  draft: StoredMinimizedDraftPayload,
  expectedOwner: string
): StructuredGrievanceRecord {
  const confirmed = sanitizeFactsForSessionStorage(draft.minimalConfirmedFacts);
  const ai = sanitizeFactsForSessionStorage(draft.minimalAiFacts);

  const effective = (key: IntakeFactKey) => {
    if (Object.prototype.hasOwnProperty.call(confirmed, key) && confirmed[key] !== undefined) {
      return confirmed[key];
    }
    return ai[key];
  };
  const strOrNull = (key: IntakeFactKey): string | null => {
    const v = effective(key);
    return typeof v === 'string' && v.trim() ? v.trim() : null;
  };
  const paiseOrNull = (key: IntakeFactKey): number | null => {
    const v = effective(key);
    return typeof v === 'number' && Number.isInteger(v) && v >= 0 && v <= 1_000_000_000 ? v : null;
  };

  const normalizedStatus: IntakeWorkflowState =
    draft.intakeStatus === 'SAVING' ? 'CONFIRMED' : draft.intakeStatus;

  const record: StructuredGrievanceRecord = {
    caseId: draft.caseId,
    idempotencyKey: draft.idempotencyKey,
    ownerUid: expectedOwner,
    category: isValidGrievanceCategory(draft.category) ? draft.category : null,
    subcategory: typeof draft.subcategory === 'string' ? draft.subcategory : strOrNull('subcategory'),
    originalDescription:
      typeof draft.redactedDescriptionPreview === 'string' ? draft.redactedDescriptionPreview : '',
    translatedDescription:
      typeof draft.redactedTranslationPreview === 'string'
        ? draft.redactedTranslationPreview
        : null,
    preferredLanguage: draft.preferredLanguage,
    merchant: strOrNull('merchant'),
    transactionReference: strOrNull('transactionReference'),
    relevantDates: {
      transactionDate: strOrNull('transactionDate'),
      refundRequestDate: strOrNull('refundRequestDate'),
      purchaseDate: strOrNull('purchaseDate'),
      billingPeriod: strOrNull('billingPeriod'),
      promisedTimeline: strOrNull('promisedTimeline'),
    },
    amountPaise: paiseOrNull('amountPaise'),
    expectedAmountPaise: paiseOrNull('expectedAmountPaise'),
    currency: 'INR',
    userConfirmedFacts: confirmed,
    aiExtractedFacts: ai,
    missingInformation: [],
    askedFieldKeys: Array.isArray(draft.askedFieldKeys) ? draft.askedFieldKeys : [],
    previousResolutionAttempts: strOrNull('previousAttempts'),
    desiredOutcome: strOrNull('desiredOutcome'),
    intakeStatus: normalizedStatus,
    createdAt: draft.updatedAt,
    updatedAt: draft.updatedAt,
    schemaVersion: GRIEVANCE_SCHEMA_VERSION,
  };
  record.missingInformation = computeMissingFields(record);
  return record;
}

function reconstructSavedReceiptRecord(
  receipt: StoredSavedReceiptPayload,
  expectedOwner: string
): StructuredGrievanceRecord {
  return {
    caseId: receipt.caseId,
    idempotencyKey: receipt.idempotencyKey,
    ownerUid: expectedOwner,
    category: null,
    subcategory: null,
    originalDescription: '',
    translatedDescription: null,
    preferredLanguage: receipt.preferredLanguage,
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
    intakeStatus: 'SAVED',
    createdAt: receipt.savedResult.savedAt,
    updatedAt: receipt.updatedAt,
    schemaVersion: GRIEVANCE_SCHEMA_VERSION,
  };
}

/**
 * Loads the minimized intake recovery state strictly from `sessionStorage` for the
 * authenticated user's UID (or demo scope). Automatically purges legacy `localStorage`
 * entries. Never returns another user's session or conversation history.
 */
export function loadPersistedIntakeSession(
  ownerUid: string,
  isDemoMode: boolean,
  explicitSessionStorage?: Storage | null,
  explicitLocalStorage?: Storage | null
): PersistedIntakeSession | null {
  // Always clean up any legacy localStorage records before loading
  purgeLegacyLocalStorageIntakeSessions(explicitLocalStorage);

  const storage = resolveSessionStorage(explicitSessionStorage);
  if (!storage || (!isDemoMode && !ownerUid)) return null;

  const expectedOwner = isDemoMode ? ownerUid || 'demo-user' : ownerUid;
  const key = getIntakeSessionStorageKey(expectedOwner, isDemoMode);

  try {
    const raw = storage.getItem(key);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredSessionPayload>;
    if (!parsed || parsed.version !== 2) return null;
    if (parsed.ownerUid !== expectedOwner) return null;
    if (typeof parsed.sessionId !== 'string' || !SAFE_ID_PATTERN.test(parsed.sessionId)) {
      return null;
    }
    if (typeof parsed.caseId !== 'string' || !SAFE_ID_PATTERN.test(parsed.caseId)) {
      return null;
    }
    if (typeof parsed.idempotencyKey !== 'string' || parsed.idempotencyKey.trim().length < 6) {
      return null;
    }
    if (!isValidIntakeLanguage(parsed.preferredLanguage)) {
      return null;
    }

    const updatedAt =
      typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString();

    if (parsed.mode === 'saved_receipt') {
      if (!isValidSavedResult(parsed.savedResult)) return null;
      return {
        version: 2,
        ownerUid: expectedOwner,
        sessionId: parsed.sessionId,
        record: reconstructSavedReceiptRecord(parsed as StoredSavedReceiptPayload, expectedOwner),
        messages: [],
        activeQuestionField: null,
        savedResult: parsed.savedResult,
        originatedFromVoice: false,
        updatedAt,
      };
    }

    if (parsed.mode === 'active_draft') {
      const draft = parsed as StoredMinimizedDraftPayload;
      return {
        version: 2,
        ownerUid: expectedOwner,
        sessionId: draft.sessionId,
        record: reconstructRecordFromMinimizedDraft(draft, expectedOwner),
        messages: [],
        activeQuestionField:
          typeof draft.activeQuestionField === 'string'
            ? (draft.activeQuestionField as IntakeFactKey)
            : null,
        savedResult: null,
        originatedFromVoice: Boolean(draft.originatedFromVoice),
        updatedAt,
      };
    }

    return null;
  } catch {
    return null;
  }
}

/**
 * Persists a minimized, redacted recovery payload to `sessionStorage` ONLY.
 * - After successful persistence (`SAVED`), stores ONLY the opaque session identifiers
 *   and save receipt (`mode: 'saved_receipt'`), scrubbing all grievance details.
 * - Pre-save, stores ONLY minimized redacted draft fields (`mode: 'active_draft'`)
 *   without conversation history (`messages`), raw audio, documents, or credentials.
 * - When `keepVoiceTranscripts === false` and `originatedFromVoice === true`, omits
 *   voice-derived description and translation previews completely.
 */
export function savePersistedIntakeSession(
  ownerUid: string,
  isDemoMode: boolean,
  session: Omit<PersistedIntakeSession, 'version'> & { version?: 1 | 2 },
  optionsOrStorage?: Storage | SaveIntakeSessionOptions | null,
  explicitLocalStorage?: Storage | null
): void {
  const options: SaveIntakeSessionOptions = isStorageLike(optionsOrStorage)
    ? { storage: optionsOrStorage, localStorage: explicitLocalStorage }
    : optionsOrStorage || {};

  purgeLegacyLocalStorageIntakeSessions(options.localStorage ?? explicitLocalStorage);

  const storage = resolveSessionStorage(options.storage);
  if (!storage || (!isDemoMode && !ownerUid)) return;
  const expectedOwner = isDemoMode ? ownerUid || 'demo-user' : ownerUid;
  const key = getIntakeSessionStorageKey(expectedOwner, isDemoMode);

  try {
    const now = new Date().toISOString();
    const isSaved = session.record.intakeStatus === 'SAVED' || Boolean(session.savedResult);

    if (isSaved && session.savedResult && isValidSavedResult(session.savedResult)) {
      const receiptPayload: StoredSavedReceiptPayload = {
        version: 2,
        mode: 'saved_receipt',
        ownerUid: expectedOwner,
        sessionId: session.sessionId,
        caseId: session.record.caseId,
        idempotencyKey: session.record.idempotencyKey,
        preferredLanguage: session.record.preferredLanguage,
        savedResult: {
          caseId: session.savedResult.caseId,
          referenceCode: session.savedResult.referenceCode,
          outcome: session.savedResult.outcome,
          savedAt: session.savedResult.savedAt,
          ...(session.savedResult.refreshErrorMessage
            ? {
                refreshErrorMessage: redactSensitiveBrowserStorageText(
                  session.savedResult.refreshErrorMessage
                ).slice(0, 200),
              }
            : {}),
        },
        updatedAt: now,
      };
      storage.setItem(key, JSON.stringify(receiptPayload));
      return;
    }

    const originatedFromVoice = Boolean(
      options.originatedFromVoice ?? session.originatedFromVoice
    );
    const keepVoiceTranscripts = Boolean(options.keepVoiceTranscripts);
    const omitVoiceDescription = originatedFromVoice && !keepVoiceTranscripts;

    const draftPayload: StoredMinimizedDraftPayload = {
      version: 2,
      mode: 'active_draft',
      ownerUid: expectedOwner,
      sessionId: session.sessionId,
      caseId: session.record.caseId,
      idempotencyKey: session.record.idempotencyKey,
      preferredLanguage: session.record.preferredLanguage,
      category: session.record.category,
      subcategory: session.record.subcategory
        ? redactSensitiveBrowserStorageText(session.record.subcategory).slice(0, 120)
        : null,
      intakeStatus:
        session.record.intakeStatus === 'SAVING' ? 'CONFIRMED' : session.record.intakeStatus,
      activeQuestionField: session.activeQuestionField,
      askedFieldKeys: Array.isArray(session.record.askedFieldKeys)
        ? [...session.record.askedFieldKeys]
        : [],
      missingInformation: Array.isArray(session.record.missingInformation)
        ? [...session.record.missingInformation]
        : [],
      originatedFromVoice,
      minimalConfirmedFacts: sanitizeFactsForSessionStorage(session.record.userConfirmedFacts),
      minimalAiFacts: sanitizeFactsForSessionStorage(session.record.aiExtractedFacts),
      redactedDescriptionPreview: omitVoiceDescription
        ? ''
        : redactSensitiveBrowserStorageText(session.record.originalDescription).slice(0, 600),
      redactedTranslationPreview: omitVoiceDescription
        ? null
        : session.record.translatedDescription
          ? redactSensitiveBrowserStorageText(session.record.translatedDescription).slice(0, 600)
          : null,
      updatedAt: now,
    };

    storage.setItem(key, JSON.stringify(draftPayload));
  } catch {
    // Storage quota or private browsing restriction — fail silently without breaking intake
  }
}

/**
 * Strips any voice-derived description or translation from the active owner's
 * `sessionStorage` entry immediately when `privacy.keepVoiceTranscripts` is disabled.
 */
export function scrubVoiceTranscriptsFromSessionStorage(
  ownerUid: string,
  isDemoMode: boolean,
  explicitSessionStorage?: Storage | null
): void {
  const storage = resolveSessionStorage(explicitSessionStorage);
  if (!storage || (!isDemoMode && !ownerUid)) return;
  const expectedOwner = isDemoMode ? ownerUid || 'demo-user' : ownerUid;
  const key = getIntakeSessionStorageKey(expectedOwner, isDemoMode);
  try {
    const raw = storage.getItem(key);
    if (!raw) return;
    const parsed = JSON.parse(raw) as Partial<StoredSessionPayload>;
    if (
      parsed &&
      parsed.version === 2 &&
      parsed.mode === 'active_draft' &&
      parsed.ownerUid === expectedOwner &&
      parsed.originatedFromVoice
    ) {
      const scrubbed: StoredMinimizedDraftPayload = {
        ...(parsed as StoredMinimizedDraftPayload),
        redactedDescriptionPreview: '',
        redactedTranslationPreview: null,
        updatedAt: new Date().toISOString(),
      };
      storage.setItem(key, JSON.stringify(scrubbed));
    }
  } catch {
    // Ignore parse/storage errors
  }
}

export function clearPersistedIntakeSession(
  ownerUid: string,
  isDemoMode: boolean,
  explicitSessionStorage?: Storage | null,
  explicitLocalStorage?: Storage | null
): void {
  const storage = resolveSessionStorage(explicitSessionStorage);
  if (storage && (isDemoMode || ownerUid)) {
    const expectedOwner = isDemoMode ? ownerUid || 'demo-user' : ownerUid;
    const key = getIntakeSessionStorageKey(expectedOwner, isDemoMode);
    try {
      storage.removeItem(key);
    } catch {
      // Ignore storage removal errors
    }
  }
  purgeLegacyLocalStorageIntakeSessions(explicitLocalStorage);
}
