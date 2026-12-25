# RESOLVE AI — Firestore & Auth Security Specification (Phase 2B Final Hardened)

## 1. Firestore Security Invariants

1. **Tenant Isolation & Default Deny**: Catch-all `match /{document=**} { allow read, write: if false; }`. Every collection under `/users/{userId}` validates both `{userId} == request.auth.uid` and `ownerId == request.auth.uid`. Listing `/users` is disabled.
2. **Verified-Email Enforcement on Sensitive Reads & Writes**:
   - Reading (`get`, `list`) or writing cases, complaints, approvals, evidence, timeline entries, and notifications strictly requires `request.auth.token.email_verified == true`.
   - Only `/users/{userId}` `get`/`create`/`update` (preferences & deletion initiation) remain accessible to the unverified owner so onboarding and email verification flows work cleanly.
3. **Full Attachment Validation & Approval-Locked Evidence**:
   - `attachmentIds` is strictly bounded to **max 5 unique IDs** (`list.size() <= 5 && list.toSet().size() == list.size()`).
   - **Every** element (`0..4`) is verified to exist under the exact same user and case (`exists(evidenceDocPath(userId, caseId, id))`, `ownerId == request.auth.uid`, `caseId == caseId`).
   - During atomic approval, every referenced evidence document must transition one-way `referencedInApprovedComplaint: false -> true` with `lockedByApprovalId == 'v{N}'`.
   - Active-account evidence deletion requires `processingStatus == 'pending' && extractionSource == 'none' && referencedInApprovedComplaint == false && parentCaseIsOpen`, preventing deletion of evidence referenced by approved complaints.
4. **Deterministic Complaint Version IDs, Atomic Version Allocation & Anti-Orphan Approvals**:
   - Complaint and approval IDs must match `v{version}` (`^v([1-9][0-9]?|100)$`).
   - Creating `complaints/v{N}` requires `version == case.latestComplaintVersion + 1` atomically with updating `case.latestComplaintVersion = N`.
   - Creating `approvals/v{N}` requires atomically matching `complaints/v{N}` (`status == 'approved'`, identical content and attachments), locking every referenced evidence doc, and advancing `case.lifecycleStage = 'user_approved'`, `latestApprovedVersion = N`, `latestApprovalId = 'v{N}'`.
   - Exporting `complaints/v{N}` (`approved -> exported`) is atomically bound to advancing `case.lifecycleStage` (`user_approved -> exported`).
5. **Strict Forward Case Lifecycle & Distinguished Response Verification**:
   - Client-permitted transitions follow a strict forward state machine: `draft_prepared` -> `user_approved` -> `exported` -> `submission_reported_by_user` -> `response_received_user_reported` -> `user_confirmed_resolution` (terminal), with new draft versions (`v2+`) allowed to re-enter `user_approved` for follow-ups/escalations.
   - `submission_independently_confirmed`, `response_received_independently_verified`, and `independently_verified_resolution` (plus `resolutionSource: 'independently_verified'`) are strictly blocked for client SDKs.
   - Timeline entries remain strictly split between client-allowed `actor in ['user', 'user_reported_merchant']` (`verificationLevel == 'user_reported'`) and server-only verified actors.
6. **Integer Paise & Monetary Arithmetic**:
   - `disputedAmountPaise` is enforced as an integer in `0..1,000,000,000` paise.
   - Exact conversion: `1 INR = 100 paise`, therefore `1,000,000,000 paise = INR 1,00,00,000 (INR 1 crore)`. (By contrast, `10,000,000,000 paise = INR 10,00,00,000 = INR 10 crore`.)
7. **Resumable Account Deletion & Spark Limitation Disclosure**:
   - `/users/{userId}` tracks `activeCaseCount` atomically paired with `lastCaseMutationId` on every case `create` (`+1`) and `pending_deletion` case `delete` (`-1`).
   - `/users/{userId}` `delete` strictly requires `accountStatus == 'pending_deletion' && activeCaseCount == 0`, preventing premature profile deletion while top-level case documents still exist.
   - **Disclosed Spark Client-Side Limitation**: Without a trusted Admin SDK backend (Cloud Functions / Cloud Run with Firestore & Auth IAM), Firestore Security Rules cannot enumerate nested subcollections (`complaints`, `approvals`, `evidence`, `timeline`) before a parent case is deleted, nor guarantee atomic Firebase Auth `deleteUser()` if a client disconnects between Firestore deletion and Auth deletion. Full atomic erasure requires a trusted server-side deletion worker.

## 2. Server-Side Firebase ID Token Verification & Revocation Disclosure

- `server/authMiddleware.ts` uses `firebase-admin/auth` `verifyIdToken(idToken, false)` with `projectId: 'resolve-ai-6a70f'`.
- This verifies RS256 signatures against Google's public JWKS keys, `aud`, `iss`, `exp`, `iat`, and `email_verified === true` with zero IAM service account credentials.
- **Explicit Limitation (`checkRevoked = false`)**: Local signature verification does **not** query Firebase Auth for revoked refresh tokens or disabled user accounts. A previously issued ID token remains valid until its natural expiry (maximum 1 hour). Real-time revocation and disabled-account enforcement requires `verifyIdToken(idToken, true)` with IAM credentials (`firebaseauth.users.get`).
