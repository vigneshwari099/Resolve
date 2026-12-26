import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = process.cwd();
const rulesText = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
const blueprint = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8'));
const indexes = JSON.parse(fs.readFileSync(path.join(ROOT, 'firestore.indexes.json'), 'utf8'));

describe('Phase 2B Firestore Rules & Blueprint Structural Consistency (Static — NOT Emulator Execution)', () => {
  it('uses rules_version = 2, balanced braces, and top-level default-deny catch-all', () => {
    expect(rulesText).toContain("rules_version = '2';");
    let depth = 0;
    for (const ch of rulesText) {
      if (ch === '{') depth++;
      if (ch === '}') depth--;
    }
    expect(depth).toBe(0);
    expect(rulesText).toMatch(/match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;\s*\}/);
  });

  it('covers all 8 collections declared in revised firebase-blueprint.json', () => {
    const paths = Object.keys(blueprint.firestore);
    expect(paths).toEqual([
      '/users/{userId}',
      '/users/{userId}/cases/{caseId}',
      '/users/{userId}/cases/{caseId}/complaints/{complaintId}',
      '/users/{userId}/cases/{caseId}/approvals/{approvalId}',
      '/users/{userId}/cases/{caseId}/evidence/{evidenceId}',
      '/users/{userId}/cases/{caseId}/timeline/{entryId}',
      '/users/{userId}/notifications/{notificationId}',
      '/users/{userId}/duplicateLocks/{lockId}',
    ]);

    expect(rulesText).toContain('match /users/{userId}');
    expect(rulesText).toContain('match /cases/{caseId}');
    expect(rulesText).toContain('match /complaints/{complaintId}');
    expect(rulesText).toContain('match /approvals/{approvalId}');
    expect(rulesText).toContain('match /evidence/{evidenceId}');
    expect(rulesText).toContain('match /timeline/{entryId}');
    expect(rulesText).toContain('match /notifications/{notificationId}');
    expect(rulesText).toContain('match /duplicateLocks/{lockId}');
  });

  it('synchronizes every property across all 8 entities between firebase-blueprint.json and firestore.rules', () => {
    const entities = [
      'UserProfile',
      'GrievanceCase',
      'ComplaintDraft',
      'ApprovalRecord',
      'EvidenceItem',
      'TimelineEntry',
      'NotificationItem',
      'DuplicateLock',
    ];
    for (const entityName of entities) {
      const entity = blueprint.entities[entityName];
      expect(entity).toBeDefined();
      for (const propName of Object.keys(entity.properties)) {
        expect(rulesText).toContain(`'${propName}'`);
      }
    }
  });

  it('enforces all Phase 2B final security hardening patches', () => {
    // 1. Verified email required on sensitive reads (cases, complaints, approvals, evidence, timeline, notifications, duplicateLocks)
    const verifiedListMatches = rulesText.match(/allow list: if isVerifiedOwner\(userId\)/g) || [];
    expect(verifiedListMatches.length).toBe(7);

    // 2. Validates EVERY attachment slot 0..4 (same user & same case) + uniqueness + max 5
    expect(rulesText).toContain('listVal.size() <= 5');
    expect(rulesText).toContain('listVal.toSet().size() == listVal.size()');
    for (let i = 0; i < 5; i++) {
      expect(rulesText).toContain(`isOwnedCaseEvidence(userId, caseId, listVal[${i}])`);
      expect(rulesText).toContain(`isOwnedEvidenceLockedAfter(userId, caseId, listVal[${i}])`);
    }

    // 3. Prevents deletion of evidence referenced by approved complaints
    expect(rulesText).toContain('existing().referencedInApprovedComplaint == false');
    expect(rulesText).toContain('incoming().referencedInApprovedComplaint == true');

    // 4. Deterministic complaint/approval IDs ('v1'..'v100') and atomic version allocation
    expect(rulesText).toContain("docId == ('v' + string(versionNum))");
    expect(rulesText).toContain(
      'incoming().version == get(caseDocPath(userId, caseId)).data.latestComplaintVersion + 1'
    );
    expect(rulesText).toContain(
      'getAfter(caseDocPath(userId, caseId)).data.latestComplaintVersion == incoming().version'
    );

    // 5. Prevents orphaned approval records & binds case approval/export to complaint docs
    expect(rulesText).toContain('approvalMatchesComplaintAndCaseAfter');
    expect(rulesText).toContain("parentCase.lifecycleStage == 'user_approved'");
    expect(rulesText).toContain(
      "getAfter(complaintDocPath(userId, caseId, incoming().latestApprovalId)).data.status == 'approved'"
    );
    expect(rulesText).toContain(
      "getAfter(complaintDocPath(userId, caseId, existing().latestApprovalId)).data.status == 'exported'"
    );

    // 6. Distinguishes user-reported vs independently verified responses on cases & timeline
    expect(rulesText).toContain("'response_received_user_reported'");
    expect(rulesText).toContain("'response_received_independently_verified'");
    expect(rulesText).toContain("incoming().lifecycleStage == 'response_received_user_reported'");
    expect(rulesText).toContain("data.actor in ['user', 'user_reported_merchant']");
    expect(rulesText).toContain("data.verificationLevel == 'user_reported'");

    // 7. Corrected monetary cap: 1,000,000,000 paise = INR 1 crore (1 INR = 100 paise)
    expect(rulesText).toContain('data.disputedAmountPaise <= 1000000000');
    expect(rulesText).not.toContain('10000000000');

    // 8. Resumable deletion & premature profile deletion safeguard via activeCaseCount
    expect(rulesText).toContain('existing().activeCaseCount == 0');
    expect(rulesText).toContain('incoming().activeCaseCount == existing().activeCaseCount + 1');
    expect(rulesText).toContain('incoming().activeCaseCount == existing().activeCaseCount - 1');
    expect(rulesText).not.toContain('storagePath');

    // 9. Every allow list rule is either false or verified owner-scoped
    const listLines = rulesText.match(/allow list:[^;]+;/g) || [];
    expect(listLines.length).toBe(8);
    for (const line of listLines) {
      expect(
        line.includes('if false') ||
          (line.includes('isVerifiedOwner(userId)') &&
            line.includes('resource.data.ownerId == request.auth.uid'))
      ).toBe(true);
    }
  });

  it('declares composite indexes for all 6 owner-scoped subcollections', () => {
    const groups = new Set(
      indexes.indexes.map((idx: { collectionGroup: string }) => idx.collectionGroup)
    );
    expect(groups.has('cases')).toBe(true);
    expect(groups.has('complaints')).toBe(true);
    expect(groups.has('approvals')).toBe(true);
    expect(groups.has('evidence')).toBe(true);
    expect(groups.has('timeline')).toBe(true);
    expect(groups.has('notifications')).toBe(true);
  });

  it('supports atomic Phase 3A case + timeline creation and verified-owner idempotency checks without weakening security', () => {
    // Narrowly scoped post-write parent case helpers using existsAfter() and getAfter()
    expect(rulesText).toContain('function parentCaseExistsAndOwnedAfter(userId, caseId)');
    expect(rulesText).toContain('existsAfter(caseDocPath(userId, caseId))');
    expect(rulesText).toContain('getAfter(caseDocPath(userId, caseId)).data.ownerId == request.auth.uid');
    expect(rulesText).toContain('function parentCaseIsOpenAfter(userId, caseId)');
    expect(rulesText).toContain("!(get(caseDocPath(userId, caseId)).data.status in ['Resolved', 'Archived'])");
    expect(rulesText).toContain("!(getAfter(caseDocPath(userId, caseId)).data.status in ['Resolved', 'Archived'])");

    // Timeline create supports atomic create/archive/resolve audit entries while blocking already closed cases
    expect(rulesText).toContain('&& parentCaseExistsAndOwnedAfter(userId, caseId)');
    expect(rulesText).toContain('&& (parentCaseIsOpen(userId, caseId) || parentCaseIsOpenAfter(userId, caseId))');
    expect(rulesText).toContain('&& parentCaseIsOpen(userId, caseId)');

    // Verified-owner-only null-safe getDoc on deterministic caseId
    expect(rulesText).toContain('&& (resource == null || existing().ownerId == request.auth.uid);');
  });

  it('reverts active-account hard deletions and enforces strictly validated non-destructive duplicate archival', () => {
    // 1. Active-account hard deletion permissions are completely reverted
    expect(rulesText).not.toContain('parentCaseIsCleanableDraft');
    expect(rulesText).not.toContain('Action E: Atomic case count decrement for active-account');

    // cases/{caseId} allow delete strictly requires pending_deletion + atomic activeCaseCount - 1
    const caseDeleteMatch = rulesText.match(/match \/cases\/\{caseId\}[\s\S]*?allow delete:([^;]+);/);
    expect(caseDeleteMatch).not.toBeNull();
    expect(caseDeleteMatch![1]).toContain('isAccountPendingDeletion(userId)');
    expect(caseDeleteMatch![1]).not.toContain('isAccountActive(userId)');

    // timeline/{entryId} allow delete strictly requires pending_deletion
    const timelineDeleteMatch = rulesText.match(/match \/timeline\/\{entryId\}[\s\S]*?allow delete:([^;]+);/);
    expect(timelineDeleteMatch).not.toBeNull();
    expect(timelineDeleteMatch![1]).toContain('isAccountPendingDeletion(userId)');
    expect(timelineDeleteMatch![1]).not.toContain('isAccountActive(userId)');

    // 2. Non-destructive archive metadata and strict target validation (blocks self-ref, cross-user, and cycles)
    expect(rulesText).toContain('function isUnapprovedDraftCaseData(data)');
    expect(rulesText).toContain("&& data.status == 'Action Needed'");
    expect(rulesText).toContain("&& data.lifecycleStage == 'draft_prepared'");
    expect(rulesText).toContain('&& data.latestComplaintVersion == 0');
    expect(rulesText).toContain('&& data.latestApprovedVersion == 0');
    expect(rulesText).toContain("&& !('latestApprovalId' in data)");
    expect(rulesText).toContain('function isValidRetainedDuplicateTargetData(beforeData, afterData)');
    expect(rulesText).toContain('function isValidRetainedDuplicateTarget(userId, caseId, targetCaseId)');
    expect(rulesText).toContain('&& targetCaseId != caseId');
    expect(rulesText).toContain("&& beforeData.status != 'Archived'");
    expect(rulesText).toContain("&& afterData.status != 'Archived'");
    expect(rulesText).toContain("&& (!('lifecycleStage' in beforeData) || beforeData.lifecycleStage != 'archived_duplicate')");
    expect(rulesText).toContain("&& (!('lifecycleStage' in afterData) || afterData.lifecycleStage != 'archived_duplicate')");
    expect(rulesText).toContain("&& !('duplicateOfCaseId' in beforeData)");
    expect(rulesText).toContain("&& !('duplicateOfCaseId' in afterData)");
    expect(rulesText).toContain('function isArchiveAuditTimelineTransitionData(beforeData, afterData)');
    expect(rulesText).toContain('function isArchiveAuditTimelineTransition(userId, caseId)');
    const archiveTransitionDataMatch = rulesText.match(
      /function isArchiveAuditTimelineTransitionData\(beforeData, afterData\)\s*\{([\s\S]*?)\n\s*\}/
    );
    expect(archiveTransitionDataMatch).not.toBeNull();
    expect(archiveTransitionDataMatch![1]).toContain("&& 'archivedAt' in afterData");
    expect(archiveTransitionDataMatch![1]).toContain('&& afterData.archivedAt is timestamp');
    expect(archiveTransitionDataMatch![1]).not.toContain('afterData.archivedAt == request.time');

    // 2b. Verify access-limit optimization: each archive helper evaluates get() and getAfter() at most once
    const retainedHelperMatch = rulesText.match(
      /function isValidRetainedDuplicateTarget\(userId, caseId, targetCaseId\)\s*\{([\s\S]*?)\n\s*\}/
    );
    expect(retainedHelperMatch).not.toBeNull();
    expect((retainedHelperMatch![1].match(/\bget\(/g) ?? []).length).toBe(1);
    expect((retainedHelperMatch![1].match(/\bgetAfter\(/g) ?? []).length).toBe(1);
    expect((retainedHelperMatch![1].match(/\bexists\(/g) ?? []).length).toBe(1);
    expect((retainedHelperMatch![1].match(/\bexistsAfter\(/g) ?? []).length).toBe(1);

    const timelineHelperMatch = rulesText.match(
      /function isArchiveAuditTimelineTransition\(userId, caseId\)\s*\{([\s\S]*?)\n\s*\}/
    );
    expect(timelineHelperMatch).not.toBeNull();
    expect((timelineHelperMatch![1].match(/\bget\(/g) ?? []).length).toBe(1);
    expect((timelineHelperMatch![1].match(/\bgetAfter\(/g) ?? []).length).toBe(1);
    expect((timelineHelperMatch![1].match(/\bexists\(/g) ?? []).length).toBe(1);
    expect((timelineHelperMatch![1].match(/\bexistsAfter\(/g) ?? []).length).toBe(1);

    // 3. Dedicated Action H archival update branch & isValidDuplicateArchiveUpdate + terminal lock on Archived cases
    expect(rulesText).toContain(
      'function isValidDuplicateArchiveUpdate(userId, caseId, beforeData, afterData)'
    );
    expect(rulesText).toContain('&& isUnapprovedDraftCaseData(beforeData)');
    expect(rulesText).toContain("&& afterData.status == 'Archived'");
    expect(rulesText).toContain("&& afterData.lifecycleStage == 'archived_duplicate'");
    expect(rulesText).toContain('&& afterData.archivedAt == request.time');
    expect(rulesText).toContain('&& afterData.updatedAt == request.time');
    expect(rulesText).toContain("&& afterData.archiveReason == 'duplicate_draft'");
    expect(rulesText).toContain('&& isValidGrievanceCase(afterData, userId)');
    expect(rulesText).toContain(
      '&& isValidRetainedDuplicateTarget(userId, caseId, afterData.duplicateOfCaseId)'
    );
    expect(rulesText).toContain('&& hasNewArchiveTimelineAfter(userId, caseId)');
    expect(rulesText).toContain("allow update: if incoming().status == 'Archived'");
    expect(rulesText).toContain(
      '&& isValidDuplicateArchiveUpdate(userId, caseId, existing(), incoming());'
    );
    expect(rulesText).toContain("allow update: if incoming().status != 'Archived'");
    expect(rulesText).toContain("&& !(existing().status in ['Resolved', 'Archived'])");
    expect(rulesText).toContain('&& isArchiveAuditTimelineTransition(userId, caseId)');

    // 4. Approved complaint/approval immutability remains untouched
    expect(rulesText).toContain('allow update: if false;');
  });

  it('enforces owner-scoped immutable hashed duplicateLocks bound to new cases with pending_deletion-only cleanup', () => {
    expect(rulesText).toContain('function isValidDuplicateLockId(lockId)');
    expect(rulesText).toContain("lockId.matches('^txref_[a-f0-9]{40}$')");
    expect(rulesText).toContain('function isValidDuplicateLock(data, userId)');
    expect(rulesText).toContain("data.fingerprintKind == 'tx_reference_v1'");
    expect(rulesText).toContain('function duplicateLockMatchesNewCase(data, afterData)');
    expect(rulesText).toContain('function isValidDuplicateLockCaseAfter(data, userId)');
    expect(rulesText).toContain('!exists(caseDocPath(userId, data.caseId))');
    expect(rulesText).toContain("afterData.status == 'Action Needed'");
    expect(rulesText).toContain("afterData.lifecycleStage == 'draft_prepared'");
    expect(rulesText).toContain('afterData.createdAt == request.time');

    const lockValidatorMatch = rulesText.match(
      /function isValidDuplicateLock\(data, userId\)\s*\{([\s\S]*?)\n\s*\}/
    );
    expect(lockValidatorMatch).not.toBeNull();
    expect(lockValidatorMatch![1]).not.toContain('Defective / Wrong Product');
    expect(lockValidatorMatch![1]).not.toContain('Service Quality');

    const lockBlockMatch = rulesText.match(/match \/duplicateLocks\/\{lockId\}\s*\{([\s\S]*?)\n\s{6}\}/);
    expect(lockBlockMatch).not.toBeNull();
    const lockBlock = lockBlockMatch![1];
    expect(lockBlock).toContain('(resource == null || existing().ownerId == request.auth.uid)');
    expect(lockBlock).toContain('allow update: if false;');
    expect(lockBlock).toContain('isAccountPendingDeletion(userId)');
    expect(lockBlock).toContain('isValidDuplicateLockCaseAfter(incoming(), userId)');
  });
});

