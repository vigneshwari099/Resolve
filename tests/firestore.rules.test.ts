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
});
