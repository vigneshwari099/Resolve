/**
 * Phase 3A.3 Intelligent Duplicate Prevention & Legacy Case Reconciliation Suite
 *
 * Covers:
 *  1. Legacy reconciliation of RS-2026-397678, RS-2026-684359, and archived RS-2026-879227
 *     (missing/placeholder references, differing date formats, retained-case priority)
 *  2. Concurrent multi-tab submission of DIFFERENT intake sessions with the SAME reliable UTR
 *     (atomic duplicateLocks prevents duplicate creation & double counter increment)
 *  3. Same UTR across multiple scripts/languages/Indic digits and label prefixes -> EXACT_DUPLICATE
 *  4. Same merchant & amount with DIFFERENT reliable UTRs -> UNIQUE (allowed)
 *  5. Duplicate detection beyond 50 cases via paginated Firestore scan (135 stored cases)
 *  6. Archived duplicate -> retained active case resolution (`duplicateOfCaseId`)
 *  7. Strict no-fallback invariant: reliable-reference save NEVER falls back without its lock
 *  8. Concurrent transaction failure recovery via fresh getDocFromServer reads (winning & archived cases)
 *  9. Separate legitimate transactions with distinct UTRs + dashboard totals accuracy
 * 10. Privacy & cross-user isolation (zero raw UTR/PII in lock IDs, payloads, or diagnostics)
 * 11. 11-language translation completeness including localized lockVerificationRetryMessage
 *
 * NOTE: Repository tests use an in-memory transactional mock because Java is unavailable
 * in this container to run the live Firebase Firestore Emulator.
 */

import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GrievanceCase } from '@/src/data/syntheticDemoData';
import { APP_LANGUAGES } from '@/src/i18n/languages';
import { DUPLICATE_TRANSLATIONS } from '@/src/i18n/translations';
import {
  classifyIntakeDuplicate,
  computeDashboardCaseMetrics,
  computeReliableDuplicateLockId,
  findDuplicateCaseGroups,
  isReliableTransactionReference,
  normalizeMerchantName,
  normalizeTransactionReference,
  parseNormalizedDate,
} from '@/src/lib/duplicateDetection';
import {
  applyUserConfirmedFact,
  createInitialIntakeRecord,
  encodeStructuredIntakeTimelineDetails,
  finalizeUserConfirmation,
} from '@/src/types/grievanceIntake';

interface MemStore {
  docs: Map<string, Record<string, unknown>>;
  writeCount: number;
  denyDuplicateLocks: boolean;
  failNextTransactionError: Error | null;
  serverGetPaths: string[];
}

const memStore: MemStore = {
  docs: new Map(),
  writeCount: 0,
  denyDuplicateLocks: false,
  failNextTransactionError: null,
  serverGetPaths: [],
};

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

  function checkLockPermission(path: string) {
    if (memStore.denyDuplicateLocks && path.includes('/duplicateLocks')) {
      throw Object.assign(new Error('Missing or insufficient permissions.'), {
        code: 'permission-denied',
      });
    }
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
      checkLockPermission(ref.path);
      const data = memStore.docs.get(ref.path);
      return {
        id: ref.id,
        ref,
        exists: () => data !== undefined,
        data: () => (data ? { ...data } : undefined),
      };
    }),
    getDocFromServer: vi.fn(async (ref: { path: string; id: string }) => {
      memStore.serverGetPaths.push(ref.path);
      checkLockPermission(ref.path);
      const data = memStore.docs.get(ref.path);
      return {
        id: ref.id,
        ref,
        exists: () => data !== undefined,
        data: () => (data ? { ...data } : undefined),
      };
    }),
    setDoc: vi.fn(async (ref: { path: string }, data: Record<string, unknown>) => {
      checkLockPermission(ref.path);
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
        checkLockPermission(q.path);
        const prefix = `${q.path}/`;
        const ownerConstraint = q.constraints?.find((c) => c.type === 'where' && c.field === 'ownerId');
        const orderConstraint = q.constraints?.find((c) => c.type === 'orderBy');
        const startAfterConstraint = q.constraints?.find((c) => c.type === 'startAfter');
        const limitConstraint = q.constraints?.find((c) => c.type === 'limit');

        let docs: Array<{ id: string; ref: { path: string; id: string }; data: () => Record<string, unknown> }> = [];
        for (const [fullPath, data] of memStore.docs.entries()) {
          if (!fullPath.startsWith(prefix)) continue;
          const rest = fullPath.slice(prefix.length);
          if (rest.includes('/')) continue;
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
    }),
    runTransaction: vi.fn(async (_db: unknown, updateFn: (tx: unknown) => Promise<unknown>) => {
      const run = txChain.then(async () => {
        if (memStore.failNextTransactionError) {
          const errToThrow = memStore.failNextTransactionError;
          memStore.failNextTransactionError = null;
          throw errToThrow;
        }
        const pendingOps: Array<() => void> = [];
        const tx = {
          get: async (ref: { path: string; id: string }) => {
            await Promise.resolve();
            checkLockPermission(ref.path);
            const data = memStore.docs.get(ref.path);
            return {
              id: ref.id,
              ref,
              exists: () => data !== undefined,
              data: () => (data ? { ...data } : undefined),
            };
          },
          set: (ref: { path: string }, data: Record<string, unknown>) => {
            checkLockPermission(ref.path);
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
          });
        },
        commit: async () => {
          for (const op of ops) op();
        },
      };
    }),
  };
});

import {
  FirestoreOperationError,
  archiveApprovedDuplicateCases,
  createConfirmedIntakeCase,
  findOwnerDuplicateMatchesFromFirestore,
  listUserCases,
  sanitizeFirestorePathTemplate,
} from '@/src/services/firestoreRepository';

function seedUser(uid: string, activeCaseCount = 0) {
  memStore.docs.set(`users/${uid}`, {
    uid,
    displayName: 'Resolve Consumer',
    email: `${uid}@example.com`,
    accountStatus: 'active',
    activeCaseCount,
    language: 'en',
    appearance: 'light',
  });
}

function makeCase(overrides: Partial<GrievanceCase> & { id: string; referenceCode: string }): GrievanceCase {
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
    createdAt: overrides.createdAt ?? '24 Dec 2026',
    updatedAt: overrides.updatedAt ?? '24 Dec 2026',
    nextDeadline: overrides.nextDeadline ?? 'Intake confirmed · Ready for next steps',
    summary:
      overrides.summary ??
      'Category: Failed Payment\nMerchant / Provider: Demo Online Store\nAmount: ₹2,499',
    authority: overrides.authority ?? 'Bank / UPI Payment Service Provider & RBI CMS',
    evidence: overrides.evidence ?? [],
    timeline: overrides.timeline ?? [],
    structuredIntake: overrides.structuredIntake ?? null,
    isSyntheticDemo: false,
  };
}

describe('Phase 3A.3 Intelligent Duplicate Prevention & Legacy Case Reconciliation', () => {
  beforeEach(() => {
    memStore.docs.clear();
    memStore.writeCount = 0;
    memStore.denyDuplicateLocks = false;
    memStore.failNextTransactionError = null;
    memStore.serverGetPaths = [];
    vi.clearAllMocks();
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  // -------------------------------------------------------------------------
  // 1. Legacy reconciliation of RS-2026-397678, RS-2026-684359, RS-2026-879227
  // -------------------------------------------------------------------------
  it('1. Surfaces legacy active records RS-2026-397678 and RS-2026-684359 despite missing refs & differing dates, prioritizes RS-2026-684359 (already retaining RS-2026-879227), and archives RS-2026-397678 safely', async () => {
    const uid = 'user_legacy_reconcile';
    seedUser(uid, 3);

    const case397678 = makeCase({
      id: 'case_intake_397678',
      referenceCode: 'RS-2026-397678',
      merchant: 'Demo Online Store Pvt Ltd',
      structuredIntake: {
        schemaVersion: '1.0.0',
        category: 'Failed Payment',
        subcategory: null,
        preferredLanguage: 'en',
        originalDescription: 'Paid INR 2499 via UPI to Demo Online Store',
        translatedDescription: null,
        merchant: 'Demo Online Store Pvt Ltd',
        transactionReference: 'Not provided', // placeholder string that previously broke matching!
        amountPaise: 249900,
        expectedAmountPaise: null,
        currency: 'INR',
        relevantDates: {
          transactionDate: 'Yesterday', // relative date format that previously broke matching!
          refundRequestDate: null,
          purchaseDate: null,
          billingPeriod: null,
          promisedTimeline: null,
        },
        confirmedFacts: {},
        missingInformation: [],
        previousResolutionAttempts: null,
        desiredOutcome: null,
        confirmedAt: '2026-12-23T10:00:00.000Z',
      },
    });

    const case684359 = makeCase({
      id: 'case_intake_684359',
      referenceCode: 'RS-2026-684359',
      merchant: 'Demo Online Store',
      structuredIntake: {
        schemaVersion: '1.0.0',
        category: 'Failed Payment',
        subcategory: null,
        preferredLanguage: 'en',
        originalDescription: 'UPI payment failed at Demo Online Store for 2499',
        translatedDescription: null,
        merchant: 'Demo Online Store',
        transactionReference: null,
        amountPaise: 249900,
        expectedAmountPaise: null,
        currency: 'INR',
        relevantDates: {
          transactionDate: '24 Dec 2026', // month-name format that previously failed to normalize
          refundRequestDate: null,
          purchaseDate: null,
          billingPeriod: null,
          promisedTimeline: null,
        },
        confirmedFacts: {},
        missingInformation: [],
        previousResolutionAttempts: null,
        desiredOutcome: null,
        confirmedAt: '2026-12-24T10:00:00.000Z',
      },
    });

    const archived879227 = makeCase({
      id: 'case_intake_879227',
      referenceCode: 'RS-2026-879227',
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      archivedAt: '25 Dec 2026',
      archiveReason: 'duplicate_draft',
      duplicateOfCaseId: 'case_intake_684359',
    });

    const groups = findDuplicateCaseGroups([case397678, case684359, archived879227]);
    expect(groups).toHaveLength(1);
    expect(groups[0].matchKind).toBe('legacy_missing_reference');
    expect(groups[0].missingReferenceCount).toBe(2);
    // MUST prioritize RS-2026-684359 because archived RS-2026-879227 already points to it!
    expect(groups[0].recommendedKeepCaseId).toBe('case_intake_684359');
    expect(groups[0].cleanableDuplicateIds).toEqual(['case_intake_397678']);
    expect(groups[0].retainedArchivedByCaseId['case_intake_684359']).toEqual([
      { id: 'case_intake_879227', referenceCode: 'RS-2026-879227' },
    ]);

    // Seed Firestore docs and verify user-approved archival of RS-2026-397678 retains RS-2026-684359
    // and preserves archived RS-2026-879227 intact
    const seedDoc = (c: GrievanceCase) => {
      const payload: Record<string, unknown> = {
        ownerId: uid,
        referenceCode: c.referenceCode,
        merchant: c.merchant,
        category: c.category,
        title: c.title,
        disputedAmountPaise: c.disputedAmountPaise,
        currency: 'INR',
        status: c.status,
        lifecycleStage: c.lifecycleStage,
        authority: c.authority,
        summary: c.summary,
        latestComplaintVersion: 0,
        latestApprovedVersion: 0,
        resolutionSource: 'none',
      };
      if (c.archivedAt) payload.archivedAt = c.archivedAt;
      if (c.archiveReason) payload.archiveReason = c.archiveReason;
      if (c.duplicateOfCaseId) payload.duplicateOfCaseId = c.duplicateOfCaseId;
      memStore.docs.set(`users/${uid}/cases/${c.id}`, payload);
    };
    seedDoc(case397678);
    seedDoc(case684359);
    seedDoc(archived879227);

    const archiveRes = await archiveApprovedDuplicateCases({
      uid,
      keepCaseId: 'case_intake_684359',
      caseIdsToArchive: ['case_intake_397678'],
      userApproved: true,
    });
    expect(archiveRes.archivedCaseIds).toEqual(['case_intake_397678']);
    expect(memStore.docs.get(`users/${uid}/cases/case_intake_397678`)?.duplicateOfCaseId).toBe(
      'case_intake_684359'
    );
    // Existing archived RS-2026-879227 remains untouched and linked to RS-2026-684359
    expect(memStore.docs.get(`users/${uid}/cases/case_intake_879227`)?.duplicateOfCaseId).toBe(
      'case_intake_684359'
    );
    expect(memStore.docs.get(`users/${uid}/cases/case_intake_684359`)?.status).toBe('Action Needed');
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(3);

    const allAfter = await listUserCases(uid, 250);
    const metrics = computeDashboardCaseMetrics(allAfter);
    expect(metrics.activeCount).toBe(1);
    expect(metrics.archivedCount).toBe(2);
    expect(metrics.disputedTotalPaise).toBe(249900);
  });

  // -------------------------------------------------------------------------
  // 2. Concurrent multi-tab submission with DIFFERENT intake sessions & SAME UTR
  // -------------------------------------------------------------------------
  it('2. Blocks concurrent multi-tab submissions from different intake sessions sharing the same reliable UTR via atomic duplicateLocks', async () => {
    const uid = 'user_multitab_utr';
    seedUser(uid, 0);

    let tab1 = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Failed UPI payment INR 2499 at Demo Online Store',
      idempotencyKey: 'intake_tab_one_session',
    });
    tab1 = applyUserConfirmedFact(tab1, 'merchant', 'Demo Online Store');
    tab1 = applyUserConfirmedFact(tab1, 'amountPaise', 249900);
    tab1 = applyUserConfirmedFact(tab1, 'transactionReference', 'UTR 432198765432');
    tab1 = finalizeUserConfirmation(tab1);

    let tab2 = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'hi',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'डेमो ऑनलाइन स्टोर पर ₹2499 भुगतान विफल',
      idempotencyKey: 'intake_tab_two_session', // DIFFERENT session/caseId!
    });
    tab2 = applyUserConfirmedFact(tab2, 'merchant', 'Demo Online Store');
    tab2 = applyUserConfirmedFact(tab2, 'amountPaise', 249900);
    // Same UTR entered using Devanagari digits & different prefix!
    tab2 = applyUserConfirmedFact(tab2, 'transactionReference', 'Ref: ४३२१९८७६५४३२');
    tab2 = finalizeUserConfirmation(tab2);

    const [r1, r2] = await Promise.all([
      createConfirmedIntakeCase({ uid, record: tab1 }),
      createConfirmedIntakeCase({ uid, record: tab2 }),
    ]);

    const created = [r1, r2].filter((r) => !r.alreadyExisted && !r.blockedByExactDuplicate);
    const blocked = [r1, r2].filter((r) => r.blockedByExactDuplicate);

    expect(created).toHaveLength(1);
    expect(blocked).toHaveLength(1);
    expect(blocked[0].caseId).toBe(created[0].caseId);
    expect(blocked[0].referenceCode).toBe(created[0].referenceCode);
    expect(blocked[0].enforcementLevel).toBe('server_atomic_lock');
    expect(created[0].enforcementLevel).toBe('server_atomic_lock');

    // Strictly ONE case persisted and activeCaseCount incremented strictly ONCE
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);
    const listed = await listUserCases(uid, 250);
    expect(listed).toHaveLength(1);
  });

  // -------------------------------------------------------------------------
  // 3 & 4. Multilingual normalization, EXACT_DUPLICATE vs UNIQUE with different UTRs
  // -------------------------------------------------------------------------
  it('3. Normalizes multilingual scripts, Indic digits, prefixes, and dates; distinguishes EXACT_DUPLICATE vs POTENTIAL_DUPLICATE vs UNIQUE', () => {
    expect(normalizeMerchantName('Demo Online Store Pvt. Ltd.')).toBe('demo online store');
    expect(normalizeMerchantName('అమెజాన్ ఇండియా')).toBe('అమెజాన్ ఇండియా'); // Telugu preserved
    expect(normalizeMerchantName('ఫ్లిప్‌కార్ట్')).not.toBe('');
    expect(normalizeMerchantName('Not provided')).toBe('');

    expect(normalizeTransactionReference('Not provided')).toBeNull();
    expect(normalizeTransactionReference("Don't have")).toBeNull();
    expect(normalizeTransactionReference('UPI')).toBeNull();
    expect(isReliableTransactionReference('Not provided')).toBe(false);
    expect(isReliableTransactionReference('UTR-432198765432')).toBe(true);
    expect(normalizeTransactionReference('UTR-432198765432')).toBe('432198765432');
    expect(normalizeTransactionReference('Ref # ४३२१९८७६५४३२')).toBe('432198765432');

    expect(parseNormalizedDate('24 Dec 2026').canonicalIso).toBe('2026-12-24');
    expect(parseNormalizedDate('24/12/2026').canonicalIso).toBe('2026-12-24');
    expect(parseNormalizedDate('Dec 24, 2026').canonicalIso).toBe('2026-12-24');
    expect(parseNormalizedDate('yesterday').isRelative).toBe(true);

    const existing = makeCase({
      id: 'case_existing_utr',
      referenceCode: 'RS-2026-111222',
      structuredIntake: {
        schemaVersion: '1.0.0',
        category: 'Failed Payment',
        subcategory: null,
        preferredLanguage: 'en',
        originalDescription: 'Paid via UPI at Demo Online Store',
        translatedDescription: null,
        merchant: 'Demo Online Store',
        transactionReference: 'UTR432198765432',
        amountPaise: 249900,
        expectedAmountPaise: null,
        currency: 'INR',
        relevantDates: {
          transactionDate: '2026-12-24',
          refundRequestDate: null,
          purchaseDate: null,
          billingPeriod: null,
          promisedTimeline: null,
        },
        confirmedFacts: { paymentMethod: 'UPI' },
        missingInformation: [],
        previousResolutionAttempts: null,
        desiredOutcome: null,
        confirmedAt: '2026-12-24T12:00:00.000Z',
      },
    });

    // Same UTR (Tamil/Hindi digits) -> EXACT_DUPLICATE
    let sameUtrRecord = createInitialIntakeRecord({
      ownerUid: 'u1',
      preferredLanguage: 'ta',
      preselectedCategory: 'Failed Payment',
      idempotencyKey: 'intake_same_utr_ta',
    });
    sameUtrRecord = applyUserConfirmedFact(sameUtrRecord, 'merchant', 'Demo Online Store');
    sameUtrRecord = applyUserConfirmedFact(sameUtrRecord, 'amountPaise', 249900);
    sameUtrRecord = applyUserConfirmedFact(sameUtrRecord, 'transactionReference', '४३२१९८७६५४३२');
    const exactRes = classifyIntakeDuplicate(sameUtrRecord, [existing]);
    expect(exactRes.classification).toBe('EXACT_DUPLICATE');
    expect(exactRes.exactMatch?.caseId).toBe('case_existing_utr');

    // Same merchant & amount & date, NO UTR -> CLARIFICATION_REQUIRED (never falsely labeled duplicate)
    let potentialRecord = createInitialIntakeRecord({
      ownerUid: 'u1',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      idempotencyKey: 'intake_potential_no_utr',
    });
    potentialRecord = applyUserConfirmedFact(potentialRecord, 'merchant', 'Demo Online Store');
    potentialRecord = applyUserConfirmedFact(potentialRecord, 'amountPaise', 249900);
    potentialRecord = applyUserConfirmedFact(potentialRecord, 'transactionDate', '24 Dec 2026');
    const potentialRes = classifyIntakeDuplicate(potentialRecord, [existing]);
    expect(potentialRes.classification).toBe('CLARIFICATION_REQUIRED');
    expect(potentialRes.requiresClarification).toBe(true);
    expect(potentialRes.exactMatch).toBeNull();

    // Same merchant & amount & date, DIFFERENT reliable UTR -> UNIQUE
    const distinctUtrRecord = applyUserConfirmedFact(
      potentialRecord,
      'transactionReference',
      'UTR999988887777'
    );
    const uniqueRes = classifyIntakeDuplicate(distinctUtrRecord, [existing]);
    expect(uniqueRes.classification).toBe('UNIQUE');
    expect(uniqueRes.matches).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // 5. Pagination beyond 50 cases (135 stored cases across multiple pages)
  // -------------------------------------------------------------------------
  it('4. Paginates beyond 50 stored cases and detects a duplicate located at record #120 in Firestore', async () => {
    const uid = 'user_large_portfolio';
    seedUser(uid, 135);

    const baseTime = Date.UTC(2026, 11, 25, 10, 0, 0);
    for (let i = 0; i < 135; i++) {
      const caseId = `case_paged_${String(i).padStart(3, '0')}`;
      const isTarget = i === 120; // well past the old 50-case ceiling
      const updatedMs = baseTime - i * 60_000;
      memStore.docs.set(`users/${uid}/cases/${caseId}`, {
        ownerId: uid,
        referenceCode: `RS-2026-${String(100000 + i)}`,
        merchant: isTarget ? 'Demo Online Store' : `Other Merchant ${i}`,
        category: 'Failed Payment',
        title: isTarget ? 'Failed Payment — Demo Online Store' : `Failed Payment — Other ${i}`,
        disputedAmountPaise: isTarget ? 249900 : 10000 + i * 100,
        currency: 'INR',
        status: 'Action Needed',
        lifecycleStage: 'draft_prepared',
        authority: 'Bank / UPI',
        summary: isTarget
          ? 'Category: Failed Payment\nMerchant / Provider: Demo Online Store\nAmount: ₹2,499\nReference: UTR776655443322'
          : `Category: Failed Payment\nMerchant / Provider: Other Merchant ${i}`,
        latestComplaintVersion: 0,
        latestApprovedVersion: 0,
        resolutionSource: 'none',
        createdAt: { toMillis: () => updatedMs, toDate: () => new Date(updatedMs) },
        updatedAt: { toMillis: () => updatedMs, toDate: () => new Date(updatedMs) },
      });

      if (isTarget) {
        memStore.docs.set(`users/${uid}/cases/${caseId}/timeline/intake_confirmed_v1`, {
          ownerId: uid,
          caseId,
          title: 'Grievance intake confirmed by user',
          actor: 'user',
          verificationLevel: 'user_reported',
          detail: encodeStructuredIntakeTimelineDetails({
            schemaVersion: '1.0.0',
            category: 'Failed Payment',
            subcategory: null,
            preferredLanguage: 'en',
            originalDescription: 'Failed payment at Demo Online Store',
            translatedDescription: null,
            merchant: 'Demo Online Store',
            transactionReference: 'UTR776655443322',
            amountPaise: 249900,
            expectedAmountPaise: null,
            currency: 'INR',
            relevantDates: {
              transactionDate: '2026-12-20',
              refundRequestDate: null,
              purchaseDate: null,
              billingPeriod: null,
              promisedTimeline: null,
            },
            confirmedFacts: {},
            missingInformation: [],
            previousResolutionAttempts: null,
            desiredOutcome: null,
            confirmedAt: '2026-12-20T10:00:00.000Z',
          }),
          createdAt: { toMillis: () => updatedMs, toDate: () => new Date(updatedMs) },
        });
      }
    }

    const listedAll = await listUserCases(uid, 250);
    expect(listedAll).toHaveLength(135);

    let newIntake = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      idempotencyKey: 'intake_beyond_50_check',
    });
    newIntake = applyUserConfirmedFact(newIntake, 'merchant', 'Demo Online Store');
    newIntake = applyUserConfirmedFact(newIntake, 'amountPaise', 249900);
    newIntake = applyUserConfirmedFact(newIntake, 'transactionReference', 'UTR776655443322');

    // Pass EMPTY cachedCases to prove detection comes from fresh paginated Firestore scan!
    const liveAssessment = await findOwnerDuplicateMatchesFromFirestore({
      uid,
      record: newIntake,
      cachedCases: [],
    });
    expect(liveAssessment.source).toBe('firestore_live');
    expect(liveAssessment.checkedCaseCount).toBe(135);
    expect(liveAssessment.classification).toBe('EXACT_DUPLICATE');
    expect(liveAssessment.exactMatch?.caseId).toBe('case_paged_120');
  });

  // -------------------------------------------------------------------------
  // 6. Archived case -> retained active case guidance
  // -------------------------------------------------------------------------
  it('5. Resolves archived duplicate matches to the retained active case via duplicateOfCaseId', () => {
    const retained = makeCase({
      id: 'case_retained_684359',
      referenceCode: 'RS-2026-684359',
      status: 'Action Needed',
      structuredIntake: {
        schemaVersion: '1.0.0',
        category: 'Failed Payment',
        subcategory: null,
        preferredLanguage: 'en',
        originalDescription: 'Failed payment Demo Online Store',
        translatedDescription: null,
        merchant: 'Demo Online Store',
        transactionReference: null,
        amountPaise: 249900,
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
        confirmedAt: '2026-12-24T10:00:00.000Z',
      },
    });

    const archivedWithRef = makeCase({
      id: 'case_archived_879227',
      referenceCode: 'RS-2026-879227',
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      archivedAt: '25 Dec 2026',
      archiveReason: 'duplicate_draft',
      duplicateOfCaseId: 'case_retained_684359',
      structuredIntake: {
        schemaVersion: '1.0.0',
        category: 'Failed Payment',
        subcategory: null,
        preferredLanguage: 'en',
        originalDescription: 'Failed payment Demo Online Store',
        translatedDescription: null,
        merchant: 'Demo Online Store',
        transactionReference: 'UTR555544443333',
        amountPaise: 249900,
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
        confirmedAt: '2026-12-24T10:05:00.000Z',
      },
    });

    let intake = createInitialIntakeRecord({
      ownerUid: 'u1',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      idempotencyKey: 'intake_matches_archived_utr',
    });
    intake = applyUserConfirmedFact(intake, 'merchant', 'Demo Online Store');
    intake = applyUserConfirmedFact(intake, 'amountPaise', 249900);
    intake = applyUserConfirmedFact(intake, 'transactionReference', 'UTR-5555-4444-3333');

    const res = classifyIntakeDuplicate(intake, [retained, archivedWithRef]);
    expect(res.classification).toBe('EXACT_DUPLICATE');
    // Guides user directly to retained active case RS-2026-684359 while citing archived RS-2026-879227!
    expect(res.exactMatch?.caseId).toBe('case_retained_684359');
    expect(res.exactMatch?.referenceCode).toBe('RS-2026-684359');
    expect(res.exactMatch?.matchedViaArchived).toBe(true);
    expect(res.exactMatch?.viaArchivedReferenceCode).toBe('RS-2026-879227');
  });

  // -------------------------------------------------------------------------
  // 7. Strict no-fallback invariant: NEVER save a reliable-reference case without its lock
  // -------------------------------------------------------------------------
  it('6. Fails closed with lockVerificationFailed=true and creates ZERO cases when duplicateLocks cannot be verified (no lockless fallback)', async () => {
    const uid = 'user_strict_lock_required';
    seedUser(uid, 0);
    memStore.denyDuplicateLocks = true;

    let rec = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Failed payment at Demo Online Store',
      idempotencyKey: 'intake_strict_lock_1',
    });
    rec = applyUserConfirmedFact(rec, 'merchant', 'Demo Online Store');
    rec = applyUserConfirmedFact(rec, 'amountPaise', 249900);
    rec = applyUserConfirmedFact(rec, 'transactionReference', 'UTR887766554433');
    rec = finalizeUserConfirmation(rec);

    await expect(createConfirmedIntakeCase({ uid, record: rec })).rejects.toSatisfy((err: unknown) => {
      return (
        err instanceof FirestoreOperationError &&
        err.lockVerificationFailed === true &&
        err.diagnostic.lockVerificationFailed === true &&
        err.diagnostic.errorCode === 'permission-denied'
      );
    });

    // Zero cases persisted and activeCaseCount untouched — intake session remains preserved for retry
    expect(memStore.writeCount).toBe(0);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(0);
    expect(await listUserCases(uid, 250)).toHaveLength(0);
  });

  // -------------------------------------------------------------------------
  // 8. Concurrent transaction failure -> fresh server recovery of winning case & lock
  // -------------------------------------------------------------------------
  it('7. On concurrent transaction failure, performs fresh server reads of deterministic case and duplicate lock and returns the winning case (including archived->retained resolution)', async () => {
    const uid = 'user_concurrent_recovery';
    seedUser(uid, 0);

    // Tab 1 wins the race and commits case + lock
    let tab1 = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Failed UPI payment INR 2499',
      idempotencyKey: 'intake_race_winner',
    });
    tab1 = applyUserConfirmedFact(tab1, 'merchant', 'Demo Online Store');
    tab1 = applyUserConfirmedFact(tab1, 'amountPaise', 249900);
    tab1 = applyUserConfirmedFact(tab1, 'transactionReference', 'UTR445566778899');
    tab1 = finalizeUserConfirmation(tab1);

    const winner = await createConfirmedIntakeCase({ uid, record: tab1 });
    expect(winner.alreadyExisted).toBe(false);
    expect(winner.blockedByExactDuplicate).toBe(false);

    // Tab 2 (different session, same UTR) encounters a concurrent transaction abort/permission-denied
    let tab2 = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'ta',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'டெமோ ஆன்லைன் ஸ்டோர் ₹2499',
      idempotencyKey: 'intake_race_loser',
    });
    tab2 = applyUserConfirmedFact(tab2, 'merchant', 'Demo Online Store');
    tab2 = applyUserConfirmedFact(tab2, 'amountPaise', 249900);
    tab2 = applyUserConfirmedFact(tab2, 'transactionReference', 'UTR-4455-6677-8899');
    tab2 = finalizeUserConfirmation(tab2);

    const writeCountBeforeTab2 = memStore.writeCount;
    memStore.serverGetPaths = [];
    memStore.failNextTransactionError = Object.assign(
      new Error('Transaction aborted due to concurrent contention on duplicateLocks.'),
      { code: 'aborted' }
    );

    const recovered = await createConfirmedIntakeCase({ uid, record: tab2 });
    expect(recovered.blockedByExactDuplicate).toBe(true);
    expect(recovered.alreadyExisted).toBe(true);
    expect(recovered.caseId).toBe(winner.caseId);
    expect(recovered.referenceCode).toBe(winner.referenceCode);
    expect(recovered.enforcementLevel).toBe('server_atomic_lock');
    // Confirmed fresh server reads of BOTH deterministic caseRef and lockRef
    const expectedLockId = computeReliableDuplicateLockId(uid, 'Failed Payment', 'UTR445566778899');
    expect(memStore.serverGetPaths).toContain(`users/${uid}/cases/${tab2.caseId}`);
    expect(memStore.serverGetPaths).toContain(`users/${uid}/duplicateLocks/${expectedLockId}`);
    // Zero extra writes committed by losing tab
    expect(memStore.writeCount).toBe(writeCountBeforeTab2);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);

    // Also verify recovery resolves archived winning case -> retained active case via duplicateOfCaseId
    memStore.docs.set(`users/${uid}/cases/case_retained_active`, {
      ownerId: uid,
      referenceCode: 'RS-2026-684359',
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      title: 'Failed Payment — Demo Online Store',
      disputedAmountPaise: 249900,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: 'Bank / UPI',
      summary: 'Retained case',
      latestComplaintVersion: 0,
      latestApprovedVersion: 0,
      resolutionSource: 'none',
    });
    const winnerDoc = memStore.docs.get(`users/${uid}/cases/${winner.caseId}`)!;
    memStore.docs.set(`users/${uid}/cases/${winner.caseId}`, {
      ...winnerDoc,
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      archivedAt: '25 Dec 2026',
      archiveReason: 'duplicate_draft',
      duplicateOfCaseId: 'case_retained_active',
    });

    memStore.failNextTransactionError = Object.assign(
      new Error('Concurrent contention'),
      { code: 'permission-denied' }
    );
    const archivedRecovery = await createConfirmedIntakeCase({ uid, record: tab2 });
    expect(archivedRecovery.blockedByExactDuplicate).toBe(true);
    expect(archivedRecovery.caseId).toBe('case_retained_active');
    expect(archivedRecovery.referenceCode).toBe('RS-2026-684359');
    expect(archivedRecovery.matchedViaArchivedReferenceCode).toBe(winner.referenceCode);
  });

  // -------------------------------------------------------------------------
  // 9. Separate legitimate transactions & accurate dashboard totals
  // -------------------------------------------------------------------------
  it('8. Allows separate legitimate transactions with distinct reliable UTRs and computes accurate dashboard totals excluding archived cases', async () => {
    const uid = 'user_separate_legit_tx';
    seedUser(uid, 0);

    let txA = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'First payment INR 2499 to Demo Online Store',
      idempotencyKey: 'intake_legit_tx_a',
    });
    txA = applyUserConfirmedFact(txA, 'merchant', 'Demo Online Store');
    txA = applyUserConfirmedFact(txA, 'amountPaise', 249900);
    txA = applyUserConfirmedFact(txA, 'transactionReference', 'UTR111122223333');
    txA = finalizeUserConfirmation(txA);

    let txB = createInitialIntakeRecord({
      ownerUid: uid,
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Second separate payment INR 2499 to Demo Online Store',
      idempotencyKey: 'intake_legit_tx_b',
    });
    txB = applyUserConfirmedFact(txB, 'merchant', 'Demo Online Store');
    txB = applyUserConfirmedFact(txB, 'amountPaise', 249900);
    txB = applyUserConfirmedFact(txB, 'transactionReference', 'UTR999988887777');
    txB = finalizeUserConfirmation(txB);

    const resA = await createConfirmedIntakeCase({ uid, record: txA });
    const resB = await createConfirmedIntakeCase({ uid, record: txB });
    expect(resA.blockedByExactDuplicate).toBe(false);
    expect(resB.blockedByExactDuplicate).toBe(false);
    expect(resA.caseId).not.toBe(resB.caseId);
    expect(resA.enforcementLevel).toBe('server_atomic_lock');
    expect(resB.enforcementLevel).toBe('server_atomic_lock');
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(2);

    const listed = await listUserCases(uid, 250);
    const metrics = computeDashboardCaseMetrics(listed);
    expect(metrics.activeCount).toBe(2);
    expect(metrics.archivedCount).toBe(0);
    expect(metrics.disputedTotalPaise).toBe(499800);
  });

  // -------------------------------------------------------------------------
  // 10. Privacy, hashing, cross-user isolation & diagnostic scrubbing
  // -------------------------------------------------------------------------
  it('9. Stores zero raw UTR/PII in duplicateLocks IDs, payloads, or diagnostics and isolates lock hashes per user', async () => {
    const rawUtr = 'UTR998877665544';
    const lockAlice = computeReliableDuplicateLockId('uid_alice', 'Failed Payment', rawUtr);
    const lockBob = computeReliableDuplicateLockId('uid_bob', 'Failed Payment', rawUtr);

    expect(lockAlice).toMatch(/^txref_[a-f0-9]{40}$/);
    expect(lockBob).toMatch(/^txref_[a-f0-9]{40}$/);
    expect(lockAlice).not.toBe(lockBob);
    expect(lockAlice).not.toContain('998877665544');

    seedUser('uid_alice', 0);
    let rec = createInitialIntakeRecord({
      ownerUid: 'uid_alice',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Failed payment',
      idempotencyKey: 'intake_privacy_lock',
    });
    rec = applyUserConfirmedFact(rec, 'merchant', 'Demo Online Store');
    rec = applyUserConfirmedFact(rec, 'amountPaise', 249900);
    rec = applyUserConfirmedFact(rec, 'transactionReference', rawUtr);
    rec = finalizeUserConfirmation(rec);

    await createConfirmedIntakeCase({ uid: 'uid_alice', record: rec });
    const lockDoc = memStore.docs.get(`users/uid_alice/duplicateLocks/${lockAlice}`);
    expect(lockDoc).toBeDefined();
    expect(JSON.stringify(lockDoc)).not.toContain('998877665544');
    expect(JSON.stringify(lockDoc)).not.toContain('Demo Online Store');

    // Diagnostic path scrubber masks lockId completely
    expect(
      sanitizeFirestorePathTemplate(`users/uid_alice/duplicateLocks/${lockAlice}`)
    ).toBe('users/{uid}/duplicateLocks/{lockId}');
  });

  // -------------------------------------------------------------------------
  // 11. Complete 11-language coverage for duplicate UI & lock retry messaging
  // -------------------------------------------------------------------------
  it('10. Provides complete native-script duplicate prevention, lock retry & reconciliation copy across all 11 Resolve languages', () => {
    const expectedKeys = Object.keys(DUPLICATE_TRANSLATIONS.en);
    expect(expectedKeys).toContain('lockVerificationRetryMessage');
    expect(expectedKeys.length).toBeGreaterThanOrEqual(21);

    for (const lang of APP_LANGUAGES) {
      const set = DUPLICATE_TRANSLATIONS[lang];
      expect(set).toBeDefined();
      for (const key of expectedKeys) {
        const val = set[key as keyof typeof set];
        expect(typeof val).toBe('string');
        expect(val.trim().length).toBeGreaterThan(0);
      }
      if (lang !== 'en') {
        expect(set.exactBlockedTitle).not.toBe(DUPLICATE_TRANSLATIONS.en.exactBlockedTitle);
        expect(set.viewExistingCase).not.toBe(DUPLICATE_TRANSLATIONS.en.viewExistingCase);
        expect(set.lockVerificationRetryMessage).not.toBe(
          DUPLICATE_TRANSLATIONS.en.lockVerificationRetryMessage
        );
      }
    }
  });
});
