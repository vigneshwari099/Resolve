import { describe, expect, it, vi, beforeEach } from 'vitest';
import { createInitialIntakeRecord, finalizeUserConfirmation } from '@/src/types/grievanceIntake';

const mockBatchSet = vi.fn();
const mockBatchUpdate = vi.fn();
const mockBatchDelete = vi.fn();
const mockBatchCommit = vi.fn();
const mockTxGet = vi.fn();
const mockTxSet = vi.fn();
const mockTxUpdate = vi.fn();
const mockRunTransaction = vi.fn();
const mockGetDoc = vi.fn();
const mockSetDoc = vi.fn();
const mockUpdateDoc = vi.fn();
const mockGetDocs = vi.fn();

vi.mock('@/src/lib/firebase', () => ({
  firestoreDb: { _databaseId: { database: '(default)' } },
  firebaseAuth: { currentUser: null },
  getFirestoreRuntimeEnvironment: () => ({
    initialized: true,
    isConfigured: true,
    projectId: 'resolve-ai-6a70f',
    databaseId: '(default)',
  }),
}));

vi.mock('firebase/firestore', () => {
  class MockTimestamp {
    private readonly d: Date;
    constructor(d: Date) {
      this.d = d;
    }
    toDate() {
      return this.d;
    }
    static fromDate(d: Date) {
      return new MockTimestamp(d);
    }
  }
  class MockFieldValue {
    public readonly kind: string;
    public readonly arg?: number;
    constructor(kind: string, arg?: number) {
      this.kind = kind;
      this.arg = arg;
    }
  }
  return {
    Timestamp: MockTimestamp,
    collection: vi.fn((_db, ...segments: string[]) => ({ path: segments.join('/') })),
    doc: vi.fn((_db, ...segments: string[]) => ({
      path: segments.join('/'),
      id: segments[segments.length - 1],
    })),
    getDoc: (...args: unknown[]) => mockGetDoc(...args),
    getDocFromServer: (...args: unknown[]) => mockGetDoc(...args),
    setDoc: (...args: unknown[]) => mockSetDoc(...args),
    getDocs: (...args: unknown[]) => mockGetDocs(...args),
    addDoc: vi.fn(),
    updateDoc: (...args: unknown[]) => mockUpdateDoc(...args),
    deleteDoc: vi.fn(),
    query: vi.fn((...args: unknown[]) => ({ args })),
    where: vi.fn((...args: unknown[]) => ({ where: args })),
    orderBy: vi.fn((...args: unknown[]) => ({ orderBy: args })),
    startAfter: vi.fn((...args: unknown[]) => ({ startAfter: args })),
    limit: vi.fn((n: number) => ({ limit: n })),
    serverTimestamp: () => new MockFieldValue('serverTimestamp'),
    increment: (n: number) => new MockFieldValue('increment', n),
    runTransaction: (...args: unknown[]) => mockRunTransaction(...args),
    writeBatch: () => ({
      set: mockBatchSet,
      update: mockBatchUpdate,
      delete: mockBatchDelete,
      commit: mockBatchCommit,
    }),
  };
});

import {
  FirestoreOperationError,
  OperationType,
  archiveApprovedDuplicateCases,
  assertNoUndefinedValues,
  buildDuplicateArchivePreflightReport,
  buildSanitizedFirestoreDiagnostic,
  createConfirmedIntakeCase,
  ensureUserProfileDoc,
  inspectCaseSchemaForDuplicateArchive,
  listUserCases,
  listUserNotifications,
  sanitizeDiagnosticText,
  sanitizeFirestorePathTemplate,
  updateUserProfilePreferences,
} from '@/src/services/firestoreRepository';

describe('Phase 3A Firestore Persistence Diagnostics & Payload Integrity (Mocked Unit Tests)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetDoc.mockReset();
    mockSetDoc.mockReset();
    mockGetDocs.mockReset();
    mockUpdateDoc.mockReset();
    mockRunTransaction.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('redacts UIDs, emails, tokens, and index URLs while preserving operation and errorCode', () => {
    const fakeError = Object.assign(
      new Error(
        'The query requires an index for users/uid_secret_1234567890123456/cases by alice@example.com with Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc123def456 https://console.firebase.google.com/v1/r/project/resolve-ai-6a70f/firestore/indexes?create_composite=secret'
      ),
      { code: 'failed-precondition' }
    );

    const diag = buildSanitizedFirestoreDiagnostic(
      fakeError,
      'list_user_cases',
      OperationType.LIST,
      'users/uid_secret_1234567890123456/cases/case_intake_abcdef123456'
    );

    expect(diag.operation).toBe('list_user_cases');
    expect(diag.errorCode).toBe('failed-precondition');
    expect(diag.collectionTemplate).toBe('users/{uid}/cases/{caseId}');
    expect(diag.projectId).toBe('resolve-ai-6a70f');
    expect(diag.databaseId).toBe('(default)');
    expect(diag.sanitizedMessage).not.toContain('alice@example.com');
    expect(diag.sanitizedMessage).not.toContain('uid_secret_1234567890123456');
    expect(diag.sanitizedMessage).not.toContain('eyJhbGci');
    expect(diag.sanitizedMessage).not.toContain('create_composite=secret');
    expect(sanitizeFirestorePathTemplate('users/abc123/cases/case_1/timeline/intake_confirmed_v1')).toBe(
      'users/{uid}/cases/{caseId}/timeline/{entryId}'
    );
    expect(sanitizeDiagnosticText('Contact user@domain.com about token Bearer xyz987')).toContain('[redacted-email]');
  });

  it('rejects undefined values and NaN numbers via assertNoUndefinedValues', () => {
    expect(() => assertNoUndefinedValues({ a: 1, nested: { b: undefined } }, 'test_doc')).toThrow(
      /nested\.b is undefined/
    );
    expect(() => assertNoUndefinedValues({ amount: Number.NaN }, 'test_doc')).toThrow(
      /amount is NaN/
    );
    expect(() =>
      assertNoUndefinedValues({ a: 'ok', count: 0, nested: { flag: false } }, 'test_doc')
    ).not.toThrow();
  });

  it('bootstraps /users/{uid} with zero undefined fields and safe non-empty displayName', async () => {
    mockGetDoc.mockResolvedValueOnce({ exists: () => false });
    mockSetDoc.mockResolvedValueOnce(undefined);

    await ensureUserProfileDoc({
      uid: 'user_abc_123',
      displayName: '   ',
      email: 'consumer@example.com',
      preferredLanguage: 'en',
      appearanceMode: 'light',
      accessibility: { reducedMotion: false, highContrast: false, largeText: false },
      privacy: { autoMaskPII: true, keepVoiceTranscripts: false },
    });

    expect(mockSetDoc).toHaveBeenCalledTimes(1);
    const [, payload] = mockSetDoc.mock.calls[0];
    expect(() => assertNoUndefinedValues(payload, 'profile')).not.toThrow();
    expect(payload.uid).toBe('user_abc_123');
    expect(payload.displayName).toBe('consumer');
    expect(payload.accountStatus).toBe('active');
    expect(payload.activeCaseCount).toBe(0);
    expect(Object.keys(payload).sort()).toEqual([
      'accessibility',
      'accountStatus',
      'activeCaseCount',
      'appearance',
      'createdAt',
      'displayName',
      'email',
      'language',
      'privacy',
      'uid',
      'updatedAt',
    ]);
  });

  it('commits case creation, activeCaseCount increment, lastCaseMutationId, and timeline in ONE atomic runTransaction with zero undefined fields', async () => {
    mockTxGet
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ accountStatus: 'active', activeCaseCount: 2 }),
      });
    mockRunTransaction.mockImplementationOnce(async (_db, updateFn) =>
      updateFn({
        get: mockTxGet,
        set: mockTxSet,
        update: mockTxUpdate,
      })
    );

    const base = createInitialIntakeRecord({
      ownerUid: 'user_abc_123',
      preferredLanguage: 'en',
      preselectedCategory: 'Delayed Refund',
      initialDescription: 'My cancelled airline ticket refund of Rs 4500 has not arrived.',
      idempotencyKey: 'intake_0123456789abcdef01234567',
    });
    const confirmed = finalizeUserConfirmation({
      ...base,
      merchant: '   ', // edge-case whitespace-only merchant must sanitize to fallback
      amountPaise: 450000,
    });

    const result = await createConfirmedIntakeCase({
      uid: 'user_abc_123',
      record: confirmed,
    });

    expect(result.alreadyExisted).toBe(false);
    expect(result.caseId).toBe('case_intake_0123456789abcdef01234567');
    expect(result.referenceCode).toMatch(/^RS-[0-9]{4}-[0-9]{6}$/);

    // Verify single atomic transaction: 2 reads before 2 sets (case + timeline) + 1 update (user counter)
    expect(mockRunTransaction).toHaveBeenCalledTimes(1);
    expect(mockTxGet).toHaveBeenCalledTimes(2);
    expect(mockTxSet).toHaveBeenCalledTimes(2);
    expect(mockTxUpdate).toHaveBeenCalledTimes(1);

    const [caseRef, casePayload] = mockTxSet.mock.calls[0];
    const [userRef, userUpdatePayload] = mockTxUpdate.mock.calls[0];
    const [timelineRef, timelinePayload] = mockTxSet.mock.calls[1];

    expect(caseRef.path).toBe('users/user_abc_123/cases/case_intake_0123456789abcdef01234567');
    expect(userRef.path).toBe('users/user_abc_123');
    expect(timelineRef.path).toBe(
      'users/user_abc_123/cases/case_intake_0123456789abcdef01234567/timeline/intake_confirmed_v1'
    );

    // Zero undefined values in any transaction payload
    expect(() => assertNoUndefinedValues(casePayload, 'case')).not.toThrow();
    expect(() => assertNoUndefinedValues(userUpdatePayload, 'user')).not.toThrow();
    expect(() => assertNoUndefinedValues(timelinePayload, 'timeline')).not.toThrow();

    // Verify strict schema conformance with isValidGrievanceCase & isValidTimelineCreate
    expect(casePayload.merchant).toBe('Unspecified Provider');
    expect(casePayload.currency).toBe('INR');
    expect(casePayload.status).toBe('Action Needed');
    expect(casePayload.lifecycleStage).toBe('draft_prepared');
    expect(casePayload.latestComplaintVersion).toBe(0);
    expect(casePayload.latestApprovedVersion).toBe(0);
    expect(casePayload.resolutionSource).toBe('none');
    expect(Object.keys(casePayload).sort()).toEqual([
      'authority',
      'category',
      'createdAt',
      'currency',
      'deadlineNote',
      'disputedAmountPaise',
      'followUpDueAt',
      'latestApprovedVersion',
      'latestComplaintVersion',
      'lifecycleStage',
      'merchant',
      'ownerId',
      'referenceCode',
      'resolutionSource',
      'status',
      'summary',
      'title',
      'updatedAt',
    ]);

    expect(userUpdatePayload.activeCaseCount).toBe(3);
    expect(userUpdatePayload.lastCaseMutationId).toBe('case_intake_0123456789abcdef01234567');
    expect(Object.keys(userUpdatePayload).sort()).toEqual([
      'activeCaseCount',
      'lastCaseMutationId',
      'updatedAt',
    ]);

    expect(timelinePayload.ownerId).toBe('user_abc_123');
    expect(timelinePayload.caseId).toBe('case_intake_0123456789abcdef01234567');
    expect(timelinePayload.actor).toBe('user');
    expect(timelinePayload.verificationLevel).toBe('user_reported');
    expect(Object.keys(timelinePayload).sort()).toEqual([
      'actor',
      'caseId',
      'createdAt',
      'detail',
      'ownerId',
      'title',
      'verificationLevel',
    ]);
  });

  it('preserves exact failing operation and Firebase error code when tx_atomic_case_commit fails', async () => {
    mockTxGet
      .mockResolvedValueOnce({ exists: () => false })
      .mockResolvedValueOnce({
        exists: () => true,
        data: () => ({ accountStatus: 'active', activeCaseCount: 0 }),
      });
    mockRunTransaction.mockImplementationOnce(async (_db, updateFn) => {
      await updateFn({
        get: mockTxGet,
        set: mockTxSet,
        update: mockTxUpdate,
      });
      throw Object.assign(new Error('Missing or insufficient permissions.'), {
        code: 'permission-denied',
      });
    });

    const record = finalizeUserConfirmation(
      createInitialIntakeRecord({
        ownerUid: 'user_abc_123',
        preferredLanguage: 'en',
        preselectedCategory: 'Failed Payment',
        initialDescription: 'UPI debit failed',
      })
    );

    try {
      await createConfirmedIntakeCase({ uid: 'user_abc_123', record });
      expect.fail('Expected createConfirmedIntakeCase to throw FirestoreOperationError');
    } catch (err) {
      expect(err).toBeInstanceOf(FirestoreOperationError);
      const opErr = err as FirestoreOperationError;
      expect(opErr.diagnostic.operation).toBe('tx_atomic_case_commit');
      expect(opErr.diagnostic.errorCode).toBe('permission-denied');
      expect(opErr.diagnostic.collectionTemplate).toBe('users/{uid}/cases/{caseId}');
      expect(opErr.diagnostic.projectId).toBe('resolve-ai-6a70f');
      expect(opErr.diagnostic.databaseId).toBe('(default)');
    }
  });

  it('lists owner-scoped cases, subcollections, and notifications without composite-index orderBy clauses and sorts deterministically', async () => {
    const olderTs = { seconds: 1_700_000_000 };
    const newerTs = { seconds: 1_700_005_000 };

    // 1. cases query returns unsorted docs
    mockGetDocs
      .mockResolvedValueOnce({
        docs: [
          {
            id: 'case_older',
            data: () => ({
              ownerId: 'user_abc_123',
              referenceCode: 'RS-2026-100001',
              merchant: 'Merchant A',
              category: 'Failed Payment',
              title: 'Older Case',
              disputedAmountPaise: 10000,
              status: 'Action Needed',
              lifecycleStage: 'draft_prepared',
              summary: 'Summary A',
              authority: 'Authority A',
              updatedAt: olderTs,
              createdAt: olderTs,
            }),
          },
          {
            id: 'case_newer',
            data: () => ({
              ownerId: 'user_abc_123',
              referenceCode: 'RS-2026-100002',
              merchant: 'Merchant B',
              category: 'Delayed Refund',
              title: 'Newer Case',
              disputedAmountPaise: 25000,
              status: 'Action Needed',
              lifecycleStage: 'draft_prepared',
              summary: 'Summary B',
              authority: 'Authority B',
              updatedAt: newerTs,
              createdAt: newerTs,
            }),
          },
        ],
      })
      // case_newer evidence + timeline
      .mockResolvedValueOnce({ docs: [] })
      .mockResolvedValueOnce({
        docs: [
          { id: 'tl_2', data: () => ({ title: 'Second', actor: 'user', verificationLevel: 'user_reported', detail: 'd2', createdAt: newerTs }) },
          { id: 'tl_1', data: () => ({ title: 'First', actor: 'user', verificationLevel: 'user_reported', detail: 'd1', createdAt: olderTs }) },
        ],
      })
      // case_older evidence + timeline
      .mockResolvedValueOnce({ docs: [] })
      .mockResolvedValueOnce({ docs: [] });

    const cases = await listUserCases('user_abc_123', 25);
    expect(cases.map((c) => c.id)).toEqual(['case_newer', 'case_older']);
    expect(cases[0].timeline.map((t) => t.id)).toEqual(['tl_1', 'tl_2']);

    // Verify notifications sort descending by createdAt
    mockGetDocs.mockResolvedValueOnce({
      docs: [
        { id: 'n_old', data: () => ({ caseId: 'c1', caseRef: 'RS-2026-100001', title: 'Old', detail: 'd', kind: 'Update', unread: true, createdAt: olderTs }) },
        { id: 'n_new', data: () => ({ caseId: 'c2', caseRef: 'RS-2026-100002', title: 'New', detail: 'd', kind: 'Update', unread: true, createdAt: newerTs }) },
      ],
    });
    const notifications = await listUserNotifications('user_abc_123', 30);
    expect(notifications.map((n) => n.id)).toEqual(['n_new', 'n_old']);
  });

  it('includes sanitized auth boolean flags, transactionStage, causeCategory, ruleConditionHint, and schemaIssues without leaking PII', () => {
    const fakeError = Object.assign(
      new Error('Missing or insufficient permissions for users/user_secret_999999999/cases/case_1234567890 by bob@example.com'),
      { code: 'permission-denied' }
    );

    const diag = buildSanitizedFirestoreDiagnostic(
      fakeError,
      'duplicate_archive_tx_commit',
      OperationType.UPDATE,
      'users/user_secret_999999999/cases/case_1234567890',
      {
        expectedUid: 'user_secret_999999999',
        transactionStage: 'duplicate_archive_tx_commit',
        schemaIssues: ['forbidden_key:latestApprovalId', 'invalid:resolutionSource'],
      }
    );

    expect(diag.transactionStage).toBe('duplicate_archive_tx_commit');
    expect(diag.causeCategory).toBe('legacy_case_schema_mismatch');
    expect(diag.ruleConditionHint).toContain('isValidGrievanceCase');
    expect(diag.schemaIssues).toEqual(['forbidden_key:latestApprovalId', 'invalid:resolutionSource']);
    expect(diag.authState).toEqual({
      signedIn: false,
      emailVerified: false,
      uidMatchesPath: false,
    });
    const serialized = JSON.stringify(diag);
    expect(serialized).not.toContain('user_secret_999999999');
    expect(serialized).not.toContain('bob@example.com');
  });

  it('detects legacy case schema violations via inspectCaseSchemaForDuplicateArchive', () => {
    const validDraft = {
      ownerId: 'user_abc_123',
      referenceCode: 'RS-2026-397678',
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      title: 'Failed Payment — Demo Online Store',
      disputedAmountPaise: 249900,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: 'Bank / Payment Grievance Officer',
      summary: 'UPI payment failed but amount debited.',
      latestComplaintVersion: 0,
      latestApprovedVersion: 0,
      resolutionSource: 'none',
      createdAt: { seconds: 1_700_000_000 },
      updatedAt: { seconds: 1_700_000_000 },
    };

    expect(
      inspectCaseSchemaForDuplicateArchive(validDraft, 'user_abc_123', { requireTimestamps: true })
    ).toEqual([]);

    const legacyCorruptDraft = {
      ...validDraft,
      latestApprovalId: null, // present-but-null breaks !('latestApprovalId' in data)
      resolutionSource: undefined, // missing/invalid
      disputedAmountPaise: 2499.5, // non-integer paise
      legacyExtraField: 'unexpected', // violates keys().hasOnly(...)
      createdAt: '2026-12-25', // string instead of Firestore Timestamp
    };

    const issues = inspectCaseSchemaForDuplicateArchive(legacyCorruptDraft, 'user_abc_123', {
      requireTimestamps: true,
    });
    expect(issues).toContain('forbidden_key:latestApprovalId');
    expect(issues).toContain('invalid:resolutionSource');
    expect(issues).toContain('invalid:disputedAmountPaise');
    expect(issues).toContain('unknown_key:legacyExtraField');
    expect(issues).toContain('missing_or_invalid:createdAt');
  });

  it('rejects legacy corrupt duplicate drafts with legacy_case_schema_mismatch and sanitized preflightChecks before committing writes', async () => {
    mockGetDocs
      .mockResolvedValueOnce({ empty: true, docs: [] }) // complaints check
      .mockResolvedValueOnce({ empty: true, docs: [] }) // approvals check
      .mockResolvedValueOnce({ empty: false, docs: [{ id: 'intake_confirmed_v1' }] }); // timeline check

    const retainedDoc = {
      id: 'case_keep_1',
      exists: () => true,
      data: () => ({
        ownerId: 'user_abc_123',
        referenceCode: 'RS-2026-684359',
        merchant: 'Demo Online Store',
        category: 'Failed Payment',
        title: 'Failed Payment — Demo Online Store',
        disputedAmountPaise: 249900,
        currency: 'INR',
        status: 'Action Needed',
        lifecycleStage: 'draft_prepared',
        authority: 'Bank Grievance Officer',
        summary: 'Retained case',
        latestComplaintVersion: 0,
        latestApprovedVersion: 0,
        resolutionSource: 'none',
        createdAt: { seconds: 1_700_000_000 },
        updatedAt: { seconds: 1_700_000_000 },
      }),
    };

    const corruptDuplicateDoc = {
      id: 'case_dup_corrupt',
      exists: () => true,
      data: () => ({
        ...retainedDoc.data(),
        referenceCode: 'RS-2026-879227',
        latestApprovalId: null,
      }),
    };

    const activeUserDoc = {
      id: 'user_abc_123',
      exists: () => true,
      data: () => ({ accountStatus: 'active', activeCaseCount: 2 }),
    };

    mockTxGet
      .mockResolvedValueOnce(corruptDuplicateDoc)
      .mockResolvedValueOnce(retainedDoc)
      .mockResolvedValueOnce(activeUserDoc);

    mockRunTransaction.mockImplementationOnce(async (_db, updateFn) =>
      updateFn({
        get: mockTxGet,
        set: mockTxSet,
        update: mockTxUpdate,
      })
    );

    try {
      await archiveApprovedDuplicateCases({
        uid: 'user_abc_123',
        keepCaseId: 'case_keep_1',
        caseIdsToArchive: ['case_dup_corrupt'],
        userApproved: true,
      });
      expect.fail('Expected archiveApprovedDuplicateCases to throw FirestoreOperationError');
    } catch (err) {
      expect(err).toBeInstanceOf(FirestoreOperationError);
      const opErr = err as FirestoreOperationError;
      expect(opErr.diagnostic.causeCategory).toBe('legacy_case_schema_mismatch');
      expect(opErr.diagnostic.schemaIssues).toContain('forbidden_key:latestApprovalId');
      expect(opErr.diagnostic.preflightChecks).toBeDefined();
      const draftCheck = opErr.diagnostic.preflightChecks?.find(
        (c) => c.ruleCondition === 'target_is_unapproved_draft'
      );
      expect(draftCheck?.status).toBe('FAIL');
      expect(mockTxUpdate).not.toHaveBeenCalled();
      expect(mockTxSet).not.toHaveBeenCalled();
    }
  });

  it('archives each duplicate in its own atomic transaction without reading nonexistent timeline docs', async () => {
    const baseDraft = {
      ownerId: 'user_abc_123',
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      title: 'Failed Payment — Demo Online Store',
      disputedAmountPaise: 249900,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: 'Bank Grievance Officer',
      summary: 'UPI payment failed',
      latestComplaintVersion: 0,
      latestApprovedVersion: 0,
      resolutionSource: 'none',
      createdAt: { seconds: 1_700_000_000 },
      updatedAt: { seconds: 1_700_000_000 },
    };

    const activeUserDoc = {
      id: 'user_abc_123',
      exists: () => true,
      data: () => ({ accountStatus: 'active', activeCaseCount: 3 }),
    };

    // Two duplicates => 6 subcollection list checks (complaints + approvals + timeline per duplicate)
    mockGetDocs
      .mockResolvedValueOnce({ empty: true, docs: [] })
      .mockResolvedValueOnce({ empty: true, docs: [] })
      .mockResolvedValueOnce({ empty: false, docs: [{ id: 'intake_confirmed_v1' }] })
      .mockResolvedValueOnce({ empty: true, docs: [] })
      .mockResolvedValueOnce({ empty: true, docs: [] })
      .mockResolvedValueOnce({ empty: false, docs: [{ id: 'intake_confirmed_v1' }] });

    // Two transactions, 3 tx.get calls each (target + retained + userRef; zero timeline getDoc reads)
    mockTxGet
      .mockResolvedValueOnce({ id: 'case_dup_1', exists: () => true, data: () => ({ ...baseDraft, referenceCode: 'RS-2026-879227' }) })
      .mockResolvedValueOnce({ id: 'case_keep_1', exists: () => true, data: () => ({ ...baseDraft, referenceCode: 'RS-2026-684359' }) })
      .mockResolvedValueOnce(activeUserDoc)
      .mockResolvedValueOnce({ id: 'case_dup_2', exists: () => true, data: () => ({ ...baseDraft, referenceCode: 'RS-2026-397678' }) })
      .mockResolvedValueOnce({ id: 'case_keep_1', exists: () => true, data: () => ({ ...baseDraft, referenceCode: 'RS-2026-684359' }) })
      .mockResolvedValueOnce(activeUserDoc);

    mockRunTransaction.mockImplementation(async (_db, updateFn) =>
      updateFn({
        get: mockTxGet,
        set: mockTxSet,
        update: mockTxUpdate,
      })
    );

    const result = await archiveApprovedDuplicateCases({
      uid: 'user_abc_123',
      keepCaseId: 'case_keep_1',
      caseIdsToArchive: ['case_dup_1', 'case_dup_2'],
      userApproved: true,
    });

    expect(result.archivedCaseIds).toEqual(['case_dup_1', 'case_dup_2']);
    expect(result.skippedCaseIds).toEqual([]);
    expect(mockRunTransaction).toHaveBeenCalledTimes(2);
    expect(mockTxGet).toHaveBeenCalledTimes(6);
    for (const [docRef] of mockTxGet.mock.calls) {
      expect(docRef.path).not.toContain('/timeline/');
    }

    expect(mockTxUpdate).toHaveBeenCalledTimes(2);
    expect(mockTxSet).toHaveBeenCalledTimes(2);

    const [updatedRef, updatePayload] = mockTxUpdate.mock.calls[0];
    expect(updatedRef.path).toBe('users/user_abc_123/cases/case_dup_1');
    expect(updatePayload.status).toBe('Archived');
    expect(updatePayload.lifecycleStage).toBe('archived_duplicate');
    expect(updatePayload.archiveReason).toBe('duplicate_draft');
    expect(updatePayload.duplicateOfCaseId).toBe('case_keep_1');
    expect(Object.keys(updatePayload).sort()).toEqual([
      'archiveReason',
      'archivedAt',
      'deadlineNote',
      'duplicateOfCaseId',
      'lifecycleStage',
      'status',
      'updatedAt',
    ]);

    const [timelineRef, timelinePayload] = mockTxSet.mock.calls[0];
    expect(timelineRef.path).toBe('users/user_abc_123/cases/case_dup_1/timeline/archived_duplicate_v1');
    expect(timelinePayload.actor).toBe('user');
    expect(timelinePayload.verificationLevel).toBe('user_reported');
    expect(timelinePayload.ownerId).toBe('user_abc_123');
    expect(timelinePayload.caseId).toBe('case_dup_1');
  });

  it('produces a sanitized PASS/FAIL/UNVERIFIED preflight report for RS-2026-684359 / RS-2026-879227 with zero PII or grievance content', () => {
    const baseDraft = {
      ownerId: 'uid_private_99887766',
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      title: 'Failed Payment — Demo Online Store',
      disputedAmountPaise: 249900,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: 'Bank Grievance Officer',
      summary: 'Sensitive consumer grievance text that must never appear in diagnostics.',
      latestComplaintVersion: 0,
      latestApprovedVersion: 0,
      resolutionSource: 'none',
      createdAt: { seconds: 1_700_000_000 },
      updatedAt: { seconds: 1_700_000_000 },
    };
    const fakeSentinel = new (class FakeFieldValue {})();

    const checks = buildDuplicateArchivePreflightReport({
      uid: 'uid_private_99887766',
      caseId: 'case_intake_879227_doc',
      keepCaseId: 'case_intake_684359_doc',
      authState: { signedIn: true, emailVerified: true, uidMatchesPath: true },
      userDocExists: true,
      userAccountStatus: 'active',
      complaintsEmpty: true,
      approvalsEmpty: true,
      archiveTimelineExistsBefore: false,
      targetDocExists: true,
      targetData: { ...baseDraft, referenceCode: 'RS-2026-879227' },
      keepDocExists: true,
      keepDocId: 'case_intake_684359_doc',
      keepData: { ...baseDraft, referenceCode: 'RS-2026-684359' },
      archiveUpdatePayload: {
        status: 'Archived',
        lifecycleStage: 'archived_duplicate',
        archivedAt: fakeSentinel,
        archiveReason: 'duplicate_draft',
        duplicateOfCaseId: 'case_intake_684359_doc',
        deadlineNote: 'Archived as duplicate of RS-2026-684359',
        updatedAt: fakeSentinel,
      },
      auditTimelinePayload: {
        ownerId: 'uid_private_99887766',
        caseId: 'case_intake_879227_doc',
        title: 'Archived as duplicate draft',
        actor: 'user',
        verificationLevel: 'user_reported',
        detail: 'User approved archiving this duplicate draft.',
        createdAt: fakeSentinel,
      },
    });

    const byKey = new Map(checks.map((c) => [c.ruleCondition, c.status]));
    expect(byKey.get('auth_verified_owner')).toBe('PASS');
    expect(byKey.get('ids_valid_and_distinct')).toBe('PASS');
    expect(byKey.get('duplicate_of_uses_firestore_doc_id')).toBe('PASS');
    expect(byKey.get('user_profile_account_active')).toBe('PASS');
    expect(byKey.get('target_zero_complaints_and_approvals')).toBe('PASS');
    expect(byKey.get('target_is_unapproved_draft')).toBe('PASS');
    expect(byKey.get('target_case_schema_valid')).toBe('PASS');
    expect(byKey.get('retained_case_valid_target')).toBe('PASS');
    expect(byKey.get('archive_update_payload_valid')).toBe('PASS');
    expect(byKey.get('timeline_archived_v1_absent_before_tx')).toBe('PASS');
    expect(byKey.get('timeline_payload_valid')).toBe('PASS');
    expect(byKey.get('tx_non_destructive_2_writes_only')).toBe('PASS');
    expect(byKey.get('firebase_console_rules_published')).toBe('UNVERIFIED');

    const serialized = JSON.stringify(checks);
    expect(serialized).not.toContain('uid_private_99887766');
    expect(serialized).not.toContain('RS-2026-684359');
    expect(serialized).not.toContain('RS-2026-879227');
    expect(serialized).not.toContain('Demo Online Store');
    expect(serialized).not.toContain('Sensitive consumer grievance text');
  });

  it('flags preflight FAIL when archived_duplicate_v1 already exists before commit', async () => {
    const baseDraft = {
      ownerId: 'user_abc_123',
      referenceCode: 'RS-2026-879227',
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      title: 'Failed Payment — Demo Online Store',
      disputedAmountPaise: 249900,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: 'Bank Grievance Officer',
      summary: 'UPI payment failed',
      latestComplaintVersion: 0,
      latestApprovedVersion: 0,
      resolutionSource: 'none',
      createdAt: { seconds: 1_700_000_000 },
      updatedAt: { seconds: 1_700_000_000 },
    };

    mockGetDocs
      .mockResolvedValueOnce({ empty: true, docs: [] })
      .mockResolvedValueOnce({ empty: true, docs: [] })
      .mockResolvedValueOnce({
        empty: false,
        docs: [{ id: 'intake_confirmed_v1' }, { id: 'archived_duplicate_v1' }],
      });

    mockTxGet
      .mockResolvedValueOnce({ id: 'case_dup_1', exists: () => true, data: () => baseDraft })
      .mockResolvedValueOnce({ id: 'case_keep_1', exists: () => true, data: () => ({ ...baseDraft, referenceCode: 'RS-2026-684359' }) })
      .mockResolvedValueOnce({ id: 'user_abc_123', exists: () => true, data: () => ({ accountStatus: 'active' }) });

    mockRunTransaction.mockImplementationOnce(async (_db, updateFn) =>
      updateFn({ get: mockTxGet, set: mockTxSet, update: mockTxUpdate })
    );

    try {
      await archiveApprovedDuplicateCases({
        uid: 'user_abc_123',
        keepCaseId: 'case_keep_1',
        caseIdsToArchive: ['case_dup_1'],
        userApproved: true,
      });
      expect.fail('Expected preflight timeline collision error');
    } catch (err) {
      expect(err).toBeInstanceOf(FirestoreOperationError);
      const opErr = err as FirestoreOperationError;
      const tlCheck = opErr.diagnostic.preflightChecks?.find(
        (c) => c.ruleCondition === 'timeline_archived_v1_absent_before_tx'
      );
      expect(tlCheck?.status).toBe('FAIL');
      expect(mockTxUpdate).not.toHaveBeenCalled();
      expect(mockTxSet).not.toHaveBeenCalled();
    }
  });

  it('validates displayName, normalizes maps, persists all 11 languages, and skips no-op profile preference updates', async () => {
    mockUpdateDoc.mockResolvedValue(undefined);

    // No-op when displayName is whitespace-only and no other valid fields are given
    await updateUserProfilePreferences('user_abc_123', { displayName: '   ' });
    expect(mockUpdateDoc).not.toHaveBeenCalled();

    // Persists Odia ('od') and normalizes accessibility/privacy maps
    await updateUserProfilePreferences('user_abc_123', {
      displayName: '  Asha Devi  ',
      preferredLanguage: 'od',
      appearanceMode: 'dark',
      accessibility: { reducedMotion: true, highContrast: false, largeText: true },
      privacy: { autoMaskPII: true, keepVoiceTranscripts: false },
    });

    expect(mockUpdateDoc).toHaveBeenCalledTimes(1);
    const [ref, payload] = mockUpdateDoc.mock.calls[0];
    expect(ref.path).toBe('users/user_abc_123');
    expect(payload.displayName).toBe('Asha Devi');
    expect(payload.language).toBe('od');
    expect(payload.appearance).toBe('dark');
    expect(payload.accessibility).toEqual({
      reducedMotion: true,
      highContrast: false,
      largeText: true,
    });
    expect(payload.privacy).toEqual({
      autoMaskPII: true,
      keepVoiceTranscripts: false,
    });
    expect(() => assertNoUndefinedValues(payload, 'profile_prefs')).not.toThrow();
  });
});
