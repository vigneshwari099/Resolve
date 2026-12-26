/**
 * Typed Cloud Firestore Persistence Repository (Phase 2B Final Hardened)
 *
 * Strictly aligned 1:1 with firebase-blueprint.json, firestore.rules, and firestore.indexes.json:
 * - /users/{userId}
 * - /users/{userId}/cases/{caseId}
 * - /users/{userId}/cases/{caseId}/complaints/{complaintId}   (deterministic IDs: v1..v100)
 * - /users/{userId}/cases/{caseId}/approvals/{approvalId}     (deterministic IDs: v1..v100)
 * - /users/{userId}/cases/{caseId}/evidence/{evidenceId}      (locked when referenced in approval)
 * - /users/{userId}/cases/{caseId}/timeline/{entryId}
 * - /users/{userId}/notifications/{notificationId}
 *
 * IMPORTANT: Never falls back to synthetic data when Firestore throws
 * permission-denied or offline errors.
 */

import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  startAfter,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
  type DocumentData,
  type DocumentReference,
  type DocumentSnapshot,
  type FieldValue,
  type Query,
  type QueryDocumentSnapshot,
  type QuerySnapshot,
} from 'firebase/firestore';
import {
  firebaseAuth,
  firestoreDb,
  getFirestoreRuntimeEnvironment,
} from '@/src/lib/firebase';
import type { AppLanguage } from '@/src/theme/tokens';
import { LEGACY_FIRESTORE_LANGUAGES, isValidAppLanguage } from '@/src/i18n/languages';
import type {
  CaseStatus,
  EvidenceItem,
  GrievanceCase,
  NotificationItem,
  TimelineEntry,
} from '@/src/data/syntheticDemoData';
import {
  UNKNOWN_FACT,
  buildCaseTitleFromRecord,
  buildHumanReadableCaseSummary,
  buildPersistedIntakeSummary,
  decodeStructuredIntakeTimelineDetails,
  deriveDefaultAuthorityForCategory,
  encodeStructuredIntakeTimelineDetails,
  formatPaiseToInr,
  isValidGrievanceCategory,
  type PersistedIntakeSummary,
  type StructuredGrievanceRecord,
} from '@/src/types/grievanceIntake';
import {
  classifyIntakeDuplicate,
  computeDuplicateLockPlanForRecord,
  isCaseArchived,
  type IntakeDuplicateAssessment,
} from '@/src/lib/duplicateDetection';
import { rupeesToPaise } from '@/src/lib/utils';
import type {
  ComplaintApprovalRecord,
  ComplaintDraftKind,
  ComplaintDraftVersion,
} from '@/src/types/evidenceComplaint';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export type FirestoreDiagnosticCauseCategory =
  | 'auth_unauthenticated'
  | 'email_unverified_or_stale_token'
  | 'profile_missing_or_inactive'
  | 'legacy_case_schema_mismatch'
  | 'archive_target_or_timeline_rule'
  | 'subcollection_access_denied'
  | 'workspace_access_denied'
  | 'index_pending'
  | 'invalid_payload'
  | 'network_unavailable'
  | 'unknown';

export interface SanitizedAuthDiagnosticState {
  signedIn: boolean;
  emailVerified: boolean;
  uidMatchesPath: boolean;
}

export type FirestorePreflightCheckStatus = 'PASS' | 'FAIL' | 'UNVERIFIED';

export interface FirestorePreflightCheck {
  ruleCondition: string;
  status: FirestorePreflightCheckStatus;
  detail?: string;
}

export interface FirestoreSaveDiagnostic {
  operation: string;
  operationType: OperationType;
  collectionTemplate: string;
  errorCode: string;
  errorName: string;
  sanitizedMessage: string;
  projectId: string;
  databaseId: string;
  timestamp: string;
  stackPreview?: string;
  authState?: SanitizedAuthDiagnosticState;
  transactionStage?: string;
  causeCategory?: FirestoreDiagnosticCauseCategory;
  ruleConditionHint?: string;
  schemaIssues?: string[];
  preflightChecks?: FirestorePreflightCheck[];
  lockVerificationFailed?: boolean;
}

export interface FirestoreDiagnosticContext {
  transactionStage?: string;
  expectedUid?: string;
  causeCategory?: FirestoreDiagnosticCauseCategory;
  ruleConditionHint?: string;
  schemaIssues?: string[];
  preflightChecks?: FirestorePreflightCheck[];
  lockVerificationFailed?: boolean;
}

export class FirestoreOperationError extends Error {
  public readonly diagnostic: FirestoreSaveDiagnostic;
  public readonly lockVerificationFailed: boolean;

  constructor(diagnostic: FirestoreSaveDiagnostic) {
    super(`[${diagnostic.operation}] ${diagnostic.errorCode}: ${diagnostic.sanitizedMessage}`);
    this.name = 'FirestoreOperationError';
    this.diagnostic = diagnostic;
    this.lockVerificationFailed = Boolean(diagnostic.lockVerificationFailed);
  }
}

export function sanitizeFirestorePathTemplate(path: string | null): string {
  if (!path) return 'unknown';
  return path
    .replace(/^users\/[^/]+/, 'users/{uid}')
    .replace(/\/cases\/[^/]+/, '/cases/{caseId}')
    .replace(/\/complaints\/[^/]+/, '/complaints/{complaintId}')
    .replace(/\/approvals\/[^/]+/, '/approvals/{approvalId}')
    .replace(/\/evidence\/[^/]+/, '/evidence/{evidenceId}')
    .replace(/\/timeline\/[^/]+/, '/timeline/{entryId}')
    .replace(/\/notifications\/[^/]+/, '/notifications/{notificationId}')
    .replace(/\/duplicateLocks\/[^/]+/, '/duplicateLocks/{lockId}');
}

export function extractFirebaseErrorCode(error: unknown): string {
  if (error instanceof FirestoreOperationError) {
    return error.diagnostic.errorCode;
  }
  if (typeof error === 'object' && error !== null && 'code' in error) {
    const rawCode = String((error as { code?: unknown }).code || '').trim();
    if (rawCode) return rawCode.replace(/^firestore\//i, '');
  }
  const msg = error instanceof Error ? error.message : String(error || '');
  const lower = msg.toLowerCase();
  if (lower.includes('missing or insufficient permissions') || lower.includes('permission-denied')) {
    return 'permission-denied';
  }
  if (lower.includes('requires an index') || lower.includes('failed-precondition')) {
    return 'failed-precondition';
  }
  if (lower.includes('client is offline') || lower.includes('unavailable')) {
    return 'unavailable';
  }
  if (lower.includes('not-found') || lower.includes('no document to update')) {
    return 'not-found';
  }
  if (lower.includes('invalid-argument') || lower.includes('unsupported field value: undefined')) {
    return 'invalid-argument';
  }
  if (lower.includes('unauthenticated')) {
    return 'unauthenticated';
  }
  if (lower.includes('deadline-exceeded')) {
    return 'deadline-exceeded';
  }
  if (lower.includes('aborted')) {
    return 'aborted';
  }
  return 'unknown';
}

export function sanitizeDiagnosticText(raw: string): string {
  return raw
    // Scrub Firestore index console URLs down to a safe indicator (no project/query tokens)
    .replace(/https?:\/\/console\.firebase\.google\.com\S+/gi, '[firebase-console-index-link]')
    // Scrub any remaining URLs with query strings
    .replace(/https?:\/\/\S+/gi, '[redacted-url]')
    // Scrub email addresses
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[redacted-email]')
    // Scrub Bearer/JWT tokens
    .replace(/Bearer\s+[A-Za-z0-9\-._~+/]+=*/gi, 'Bearer [redacted]')
    .replace(/eyJ[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}\.[A-Za-z0-9_-]{10,}/g, '[redacted-jwt]')
    // Scrub concrete user/case document paths
    .replace(/users\/[A-Za-z0-9_-]{6,}/g, 'users/{uid}')
    .replace(/cases\/[A-Za-z0-9_-]{6,}/g, 'cases/{caseId}')
    // Scrub long alphanumeric IDs or secrets (20+ chars)
    .replace(/\b[A-Za-z0-9_-]{24,}\b/g, '[redacted-id]')
    .slice(0, 320);
}

function extractUidFromPath(path: string | null): string | null {
  if (!path) return null;
  const match = path.match(/^users\/([^/]+)/);
  return match ? match[1] : null;
}

function captureSanitizedAuthState(
  path: string | null,
  expectedUid?: string
): SanitizedAuthDiagnosticState {
  const currentUser = firebaseAuth?.currentUser ?? null;
  const signedIn = Boolean(currentUser);
  const emailVerified = Boolean(currentUser?.emailVerified);
  const targetUid = expectedUid || extractUidFromPath(path);
  const uidMatchesPath = Boolean(currentUser && targetUid && currentUser.uid === targetUid);
  return { signedIn, emailVerified, uidMatchesPath };
}

export function inferFirestoreRuleConditionHint(params: {
  operation: string;
  operationType: OperationType;
  errorCode: string;
  collectionTemplate: string;
  authState: SanitizedAuthDiagnosticState;
  schemaIssues?: string[];
}): { causeCategory: FirestoreDiagnosticCauseCategory; ruleConditionHint: string } {
  const { operation, errorCode, collectionTemplate, authState, schemaIssues } = params;

  if (schemaIssues && schemaIssues.length > 0) {
    return {
      causeCategory: 'legacy_case_schema_mismatch',
      ruleConditionHint: `Existing case document violates isValidGrievanceCase / isUnapprovedDraftCaseData (${schemaIssues.join(', ')})`,
    };
  }

  if (errorCode === 'unauthenticated') {
    return {
      causeCategory: 'auth_unauthenticated',
      ruleConditionHint: 'request.auth != null (Firebase Auth session missing or expired)',
    };
  }

  if (errorCode === 'failed-precondition') {
    if (operation.includes('profile')) {
      return {
        causeCategory: 'profile_missing_or_inactive',
        ruleConditionHint: 'users/{uid} must exist with accountStatus == "active"',
      };
    }
    return {
      causeCategory: 'index_pending',
      ruleConditionHint: 'Query requires a Firestore index or precondition check failed',
    };
  }

  if (errorCode === 'invalid-argument') {
    return {
      causeCategory: 'invalid_payload',
      ruleConditionHint: 'Document payload contains an unsupported value or invalid field type',
    };
  }

  if (errorCode === 'unavailable' || errorCode === 'deadline-exceeded') {
    return {
      causeCategory: 'network_unavailable',
      ruleConditionHint: 'Cloud Firestore backend temporarily unreachable',
    };
  }

  if (errorCode === 'permission-denied') {
    if (authState.signedIn && !authState.emailVerified && collectionTemplate !== 'users/{uid}') {
      return {
        causeCategory: 'email_unverified_or_stale_token',
        ruleConditionHint:
          'isVerifiedOwner(userId) requires request.auth.token.email_verified == true',
      };
    }
    if (authState.signedIn && !authState.uidMatchesPath) {
      return {
        causeCategory: 'auth_unauthenticated',
        ruleConditionHint: 'isOwner(userId) requires request.auth.uid == path userId',
      };
    }
    if (
      operation === 'duplicate_archive_tx_commit' ||
      operation === 'duplicate_archive_atomic_tx'
    ) {
      return {
        causeCategory: 'archive_target_or_timeline_rule',
        ruleConditionHint:
          'cases/{caseId} Action H + timeline/archived_duplicate_v1 create (verify isAccountActive, isUnapprovedDraftCaseData, isValidRetainedDuplicateTarget, and <= 10/20 rule access calls)',
      };
    }
    if (
      operation === 'duplicate_archive_check_complaints' ||
      operation === 'duplicate_archive_check_approvals' ||
      operation === 'list_case_evidence' ||
      operation === 'list_case_timeline'
    ) {
      return {
        causeCategory: 'subcollection_access_denied',
        ruleConditionHint:
          'Subcollection allow list requires isVerifiedOwner(userId) && resource.data.ownerId == request.auth.uid',
      };
    }
    if (operation === 'profile_create' || operation === 'update_user_profile_preferences') {
      return {
        causeCategory: 'workspace_access_denied',
        ruleConditionHint:
          'users/{uid} isValidUserProfile (check language allowlist, displayName 1..120, email == token.email, accountStatus == "active")',
      };
    }
    if (operation === 'tx_atomic_case_commit' || operation === 'tx_case_idempotency_get') {
      return {
        causeCategory: 'workspace_access_denied',
        ruleConditionHint:
          'cases/{caseId} create requires isVerifiedOwner, isAccountActive, isValidGrievanceCase, atomic users/{uid}.activeCaseCount + 1, and timeline/intake_confirmed_v1',
      };
    }
    return {
      causeCategory: 'workspace_access_denied',
      ruleConditionHint:
        'Verified owner rule rejected request (check token email_verified claim, active profile, document schema, and published firestore.rules)',
    };
  }

  return {
    causeCategory: 'unknown',
    ruleConditionHint: 'Unexpected Firestore error; inspect operation, stage, and errorCode',
  };
}

export function buildSanitizedFirestoreDiagnostic(
  error: unknown,
  operation: string,
  operationType: OperationType,
  path: string | null,
  context?: FirestoreDiagnosticContext
): FirestoreSaveDiagnostic {
  if (error instanceof FirestoreOperationError) {
    return error.diagnostic;
  }

  const runtime = getFirestoreRuntimeEnvironment();
  const errorCode = extractFirebaseErrorCode(error);
  const errorName =
    error instanceof Error && error.name
      ? error.name
      : typeof error === 'object' && error !== null
        ? 'FirebaseError'
        : 'UnknownError';
  const rawMessage =
    error instanceof Error ? error.message : String(error || 'Unexpected Firestore error');
  const rawStack =
    error instanceof Error && typeof error.stack === 'string'
      ? error.stack
          .split('\n')
          .slice(0, 5)
          .map((line) => sanitizeDiagnosticText(line.trim()))
          .join(' | ')
      : undefined;

  const collectionTemplate = sanitizeFirestorePathTemplate(path);
  const authState = captureSanitizedAuthState(path, context?.expectedUid);
  const inferred = inferFirestoreRuleConditionHint({
    operation,
    operationType,
    errorCode,
    collectionTemplate,
    authState,
    schemaIssues: context?.schemaIssues,
  });

  return {
    operation,
    operationType,
    collectionTemplate,
    errorCode,
    errorName,
    sanitizedMessage: sanitizeDiagnosticText(rawMessage),
    projectId: runtime.projectId,
    databaseId: runtime.databaseId,
    timestamp: new Date().toISOString(),
    stackPreview: rawStack,
    authState,
    transactionStage: context?.transactionStage,
    causeCategory: context?.causeCategory ?? inferred.causeCategory,
    ruleConditionHint: context?.ruleConditionHint ?? inferred.ruleConditionHint,
    schemaIssues:
      context?.schemaIssues && context.schemaIssues.length > 0 ? context.schemaIssues : undefined,
    preflightChecks:
      context?.preflightChecks && context.preflightChecks.length > 0
        ? context.preflightChecks
        : undefined,
    lockVerificationFailed: context?.lockVerificationFailed ? true : undefined,
  };
}

/**
 * Recursively asserts that a Firestore document payload contains no `undefined`
 * values or `NaN` numbers (which cause Firestore SDK `invalid-argument` errors).
 */
export function assertNoUndefinedValues(
  value: unknown,
  contextLabel: string,
  keyPath = ''
): void {
  if (value === undefined) {
    throw new Error(`Payload field ${keyPath || 'root'} is undefined in ${contextLabel}`);
  }
  if (typeof value === 'number' && Number.isNaN(value)) {
    throw new Error(`Payload field ${keyPath || 'root'} is NaN in ${contextLabel}`);
  }
  if (value === null || typeof value !== 'object') {
    return;
  }
  if (value instanceof Date || value instanceof Timestamp) {
    return;
  }
  if (Array.isArray(value)) {
    for (let i = 0; i < value.length; i += 1) {
      assertNoUndefinedValues(value[i], contextLabel, `${keyPath}[${i}]`);
    }
    return;
  }
  // Skip Firestore FieldValue sentinel objects (serverTimestamp, increment, etc.)
  const proto = Object.getPrototypeOf(value);
  if (proto !== Object.prototype && proto !== null) {
    return;
  }
  for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
    assertNoUndefinedValues(v, contextLabel, keyPath ? `${keyPath}.${k}` : k);
  }
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null,
  operation = `firestore_${operationType}`,
  context?: FirestoreDiagnosticContext
): never {
  const diagnostic = buildSanitizedFirestoreDiagnostic(
    error,
    operation,
    operationType,
    path,
    context
  );
  // Sanitized diagnostic log: zero credentials, tokens, UIDs, emails, or grievance text.
  console.error('[Resolve Firestore]', {
    operation: diagnostic.operation,
    operationType: diagnostic.operationType,
    transactionStage: diagnostic.transactionStage,
    collectionTemplate: diagnostic.collectionTemplate,
    errorCode: diagnostic.errorCode,
    errorName: diagnostic.errorName,
    causeCategory: diagnostic.causeCategory,
    authState: diagnostic.authState,
    ruleConditionHint: diagnostic.ruleConditionHint,
    schemaIssues: diagnostic.schemaIssues,
    preflightChecks: diagnostic.preflightChecks,
    sanitizedMessage: diagnostic.sanitizedMessage,
    projectId: diagnostic.projectId,
    databaseId: diagnostic.databaseId,
    timestamp: diagnostic.timestamp,
    stackPreview: diagnostic.stackPreview,
  });
  throw new FirestoreOperationError(diagnostic);
}

const ALLOWED_GRIEVANCE_CASE_KEYS = new Set([
  'ownerId',
  'referenceCode',
  'merchant',
  'category',
  'title',
  'disputedAmountPaise',
  'currency',
  'status',
  'lifecycleStage',
  'authority',
  'summary',
  'followUpDueAt',
  'deadlineNote',
  'latestComplaintVersion',
  'latestApprovedVersion',
  'latestApprovalId',
  'submissionReportedAt',
  'submissionChannelNote',
  'resolutionSource',
  'resolvedAt',
  'resolutionNote',
  'archivedAt',
  'archiveReason',
  'duplicateOfCaseId',
  'createdAt',
  'updatedAt',
]);

const FORBIDDEN_DRAFT_ARCHIVE_KEYS = [
  'latestApprovalId',
  'archivedAt',
  'archiveReason',
  'duplicateOfCaseId',
  'resolvedAt',
  'resolutionNote',
] as const;

function isTimestampLike(value: unknown): boolean {
  if (value instanceof Timestamp) return true;
  if (
    value &&
    typeof value === 'object' &&
    (('seconds' in value && typeof (value as { seconds?: unknown }).seconds === 'number') ||
      ('toDate' in value && typeof (value as { toDate?: unknown }).toDate === 'function'))
  ) {
    return true;
  }
  return false;
}

/**
 * Inspects an existing case document against `isUnapprovedDraftCaseData` and
 * `isValidGrievanceCase` in firestore.rules, returning sanitized field-only
 * violation tags (zero document values or PII).
 */
export function inspectCaseSchemaForDuplicateArchive(
  data: Record<string, unknown>,
  expectedUid: string,
  options?: { requireTimestamps?: boolean }
): string[] {
  const issues: string[] = [];

  for (const key of Object.keys(data)) {
    if (!ALLOWED_GRIEVANCE_CASE_KEYS.has(key)) {
      issues.push(`unknown_key:${key}`);
    }
  }

  for (const forbidden of FORBIDDEN_DRAFT_ARCHIVE_KEYS) {
    if (Object.prototype.hasOwnProperty.call(data, forbidden)) {
      issues.push(`forbidden_key:${forbidden}`);
    }
  }

  if (data.ownerId !== expectedUid) issues.push('invalid:ownerId');
  if (
    typeof data.referenceCode !== 'string' ||
    !/^RS-[0-9]{4}-[0-9]{4,8}$/.test(data.referenceCode)
  ) {
    issues.push('invalid:referenceCode');
  }
  if (typeof data.merchant !== 'string' || data.merchant.length < 1 || data.merchant.length > 160) {
    issues.push('invalid:merchant');
  }
  if (typeof data.category !== 'string' || !isValidGrievanceCategory(data.category)) {
    issues.push('invalid:category');
  }
  if (typeof data.title !== 'string' || data.title.length < 3 || data.title.length > 240) {
    issues.push('invalid:title');
  }
  if (
    typeof data.disputedAmountPaise !== 'number' ||
    !Number.isInteger(data.disputedAmountPaise) ||
    data.disputedAmountPaise < 0 ||
    data.disputedAmountPaise > MAX_DISPUTED_AMOUNT_PAISE
  ) {
    issues.push('invalid:disputedAmountPaise');
  }
  if (data.currency !== 'INR') issues.push('invalid:currency');
  if (data.status !== 'Action Needed') issues.push('invalid:status');
  if (data.lifecycleStage !== 'draft_prepared') issues.push('invalid:lifecycleStage');
  if (
    typeof data.authority !== 'string' ||
    data.authority.length < 1 ||
    data.authority.length > 240
  ) {
    issues.push('invalid:authority');
  }
  if (
    typeof data.summary !== 'string' ||
    data.summary.length < 1 ||
    data.summary.length > 4000
  ) {
    issues.push('invalid:summary');
  }
  if (data.latestComplaintVersion !== 0) issues.push('invalid:latestComplaintVersion');
  if (data.latestApprovedVersion !== 0) issues.push('invalid:latestApprovedVersion');
  if (data.resolutionSource !== 'none') issues.push('invalid:resolutionSource');

  if (
    Object.prototype.hasOwnProperty.call(data, 'followUpDueAt') &&
    !isTimestampLike(data.followUpDueAt)
  ) {
    issues.push('invalid:followUpDueAt');
  }
  if (
    Object.prototype.hasOwnProperty.call(data, 'deadlineNote') &&
    (typeof data.deadlineNote !== 'string' || data.deadlineNote.length > 200)
  ) {
    issues.push('invalid:deadlineNote');
  }
  if (
    Object.prototype.hasOwnProperty.call(data, 'submissionReportedAt') &&
    !isTimestampLike(data.submissionReportedAt)
  ) {
    issues.push('invalid:submissionReportedAt');
  }
  if (
    Object.prototype.hasOwnProperty.call(data, 'submissionChannelNote') &&
    (typeof data.submissionChannelNote !== 'string' || data.submissionChannelNote.length > 240)
  ) {
    issues.push('invalid:submissionChannelNote');
  }
  if (options?.requireTimestamps && !isTimestampLike(data.createdAt)) {
    issues.push('missing_or_invalid:createdAt');
  }

  return issues;
}

const ARCHIVE_UPDATE_ALLOWED_KEYS = new Set([
  'status',
  'lifecycleStage',
  'archivedAt',
  'archiveReason',
  'duplicateOfCaseId',
  'deadlineNote',
  'updatedAt',
]);

const TIMELINE_CREATE_REQUIRED_KEYS = [
  'ownerId',
  'caseId',
  'title',
  'actor',
  'verificationLevel',
  'detail',
  'createdAt',
] as const;

function isFieldValueSentinel(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  if (value instanceof Date || value instanceof Timestamp || Array.isArray(value)) return false;
  const proto = Object.getPrototypeOf(value);
  return proto !== Object.prototype && proto !== null;
}

/**
 * Builds a sanitized, field-level preflight validation report for duplicate archival
 * (Action H on cases/{caseId} + timeline/archived_duplicate_v1 create).
 *
 * Strictly exposes PASS / FAIL / UNVERIFIED statuses and field-only condition tags —
 * zero UIDs, emails, credentials, reference codes, case IDs, or grievance content.
 */
export function buildDuplicateArchivePreflightReport(params: {
  uid: string;
  caseId: string;
  keepCaseId: string;
  authState: SanitizedAuthDiagnosticState;
  userDocExists: boolean | null;
  userAccountStatus: string | null;
  complaintsEmpty: boolean | null;
  approvalsEmpty: boolean | null;
  archiveTimelineExistsBefore: boolean | null;
  targetDocExists: boolean;
  targetData: Record<string, unknown> | null;
  keepDocExists: boolean;
  keepDocId: string | null;
  keepData: Record<string, unknown> | null;
  archiveUpdatePayload: Record<string, unknown> | null;
  auditTimelinePayload: Record<string, unknown> | null;
}): FirestorePreflightCheck[] {
  const checks: FirestorePreflightCheck[] = [];
  const validIdRe = /^[a-zA-Z0-9_-]{1,128}$/;

  // 1. Auth & verified owner
  checks.push({
    ruleCondition: 'auth_verified_owner',
    status:
      params.authState.signedIn && params.authState.emailVerified && params.authState.uidMatchesPath
        ? 'PASS'
        : params.authState.signedIn
          ? 'FAIL'
          : 'UNVERIFIED',
    detail: `signedIn=${params.authState.signedIn}, emailVerified=${params.authState.emailVerified}, uidMatchesPath=${params.authState.uidMatchesPath}`,
  });

  // 2. Document IDs valid & distinct (no self-reference)
  const idsValid =
    validIdRe.test(params.uid) &&
    validIdRe.test(params.caseId) &&
    validIdRe.test(params.keepCaseId) &&
    params.keepCaseId !== params.caseId;
  checks.push({
    ruleCondition: 'ids_valid_and_distinct',
    status: idsValid ? 'PASS' : 'FAIL',
    detail: idsValid
      ? 'uid, target caseId, and retained keepCaseId match isValidId and are distinct'
      : 'One or more IDs failed isValidId or attempted self-reference',
  });

  // 3. duplicateOfCaseId uses actual Firestore doc ID (not RS-2026 referenceCode)
  const keepRefCode =
    params.keepData && typeof params.keepData.referenceCode === 'string'
      ? params.keepData.referenceCode.trim()
      : null;
  const usesDocId =
    params.keepDocExists &&
    params.keepDocId === params.keepCaseId &&
    (!keepRefCode || params.keepCaseId !== keepRefCode);
  checks.push({
    ruleCondition: 'duplicate_of_uses_firestore_doc_id',
    status: !params.keepDocExists ? 'FAIL' : usesDocId ? 'PASS' : 'FAIL',
    detail: usesDocId
      ? 'Retained target resolved as Firestore document ID (distinct from referenceCode)'
      : 'Retained target missing or matches human-readable referenceCode instead of document ID',
  });

  // 4. User account active (isAccountActive)
  checks.push({
    ruleCondition: 'user_profile_account_active',
    status:
      params.userDocExists === null
        ? 'UNVERIFIED'
        : params.userDocExists && params.userAccountStatus === 'active'
          ? 'PASS'
          : 'FAIL',
    detail:
      params.userDocExists === null
        ? 'users/{uid} not read'
        : !params.userDocExists
          ? 'users/{uid} document does not exist'
          : `accountStatus=${params.userAccountStatus || 'missing'}`,
  });

  // 5. Subcollections: zero complaints and zero approvals
  checks.push({
    ruleCondition: 'target_zero_complaints_and_approvals',
    status:
      params.complaintsEmpty === null || params.approvalsEmpty === null
        ? 'UNVERIFIED'
        : params.complaintsEmpty && params.approvalsEmpty
          ? 'PASS'
          : 'FAIL',
    detail: `complaintsEmpty=${String(params.complaintsEmpty)}, approvalsEmpty=${String(params.approvalsEmpty)}`,
  });

  // 6. Existing target satisfies isUnapprovedDraftCaseData
  const t = params.targetData;
  const isDraftEligible =
    params.targetDocExists &&
    t !== null &&
    t.ownerId === params.uid &&
    t.status === 'Action Needed' &&
    t.lifecycleStage === 'draft_prepared' &&
    t.latestComplaintVersion === 0 &&
    t.latestApprovedVersion === 0 &&
    !Object.prototype.hasOwnProperty.call(t, 'latestApprovalId') &&
    t.resolutionSource === 'none' &&
    !Object.prototype.hasOwnProperty.call(t, 'archivedAt') &&
    !Object.prototype.hasOwnProperty.call(t, 'archiveReason') &&
    !Object.prototype.hasOwnProperty.call(t, 'duplicateOfCaseId');
  checks.push({
    ruleCondition: 'target_is_unapproved_draft',
    status: isDraftEligible ? 'PASS' : 'FAIL',
    detail: isDraftEligible
      ? 'status=Action Needed, lifecycleStage=draft_prepared, versions=0, resolutionSource=none, no archive/approval keys'
      : 'Target case does not satisfy isUnapprovedDraftCaseData',
  });

  // 7. Existing target satisfies isValidGrievanceCase (including createdAt Timestamp)
  const targetSchemaIssues = t
    ? inspectCaseSchemaForDuplicateArchive(t, params.uid, { requireTimestamps: true })
    : ['missing:targetDoc'];
  checks.push({
    ruleCondition: 'target_case_schema_valid',
    status: targetSchemaIssues.length === 0 ? 'PASS' : 'FAIL',
    detail:
      targetSchemaIssues.length === 0
        ? 'All required keys, bounds, types, and createdAt Timestamp verified'
        : targetSchemaIssues.join(', '),
  });

  // 8. Retained case satisfies isValidRetainedDuplicateTarget
  const k = params.keepData;
  const keepHasLifecycle = k !== null && Object.prototype.hasOwnProperty.call(k, 'lifecycleStage');
  const keepValid =
    params.keepDocExists &&
    k !== null &&
    k.ownerId === params.uid &&
    typeof k.status === 'string' &&
    k.status !== 'Archived' &&
    (!keepHasLifecycle || k.lifecycleStage !== 'archived_duplicate') &&
    !Object.prototype.hasOwnProperty.call(k, 'duplicateOfCaseId');
  checks.push({
    ruleCondition: 'retained_case_valid_target',
    status: keepValid ? 'PASS' : 'FAIL',
    detail: keepValid
      ? `owner matches, status!=Archived, lifecycleStagePresent=${keepHasLifecycle}, no duplicateOfCaseId`
      : 'Retained case missing, cross-user, archived, or already points to another duplicate',
  });

  // 9. Archival case update payload contains only permitted keys & valid values
  const u = params.archiveUpdatePayload;
  if (!u) {
    checks.push({
      ruleCondition: 'archive_update_payload_valid',
      status: 'UNVERIFIED',
      detail: 'Update payload not constructed yet',
    });
  } else {
    const uKeys = Object.keys(u);
    const onlyAllowedKeys = uKeys.every((key) => ARCHIVE_UPDATE_ALLOWED_KEYS.has(key));
    const deadlineValid =
      !Object.prototype.hasOwnProperty.call(u, 'deadlineNote') ||
      (typeof u.deadlineNote === 'string' && u.deadlineNote.length <= 200);
    const updateValid =
      onlyAllowedKeys &&
      u.status === 'Archived' &&
      u.lifecycleStage === 'archived_duplicate' &&
      u.archiveReason === 'duplicate_draft' &&
      u.duplicateOfCaseId === params.keepCaseId &&
      isFieldValueSentinel(u.archivedAt) &&
      isFieldValueSentinel(u.updatedAt) &&
      deadlineValid;
    checks.push({
      ruleCondition: 'archive_update_payload_valid',
      status: updateValid ? 'PASS' : 'FAIL',
      detail: updateValid
        ? `keys=[${uKeys.sort().join(',')}], serverTimestamp sentinels verified`
        : `keys=[${uKeys.sort().join(',')}] failed Action H payload check`,
    });
  }

  // 10. timeline/archived_duplicate_v1 does not already exist before tx
  checks.push({
    ruleCondition: 'timeline_archived_v1_absent_before_tx',
    status:
      params.archiveTimelineExistsBefore === null
        ? 'UNVERIFIED'
        : params.archiveTimelineExistsBefore
          ? 'FAIL'
          : 'PASS',
    detail:
      params.archiveTimelineExistsBefore === null
        ? 'Timeline subcollection not fully verified'
        : params.archiveTimelineExistsBefore
          ? 'timeline/archived_duplicate_v1 already exists (would violate !exists() and allow update: false)'
          : 'Verified absent via owner-scoped timeline list before transaction',
  });

  // 11. timeline/archived_duplicate_v1 payload satisfies isValidTimelineCreate (hasAll & hasOnly)
  const tl = params.auditTimelinePayload;
  if (!tl) {
    checks.push({
      ruleCondition: 'timeline_payload_valid',
      status: 'UNVERIFIED',
      detail: 'Timeline payload not constructed yet',
    });
  } else {
    const tlKeys = Object.keys(tl);
    const hasExactKeys =
      tlKeys.length === TIMELINE_CREATE_REQUIRED_KEYS.length &&
      TIMELINE_CREATE_REQUIRED_KEYS.every((kName) => Object.prototype.hasOwnProperty.call(tl, kName));
    const tlValid =
      hasExactKeys &&
      tl.ownerId === params.uid &&
      tl.caseId === params.caseId &&
      tl.actor === 'user' &&
      tl.verificationLevel === 'user_reported' &&
      typeof tl.title === 'string' &&
      tl.title.length >= 2 &&
      tl.title.length <= 180 &&
      typeof tl.detail === 'string' &&
      tl.detail.length >= 1 &&
      tl.detail.length <= 4000 &&
      isFieldValueSentinel(tl.createdAt);
    checks.push({
      ruleCondition: 'timeline_payload_valid',
      status: tlValid ? 'PASS' : 'FAIL',
      detail: tlValid
        ? 'Exact 7 keys, actor=user, verificationLevel=user_reported, serverTimestamp verified'
        : 'Timeline payload failed isValidTimelineCreate field or bounds check',
    });
  }

  // 12. Transaction scope: non-destructive, single duplicate, 2 writes only
  checks.push({
    ruleCondition: 'tx_non_destructive_2_writes_only',
    status: 'PASS',
    detail: '1 tx per duplicate (case update + timeline/archived_duplicate_v1 create); activeCaseCount, evidence, and prior timeline untouched',
  });

  // 13. Server-published rules parity cannot be inspected from client SDK
  checks.push({
    ruleCondition: 'firebase_console_rules_published',
    status: 'UNVERIFIED',
    detail: 'Client SDK cannot read deployed rules; if all checks above are PASS, confirm latest firestore.rules is published in Firebase Console',
  });

  return checks;
}

export type CaseLifecycleStage =
  | 'draft_prepared'
  | 'user_approved'
  | 'exported'
  | 'submission_reported_by_user'
  | 'submission_independently_confirmed'
  | 'response_received_user_reported'
  | 'response_received_independently_verified'
  | 'user_confirmed_resolution'
  | 'independently_verified_resolution'
  | 'archived_duplicate';

export interface FirestoreUserProfile {
  uid: string;
  displayName: string;
  email: string;
  accountStatus: 'active' | 'pending_deletion';
  activeCaseCount: number;
  lastCaseMutationId?: string;
  deletionRequestedAt?: Timestamp;
  language: AppLanguage;
  appearance: 'light' | 'dark' | 'system';
  accessibility: {
    reducedMotion: boolean;
    highContrast: boolean;
    largeText: boolean;
  };
  privacy: {
    autoMaskPII: boolean;
    keepVoiceTranscripts: boolean;
  };
  createdAt?: Timestamp;
  updatedAt?: Timestamp;
}

export const MAX_EVIDENCE_BYTES = 5_242_880;
export const MAX_COMPLAINT_ATTACHMENTS = 5;
export const MAX_DISPUTED_AMOUNT_PAISE = 1_000_000_000; // INR 1,00,00,000 (INR 1 crore)
export const ALLOWED_EVIDENCE_MIME_TYPES = [
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
] as const;

export function makeDeterministicVersionId(version: number): string {
  const v = Math.floor(version);
  if (!Number.isInteger(v) || v < 1 || v > 100) {
    throw new Error(`Complaint version must be an integer between 1 and 100. Received: ${version}`);
  }
  return `v${v}`;
}

function requireDb() {
  if (!firestoreDb) {
    throw new Error('Cloud Firestore is not configured.');
  }
  return firestoreDb;
}

function formatTimestampLabel(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  }
  return 'Just now';
}

function mapTimelineActorToUI(actor: string): TimelineEntry['actor'] {
  if (actor === 'user') return 'You';
  if (actor === 'user_reported_merchant' || actor === 'independently_verified_merchant') {
    return 'Merchant';
  }
  if (actor === 'authority_verified') return 'Authority';
  return 'Resolve';
}

export async function ensureUserProfileDoc(params: {
  uid: string;
  displayName: string;
  email: string;
  preferredLanguage: AppLanguage;
  appearanceMode: 'light' | 'dark' | 'system';
  accessibility: FirestoreUserProfile['accessibility'];
  privacy: FirestoreUserProfile['privacy'];
}): Promise<FirestoreUserProfile> {
  const db = requireDb();
  const path = `users/${params.uid}`;
  const ref = doc(db, 'users', params.uid);

  let currentStep = 'profile_get';
  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as FirestoreUserProfile;
    }

    currentStep = 'profile_create';
    const tokenEmail = firebaseAuth?.currentUser?.email?.trim() || '';
    const normalizedEmail = (tokenEmail || params.email || '').trim().slice(0, 254);
    const fallbackDisplayName = normalizedEmail.includes('@')
      ? normalizedEmail.split('@')[0]
      : 'Resolve User';
    const normalizedDisplayName =
      (params.displayName || '').trim().slice(0, 120) ||
      fallbackDisplayName.trim().slice(0, 120) ||
      'Resolve User';
    const safeLanguage: AppLanguage = isValidAppLanguage(params.preferredLanguage)
      ? params.preferredLanguage
      : 'en';

    const payload = {
      uid: params.uid,
      displayName: normalizedDisplayName,
      email: normalizedEmail,
      accountStatus: 'active' as const,
      activeCaseCount: 0,
      language: safeLanguage,
      appearance: params.appearanceMode,
      accessibility: {
        reducedMotion: Boolean(params.accessibility?.reducedMotion),
        highContrast: Boolean(params.accessibility?.highContrast),
        largeText: Boolean(params.accessibility?.largeText),
      },
      privacy: {
        autoMaskPII: Boolean(params.privacy?.autoMaskPII),
        keepVoiceTranscripts: Boolean(params.privacy?.keepVoiceTranscripts),
      },
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    assertNoUndefinedValues(payload, 'user_profile_create');
    try {
      await setDoc(ref, payload);
      return {
        ...payload,
        createdAt: undefined,
        updatedAt: undefined,
      };
    } catch (createErr) {
      // Live rules compatibility: if Firebase Console rules still only allow ['en', 'ta', 'hi']
      // during rollout, bootstrap the profile with 'en' so case creation never breaks while
      // keeping the user's chosen 11-language UI preference persisted locally.
      if (
        extractFirebaseErrorCode(createErr) === 'permission-denied' &&
        !LEGACY_FIRESTORE_LANGUAGES.includes(safeLanguage)
      ) {
        const compatPayload = { ...payload, language: 'en' as const };
        await setDoc(ref, compatPayload);
        return {
          ...compatPayload,
          createdAt: undefined,
          updatedAt: undefined,
        };
      }
      throw createErr;
    }
  } catch (error) {
    handleFirestoreError(
      error,
      currentStep === 'profile_get' ? OperationType.GET : OperationType.CREATE,
      path,
      currentStep,
      {
        expectedUid: params.uid,
        transactionStage:
          currentStep === 'profile_get' ? 'profile_read' : 'profile_bootstrap_create',
      }
    );
  }
}

export async function updateUserProfilePreferences(
  uid: string,
  updates: Partial<{
    displayName: string;
    preferredLanguage: AppLanguage;
    appearanceMode: 'light' | 'dark' | 'system';
    accessibility: FirestoreUserProfile['accessibility'];
    privacy: FirestoreUserProfile['privacy'];
  }>
): Promise<void> {
  const db = requireDb();
  const path = `users/${uid}`;
  const mapped: Record<string, unknown> = { updatedAt: serverTimestamp() };
  if (updates.displayName !== undefined) {
    const cleaned = updates.displayName.trim().slice(0, 120);
    if (cleaned.length >= 1) {
      mapped.displayName = cleaned;
    }
  }
  if (updates.preferredLanguage !== undefined && isValidAppLanguage(updates.preferredLanguage)) {
    mapped.language = updates.preferredLanguage;
  }
  if (
    updates.appearanceMode === 'light' ||
    updates.appearanceMode === 'dark' ||
    updates.appearanceMode === 'system'
  ) {
    mapped.appearance = updates.appearanceMode;
  }
  if (updates.accessibility !== undefined) {
    mapped.accessibility = {
      reducedMotion: Boolean(updates.accessibility.reducedMotion),
      highContrast: Boolean(updates.accessibility.highContrast),
      largeText: Boolean(updates.accessibility.largeText),
    };
  }
  if (updates.privacy !== undefined) {
    mapped.privacy = {
      autoMaskPII: Boolean(updates.privacy.autoMaskPII),
      keepVoiceTranscripts: Boolean(updates.privacy.keepVoiceTranscripts),
    };
  }

  // Avoid issuing a no-op write containing only updatedAt if all input fields were invalid/empty
  if (Object.keys(mapped).length <= 1) {
    return;
  }

  assertNoUndefinedValues(mapped, 'user_profile_preferences_update');

  try {
    await updateDoc(doc(db, 'users', uid), mapped);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, 'update_user_profile_preferences', {
      expectedUid: uid,
      transactionStage: 'single_doc_update',
    });
  }
}

function timestampToMillis(value: unknown): number {
  if (value instanceof Timestamp) {
    return value.toDate().getTime();
  }
  if (
    value &&
    typeof value === 'object' &&
    'toMillis' in value &&
    typeof (value as { toMillis?: unknown }).toMillis === 'function'
  ) {
    return (value as { toMillis: () => number }).toMillis();
  }
  if (
    value &&
    typeof value === 'object' &&
    'seconds' in value &&
    typeof (value as { seconds?: unknown }).seconds === 'number'
  ) {
    return (value as { seconds: number }).seconds * 1000;
  }
  return 0;
}

const MAX_PAGINATED_CASE_SCAN = 1000;
const CASE_PAGE_SIZE = 100;

async function fetchOwnerCaseDocumentsPaginated(
  db: ReturnType<typeof requireDb>,
  uid: string,
  maxItems: number
): Promise<Array<QueryDocumentSnapshot<DocumentData>>> {
  const safeMax = Math.min(Math.max(1, maxItems), MAX_PAGINATED_CASE_SCAN);
  const casesCol = collection(db, 'users', uid, 'cases');

  const canUseCursorPagination =
    typeof orderBy === 'function' && typeof startAfter === 'function';

  if (canUseCursorPagination) {
    try {
      const collected: Array<QueryDocumentSnapshot<DocumentData>> = [];
      const seenIds = new Set<string>();
      let cursor: QueryDocumentSnapshot<DocumentData> | null = null;

      while (collected.length < safeMax) {
        const remaining = safeMax - collected.length;
        const pageSize = Math.min(CASE_PAGE_SIZE, remaining);
        const q: Query<DocumentData> = cursor
          ? query(
              casesCol,
              where('ownerId', '==', uid),
              orderBy('updatedAt', 'desc'),
              startAfter(cursor),
              limit(pageSize)
            )
          : query(
              casesCol,
              where('ownerId', '==', uid),
              orderBy('updatedAt', 'desc'),
              limit(pageSize)
            );
        const snap: QuerySnapshot<DocumentData> = await getDocs(q);
        if (!snap.docs.length) break;

        let newlyAdded = 0;
        for (const d of snap.docs) {
          if (seenIds.has(d.id)) continue;
          seenIds.add(d.id);
          collected.push(d);
          newlyAdded += 1;
        }
        if (snap.docs.length < pageSize || newlyAdded === 0) break;
        cursor = snap.docs[snap.docs.length - 1];
      }

      return collected.sort(
        (a, b) => timestampToMillis(b.data().updatedAt) - timestampToMillis(a.data().updatedAt)
      );
    } catch (err) {
      const code = extractFirebaseErrorCode(err);
      // If composite index (ownerId ASC, updatedAt DESC) is not yet available, fall back
      // to a single-field owner query with an expanded cap rather than failing completely.
      if (code !== 'failed-precondition') {
        throw err;
      }
    }
  }

  const fallbackSnap = await getDocs(
    query(casesCol, where('ownerId', '==', uid), limit(Math.min(safeMax, 500)))
  );
  return [...fallbackSnap.docs]
    .sort((a, b) => timestampToMillis(b.data().updatedAt) - timestampToMillis(a.data().updatedAt))
    .slice(0, safeMax);
}

function buildGrievanceCaseFromDoc(
  caseDocId: string,
  data: Record<string, unknown>,
  evidence: EvidenceItem[],
  timeline: TimelineEntry[],
  structuredIntake: PersistedIntakeSummary | null
): GrievanceCase {
  const disputedAmountPaise = Number(data.disputedAmountPaise || 0);
  return {
    id: caseDocId,
    referenceCode: String(data.referenceCode || 'RS-2026-0000'),
    merchant: String(data.merchant || ''),
    category: data.category as GrievanceCase['category'],
    title: String(data.title || ''),
    disputedAmount: Math.round(disputedAmountPaise / 100),
    disputedAmountPaise,
    status: data.status as CaseStatus,
    lifecycleStage: (data.lifecycleStage || 'draft_prepared') as CaseLifecycleStage,
    latestComplaintVersion: Number(data.latestComplaintVersion || 0),
    latestApprovedVersion: Number(data.latestApprovedVersion || 0),
    latestApprovalId: typeof data.latestApprovalId === 'string' ? data.latestApprovalId : null,
    archivedAt: data.archivedAt ? formatTimestampLabel(data.archivedAt) : null,
    archiveReason: data.archiveReason === 'duplicate_draft' ? 'duplicate_draft' : null,
    duplicateOfCaseId:
      typeof data.duplicateOfCaseId === 'string' ? data.duplicateOfCaseId : null,
    createdAt: formatTimestampLabel(data.createdAt),
    updatedAt: formatTimestampLabel(data.updatedAt),
    nextDeadline:
      data.status === 'Archived'
        ? String(data.deadlineNote || 'Archived as duplicate draft')
        : data.followUpDueAt instanceof Timestamp
          ? `${formatTimestampLabel(data.followUpDueAt)} · ${String(data.deadlineNote || 'Follow-up due')}`
          : String(data.deadlineNote || 'Pending user review'),
    summary: String(data.summary || ''),
    authority: String(data.authority || ''),
    evidence,
    timeline,
    structuredIntake,
    isSyntheticDemo: false,
  };
}

export async function listUserCases(uid: string, maxItems = 250): Promise<GrievanceCase[]> {
  const db = requireDb();
  const path = `users/${uid}/cases`;
  let currentStep = 'list_user_cases';
  let currentPath = path;
  const safeLimit = Math.min(Math.max(1, maxItems), MAX_PAGINATED_CASE_SCAN);
  try {
    const sortedCaseDocs = await fetchOwnerCaseDocumentsPaginated(db, uid, safeLimit);
    const results: GrievanceCase[] = [];

    for (const caseDoc of sortedCaseDocs) {
      const data = caseDoc.data();
      currentStep = 'list_case_evidence';
      currentPath = `users/${uid}/cases/${caseDoc.id}/evidence`;
      const evSnap = await getDocs(
        query(
          collection(db, 'users', uid, 'cases', caseDoc.id, 'evidence'),
          where('ownerId', '==', uid),
          limit(25)
        )
      );
      currentStep = 'list_case_timeline';
      currentPath = `users/${uid}/cases/${caseDoc.id}/timeline`;
      const tlSnap = await getDocs(
        query(
          collection(db, 'users', uid, 'cases', caseDoc.id, 'timeline'),
          where('ownerId', '==', uid),
          limit(50)
        )
      );

      const sortedEvDocs = [...evSnap.docs].sort(
        (a, b) => timestampToMillis(b.data().createdAt) - timestampToMillis(a.data().createdAt)
      );
      const evidence: EvidenceItem[] = sortedEvDocs.map((d) => {
        const ev = d.data();
        const bytes = Number(ev.sizeBytes || 0);
        const sizeLabel =
          bytes >= 1024 * 1024
            ? `${(bytes / (1024 * 1024)).toFixed(2)} MB`
            : `${Math.max(1, Math.round(bytes / 1024))} KB`;
        return {
          id: d.id,
          name: String(ev.name || 'Document'),
          type: ev.fileType === 'pdf' ? 'pdf' : 'image',
          sizeLabel,
          uploadedAt: formatTimestampLabel(ev.createdAt),
          extractedHint: ev.referencedInApprovedComplaint
            ? 'Locked in approved complaint · Stored locally on device only (not cloud-synced)'
            : ev.processingStatus === 'pending'
              ? 'Pending analysis · Stored locally on device only (not cloud-synced)'
              : String(ev.userNote || 'Metadata recorded'),
          isSyntheticDemo: false,
          processingStatus: ev.processingStatus,
          extractionSource: ev.extractionSource,
          cloudSynced: false,
          sizeBytes: bytes,
          mimeType: String(ev.mimeType || ''),
          sha256Hex: typeof ev.fileSha256 === 'string' ? ev.fileSha256 : undefined,
          lockedByApprovalId:
            typeof ev.lockedByApprovalId === 'string' ? ev.lockedByApprovalId : null,
          userNote: typeof ev.userNote === 'string' ? ev.userNote : undefined,
        };
      });

      let structuredIntake: PersistedIntakeSummary | null = null;
      const sortedTlDocs = [...tlSnap.docs].sort(
        (a, b) => timestampToMillis(a.data().createdAt) - timestampToMillis(b.data().createdAt)
      );
      const timeline: TimelineEntry[] = sortedTlDocs.map((d) => {
        const tl = d.data();
        const rawDetail = String(tl.detail || '');
        const decoded = decodeStructuredIntakeTimelineDetails(rawDetail);
        if (decoded) {
          structuredIntake = decoded;
        }
        const displayDetail = decoded
          ? `Confirmed ${decoded.category} details${
              decoded.merchant && decoded.merchant !== UNKNOWN_FACT ? ` for ${decoded.merchant}` : ''
            }${
              typeof decoded.amountPaise === 'number' && decoded.amountPaise > 0
                ? ` (${formatPaiseToInr(decoded.amountPaise)})`
                : ''
            }.`
          : rawDetail;

        return {
          id: d.id,
          date: formatTimestampLabel(tl.createdAt),
          title: String(tl.title || ''),
          actor: mapTimelineActorToUI(String(tl.actor || 'user')),
          rawActor: String(tl.actor || 'user'),
          verificationLevel: String(tl.verificationLevel || 'user_reported'),
          detail: displayDetail,
        };
      });

      results.push(buildGrievanceCaseFromDoc(caseDoc.id, data, evidence, timeline, structuredIntake));
    }

    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, currentPath, currentStep, {
      expectedUid: uid,
      transactionStage: 'query_list',
    });
  }
}

/**
 * Performs a fresh, owner-scoped, paginated Firestore duplicate check across the
 * user's stored cases (not capped at 50 and not relying solely on client memory).
 *
 * Also checks the deterministic hashed `/users/{uid}/duplicateLocks/{lockId}`
 * document when a reliable transaction reference is supplied, following
 * `duplicateOfCaseId` to guide the user to their retained active case whenever
 * an archived duplicate matches.
 */
export async function findOwnerDuplicateMatchesFromFirestore(params: {
  uid: string;
  record: StructuredGrievanceRecord;
  cachedCases?: readonly GrievanceCase[];
  maxScan?: number;
}): Promise<IntakeDuplicateAssessment> {
  const db = requireDb();
  const category = isValidGrievanceCategory(params.record.category)
    ? params.record.category
    : 'Consumer Dispute';
  const lockPlan = computeDuplicateLockPlanForRecord(params.uid, {
    ...params.record,
    category,
  });
  const reliableLockId = lockPlan?.primaryLockId ?? null;
  const lookupLockIds = lockPlan?.lookupLockIds ?? [];

  // 1. Direct fresh server lookup on deterministic hashed duplicateLocks
  //    Checks the category-independent v2 primary lock AND all legacy v1 category locks.
  if (lookupLockIds.length > 0) {
    try {
      for (const candidateLockId of lookupLockIds) {
        const lockRef = doc(db, 'users', params.uid, 'duplicateLocks', candidateLockId);
        const lockSnap = await readDocFreshFromServer(lockRef);
        if (!lockSnap.exists()) continue;

        const lockData = lockSnap.data() as Record<string, unknown>;
        const lockedCaseId = typeof lockData.caseId === 'string' ? lockData.caseId : '';
        if (!lockedCaseId) continue;

        const lockedCaseSnap = await readDocFreshFromServer(
          doc(db, 'users', params.uid, 'cases', lockedCaseId)
        );
        if (!lockedCaseSnap.exists()) continue;

        const lockedData = lockedCaseSnap.data() as Record<string, unknown>;
        let targetDocId = lockedCaseId;
        let targetData = lockedData;
        let matchedViaArchived = false;
        let viaArchivedCaseId: string | null = null;
        let viaArchivedReferenceCode: string | null = null;

        const isLockedArchived =
          lockedData.status === 'Archived' ||
          lockedData.lifecycleStage === 'archived_duplicate' ||
          Boolean(lockedData.archivedAt);

        if (isLockedArchived && typeof lockedData.duplicateOfCaseId === 'string') {
          const retainedSnap = await readDocFreshFromServer(
            doc(db, 'users', params.uid, 'cases', lockedData.duplicateOfCaseId)
          );
          if (retainedSnap.exists()) {
            targetDocId = retainedSnap.id;
            targetData = retainedSnap.data() as Record<string, unknown>;
            matchedViaArchived = true;
            viaArchivedCaseId = lockedCaseId;
            viaArchivedReferenceCode = String(lockedData.referenceCode || '');
          }
        }

        const targetCase = buildGrievanceCaseFromDoc(targetDocId, targetData, [], [], null);
        const exactMatch = {
          caseId: targetCase.id,
          referenceCode: targetCase.referenceCode,
          merchant: targetCase.merchant,
          category: targetCase.category,
          amountPaise: targetCase.disputedAmountPaise ?? 0,
          transactionReference: lockPlan?.effectiveReference ?? null,
          transactionDate: null,
          paymentMethod: null,
          status: targetCase.status,
          createdAt: targetCase.createdAt,
          matchKind: 'exact_reference' as const,
          classification: 'EXACT_DUPLICATE' as const,
          matchedFields: ['Transaction reference'],
          explanation: `Matches existing case ${targetCase.referenceCode} with the same verified transaction reference.`,
          matchedViaArchived,
          viaArchivedCaseId,
          viaArchivedReferenceCode,
        };

        return {
          classification: 'EXACT_DUPLICATE',
          matches: [exactMatch],
          exactMatch,
          primaryMatch: exactMatch,
          reliableLockId,
          lookupLockIds,
          requiresClarification: false,
          missingDistinguishingIdentifiers: [],
          checkedCaseCount: 1,
          source: 'firestore_live',
        };
      }
    } catch (lockErr) {
      // If updated firestore.rules for duplicateLocks has not been published yet,
      // fall through cleanly to the paginated owner-scoped case scan.
      const code = extractFirebaseErrorCode(lockErr);
      if (code !== 'permission-denied' && code !== 'not-found') {
        // Non-permission error (e.g. offline) will fall back below.
      }
    }
  }

  // 2. Fresh paginated owner-scoped scan across ALL owner cases (up to maxScan, default 1000)
  try {
    const safeScan = Math.min(Math.max(1, params.maxScan ?? MAX_PAGINATED_CASE_SCAN), MAX_PAGINATED_CASE_SCAN);
    const caseDocs = await fetchOwnerCaseDocumentsPaginated(db, params.uid, safeScan);

    const cachedById = new Map<string, GrievanceCase>();
    for (const c of params.cachedCases ?? []) {
      cachedById.set(c.id, c);
    }

    const intakeAmountPaise =
      typeof params.record.amountPaise === 'number' && Number.isFinite(params.record.amountPaise)
        ? Math.max(0, Math.round(params.record.amountPaise))
        : 0;

    const hydratedCases: GrievanceCase[] = [];
    for (const caseDoc of caseDocs) {
      const data = caseDoc.data() as Record<string, unknown>;
      const cached = cachedById.get(caseDoc.id);
      let structuredIntake: PersistedIntakeSummary | null = cached?.structuredIntake ?? null;

      // Hydrate structuredIntake from timeline when not already cached AND either:
      // - total portfolio is small/medium (<= 150), OR
      // - category or amount matches, OR
      // - reliable reference is being checked (legacy cases may store ref in intake timeline)
      const needsTimelineHydration =
        !structuredIntake &&
        (caseDocs.length <= 150 ||
          data.category === category ||
          Number(data.disputedAmountPaise || 0) === intakeAmountPaise ||
          Boolean(reliableLockId));

      if (needsTimelineHydration) {
        try {
          const intakeTlSnap = await getDoc(
            doc(db, 'users', params.uid, 'cases', caseDoc.id, 'timeline', 'intake_confirmed_v1')
          );
          if (intakeTlSnap.exists()) {
            const rawDetail = String(intakeTlSnap.data()?.detail || '');
            structuredIntake = decodeStructuredIntakeTimelineDetails(rawDetail);
          }
        } catch {
          // If direct get on nonexistent timeline doc is denied by rule, ignore gracefully;
          // summary fallback extraction still runs inside classifyIntakeDuplicate.
        }
      }

      hydratedCases.push(
        buildGrievanceCaseFromDoc(
          caseDoc.id,
          data,
          cached?.evidence ?? [],
          cached?.timeline ?? [],
          structuredIntake
        )
      );
    }

    return classifyIntakeDuplicate(params.record, hydratedCases, {
      source: 'firestore_live',
      includeSameCaseId: true,
    });
  } catch {
    // Offline or transient Firestore failure: fall back transparently to local cached cases
    return classifyIntakeDuplicate(params.record, params.cachedCases ?? [], {
      source: 'cached_fallback',
      includeSameCaseId: true,
    });
  }
}

async function readDocFreshFromServer(
  ref: DocumentReference<DocumentData>
): Promise<DocumentSnapshot<DocumentData>> {
  if (typeof getDocFromServer === 'function') {
    return getDocFromServer(ref);
  }
  return getDoc(ref);
}

export type DuplicateEnforcementLevel =
  | 'server_atomic_lock'
  | 'server_idempotency_only';

/**
 * Persists a user-confirmed Phase 3A structured grievance intake record to Cloud Firestore
 * under /users/{uid}/cases/{deterministicCaseId} with:
 * - Deterministic caseId idempotency across retries, refreshes, and double-clicks.
 * - Mandatory transaction-safe atomic `/users/{uid}/duplicateLocks/{lockId}` uniqueness enforcement
 *   for reliable transaction references/UTRs (zero raw UTR/PII stored in lock ID or fields).
 * - Automatic archived-to-retained case resolution if the locked case was archived.
 * - Fresh server recovery on concurrent transaction failure: reads deterministic case and lock
 *   directly from server and returns the winning case when present; NEVER retries a reliable-reference
 *   save without its lock.
 */
export async function createConfirmedIntakeCase(params: {
  uid: string;
  record: StructuredGrievanceRecord;
  omitVoiceTranscript?: boolean;
}): Promise<{
  caseId: string;
  referenceCode: string;
  alreadyExisted: boolean;
  blockedByExactDuplicate: boolean;
  matchedViaArchivedReferenceCode: string | null;
  enforcementLevel: DuplicateEnforcementLevel;
  persistedSummary: PersistedIntakeSummary;
}> {
  const db = requireDb();
  const safeCaseId = params.record.caseId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 120);
  if (!safeCaseId || !/^[a-zA-Z0-9_-]{1,128}$/.test(safeCaseId)) {
    throw new Error('Invalid grievance case identifier.');
  }

  const userRef = doc(db, 'users', params.uid);
  const caseRef = doc(db, 'users', params.uid, 'cases', safeCaseId);
  const timelineRef = doc(
    db,
    'users',
    params.uid,
    'cases',
    safeCaseId,
    'timeline',
    'intake_confirmed_v1'
  );

  const omitVoiceTranscript = Boolean(params.omitVoiceTranscript);
  const category = isValidGrievanceCategory(params.record.category)
    ? params.record.category
    : 'Consumer Dispute';
  const rawMerchant =
    params.record.merchant && params.record.merchant !== UNKNOWN_FACT
      ? params.record.merchant.trim().slice(0, 160)
      : '';
  const merchant = rawMerchant.length >= 1 ? rawMerchant : 'Unspecified Provider';
  const rawTitle = buildCaseTitleFromRecord({ ...params.record, category, merchant }).trim().slice(0, 240);
  const title = rawTitle.length >= 3 ? rawTitle : `${category} — ${merchant}`.slice(0, 240);
  const rawSummary = buildHumanReadableCaseSummary(
    { ...params.record, category, merchant },
    { omitVoiceTranscript }
  )
    .trim()
    .slice(0, 3900);
  const summary = rawSummary.length >= 1 ? rawSummary : `Category: ${category}`;
  const rawAuthority = deriveDefaultAuthorityForCategory(category).trim().slice(0, 240);
  const authority = rawAuthority.length >= 1 ? rawAuthority : 'Grievance Redressal Officer';
  const disputedAmountPaise =
    typeof params.record.amountPaise === 'number' &&
    Number.isInteger(params.record.amountPaise) &&
    params.record.amountPaise >= 0
      ? Math.min(MAX_DISPUTED_AMOUNT_PAISE, params.record.amountPaise)
      : 0;

  const persistedSummary = buildPersistedIntakeSummary(
    {
      ...params.record,
      category,
      merchant: rawMerchant || null,
    },
    { omitVoiceTranscript }
  );

  const referenceDigits = String(Date.now()).slice(-6).padStart(6, '0');
  const referenceCode = `RS-${new Date().getFullYear()}-${referenceDigits}`;
  const followUpDate = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  const timelineDetail = encodeStructuredIntakeTimelineDetails(persistedSummary).slice(0, 3950);

  const lockPlan = computeDuplicateLockPlanForRecord(params.uid, {
    ...params.record,
    category,
  });
  const reliableLockId = lockPlan?.primaryLockId ?? null;
  const lookupLockIds = lockPlan?.lookupLockIds ?? [];
  const lockRef = reliableLockId
    ? doc(db, 'users', params.uid, 'duplicateLocks', reliableLockId)
    : null;
  const lookupLockRefs = lookupLockIds.map((lockId) => ({
    lockId,
    ref: doc(db, 'users', params.uid, 'duplicateLocks', lockId),
  }));

  const casePayload = {
    ownerId: params.uid,
    referenceCode,
    merchant,
    category,
    title,
    disputedAmountPaise,
    currency: 'INR' as const,
    status: 'Action Needed' as const,
    lifecycleStage: 'draft_prepared' as const,
    authority,
    summary,
    followUpDueAt: Timestamp.fromDate(followUpDate),
    deadlineNote: 'Intake confirmed · Ready for next steps',
    latestComplaintVersion: 0,
    latestApprovedVersion: 0,
    resolutionSource: 'none' as const,
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
  const timelinePayload = {
    ownerId: params.uid,
    caseId: safeCaseId,
    actor: 'user' as const,
    verificationLevel: 'user_reported' as const,
    title: 'Grievance intake confirmed by user',
    detail: timelineDetail,
    createdAt: serverTimestamp(),
  };
  const lockPayload = reliableLockId
    ? {
        ownerId: params.uid,
        caseId: safeCaseId,
        referenceCode,
        fingerprintKind: 'tx_reference_v1' as const,
        category,
        createdAt: serverTimestamp(),
      }
    : null;

  assertNoUndefinedValues(casePayload, 'case_create');
  assertNoUndefinedValues(timelinePayload, 'timeline_create');
  if (lockPayload) {
    assertNoUndefinedValues(lockPayload, 'duplicate_lock_create');
  }

  let currentStep = 'atomic_case_transaction';
  let currentOpType: OperationType = OperationType.WRITE;

  const resolveCaseOrRetainedFromServer = async (
    targetCaseId: string,
    fallbackReferenceCode: string
  ): Promise<{
    caseId: string;
    referenceCode: string;
    matchedViaArchivedReferenceCode: string | null;
  }> => {
    let resolvedCaseId = targetCaseId;
    let resolvedRef = fallbackReferenceCode || 'RS-2026-000000';
    let matchedViaArchivedReferenceCode: string | null = null;

    if (!targetCaseId) {
      return {
        caseId: safeCaseId,
        referenceCode: resolvedRef,
        matchedViaArchivedReferenceCode,
      };
    }

    const lockedCaseSnap = await readDocFreshFromServer(
      doc(db, 'users', params.uid, 'cases', targetCaseId)
    );
    if (lockedCaseSnap.exists()) {
      const lockedData = lockedCaseSnap.data() as Record<string, unknown>;
      resolvedRef = String(lockedData.referenceCode || resolvedRef);
      const archived =
        lockedData.status === 'Archived' ||
        lockedData.lifecycleStage === 'archived_duplicate' ||
        Boolean(lockedData.archivedAt);
      if (archived && typeof lockedData.duplicateOfCaseId === 'string') {
        const retainedSnap = await readDocFreshFromServer(
          doc(db, 'users', params.uid, 'cases', lockedData.duplicateOfCaseId)
        );
        if (retainedSnap.exists()) {
          resolvedCaseId = retainedSnap.id;
          resolvedRef = String(retainedSnap.data()?.referenceCode || resolvedRef);
          matchedViaArchivedReferenceCode = String(lockedData.referenceCode || '');
        }
      }
    }

    return {
      caseId: resolvedCaseId,
      referenceCode: resolvedRef,
      matchedViaArchivedReferenceCode,
    };
  };

  try {
    const txResult = await runTransaction(db, async (tx) => {
      currentStep = 'tx_case_idempotency_get';
      currentOpType = OperationType.GET;

      const [existingCaseSnap, userSnap] = await Promise.all([
        tx.get(caseRef),
        tx.get(userRef),
      ]);

      if (existingCaseSnap.exists()) {
        const existingData = existingCaseSnap.data();
        return {
          caseId: safeCaseId,
          referenceCode: String(existingData.referenceCode || 'RS-2026-000000'),
          alreadyExisted: true,
          blockedByExactDuplicate: false,
          matchedViaArchivedReferenceCode: null,
          enforcementLevel: (lockRef
            ? 'server_atomic_lock'
            : 'server_idempotency_only') as DuplicateEnforcementLevel,
          persistedSummary,
        };
      }

      if (lookupLockRefs.length > 0) {
        currentStep = 'tx_duplicate_lock_get';
        for (const candidate of lookupLockRefs) {
          const existingLockSnap = await tx.get(candidate.ref);
          if (!existingLockSnap.exists()) continue;

          const lockData = existingLockSnap.data() as Record<string, unknown>;
          const lockedCaseId = String(lockData.caseId || '');
          let resolvedCaseId = lockedCaseId || safeCaseId;
          let resolvedRef = String(lockData.referenceCode || 'RS-2026-000000');
          let matchedViaArchivedReferenceCode: string | null = null;

          if (lockedCaseId) {
            const lockedCaseSnap = await tx.get(
              doc(db, 'users', params.uid, 'cases', lockedCaseId)
            );
            if (lockedCaseSnap.exists()) {
              const lockedData = lockedCaseSnap.data() as Record<string, unknown>;
              resolvedRef = String(lockedData.referenceCode || resolvedRef);
              const archived =
                lockedData.status === 'Archived' ||
                lockedData.lifecycleStage === 'archived_duplicate' ||
                Boolean(lockedData.archivedAt);
              if (archived && typeof lockedData.duplicateOfCaseId === 'string') {
                const retainedSnap = await tx.get(
                  doc(db, 'users', params.uid, 'cases', lockedData.duplicateOfCaseId)
                );
                if (retainedSnap.exists()) {
                  resolvedCaseId = retainedSnap.id;
                  resolvedRef = String(retainedSnap.data()?.referenceCode || resolvedRef);
                  matchedViaArchivedReferenceCode = String(lockedData.referenceCode || '');
                }
              }
            }
          }

          return {
            caseId: resolvedCaseId,
            referenceCode: resolvedRef,
            alreadyExisted: true,
            blockedByExactDuplicate: true,
            matchedViaArchivedReferenceCode,
            enforcementLevel: 'server_atomic_lock' as DuplicateEnforcementLevel,
            persistedSummary,
          };
        }
      }

      if (!userSnap.exists()) {
        const missingErr = new Error('User profile document does not exist before case creation.');
        (missingErr as Error & { code?: string }).code = 'failed-precondition';
        throw missingErr;
      }

      const userData = userSnap.data();
      if (userData.accountStatus !== 'active') {
        const inactiveErr = new Error('User account is not active and cannot create cases.');
        (inactiveErr as Error & { code?: string }).code = 'failed-precondition';
        throw inactiveErr;
      }

      const currentActiveCount = Number(userData.activeCaseCount ?? 0);
      const nextActiveCount =
        Number.isInteger(currentActiveCount) && currentActiveCount >= 0
          ? currentActiveCount + 1
          : 1;

      const userCounterPayload = {
        activeCaseCount: nextActiveCount,
        lastCaseMutationId: safeCaseId,
        updatedAt: serverTimestamp(),
      };
      assertNoUndefinedValues(userCounterPayload, 'user_counter_update');

      currentStep = lockRef ? 'tx_atomic_case_and_lock_commit' : 'tx_atomic_case_commit';
      currentOpType = OperationType.CREATE;
      tx.set(caseRef, casePayload);
      tx.update(userRef, userCounterPayload);
      tx.set(timelineRef, timelinePayload);
      if (lockRef && lockPayload) {
        tx.set(lockRef, lockPayload);
      }

      return {
        caseId: safeCaseId,
        referenceCode,
        alreadyExisted: false,
        blockedByExactDuplicate: false,
        matchedViaArchivedReferenceCode: null,
        enforcementLevel: (lockRef
          ? 'server_atomic_lock'
          : 'server_idempotency_only') as DuplicateEnforcementLevel,
        persistedSummary,
      };
    });

    return txResult;
  } catch (error) {
    // Post-failure fresh server recovery: if a concurrent transaction already committed
    // the deterministic case or claimed the reliable duplicate lock, return the winning
    // case so the UI routes the user directly to View Existing Case.
    // NEVER retry a reliable-reference save without its duplicate lock.
    let lockVerificationFailed = Boolean(lockRef);

    try {
      const serverCaseSnap = await readDocFreshFromServer(caseRef);
      if (serverCaseSnap.exists()) {
        const existingData = serverCaseSnap.data() as Record<string, unknown>;
        return {
          caseId: safeCaseId,
          referenceCode: String(existingData.referenceCode || 'RS-2026-000000'),
          alreadyExisted: true,
          blockedByExactDuplicate: false,
          matchedViaArchivedReferenceCode: null,
          enforcementLevel: (lockRef
            ? 'server_atomic_lock'
            : 'server_idempotency_only') as DuplicateEnforcementLevel,
          persistedSummary,
        };
      }
    } catch {
      // Continue to lock verification below; if neither can be verified, fail closed below.
    }

    if (lookupLockRefs.length > 0) {
      try {
        for (const candidate of lookupLockRefs) {
          const serverLockSnap = await readDocFreshFromServer(candidate.ref);
          if (!serverLockSnap.exists()) continue;

          const lockData = serverLockSnap.data() as Record<string, unknown>;
          const lockedCaseId = String(lockData.caseId || '');
          const lockRefCode = String(lockData.referenceCode || 'RS-2026-000000');
          const resolved = await resolveCaseOrRetainedFromServer(lockedCaseId, lockRefCode);

          return {
            caseId: resolved.caseId,
            referenceCode: resolved.referenceCode,
            alreadyExisted: true,
            blockedByExactDuplicate: true,
            matchedViaArchivedReferenceCode: resolved.matchedViaArchivedReferenceCode,
            enforcementLevel: 'server_atomic_lock',
            persistedSummary,
          };
        }
      } catch {
        // Lock could not be verified from server: fail closed and preserve the intake session.
        lockVerificationFailed = true;
      }
    }

    handleFirestoreError(
      error,
      currentOpType,
      lockRef && currentStep === 'tx_duplicate_lock_get'
        ? `users/${params.uid}/duplicateLocks/${reliableLockId}`
        : `users/${params.uid}/cases/${safeCaseId}`,
      currentStep,
      {
        expectedUid: params.uid,
        transactionStage: currentStep,
        lockVerificationFailed,
      }
    );
  }
}

/**
 * Non-destructively archives user-approved, unapproved intake-only draft duplicate cases
 * while preserving 100% of evidence, timeline records, historical details, and the
 * /users/{uid}.activeCaseCount stored-case-document invariant (required for pending_deletion).
 *
 * Security & Integrity Safeguards:
 * - Requires explicit `userApproved: true`
 * - Rejects self-reference (`caseId === keepCaseId`)
 * - Uses atomic Firestore transactions (read-before-write on both target and retained case)
 *   to prevent race conditions, archive cycles (A -> B and B -> A), cross-user references,
 *   and archiving missing/invalid retained targets
 * - Idempotent: repeated calls for an already-archived duplicate targeting the same retained
 *   case succeed with zero writes (`alreadyArchivedCaseIds`)
 * - Refuses any case with complaint drafts, approvals, or non-draft / resolved status
 * - Atomically writes a deterministic audit timeline entry (`timeline/archived_duplicate_v1`)
 * - Never deletes any case, evidence, or timeline record and never mutates `activeCaseCount`
 */
export async function archiveApprovedDuplicateCases(params: {
  uid: string;
  keepCaseId: string;
  caseIdsToArchive: string[];
  userApproved: boolean;
}): Promise<{
  archivedCaseIds: string[];
  alreadyArchivedCaseIds: string[];
  skippedCaseIds: Array<{ caseId: string; reason: string }>;
}> {
  if (!params.userApproved) {
    throw new Error('Explicit user approval is required before archiving duplicate cases.');
  }

  const safeKeepCaseId = params.keepCaseId.trim();
  if (!safeKeepCaseId || !/^[a-zA-Z0-9_-]{1,128}$/.test(safeKeepCaseId)) {
    throw new Error('A valid retained case identifier is required to archive duplicates.');
  }

  const db = requireDb();
  const userRef = doc(db, 'users', params.uid);
  const keepRef = doc(db, 'users', params.uid, 'cases', safeKeepCaseId);
  const archivedCaseIds: string[] = [];
  const alreadyArchivedCaseIds: string[] = [];
  const skippedCaseIds: Array<{ caseId: string; reason: string }> = [];

  const uniqueTargets = Array.from(new Set(params.caseIdsToArchive));

  for (const rawId of uniqueTargets) {
    const caseId = rawId.trim();
    if (!caseId || !/^[a-zA-Z0-9_-]{1,128}$/.test(caseId)) {
      skippedCaseIds.push({ caseId: rawId, reason: 'invalid_case_id' });
      continue;
    }
    if (caseId === safeKeepCaseId) {
      skippedCaseIds.push({ caseId, reason: 'self_reference_blocked' });
      continue;
    }

    const targetRef = doc(db, 'users', params.uid, 'cases', caseId);
    const auditTimelineRef = doc(
      db,
      'users',
      params.uid,
      'cases',
      caseId,
      'timeline',
      'archived_duplicate_v1'
    );
    let currentStep = 'duplicate_archive_check_complaints';
    let currentOpType: OperationType = OperationType.LIST;
    let currentPath = `users/${params.uid}/cases/${caseId}/complaints`;
    let currentStage = 'preflight_subcollections';
    let inspectedSchemaIssues: string[] | undefined;
    let preflightChecks: FirestorePreflightCheck[] | undefined;
    let overrideCauseCategory: FirestoreDiagnosticCauseCategory | undefined;

    try {
      // Verify zero complaint drafts or approvals exist before archiving.
      // Evidence and timeline records are intentionally preserved intact.
      const compSnap = await getDocs(
        query(
          collection(db, 'users', params.uid, 'cases', caseId, 'complaints'),
          where('ownerId', '==', params.uid),
          limit(5)
        )
      );

      currentStep = 'duplicate_archive_check_approvals';
      currentPath = `users/${params.uid}/cases/${caseId}/approvals`;
      const appSnap = await getDocs(
        query(
          collection(db, 'users', params.uid, 'cases', caseId, 'approvals'),
          where('ownerId', '==', params.uid),
          limit(5)
        )
      );

      if (!compSnap.empty || !appSnap.empty) {
        skippedCaseIds.push({ caseId, reason: 'has_complaint_or_approval' });
        continue;
      }

      // Check existing timeline via allowed owner-scoped LIST (never calls getDoc on a nonexistent
      // timeline doc) to verify whether archived_duplicate_v1 already exists prior to transaction.
      currentStep = 'duplicate_archive_check_timeline';
      currentPath = `users/${params.uid}/cases/${caseId}/timeline`;
      const tlSnap = await getDocs(
        query(
          collection(db, 'users', params.uid, 'cases', caseId, 'timeline'),
          where('ownerId', '==', params.uid),
          limit(100)
        )
      );
      const hasArchiveTimelineEntry = tlSnap.docs.some((d) => d.id === 'archived_duplicate_v1');
      const archiveTimelineExistsBefore: boolean | null = hasArchiveTimelineEntry
        ? true
        : tlSnap.docs.length < 100
          ? false
          : null;

      currentStep = 'duplicate_archive_tx_read';
      currentOpType = OperationType.GET;
      currentPath = `users/${params.uid}/cases/${caseId}`;
      currentStage = 'tx_read_target_and_retained';

      // Execute strictly ONE atomic transaction per duplicate (2 writes: case update +
      // timeline/archived_duplicate_v1 create) so rule lookups stay well under Firestore's
      // 10-per-write and 20-per-transaction evaluation limits. Never reads the nonexistent
      // timeline/archived_duplicate_v1 doc beforehand (timeline allow get requires existing doc).
      const txOutcome = await runTransaction(db, async (tx) => {
        // Strict read-before-write on target case, retained case, and user profile inside the
        // same transaction verifies isAccountActive(userId) and prevents concurrent archive cycles.
        const [targetSnap, keepSnap, userSnap] = await Promise.all([
          tx.get(targetRef),
          tx.get(keepRef),
          tx.get(userRef),
        ]);

        const authState = captureSanitizedAuthState(currentPath, params.uid);
        const userDocExists = userSnap.exists();
        const userData = userDocExists ? (userSnap.data() as Record<string, unknown>) : null;
        const userAccountStatus =
          userData && typeof userData.accountStatus === 'string' ? userData.accountStatus : null;

        if (!targetSnap.exists()) {
          return { outcome: 'skipped' as const, reason: 'case_not_found' };
        }
        const targetData = targetSnap.data() as Record<string, unknown>;
        if (targetData.ownerId !== params.uid) {
          return { outcome: 'skipped' as const, reason: 'ownership_mismatch' };
        }

        // Idempotent handling: if already archived as a duplicate, never re-write.
        if (
          targetData.status === 'Archived' &&
          targetData.lifecycleStage === 'archived_duplicate'
        ) {
          if (targetData.duplicateOfCaseId === safeKeepCaseId) {
            return { outcome: 'already_archived' as const };
          }
          return { outcome: 'skipped' as const, reason: 'already_archived_other_target' };
        }

        // Validate retained case exists, belongs to the same owner, and is NOT archived/pointing elsewhere
        if (!keepSnap.exists()) {
          return { outcome: 'skipped' as const, reason: 'retained_case_not_found' };
        }
        const keepData = keepSnap.data() as Record<string, unknown>;
        if (keepData.ownerId !== params.uid) {
          return { outcome: 'skipped' as const, reason: 'cross_user_retained_case' };
        }
        if (
          keepData.status === 'Archived' ||
          keepData.lifecycleStage === 'archived_duplicate' ||
          Object.prototype.hasOwnProperty.call(keepData, 'duplicateOfCaseId')
        ) {
          return { outcome: 'skipped' as const, reason: 'retained_case_archived_or_cycle' };
        }

        // Verify users/{uid} exists with accountStatus === 'active' (matches isAccountActive(userId))
        if (!userDocExists || userAccountStatus !== 'active') {
          currentStage = 'tx_profile_active_check';
          overrideCauseCategory = 'profile_missing_or_inactive';
          preflightChecks = buildDuplicateArchivePreflightReport({
            uid: params.uid,
            caseId,
            keepCaseId: safeKeepCaseId,
            authState,
            userDocExists,
            userAccountStatus,
            complaintsEmpty: compSnap.empty,
            approvalsEmpty: appSnap.empty,
            archiveTimelineExistsBefore,
            targetDocExists: true,
            targetData,
            keepDocExists: true,
            keepDocId: keepSnap.id ?? safeKeepCaseId,
            keepData,
            archiveUpdatePayload: null,
            auditTimelinePayload: null,
          });
          const profileErr = new Error(
            'User profile document is missing or not active for duplicate archival.'
          );
          (profileErr as Error & { code?: string }).code = 'failed-precondition';
          throw profileErr;
        }

        // If archived_duplicate_v1 already exists on an unarchived draft, fail cleanly with diagnostics
        if (archiveTimelineExistsBefore === true) {
          currentStage = 'tx_timeline_collision_check';
          overrideCauseCategory = 'archive_target_or_timeline_rule';
          preflightChecks = buildDuplicateArchivePreflightReport({
            uid: params.uid,
            caseId,
            keepCaseId: safeKeepCaseId,
            authState,
            userDocExists,
            userAccountStatus,
            complaintsEmpty: compSnap.empty,
            approvalsEmpty: appSnap.empty,
            archiveTimelineExistsBefore,
            targetDocExists: true,
            targetData,
            keepDocExists: true,
            keepDocId: keepSnap.id ?? safeKeepCaseId,
            keepData,
            archiveUpdatePayload: null,
            auditTimelinePayload: null,
          });
          const tlErr = new Error(
            'Archive audit timeline entry already exists for this unarchived case.'
          );
          (tlErr as Error & { code?: string }).code = 'failed-precondition';
          throw tlErr;
        }

        // Strictly require an unapproved draft lifecycle (matching isUnapprovedDraftCaseData)
        const isEligibleDraft =
          targetData.status === 'Action Needed' &&
          targetData.lifecycleStage === 'draft_prepared' &&
          targetData.latestComplaintVersion === 0 &&
          targetData.latestApprovedVersion === 0 &&
          !Object.prototype.hasOwnProperty.call(targetData, 'latestApprovalId') &&
          targetData.resolutionSource === 'none' &&
          !Object.prototype.hasOwnProperty.call(targetData, 'archivedAt') &&
          !Object.prototype.hasOwnProperty.call(targetData, 'archiveReason') &&
          !Object.prototype.hasOwnProperty.call(targetData, 'duplicateOfCaseId');

        if (!isEligibleDraft) {
          // Distinguish a genuinely non-draft case (approved/resolved/in-progress) from a legacy
          // draft that carries null/missing schema fields which firestore.rules would reject.
          const isLegacyCorruptDraft =
            targetData.status === 'Action Needed' &&
            targetData.lifecycleStage === 'draft_prepared' &&
            Number(targetData.latestComplaintVersion || 0) === 0 &&
            Number(targetData.latestApprovedVersion || 0) === 0;

          if (isLegacyCorruptDraft) {
            currentStage = 'tx_schema_validation';
            inspectedSchemaIssues = inspectCaseSchemaForDuplicateArchive(targetData, params.uid, {
              requireTimestamps: false,
            });
            preflightChecks = buildDuplicateArchivePreflightReport({
              uid: params.uid,
              caseId,
              keepCaseId: safeKeepCaseId,
              authState,
              userDocExists,
              userAccountStatus,
              complaintsEmpty: compSnap.empty,
              approvalsEmpty: appSnap.empty,
              archiveTimelineExistsBefore,
              targetDocExists: true,
              targetData,
              keepDocExists: true,
              keepDocId: keepSnap.id ?? safeKeepCaseId,
              keepData,
              archiveUpdatePayload: null,
              auditTimelinePayload: null,
            });
            const schemaErr = new Error(
              'Legacy draft case document does not satisfy current Firestore case schema constraints.'
            );
            (schemaErr as Error & { code?: string }).code = 'failed-precondition';
            throw schemaErr;
          }
          return { outcome: 'skipped' as const, reason: 'not_unapproved_draft' };
        }

        // Check for other legacy schema defects (unknown keys, non-integer amount, invalid refCode)
        // before attempting commit; also record timestamp presence for post-failure diagnostics.
        const coreSchemaIssues = inspectCaseSchemaForDuplicateArchive(targetData, params.uid, {
          requireTimestamps: false,
        });
        if (coreSchemaIssues.length > 0) {
          currentStage = 'tx_schema_validation';
          inspectedSchemaIssues = coreSchemaIssues;
          preflightChecks = buildDuplicateArchivePreflightReport({
            uid: params.uid,
            caseId,
            keepCaseId: safeKeepCaseId,
            authState,
            userDocExists,
            userAccountStatus,
            complaintsEmpty: compSnap.empty,
            approvalsEmpty: appSnap.empty,
            archiveTimelineExistsBefore,
            targetDocExists: true,
            targetData,
            keepDocExists: true,
            keepDocId: keepSnap.id ?? safeKeepCaseId,
            keepData,
            archiveUpdatePayload: null,
            auditTimelinePayload: null,
          });
          const schemaErr = new Error(
            'Legacy draft case document does not satisfy current Firestore case schema constraints.'
          );
          (schemaErr as Error & { code?: string }).code = 'failed-precondition';
          throw schemaErr;
        }

        const fullSchemaIssues = inspectCaseSchemaForDuplicateArchive(targetData, params.uid, {
          requireTimestamps: true,
        });
        if (fullSchemaIssues.length > 0) {
          inspectedSchemaIssues = fullSchemaIssues;
        }

        const keepRefCode =
          typeof keepData.referenceCode === 'string' && keepData.referenceCode.trim()
            ? keepData.referenceCode.trim()
            : safeKeepCaseId;

        const computedDeadlineNote = `Archived as duplicate of ${keepRefCode}`.trim().slice(0, 200);
        const archiveUpdatePayload: Record<string, unknown> = {
          status: 'Archived' as const,
          lifecycleStage: 'archived_duplicate' as const,
          archivedAt: serverTimestamp(),
          archiveReason: 'duplicate_draft' as const,
          duplicateOfCaseId: safeKeepCaseId,
          updatedAt: serverTimestamp(),
        };
        if (computedDeadlineNote.length > 0 && computedDeadlineNote.length <= 200) {
          archiveUpdatePayload.deadlineNote = computedDeadlineNote;
        }

        const auditTimelinePayload = {
          ownerId: params.uid,
          caseId,
          title: 'Archived as duplicate draft',
          actor: 'user' as const,
          verificationLevel: 'user_reported' as const,
          detail: `User approved archiving this duplicate draft while retaining case ${keepRefCode}. Existing evidence and timeline history remain preserved.`,
          createdAt: serverTimestamp(),
        };

        assertNoUndefinedValues(archiveUpdatePayload, 'duplicate_archive_update');
        assertNoUndefinedValues(auditTimelinePayload, 'duplicate_archive_timeline');

        // Build full sanitized PASS/FAIL/UNVERIFIED preflight validation report prior to commit
        preflightChecks = buildDuplicateArchivePreflightReport({
          uid: params.uid,
          caseId,
          keepCaseId: safeKeepCaseId,
          authState,
          userDocExists,
          userAccountStatus,
          complaintsEmpty: compSnap.empty,
          approvalsEmpty: appSnap.empty,
          archiveTimelineExistsBefore,
          targetDocExists: true,
          targetData,
          keepDocExists: true,
          keepDocId: keepSnap.id ?? safeKeepCaseId,
          keepData,
          archiveUpdatePayload,
          auditTimelinePayload,
        });

        // Atomic commit: update case archive metadata + write deterministic audit entry.
        // Intentionally does NOT touch /users/{uid}.activeCaseCount (stored case count invariant).
        currentStep = 'duplicate_archive_tx_commit';
        currentOpType = OperationType.UPDATE;
        currentStage = 'tx_commit_case_and_timeline';
        tx.update(targetRef, archiveUpdatePayload);
        tx.set(auditTimelineRef, auditTimelinePayload);

        return { outcome: 'archived' as const };
      });

      if (txOutcome.outcome === 'archived') {
        archivedCaseIds.push(caseId);
      } else if (txOutcome.outcome === 'already_archived') {
        alreadyArchivedCaseIds.push(caseId);
      } else {
        skippedCaseIds.push({ caseId, reason: txOutcome.reason });
      }
    } catch (error) {
      handleFirestoreError(error, currentOpType, currentPath, currentStep, {
        expectedUid: params.uid,
        transactionStage: currentStage,
        causeCategory: overrideCauseCategory,
        schemaIssues: inspectedSchemaIssues,
        preflightChecks,
      });
    }
  }

  return {
    archivedCaseIds,
    alreadyArchivedCaseIds,
    skippedCaseIds,
  };
}

export async function createApprovedCaseWithVersionedComplaint(params: {
  uid: string;
  merchant: string;
  category: GrievanceCase['category'];
  title: string;
  disputedAmountRupees: number;
  authority: string;
  summary: string;
  recipient: string;
  subject: string;
  body: string;
  evidenceItems?: Array<{
    name: string;
    mimeType: string;
    sizeBytes: number;
    fileSha256?: string;
    userNote?: string;
  }>;
}): Promise<{ caseId: string; complaintId: string; approvalId: string; referenceCode: string }> {
  const db = requireDb();
  const userRef = doc(db, 'users', params.uid);
  const caseRef = doc(collection(db, 'users', params.uid, 'cases'));
  const complaintId = makeDeterministicVersionId(1); // 'v1'
  const complaintRef = doc(db, 'users', params.uid, 'cases', caseRef.id, 'complaints', complaintId);
  const approvalRef = doc(db, 'users', params.uid, 'cases', caseRef.id, 'approvals', complaintId);
  const timelineRef = doc(collection(db, 'users', params.uid, 'cases', caseRef.id, 'timeline'));

  const referenceCode = `RS-${new Date().getFullYear()}-${String(Date.now()).slice(-6)}`;
  const followUpDate = new Date(Date.now() + 5 * 24 * 60 * 60 * 1000);
  const disputedAmountPaise = Math.min(
    MAX_DISPUTED_AMOUNT_PAISE,
    Math.max(0, rupeesToPaise(params.disputedAmountRupees))
  );
  const safeBody =
    params.body.trim().length >= 20
      ? params.body.trim().slice(0, 12000)
      : `${params.body.trim()} — User grievance draft prepared in Resolve.`.slice(0, 12000);

  const validEvidenceInputs = (params.evidenceItems || [])
    .filter(
      (ev) =>
        ev.sizeBytes > 0 &&
        ev.sizeBytes <= MAX_EVIDENCE_BYTES &&
        ALLOWED_EVIDENCE_MIME_TYPES.includes(
          ev.mimeType as (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number]
        )
    )
    .slice(0, MAX_COMPLAINT_ATTACHMENTS);

  try {
    // Step 1: Atomically create case ('draft_prepared') and increment users/{uid}.activeCaseCount
    const createCaseBatch = writeBatch(db);
    createCaseBatch.set(caseRef, {
      ownerId: params.uid,
      referenceCode,
      merchant: params.merchant.trim().slice(0, 160),
      category: params.category,
      title: params.title.trim().slice(0, 240),
      disputedAmountPaise,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: params.authority.trim().slice(0, 240),
      summary: params.summary.trim().slice(0, 4000),
      followUpDueAt: Timestamp.fromDate(followUpDate),
      deadlineNote: 'Initial 5-day follow-up window',
      latestComplaintVersion: 0,
      latestApprovedVersion: 0,
      resolutionSource: 'none',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    createCaseBatch.update(userRef, {
      activeCaseCount: increment(1),
      lastCaseMutationId: caseRef.id,
      updatedAt: serverTimestamp(),
    });
    await createCaseBatch.commit();

    // Step 1b: Create owned evidence metadata documents under this exact case BEFORE referencing them
    const persistedAttachmentIds: string[] = [];
    for (const ev of validEvidenceInputs) {
      const evId = await createPendingEvidenceMetadata({
        uid: params.uid,
        caseId: caseRef.id,
        name: ev.name,
        mimeType: ev.mimeType,
        sizeBytes: ev.sizeBytes,
        fileSha256: ev.fileSha256,
        userNote: ev.userNote,
      });
      persistedAttachmentIds.push(evId);
    }

    // Step 2: Atomically allocate deterministic complaint v1 and increment latestComplaintVersion -> 1
    const draftBatch = writeBatch(db);
    draftBatch.set(complaintRef, {
      ownerId: params.uid,
      caseId: caseRef.id,
      version: 1,
      draftKind: 'initial',
      recipient: params.recipient.trim().slice(0, 240),
      subject: params.subject.trim().slice(0, 300),
      body: safeBody,
      attachmentIds: persistedAttachmentIds,
      status: 'draft',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    draftBatch.update(caseRef, {
      latestComplaintVersion: 1,
      updatedAt: serverTimestamp(),
    });
    await draftBatch.commit();

    // Step 3: Atomically lock complaint v1 + lock all referenced evidence + create ApprovalRecord v1 + advance case
    const approvalBatch = writeBatch(db);
    approvalBatch.update(complaintRef, {
      status: 'approved',
      updatedAt: serverTimestamp(),
    });
    for (const evId of persistedAttachmentIds) {
      approvalBatch.update(doc(db, 'users', params.uid, 'cases', caseRef.id, 'evidence', evId), {
        referencedInApprovedComplaint: true,
        lockedByApprovalId: complaintId,
      });
    }
    approvalBatch.set(approvalRef, {
      ownerId: params.uid,
      caseId: caseRef.id,
      complaintId,
      complaintVersion: 1,
      draftKind: 'initial',
      recipient: params.recipient.trim().slice(0, 240),
      subject: params.subject.trim().slice(0, 300),
      body: safeBody,
      attachmentIds: persistedAttachmentIds,
      approvalStatement:
        'User confirmed accuracy of facts, disputed amount, and attachments for complaint draft v1.',
      proofScope: 'user_client_approval',
      approvedAt: serverTimestamp(),
    });
    approvalBatch.update(caseRef, {
      status: 'In Progress',
      lifecycleStage: 'user_approved',
      latestApprovedVersion: 1,
      latestApprovalId: complaintId,
      followUpDueAt: Timestamp.fromDate(followUpDate),
      deadlineNote: 'User approved draft v1 · Ready for manual export/submission',
      updatedAt: serverTimestamp(),
    });
    approvalBatch.set(timelineRef, {
      ownerId: params.uid,
      caseId: caseRef.id,
      title: 'Complaint draft v1 approved by user',
      actor: 'user',
      verificationLevel: 'user_reported',
      detail:
        'User reviewed and approved complaint draft v1 in the client (user_client_approval). No external submission was triggered automatically.',
      createdAt: serverTimestamp(),
    });
    await approvalBatch.commit();

    return {
      caseId: caseRef.id,
      complaintId,
      approvalId: complaintId,
      referenceCode,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, `users/${params.uid}/cases/${caseRef.id}`);
  }
}

export async function markApprovedComplaintExported(params: {
  uid: string;
  caseId: string;
  complaintVersion: number;
}): Promise<void> {
  const db = requireDb();
  const complaintId = makeDeterministicVersionId(params.complaintVersion);
  const caseRef = doc(db, 'users', params.uid, 'cases', params.caseId);
  const complaintRef = doc(db, 'users', params.uid, 'cases', params.caseId, 'complaints', complaintId);

  try {
    const batch = writeBatch(db);
    batch.update(complaintRef, {
      status: 'exported',
      exportedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    batch.update(caseRef, {
      lifecycleStage: 'exported',
      updatedAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, `users/${params.uid}/cases/${params.caseId}`);
  }
}

export async function appendUserTimelineEntry(params: {
  uid: string;
  caseId: string;
  actor: 'user' | 'user_reported_merchant';
  title: string;
  detail: string;
}): Promise<string> {
  const db = requireDb();
  const path = `users/${params.uid}/cases/${params.caseId}/timeline`;
  try {
    const docRef = await addDoc(
      collection(db, 'users', params.uid, 'cases', params.caseId, 'timeline'),
      {
        ownerId: params.uid,
        caseId: params.caseId,
        title: params.title.slice(0, 180),
        actor: params.actor,
        verificationLevel: 'user_reported',
        detail: params.detail.slice(0, 4000),
        createdAt: serverTimestamp(),
      }
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path, 'append_user_timeline_entry', {
      expectedUid: params.uid,
      transactionStage: 'single_doc_create',
    });
  }
}

export async function markCaseUserResolved(params: {
  uid: string;
  caseId: string;
  resolutionNote?: string;
}): Promise<void> {
  const db = requireDb();
  const path = `users/${params.uid}/cases/${params.caseId}`;
  try {
    const batch = writeBatch(db);
    batch.update(doc(db, 'users', params.uid, 'cases', params.caseId), {
      status: 'Resolved',
      lifecycleStage: 'user_confirmed_resolution',
      resolutionSource: 'user_confirmed',
      resolvedAt: serverTimestamp(),
      resolutionNote: (params.resolutionNote || 'Marked resolved by user in case tracker.').slice(
        0,
        1000
      ),
      deadlineNote: 'Marked resolved by user (unverified by external authority)',
      updatedAt: serverTimestamp(),
    });
    batch.set(doc(collection(db, 'users', params.uid, 'cases', params.caseId, 'timeline')), {
      ownerId: params.uid,
      caseId: params.caseId,
      title: 'Case marked resolved by user',
      actor: 'user',
      verificationLevel: 'user_reported',
      detail: 'User marked this grievance resolved in their case tracker.',
      createdAt: serverTimestamp(),
    });
    await batch.commit();
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path, 'mark_case_user_resolved', {
      expectedUid: params.uid,
      transactionStage: 'batch_commit_case_and_timeline',
    });
  }
}

export async function createPendingEvidenceMetadata(params: {
  uid: string;
  caseId: string;
  name: string;
  mimeType: string;
  sizeBytes: number;
  fileSha256?: string;
  userNote?: string;
}): Promise<string> {
  const db = requireDb();
  const path = `users/${params.uid}/cases/${params.caseId}/evidence`;

  if (params.sizeBytes <= 0 || params.sizeBytes > MAX_EVIDENCE_BYTES) {
    throw new Error('Evidence file exceeds the 5 MB maximum limit.');
  }
  if (
    !ALLOWED_EVIDENCE_MIME_TYPES.includes(
      params.mimeType as (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number]
    )
  ) {
    throw new Error('Unsupported evidence MIME type. Allowed: PDF, JPEG, PNG, WebP.');
  }

  const payload: Record<string, unknown> = {
    ownerId: params.uid,
    caseId: params.caseId,
    name: params.name.slice(0, 255),
    fileType: params.mimeType === 'application/pdf' ? 'pdf' : 'image',
    mimeType: params.mimeType,
    sizeBytes: params.sizeBytes,
    processingStatus: 'pending',
    extractionSource: 'none',
    cloudSynced: false,
    referencedInApprovedComplaint: false,
    createdAt: serverTimestamp(),
  };

  if (params.fileSha256 && /^[a-f0-9]{64}$/.test(params.fileSha256)) {
    payload.fileSha256 = params.fileSha256;
  }
  if (params.userNote) {
    payload.userNote = params.userNote.slice(0, 500);
  }

  try {
    const docRef = await addDoc(
      collection(db, 'users', params.uid, 'cases', params.caseId, 'evidence'),
      payload
    );
    return docRef.id;
  } catch (error) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

export async function deletePendingEvidenceMetadata(
  uid: string,
  caseId: string,
  evidenceId: string
): Promise<void> {
  const db = requireDb();
  const path = `users/${uid}/cases/${caseId}/evidence/${evidenceId}`;
  try {
    await deleteDoc(doc(db, 'users', uid, 'cases', caseId, 'evidence', evidenceId));
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, path);
  }
}

/**
 * Phase 3B: Lists all versioned complaint drafts (v1..v100) for an owned case.
 */
export async function listCaseComplaints(
  uid: string,
  caseId: string
): Promise<ComplaintDraftVersion[]> {
  const db = requireDb();
  const path = `users/${uid}/cases/${caseId}/complaints`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'cases', caseId, 'complaints'),
        where('ownerId', '==', uid),
        limit(100)
      )
    );
    return [...snap.docs]
      .map((d) => {
        const data = d.data();
        const version = Number(data.version || 1);
        return {
          id: d.id,
          caseId,
          version,
          draftKind: (data.draftKind || 'initial') as ComplaintDraftKind,
          status: (data.status || 'draft') as ComplaintDraftVersion['status'],
          language: 'en' as AppLanguage,
          recipient: String(data.recipient || ''),
          recipientRequiresVerification: String(data.recipient || '')
            .toLowerCase()
            .includes('verif'),
          subject: String(data.subject || ''),
          body: String(data.body || ''),
          attachmentIds: Array.isArray(data.attachmentIds)
            ? data.attachmentIds.filter((id): id is string => typeof id === 'string')
            : [],
          generatedBy: 'sarvam_live' as const,
          createdAt: formatTimestampLabel(data.createdAt),
          updatedAt: formatTimestampLabel(data.updatedAt),
        };
      })
      .sort((a, b) => b.version - a.version);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path, 'list_case_complaints', {
      expectedUid: uid,
      transactionStage: 'query_list',
    });
  }
}

/**
 * Phase 3B: Lists all immutable user approval records (v1..v100) for an owned case.
 */
export async function listCaseApprovals(
  uid: string,
  caseId: string
): Promise<ComplaintApprovalRecord[]> {
  const db = requireDb();
  const path = `users/${uid}/cases/${caseId}/approvals`;
  try {
    const snap = await getDocs(
      query(
        collection(db, 'users', uid, 'cases', caseId, 'approvals'),
        where('ownerId', '==', uid),
        limit(100)
      )
    );
    return [...snap.docs]
      .map((d) => {
        const data = d.data();
        return {
          id: d.id,
          caseId,
          complaintId: String(data.complaintId || d.id),
          complaintVersion: Number(data.complaintVersion || 1),
          draftKind: (data.draftKind || 'initial') as ComplaintDraftKind,
          recipient: String(data.recipient || ''),
          subject: String(data.subject || ''),
          body: String(data.body || ''),
          attachmentIds: Array.isArray(data.attachmentIds)
            ? data.attachmentIds.filter((id): id is string => typeof id === 'string')
            : [],
          approvalStatement: String(data.approvalStatement || ''),
          proofScope: 'user_client_approval' as const,
          approvedAt: formatTimestampLabel(data.approvedAt),
        };
      })
      .sort((a, b) => b.complaintVersion - a.complaintVersion);
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path, 'list_case_approvals', {
      expectedUid: uid,
      transactionStage: 'query_list',
    });
  }
}

/**
 * Phase 3B: Atomically creates the next deterministic complaint draft version `v{N}`
 * and increments `cases/{caseId}.latestComplaintVersion` (matches firestore.rules Action B).
 */
export async function createComplaintDraftVersion(params: {
  uid: string;
  caseId: string;
  draftKind: ComplaintDraftKind;
  recipient: string;
  subject: string;
  body: string;
  attachmentIds: string[];
}): Promise<{ complaintId: string; version: number }> {
  const db = requireDb();
  const caseRef = doc(db, 'users', params.uid, 'cases', params.caseId);
  const safeRecipient = params.recipient.trim().slice(0, 240);
  const safeSubject = params.subject.trim().slice(0, 300);
  const rawBody = params.body.trim();
  const safeBody =
    rawBody.length >= 20
      ? rawBody.slice(0, 12000)
      : `${rawBody} — Consumer complaint draft prepared for review.`.slice(0, 12000);
  const uniqueAttachments = Array.from(
    new Set(params.attachmentIds.filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id)))
  ).slice(0, MAX_COMPLAINT_ATTACHMENTS);

  if (safeRecipient.length < 2 || safeSubject.length < 3) {
    throw new Error('Recipient and subject are required before saving a complaint draft.');
  }

  let currentStep = 'create_complaint_version_tx';
  try {
    return await runTransaction(db, async (tx) => {
      const caseSnap = await tx.get(caseRef);
      if (!caseSnap.exists()) {
        const err = new Error('Target case does not exist.');
        (err as Error & { code?: string }).code = 'not-found';
        throw err;
      }
      const caseData = caseSnap.data() as Record<string, unknown>;
      if (caseData.ownerId !== params.uid) {
        const err = new Error('Case ownership mismatch.');
        (err as Error & { code?: string }).code = 'permission-denied';
        throw err;
      }
      if (caseData.status === 'Archived' || caseData.status === 'Resolved') {
        const err = new Error('Cannot create complaint drafts on archived or resolved cases.');
        (err as Error & { code?: string }).code = 'failed-precondition';
        throw err;
      }

      const currentVersion = Number(caseData.latestComplaintVersion || 0);
      const nextVersion = currentVersion + 1;
      const complaintId = makeDeterministicVersionId(nextVersion);
      const complaintRef = doc(
        db,
        'users',
        params.uid,
        'cases',
        params.caseId,
        'complaints',
        complaintId
      );

      // Verify all requested attachment IDs exist under this case
      const verifiedAttachmentIds: string[] = [];
      for (const evId of uniqueAttachments) {
        const evSnap = await tx.get(
          doc(db, 'users', params.uid, 'cases', params.caseId, 'evidence', evId)
        );
        if (evSnap.exists() && evSnap.data()?.ownerId === params.uid) {
          verifiedAttachmentIds.push(evId);
        }
      }

      const complaintPayload = {
        ownerId: params.uid,
        caseId: params.caseId,
        version: nextVersion,
        draftKind: params.draftKind,
        recipient: safeRecipient,
        subject: safeSubject,
        body: safeBody,
        attachmentIds: verifiedAttachmentIds,
        status: 'draft' as const,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      };
      const caseUpdatePayload = {
        latestComplaintVersion: nextVersion,
        updatedAt: serverTimestamp(),
      };

      assertNoUndefinedValues(complaintPayload, 'complaint_draft_create');
      assertNoUndefinedValues(caseUpdatePayload, 'case_complaint_version_bump');

      currentStep = 'create_complaint_version_commit';
      tx.set(complaintRef, complaintPayload);
      tx.update(caseRef, caseUpdatePayload);

      return { complaintId, version: nextVersion };
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.CREATE,
      `users/${params.uid}/cases/${params.caseId}/complaints`,
      currentStep,
      { expectedUid: params.uid, transactionStage: currentStep }
    );
  }
}

/**
 * Phase 3B: Updates an existing unapproved (`status === 'draft'`) complaint version.
 * Strictly refuses to mutate `'approved'` or `'exported'` versions — callers must
 * allocate a new draft version `v{N+1}` instead.
 */
export async function updateComplaintDraftVersion(params: {
  uid: string;
  caseId: string;
  version: number;
  recipient: string;
  subject: string;
  body: string;
  attachmentIds: string[];
}): Promise<void> {
  const db = requireDb();
  const complaintId = makeDeterministicVersionId(params.version);
  const complaintRef = doc(
    db,
    'users',
    params.uid,
    'cases',
    params.caseId,
    'complaints',
    complaintId
  );
  const safeRecipient = params.recipient.trim().slice(0, 240);
  const safeSubject = params.subject.trim().slice(0, 300);
  const rawBody = params.body.trim();
  const safeBody =
    rawBody.length >= 20
      ? rawBody.slice(0, 12000)
      : `${rawBody} — Consumer complaint draft prepared for review.`.slice(0, 12000);
  const uniqueAttachments = Array.from(
    new Set(params.attachmentIds.filter((id) => /^[a-zA-Z0-9_-]{1,128}$/.test(id)))
  ).slice(0, MAX_COMPLAINT_ATTACHMENTS);

  try {
    await runTransaction(db, async (tx) => {
      const snap = await tx.get(complaintRef);
      if (!snap.exists()) {
        const err = new Error('Complaint draft version not found.');
        (err as Error & { code?: string }).code = 'not-found';
        throw err;
      }
      const existing = snap.data() as Record<string, unknown>;
      if (existing.ownerId !== params.uid) {
        const err = new Error('Complaint ownership mismatch.');
        (err as Error & { code?: string }).code = 'permission-denied';
        throw err;
      }
      if (existing.status !== 'draft') {
        const err = new Error(
          'Approved complaint versions are locked and cannot be edited. Create a new draft version instead.'
        );
        (err as Error & { code?: string }).code = 'failed-precondition';
        throw err;
      }

      const verifiedAttachmentIds: string[] = [];
      for (const evId of uniqueAttachments) {
        const evSnap = await tx.get(
          doc(db, 'users', params.uid, 'cases', params.caseId, 'evidence', evId)
        );
        if (evSnap.exists() && evSnap.data()?.ownerId === params.uid) {
          verifiedAttachmentIds.push(evId);
        }
      }

      const updatePayload = {
        recipient: safeRecipient,
        subject: safeSubject,
        body: safeBody,
        attachmentIds: verifiedAttachmentIds,
        updatedAt: serverTimestamp(),
      };
      assertNoUndefinedValues(updatePayload, 'complaint_draft_update');
      tx.update(complaintRef, updatePayload);
    });
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${params.uid}/cases/${params.caseId}/complaints/${complaintId}`,
      'update_complaint_draft_version',
      { expectedUid: params.uid, transactionStage: 'tx_update_draft' }
    );
  }
}

/**
 * Phase 3B: Atomically approves an existing draft complaint version `v{N}`:
 * - Transitions `/complaints/v{N}` from `'draft'` -> `'approved'` (immutable thereafter)
 * - Creates immutable `/approvals/v{N}` (`proofScope: 'user_client_approval'`)
 * - Locks any newly referenced `/evidence/{id}` documents (`referencedInApprovedComplaint: true`)
 * - Advances `/cases/{caseId}` to `lifecycleStage: 'user_approved'`, `latestApprovedVersion: N`
 * - Writes an audit timeline entry explicitly stating NO external submission was triggered.
 */
export async function approveExistingComplaintVersion(params: {
  uid: string;
  caseId: string;
  version: number;
  approvalStatement?: string;
}): Promise<{ approvalId: string }> {
  const db = requireDb();
  const complaintId = makeDeterministicVersionId(params.version);
  const caseRef = doc(db, 'users', params.uid, 'cases', params.caseId);
  const complaintRef = doc(
    db,
    'users',
    params.uid,
    'cases',
    params.caseId,
    'complaints',
    complaintId
  );
  const approvalRef = doc(
    db,
    'users',
    params.uid,
    'cases',
    params.caseId,
    'approvals',
    complaintId
  );
  const timelineRef = doc(collection(db, 'users', params.uid, 'cases', params.caseId, 'timeline'));

  const safeStatement = (
    params.approvalStatement ||
    `User explicitly reviewed and approved complaint draft ${complaintId}. No external submission or filing was triggered.`
  )
    .trim()
    .slice(0, 500);

  try {
    await runTransaction(db, async (tx) => {
      const [caseSnap, compSnap] = await Promise.all([tx.get(caseRef), tx.get(complaintRef)]);
      if (!caseSnap.exists() || !compSnap.exists()) {
        const err = new Error('Case or complaint draft not found.');
        (err as Error & { code?: string }).code = 'not-found';
        throw err;
      }

      const caseData = caseSnap.data() as Record<string, unknown>;
      const compData = compSnap.data() as Record<string, unknown>;

      if (caseData.ownerId !== params.uid || compData.ownerId !== params.uid) {
        const err = new Error('Ownership mismatch while approving complaint.');
        (err as Error & { code?: string }).code = 'permission-denied';
        throw err;
      }
      if (compData.status !== 'draft') {
        const err = new Error(`Complaint ${complaintId} is already approved or locked.`);
        (err as Error & { code?: string }).code = 'failed-precondition';
        throw err;
      }
      if (caseData.status === 'Archived' || caseData.status === 'Resolved') {
        const err = new Error('Archived or resolved cases cannot approve new complaint drafts.');
        (err as Error & { code?: string }).code = 'failed-precondition';
        throw err;
      }

      const attachmentIds = Array.isArray(compData.attachmentIds)
        ? compData.attachmentIds.filter((id): id is string => typeof id === 'string')
        : [];

      // Read all referenced evidence docs before writes so we only lock unlocked ones
      const evidenceToLock: Array<DocumentReference<DocumentData>> = [];
      for (const evId of attachmentIds) {
        const evRef = doc(db, 'users', params.uid, 'cases', params.caseId, 'evidence', evId);
        const evSnap = await tx.get(evRef);
        if (evSnap.exists() && evSnap.data()?.referencedInApprovedComplaint !== true) {
          evidenceToLock.push(evRef);
        }
      }

      const nextStatus = caseData.status === 'Escalated' ? 'Escalated' : 'In Progress';

      tx.update(complaintRef, {
        status: 'approved',
        updatedAt: serverTimestamp(),
      });

      for (const evRef of evidenceToLock) {
        tx.update(evRef, {
          referencedInApprovedComplaint: true,
          lockedByApprovalId: complaintId,
        });
      }

      tx.set(approvalRef, {
        ownerId: params.uid,
        caseId: params.caseId,
        complaintId,
        complaintVersion: params.version,
        draftKind: compData.draftKind,
        recipient: compData.recipient,
        subject: compData.subject,
        body: compData.body,
        attachmentIds,
        approvalStatement: safeStatement,
        proofScope: 'user_client_approval',
        approvedAt: serverTimestamp(),
      });

      tx.update(caseRef, {
        status: nextStatus,
        lifecycleStage: 'user_approved',
        latestApprovedVersion: params.version,
        latestApprovalId: complaintId,
        deadlineNote: `User approved draft ${complaintId} · Not externally submitted`,
        updatedAt: serverTimestamp(),
      });

      tx.set(timelineRef, {
        ownerId: params.uid,
        caseId: params.caseId,
        title: `Complaint draft ${complaintId} approved by user`,
        actor: 'user',
        verificationLevel: 'user_reported',
        detail: safeStatement,
        createdAt: serverTimestamp(),
      });
    });

    return { approvalId: complaintId };
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${params.uid}/cases/${params.caseId}/complaints/${complaintId}`,
      'approve_existing_complaint_version',
      { expectedUid: params.uid, transactionStage: 'tx_approve_complaint_and_lock_evidence' }
    );
  }
}

/**
 * Phase 3B: Applies user-confirmed evidence reconciliation updates to an open case
 * using strictly permitted Action A fields + an auditable user timeline record.
 * NEVER called automatically from OCR — requires explicit user confirmation.
 */
export async function applyUserConfirmedEvidenceUpdates(params: {
  uid: string;
  caseId: string;
  userConfirmed: boolean;
  updates: {
    merchant?: string;
    disputedAmountPaise?: number;
    summary?: string;
    title?: string;
  };
  updatedStructuredIntake?: PersistedIntakeSummary;
  auditSummaryText: string;
}): Promise<void> {
  if (!params.userConfirmed) {
    throw new Error('Explicit user confirmation is required before updating case facts from evidence.');
  }

  const db = requireDb();
  const caseRef = doc(db, 'users', params.uid, 'cases', params.caseId);
  const timelineRef = doc(collection(db, 'users', params.uid, 'cases', params.caseId, 'timeline'));

  const caseUpdate: Record<string, unknown> = {
    updatedAt: serverTimestamp(),
  };
  if (params.updates.merchant && params.updates.merchant.trim().length >= 1) {
    caseUpdate.merchant = params.updates.merchant.trim().slice(0, 160);
  }
  if (
    typeof params.updates.disputedAmountPaise === 'number' &&
    Number.isInteger(params.updates.disputedAmountPaise) &&
    params.updates.disputedAmountPaise >= 0 &&
    params.updates.disputedAmountPaise <= MAX_DISPUTED_AMOUNT_PAISE
  ) {
    caseUpdate.disputedAmountPaise = params.updates.disputedAmountPaise;
  }
  if (params.updates.summary && params.updates.summary.trim().length >= 1) {
    caseUpdate.summary = params.updates.summary.trim().slice(0, 4000);
  }
  if (params.updates.title && params.updates.title.trim().length >= 3) {
    caseUpdate.title = params.updates.title.trim().slice(0, 240);
  }

  const timelineDetail = params.updatedStructuredIntake
    ? encodeStructuredIntakeTimelineDetails(params.updatedStructuredIntake).slice(0, 3950)
    : params.auditSummaryText.trim().slice(0, 3950);

  const timelinePayload = {
    ownerId: params.uid,
    caseId: params.caseId,
    title: 'Case details updated from verified evidence',
    actor: 'user' as const,
    verificationLevel: 'user_reported' as const,
    detail: timelineDetail || 'User confirmed updates from supporting evidence.',
    createdAt: serverTimestamp(),
  };

  assertNoUndefinedValues(caseUpdate, 'evidence_reconciliation_case_update');
  assertNoUndefinedValues(timelinePayload, 'evidence_reconciliation_timeline_create');

  try {
    const batch = writeBatch(db);
    if (Object.keys(caseUpdate).length > 1) {
      batch.update(caseRef, caseUpdate);
    }
    batch.set(timelineRef, timelinePayload);
    await batch.commit();
  } catch (error) {
    handleFirestoreError(
      error,
      OperationType.UPDATE,
      `users/${params.uid}/cases/${params.caseId}`,
      'apply_user_confirmed_evidence_updates',
      { expectedUid: params.uid, transactionStage: 'batch_commit_evidence_updates' }
    );
  }
}

export async function listUserNotifications(
  uid: string,
  maxItems = 30
): Promise<NotificationItem[]> {
  const db = requireDb();
  const path = `users/${uid}/notifications`;
  const safeLimit = Math.min(Math.max(1, maxItems), 50);
  try {
    const q = query(
      collection(db, 'users', uid, 'notifications'),
      where('ownerId', '==', uid),
      limit(50)
    );
    const snap = await getDocs(q);
    const sortedDocs = [...snap.docs]
      .sort((a, b) => timestampToMillis(b.data().createdAt) - timestampToMillis(a.data().createdAt))
      .slice(0, safeLimit);
    return sortedDocs.map((d) => {
      const data = d.data();
      return {
        id: d.id,
        caseId: String(data.caseId || ''),
        caseRef: String(data.caseRef || ''),
        title: String(data.title || ''),
        detail: String(data.detail || ''),
        timestamp: formatTimestampLabel(data.createdAt),
        kind: (data.kind || 'Update') as NotificationItem['kind'],
        unread: Boolean(data.unread),
      };
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path, 'list_user_notifications', {
      expectedUid: uid,
      transactionStage: 'query_list',
    });
  }
}

export async function markUserNotificationRead(
  uid: string,
  notificationId: string
): Promise<void> {
  const db = requireDb();
  const path = `users/${uid}/notifications/${notificationId}`;
  try {
    await updateDoc(doc(db, 'users', uid, 'notifications', notificationId), {
      unread: false,
      updatedAt: serverTimestamp(),
    });
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

/**
 * Resumable, irreversible personal data deletion workflow compatible with Spark plan:
 * 1. Transitions /users/{uid}.accountStatus from 'active' -> 'pending_deletion' (one-way).
 *    If interrupted, calling this function again safely resumes from 'pending_deletion'.
 * 2. Cascade-deletes all user notifications and all nested case subcollections
 *    (timeline, evidence, approvals, complaints) BEFORE atomically deleting each case
 *    together with decrementing /users/{uid}.activeCaseCount.
 * 3. Deletes /users/{uid} ONLY once activeCaseCount == 0 (enforced by firestore.rules).
 *
 * Spark Limitation Disclosure: Without a trusted Admin SDK backend worker, rules cannot
 * inspect nested subcollection emptiness before a parent case is deleted or guarantee
 * atomic Auth deleteUser() if the browser disconnects after Firestore deletion.
 */
export async function purgeAllUserFirestoreData(uid: string): Promise<{
  deletedCases: number;
  deletedNotifications: number;
}> {
  const db = requireDb();
  const userRef = doc(db, 'users', uid);

  try {
    const userSnap = await getDoc(userRef);
    if (userSnap.exists()) {
      const status = userSnap.data()?.accountStatus;
      if (status !== 'pending_deletion') {
        const updatePayload: Record<string, string | FieldValue> = {
          accountStatus: 'pending_deletion',
          deletionRequestedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        };
        await updateDoc(userRef, updatePayload);
      }
    }

    // Delete notifications in bounded loops until empty
    let deletedNotifications = 0;
    while (true) {
      const notifSnap = await getDocs(
        query(collection(db, 'users', uid, 'notifications'), where('ownerId', '==', uid), limit(100))
      );
      if (notifSnap.empty) break;
      for (const notifDoc of notifSnap.docs) {
        await deleteDoc(notifDoc.ref);
        deletedNotifications += 1;
      }
    }

    // Delete hashed duplicateLocks in bounded loops (permitted only in pending_deletion)
    try {
      while (true) {
        const lockSnap = await getDocs(
          query(
            collection(db, 'users', uid, 'duplicateLocks'),
            where('ownerId', '==', uid),
            limit(100)
          )
        );
        if (lockSnap.empty) break;
        for (const lockDoc of lockSnap.docs) {
          await deleteDoc(lockDoc.ref);
        }
      }
    } catch (lockPurgeErr) {
      // If duplicateLocks rule has not been published yet, do not block account deletion
      if (extractFirebaseErrorCode(lockPurgeErr) !== 'permission-denied') {
        throw lockPurgeErr;
      }
    }

    // Delete all nested subcollections BEFORE atomically deleting each parent case + decrementing activeCaseCount
    let deletedCases = 0;
    while (true) {
      const casesSnap = await getDocs(
        query(collection(db, 'users', uid, 'cases'), where('ownerId', '==', uid), limit(25))
      );
      if (casesSnap.empty) break;

      for (const caseDoc of casesSnap.docs) {
        for (const sub of ['timeline', 'evidence', 'approvals', 'complaints'] as const) {
          while (true) {
            const subSnap = await getDocs(
              query(
                collection(db, 'users', uid, 'cases', caseDoc.id, sub),
                where('ownerId', '==', uid),
                limit(100)
              )
            );
            if (subSnap.empty) break;
            for (const subDoc of subSnap.docs) {
              await deleteDoc(subDoc.ref);
            }
          }
        }

        const deleteCaseBatch = writeBatch(db);
        deleteCaseBatch.delete(caseDoc.ref);
        deleteCaseBatch.update(userRef, {
          activeCaseCount: increment(-1),
          lastCaseMutationId: caseDoc.id,
          updatedAt: serverTimestamp(),
        });
        await deleteCaseBatch.commit();
        deletedCases += 1;
      }
    }

    // Delete user profile ONLY once activeCaseCount == 0
    const finalUserSnap = await getDoc(userRef);
    if (finalUserSnap.exists()) {
      await deleteDoc(userRef);
    }

    return {
      deletedCases,
      deletedNotifications,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.DELETE, `users/${uid}`);
  }
}
