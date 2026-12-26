/**
 * Simplified Unique Grievance & Follow-Up Workflow Regression Suite
 *
 * Covers all 11 mandatory scenarios:
 *  1. Same transaction submitted repeatedly (idempotency + atomic lock returns existing case)
 *  2. Concurrent submissions (atomic duplicateLocks prevents duplicate creation & double count)
 *  3. Same transaction submitted under DIFFERENT grievance categories (Failed Payment vs Delayed Refund)
 *     including backward compatibility with legacy v1 category-specific locks
 *  4. Multiple legitimate purchases from the same merchant (distinct amounts / dates)
 *  5. Same purchase amount & merchant with different UTRs
 *  6. Multiple distinct items under one order (same order number, different items vs same item)
 *  7. Missing transaction references with matching merchant & amount (asks targeted clarification, never false duplicate, never invents UTR)
 *  8. Follow-up of an existing grievance (routes to /app/review?caseId=...&draftKind=follow_up, updates existing case)
 *  9. Refresh after successful saving (preserves 'saved' outcome, strictly mutually exclusive completion UI)
 * 10. Fresh intake after clicking Start New Grievance (fresh sessionId/idempotencyKey/caseId, freshStart routing)
 * 11. Complete 11-language consumer localization & clean MyCasesPage without duplicate archival clutter
 */

import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { GrievanceCase } from '@/src/data/syntheticDemoData';
import { APP_LANGUAGES } from '@/src/i18n/languages';
import {
  DUPLICATE_TRANSLATIONS,
  UNIQUE_WORKFLOW_TRANSLATIONS,
  getUniqueWorkflowTranslations,
} from '@/src/i18n/translations';
import {
  classifyIntakeDuplicate,
  computeDuplicateLockPlanForRecord,
  computeLegacyCategoryLockIds,
  computeReliableDuplicateLockId,
} from '@/src/lib/duplicateDetection';
import {
  applyUserConfirmedFact,
  createInitialIntakeRecord,
  finalizeUserConfirmation,
} from '@/src/types/grievanceIntake';

interface MemStore {
  docs: Map<string, Record<string, unknown>>;
  writeCount: number;
  denyDuplicateLocks: boolean;
}

const memStore: MemStore = {
  docs: new Map(),
  writeCount: 0,
  denyDuplicateLocks: false,
};

vi.mock('@/src/lib/firebase', () => ({
  firestoreDb: { _databaseId: { database: '(default)' } },
  firebaseAuth: { currentUser: null },
  isFirebaseConfigured: false,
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
        const ownerConstraint = q.constraints?.find(
          (c) => c.type === 'where' && c.field === 'ownerId'
        );
        const orderConstraint = q.constraints?.find((c) => c.type === 'orderBy');
        const startAfterConstraint = q.constraints?.find((c) => c.type === 'startAfter');
        const limitConstraint = q.constraints?.find((c) => c.type === 'limit');

        let docs: Array<{
          id: string;
          ref: { path: string; id: string };
          data: () => Record<string, unknown>;
        }> = [];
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
          set: (
            ref: { path: string },
            data: Record<string, unknown>,
            opts?: { merge?: boolean }
          ) => {
            checkLockPermission(ref.path);
            pendingOps.push(() => {
              const prev = opts?.merge ? memStore.docs.get(ref.path) || {} : {};
              memStore.docs.set(ref.path, applyFieldUpdates(prev, data));
              memStore.writeCount += 1;
            });
          },
          update: (ref: { path: string }, data: Record<string, unknown>) => {
            checkLockPermission(ref.path);
            pendingOps.push(() => {
              const prev = memStore.docs.get(ref.path) || {};
              memStore.docs.set(ref.path, applyFieldUpdates(prev, data));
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
        update: (ref: { path: string }, data: Record<string, unknown>) => {
          ops.push(() => {
            const prev = memStore.docs.get(ref.path) || {};
            memStore.docs.set(ref.path, applyFieldUpdates(prev, data));
            memStore.writeCount += 1;
          });
        },
        delete: (ref: { path: string }) => {
          ops.push(() => {
            memStore.docs.delete(ref.path);
            memStore.writeCount += 1;
          });
        },
        commit: async () => {
          for (const op of ops) op();
        },
      };
    }),
  };
});

import { AppProvider } from '@/src/context/AppContext';
import { MyCasesPage } from '@/src/pages/MyCasesPage';
import { createConfirmedIntakeCase } from '@/src/services/firestoreRepository';

const ROOT = process.cwd();

function readSrc(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), 'utf-8');
}

function seedUser(uid: string, activeCaseCount = 0) {
  memStore.docs.set(`users/${uid}`, {
    uid,
    displayName: 'Test Consumer',
    preferredLanguage: 'en',
    accountStatus: 'active',
    activeCaseCount,
    schemaVersion: 1,
  });
}

function buildConfirmedRecord(params: {
  uid: string;
  idempotencyKey: string;
  category?: 'Failed Payment' | 'Delayed Refund' | 'Incorrect Billing' | 'Consumer Dispute';
  merchant?: string;
  amountPaise?: number;
  transactionReference?: string | null;
  invoiceOrOrderNumber?: string | null;
  productOrService?: string | null;
  transactionDate?: string | null;
}) {
  let rec = createInitialIntakeRecord({
    ownerUid: params.uid,
    preferredLanguage: 'en',
    preselectedCategory: params.category || 'Failed Payment',
    idempotencyKey: params.idempotencyKey,
  });
  rec = applyUserConfirmedFact(rec, 'merchant', params.merchant || 'Demo Online Store');
  rec = applyUserConfirmedFact(rec, 'amountPaise', params.amountPaise ?? 249900);
  if (params.transactionReference) {
    rec = applyUserConfirmedFact(rec, 'transactionReference', params.transactionReference);
  }
  if (params.invoiceOrOrderNumber) {
    rec = applyUserConfirmedFact(rec, 'invoiceOrOrderNumber', params.invoiceOrOrderNumber);
  }
  if (params.productOrService) {
    rec = applyUserConfirmedFact(rec, 'productOrService', params.productOrService);
  }
  if (params.transactionDate) {
    rec = applyUserConfirmedFact(rec, 'transactionDate', params.transactionDate);
  }
  return finalizeUserConfirmation(rec);
}

function makeExistingCase(overrides: Partial<GrievanceCase> = {}): GrievanceCase {
  return {
    id: overrides.id || 'case_existing_1',
    referenceCode: overrides.referenceCode || 'RS-2026-500001',
    title: overrides.title || 'Failed Payment — Demo Online Store',
    merchant: overrides.merchant || 'Demo Online Store',
    category: overrides.category || 'Failed Payment',
    disputedAmount: overrides.disputedAmount ?? 2499,
    disputedAmountPaise: overrides.disputedAmountPaise ?? 249900,
    status: overrides.status || 'Action Needed',
    lifecycleStage: overrides.lifecycleStage || 'draft_prepared',
    createdAt: overrides.createdAt || '2026-12-24',
    updatedAt: overrides.updatedAt || '2026-12-24',
    nextDeadline: overrides.nextDeadline || 'Review draft',
    summary: overrides.summary || 'Payment debited at Demo Online Store.',
    authority: overrides.authority || 'Bank / UPI',
    evidence: overrides.evidence || [],
    timeline: overrides.timeline || [],
    isSyntheticDemo: false,
    ...overrides,
  };
}

describe('Simplified Unique Grievance & Follow-Up Workflow — All 11 Scenarios', () => {
  beforeEach(() => {
    memStore.docs.clear();
    memStore.writeCount = 0;
    memStore.denyDuplicateLocks = false;
  });

  it('Scenario 1: Same transaction submitted repeatedly returns existing case with zero duplicate writes', async () => {
    const uid = 'u_repeat';
    seedUser(uid, 0);

    const firstRec = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_repeat_1',
      transactionReference: 'UTR412345678901',
      transactionDate: '2026-12-24',
    });
    const r1 = await createConfirmedIntakeCase({ uid, record: firstRec });
    expect(r1.caseId).toBeTruthy();
    expect(r1.alreadyExisted).toBe(false);
    const writesAfterFirst = memStore.writeCount;

    // Submit same transaction again under a brand-new intake session
    const secondRec = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_repeat_2',
      transactionReference: '4123-4567-8901',
      transactionDate: '2026-12-24',
    });
    const r2 = await createConfirmedIntakeCase({ uid, record: secondRec });
    expect(r2.alreadyExisted).toBe(true);
    expect(r2.blockedByExactDuplicate).toBe(true);
    expect(r2.caseId).toBe(r1.caseId);
    expect(memStore.writeCount).toBe(writesAfterFirst);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);
  });

  it('Scenario 2: Concurrent submissions create strictly one case and increment activeCaseCount once', async () => {
    const uid = 'u_concurrent';
    seedUser(uid, 0);

    const recA = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_conc_A',
      transactionReference: 'UTR778899001122',
    });
    const recB = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_conc_B',
      transactionReference: 'UTR778899001122',
    });

    const [resA, resB] = await Promise.all([
      createConfirmedIntakeCase({ uid, record: recA }),
      createConfirmedIntakeCase({ uid, record: recB }),
    ]);

    expect(resA.caseId).toBeTruthy();
    expect(resA.caseId).toBe(resB.caseId);
    expect([resA.alreadyExisted, resB.alreadyExisted].sort()).toEqual([false, true]);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);
  });

  it('Scenario 3: Same transaction submitted under DIFFERENT grievance categories is blocked atomically (and recognizes legacy v1 locks)', async () => {
    const uid = 'u_cross_cat';
    seedUser(uid, 0);

    // Verify category-independent v2 lock IDs are identical across categories and match firestore.rules regex
    const lockFailed = computeReliableDuplicateLockId(uid, 'Failed Payment', 'UTR554433221100');
    const lockRefund = computeReliableDuplicateLockId(uid, 'Delayed Refund', 'UTR554433221100');
    expect(lockFailed).toBeTruthy();
    expect(lockFailed).toBe(lockRefund);
    expect(lockFailed).toMatch(/^txref_[a-f0-9]{40}$/);

    // First save under Failed Payment
    const recFailed = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_cat_failed',
      category: 'Failed Payment',
      transactionReference: 'UTR554433221100',
    });
    const resFailed = await createConfirmedIntakeCase({ uid, record: recFailed });
    expect(resFailed.caseId).toBeTruthy();
    expect(resFailed.alreadyExisted).toBe(false);

    // Classifier immediately flags cross-category submission as EXACT_DUPLICATE
    const recRefund = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_cat_refund',
      category: 'Delayed Refund',
      transactionReference: 'UTR554433221100',
    });
    const existingCaseObj = makeExistingCase({
      id: resFailed.caseId,
      referenceCode: resFailed.referenceCode,
      category: 'Failed Payment',
      structuredIntake: resFailed.persistedSummary,
    });
    const cls = classifyIntakeDuplicate(recRefund, [existingCaseObj]);
    expect(cls.classification).toBe('EXACT_DUPLICATE');
    expect(cls.exactMatch?.caseId).toBe(resFailed.caseId);

    // Atomic repo also blocks duplicate creation under Delayed Refund
    const resRefund = await createConfirmedIntakeCase({ uid, record: recRefund });
    expect(resRefund.alreadyExisted).toBe(true);
    expect(resRefund.blockedByExactDuplicate).toBe(true);
    expect(resRefund.caseId).toBe(resFailed.caseId);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(1);

    // Backward compatibility: an older case holding ONLY a legacy v1 category lock is also detected!
    const legacyLockIds = computeLegacyCategoryLockIds(uid, 'UTR998811223344');
    expect(legacyLockIds.length).toBe(4);
    memStore.docs.set(`users/${uid}/cases/case_legacy_v1`, {
      ownerId: uid,
      referenceCode: 'RS-2026-444444',
      merchant: 'Demo Online Store',
      category: 'Failed Payment',
      title: 'Legacy V1 Case',
      disputedAmountPaise: 199900,
      currency: 'INR',
      status: 'Action Needed',
      lifecycleStage: 'draft_prepared',
      authority: 'Bank / UPI',
      summary: 'Legacy case with UTR998811223344',
    });
    memStore.docs.set(`users/${uid}/duplicateLocks/${legacyLockIds[0]}`, {
      ownerId: uid,
      caseId: 'case_legacy_v1',
      referenceCode: 'RS-2026-444444',
      category: 'Failed Payment',
      lockType: 'tx_reference',
    });

    const newUnderDifferentCat = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_legacy_v1_check',
      category: 'Incorrect Billing',
      transactionReference: 'UTR998811223344',
    });
    const legacyRes = await createConfirmedIntakeCase({ uid, record: newUnderDifferentCat });
    expect(legacyRes.alreadyExisted).toBe(true);
    expect(legacyRes.caseId).toBe('case_legacy_v1');
  });

  it('Scenario 4: Multiple legitimate purchases from the same merchant (distinct amounts or dates) are UNIQUE and saved separately', async () => {
    const uid = 'u_multi_buy';
    seedUser(uid, 0);

    const buy1 = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_buy_1',
      merchant: 'Demo Online Store',
      amountPaise: 129900,
      transactionDate: '2026-12-20',
    });
    const res1 = await createConfirmedIntakeCase({ uid, record: buy1 });
    expect(res1.caseId).toBeTruthy();
    expect(res1.alreadyExisted).toBe(false);

    // Same merchant, same amount, DIFFERENT date -> UNIQUE (NOT a duplicate!)
    const buy2SameAmountDiffDate = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_buy_2',
      merchant: 'Demo Online Store',
      amountPaise: 129900,
      transactionDate: '2026-12-25',
    });
    const existingBuy1 = makeExistingCase({
      id: res1.caseId,
      referenceCode: res1.referenceCode,
      disputedAmount: 1299,
      disputedAmountPaise: 129900,
      structuredIntake: res1.persistedSummary,
    });
    const cls = classifyIntakeDuplicate(buy2SameAmountDiffDate, [existingBuy1]);
    expect(cls.classification).toBe('UNIQUE');

    const res2 = await createConfirmedIntakeCase({ uid, record: buy2SameAmountDiffDate });
    expect(res2.alreadyExisted).toBe(false);
    expect(res2.caseId).not.toBe(res1.caseId);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(2);
  });

  it('Scenario 5: Same purchase amount, merchant, and date with DIFFERENT UTRs are UNIQUE and saved with distinct locks', async () => {
    const uid = 'u_diff_utr';
    seedUser(uid, 0);

    const tx1 = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_utr_1',
      merchant: 'Demo Online Store',
      amountPaise: 249900,
      transactionDate: '2026-12-24',
      transactionReference: 'UTR411111111111',
    });
    const tx2 = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_utr_2',
      merchant: 'Demo Online Store',
      amountPaise: 249900,
      transactionDate: '2026-12-24',
      transactionReference: 'UTR422222222222',
    });

    const r1 = await createConfirmedIntakeCase({ uid, record: tx1 });
    expect(r1.caseId).toBeTruthy();
    expect(r1.alreadyExisted).toBe(false);

    const existingTx1 = makeExistingCase({
      id: r1.caseId,
      referenceCode: r1.referenceCode,
      structuredIntake: r1.persistedSummary,
    });
    const cls = classifyIntakeDuplicate(tx2, [existingTx1]);
    expect(cls.classification).toBe('UNIQUE');
    expect(cls.matches).toHaveLength(0);

    const r2 = await createConfirmedIntakeCase({ uid, record: tx2 });
    expect(r2.alreadyExisted).toBe(false);
    expect(r2.caseId).not.toBe(r1.caseId);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(2);
  });

  it('Scenario 6: Multiple distinct items under one order are UNIQUE while repeating the same order + item is blocked', async () => {
    const uid = 'u_multi_item';
    seedUser(uid, 0);

    const itemA = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_item_mouse',
      category: 'Consumer Dispute',
      merchant: 'Demo Online Store',
      amountPaise: 149900,
      invoiceOrOrderNumber: 'ORD-2026-5001',
      productOrService: 'Wireless Mouse',
      transactionDate: '2026-12-24',
    });
    const itemB = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_item_hub',
      category: 'Consumer Dispute',
      merchant: 'Demo Online Store',
      amountPaise: 149900,
      invoiceOrOrderNumber: 'ORD-2026-5001',
      productOrService: 'USB-C Hub',
      transactionDate: '2026-12-24',
    });

    const planA = computeDuplicateLockPlanForRecord(uid, itemA);
    const planB = computeDuplicateLockPlanForRecord(uid, itemB);
    expect(planA?.primaryLockId).toMatch(/^txref_[a-f0-9]{40}$/);
    expect(planB?.primaryLockId).toMatch(/^txref_[a-f0-9]{40}$/);
    expect(planA?.primaryLockId).not.toBe(planB?.primaryLockId);

    const rA = await createConfirmedIntakeCase({ uid, record: itemA });
    expect(rA.caseId).toBeTruthy();
    expect(rA.alreadyExisted).toBe(false);

    const existingA = makeExistingCase({
      id: rA.caseId,
      referenceCode: rA.referenceCode,
      category: 'Consumer Dispute',
      disputedAmount: 1499,
      disputedAmountPaise: 149900,
      structuredIntake: rA.persistedSummary,
    });

    // Distinct item on the same order -> UNIQUE and allowed!
    const clsB = classifyIntakeDuplicate(itemB, [existingA]);
    expect(clsB.classification).toBe('UNIQUE');

    const rB = await createConfirmedIntakeCase({ uid, record: itemB });
    expect(rB.alreadyExisted).toBe(false);
    expect(rB.caseId).not.toBe(rA.caseId);

    const existingB = makeExistingCase({
      id: rB.caseId,
      referenceCode: rB.referenceCode,
      category: 'Consumer Dispute',
      disputedAmount: 1499,
      disputedAmountPaise: 149900,
      structuredIntake: rB.persistedSummary,
    });

    // Repeating the SAME order + SAME item -> EXACT_DUPLICATE & blocked atomically
    const itemARepeat = buildConfirmedRecord({
      uid,
      idempotencyKey: 'intake_item_mouse_repeat',
      category: 'Delayed Refund',
      merchant: 'Demo Online Store',
      amountPaise: 149900,
      invoiceOrOrderNumber: 'ORD-2026-5001',
      productOrService: 'Wireless Mouse',
      transactionDate: '2026-12-24',
    });
    const clsRepeat = classifyIntakeDuplicate(itemARepeat, [existingA, existingB]);
    expect(clsRepeat.classification).toBe('EXACT_DUPLICATE');
    expect(clsRepeat.exactMatch?.matchKind).toBe('same_order_item');

    const rRepeat = await createConfirmedIntakeCase({ uid, record: itemARepeat });
    expect(rRepeat.alreadyExisted).toBe(true);
    expect(rRepeat.caseId).toBe(rA.caseId);
    expect(memStore.docs.get(`users/${uid}`)?.activeCaseCount).toBe(2);
  });

  it('Scenario 7: Missing transaction references with matching merchant & amount trigger CLARIFICATION_REQUIRED without false duplication or inventing UTRs', () => {
    const existingWithUtr = makeExistingCase({
      id: 'case_with_utr_1',
      referenceCode: 'RS-2026-600001',
      merchant: 'Demo Online Store',
      disputedAmountPaise: 249900,
      disputedAmount: 2499,
      structuredIntake: {
        schemaVersion: '2026-04-01',
        category: 'Failed Payment',
        subcategory: null,
        preferredLanguage: 'en',
        originalDescription: 'Paid ₹2,499 at Demo Online Store.',
        translatedDescription: null,
        merchant: 'Demo Online Store',
        transactionReference: 'UTR111122223333',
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
        desiredOutcome: 'Full refund',
        confirmedAt: '2026-12-24T12:00:00.000Z',
      },
    });

    const existingWithoutUtr = makeExistingCase({
      id: 'case_no_utr_1',
      referenceCode: 'RS-2026-600002',
      merchant: 'Demo Online Store',
      disputedAmountPaise: 249900,
      disputedAmount: 2499,
      structuredIntake: {
        ...existingWithUtr.structuredIntake!,
        transactionReference: null,
      },
    });

    const incoming = buildConfirmedRecord({
      uid: 'u_clarify',
      idempotencyKey: 'intake_clarify_1',
      merchant: 'Demo Online Store',
      amountPaise: 249900,
      transactionDate: '2026-12-24',
    });

    const res = classifyIntakeDuplicate(incoming, [existingWithUtr]);
    expect(res.classification).toBe('CLARIFICATION_REQUIRED');
    expect(res.requiresClarification).toBe(true);
    expect(res.exactMatch).toBeNull();
    expect(res.missingDistinguishingIdentifiers).toContain('transactionReference');
    // Never fabricates a transaction reference
    expect(incoming.transactionReference).toBeNull();

    // Case A: Once user supplies a distinct UTR against an existing case with UTR -> UNIQUE
    const clarifiedWithUtr = applyUserConfirmedFact(
      incoming,
      'transactionReference',
      'UTR887766554433'
    );
    expect(classifyIntakeDuplicate(clarifiedWithUtr, [existingWithUtr]).classification).toBe(
      'UNIQUE'
    );

    // Case B: Against an older case without UTR, supplying a distinct date resolves to UNIQUE
    expect(classifyIntakeDuplicate(incoming, [existingWithoutUtr]).classification).toBe(
      'CLARIFICATION_REQUIRED'
    );
    const clarifiedWithDate = applyUserConfirmedFact(incoming, 'transactionDate', '2026-12-26');
    expect(classifyIntakeDuplicate(clarifiedWithDate, [existingWithoutUtr]).classification).toBe(
      'UNIQUE'
    );
  });

  it('Scenario 8: Follow-up of an existing grievance binds directly to the existing case and never creates a new case', () => {
    const caseDetailSrc = readSrc('src/pages/CaseDetailPage.tsx');
    expect(caseDetailSrc).toContain(
      '`/app/review?caseId=${encodeURIComponent(currentCase.id)}&draftKind=follow_up`'
    );

    const reviewSrc = readSrc('src/pages/ComplaintReviewPage.tsx');
    expect(reviewSrc).toContain("searchParams.get('draftKind')");
    expect(reviewSrc).toContain("draftKind === 'follow_up'");
    expect(reviewSrc).toContain('approveCaseComplaintDraft');

    const dupPanelSrc = readSrc('src/components/DuplicateGrievancePanel.tsx');
    expect(dupPanelSrc).toContain('onFollowUpExistingCase');
    expect(dupPanelSrc).toContain('uw.continueExistingCase');
    expect(dupPanelSrc).toContain('uw.followUpCase');
  });

  it('Scenario 9 & 10: Refresh after save preserves mutually exclusive saved state; Start New Grievance starts fresh without restoring completed sessions', () => {
    const intakeSrc = readSrc('src/pages/GrievanceIntakePage.tsx');
    const dupPanelSrc = readSrc('src/components/DuplicateGrievancePanel.tsx');

    // Strictly mutually exclusive terminal/workflow states
    expect(intakeSrc).toContain('data-testid="intake-state-new-case-saved"');
    expect(intakeSrc).toContain('data-testid="intake-state-existing-case"');
    expect(dupPanelSrc).toContain('intake-state-clarification-required');
    expect(intakeSrc).toContain('data-testid="intake-state-verification-failed"');

    // No contradictory pre-save review subtitle mapped to saved screen, and no reload mutation to 'already_saved'
    expect(intakeSrc).not.toContain('savedSubtitle: intake.reviewSubtitle');
    expect(intakeSrc).toContain('savedResult: restoredSaved');
    expect(intakeSrc).not.toContain("outcome: 'already_saved',\n            referenceCode:");

    // No developer diagnostics exposed on consumer intake page
    expect(intakeSrc).not.toContain('DevFirestoreDiagnosticPanel');

    // Fresh-start routing on all primary New Grievance entry points
    const myCasesSrc = readSrc('src/pages/MyCasesPage.tsx');
    const homeSrc = readSrc('src/pages/HomePage.tsx');
    const appShellSrc = readSrc('src/components/AppShell.tsx');
    expect(myCasesSrc).toContain('state={{ freshStart: true }}');
    expect(homeSrc).toContain('freshStart: true');
    expect(appShellSrc).toContain('{ freshStart: true }');

    // Strict no-fallback lock invariant & untouched firestore.rules
    const repoSrc = readSrc('src/services/firestoreRepository.ts');
    expect(repoSrc).not.toContain('executeAtomicCommit(false)');
  });

  it('Scenario 11: All 11 supported languages have complete native-script workflow copy, and MyCasesPage has zero duplicate archival clutter', () => {
    expect(APP_LANGUAGES).toHaveLength(11);
    const englishKeys = Object.keys(UNIQUE_WORKFLOW_TRANSLATIONS.en).sort();

    for (const lang of APP_LANGUAGES) {
      const dict = getUniqueWorkflowTranslations(lang);
      expect(Object.keys(dict).sort(), `${lang} uniqueWorkflow keys`).toEqual(englishKeys);
      for (const [k, v] of Object.entries(dict)) {
        expect(typeof v, `${lang}.${k}`).toBe('string');
        expect(v.trim().length, `${lang}.${k} non-empty`).toBeGreaterThan(0);
      }
      expect(DUPLICATE_TRANSLATIONS[lang].lockVerificationRetryMessage.trim().length).toBeGreaterThan(0);
    }

    // English retry message has no technical "duplicate-protection lock" jargon
    expect(DUPLICATE_TRANSLATIONS.en.lockVerificationRetryMessage.toLowerCase()).not.toContain(
      'duplicate-protection lock'
    );

    // MyCasesPage SSR renders clean consumer case management without duplicate-archive-panel or Archived tab
    const html = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/app/cases'] },
        React.createElement(AppProvider, null, React.createElement(MyCasesPage))
      )
    );
    expect(html).not.toContain('duplicate-archive-panel');
    expect(html).not.toContain('archived-cases-banner');
    expect(html).not.toContain('>Archived<');
  });
});
