/**
 * Phase 3A Final Security, Privacy & Duplicate Management Regression Suite
 *
 * Covers all persistence, safe duplicate archival, and browser privacy requirements:
 *  1. Repeated save of the same intake -> returns existing case (zero duplicate writes)
 *  2. Concurrent save requests -> atomic transaction prevents duplicate writes & double counter increment
 *  3. Same-session refresh & mid-save recovery via sessionStorage -> opaque saved_receipt after save, zero localStorage writes
 *  4. Successful database write followed by retrieval failure -> preserves committed case & stays idempotent on retry
 *  5. Separate legitimate transactions with identical amounts/merchants -> flags potential duplicate warning without auto-merging
 *  6. Cross-user isolation -> sessionStorage, case listings, and duplicate archival strictly isolated per UID
 *  7. Safe non-destructive duplicate archival -> explicit approval, evidence & timeline preservation, activeCaseCount integrity, accurate dashboard totals
 *  8. Archive security guards -> blocks self-references, missing/cross-user retained targets, sequential & concurrent archive cycles, approved/resolved/complaint-bearing cases
 *  9. Repeated & concurrent archival idempotency -> returns alreadyArchivedCaseIds with zero duplicate writes
 * 10. Browser privacy hardening -> purges legacy localStorage, omits conversation history, redacts credentials/financial IDs/data-URIs, clears on logout & account switching
 * 11. Voice transcript privacy -> enforces privacy.keepVoiceTranscripts === false across sessionStorage, immediate scrubbing, and persisted Firestore summary/timeline
 *
 * NOTE: Firestore repository calls in this unit suite use an in-memory transactional mock
 * (not the live Firestore Emulator, because Java is unavailable in the container runtime).
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GrievanceCase } from '@/src/data/syntheticDemoData';
import {
  computeDashboardCaseMetrics,
  detectPotentialDuplicatesForIntake,
  findDuplicateCaseGroups,
  isCaseArchivableDuplicateDraft,
  isCaseArchived,
} from '@/src/lib/duplicateDetection';
import {
  INTAKE_SESSION_STORAGE_PREFIX,
  LEGACY_INTAKE_LOCAL_STORAGE_PREFIX,
  clearAllPersistedIntakeSessions,
  clearPersistedIntakeSession,
  generateIntakeSessionId,
  getIntakeSessionStorageKey,
  loadPersistedIntakeSession,
  purgeLegacyLocalStorageIntakeSessions,
  redactSensitiveBrowserStorageText,
  savePersistedIntakeSession,
  scrubVoiceTranscriptsFromSessionStorage,
} from '@/src/lib/intakeSessionStorage';
import {
  applyUserConfirmedFact,
  createInitialIntakeRecord,
  finalizeUserConfirmation,
} from '@/src/types/grievanceIntake';

// ---------------------------------------------------------------------------
// In-Memory Transactional Mock Firestore Store for Repository Tests
// ---------------------------------------------------------------------------
interface MemStore {
  docs: Map<string, Record<string, unknown>>;
  writeCount: number;
  deleteCount: number;
  batchCommits: number;
  failListCases: boolean;
}

const memStore: MemStore = {
  docs: new Map(),
  writeCount: 0,
  deleteCount: 0,
  batchCommits: 0,
  failListCases: false,
};

function createMemoryStorage(): Storage {
  const map = new Map<string, string>();
  return {
    get length() {
      return map.size;
    },
    clear: () => map.clear(),
    getItem: (key: string) => (map.has(key) ? map.get(key)! : null),
    key: (index: number) => Array.from(map.keys())[index] ?? null,
    removeItem: (key: string) => {
      map.delete(key);
    },
    setItem: (key: string, value: string) => {
      map.set(key, String(value));
    },
  };
}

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
    toMillis() {
      return this.d.getTime();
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

  // Serialized async mutex simulating Firestore atomic transaction isolation on contested docs
  let txChain = Promise.resolve();

  function applyFieldUpdates(
    existing: Record<string, unknown>,
    updates: Record<string, unknown>
  ): Record<string, unknown> {
    const next = { ...existing };
    for (const [k, v] of Object.entries(updates)) {
      if (v instanceof MockFieldValue) {
        if (v.kind === 'increment') {
          next[k] = Number(next[k] || 0) + (v.arg ?? 0);
        } else if (v.kind === 'serverTimestamp') {
          next[k] = MockTimestamp.fromDate(new Date());
        }
      } else {
        next[k] = v;
      }
    }
    return next;
  }

  return {
    Timestamp: MockTimestamp,
    collection: vi.fn((_db, ...segments: string[]) => ({
      path: segments.join('/'),
    })),
    doc: vi.fn((_db, ...segments: string[]) => ({
      path: segments.join('/'),
      id: segments[segments.length - 1],
    })),
    query: vi.fn((colRef: { path: string }, ...constraints: unknown[]) => ({
      path: colRef.path,
      constraints,
    })),
    where: vi.fn((field: string, op: string, value: unknown) => ({
      type: 'where',
      field,
      op,
      value,
    })),
    orderBy: vi.fn((field: string, direction = 'asc') => ({
      type: 'orderBy',
      field,
      direction,
    })),
    startAfter: vi.fn((cursorDoc: { id: string }) => ({
      type: 'startAfter',
      cursorId: cursorDoc?.id,
    })),
    limit: vi.fn((n: number) => ({ type: 'limit', n })),
    serverTimestamp: () => new MockFieldValue('serverTimestamp'),
    increment: (n: number) => new MockFieldValue('increment', n),
    getDoc: vi.fn(async (ref: { path: string; id: string }) => {
      const data = memStore.docs.get(ref.path);
      return {
        id: ref.id,
        ref,
        exists: () => data !== undefined,
        data: () => (data ? { ...data } : undefined),
      };
    }),
    getDocFromServer: vi.fn(async (ref: { path: string; id: string }) => {
      const data = memStore.docs.get(ref.path);
      return {
        id: ref.id,
        ref,
        exists: () => data !== undefined,
        data: () => (data ? { ...data } : undefined),
      };
    }),
    setDoc: vi.fn(async (ref: { path: string }, data: Record<string, unknown>) => {
      memStore.docs.set(ref.path, applyFieldUpdates({}, data));
      memStore.writeCount += 1;
    }),
    getDocs: vi.fn(
      async (q: {
        path: string;
        constraints?: Array<{
          type: string;
          field?: string;
          value?: unknown;
          direction?: string;
          cursorId?: string;
          n?: number;
        }>;
      }) => {
        if (memStore.failListCases && q.path.endsWith('/cases')) {
          throw Object.assign(new Error('Simulated network failure while listing cases'), {
            code: 'unavailable',
          });
        }
        const prefix = `${q.path}/`;
        const ownerConstraint = q.constraints?.find((c) => c.type === 'where' && c.field === 'ownerId');
        const orderConstraint = q.constraints?.find((c) => c.type === 'orderBy');
        const startAfterConstraint = q.constraints?.find((c) => c.type === 'startAfter');
        const limitConstraint = q.constraints?.find((c) => c.type === 'limit');

        let docs: Array<{ id: string; ref: { path: string; id: string }; data: () => Record<string, unknown> }> = [];
        for (const [fullPath, data] of memStore.docs.entries()) {
          if (!fullPath.startsWith(prefix)) continue;
          const rest = fullPath.slice(prefix.length);
          if (rest.includes('/')) continue; // direct children only
          if (ownerConstraint && data.ownerId !== ownerConstraint.value) continue;
          docs.push({
            id: rest,
            ref: { path: fullPath, id: rest },
            data: () => ({ ...data }),
          });
        }

        if (orderConstraint?.field) {
          const field = orderConstraint.field;
          const dir = orderConstraint.direction === 'desc' ? -1 : 1;
          docs = docs.sort((a, b) => {
            const va = a.data()[field];
            const vb = b.data()[field];
            const na = va instanceof MockTimestamp ? va.toMillis() : Number(va || 0);
            const nb = vb instanceof MockTimestamp ? vb.toMillis() : Number(vb || 0);
            return (na - nb) * dir;
          });
        }

        if (startAfterConstraint?.cursorId) {
          const idx = docs.findIndex((d) => d.id === startAfterConstraint.cursorId);
          docs = idx >= 0 ? docs.slice(idx + 1) : [];
        }

        if (typeof limitConstraint?.n === 'number') {
          docs = docs.slice(0, limitConstraint.n);
        }

        return { docs, empty: docs.length === 0 };
      }
    ),
    addDoc: vi.fn(),
    updateDoc: vi.fn(),
    deleteDoc: vi.fn(async (ref: { path: string }) => {
      memStore.docs.delete(ref.path);
      memStore.deleteCount += 1;
    }),
    runTransaction: vi.fn(async (_db: unknown, updateFn: (tx: unknown) => Promise<unknown>) => {
      const run = txChain.then(async () => {
        const pendingOps: Array<() => void> = [];
        const tx = {
          get: async (ref: { path: string; id: string }) => {
            await Promise.resolve();
            const data = memStore.docs.get(ref.path);
            return {
              id: ref.id,
              ref,
              exists: () => data !== undefined,
              data: () => (data ? { ...data } : undefined),
            };
          },
          set: (ref: { path: string }, data: Record<string, unknown>) => {
            pendingOps.push(() => {
              memStore.docs.set(ref.path, applyFieldUpdates({}, data));
              memStore.writeCount += 1;
            });
          },
          update: (ref: { path: string }, updates: Record<string, unknown>) => {
            pendingOps.push(() => {
              const cur = memStore.docs.get(ref.path) ?? {};
              memStore.docs.set(ref.path, applyFieldUpdates(cur, updates));
              memStore.writeCount += 1;
            });
          },
        };
        const result = await updateFn(tx);
        for (const op of pendingOps) op();
        return result;
      });
      txChain = run.then(
        () => undefined,
        () => undefined
      );
      return run;
    }),
    writeBatch: vi.fn(() => {
      const ops: Array<() => void> = [];
      return {
        set: (ref: { path: string }, data: Record<string, unknown>) => {
          ops.push(() => {
            memStore.docs.set(ref.path, applyFieldUpdates({}, data));
            memStore.writeCount += 1;
          });
        },
        update: (ref: { path: string }, updates: Record<string, unknown>) => {
          ops.push(() => {
            const cur = memStore.docs.get(ref.path) ?? {};
            memStore.docs.set(ref.path, applyFieldUpdates(cur, updates));
            memStore.writeCount += 1;
          });
        },
        delete: (ref: { path: string }) => {
          ops.push(() => {
            memStore.docs.delete(ref.path);
            memStore.deleteCount += 1;
          });
        },
        commit: async () => {
          for (const op of ops) op();
          memStore.batchCommits += 1;
        },
      };
    }),
  };
});

import {
  FirestoreOperationError,
  archiveApprovedDuplicateCases,
  createConfirmedIntakeCase,
  listUserCases,
} from '@/src/services/firestoreRepository';

function makeSyntheticDuplicateCase(
  overrides: Partial<GrievanceCase> & { id: string; referenceCode: string }
): GrievanceCase {
  return {
    id: overrides.id,
    referenceCode: overrides.referenceCode,
    merchant: overrides.merchant ?? 'Demo Online Store',
    category: overrides.category ?? 'Failed Payment',
    title: overrides.title ?? 'Failed Payment — Demo Online Store (₹2,499)',
    disputedAmount: overrides.disputedAmount ?? 2499,
    disputedAmountPaise: overrides.disputedAmountPaise ?? 249900,
    status: overrides.status ?? 'Action Needed',
    lifecycleStage: overrides.lifecycleStage ?? 'draft_prepared',
    latestComplaintVersion: overrides.latestComplaintVersion ?? 0,
    latestApprovedVersion: overrides.latestApprovedVersion ?? 0,
    latestApprovalId: overrides.latestApprovalId ?? null,
    archivedAt: overrides.archivedAt ?? null,
    archiveReason: overrides.archiveReason ?? null,
    duplicateOfCaseId: overrides.duplicateOfCaseId ?? null,
    createdAt: overrides.createdAt ?? '25 Dec 2026',
    updatedAt: overrides.updatedAt ?? '25 Dec 2026',
    nextDeadline: overrides.nextDeadline ?? 'Intake confirmed · Ready for next steps',
    summary:
      overrides.summary ??
      'Category: Failed Payment\nMerchant / Provider: Demo Online Store\nAmount: ₹2,499',
    authority: overrides.authority ?? 'Bank / UPI Payment Service Provider & RBI CMS',
    evidence: overrides.evidence ?? [],
    timeline: overrides.timeline ?? [
      {
        id: 'intake_confirmed_v1',
        date: '25 Dec 2026',
        title: 'Grievance intake confirmed by user',
        actor: 'You',
        rawActor: 'user',
        verificationLevel: 'user_reported',
        detail: 'Confirmed Failed Payment details for Demo Online Store (₹2,499).',
      },
    ],
    structuredIntake: overrides.structuredIntake ?? {
      schemaVersion: '1.0.0',
      category: overrides.category ?? 'Failed Payment',
      subcategory: null,
      preferredLanguage: 'en',
      originalDescription: 'Paid INR 2499 to Demo Online Store via UPI and it failed.',
      translatedDescription: null,
      merchant: overrides.merchant ?? 'Demo Online Store',
      transactionReference: null,
      amountPaise: overrides.disputedAmountPaise ?? 249900,
      expectedAmountPaise: null,
      currency: 'INR',
      relevantDates: {
        transactionDate: '2026-12-24',
        refundRequestDate: null,
        purchaseDate: null,
        billingPeriod: null,
        promisedTimeline: null,
      },
      confirmedFacts: {},
      missingInformation: [],
      previousResolutionAttempts: null,
      desiredOutcome: null,
      confirmedAt: '2026-12-25T10:00:00.000Z',
    },
    isSyntheticDemo: false,
  };
}

function seedActiveUser(uid: string, activeCaseCount = 0) {
  memStore.docs.set(`users/${uid}`, {
    uid,
    displayName: 'Test Consumer',
    email: `${uid}@example.com`,
    accountStatus: 'active',
    activeCaseCount,
    language: 'en',
    appearance: 'light',
  });
}

describe('Phase 3A Final Security, Privacy & Duplicate Management Suite', () => {
  beforeEach(() => {
    memStore.docs.clear();
    memStore.writeCount = 0;
    memStore.deleteCount = 0;
    memStore.batchCommits = 0;
    memStore.failListCases = false;
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  // -------------------------------------------------------------------------
  // 1. Repeated save of the same intake
  // -------------------------------------------------------------------------
  it('1. Repeated save of the same confirmed intake returns the existing case with zero duplicate writes', async () => {
    const uid = 'user_alpha';
    seedActiveUser(uid, 0);

    let record = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Payment of INR 2499 to Demo Online Store failed.',
      idempotencyKey: 'intake_fixed_key_0001',
    });
    record = applyUserConfirmedFact(record, 'merchant', 'Demo Online Store');
    record = applyUserConfirmedFact(record, 'amountPaise', 249900);
    record = finalizeUserConfirmation(record);

    const first = await createConfirmedIntakeCase({ uid, record });
    expect(first.alreadyExisted).toBe(false);
    expect(first.caseId).toBe('case_intake_fixed_key_0001');
    const writesAfterFirst = memStore.writeCount;
    expect(writesAfterFirst).toBe(3); // case + user counter + timeline
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);

    const second = await createConfirmedIntakeCase({ uid, record });
    const third = await createConfirmedIntakeCase({ uid, record });

    expect(second.alreadyExisted).toBe(true);
    expect(second.caseId).toBe(first.caseId);
    expect(second.referenceCode).toBe(first.referenceCode);
    expect(third.alreadyExisted).toBe(true);
    expect(third.caseId).toBe(first.caseId);
    expect(third.referenceCode).toBe(first.referenceCode);

    expect(memStore.writeCount).toBe(writesAfterFirst);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);

    const listed = await listUserCases(uid, 50);
    expect(listed).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // 2. Concurrent save requests
  // -------------------------------------------------------------------------
  it('2. Concurrent save requests for the same intake create strictly one case and one counter increment', async () => {
    const uid = 'user_concurrent';
    seedActiveUser(uid, 0);

    let record = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Double click concurrent save test',
      idempotencyKey: 'intake_concurrent_key_99',
    });
    record = applyUserConfirmedFact(record, 'merchant', 'Demo Online Store');
    record = applyUserConfirmedFact(record, 'amountPaise', 249900);
    record = finalizeUserConfirmation(record);

    const results = await Promise.all([
      createConfirmedIntakeCase({ uid, record }),
      createConfirmedIntakeCase({ uid, record }),
      createConfirmedIntakeCase({ uid, record }),
    ]);

    expect(results.filter((r) => !r.alreadyExisted)).toHaveLength(1);
    expect(results.filter((r) => r.alreadyExisted)).toHaveLength(2);
    expect(new Set(results.map((r) => r.caseId)).size).toBe(1);
    expect(new Set(results.map((r) => r.referenceCode)).size).toBe(1);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);

    const listed = await listUserCases(uid, 50);
    expect(listed).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // 3. Same-session refresh recovery & post-save receipt minimization (sessionStorage ONLY)
  // -------------------------------------------------------------------------
  it('3. Uses sessionStorage only, preserves same-session refresh/retry idempotency, and shrinks to an opaque receipt after SAVED', () => {
    const sessionStore = createMemoryStorage();
    const localStore = createMemoryStorage();
    const uid = 'user_refresh';
    const sessionId = generateIntakeSessionId();

    let record = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Payment debited at Demo Online Store for INR 2499',
      idempotencyKey: 'intake_refresh_stable_01',
    });
    record = applyUserConfirmedFact(record, 'merchant', 'Demo Online Store');
    record = applyUserConfirmedFact(record, 'amountPaise', 249900);

    // 3a. Mid-save ('SAVING' with savedResult = null)
    savePersistedIntakeSession(
      uid,
      false,
      {
        ownerUid: uid,
        sessionId,
        record: { ...record, intakeStatus: 'SAVING' },
        messages: [
          {
            id: 'm1',
            role: 'user',
            text: 'Private conversation turn that must NEVER be written to browser storage',
            language: 'en',
            timestamp: new Date().toISOString(),
          },
        ],
        activeQuestionField: null,
        savedResult: null,
        updatedAt: new Date().toISOString(),
      },
      { storage: sessionStore, localStorage: localStore }
    );

    // Zero writes to localStorage!
    expect(localStore.length).toBe(0);

    // Raw sessionStorage entry must NEVER contain conversation messages
    const rawDraft = sessionStore.getItem(getIntakeSessionStorageKey(uid, false))!;
    expect(rawDraft).not.toContain('Private conversation turn');
    expect(rawDraft).not.toContain('"messages"');

    const restoredMidSave = loadPersistedIntakeSession(uid, false, sessionStore, localStore);
    expect(restoredMidSave).not.toBeNull();
    expect(restoredMidSave!.sessionId).toBe(sessionId);
    expect(restoredMidSave!.record.idempotencyKey).toBe('intake_refresh_stable_01');
    expect(restoredMidSave!.record.caseId).toBe('case_intake_refresh_stable_01');
    expect(restoredMidSave!.record.intakeStatus).toBe('CONFIRMED');
    expect(restoredMidSave!.messages).toEqual([]);

    // 3b. After successful save ('SAVED') -> shrinks to opaque saved_receipt ONLY
    savePersistedIntakeSession(
      uid,
      false,
      {
        ownerUid: uid,
        sessionId,
        record: { ...record, intakeStatus: 'SAVED' },
        messages: [],
        activeQuestionField: null,
        savedResult: {
          caseId: 'case_intake_refresh_stable_01',
          referenceCode: 'RS-2026-397678',
          outcome: 'saved',
          savedAt: new Date().toISOString(),
        },
        updatedAt: new Date().toISOString(),
      },
      { storage: sessionStore, localStorage: localStore }
    );

    const rawReceipt = sessionStore.getItem(getIntakeSessionStorageKey(uid, false))!;
    const parsedReceipt = JSON.parse(rawReceipt);
    expect(parsedReceipt.mode).toBe('saved_receipt');
    // Zero grievance text, merchant name, or amount persisted after save
    expect(rawReceipt).not.toContain('Demo Online Store');
    expect(rawReceipt).not.toContain('Payment debited');
    expect(rawReceipt).not.toContain('249900');

    const restoredAfterSave = loadPersistedIntakeSession(uid, false, sessionStore, localStore);
    expect(restoredAfterSave).not.toBeNull();
    expect(restoredAfterSave!.record.intakeStatus).toBe('SAVED');
    expect(restoredAfterSave!.record.caseId).toBe('case_intake_refresh_stable_01');
    expect(restoredAfterSave!.record.idempotencyKey).toBe('intake_refresh_stable_01');
    expect(restoredAfterSave!.savedResult?.referenceCode).toBe('RS-2026-397678');

    clearPersistedIntakeSession(uid, false, sessionStore, localStore);
    expect(loadPersistedIntakeSession(uid, false, sessionStore, localStore)).toBeNull();
  });

  // -------------------------------------------------------------------------
  // 4. Successful database write followed by retrieval failure
  // -------------------------------------------------------------------------
  it('4. Successful Firestore write followed by listUserCases failure preserves the committed case and stays idempotent on retry', async () => {
    const uid = 'user_refresh_fail';
    seedActiveUser(uid, 0);

    let record = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'INR 2499 failed payment',
      idempotencyKey: 'intake_write_ok_list_fail',
    });
    record = applyUserConfirmedFact(record, 'merchant', 'Demo Online Store');
    record = applyUserConfirmedFact(record, 'amountPaise', 249900);
    record = finalizeUserConfirmation(record);

    const saved = await createConfirmedIntakeCase({ uid, record });
    expect(saved.alreadyExisted).toBe(false);
    expect(memStore.docs.has(`users/${uid}/cases/${saved.caseId}`)).toBe(true);

    memStore.failListCases = true;
    await expect(listUserCases(uid, 50)).rejects.toBeInstanceOf(FirestoreOperationError);

    const retrySave = await createConfirmedIntakeCase({ uid, record });
    expect(retrySave.alreadyExisted).toBe(true);
    expect(retrySave.caseId).toBe(saved.caseId);
    expect(retrySave.referenceCode).toBe(saved.referenceCode);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);

    memStore.failListCases = false;
    const casesAfterRecovery = await listUserCases(uid, 50);
    expect(casesAfterRecovery).toHaveLength(1);
    expect(casesAfterRecovery[0].id).toBe(saved.caseId);
  });

  // -------------------------------------------------------------------------
  // 5. Separate legitimate transactions with identical amounts
  // -------------------------------------------------------------------------
  it('5. Detects potential duplicates without auto-merging, ignores archived duplicates, and allows separate legitimate transactions', () => {
    const existingCase = makeSyntheticDuplicateCase({
      id: 'case_existing_1',
      referenceCode: 'RS-2026-397678',
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      disputedAmount: 2499,
      disputedAmountPaise: 249900,
    });
    existingCase.structuredIntake!.transactionReference = 'UTR11112222';
    existingCase.structuredIntake!.relevantDates.transactionDate = '2026-12-24';

    const archivedCase = makeSyntheticDuplicateCase({
      id: 'case_archived_old',
      referenceCode: 'RS-2026-000001',
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      archivedAt: '25 Dec 2026',
      archiveReason: 'duplicate_draft',
      duplicateOfCaseId: 'case_existing_1',
    });
    expect(isCaseArchived(archivedCase)).toBe(true);
    expect(isCaseArchivableDuplicateDraft(archivedCase)).toBe(false);

    let matchingDetailsIntake = createInitialIntakeRecord({
      ownerUid: 'user_sep',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      idempotencyKey: 'intake_separate_same_day',
    });
    matchingDetailsIntake = applyUserConfirmedFact(matchingDetailsIntake, 'merchant', 'Demo Online Store');
    matchingDetailsIntake = applyUserConfirmedFact(matchingDetailsIntake, 'amountPaise', 249900);
    matchingDetailsIntake = applyUserConfirmedFact(matchingDetailsIntake, 'transactionDate', '2026-12-24');

    // Archived cases are excluded from duplicate detection warnings
    const detailMatches = detectPotentialDuplicatesForIntake(matchingDetailsIntake, [
      existingCase,
      archivedCase,
    ]);
    expect(detailMatches).toHaveLength(1);
    expect(detailMatches[0].caseId).toBe('case_existing_1');

    const sameRefIntake = applyUserConfirmedFact(
      matchingDetailsIntake,
      'transactionReference',
      'utr-1111-2222'
    );
    expect(detectPotentialDuplicatesForIntake(sameRefIntake, [existingCase])[0].matchKind).toBe(
      'exact_reference'
    );

    const distinctRefIntake = applyUserConfirmedFact(
      matchingDetailsIntake,
      'transactionReference',
      'UTR99998888'
    );
    expect(detectPotentialDuplicatesForIntake(distinctRefIntake, [existingCase])).toHaveLength(0);

    const distinctDateIntake = applyUserConfirmedFact(
      matchingDetailsIntake,
      'transactionDate',
      '2026-12-25'
    );
    expect(detectPotentialDuplicatesForIntake(distinctDateIntake, [existingCase])).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // 6. Cross-user isolation
  // -------------------------------------------------------------------------
  it('6. Strictly isolates intake sessions, case listings, and duplicate archival across different users', async () => {
    const sessionStore = createMemoryStorage();
    const localStore = createMemoryStorage();
    const userA = 'user_alice_iso';
    const userB = 'user_bob_iso';
    seedActiveUser(userA, 0);
    seedActiveUser(userB, 0);

    let aliceRecord = createInitialIntakeRecord({
      ownerUid: userA,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Alice failed payment',
      idempotencyKey: 'intake_alice_private',
    });
    aliceRecord = applyUserConfirmedFact(aliceRecord, 'merchant', 'Demo Online Store');
    aliceRecord = applyUserConfirmedFact(aliceRecord, 'amountPaise', 249900);
    aliceRecord = finalizeUserConfirmation(aliceRecord);

    savePersistedIntakeSession(
      userA,
      false,
      {
        ownerUid: userA,
        sessionId: 'sess_alice_01',
        record: aliceRecord,
        messages: [],
        activeQuestionField: null,
        savedResult: null,
        updatedAt: new Date().toISOString(),
      },
      { storage: sessionStore, localStorage: localStore }
    );
    const aliceSaved = await createConfirmedIntakeCase({ uid: userA, record: aliceRecord });

    // Bob cannot read Alice's persisted intake session
    expect(loadPersistedIntakeSession(userB, false, sessionStore, localStore)).toBeNull();

    // Bob's case list contains zero of Alice's cases
    const bobCases = await listUserCases(userB, 50);
    expect(bobCases).toHaveLength(0);

    // Bob attempting archival targeting Alice's case cannot modify Alice's case
    const bobArchive = await archiveApprovedDuplicateCases({
      uid: userB,
      keepCaseId: 'case_bob_keep',
      caseIdsToArchive: [aliceSaved.caseId],
      userApproved: true,
    });
    expect(bobArchive.archivedCaseIds).toHaveLength(0);
    expect(memStore.docs.get(`users/${userA}/cases/${aliceSaved.caseId}`)?.status).toBe('Action Needed');

    // Cross-user retained target injection under Alice's path (spoofed ownerId on keepCase) is blocked
    memStore.docs.set(`users/${userA}/cases/case_spoofed_foreign_keep`, {
      ownerId: userB,
      referenceCode: 'RS-2026-777777',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
    });
    const crossUserKeepAttempt = await archiveApprovedDuplicateCases({
      uid: userA,
      keepCaseId: 'case_spoofed_foreign_keep',
      caseIdsToArchive: [aliceSaved.caseId],
      userApproved: true,
    });
    expect(crossUserKeepAttempt.archivedCaseIds).toHaveLength(0);
    expect(crossUserKeepAttempt.skippedCaseIds).toEqual([
      { caseId: aliceSaved.caseId, reason: 'cross_user_retained_case' },
    ]);
    expect(memStore.docs.get(`users/${userA}/cases/${aliceSaved.caseId}`)?.status).toBe('Action Needed');
  });

  // -------------------------------------------------------------------------
  // 7. Safe non-destructive duplicate archival, evidence/timeline preservation,
  //    activeCaseCount integrity, and dashboard calculations
  // -------------------------------------------------------------------------
  it('7. Non-destructively archives approved draft duplicates, preserves evidence & timeline, keeps activeCaseCount intact, and excludes archived items from active dashboard totals', async () => {
    const uid = 'user_archive_owner';
    seedActiveUser(uid, 0);

    const keys = ['dup_key_1', 'dup_key_2', 'dup_key_3'];
    const createdIds: string[] = [];
    for (const key of keys) {
      let r = createInitialIntakeRecord({
        ownerUid: uid,
        preferredLanguage: 'en',
        preselectedCategory: 'Failed Payment',
        initialDescription: 'Failed payment of INR 2499 at Demo Online Store',
        idempotencyKey: key,
      });
      r = applyUserConfirmedFact(r, 'merchant', 'Demo Online Store');
      r = applyUserConfirmedFact(r, 'amountPaise', 249900);
      r = applyUserConfirmedFact(r, 'transactionDate', '2026-12-24');
      r = finalizeUserConfirmation(r);
      const res = await createConfirmedIntakeCase({ uid, record: r });
      createdIds.push(res.caseId);
    }

    const reportedRefs = ['RS-2026-397678', 'RS-2026-879227', 'RS-2026-684359'];
    createdIds.forEach((id, idx) => {
      const docData = memStore.docs.get(`users/${uid}/cases/${id}`)!;
      docData.referenceCode = reportedRefs[idx];
    });

    // Attach an evidence document to the 2nd duplicate to prove evidence preservation
    const dupWithEvidenceId = createdIds[1];
    const evidenceDocPath = `users/${uid}/cases/${dupWithEvidenceId}/evidence/ev_receipt_01`;
    memStore.docs.set(evidenceDocPath, {
      ownerId: uid,
      caseId: dupWithEvidenceId,
      name: 'upi_receipt.pdf',
      fileType: 'pdf',
      mimeType: 'application/pdf',
      sizeBytes: 42000,
      processingStatus: 'pending',
      extractionSource: 'none',
      cloudSynced: false,
      referencedInApprovedComplaint: false,
    });

    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(3);

    const beforeCases = await listUserCases(uid, 50);
    const metricsBefore = computeDashboardCaseMetrics(beforeCases);
    expect(metricsBefore.activeCount).toBe(3);
    expect(metricsBefore.actionNeededCount).toBe(3);
    expect(metricsBefore.disputedTotalPaise).toBe(749700);
    expect(metricsBefore.archivedCount).toBe(0);
    expect(metricsBefore.visibleTotalCount).toBe(3);
    expect(metricsBefore.storedTotalCount).toBe(3);

    const groups = findDuplicateCaseGroups(beforeCases);
    expect(groups).toHaveLength(1);
    const keepCaseId = groups[0].recommendedKeepCaseId;
    const duplicateIdsToArchive = groups[0].cases
      .filter((c) => c.id !== keepCaseId)
      .map((c) => c.id);
    expect(duplicateIdsToArchive).toHaveLength(2);

    // 7a. Unauthorized / unapproved refusal
    await expect(
      archiveApprovedDuplicateCases({
        uid,
        keepCaseId,
        caseIdsToArchive: duplicateIdsToArchive,
        userApproved: false,
      })
    ).rejects.toThrow(/Explicit user approval is required/i);

    // 7b. Execute approved non-destructive archival (also test self-reference protection)
    const archiveResult = await archiveApprovedDuplicateCases({
      uid,
      keepCaseId,
      caseIdsToArchive: [keepCaseId, ...duplicateIdsToArchive],
      userApproved: true,
    });

    expect(archiveResult.archivedCaseIds).toEqual(duplicateIdsToArchive);
    expect(archiveResult.alreadyArchivedCaseIds).toEqual([]);
    expect(archiveResult.skippedCaseIds).toEqual([
      { caseId: keepCaseId, reason: 'self_reference_blocked' },
    ]);

    // ZERO documents deleted!
    expect(memStore.deleteCount).toBe(0);

    // Preserved case, archived cases, evidence, and BOTH timeline entries (original + audit) remain intact
    expect(memStore.docs.has(`users/${uid}/cases/${keepCaseId}`)).toBe(true);
    expect(memStore.docs.get(`users/${uid}/cases/${keepCaseId}`)?.status).toBe('Action Needed');
    expect(memStore.docs.has(evidenceDocPath)).toBe(true);

    for (const archivedId of duplicateIdsToArchive) {
      const archivedDoc = memStore.docs.get(`users/${uid}/cases/${archivedId}`)!;
      expect(archivedDoc).toBeDefined();
      expect(archivedDoc.status).toBe('Archived');
      expect(archivedDoc.lifecycleStage).toBe('archived_duplicate');
      expect(archivedDoc.archiveReason).toBe('duplicate_draft');
      expect(archivedDoc.duplicateOfCaseId).toBe(keepCaseId);
      expect(archivedDoc.archivedAt).toBeDefined();
      // Original intake timeline preserved + audit timeline added
      expect(memStore.docs.has(`users/${uid}/cases/${archivedId}/timeline/intake_confirmed_v1`)).toBe(true);
      expect(memStore.docs.has(`users/${uid}/cases/${archivedId}/timeline/archived_duplicate_v1`)).toBe(true);
    }

    // Stored-record activeCaseCount invariant MUST remain 3 (never decremented on archive)
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(3);

    // Dashboard metrics exclude archived duplicates from active amounts and open counts
    const afterCases = await listUserCases(uid, 50);
    expect(afterCases).toHaveLength(3); // All 3 stored records retrievable (1 active + 2 archived)

    const metricsAfter = computeDashboardCaseMetrics(afterCases);
    expect(metricsAfter.activeCount).toBe(1);
    expect(metricsAfter.actionNeededCount).toBe(1);
    expect(metricsAfter.resolvedCount).toBe(0);
    expect(metricsAfter.disputedTotalPaise).toBe(249900);
    expect(metricsAfter.disputedTotalRupees).toBe(2499);
    expect(metricsAfter.archivedCount).toBe(2);
    expect(metricsAfter.visibleTotalCount).toBe(1);
    expect(metricsAfter.storedTotalCount).toBe(3);

    // Zero active duplicate groups remain
    expect(findDuplicateCaseGroups(afterCases)).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // 8. Archive security guards: self-reference, invalid target, sequential & concurrent
  //    archive cycles, and approved/resolved/complaint-bearing case protection
  // -------------------------------------------------------------------------
  it('8. Blocks self-references, missing retained targets, sequential & concurrent archive cycles, and approved/resolved/complaint-bearing cases', async () => {
    const uid = 'user_cycle_guard';
    seedActiveUser(uid, 2);

    // Seed two eligible draft cases A and B
    const baseDraft = (id: string, refCode: string) => ({
      ownerId: uid,
      referenceCode: refCode,
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      title: 'Failed Payment — Demo Online Store',
      disputedAmountPaise: 249900,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: 'Bank / UPI',
      summary: 'Duplicate draft test',
      latestComplaintVersion: 0,
      latestApprovedVersion: 0,
      resolutionSource: 'none',
    });
    memStore.docs.set(`users/${uid}/cases/case_A`, baseDraft('case_A', 'RS-2026-100001'));
    memStore.docs.set(`users/${uid}/cases/case_B`, baseDraft('case_B', 'RS-2026-100002'));

    // 8a. Self-reference blocked
    const selfRef = await archiveApprovedDuplicateCases({
      uid,
      keepCaseId: 'case_A',
      caseIdsToArchive: ['case_A'],
      userApproved: true,
    });
    expect(selfRef.archivedCaseIds).toEqual([]);
    expect(selfRef.skippedCaseIds).toEqual([{ caseId: 'case_A', reason: 'self_reference_blocked' }]);

    // 8b. Missing/invalid retained target blocked
    const missingKeep = await archiveApprovedDuplicateCases({
      uid,
      keepCaseId: 'case_does_not_exist',
      caseIdsToArchive: ['case_A'],
      userApproved: true,
    });
    expect(missingKeep.archivedCaseIds).toEqual([]);
    expect(missingKeep.skippedCaseIds).toEqual([
      { caseId: 'case_A', reason: 'retained_case_not_found' },
    ]);

    // 8c. Concurrent mutual archival race: A -> B AND B -> A simultaneously
    // Atomic transactions guarantee strictly ONE archives and the other is blocked as a cycle!
    const [race1, race2] = await Promise.all([
      archiveApprovedDuplicateCases({
        uid,
        keepCaseId: 'case_B',
        caseIdsToArchive: ['case_A'],
        userApproved: true,
      }),
      archiveApprovedDuplicateCases({
        uid,
        keepCaseId: 'case_A',
        caseIdsToArchive: ['case_B'],
        userApproved: true,
      }),
    ]);

    const totalArchivedInRace = race1.archivedCaseIds.length + race2.archivedCaseIds.length;
    expect(totalArchivedInRace).toBe(1);
    const allRaceSkipped = [...race1.skippedCaseIds, ...race2.skippedCaseIds];
    expect(allRaceSkipped).toHaveLength(1);
    expect(allRaceSkipped[0].reason).toBe('retained_case_archived_or_cycle');

    // Verify no cycle exists in stored state
    const stateA = memStore.docs.get(`users/${uid}/cases/case_A`)!;
    const stateB = memStore.docs.get(`users/${uid}/cases/case_B`)!;
    expect(stateA.status === 'Archived' && stateB.status === 'Archived').toBe(false);

    // 8d. Sequential cycle attempt (pointing retained case to the already-archived case) is blocked
    const archivedOne = stateA.status === 'Archived' ? 'case_A' : 'case_B';
    const retainedOne = archivedOne === 'case_A' ? 'case_B' : 'case_A';
    const seqCycle = await archiveApprovedDuplicateCases({
      uid,
      keepCaseId: archivedOne,
      caseIdsToArchive: [retainedOne],
      userApproved: true,
    });
    expect(seqCycle.archivedCaseIds).toEqual([]);
    expect(seqCycle.skippedCaseIds).toEqual([
      { caseId: retainedOne, reason: 'retained_case_archived_or_cycle' },
    ]);

    // 8e. Approved, Resolved, and complaint-bearing cases cannot be archived via duplicate cleanup
    memStore.docs.set(`users/${uid}/cases/case_approved`, {
      ...baseDraft('case_approved', 'RS-2026-100003'),
      status: 'In Progress',
      lifecycleStage: 'user_approved',
      latestComplaintVersion: 1,
      latestApprovedVersion: 1,
      latestApprovalId: 'v1',
    });
    memStore.docs.set(`users/${uid}/cases/case_resolved`, {
      ...baseDraft('case_resolved', 'RS-2026-100004'),
      status: 'Resolved',
      lifecycleStage: 'user_confirmed_resolution',
      resolutionSource: 'user_confirmed',
    });
    memStore.docs.set(`users/${uid}/cases/case_with_complaint_doc`, baseDraft('case_with_complaint_doc', 'RS-2026-100005'));
    memStore.docs.set(`users/${uid}/cases/case_with_complaint_doc/complaints/v1`, {
      ownerId: uid,
      caseId: 'case_with_complaint_doc',
      version: 1,
      status: 'draft',
    });

    const protectedRes = await archiveApprovedDuplicateCases({
      uid,
      keepCaseId: retainedOne,
      caseIdsToArchive: ['case_approved', 'case_resolved', 'case_with_complaint_doc'],
      userApproved: true,
    });
    expect(protectedRes.archivedCaseIds).toEqual([]);
    expect(protectedRes.skippedCaseIds).toEqual([
      { caseId: 'case_approved', reason: 'not_unapproved_draft' },
      { caseId: 'case_resolved', reason: 'not_unapproved_draft' },
      { caseId: 'case_with_complaint_doc', reason: 'has_complaint_or_approval' },
    ]);
  });

  // -------------------------------------------------------------------------
  // 9. Repeated & concurrent archival idempotency
  // -------------------------------------------------------------------------
  it('9. Repeated and concurrent archival of the same duplicate is idempotent with zero extra writes', async () => {
    const uid = 'user_idempotent_archive';
    seedActiveUser(uid, 2);

    const makeDoc = (refCode: string) => ({
      ownerId: uid,
      referenceCode: refCode,
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      title: 'Failed Payment — Demo Online Store',
      disputedAmountPaise: 249900,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: 'Bank / UPI',
      summary: 'Idempotency test',
      latestComplaintVersion: 0,
      latestApprovedVersion: 0,
      resolutionSource: 'none',
    });
    memStore.docs.set(`users/${uid}/cases/case_keep`, makeDoc('RS-2026-200001'));
    memStore.docs.set(`users/${uid}/cases/case_dup`, makeDoc('RS-2026-200002'));

    // Fire 3 concurrent archival requests for the exact same duplicate -> keep pair
    const [r1, r2, r3] = await Promise.all([
      archiveApprovedDuplicateCases({
        uid,
        keepCaseId: 'case_keep',
        caseIdsToArchive: ['case_dup'],
        userApproved: true,
      }),
      archiveApprovedDuplicateCases({
        uid,
        keepCaseId: 'case_keep',
        caseIdsToArchive: ['case_dup'],
        userApproved: true,
      }),
      archiveApprovedDuplicateCases({
        uid,
        keepCaseId: 'case_keep',
        caseIdsToArchive: ['case_dup'],
        userApproved: true,
      }),
    ]);

    const archivedTotal =
      r1.archivedCaseIds.length + r2.archivedCaseIds.length + r3.archivedCaseIds.length;
    const alreadyTotal =
      r1.alreadyArchivedCaseIds.length +
      r2.alreadyArchivedCaseIds.length +
      r3.alreadyArchivedCaseIds.length;

    expect(archivedTotal).toBe(1);
    expect(alreadyTotal).toBe(2);

    const writesAfterFirstArchive = memStore.writeCount;
    expect(writesAfterFirstArchive).toBe(2); // 1 case update + 1 audit timeline create

    // Sequential repeat call performs ZERO writes
    const repeat = await archiveApprovedDuplicateCases({
      uid,
      keepCaseId: 'case_keep',
      caseIdsToArchive: ['case_dup'],
      userApproved: true,
    });
    expect(repeat.archivedCaseIds).toEqual([]);
    expect(repeat.alreadyArchivedCaseIds).toEqual(['case_dup']);
    expect(memStore.writeCount).toBe(writesAfterFirstArchive);
  });

  // -------------------------------------------------------------------------
  // 10. Browser privacy hardening: legacy localStorage purge, redaction,
  //     logout clearance, and account switching
  // -------------------------------------------------------------------------
  it('10. Purges legacy localStorage intake entries, redacts credentials/financial IDs, and clears all intake storage on logout or account switch', () => {
    const sessionStore = createMemoryStorage();
    const localStore = createMemoryStorage();

    // Seed legacy v1 persistent localStorage entries + legitimate non-sensitive UI preferences
    localStore.setItem(`${LEGACY_INTAKE_LOCAL_STORAGE_PREFIX}user_old`, JSON.stringify({ secret: 'old grievance' }));
    localStore.setItem(`${LEGACY_INTAKE_LOCAL_STORAGE_PREFIX}demo`, JSON.stringify({ secret: 'demo grievance' }));
    localStore.setItem(`${INTAKE_SESSION_STORAGE_PREFIX}accidental`, JSON.stringify({ secret: 'oops' }));
    localStore.setItem('resolve_lang', 'ta');
    localStore.setItem('resolve_appearance', 'dark');

    const purgedCount = purgeLegacyLocalStorageIntakeSessions(localStore);
    expect(purgedCount).toBe(3);
    expect(localStore.getItem(`${LEGACY_INTAKE_LOCAL_STORAGE_PREFIX}user_old`)).toBeNull();
    expect(localStore.getItem(`${LEGACY_INTAKE_LOCAL_STORAGE_PREFIX}demo`)).toBeNull();
    expect(localStore.getItem(`${INTAKE_SESSION_STORAGE_PREFIX}accidental`)).toBeNull();
    // Non-sensitive UI preferences remain untouched
    expect(localStore.getItem('resolve_lang')).toBe('ta');
    expect(localStore.getItem('resolve_appearance')).toBe('dark');

    // Sensitive credential/financial/document/audio redaction check
    const rawSensitive = [
      'My OTP is 482910 and CVV: 839 and password=Secret123!',
      'Card 4532-1234-5678-9012, Aadhaar 2345 6789 0123, PAN ABCDE1234F, IFSC HDFC0001234',
      'Bank account no: 12345678901234',
      'Authorization: Bearer eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.signature123456',
      'Audio: data:audio/webm;base64,SGVsbG8gd29ybGQ=',
    ].join(' | ');

    const redacted = redactSensitiveBrowserStorageText(rawSensitive);
    expect(redacted).not.toContain('482910');
    expect(redacted).not.toContain('839');
    expect(redacted).not.toContain('Secret123!');
    expect(redacted).not.toContain('4532-1234-5678-9012');
    expect(redacted).not.toContain('2345 6789 0123');
    expect(redacted).not.toContain('ABCDE1234F');
    expect(redacted).not.toContain('HDFC0001234');
    expect(redacted).not.toContain('12345678901234');
    expect(redacted).not.toContain('eyJhbGciOiJIUzI1NiJ9');
    expect(redacted).not.toContain('SGVsbG8gd29ybGQ=');

    // Save sessions for two accounts, then clearAllPersistedIntakeSessions (logout / account switch / auth loss)
    const uid1 = 'uid_user_one';
    const uid2 = 'uid_user_two';
    const rec1 = createInitialIntakeRecord({
      ownerUid: uid1,
      preferredLanguage: 'en',
      initialDescription: 'User one draft with OTP 999888 and PAN ABCDE1234F',
      idempotencyKey: 'intake_user_one_01',
    });
    savePersistedIntakeSession(
      uid1,
      false,
      {
        ownerUid: uid1,
        sessionId: 'sess_u1',
        record: rec1,
        messages: [],
        activeQuestionField: null,
        savedResult: null,
        updatedAt: new Date().toISOString(),
      },
      { storage: sessionStore, localStorage: localStore }
    );
    const storedU1Raw = sessionStore.getItem(getIntakeSessionStorageKey(uid1, false))!;
    expect(storedU1Raw).not.toContain('999888');
    expect(storedU1Raw).not.toContain('ABCDE1234F');

    // Account switch: uid2 cannot see uid1's session, and clearAllPersistedIntakeSessions wipes all owners
    expect(loadPersistedIntakeSession(uid2, false, sessionStore, localStore)).toBeNull();
    clearAllPersistedIntakeSessions(sessionStore, localStore);
    expect(loadPersistedIntakeSession(uid1, false, sessionStore, localStore)).toBeNull();
    expect(sessionStore.length).toBe(0);
    expect(localStore.getItem('resolve_lang')).toBe('ta');
  });

  // -------------------------------------------------------------------------
  // 11. Voice transcript privacy enforcement (keepVoiceTranscripts === false)
  // -------------------------------------------------------------------------
  it('11. Enforces privacy.keepVoiceTranscripts === false across sessionStorage, immediate scrubbing, and Firestore persistence', async () => {
    const sessionStore = createMemoryStorage();
    const localStore = createMemoryStorage();
    const uid = 'user_voice_privacy';
    seedActiveUser(uid, 0);

    const verbatimVoiceText = 'My UPI payment of 2499 rupees to Demo Online Store failed while I was at Chennai airport';
    const translatedVoiceText = 'UPI payment of INR 2499 to Demo Online Store failed at Chennai airport';

    let voiceRecord = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'ta',
      preselectedCategory: 'Failed Payment',
      initialDescription: verbatimVoiceText,
      idempotencyKey: 'intake_voice_privacy_01',
    });
    voiceRecord = {
      ...voiceRecord,
      translatedDescription: translatedVoiceText,
    };
    voiceRecord = applyUserConfirmedFact(voiceRecord, 'merchant', 'Demo Online Store');
    voiceRecord = applyUserConfirmedFact(voiceRecord, 'amountPaise', 249900);
    voiceRecord = finalizeUserConfirmation(voiceRecord);

    // 11a. Saving to sessionStorage when keepVoiceTranscripts === false omits voice-derived text
    savePersistedIntakeSession(
      uid,
      false,
      {
        ownerUid: uid,
        sessionId: 'sess_voice_01',
        record: voiceRecord,
        messages: [],
        activeQuestionField: null,
        savedResult: null,
        originatedFromVoice: true,
        updatedAt: new Date().toISOString(),
      },
      {
        storage: sessionStore,
        localStorage: localStore,
        originatedFromVoice: true,
        keepVoiceTranscripts: false,
      }
    );

    const rawWhenDisabled = sessionStore.getItem(getIntakeSessionStorageKey(uid, false))!;
    expect(rawWhenDisabled).not.toContain('Chennai airport');
    expect(rawWhenDisabled).not.toContain(verbatimVoiceText);
    expect(rawWhenDisabled).not.toContain(translatedVoiceText);

    // 11b. When enabled then later disabled, scrubVoiceTranscriptsFromSessionStorage strips existing copies
    savePersistedIntakeSession(
      uid,
      false,
      {
        ownerUid: uid,
        sessionId: 'sess_voice_01',
        record: voiceRecord,
        messages: [],
        activeQuestionField: null,
        savedResult: null,
        originatedFromVoice: true,
        updatedAt: new Date().toISOString(),
      },
      {
        storage: sessionStore,
        localStorage: localStore,
        originatedFromVoice: true,
        keepVoiceTranscripts: true,
      }
    );
    expect(sessionStore.getItem(getIntakeSessionStorageKey(uid, false))!).toContain('Chennai airport');

    scrubVoiceTranscriptsFromSessionStorage(uid, false, sessionStore);
    const rawAfterScrub = sessionStore.getItem(getIntakeSessionStorageKey(uid, false))!;
    expect(rawAfterScrub).not.toContain('Chennai airport');
    expect(rawAfterScrub).not.toContain(translatedVoiceText);

    // 11c. Persisting to Firestore with omitVoiceTranscript: true excludes verbatim transcript from summary & timeline
    const saved = await createConfirmedIntakeCase({
      uid,
      record: voiceRecord,
      omitVoiceTranscript: true,
    });
    expect(saved.persistedSummary.originalDescription).toBe('');
    expect(saved.persistedSummary.translatedDescription).toBeNull();

    const storedCase = memStore.docs.get(`users/${uid}/cases/${saved.caseId}`)!;
    const storedTimeline = memStore.docs.get(
      `users/${uid}/cases/${saved.caseId}/timeline/intake_confirmed_v1`
    )!;
    expect(String(storedCase.summary)).not.toContain('Chennai airport');
    expect(String(storedTimeline.detail)).not.toContain('Chennai airport');
    // Structured confirmed facts (merchant & amount) remain preserved
    expect(storedCase.merchant).toBe('Demo Online Store');
    expect(storedCase.disputedAmountPaise).toBe(249900);
  });
});
