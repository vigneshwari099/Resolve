import fs from 'node:fs';
import path from 'node:path';
import {
  assertFails,
  assertSucceeds,
  initializeTestEnvironment,
  type RulesTestEnvironment,
} from '@firebase/rules-unit-testing';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  orderBy,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

const PROJECT_ID = 'resolve-ai-6a70f';
const RULES_PATH = path.resolve(process.cwd(), 'firestore.rules');

let testEnv: RulesTestEnvironment;

const ALICE_UID = 'alice_uid_001';
const BOB_UID = 'bob_uid_002';

function aliceDb(emailVerified = true) {
  return testEnv
    .authenticatedContext(ALICE_UID, {
      email: 'alice@example.com',
      email_verified: emailVerified,
    })
    .firestore();
}

function bobDb(emailVerified = true) {
  return testEnv
    .authenticatedContext(BOB_UID, {
      email: 'bob@example.com',
      email_verified: emailVerified,
    })
    .firestore();
}

function unauthDb() {
  return testEnv.unauthenticatedContext().firestore();
}

function validProfile(uid: string, email: string) {
  return {
    uid,
    displayName: 'Alice Krishnan',
    email,
    accountStatus: 'active',
    activeCaseCount: 0,
    language: 'en',
    appearance: 'light',
    accessibility: {
      reducedMotion: false,
      highContrast: false,
      largeText: false,
    },
    privacy: {
      autoMaskPII: true,
      keepVoiceTranscripts: false,
    },
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function validCase(uid: string) {
  return {
    ownerId: uid,
    referenceCode: 'RS-2026-4819',
    merchant: 'AeroLink Domestic Airways',
    category: 'Delayed Refund',
    title: 'Cancelled Bengaluru-Chennai flight refund overdue',
    disputedAmountPaise: 1485000,
    currency: 'INR',
    status: 'Action Needed',
    lifecycleStage: 'draft_prepared',
    authority: 'AeroLink Nodal Grievance Officer',
    summary: 'Flight AL-412 cancelled by airline; refund not received within 7 working days.',
    followUpDueAt: Timestamp.fromDate(new Date('2026-12-31T00:00:00Z')),
    deadlineNote: 'Initial 5-day follow-up window',
    latestComplaintVersion: 0,
    latestApprovedVersion: 0,
    resolutionSource: 'none',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

function validEvidence(uid: string, caseId: string, name = 'receipt.pdf') {
  return {
    ownerId: uid,
    caseId,
    name,
    fileType: 'pdf',
    mimeType: 'application/pdf',
    sizeBytes: 120_000,
    processingStatus: 'pending',
    extractionSource: 'none',
    cloudSynced: false,
    referencedInApprovedComplaint: false,
    createdAt: serverTimestamp(),
  };
}

function validComplaintDraft(uid: string, caseId: string, version = 1, attachmentIds: string[] = []) {
  return {
    ownerId: uid,
    caseId,
    version,
    draftKind: version === 1 ? 'initial' : 'follow_up',
    recipient: 'Nodal Grievance Officer, AeroLink Airways',
    subject: 'Formal Grievance: Overdue refund of INR 14,850 (PNR AL8942)',
    body: 'Dear Nodal Officer, my flight AL-412 was cancelled and my INR 14,850 refund has not been credited within the statutory 7-day DGCA window.',
    attachmentIds,
    status: 'draft',
    createdAt: serverTimestamp(),
    updatedAt: serverTimestamp(),
  };
}

async function createProfileAndCase(db: ReturnType<typeof aliceDb>, uid: string, caseId: string) {
  const userRef = doc(db, 'users', uid);
  const caseRef = doc(db, 'users', uid, 'cases', caseId);
  await assertSucceeds(setDoc(userRef, validProfile(uid, `${uid}@example.com`)));
  const batch = writeBatch(db);
  batch.set(caseRef, validCase(uid));
  batch.update(userRef, {
    activeCaseCount: increment(1),
    lastCaseMutationId: caseId,
    updatedAt: serverTimestamp(),
  });
  await assertSucceeds(batch.commit());
  return { userRef, caseRef };
}

beforeAll(async () => {
  testEnv = await initializeTestEnvironment({
    projectId: PROJECT_ID,
    firestore: {
      rules: fs.readFileSync(RULES_PATH, 'utf8'),
      host: '127.0.0.1',
      port: 8080,
    },
  });
});

beforeEach(async () => {
  await testEnv.clearFirestore();
});

afterAll(async () => {
  if (testEnv) {
    await testEnv.cleanup();
  }
});

describe('Phase 2B Final Hardened Firestore Security Rules (Firebase Emulator Executable Suite)', () => {
  it('blocks unauthenticated access and requires verified email for sensitive reads and writes', async () => {
    const dbUnauth = unauthDb();
    await assertFails(getDoc(doc(dbUnauth, 'users', ALICE_UID)));
    await assertFails(setDoc(doc(dbUnauth, 'users', ALICE_UID), validProfile(ALICE_UID, 'alice@example.com')));

    // Unverified owner may create/read own profile, but CANNOT read or create sensitive cases
    await assertSucceeds(
      setDoc(doc(aliceDb(false), 'users', ALICE_UID), validProfile(ALICE_UID, 'alice@example.com'))
    );
    await assertSucceeds(getDoc(doc(aliceDb(false), 'users', ALICE_UID)));
    await assertFails(
      getDocs(query(collection(aliceDb(false), 'users', ALICE_UID, 'cases'), where('ownerId', '==', ALICE_UID)))
    );

    // Cross-user access denied
    await assertFails(getDoc(doc(bobDb(true), 'users', ALICE_UID)));
    await assertFails(getDocs(collection(aliceDb(true), 'users')));
  });

  it('enforces INR 1 crore (1,000,000,000 paise) ceiling and atomic case creation counter', async () => {
    const db = aliceDb(true);
    const userRef = doc(db, 'users', ALICE_UID);
    await assertSucceeds(setDoc(userRef, validProfile(ALICE_UID, 'alice@example.com')));

    // Standalone case create without incrementing activeCaseCount must FAIL
    await assertFails(setDoc(doc(db, 'users', ALICE_UID, 'cases', 'case_orphan'), validCase(ALICE_UID)));

    // Disputed amount > 1,000,000,000 paise (> INR 1 crore) must FAIL
    const overCapBatch = writeBatch(db);
    overCapBatch.set(doc(db, 'users', ALICE_UID, 'cases', 'case_over'), {
      ...validCase(ALICE_UID),
      disputedAmountPaise: 1_000_000_001,
    });
    overCapBatch.update(userRef, {
      activeCaseCount: increment(1),
      lastCaseMutationId: 'case_over',
      updatedAt: serverTimestamp(),
    });
    await assertFails(overCapBatch.commit());
  });

  it('validates EVERY attachment ID (0..4) belongs to same user/case and blocks deletion once approved', async () => {
    const db = aliceDb(true);
    const { caseRef } = await createProfileAndCase(db, ALICE_UID, 'case_1');

    // Create 2 owned evidence docs under case_1
    const ev1Ref = doc(db, 'users', ALICE_UID, 'cases', 'case_1', 'evidence', 'ev_1');
    const ev2Ref = doc(db, 'users', ALICE_UID, 'cases', 'case_1', 'evidence', 'ev_2');
    await assertSucceeds(setDoc(ev1Ref, validEvidence(ALICE_UID, 'case_1', 'one.pdf')));
    await assertSucceeds(setDoc(ev2Ref, validEvidence(ALICE_UID, 'case_1', 'two.pdf')));

    // Invalid 2nd attachment ID (non-existent or foreign case) MUST FAIL
    const badAttachBatch = writeBatch(db);
    badAttachBatch.set(
      doc(db, 'users', ALICE_UID, 'cases', 'case_1', 'complaints', 'v1'),
      validComplaintDraft(ALICE_UID, 'case_1', 1, ['ev_1', 'does_not_exist'])
    );
    badAttachBatch.update(caseRef, { latestComplaintVersion: 1, updatedAt: serverTimestamp() });
    await assertFails(badAttachBatch.commit());

    // Non-deterministic complaint ID ('complaint_v1' instead of 'v1') MUST FAIL
    const badIdBatch = writeBatch(db);
    badIdBatch.set(
      doc(db, 'users', ALICE_UID, 'cases', 'case_1', 'complaints', 'complaint_v1'),
      validComplaintDraft(ALICE_UID, 'case_1', 1, ['ev_1'])
    );
    badIdBatch.update(caseRef, { latestComplaintVersion: 1, updatedAt: serverTimestamp() });
    await assertFails(badIdBatch.commit());

    // Valid deterministic v1 with 2 owned attachments SUCCEEDS
    const v1Ref = doc(db, 'users', ALICE_UID, 'cases', 'case_1', 'complaints', 'v1');
    const goodDraftBatch = writeBatch(db);
    goodDraftBatch.set(v1Ref, validComplaintDraft(ALICE_UID, 'case_1', 1, ['ev_1', 'ev_2']));
    goodDraftBatch.update(caseRef, { latestComplaintVersion: 1, updatedAt: serverTimestamp() });
    await assertSucceeds(goodDraftBatch.commit());

    // Orphaned approval (without locking evidence & updating case) MUST FAIL
    const approvalRef = doc(db, 'users', ALICE_UID, 'cases', 'case_1', 'approvals', 'v1');
    await assertFails(
      setDoc(approvalRef, {
        ownerId: ALICE_UID,
        caseId: 'case_1',
        complaintId: 'v1',
        complaintVersion: 1,
        draftKind: 'initial',
        recipient: 'Nodal Grievance Officer, AeroLink Airways',
        subject: 'Formal Grievance: Overdue refund of INR 14,850 (PNR AL8942)',
        body: 'Dear Nodal Officer, my flight AL-412 was cancelled and my INR 14,850 refund has not been credited within the statutory 7-day DGCA window.',
        attachmentIds: ['ev_1', 'ev_2'],
        approvalStatement: 'User confirmed draft v1 accuracy.',
        proofScope: 'user_client_approval',
        approvedAt: serverTimestamp(),
      })
    );

    // Atomic approval locking complaint v1 + ev_1 + ev_2 + parent case SUCCEEDS
    const approveBatch = writeBatch(db);
    approveBatch.update(v1Ref, { status: 'approved', updatedAt: serverTimestamp() });
    approveBatch.update(ev1Ref, { referencedInApprovedComplaint: true, lockedByApprovalId: 'v1' });
    approveBatch.update(ev2Ref, { referencedInApprovedComplaint: true, lockedByApprovalId: 'v1' });
    approveBatch.set(approvalRef, {
      ownerId: ALICE_UID,
      caseId: 'case_1',
      complaintId: 'v1',
      complaintVersion: 1,
      draftKind: 'initial',
      recipient: 'Nodal Grievance Officer, AeroLink Airways',
      subject: 'Formal Grievance: Overdue refund of INR 14,850 (PNR AL8942)',
      body: 'Dear Nodal Officer, my flight AL-412 was cancelled and my INR 14,850 refund has not been credited within the statutory 7-day DGCA window.',
      attachmentIds: ['ev_1', 'ev_2'],
      approvalStatement: 'User confirmed draft v1 accuracy.',
      proofScope: 'user_client_approval',
      approvedAt: serverTimestamp(),
    });
    approveBatch.update(caseRef, {
      status: 'In Progress',
      lifecycleStage: 'user_approved',
      latestApprovedVersion: 1,
      latestApprovalId: 'v1',
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(approveBatch.commit());

    // Deleting evidence referenced by approved complaint MUST FAIL on active account
    await assertFails(deleteDoc(ev1Ref));
    await assertFails(deleteDoc(ev2Ref));

    // Unbound case export without exporting complaints/v1 MUST FAIL
    await assertFails(
      updateDoc(caseRef, { lifecycleStage: 'exported', updatedAt: serverTimestamp() })
    );

    // Bound atomic export of complaints/v1 + case SUCCEEDS
    const exportBatch = writeBatch(db);
    exportBatch.update(v1Ref, {
      status: 'exported',
      exportedAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
    exportBatch.update(caseRef, {
      lifecycleStage: 'exported',
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(exportBatch.commit());

    // Forged independently verified response MUST FAIL
    await assertFails(
      updateDoc(caseRef, {
        lifecycleStage: 'response_received_independently_verified',
        updatedAt: serverTimestamp(),
      })
    );

    // Forward progression exported -> submission_reported_by_user -> response_received_user_reported SUCCEEDS
    await assertSucceeds(
      updateDoc(caseRef, {
        lifecycleStage: 'submission_reported_by_user',
        submissionReportedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(
      updateDoc(caseRef, {
        lifecycleStage: 'response_received_user_reported',
        updatedAt: serverTimestamp(),
      })
    );

    // Backward jump response_received_user_reported -> exported MUST FAIL
    await assertFails(
      updateDoc(caseRef, { lifecycleStage: 'exported', updatedAt: serverTimestamp() })
    );
  });

  it('prevents premature profile deletion while cases remain and supports resumable atomic purge', async () => {
    const db = aliceDb(true);
    const { userRef, caseRef } = await createProfileAndCase(db, ALICE_UID, 'case_del_1');

    // Transition active -> pending_deletion
    await assertSucceeds(
      updateDoc(userRef, {
        accountStatus: 'pending_deletion',
        deletionRequestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );

    // Premature profile deletion while activeCaseCount == 1 MUST FAIL
    await assertFails(deleteDoc(userRef));

    // Deleting case atomically with activeCaseCount - 1 SUCCEEDS, then profile deletion SUCCEEDS
    const delCaseBatch = writeBatch(db);
    delCaseBatch.delete(caseRef);
    delCaseBatch.update(userRef, {
      activeCaseCount: increment(-1),
      lastCaseMutationId: 'case_del_1',
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(delCaseBatch.commit());
    await assertSucceeds(deleteDoc(userRef));
  });

  it('supports Phase 3A atomic 3-doc creation (case + activeCaseCount + timeline), idempotency getDoc, duplicate prevention, and owner-scoped list queries', async () => {
    const alice = aliceDb(true);
    const bob = bobDb(true);
    const unverifiedAlice = aliceDb(false);
    const unauth = unauthDb();

    const userRef = doc(alice, 'users', ALICE_UID);
    const deterministicCaseId = 'case_intake_abcdef0123456789abcdef01';
    const caseRef = doc(alice, 'users', ALICE_UID, 'cases', deterministicCaseId);
    const timelineRef = doc(
      alice,
      'users',
      ALICE_UID,
      'cases',
      deterministicCaseId,
      'timeline',
      'intake_confirmed_v1'
    );

    // Bootstrap active user profile (as done for users who registered under deny-all rules)
    await assertSucceeds(setDoc(userRef, validProfile(ALICE_UID, 'alice@example.com')));

    // 1. Positive owner idempotency pre-check on non-existent deterministic caseId SUCCEEDS
    const preSnap = await assertSucceeds(getDoc(caseRef));
    expect(preSnap.exists()).toBe(false);

    // 2. Unauthenticated, unverified, and cross-user idempotency probes MUST FAIL
    await assertFails(getDoc(doc(unauth, 'users', ALICE_UID, 'cases', deterministicCaseId)));
    await assertFails(getDoc(doc(unverifiedAlice, 'users', ALICE_UID, 'cases', deterministicCaseId)));
    await assertFails(getDoc(doc(bob, 'users', ALICE_UID, 'cases', deterministicCaseId)));

    // 3. Single atomic writeBatch: case + activeCaseCount increment + lastCaseMutationId + intake_confirmed_v1 timeline SUCCEEDS
    const atomicBatch = writeBatch(alice);
    atomicBatch.set(caseRef, validCase(ALICE_UID));
    atomicBatch.update(userRef, {
      activeCaseCount: increment(1),
      lastCaseMutationId: deterministicCaseId,
      updatedAt: serverTimestamp(),
    });
    atomicBatch.set(timelineRef, {
      ownerId: ALICE_UID,
      caseId: deterministicCaseId,
      actor: 'user',
      verificationLevel: 'user_reported',
      title: 'Grievance intake confirmed by user',
      detail: 'RESOLVE_INTAKE_V1:{"schemaVersion":"3a.v1","category":"Delayed Refund"}',
      createdAt: serverTimestamp(),
    });
    await assertSucceeds(atomicBatch.commit());

    // 4. Duplicate prevention: second atomic create with same deterministicCaseId MUST FAIL
    const dupBatch = writeBatch(alice);
    dupBatch.set(caseRef, validCase(ALICE_UID));
    dupBatch.update(userRef, {
      activeCaseCount: increment(1),
      lastCaseMutationId: deterministicCaseId,
      updatedAt: serverTimestamp(),
    });
    dupBatch.set(timelineRef, {
      ownerId: ALICE_UID,
      caseId: deterministicCaseId,
      actor: 'user',
      verificationLevel: 'user_reported',
      title: 'Grievance intake confirmed by user',
      detail: 'RESOLVE_INTAKE_V1:{"schemaVersion":"3a.v1","category":"Delayed Refund"}',
      createdAt: serverTimestamp(),
    });
    await assertFails(dupBatch.commit());

    // 5. Orphaned timeline create without an existing/created parent case MUST FAIL
    await assertFails(
      setDoc(
        doc(alice, 'users', ALICE_UID, 'cases', 'case_missing_parent', 'timeline', 'intake_confirmed_v1'),
        {
          ownerId: ALICE_UID,
          caseId: 'case_missing_parent',
          actor: 'user',
          verificationLevel: 'user_reported',
          title: 'Orphaned timeline entry',
          detail: 'Should be rejected because parent case does not exist after write',
          createdAt: serverTimestamp(),
        }
      )
    );

    // 6. Owner-scoped My Cases / Recent Cases list queries SUCCEED; cross-user & unverified list queries MUST FAIL
    const casesSnap = await assertSucceeds(
      getDocs(
        query(
          collection(alice, 'users', ALICE_UID, 'cases'),
          where('ownerId', '==', ALICE_UID),
          orderBy('updatedAt', 'desc'),
          limit(25)
        )
      )
    );
    expect(casesSnap.size).toBe(1);

    const tlSnap = await assertSucceeds(
      getDocs(
        query(
          collection(alice, 'users', ALICE_UID, 'cases', deterministicCaseId, 'timeline'),
          where('ownerId', '==', ALICE_UID),
          orderBy('createdAt', 'asc'),
          limit(50)
        )
      )
    );
    expect(tlSnap.size).toBe(1);

    await assertFails(
      getDocs(
        query(
          collection(bob, 'users', ALICE_UID, 'cases'),
          where('ownerId', '==', ALICE_UID),
          orderBy('updatedAt', 'desc'),
          limit(25)
        )
      )
    );
    await assertFails(
      getDocs(
        query(
          collection(unverifiedAlice, 'users', ALICE_UID, 'cases'),
          where('ownerId', '==', ALICE_UID),
          orderBy('updatedAt', 'desc'),
          limit(25)
        )
      )
    );
    await assertFails(
      getDocs(
        query(
          collection(unauth, 'users', ALICE_UID, 'cases'),
          where('ownerId', '==', ALICE_UID),
          orderBy('updatedAt', 'desc'),
          limit(25)
        )
      )
    );
  });

  it('reverts active-account hard deletion and enforces non-destructive duplicate archival rules (blocks self-ref, cycles, cross-user, and approved/resolved cases)', async () => {
    const alice = aliceDb(true);
    const bob = bobDb(true);

    // Bootstrap Alice with 2 unapproved draft cases (dup_a, dup_b) + evidence + timeline, and Bob with 1 case
    const aliceUserRef = doc(alice, 'users', ALICE_UID);
    const bobUserRef = doc(bob, 'users', BOB_UID);
    await assertSucceeds(setDoc(aliceUserRef, validProfile(ALICE_UID, 'alice@example.com')));
    await assertSucceeds(setDoc(bobUserRef, validProfile(BOB_UID, 'bob@example.com')));

    const dupARef = doc(alice, 'users', ALICE_UID, 'cases', 'case_dup_a');
    const dupBRef = doc(alice, 'users', ALICE_UID, 'cases', 'case_dup_b');
    const dupATimelineRef = doc(alice, 'users', ALICE_UID, 'cases', 'case_dup_a', 'timeline', 'intake_confirmed_v1');
    const dupAEvidenceRef = doc(alice, 'users', ALICE_UID, 'cases', 'case_dup_a', 'evidence', 'ev_keep_1');

    const createA = writeBatch(alice);
    createA.set(dupARef, validCase(ALICE_UID));
    createA.update(aliceUserRef, {
      activeCaseCount: increment(1),
      lastCaseMutationId: 'case_dup_a',
      updatedAt: serverTimestamp(),
    });
    createA.set(dupATimelineRef, {
      ownerId: ALICE_UID,
      caseId: 'case_dup_a',
      actor: 'user',
      verificationLevel: 'user_reported',
      title: 'Grievance intake confirmed by user',
      detail: 'Initial draft A',
      createdAt: serverTimestamp(),
    });
    await assertSucceeds(createA.commit());
    await assertSucceeds(setDoc(dupAEvidenceRef, validEvidence(ALICE_UID, 'case_dup_a', 'upi.pdf')));

    const createB = writeBatch(alice);
    createB.set(dupBRef, validCase(ALICE_UID));
    createB.update(aliceUserRef, {
      activeCaseCount: increment(1),
      lastCaseMutationId: 'case_dup_b',
      updatedAt: serverTimestamp(),
    });
    await assertSucceeds(createB.commit());

    // 1. Active-account hard deletion of cases and timeline MUST FAIL
    const activeDeleteBatch = writeBatch(alice);
    activeDeleteBatch.delete(dupATimelineRef);
    activeDeleteBatch.delete(dupARef);
    activeDeleteBatch.update(aliceUserRef, {
      activeCaseCount: increment(-1),
      lastCaseMutationId: 'case_dup_a',
      updatedAt: serverTimestamp(),
    });
    await assertFails(activeDeleteBatch.commit());
    await assertFails(deleteDoc(dupATimelineRef));

    // 2. Self-reference archival MUST FAIL
    await assertFails(
      updateDoc(dupARef, {
        status: 'Archived',
        lifecycleStage: 'archived_duplicate',
        archivedAt: serverTimestamp(),
        archiveReason: 'duplicate_draft',
        duplicateOfCaseId: 'case_dup_a',
        updatedAt: serverTimestamp(),
      })
    );

    // 3. Missing / invalid retained target MUST FAIL
    await assertFails(
      updateDoc(dupARef, {
        status: 'Archived',
        lifecycleStage: 'archived_duplicate',
        archivedAt: serverTimestamp(),
        archiveReason: 'duplicate_draft',
        duplicateOfCaseId: 'case_nonexistent_target',
        updatedAt: serverTimestamp(),
      })
    );

    // 4. Same-batch mutual cycle (A -> B and B -> A) MUST FAIL
    const cycleBatch = writeBatch(alice);
    cycleBatch.update(dupARef, {
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      archivedAt: serverTimestamp(),
      archiveReason: 'duplicate_draft',
      duplicateOfCaseId: 'case_dup_b',
      updatedAt: serverTimestamp(),
    });
    cycleBatch.update(dupBRef, {
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      archivedAt: serverTimestamp(),
      archiveReason: 'duplicate_draft',
      duplicateOfCaseId: 'case_dup_a',
      updatedAt: serverTimestamp(),
    });
    await assertFails(cycleBatch.commit());

    // 5. Cross-user archival by Bob MUST FAIL
    await assertFails(
      updateDoc(doc(bob, 'users', ALICE_UID, 'cases', 'case_dup_a'), {
        status: 'Archived',
        lifecycleStage: 'archived_duplicate',
        archivedAt: serverTimestamp(),
        archiveReason: 'duplicate_draft',
        duplicateOfCaseId: 'case_dup_b',
        updatedAt: serverTimestamp(),
      })
    );

    // 6. Valid atomic non-destructive archival of dup_a -> dup_b + audit timeline entry SUCCEEDS
    const archiveBatch = writeBatch(alice);
    archiveBatch.update(dupARef, {
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      archivedAt: serverTimestamp(),
      archiveReason: 'duplicate_draft',
      duplicateOfCaseId: 'case_dup_b',
      deadlineNote: 'Archived as duplicate of RS-2026-4819',
      updatedAt: serverTimestamp(),
    });
    archiveBatch.set(
      doc(alice, 'users', ALICE_UID, 'cases', 'case_dup_a', 'timeline', 'archived_duplicate_v1'),
      {
        ownerId: ALICE_UID,
        caseId: 'case_dup_a',
        actor: 'user',
        verificationLevel: 'user_reported',
        title: 'Archived as duplicate draft',
        detail: 'User approved archiving duplicate draft while retaining case_dup_b.',
        createdAt: serverTimestamp(),
      }
    );
    await assertSucceeds(archiveBatch.commit());

    // 7. Sequential archive cycle (dup_b -> already-archived dup_a) MUST FAIL
    await assertFails(
      updateDoc(dupBRef, {
        status: 'Archived',
        lifecycleStage: 'archived_duplicate',
        archivedAt: serverTimestamp(),
        archiveReason: 'duplicate_draft',
        duplicateOfCaseId: 'case_dup_a',
        updatedAt: serverTimestamp(),
      })
    );

    // 8. Archived case is terminal: further updates and active-account evidence deletion MUST FAIL
    await assertFails(
      updateDoc(dupARef, {
        status: 'Action Needed',
        lifecycleStage: 'draft_prepared',
        updatedAt: serverTimestamp(),
      })
    );
    await assertFails(deleteDoc(dupAEvidenceRef));

    // 9. Evidence and timeline remain readable and preserved
    expect((await assertSucceeds(getDoc(dupAEvidenceRef))).exists()).toBe(true);
    expect((await assertSucceeds(getDoc(dupATimelineRef))).exists()).toBe(true);
  });

  it('reproduces the exact two-document runTransaction (RS-2026-684359 retain, RS-2026-879227 archive) and denies invalid variants', async () => {
    const alice = aliceDb(true);
    const aliceUserRef = doc(alice, 'users', ALICE_UID);
    const keepCaseId = 'case_intake_684359_demo';
    const archiveCaseId = 'case_intake_879227_demo';
    const keepRef = doc(alice, 'users', ALICE_UID, 'cases', keepCaseId);
    const archiveRef = doc(alice, 'users', ALICE_UID, 'cases', archiveCaseId);
    const archiveTimelineRef = doc(
      alice,
      'users',
      ALICE_UID,
      'cases',
      archiveCaseId,
      'timeline',
      'archived_duplicate_v1'
    );

    await assertSucceeds(setDoc(aliceUserRef, validProfile(ALICE_UID, 'alice@example.com')));

    // Create two matching Failed Payment / Demo Online Store / INR 2499 draft cases atomically
    const seedCase = async (caseId: string, referenceCode: string, nextCount: number) => {
      const b = writeBatch(alice);
      b.set(doc(alice, 'users', ALICE_UID, 'cases', caseId), {
        ...validCase(ALICE_UID),
        referenceCode,
        merchant: 'Demo Online Store',
        category: 'Failed Payment',
        title: 'Failed Payment — Demo Online Store',
        disputedAmountPaise: 249900,
      });
      b.update(aliceUserRef, {
        activeCaseCount: nextCount,
        lastCaseMutationId: caseId,
        updatedAt: serverTimestamp(),
      });
      b.set(
        doc(alice, 'users', ALICE_UID, 'cases', caseId, 'timeline', 'intake_confirmed_v1'),
        {
          ownerId: ALICE_UID,
          caseId,
          title: 'Grievance intake confirmed by user',
          actor: 'user',
          verificationLevel: 'user_reported',
          detail: 'Confirmed Failed Payment details for Demo Online Store.',
          createdAt: serverTimestamp(),
        }
      );
      await assertSucceeds(b.commit());
    };

    await seedCase(keepCaseId, 'RS-2026-684359', 1);
    await seedCase(archiveCaseId, 'RS-2026-879227', 2);

    // Invalid 1: Using human-readable referenceCode instead of actual Firestore document ID MUST FAIL
    await assertFails(
      runTransaction(alice, async (tx) => {
        await Promise.all([tx.get(archiveRef), tx.get(keepRef), tx.get(aliceUserRef)]);
        tx.update(archiveRef, {
          status: 'Archived',
          lifecycleStage: 'archived_duplicate',
          archivedAt: serverTimestamp(),
          archiveReason: 'duplicate_draft',
          duplicateOfCaseId: 'RS-2026-684359',
          deadlineNote: 'Archived as duplicate of RS-2026-684359',
          updatedAt: serverTimestamp(),
        });
        tx.set(archiveTimelineRef, {
          ownerId: ALICE_UID,
          caseId: archiveCaseId,
          title: 'Archived as duplicate draft',
          actor: 'user',
          verificationLevel: 'user_reported',
          detail: 'User approved archiving this duplicate draft while retaining case RS-2026-684359.',
          createdAt: serverTimestamp(),
        });
      })
    );

    // Invalid 2: Archiving without atomic timeline/archived_duplicate_v1 MUST FAIL
    await assertFails(
      runTransaction(alice, async (tx) => {
        await Promise.all([tx.get(archiveRef), tx.get(keepRef), tx.get(aliceUserRef)]);
        tx.update(archiveRef, {
          status: 'Archived',
          lifecycleStage: 'archived_duplicate',
          archivedAt: serverTimestamp(),
          archiveReason: 'duplicate_draft',
          duplicateOfCaseId: keepCaseId,
          updatedAt: serverTimestamp(),
        });
      })
    );

    // Invalid 3: Decrementing activeCaseCount during active-account archival MUST FAIL
    await assertFails(
      runTransaction(alice, async (tx) => {
        await Promise.all([tx.get(archiveRef), tx.get(keepRef), tx.get(aliceUserRef)]);
        tx.update(archiveRef, {
          status: 'Archived',
          lifecycleStage: 'archived_duplicate',
          archivedAt: serverTimestamp(),
          archiveReason: 'duplicate_draft',
          duplicateOfCaseId: keepCaseId,
          updatedAt: serverTimestamp(),
        });
        tx.set(archiveTimelineRef, {
          ownerId: ALICE_UID,
          caseId: archiveCaseId,
          title: 'Archived as duplicate draft',
          actor: 'user',
          verificationLevel: 'user_reported',
          detail: 'User approved archiving this duplicate draft while retaining case RS-2026-684359.',
          createdAt: serverTimestamp(),
        });
        tx.update(aliceUserRef, {
          activeCaseCount: 1,
          lastCaseMutationId: archiveCaseId,
          updatedAt: serverTimestamp(),
        });
      })
    );

    // Valid: Exact two-document runTransaction (case update + timeline/archived_duplicate_v1) SUCCEEDS
    await assertSucceeds(
      runTransaction(alice, async (tx) => {
        await Promise.all([tx.get(archiveRef), tx.get(keepRef), tx.get(aliceUserRef)]);
        tx.update(archiveRef, {
          status: 'Archived',
          lifecycleStage: 'archived_duplicate',
          archivedAt: serverTimestamp(),
          archiveReason: 'duplicate_draft',
          duplicateOfCaseId: keepCaseId,
          deadlineNote: 'Archived as duplicate of RS-2026-684359',
          updatedAt: serverTimestamp(),
        });
        tx.set(archiveTimelineRef, {
          ownerId: ALICE_UID,
          caseId: archiveCaseId,
          title: 'Archived as duplicate draft',
          actor: 'user',
          verificationLevel: 'user_reported',
          detail:
            'User approved archiving this duplicate draft while retaining case RS-2026-684359. Existing evidence and timeline history remain preserved.',
          createdAt: serverTimestamp(),
        });
      })
    );

    // Verify stored-record activeCaseCount remained 2 and both timeline entries exist
    const userAfter = await assertSucceeds(getDoc(aliceUserRef));
    expect(userAfter.data()?.activeCaseCount).toBe(2);
    expect((await assertSucceeds(getDoc(archiveTimelineRef))).exists()).toBe(true);
  });

  it('enforces atomic owner-scoped duplicateLocks uniqueness, immutability, cross-user isolation, and pending_deletion cleanup', async () => {
    const alice = aliceDb(true);
    const bob = bobDb(true);
    const aliceUserRef = doc(alice, 'users', ALICE_UID);
    const caseId1 = 'case_lock_tx_1';
    const caseId2 = 'case_lock_tx_2';
    const validLockId = 'txref_0123456789abcdef0123456789abcdef01234567';
    const lockRefAlice = doc(alice, 'users', ALICE_UID, 'duplicateLocks', validLockId);
    const lockRefBob = doc(bob, 'users', ALICE_UID, 'duplicateLocks', validLockId);

    await assertSucceeds(setDoc(aliceUserRef, validProfile(ALICE_UID, 'alice@example.com')));

    // 1. Null-safe get on nonexistent lock ID succeeds for verified owner, fails for Bob
    expect((await assertSucceeds(getDoc(lockRefAlice))).exists()).toBe(false);
    await assertFails(getDoc(lockRefBob));

    // 2. Orphan lock creation without matching parent case MUST FAIL
    await assertFails(
      setDoc(lockRefAlice, {
        ownerId: ALICE_UID,
        caseId: caseId1,
        referenceCode: 'RS-2026-500001',
        fingerprintKind: 'tx_reference_v1',
        category: 'Failed Payment',
        createdAt: serverTimestamp(),
      })
    );

    // 3. Invalid lockId format (e.g. raw UTR instead of txref_<40-hex>) MUST FAIL
    await assertFails(
      setDoc(doc(alice, 'users', ALICE_UID, 'duplicateLocks', 'UTR1234567890'), {
        ownerId: ALICE_UID,
        caseId: caseId1,
        referenceCode: 'RS-2026-500001',
        fingerprintKind: 'tx_reference_v1',
        category: 'Failed Payment',
        createdAt: serverTimestamp(),
      })
    );

    // 4. Atomic 4-write creation (case + user counter + timeline + duplicateLock) SUCCEEDS
    const b1 = writeBatch(alice);
    b1.set(doc(alice, 'users', ALICE_UID, 'cases', caseId1), {
      ...validCase(ALICE_UID),
      referenceCode: 'RS-2026-500001',
      category: 'Failed Payment',
    });
    b1.update(aliceUserRef, {
      activeCaseCount: 1,
      lastCaseMutationId: caseId1,
      updatedAt: serverTimestamp(),
    });
    b1.set(doc(alice, 'users', ALICE_UID, 'cases', caseId1, 'timeline', 'intake_confirmed_v1'), {
      ownerId: ALICE_UID,
      caseId: caseId1,
      title: 'Grievance intake confirmed by user',
      actor: 'user',
      verificationLevel: 'user_reported',
      detail: 'Confirmed details.',
      createdAt: serverTimestamp(),
    });
    b1.set(lockRefAlice, {
      ownerId: ALICE_UID,
      caseId: caseId1,
      referenceCode: 'RS-2026-500001',
      fingerprintKind: 'tx_reference_v1',
      category: 'Failed Payment',
      createdAt: serverTimestamp(),
    });
    await assertSucceeds(b1.commit());

    // 5. Updating or overwriting an existing lock (e.g. second tab trying to claim same UTR) MUST FAIL
    await assertFails(
      setDoc(lockRefAlice, {
        ownerId: ALICE_UID,
        caseId: caseId2,
        referenceCode: 'RS-2026-500002',
        fingerprintKind: 'tx_reference_v1',
        category: 'Failed Payment',
        createdAt: serverTimestamp(),
      })
    );

    // 6. Active-account deletion of duplicateLock MUST FAIL
    await assertFails(deleteDoc(lockRefAlice));

    // 7. Deletion succeeds ONLY after accountStatus transitions to pending_deletion
    await assertSucceeds(
      updateDoc(aliceUserRef, {
        accountStatus: 'pending_deletion',
        deletionRequestedAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      })
    );
    await assertSucceeds(deleteDoc(lockRefAlice));
  });
});

