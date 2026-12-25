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
  type FieldValue,
} from 'firebase/firestore';
import { firebaseAuth, firestoreDb } from '@/src/lib/firebase';
import type { AppLanguage } from '@/src/theme/tokens';
import type {
  CaseStatus,
  EvidenceItem,
  GrievanceCase,
  NotificationItem,
  TimelineEntry,
} from '@/src/data/syntheticDemoData';
import { rupeesToPaise } from '@/src/lib/utils';

export enum OperationType {
  CREATE = 'create',
  UPDATE = 'update',
  DELETE = 'delete',
  LIST = 'list',
  GET = 'get',
  WRITE = 'write',
}

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationType;
  path: string | null;
  authInfo: {
    userId: string | undefined;
    email: string | null | undefined;
    emailVerified: boolean | undefined;
    isAnonymous: boolean | undefined;
    tenantId: string | null | undefined;
    providerInfo: {
      providerId: string;
      displayName: string | null;
      email: string | null;
      photoUrl: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationType,
  path: string | null
): never {
  const currentUser = firebaseAuth?.currentUser;
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: currentUser?.uid,
      email: currentUser?.email,
      emailVerified: currentUser?.emailVerified,
      isAnonymous: currentUser?.isAnonymous,
      tenantId: currentUser?.tenantId,
      providerInfo:
        currentUser?.providerData.map((provider) => ({
          providerId: provider.providerId,
          displayName: provider.displayName,
          email: provider.email,
          photoUrl: provider.photoURL,
        })) || [],
    },
    operationType,
    path,
  };
  throw new Error(JSON.stringify(errInfo));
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
  | 'independently_verified_resolution';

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

  try {
    const snap = await getDoc(ref);
    if (snap.exists()) {
      return snap.data() as FirestoreUserProfile;
    }

    const payload = {
      uid: params.uid,
      displayName: params.displayName.slice(0, 120),
      email: params.email,
      accountStatus: 'active' as const,
      activeCaseCount: 0,
      language: params.preferredLanguage,
      appearance: params.appearanceMode,
      accessibility: params.accessibility,
      privacy: params.privacy,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
    await setDoc(ref, payload);
    return {
      ...payload,
      createdAt: undefined,
      updatedAt: undefined,
    };
  } catch (error) {
    handleFirestoreError(error, OperationType.WRITE, path);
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
  if (updates.displayName !== undefined) mapped.displayName = updates.displayName.slice(0, 120);
  if (updates.preferredLanguage !== undefined) mapped.language = updates.preferredLanguage;
  if (updates.appearanceMode !== undefined) mapped.appearance = updates.appearanceMode;
  if (updates.accessibility !== undefined) mapped.accessibility = updates.accessibility;
  if (updates.privacy !== undefined) mapped.privacy = updates.privacy;

  try {
    await updateDoc(doc(db, 'users', uid), mapped);
  } catch (error) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }
}

export async function listUserCases(uid: string, maxItems = 25): Promise<GrievanceCase[]> {
  const db = requireDb();
  const path = `users/${uid}/cases`;
  try {
    const q = query(
      collection(db, 'users', uid, 'cases'),
      where('ownerId', '==', uid),
      orderBy('updatedAt', 'desc'),
      limit(Math.min(Math.max(1, maxItems), 50))
    );
    const snap = await getDocs(q);
    const results: GrievanceCase[] = [];

    for (const caseDoc of snap.docs) {
      const data = caseDoc.data();
      const [evSnap, tlSnap] = await Promise.all([
        getDocs(
          query(
            collection(db, 'users', uid, 'cases', caseDoc.id, 'evidence'),
            where('ownerId', '==', uid),
            orderBy('createdAt', 'desc'),
            limit(25)
          )
        ),
        getDocs(
          query(
            collection(db, 'users', uid, 'cases', caseDoc.id, 'timeline'),
            where('ownerId', '==', uid),
            orderBy('createdAt', 'asc'),
            limit(50)
          )
        ),
      ]);

      const evidence: EvidenceItem[] = evSnap.docs.map((d) => {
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
        };
      });

      const timeline: TimelineEntry[] = tlSnap.docs.map((d) => {
        const tl = d.data();
        return {
          id: d.id,
          date: formatTimestampLabel(tl.createdAt),
          title: String(tl.title || ''),
          actor: mapTimelineActorToUI(String(tl.actor || 'user')),
          rawActor: String(tl.actor || 'user'),
          verificationLevel: String(tl.verificationLevel || 'user_reported'),
          detail: String(tl.detail || ''),
        };
      });

      const disputedAmountPaise = Number(data.disputedAmountPaise || 0);
      results.push({
        id: caseDoc.id,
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
        latestApprovalId:
          typeof data.latestApprovalId === 'string' ? data.latestApprovalId : null,
        createdAt: formatTimestampLabel(data.createdAt),
        updatedAt: formatTimestampLabel(data.updatedAt),
        nextDeadline:
          data.followUpDueAt instanceof Timestamp
            ? `${formatTimestampLabel(data.followUpDueAt)} · ${String(data.deadlineNote || 'Follow-up due')}`
            : String(data.deadlineNote || 'Pending user review'),
        summary: String(data.summary || ''),
        authority: String(data.authority || ''),
        evidence,
        timeline,
        isSyntheticDemo: false,
      });
    }

    return results;
  } catch (error) {
    handleFirestoreError(error, OperationType.LIST, path);
  }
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
    handleFirestoreError(error, OperationType.CREATE, path);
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
    handleFirestoreError(error, OperationType.UPDATE, path);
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

export async function listUserNotifications(
  uid: string,
  maxItems = 30
): Promise<NotificationItem[]> {
  const db = requireDb();
  const path = `users/${uid}/notifications`;
  try {
    const q = query(
      collection(db, 'users', uid, 'notifications'),
      where('ownerId', '==', uid),
      orderBy('createdAt', 'desc'),
      limit(Math.min(Math.max(1, maxItems), 50))
    );
    const snap = await getDocs(q);
    return snap.docs.map((d) => {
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
    handleFirestoreError(error, OperationType.LIST, path);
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
