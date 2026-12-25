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

  it('covers all 7 collections declared in revised firebase-blueprint.json', () => {
    const paths = Object.keys(blueprint.firestore);
    expect(paths).toEqual([
      '/users/{userId}',
      '/users/{userId}/cases/{caseId}',
      '/users/{userId}/cases/{caseId}/complaints/{complaintId}',
      '/users/{userId}/cases/{caseId}/approvals/{approvalId}',
      '/users/{userId}/cases/{caseId}/evidence/{evidenceId}',
      '/users/{userId}/cases/{caseId}/timeline/{entryId}',
      '/users/{userId}/notifications/{notificationId}',
    ]);

    expect(rulesText).toContain('match /users/{userId}');
    expect(rulesText).toContain('match /cases/{caseId}');
    expect(rulesText).toContain('match /complaints/{complaintId}');
    expect(rulesText).toContain('match /approvals/{approvalId}');
    expect(rulesText).toContain('match /evidence/{evidenceId}');
    expect(rulesText).toContain('match /timeline/{entryId}');
    expect(rulesText).toContain('match /notifications/{notificationId}');
  });

  it('synchronizes every property across all 7 entities between firebase-blueprint.json and firestore.rules', () => {
    const entities = [
      'UserProfile',
      'GrievanceCase',
      'ComplaintDraft',
      'ApprovalRecord',
      'EvidenceItem',
      'TimelineEntry',
      'NotificationItem',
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
    // 1. Verified email required on sensitive reads (cases, complaints, approvals, evidence, timeline, notifications)
    const verifiedListMatches = rulesText.match(/allow list: if isVerifiedOwner\(userId\)/g) || [];
    expect(verifiedListMatches.length).toBe(6);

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
    expect(listLines.length).toBe(7);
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
});
