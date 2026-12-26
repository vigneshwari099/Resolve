import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AppLanguage } from '@/src/theme/tokens';
import { getLanguageDefinition, isValidAppLanguage } from '@/src/i18n/languages';
import { getAccountUiTranslations, getDuplicateTranslations } from '@/src/i18n/translations';
import { validateDisplayName } from '@/src/lib/userDisplay';
import {
  SYNTHETIC_CASES,
  SYNTHETIC_INVESTIGATION,
  SYNTHETIC_NOTIFICATIONS,
  type EvidenceItem,
  type GrievanceCase,
  type NotificationItem,
} from '@/src/data/syntheticDemoData';
import {
  firebaseAuthService,
  type AuthActionResult,
  type AuthUserProfile,
} from '@/src/services/firebaseAuth';
import {
  testFirestoreReadiness,
  type FirestoreReadinessStatus,
} from '@/src/lib/firebase';
import {
  FirestoreOperationError,
  OperationType,
  appendUserTimelineEntry,
  applyUserConfirmedEvidenceUpdates,
  approveExistingComplaintVersion,
  archiveApprovedDuplicateCases,
  buildSanitizedFirestoreDiagnostic,
  createApprovedCaseWithVersionedComplaint,
  createComplaintDraftVersion,
  createConfirmedIntakeCase,
  createPendingEvidenceMetadata,
  deletePendingEvidenceMetadata,
  ensureUserProfileDoc,
  findOwnerDuplicateMatchesFromFirestore,
  listCaseApprovals,
  listCaseComplaints,
  listUserCases,
  listUserNotifications,
  markCaseUserResolved,
  markUserNotificationRead,
  purgeAllUserFirestoreData,
  updateComplaintDraftVersion,
  updateUserProfilePreferences,
  type DuplicateEnforcementLevel,
  type FirestoreSaveDiagnostic,
} from '@/src/services/firestoreRepository';
import type {
  ComplaintApprovalRecord,
  ComplaintDraftKind,
  ComplaintDraftVersion,
  SessionEvidenceRecord,
} from '@/src/types/evidenceComplaint';
import {
  classifyIntakeDuplicate,
  isCaseArchivableDuplicateDraft,
  isCaseArchived,
  type IntakeDuplicateAssessment,
  type PotentialDuplicateMatch,
} from '@/src/lib/duplicateDetection';
import {
  clearAllPersistedIntakeSessions,
  purgeLegacyLocalStorageIntakeSessions,
  scrubVoiceTranscriptsFromSessionStorage,
} from '@/src/lib/intakeSessionStorage';
import {
  GRIEVANCE_SCHEMA_VERSION,
  UNKNOWN_FACT,
  buildCaseTitleFromRecord,
  buildHumanReadableCaseSummary,
  buildPersistedIntakeSummary,
  deriveDefaultAuthorityForCategory,
  formatPaiseToInr,
  type IntakeConversationTurn,
  type IntakeFactKey,
  type IntakeFactsMap,
  type PersistedIntakeSummary,
  type StructuredGrievanceRecord,
} from '@/src/types/grievanceIntake';

export interface PausedIntakeSession {
  record: StructuredGrievanceRecord;
  messages: IntakeConversationTurn[];
  activeQuestionField: IntakeFactKey | null;
  originatedFromVoice?: boolean;
}

export type SaveIntakeOutcome =
  | 'saved'
  | 'already_saved'
  | 'exact_duplicate_blocked'
  | 'potential_duplicate_requires_confirmation'
  | 'lock_verification_failed'
  | 'saved_refresh_failed'
  | 'save_failed';

export interface SaveConfirmedIntakeResult {
  ok: boolean;
  outcome: SaveIntakeOutcome;
  caseId?: string;
  referenceCode?: string;
  alreadyExisted?: boolean;
  error?: string;
  sessionExpired?: boolean;
  lockVerificationFailed?: boolean;
  duplicateMatch?: PotentialDuplicateMatch;
  duplicateAssessment?: IntakeDuplicateAssessment;
  enforcementLevel?: DuplicateEnforcementLevel;
  matchedViaArchivedReferenceCode?: string | null;
  diagnostic?: FirestoreSaveDiagnostic;
  refreshWarning?: FirestoreSaveDiagnostic;
}

export interface DuplicateArchiveResult {
  ok: boolean;
  archivedCaseIds: string[];
  alreadyArchivedCaseIds: string[];
  skippedCaseIds: Array<{ caseId: string; reason: string }>;
  error?: string;
  rulesUpdateRequired?: boolean;
  diagnostic?: FirestoreSaveDiagnostic;
}

export type AppearanceMode = 'light' | 'dark' | 'system';

interface DraftWorkflowState {
  category: GrievanceCase['category'];
  issueText: string;
  issueTextFromVoice?: boolean;
  evidenceFiles: EvidenceItem[];
  complaintRecipient: string;
  complaintSubject: string;
  complaintBody: string;
  disputedAmount: number;
  lastResolvedCaseId: string;
}

interface AccessibilitySettings {
  reducedMotion: boolean;
  highContrast: boolean;
  largeText: boolean;
}

interface PrivacySettings {
  autoMaskPII: boolean;
  keepVoiceTranscripts: boolean;
}

interface AppContextValue {
  language: AppLanguage;
  setLanguage: (lang: AppLanguage) => void;
  appearance: AppearanceMode;
  setAppearance: (mode: AppearanceMode) => void;
  resolvedTheme: 'light' | 'dark';
  accessibility: AccessibilitySettings;
  setAccessibility: React.Dispatch<React.SetStateAction<AccessibilitySettings>>;
  privacy: PrivacySettings;
  setPrivacy: React.Dispatch<React.SetStateAction<PrivacySettings>>;

  // Live Authentication & Demo Mode Separation
  authUser: AuthUserProfile | null;
  authLoading: boolean;
  isDemoMode: boolean;
  sessionNotice: string | null;
  clearSessionNotice: () => void;
  /** Convenience active profile for authenticated screens (either verified authUser or explicit demo user). */
  user: AuthUserProfile;
  enterDemoMode: () => void;
  exitDemoMode: () => void;
  syncAuthenticatedUser: (profile: AuthUserProfile) => void;
  updateDisplayName: (
    newName: string
  ) => Promise<{ ok: boolean; displayName?: string; error?: string }>;
  signOutUser: () => Promise<AuthActionResult>;
  refreshAuthUser: () => Promise<AuthActionResult>;
  deleteAccountAndData: () => Promise<{ ok: boolean; message: string; requiresRecentLogin?: boolean }>;

  // Live Cloud Firestore Readiness & Persistence States
  firestoreStatus: FirestoreReadinessStatus;
  firestoreMessage: string;
  firestoreLoading: boolean;
  lastFirestoreDiagnostic: FirestoreSaveDiagnostic | null;
  checkFirestoreReadiness: () => Promise<void>;

  // Cases, Notifications & Draft Workflow
  cases: GrievanceCase[];
  refreshUserCases: () => Promise<{ ok: boolean; error?: string }>;
  checkIntakeDuplicatesLive: (
    record: StructuredGrievanceRecord
  ) => Promise<IntakeDuplicateAssessment>;
  saveConfirmedIntakeCase: (
    record: StructuredGrievanceRecord,
    options?: {
      originatedFromVoice?: boolean;
      separateTransactionConfirmed?: boolean;
    }
  ) => Promise<SaveConfirmedIntakeResult>;
  archiveDuplicateCases: (params: {
    keepCaseId: string;
    caseIdsToArchive: string[];
    userApproved: boolean;
  }) => Promise<DuplicateArchiveResult>;
  pausedIntakeSession: PausedIntakeSession | null;
  setPausedIntakeSession: React.Dispatch<React.SetStateAction<PausedIntakeSession | null>>;
  addCaseFromApproval: (params: {
    merchant: string;
    category: GrievanceCase['category'];
    title: string;
    disputedAmount: number;
    authority: string;
    summary: string;
  }) => Promise<{ ok: boolean; caseItem?: GrievanceCase; error?: string; diagnostic?: FirestoreSaveDiagnostic }>;
  addCaseReply: (
    caseId: string,
    actor: 'You' | 'Merchant',
    detail: string
  ) => Promise<{ ok: boolean; error?: string; diagnostic?: FirestoreSaveDiagnostic }>;
  markCaseResolved: (
    caseId: string
  ) => Promise<{ ok: boolean; error?: string; diagnostic?: FirestoreSaveDiagnostic }>;
  notifications: NotificationItem[];
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  unreadCount: number;
  draft: DraftWorkflowState;
  setDraft: React.Dispatch<React.SetStateAction<DraftWorkflowState>>;
  addEvidenceFile: (item: EvidenceItem) => void;
  removeEvidenceFile: (id: string) => void;
  resetDemoWorkspace: () => void;

  // Phase 3B: Evidence Workspace, Fact Reconciliation & Versioned Complaint Control
  sessionEvidenceByCase: Record<string, SessionEvidenceRecord[]>;
  upsertSessionEvidence: (caseKey: string, record: SessionEvidenceRecord) => void;
  removeSessionEvidence: (caseKey: string, evidenceId: string) => void;
  persistCaseEvidenceMetadata: (params: {
    caseId: string;
    name: string;
    mimeType: string;
    sizeBytes: number;
    fileSha256?: string;
    userNote?: string;
  }) => Promise<{ ok: boolean; evidenceId?: string; error?: string; diagnostic?: FirestoreSaveDiagnostic }>;
  deleteCaseEvidenceMetadata: (
    caseId: string,
    evidenceId: string
  ) => Promise<{ ok: boolean; error?: string }>;
  applyEvidenceReconciliationToCase: (params: {
    caseId: string;
    userConfirmed: boolean;
    sourceEvidenceName: string;
    updates: {
      merchant?: string;
      disputedAmountPaise?: number;
      transactionReference?: string;
      transactionDate?: string;
      paymentMethod?: string;
      invoiceOrOrderNumber?: string;
      refundReference?: string;
      paymentOrRefundStatus?: string;
    };
  }) => Promise<{ ok: boolean; error?: string; diagnostic?: FirestoreSaveDiagnostic }>;
  loadCaseComplaintVersions: (caseId: string) => Promise<{
    ok: boolean;
    complaints: ComplaintDraftVersion[];
    approvals: ComplaintApprovalRecord[];
    error?: string;
  }>;
  saveCaseComplaintDraft: (params: {
    caseId: string;
    existingVersion?: number;
    createNewVersion?: boolean;
    draftKind: ComplaintDraftKind;
    recipient: string;
    subject: string;
    body: string;
    attachmentIds: string[];
    language: AppLanguage;
    generatedBy: ComplaintDraftVersion['generatedBy'];
  }) => Promise<{
    ok: boolean;
    complaintId?: string;
    version?: number;
    error?: string;
    diagnostic?: FirestoreSaveDiagnostic;
  }>;
  approveCaseComplaintDraft: (params: {
    caseId: string;
    version: number;
    approvalStatement?: string;
  }) => Promise<{
    ok: boolean;
    approvalId?: string;
    error?: string;
    diagnostic?: FirestoreSaveDiagnostic;
  }>;
}

const AppContext = createContext<AppContextValue | null>(null);

const DEMO_INITIAL_DRAFT: DraftWorkflowState = {
  category: 'Delayed Refund',
  issueText:
    'My flight AL-412 with AeroLink Airways was cancelled 23 days ago, and my ₹14,850 refund has not been credited back to my bank account.',
  evidenceFiles: SYNTHETIC_CASES[0].evidence,
  complaintRecipient: SYNTHETIC_INVESTIGATION.authority,
  complaintSubject: SYNTHETIC_INVESTIGATION.defaultDraftSubject,
  complaintBody: SYNTHETIC_INVESTIGATION.defaultDraftBody,
  disputedAmount: SYNTHETIC_INVESTIGATION.disputedAmount,
  lastResolvedCaseId: 'case-101',
};

const EMPTY_LIVE_DRAFT: DraftWorkflowState = {
  category: 'Delayed Refund',
  issueText: '',
  issueTextFromVoice: false,
  evidenceFiles: [],
  complaintRecipient: '',
  complaintSubject: '',
  complaintBody: '',
  disputedAmount: 0,
  lastResolvedCaseId: '',
};

const UNAUTHENTICATED_FALLBACK_PROFILE: AuthUserProfile = {
  uid: '',
  displayName: 'Guest',
  email: '',
  emailVerified: false,
  photoURL: null,
  provider: 'password',
  isDemoMode: false,
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('resolve_lang') : null;
    return isValidAppLanguage(saved) ? saved : 'en';
  });

  const [appearance, setAppearanceState] = useState<AppearanceMode>(() => {
    const saved =
      typeof localStorage !== 'undefined' ? localStorage.getItem('resolve_appearance') : null;
    return saved === 'dark' || saved === 'system' ? saved : 'light';
  });

  const [resolvedTheme, setResolvedTheme] = useState<'light' | 'dark'>('light');

  const [accessibility, setAccessibility] = useState<AccessibilitySettings>({
    reducedMotion: false,
    highContrast: false,
    largeText: false,
  });

  const [privacy, setPrivacyState] = useState<PrivacySettings>({
    autoMaskPII: true,
    keepVoiceTranscripts: false,
  });

  // Live Auth State — NEVER fabricates an authenticated user in production mode
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(() => firebaseAuthService.isConfigured);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [demoDisplayName, setDemoDisplayName] = useState<string | null>(null);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Live Firestore Readiness & State
  const [firestoreStatus, setFirestoreStatus] = useState<FirestoreReadinessStatus>('idle');
  const [firestoreMessage, setFirestoreMessage] = useState<string>('');
  const [firestoreLoading, setFirestoreLoading] = useState<boolean>(false);
  const [lastFirestoreDiagnostic, setLastFirestoreDiagnostic] =
    useState<FirestoreSaveDiagnostic | null>(null);

  // Domain State: starts empty in production; only holds synthetic data in explicit Demo Mode
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [draft, setDraft] = useState<DraftWorkflowState>(EMPTY_LIVE_DRAFT);
  const [pausedIntakeSession, setPausedIntakeSession] = useState<PausedIntakeSession | null>(null);
  const [sessionEvidenceByCase, setSessionEvidenceByCase] = useState<
    Record<string, SessionEvidenceRecord[]>
  >({});
  const [demoComplaintsByCase, setDemoComplaintsByCase] = useState<
    Record<string, ComplaintDraftVersion[]>
  >({});
  const [demoApprovalsByCase, setDemoApprovalsByCase] = useState<
    Record<string, ComplaintApprovalRecord[]>
  >({});
  const previousOwnerUidRef = React.useRef<string | null>(null);
  const inFlightIntakeSavesRef = React.useRef<Map<string, Promise<SaveConfirmedIntakeResult>>>(
    new Map()
  );
  const inFlightDuplicateArchivesRef = React.useRef<Map<string, Promise<DuplicateArchiveResult>>>(
    new Map()
  );

  // Immediately purge any legacy persistent localStorage intake payloads on app bootstrap
  useEffect(() => {
    purgeLegacyLocalStorageIntakeSessions();
  }, []);

  const clearTransientIntakeAndDraftState = useCallback(() => {
    clearAllPersistedIntakeSessions();
    setPausedIntakeSession(null);
    setDraft(EMPTY_LIVE_DRAFT);
    setSessionEvidenceByCase((prev) => {
      Object.values(prev).forEach((items) => {
        items.forEach((item) => {
          if (item.previewUrl && item.previewUrl.startsWith('blob:')) {
            try {
              URL.revokeObjectURL(item.previewUrl);
            } catch {
              // ignore
            }
          }
        });
      });
      return {};
    });
    setDemoComplaintsByCase({});
    setDemoApprovalsByCase({});
    inFlightIntakeSavesRef.current.clear();
    inFlightDuplicateArchivesRef.current.clear();
  }, []);

  // Enforce voice transcript privacy across in-memory draft, paused intake, and sessionStorage
  const scrubDerivedVoiceTranscripts = useCallback(
    (ownerUid: string, demo: boolean) => {
      setDraft((prev) =>
        prev.issueTextFromVoice
          ? { ...prev, issueText: '', issueTextFromVoice: false }
          : prev
      );
      setPausedIntakeSession((prev) => {
        if (!prev) return null;
        const nextMessages = prev.messages.filter((m) => m.inputMode !== 'voice');
        if (!prev.originatedFromVoice) {
          return nextMessages.length === prev.messages.length
            ? prev
            : { ...prev, messages: nextMessages };
        }
        return {
          ...prev,
          messages: nextMessages,
          record: {
            ...prev.record,
            originalDescription: '',
            translatedDescription: null,
          },
        };
      });
      scrubVoiceTranscriptsFromSessionStorage(ownerUid, demo);
    },
    []
  );

  const setPrivacy: React.Dispatch<React.SetStateAction<PrivacySettings>> = useCallback(
    (updater) => {
      setPrivacyState((prev) => {
        const next = typeof updater === 'function' ? updater(prev) : updater;
        if (!next.keepVoiceTranscripts) {
          scrubDerivedVoiceTranscripts(isDemoMode ? 'demo-user' : authUser?.uid || '', isDemoMode);
        }
        if (!isDemoMode && authUser?.emailVerified && firestoreStatus === 'ready') {
          void updateUserProfilePreferences(authUser.uid, { privacy: next }).catch(() => {});
        }
        return next;
      });
    },
    [authUser?.emailVerified, authUser?.uid, firestoreStatus, isDemoMode, scrubDerivedVoiceTranscripts]
  );

  // Subscribe to real Firebase Auth state — clear intake storage on auth loss & account switching
  useEffect(() => {
    const unsubscribe = firebaseAuthService.subscribeToAuthState((nextUser) => {
      const prevUid = previousOwnerUidRef.current;
      const nextUid = nextUser?.uid ?? null;
      if (prevUid && prevUid !== nextUid) {
        clearTransientIntakeAndDraftState();
      }
      previousOwnerUidRef.current = nextUid;
      setAuthUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        // Real authenticated user always exits Demo Mode
        setIsDemoMode(false);
      }
    });
    return () => unsubscribe();
  }, [clearTransientIntakeAndDraftState]);

  // Load real Cloud Firestore data for verified authenticated user (no synthetic fallback!)
  const checkFirestoreReadiness = useCallback(async () => {
    if (isDemoMode || !authUser || !authUser.emailVerified) {
      return;
    }

    setFirestoreLoading(true);
    setFirestoreStatus('checking');
    setLastFirestoreDiagnostic(null);
    const readiness = await testFirestoreReadiness(authUser.uid);

    if (readiness.status !== 'ready') {
      const readinessDiag = buildSanitizedFirestoreDiagnostic(
        new Error(readiness.message || `Firestore readiness returned ${readiness.status}`),
        'readiness_check',
        OperationType.GET,
        `users/${authUser.uid}`,
        { expectedUid: authUser.uid, transactionStage: 'readiness_server_get' }
      );
      readinessDiag.errorCode =
        readiness.status === 'permission_denied'
          ? 'permission-denied'
          : readiness.status === 'unconfigured'
            ? 'unconfigured'
            : 'unavailable';
      setLastFirestoreDiagnostic(readinessDiag);
      setFirestoreStatus(readiness.status);
      setFirestoreMessage(readiness.message);
      // Strictly preserve empty live collections — never silently inject synthetic demo data
      setCases([]);
      setNotifications([]);
      setFirestoreLoading(false);
      return;
    }

    const loadWorkspaceCollections = async () => {
      const profile = await ensureUserProfileDoc({
        uid: authUser.uid,
        displayName: authUser.displayName,
        email: authUser.email,
        preferredLanguage: language,
        appearanceMode: appearance,
        accessibility,
        privacy,
      });
      if (
        typeof profile.displayName === 'string' &&
        profile.displayName.trim().length >= 1 &&
        profile.displayName.trim() !== authUser.displayName
      ) {
        const syncedName = profile.displayName.trim();
        setAuthUser((prev) => (prev && prev.uid === authUser.uid ? { ...prev, displayName: syncedName } : prev));
      }
      if (
        typeof localStorage !== 'undefined' &&
        !isValidAppLanguage(localStorage.getItem('resolve_lang')) &&
        isValidAppLanguage(profile.language)
      ) {
        setLanguageState(profile.language);
      }
      if (profile.privacy) {
        setPrivacyState({
          autoMaskPII: Boolean(profile.privacy.autoMaskPII),
          keepVoiceTranscripts: Boolean(profile.privacy.keepVoiceTranscripts),
        });
        if (!profile.privacy.keepVoiceTranscripts) {
          scrubDerivedVoiceTranscripts(authUser.uid, false);
        }
      }
      const [liveCases, liveNotifications] = await Promise.all([
        listUserCases(authUser.uid, 250),
        listUserNotifications(authUser.uid, 30),
      ]);
      return { liveCases, liveNotifications };
    };

    try {
      let workspaceData: { liveCases: GrievanceCase[]; liveNotifications: NotificationItem[] };
      try {
        workspaceData = await loadWorkspaceCollections();
      } catch (firstErr) {
        // Handle freshly verified email accounts whose cached ID token still carries
        // email_verified: false by force-refreshing the token once and retrying.
        const firstDiag =
          firstErr instanceof FirestoreOperationError
            ? firstErr.diagnostic
            : buildSanitizedFirestoreDiagnostic(
                firstErr,
                'workspace_bootstrap',
                OperationType.LIST,
                `users/${authUser.uid}/cases`,
                { expectedUid: authUser.uid, transactionStage: 'workspace_bootstrap' }
              );
        if (firstDiag.errorCode === 'permission-denied') {
          const refreshedToken = await firebaseAuthService.getIdToken(true);
          if (refreshedToken) {
            workspaceData = await loadWorkspaceCollections();
          } else {
            throw firstErr;
          }
        } else {
          throw firstErr;
        }
      }

      setCases(workspaceData.liveCases);
      setNotifications(workspaceData.liveNotifications);
      setFirestoreStatus('ready');
      setFirestoreMessage(readiness.message);
      setLastFirestoreDiagnostic(null);
    } catch (err) {
      const diagnostic =
        err instanceof FirestoreOperationError
          ? err.diagnostic
          : buildSanitizedFirestoreDiagnostic(
              err,
              'workspace_bootstrap',
              OperationType.LIST,
              `users/${authUser.uid}/cases`,
              { expectedUid: authUser.uid, transactionStage: 'workspace_bootstrap' }
            );
      setLastFirestoreDiagnostic(diagnostic);
      if (diagnostic.errorCode === 'permission-denied') {
        setFirestoreStatus('permission_denied');
        setFirestoreMessage('You do not currently have access to cloud case storage.');
      } else if (diagnostic.errorCode === 'failed-precondition') {
        // Profile/rules are reachable; composite indexes for list queries may still be building.
        setFirestoreStatus('ready');
        setFirestoreMessage('Connected to Cloud Firestore (workspace index sync pending).');
      } else {
        setFirestoreStatus('offline');
        setFirestoreMessage('Unable to connect. Please try again.');
      }
      setCases([]);
      setNotifications([]);
    } finally {
      setFirestoreLoading(false);
    }
  }, [accessibility, appearance, authUser, isDemoMode, language, privacy, scrubDerivedVoiceTranscripts]);

  useEffect(() => {
    if (isDemoMode) {
      setCases(SYNTHETIC_CASES);
      setNotifications(SYNTHETIC_NOTIFICATIONS);
      setDraft(DEMO_INITIAL_DRAFT);
      setFirestoreStatus('idle');
      setFirestoreMessage('');
      return;
    }

    if (authUser && authUser.emailVerified) {
      setDraft(EMPTY_LIVE_DRAFT);
      void checkFirestoreReadiness();
    } else {
      setCases([]);
      setNotifications([]);
      setDraft(EMPTY_LIVE_DRAFT);
      setFirestoreStatus('idle');
      setFirestoreMessage('');
    }
    // Intentionally trigger when auth identity/verification or demo toggle changes
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [authUser?.uid, authUser?.emailVerified, isDemoMode]);

  // Privacy-safe cross-tab coordination (in-memory BroadcastChannel ONLY — zero localStorage
  // grievance writes): when another tab commits or archives a case for the same user, refresh
  // this tab's portfolio immediately so duplicate checks and dashboards stay synchronized.
  useEffect(() => {
    if (isDemoMode || !authUser?.uid || !authUser.emailVerified) return;
    if (typeof BroadcastChannel === 'undefined') return;

    let channel: BroadcastChannel | null = null;
    try {
      channel = new BroadcastChannel('resolve_intake_coordination_v1');
      channel.onmessage = (event: MessageEvent) => {
        const data = event.data as { type?: string; ownerUid?: string } | null;
        if (!data || data.ownerUid !== authUser.uid) return;
        if (data.type === 'case_committed' || data.type === 'cases_archived') {
          void listUserCases(authUser.uid, 250)
            .then((refreshed) => setCases(refreshed))
            .catch(() => {});
        }
      };
    } catch {
      // BroadcastChannel unavailable in restricted contexts; Firestore transactions remain authoritative.
    }

    return () => {
      try {
        channel?.close();
      } catch {
        // ignore
      }
    };
  }, [authUser?.uid, authUser?.emailVerified, isDemoMode]);

  // Sync language attributes to <html> (BCP-47 htmlLang + canonical Resolve language code)
  useEffect(() => {
    const def = getLanguageDefinition(language);
    document.documentElement.lang = def.htmlLang;
    document.documentElement.dataset.appLang = def.code;
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('resolve_lang', def.code);
    }
  }, [language]);

  // Sync light/dark theme cleanly to <html>
  useEffect(() => {
    localStorage.setItem('resolve_appearance', appearance);
    const mq = window.matchMedia('(prefers-color-scheme: dark)');

    const applyTheme = () => {
      const next: 'light' | 'dark' =
        appearance === 'system' ? (mq.matches ? 'dark' : 'light') : appearance;
      setResolvedTheme(next);
      document.documentElement.classList.toggle('dark', next === 'dark');
    };

    applyTheme();
    mq.addEventListener('change', applyTheme);
    return () => mq.removeEventListener('change', applyTheme);
  }, [appearance]);

  // Sync accessibility classes to <html>
  useEffect(() => {
    document.documentElement.classList.toggle('high-contrast', accessibility.highContrast);
    document.documentElement.classList.toggle('large-text', accessibility.largeText);
  }, [accessibility.highContrast, accessibility.largeText]);

  const setLanguage = (lang: AppLanguage) => {
    if (!isValidAppLanguage(lang)) return;
    setLanguageState(lang);
    if (typeof localStorage !== 'undefined') {
      localStorage.setItem('resolve_lang', lang);
    }
    if (!isDemoMode && authUser?.emailVerified && firestoreStatus === 'ready') {
      void updateUserProfilePreferences(authUser.uid, { preferredLanguage: lang }).catch(() => {});
    }
  };

  const setAppearance = (mode: AppearanceMode) => {
    setAppearanceState(mode);
    if (!isDemoMode && authUser?.emailVerified && firestoreStatus === 'ready') {
      void updateUserProfilePreferences(authUser.uid, { appearanceMode: mode }).catch(() => {});
    }
  };

  const enterDemoMode = () => {
    clearTransientIntakeAndDraftState();
    setIsDemoMode(true);
    setSessionNotice(null);
  };

  const exitDemoMode = () => {
    clearTransientIntakeAndDraftState();
    setIsDemoMode(false);
    setCases([]);
    setNotifications([]);
  };

  /**
   * Synchronously commits a freshly verified Firebase user returned by signInWithPopup /
   * signInWithEmailAndPassword before route navigation so ProtectedRoute never bounces the
   * user back to /login while waiting for the async onAuthStateChanged callback.
   */
  const syncAuthenticatedUser = useCallback(
    (profile: AuthUserProfile) => {
      const prevUid = previousOwnerUidRef.current;
      if (prevUid && prevUid !== profile.uid) {
        clearTransientIntakeAndDraftState();
      }
      previousOwnerUidRef.current = profile.uid;
      setIsDemoMode(false);
      setAuthUser(profile);
      setAuthLoading(false);
      setSessionNotice(null);
    },
    [clearTransientIntakeAndDraftState]
  );

  const updateDisplayName = async (
    newName: string
  ): Promise<{ ok: boolean; displayName?: string; error?: string }> => {
    const at = getAccountUiTranslations(language);
    const validated = validateDisplayName(newName);
    if (!validated.ok) {
      return {
        ok: false,
        error: validated.reason === 'required' ? at.nameRequiredError : at.nameLengthError,
      };
    }

    if (isDemoMode) {
      setDemoDisplayName(validated.value);
      return { ok: true, displayName: validated.value };
    }

    if (!authUser) {
      return { ok: false, error: at.nameSaveError };
    }

    const authResult = await firebaseAuthService.updateDisplayName(validated.value);
    if (!authResult.ok) {
      return { ok: false, error: authResult.message || at.nameSaveError };
    }

    // Sync to Firestore /users/{uid}.displayName (permitted under Action A in firestore.rules)
    if (authUser.emailVerified && firestoreStatus === 'ready') {
      try {
        await updateUserProfilePreferences(authUser.uid, { displayName: validated.value });
      } catch {
        // Firebase Auth update succeeded; keep local state updated cleanly
      }
    }

    setAuthUser((prev) =>
      prev && prev.uid === authUser.uid
        ? {
            ...prev,
            displayName: validated.value,
            photoURL: authResult.user?.photoURL ?? prev.photoURL ?? null,
          }
        : prev
    );

    return { ok: true, displayName: validated.value };
  };

  const signOutUser = async (): Promise<AuthActionResult> => {
    clearTransientIntakeAndDraftState();
    previousOwnerUidRef.current = null;
    setIsDemoMode(false);
    setDemoDisplayName(null);
    const res = await firebaseAuthService.logout();
    setAuthUser(null);
    setCases([]);
    setNotifications([]);
    setFirestoreStatus('idle');
    setFirestoreMessage('');
    setLastFirestoreDiagnostic(null);
    setSessionNotice(null);
    return res;
  };

  const refreshAuthUser = async (): Promise<AuthActionResult> => {
    const res = await firebaseAuthService.reloadCurrentUser();
    if (res.ok && res.user) {
      setAuthUser(res.user);
    } else if (res.code === 'auth/user-token-expired' || res.code === 'auth/id-token-expired') {
      clearTransientIntakeAndDraftState();
      previousOwnerUidRef.current = null;
      setSessionNotice('Your session expired. Please sign in again.');
      setAuthUser(null);
    }
    return res;
  };

  const deleteAccountAndData = async (): Promise<{
    ok: boolean;
    message: string;
    requiresRecentLogin?: boolean;
  }> => {
    if (isDemoMode || !authUser) {
      return { ok: false, message: 'No authenticated live account is signed in.' };
    }

    if (firestoreStatus === 'ready') {
      try {
        await purgeAllUserFirestoreData(authUser.uid);
      } catch (err) {
        return {
          ok: false,
          message:
            err instanceof Error
              ? `Could not delete Firestore records before account removal: ${err.message}`
              : 'Could not delete Firestore records.',
        };
      }
    }

    const authDeleteResult = await firebaseAuthService.deleteCurrentAuthUser();
    if (!authDeleteResult.ok) {
      return {
        ok: false,
        message: authDeleteResult.message,
        requiresRecentLogin: authDeleteResult.requiresRecentLogin,
      };
    }

    clearTransientIntakeAndDraftState();
    previousOwnerUidRef.current = null;
    setAuthUser(null);
    setCases([]);
    setNotifications([]);
    setFirestoreStatus('idle');
    setSessionNotice('Your account and stored records have been deleted.');
    return { ok: true, message: authDeleteResult.message };
  };

  const addCaseFromApproval = async (params: {
    merchant: string;
    category: GrievanceCase['category'];
    title: string;
    disputedAmount: number;
    authority: string;
    summary: string;
  }): Promise<{ ok: boolean; caseItem?: GrievanceCase; error?: string; diagnostic?: FirestoreSaveDiagnostic }> => {
    if (isDemoMode) {
      const num = 4820 + cases.length;
      const newCase: GrievanceCase = {
        id: `case-${Date.now()}`,
        referenceCode: `RS-2026-${num}`,
        merchant: params.merchant,
        category: params.category,
        title: params.title,
        disputedAmount: params.disputedAmount,
        status: 'In Progress',
        lifecycleStage: 'user_approved',
        latestComplaintVersion: 1,
        latestApprovedVersion: 1,
        createdAt: 'Today',
        updatedAt: 'Just now',
        nextDeadline: '31 Dec 2026 · Initial 5-day response window',
        summary: params.summary,
        authority: params.authority,
        evidence: draft.evidenceFiles,
        timeline: [
          {
            id: `tl-${Date.now()}-1`,
            date: 'Today · Just now',
            title: 'Complaint draft v1 approved by user (Demo Mode)',
            actor: 'You',
            rawActor: 'user',
            verificationLevel: 'user_reported',
            detail:
              'Explicit user approval recorded in Demo Mode. No external email or portal submission was triggered.',
          },
        ],
        isSyntheticDemo: true,
      };

      setCases((prev) => [newCase, ...prev]);
      setDraft((prev) => ({ ...prev, lastResolvedCaseId: newCase.id }));
      setNotifications((prev) => [
        {
          id: `notif-${Date.now()}`,
          caseId: newCase.id,
          caseRef: newCase.referenceCode,
          title: `Case ${newCase.referenceCode} prepared in Demo Mode`,
          detail: `${newCase.merchant} complaint draft approved and added to Demo Cases.`,
          timestamp: 'Just now',
          kind: 'Update',
          unread: true,
        },
        ...prev,
      ]);
      return { ok: true, caseItem: newCase };
    }

    if (!authUser || !authUser.emailVerified) {
      return { ok: false, error: 'Please sign in with a verified email account first.' };
    }

    if (firestoreStatus !== 'ready') {
      return {
        ok: false,
        error:
          firestoreMessage ||
          'Cloud case storage is currently unavailable. Please retry workspace sync or sign in again.',
      };
    }

    try {
      const created = await createApprovedCaseWithVersionedComplaint({
        uid: authUser.uid,
        merchant: params.merchant || 'Merchant',
        category: params.category,
        title: params.title || 'Consumer Grievance',
        disputedAmountRupees: params.disputedAmount,
        authority: params.authority || 'Merchant Grievance Desk',
        summary: params.summary || draft.complaintSubject || 'Grievance summary',
        recipient: draft.complaintRecipient || params.authority || 'Merchant Grievance Desk',
        subject: draft.complaintSubject || params.title,
        body: draft.complaintBody || params.summary,
        evidenceItems: draft.evidenceFiles
          .filter((f) => Boolean(f.mimeType && f.sizeBytes))
          .map((f) => ({
            name: f.name,
            mimeType: f.mimeType!,
            sizeBytes: f.sizeBytes!,
            fileSha256: f.sha256Hex,
          })),
      });

      const refreshed = await listUserCases(authUser.uid, 250);
      setCases(refreshed);
      const found = refreshed.find((c) => c.id === created.caseId);
      setDraft((prev) => ({ ...prev, lastResolvedCaseId: created.caseId }));
      return { ok: true, caseItem: found };
    } catch (err) {
      const diagnostic =
        err instanceof FirestoreOperationError
          ? err.diagnostic
          : buildSanitizedFirestoreDiagnostic(
              err,
              'create_approved_case',
              OperationType.WRITE,
              `users/${authUser.uid}/cases`,
              { expectedUid: authUser.uid, transactionStage: 'approved_case_commit' }
            );
      setLastFirestoreDiagnostic(diagnostic);
      return {
        ok: false,
        diagnostic,
        error:
          diagnostic.errorCode === 'permission-denied'
            ? 'Unable to save this approved case due to workspace access restrictions. Please sign in again or retry.'
            : 'Unable to save your case right now. Please try again.',
      };
    }
  };

  const addCaseReply = async (
    caseId: string,
    actor: 'You' | 'Merchant',
    detail: string
  ): Promise<{ ok: boolean; error?: string; diagnostic?: FirestoreSaveDiagnostic }> => {
    const trimmed = detail.trim();
    if (!trimmed) return { ok: false, error: 'Please enter a message first.' };
    const existingCase = cases.find((c) => c.id === caseId);
    if (existingCase && isCaseArchived(existingCase)) {
      return { ok: false, error: 'Archived duplicate cases are read-only.' };
    }

    if (isDemoMode) {
      setCases((prev) =>
        prev.map((c) =>
          c.id === caseId
            ? {
                ...c,
                updatedAt: 'Just now',
                timeline: [
                  ...c.timeline,
                  {
                    id: `tl-${Date.now()}`,
                    date: 'Today · Just now',
                    title:
                      actor === 'You'
                        ? 'Follow-up note recorded (Demo)'
                        : 'Merchant response logged (User-reported · Demo)',
                    actor,
                    rawActor: actor === 'You' ? 'user' : 'user_reported_merchant',
                    verificationLevel: 'user_reported',
                    detail: trimmed,
                  },
                ],
              }
            : c
        )
      );
      return { ok: true };
    }

    if (!authUser || firestoreStatus !== 'ready') {
      return { ok: false, error: 'Cloud Firestore is not available for live writes yet.' };
    }

    try {
      await appendUserTimelineEntry({
        uid: authUser.uid,
        caseId,
        actor: actor === 'You' ? 'user' : 'user_reported_merchant',
        title:
          actor === 'You'
            ? 'Follow-up note recorded by user'
            : 'Merchant response logged (User-reported)',
        detail: trimmed,
      });
      const refreshed = await listUserCases(authUser.uid, 250);
      setCases(refreshed);
      return { ok: true };
    } catch (err) {
      const diagnostic =
        err instanceof FirestoreOperationError
          ? err.diagnostic
          : buildSanitizedFirestoreDiagnostic(
              err,
              'append_user_timeline_entry',
              OperationType.CREATE,
              `users/${authUser.uid}/cases/${caseId}/timeline`,
              { expectedUid: authUser.uid, transactionStage: 'single_doc_create' }
            );
      setLastFirestoreDiagnostic(diagnostic);
      return {
        ok: false,
        diagnostic,
        error:
          diagnostic.errorCode === 'permission-denied'
            ? 'Unable to save this update due to workspace access restrictions. Please sign in again and retry.'
            : 'Unable to save timeline entry to Cloud Firestore.',
      };
    }
  };

  const refreshUserCases = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    if (isDemoMode) return { ok: true };
    if (!authUser || !authUser.emailVerified) {
      return { ok: false, error: 'Please sign in with a verified account.' };
    }
    try {
      const refreshed = await listUserCases(authUser.uid, 250);
      setCases(refreshed);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'Unable to refresh your cases right now.',
      };
    }
  }, [authUser, isDemoMode]);

  const broadcastPortfolioSync = useCallback((ownerUid: string, type: 'case_committed' | 'cases_archived') => {
    if (typeof BroadcastChannel === 'undefined') return;
    try {
      const channel = new BroadcastChannel('resolve_intake_coordination_v1');
      channel.postMessage({ type, ownerUid });
      channel.close();
    } catch {
      // ignore if BroadcastChannel unsupported
    }
  }, []);

  const checkIntakeDuplicatesLive = useCallback(
    async (record: StructuredGrievanceRecord): Promise<IntakeDuplicateAssessment> => {
      if (isDemoMode || !authUser || !authUser.emailVerified) {
        return classifyIntakeDuplicate(record, cases, {
          source: 'local_cache',
          includeSameCaseId: true,
        });
      }

      return findOwnerDuplicateMatchesFromFirestore({
        uid: authUser.uid,
        record: { ...record, ownerUid: authUser.uid },
        cachedCases: cases,
      });
    },
    [authUser, cases, isDemoMode]
  );

  const saveConfirmedIntakeCase = async (
    record: StructuredGrievanceRecord,
    options?: {
      originatedFromVoice?: boolean;
      separateTransactionConfirmed?: boolean;
    }
  ): Promise<SaveConfirmedIntakeResult> => {
    const idempotencyKey = record.idempotencyKey;

    // Concurrent submission / double-click guard: await the primary in-flight promise
    // instead of firing a second write or misreporting an error.
    const existingPromise = inFlightIntakeSavesRef.current.get(idempotencyKey);
    if (existingPromise) {
      const primaryResult = await existingPromise;
      if (primaryResult.ok) {
        return {
          ...primaryResult,
          outcome: 'already_saved',
          alreadyExisted: true,
        };
      }
      return primaryResult;
    }

    if (record.intakeStatus !== 'CONFIRMED' && record.intakeStatus !== 'SAVING') {
      return {
        ok: false,
        outcome: 'save_failed',
        error: 'Please review and explicitly confirm your grievance details before saving.',
      };
    }

    const executeSave = async (): Promise<SaveConfirmedIntakeResult> => {
      try {
        const omitVoiceTranscript =
          !privacy.keepVoiceTranscripts && Boolean(options?.originatedFromVoice);
        const category = record.category ?? 'Consumer Dispute';
        const merchant =
          record.merchant && record.merchant !== UNKNOWN_FACT
            ? record.merchant.trim()
            : 'Unspecified Provider';
        const title = buildCaseTitleFromRecord(record);
        const summary = buildHumanReadableCaseSummary(record, { omitVoiceTranscript });
        const authority = deriveDefaultAuthorityForCategory(category);
        const amountPaise = typeof record.amountPaise === 'number' ? record.amountPaise : 0;
        const persistedSummary = buildPersistedIntakeSummary(record, { omitVoiceTranscript });

        if (isDemoMode) {
          const existingDemo = cases.find((c) => c.id === record.caseId);
          if (existingDemo) {
            setPausedIntakeSession(null);
            return {
              ok: true,
              outcome: 'already_saved',
              alreadyExisted: true,
              caseId: existingDemo.id,
              referenceCode: existingDemo.referenceCode,
            };
          }

          const demoAssessment = classifyIntakeDuplicate(record, cases, {
            source: 'local_cache',
            includeSameCaseId: false,
          });
          if (demoAssessment.classification === 'EXACT_DUPLICATE' && demoAssessment.exactMatch) {
            return {
              ok: false,
              outcome: 'exact_duplicate_blocked',
              caseId: demoAssessment.exactMatch.caseId,
              referenceCode: demoAssessment.exactMatch.referenceCode,
              duplicateMatch: demoAssessment.exactMatch,
              duplicateAssessment: demoAssessment,
              matchedViaArchivedReferenceCode:
                demoAssessment.exactMatch.viaArchivedReferenceCode ?? null,
              error: demoAssessment.exactMatch.explanation,
            };
          }
          if (
            (demoAssessment.classification === 'CLARIFICATION_REQUIRED' ||
              demoAssessment.classification === 'POTENTIAL_DUPLICATE') &&
            !options?.separateTransactionConfirmed
          ) {
            return {
              ok: false,
              outcome: 'potential_duplicate_requires_confirmation',
              caseId: demoAssessment.primaryMatch?.caseId,
              referenceCode: demoAssessment.primaryMatch?.referenceCode,
              duplicateMatch: demoAssessment.primaryMatch ?? undefined,
              duplicateAssessment: demoAssessment,
              error: 'Please clarify whether this is a follow-up to your existing case or provide distinguishing transaction details.',
            };
          }

          const referenceCode = `DEMO-${String(Date.now()).slice(-4)}`;
          const demoCase: GrievanceCase = {
            id: record.caseId,
            referenceCode,
            merchant,
            category,
            title,
            disputedAmount: Math.round(amountPaise / 100),
            disputedAmountPaise: amountPaise,
            status: 'Action Needed',
            lifecycleStage: 'draft_prepared',
            latestComplaintVersion: 0,
            latestApprovedVersion: 0,
            createdAt: 'Just now',
            updatedAt: 'Just now',
            nextDeadline: 'Intake confirmed (Demo) · Ready for next steps',
            summary,
            authority,
            evidence: [],
            timeline: [
              {
                id: 'intake_confirmed_v1',
                date: 'Today · Just now',
                title: 'Grievance intake confirmed by user (Demo)',
                actor: 'You',
                rawActor: 'user',
                verificationLevel: 'user_reported',
                detail: `Confirmed ${category} details for ${merchant}${
                  amountPaise > 0 ? ` (${formatPaiseToInr(amountPaise)})` : ''
                }.`,
              },
            ],
            structuredIntake: persistedSummary,
            isSyntheticDemo: true,
          };
          setCases((prev) => [demoCase, ...prev]);
          setPausedIntakeSession(null);
          return {
            ok: true,
            outcome: 'saved',
            alreadyExisted: false,
            caseId: demoCase.id,
            referenceCode,
          };
        }

        // Live mode: enforce authenticated verified user & live Firestore availability (never mock-fake!)
        if (!authUser || !authUser.emailVerified) {
          return {
            ok: false,
            outcome: 'save_failed',
            sessionExpired: true,
            error:
              'Your session is not verified or has expired. Please sign in again to save your case.',
          };
        }

        const freshToken = await firebaseAuthService.getIdToken();
        if (!freshToken) {
          return {
            ok: false,
            outcome: 'save_failed',
            sessionExpired: true,
            error: 'Your session has expired. Please sign in again to save your grievance.',
          };
        }

        let effectiveStatus = firestoreStatus;
        if (effectiveStatus !== 'ready') {
          const readiness = await testFirestoreReadiness(authUser.uid);
          effectiveStatus = readiness.status;
          setFirestoreStatus(readiness.status);
          setFirestoreMessage(readiness.message);
        }

        if (effectiveStatus !== 'ready') {
          const diag = buildSanitizedFirestoreDiagnostic(
            new Error(`Firestore readiness check returned status: ${effectiveStatus}`),
            'readiness_check',
            OperationType.GET,
            `users/${authUser.uid}`,
            { expectedUid: authUser.uid, transactionStage: 'readiness_server_get' }
          );
          diag.errorCode =
            effectiveStatus === 'permission_denied'
              ? 'permission-denied'
              : effectiveStatus === 'unconfigured'
                ? 'unconfigured'
                : 'unavailable';
          setLastFirestoreDiagnostic(diag);
          return {
            ok: false,
            outcome: 'save_failed',
            error:
              effectiveStatus === 'permission_denied'
                ? 'You do not currently have write access to your case workspace. Please refresh your session or sign in again and retry.'
                : 'Your case workspace is currently unreachable. Please check your connection and try saving again.',
            diagnostic: diag,
          };
        }

        // Guarantee /users/{uid} active profile exists
        const userProfile = await ensureUserProfileDoc({
          uid: authUser.uid,
          displayName: authUser.displayName,
          email: authUser.email,
          preferredLanguage: language,
          appearanceMode: appearance,
          accessibility,
          privacy,
        });

        if (userProfile.accountStatus !== 'active') {
          const diag = buildSanitizedFirestoreDiagnostic(
            new Error('User profile accountStatus is not active'),
            'profile_status_check',
            OperationType.GET,
            `users/${authUser.uid}`
          );
          diag.errorCode = 'failed-precondition';
          return {
            ok: false,
            outcome: 'save_failed',
            error: 'Your account is scheduled for deletion and cannot create new cases.',
            diagnostic: diag,
          };
        }

        // Enforce ownerUid strictly matches authenticated Firebase UID
        const ownedRecord: StructuredGrievanceRecord = {
          ...record,
          ownerUid: authUser.uid,
        };

        // Pre-commit fresh paginated Firestore duplicate validation (checks beyond 50 cases & archived chains)
        const preCommitAssessment = await findOwnerDuplicateMatchesFromFirestore({
          uid: authUser.uid,
          record: ownedRecord,
          cachedCases: cases,
        });

        if (preCommitAssessment.classification === 'EXACT_DUPLICATE' && preCommitAssessment.exactMatch) {
          if (preCommitAssessment.exactMatch.matchKind === 'same_intake_session') {
            setPausedIntakeSession(null);
            return {
              ok: true,
              outcome: 'already_saved',
              alreadyExisted: true,
              caseId: preCommitAssessment.exactMatch.caseId,
              referenceCode: preCommitAssessment.exactMatch.referenceCode,
              duplicateMatch: preCommitAssessment.exactMatch,
              duplicateAssessment: preCommitAssessment,
              enforcementLevel: 'server_idempotency_only',
            };
          }

          return {
            ok: false,
            outcome: 'exact_duplicate_blocked',
            caseId: preCommitAssessment.exactMatch.caseId,
            referenceCode: preCommitAssessment.exactMatch.referenceCode,
            duplicateMatch: preCommitAssessment.exactMatch,
            duplicateAssessment: preCommitAssessment,
            matchedViaArchivedReferenceCode:
              preCommitAssessment.exactMatch.viaArchivedReferenceCode ?? null,
            enforcementLevel: preCommitAssessment.reliableLockId
              ? 'server_atomic_lock'
              : 'server_idempotency_only',
            error: preCommitAssessment.exactMatch.explanation,
          };
        }

        if (
          (preCommitAssessment.classification === 'CLARIFICATION_REQUIRED' ||
            preCommitAssessment.classification === 'POTENTIAL_DUPLICATE') &&
          !options?.separateTransactionConfirmed
        ) {
          return {
            ok: false,
            outcome: 'potential_duplicate_requires_confirmation',
            caseId: preCommitAssessment.primaryMatch?.caseId,
            referenceCode: preCommitAssessment.primaryMatch?.referenceCode,
            duplicateMatch: preCommitAssessment.primaryMatch ?? undefined,
            duplicateAssessment: preCommitAssessment,
            error: 'Please clarify whether this is a follow-up to your existing case or provide distinguishing transaction details.',
          };
        }

        const saved = await createConfirmedIntakeCase({
          uid: authUser.uid,
          record: ownedRecord,
          omitVoiceTranscript,
        });

        // If a concurrent tab claimed the atomic duplicateLock during our transaction, block cleanly
        if (saved.blockedByExactDuplicate) {
          try {
            const refreshed = await listUserCases(authUser.uid, 250);
            setCases(refreshed);
          } catch {
            // ignore refresh failure on blocked duplicate
          }
          return {
            ok: false,
            outcome: 'exact_duplicate_blocked',
            caseId: saved.caseId,
            referenceCode: saved.referenceCode,
            alreadyExisted: true,
            enforcementLevel: saved.enforcementLevel,
            matchedViaArchivedReferenceCode: saved.matchedViaArchivedReferenceCode,
            duplicateMatch: {
              caseId: saved.caseId,
              referenceCode: saved.referenceCode,
              merchant,
              category,
              amountPaise,
              transactionReference:
                record.transactionReference && record.transactionReference !== UNKNOWN_FACT
                  ? record.transactionReference
                  : null,
              transactionDate: record.relevantDates.transactionDate ?? null,
              paymentMethod: null,
              status: 'Action Needed',
              createdAt: 'Existing case',
              matchKind: 'exact_reference',
              classification: 'EXACT_DUPLICATE',
              matchedFields: ['Transaction reference', 'Category'],
              explanation: `Matches existing case ${saved.referenceCode} with the same verified transaction reference.`,
              matchedViaArchived: Boolean(saved.matchedViaArchivedReferenceCode),
              viaArchivedReferenceCode: saved.matchedViaArchivedReferenceCode,
            },
            error: `This grievance already exists under case ${saved.referenceCode}.`,
          };
        }

        // Notify sibling tabs immediately so their portfolio and duplicate checks stay synchronized
        broadcastPortfolioSync(authUser.uid, 'case_committed');

        // Post-save list refresh is isolated from the atomic case commit so a retrieval error
        // NEVER misreports an already-committed save as failed or triggers duplicate retries.
        let refreshWarning: FirestoreSaveDiagnostic | undefined;
        try {
          const refreshed = await listUserCases(authUser.uid, 250);
          setCases(refreshed);
        } catch (refreshErr) {
          refreshWarning =
            refreshErr instanceof FirestoreOperationError
              ? refreshErr.diagnostic
              : buildSanitizedFirestoreDiagnostic(
                  refreshErr,
                  'list_user_cases',
                  OperationType.LIST,
                  `users/${authUser.uid}/cases`
                );
          // Optimistically retain the already-persisted case in local state until refresh succeeds
          const persistedLocalCase: GrievanceCase = {
            id: saved.caseId,
            referenceCode: saved.referenceCode,
            merchant: merchant || 'Unspecified Provider',
            category,
            title,
            disputedAmount: Math.round(amountPaise / 100),
            disputedAmountPaise: amountPaise,
            status: 'Action Needed',
            lifecycleStage: 'draft_prepared',
            latestComplaintVersion: 0,
            latestApprovedVersion: 0,
            latestApprovalId: null,
            createdAt: 'Just now',
            updatedAt: 'Just now',
            nextDeadline: 'Intake confirmed · Ready for next steps',
            summary,
            authority,
            evidence: [],
            timeline: [
              {
                id: 'intake_confirmed_v1',
                date: 'Just now',
                title: 'Grievance intake confirmed by user',
                actor: 'You',
                rawActor: 'user',
                verificationLevel: 'user_reported',
                detail: `Confirmed ${category} details${
                  merchant && merchant !== 'Unspecified Provider' ? ` for ${merchant}` : ''
                }${amountPaise > 0 ? ` (${formatPaiseToInr(amountPaise)})` : ''}.`,
              },
            ],
            structuredIntake: saved.persistedSummary,
            isSyntheticDemo: false,
          };
          setCases((prev) =>
            prev.some((c) => c.id === persistedLocalCase.id) ? prev : [persistedLocalCase, ...prev]
          );
        }

        setPausedIntakeSession(null);

        const outcome: SaveIntakeOutcome = saved.alreadyExisted
          ? 'already_saved'
          : refreshWarning
            ? 'saved_refresh_failed'
            : 'saved';

        return {
          ok: true,
          outcome,
          alreadyExisted: saved.alreadyExisted,
          caseId: saved.caseId,
          referenceCode: saved.referenceCode,
          enforcementLevel: saved.enforcementLevel,
          refreshWarning,
        };
      } catch (err) {
        const diagnostic =
          err instanceof FirestoreOperationError
            ? err.diagnostic
            : buildSanitizedFirestoreDiagnostic(
                err,
                'save_confirmed_intake_case',
                OperationType.WRITE,
                `users/${authUser?.uid || 'unknown'}/cases/${record.caseId}`
              );

        if (diagnostic.errorCode === 'unauthenticated') {
          return {
            ok: false,
            outcome: 'save_failed',
            sessionExpired: true,
            error: 'Your session has expired. Please sign in again to save your case.',
            diagnostic,
          };
        }
        if (
          (err instanceof FirestoreOperationError && err.lockVerificationFailed) ||
          diagnostic.lockVerificationFailed
        ) {
          return {
            ok: false,
            outcome: 'lock_verification_failed',
            lockVerificationFailed: true,
            error: getDuplicateTranslations(language).lockVerificationRetryMessage,
            diagnostic,
          };
        }
        if (diagnostic.errorCode === 'permission-denied') {
          return {
            ok: false,
            outcome: 'save_failed',
            error:
              'Unable to save this case due to workspace access permissions. Please try signing in again.',
            diagnostic,
          };
        }
        if (diagnostic.errorCode === 'unavailable' || diagnostic.errorCode === 'deadline-exceeded') {
          return {
            ok: false,
            outcome: 'save_failed',
            error:
              'Could not reach Cloud Firestore right now. Your details are preserved — please check your connection and try again.',
            diagnostic,
          };
        }
        return {
          ok: false,
          outcome: 'save_failed',
          error: 'Unable to save your case right now. Your details are preserved — please try again.',
          diagnostic,
        };
      } finally {
        inFlightIntakeSavesRef.current.delete(idempotencyKey);
      }
    };

    const promise = executeSave();
    inFlightIntakeSavesRef.current.set(idempotencyKey, promise);
    return promise;
  };

  const archiveDuplicateCases = async (params: {
    keepCaseId: string;
    caseIdsToArchive: string[];
    userApproved: boolean;
  }): Promise<DuplicateArchiveResult> => {
    if (!params.userApproved) {
      return {
        ok: false,
        archivedCaseIds: [],
        alreadyArchivedCaseIds: [],
        skippedCaseIds: [],
        error: 'Explicit user confirmation is required before archiving duplicate drafts.',
      };
    }

    const safeKeepCaseId = params.keepCaseId.trim();
    const sanitizedArchiveIds = Array.from(new Set(params.caseIdsToArchive))
      .map((id) => id.trim())
      .filter((id) => Boolean(id) && id !== safeKeepCaseId);

    if (!safeKeepCaseId || sanitizedArchiveIds.length === 0) {
      return {
        ok: false,
        archivedCaseIds: [],
        alreadyArchivedCaseIds: [],
        skippedCaseIds: [],
        error: 'Select at least one eligible duplicate draft to archive.',
      };
    }

    // Concurrent request guard: deduplicate identical in-flight archive actions
    const lockKey = `${safeKeepCaseId}:${[...sanitizedArchiveIds].sort().join(',')}`;
    const existingPromise = inFlightDuplicateArchivesRef.current.get(lockKey);
    if (existingPromise) {
      return existingPromise;
    }

    const executeArchive = async (): Promise<DuplicateArchiveResult> => {
      try {
        if (isDemoMode) {
          const keepCase = cases.find((c) => c.id === safeKeepCaseId);
          if (!keepCase || isCaseArchived(keepCase)) {
            return {
              ok: false,
              archivedCaseIds: [],
              alreadyArchivedCaseIds: [],
              skippedCaseIds: sanitizedArchiveIds.map((caseId) => ({
                caseId,
                reason: 'retained_case_archived_or_cycle',
              })),
              error: 'The selected retained case is not eligible to be kept active.',
            };
          }

          const archivedCaseIds: string[] = [];
          const alreadyArchivedCaseIds: string[] = [];
          const skippedCaseIds: Array<{ caseId: string; reason: string }> = [];

          for (const id of sanitizedArchiveIds) {
            const target = cases.find((c) => c.id === id);
            if (!target) {
              skippedCaseIds.push({ caseId: id, reason: 'case_not_found' });
            } else if (
              target.status === 'Archived' &&
              target.lifecycleStage === 'archived_duplicate' &&
              target.duplicateOfCaseId === safeKeepCaseId
            ) {
              alreadyArchivedCaseIds.push(id);
            } else if (!isCaseArchivableDuplicateDraft(target)) {
              skippedCaseIds.push({ caseId: id, reason: 'not_unapproved_draft' });
            } else {
              archivedCaseIds.push(id);
            }
          }

          if (archivedCaseIds.length > 0) {
            const archivedSet = new Set(archivedCaseIds);
            setCases((prev) =>
              prev.map((c) =>
                archivedSet.has(c.id)
                  ? {
                      ...c,
                      status: 'Archived',
                      lifecycleStage: 'archived_duplicate',
                      archivedAt: 'Just now',
                      archiveReason: 'duplicate_draft',
                      duplicateOfCaseId: safeKeepCaseId,
                      nextDeadline: `Archived as duplicate of ${keepCase.referenceCode}`,
                      updatedAt: 'Just now',
                      timeline: [
                        ...c.timeline,
                        {
                          id: 'archived_duplicate_v1',
                          date: 'Today · Just now',
                          title: 'Archived as duplicate draft',
                          actor: 'You',
                          rawActor: 'user',
                          verificationLevel: 'user_reported',
                          detail: `User approved archiving this duplicate draft while retaining case ${keepCase.referenceCode}. Existing evidence and timeline history remain preserved.`,
                        },
                      ],
                    }
                  : c
              )
            );
          }

          return {
            ok: true,
            archivedCaseIds,
            alreadyArchivedCaseIds,
            skippedCaseIds,
          };
        }

        if (!authUser || !authUser.emailVerified) {
          return {
            ok: false,
            archivedCaseIds: [],
            alreadyArchivedCaseIds: [],
            skippedCaseIds: [],
            error: 'Please sign in with a verified account before archiving duplicate drafts.',
          };
        }

        const freshToken = await firebaseAuthService.getIdToken();
        if (!freshToken) {
          const diag = buildSanitizedFirestoreDiagnostic(
            new Error('Firebase ID token unavailable before duplicate archival'),
            'duplicate_archive_auth_check',
            OperationType.UPDATE,
            `users/${authUser.uid}/cases`,
            {
              expectedUid: authUser.uid,
              transactionStage: 'preflight_auth',
              causeCategory: 'auth_unauthenticated',
            }
          );
          diag.errorCode = 'unauthenticated';
          setLastFirestoreDiagnostic(diag);
          return {
            ok: false,
            archivedCaseIds: [],
            alreadyArchivedCaseIds: [],
            skippedCaseIds: [],
            diagnostic: diag,
            error: 'Your session has expired. Please sign in again before archiving duplicate drafts.',
          };
        }

        // Guarantee /users/{uid} exists and is active so isAccountActive(userId) passes
        const activeProfile = await ensureUserProfileDoc({
          uid: authUser.uid,
          displayName: authUser.displayName,
          email: authUser.email,
          preferredLanguage: language,
          appearanceMode: appearance,
          accessibility,
          privacy,
        });

        if (activeProfile.accountStatus !== 'active') {
          const diag = buildSanitizedFirestoreDiagnostic(
            new Error('User profile accountStatus is not active before duplicate archival'),
            'profile_status_check',
            OperationType.GET,
            `users/${authUser.uid}`,
            {
              expectedUid: authUser.uid,
              transactionStage: 'preflight_profile_active',
              causeCategory: 'profile_missing_or_inactive',
            }
          );
          diag.errorCode = 'failed-precondition';
          setLastFirestoreDiagnostic(diag);
          return {
            ok: false,
            archivedCaseIds: [],
            alreadyArchivedCaseIds: [],
            skippedCaseIds: [],
            diagnostic: diag,
            error:
              'Your account is scheduled for deletion and cannot archive duplicate drafts. Your existing records are unchanged.',
          };
        }

        let result: Awaited<ReturnType<typeof archiveApprovedDuplicateCases>>;
        try {
          result = await archiveApprovedDuplicateCases({
            uid: authUser.uid,
            keepCaseId: safeKeepCaseId,
            caseIdsToArchive: sanitizedArchiveIds,
            userApproved: true,
          });
        } catch (firstErr) {
          const firstDiag =
            firstErr instanceof FirestoreOperationError ? firstErr.diagnostic : null;
          // If permission-denied may stem from a stale email_verified JWT claim, refresh once and retry.
          if (firstDiag?.errorCode === 'permission-denied') {
            const refreshedToken = await firebaseAuthService.getIdToken(true);
            if (refreshedToken) {
              result = await archiveApprovedDuplicateCases({
                uid: authUser.uid,
                keepCaseId: safeKeepCaseId,
                caseIdsToArchive: sanitizedArchiveIds,
                userApproved: true,
              });
            } else {
              throw firstErr;
            }
          } else {
            throw firstErr;
          }
        }

        // Optimistically project archived status while preserving evidence & timeline
        const keepRefCode =
          cases.find((c) => c.id === safeKeepCaseId)?.referenceCode || safeKeepCaseId;
        if (result.archivedCaseIds.length > 0) {
          const archivedSet = new Set(result.archivedCaseIds);
          setCases((prev) =>
            prev.map((c) =>
              archivedSet.has(c.id)
                ? {
                    ...c,
                    status: 'Archived',
                    lifecycleStage: 'archived_duplicate',
                    archivedAt: 'Just now',
                    archiveReason: 'duplicate_draft',
                    duplicateOfCaseId: safeKeepCaseId,
                    nextDeadline: `Archived as duplicate of ${keepRefCode}`,
                    updatedAt: 'Just now',
                  }
                : c
            )
          );
        }

        try {
          const refreshed = await listUserCases(authUser.uid, 250);
          setCases(refreshed);
        } catch {
          // Optimistic archive state already matches committed transaction
        }

        if (result.archivedCaseIds.length > 0) {
          broadcastPortfolioSync(authUser.uid, 'cases_archived');
        }

        setLastFirestoreDiagnostic(null);
        return {
          ok: true,
          archivedCaseIds: result.archivedCaseIds,
          alreadyArchivedCaseIds: result.alreadyArchivedCaseIds,
          skippedCaseIds: result.skippedCaseIds,
        };
      } catch (err) {
        const diagnostic =
          err instanceof FirestoreOperationError
            ? err.diagnostic
            : buildSanitizedFirestoreDiagnostic(
                err,
                'duplicate_archive',
                OperationType.UPDATE,
                `users/${authUser?.uid || 'unknown'}/cases`,
                { expectedUid: authUser?.uid, transactionStage: 'duplicate_archive' }
              );

        setLastFirestoreDiagnostic(diagnostic);

        let userError =
          'Unable to archive duplicate drafts right now. No changes were made — please retry.';
        if (diagnostic.causeCategory === 'legacy_case_schema_mismatch') {
          userError =
            'One of the selected draft records has an older data format that does not match the current archive schema. Your existing records are unchanged.';
        } else if (diagnostic.causeCategory === 'email_unverified_or_stale_token') {
          userError =
            'Your email verification status could not be confirmed for this session. Please sign out and sign in again, then retry. Your existing records are unchanged.';
        } else if (diagnostic.causeCategory === 'auth_unauthenticated') {
          userError =
            'Your session has expired. Please sign in again before archiving duplicate drafts. Your existing records are unchanged.';
        } else if (diagnostic.causeCategory === 'profile_missing_or_inactive') {
          userError =
            'Your workspace profile is missing or inactive. Refresh workspace sync in Settings and try again. Your existing records are unchanged.';
        } else if (diagnostic.errorCode === 'permission-denied') {
          userError =
            'Cloud Firestore rejected the archive request (permission-denied). Check the signed-in session, case eligibility, or published workspace access rules. Your existing records are unchanged.';
        }

        return {
          ok: false,
          archivedCaseIds: [],
          alreadyArchivedCaseIds: [],
          skippedCaseIds: [],
          rulesUpdateRequired: false,
          diagnostic,
          error: userError,
        };
      } finally {
        inFlightDuplicateArchivesRef.current.delete(lockKey);
      }
    };

    const promise = executeArchive();
    inFlightDuplicateArchivesRef.current.set(lockKey, promise);
    return promise;
  };

  const markCaseResolved = async (
    caseId: string
  ): Promise<{ ok: boolean; error?: string; diagnostic?: FirestoreSaveDiagnostic }> => {
    const existingCase = cases.find((c) => c.id === caseId);
    if (existingCase && isCaseArchived(existingCase)) {
      return { ok: false, error: 'Archived duplicate cases cannot be marked resolved.' };
    }

    if (isDemoMode) {
      setCases((prev) =>
        prev.map((c) =>
          c.id === caseId
            ? {
                ...c,
                status: 'Resolved',
                lifecycleStage: 'user_confirmed_resolution',
                updatedAt: 'Just now',
                nextDeadline: 'Marked resolved by user (Demo)',
                timeline: [
                  ...c.timeline,
                  {
                    id: `tl-${Date.now()}`,
                    date: 'Today · Just now',
                    title: 'Case marked resolved by user (Demo)',
                    actor: 'You',
                    rawActor: 'user',
                    verificationLevel: 'user_reported',
                    detail: 'Resolution logged by user in Demo Mode.',
                  },
                ],
              }
            : c
        )
      );
      setDraft((prev) => ({ ...prev, lastResolvedCaseId: caseId }));
      return { ok: true };
    }

    if (!authUser || firestoreStatus !== 'ready') {
      return { ok: false, error: 'Cloud Firestore is not ready for live updates yet.' };
    }

    try {
      await markCaseUserResolved({ uid: authUser.uid, caseId });
      const refreshed = await listUserCases(authUser.uid, 250);
      setCases(refreshed);
      setDraft((prev) => ({ ...prev, lastResolvedCaseId: caseId }));
      return { ok: true };
    } catch (err) {
      const diagnostic =
        err instanceof FirestoreOperationError
          ? err.diagnostic
          : buildSanitizedFirestoreDiagnostic(
              err,
              'mark_case_user_resolved',
              OperationType.UPDATE,
              `users/${authUser.uid}/cases/${caseId}`,
              { expectedUid: authUser.uid, transactionStage: 'batch_commit_case_and_timeline' }
            );
      setLastFirestoreDiagnostic(diagnostic);
      return {
        ok: false,
        diagnostic,
        error:
          diagnostic.errorCode === 'permission-denied'
            ? 'Unable to mark this case resolved due to workspace access restrictions. Only approved active cases can be marked resolved.'
            : 'Unable to update case status in Cloud Firestore.',
      };
    }
  };

  const markNotificationRead = async (id: string) => {
    setNotifications((prev) => prev.map((n) => (n.id === id ? { ...n, unread: false } : n)));
    if (!isDemoMode && authUser && firestoreStatus === 'ready') {
      await markUserNotificationRead(authUser.uid, id).catch(() => {});
    }
  };

  const markAllNotificationsRead = async () => {
    const unreadIds = notifications.filter((n) => n.unread).map((n) => n.id);
    setNotifications((prev) => prev.map((n) => ({ ...n, unread: false })));
    if (!isDemoMode && authUser && firestoreStatus === 'ready') {
      await Promise.all(unreadIds.map((id) => markUserNotificationRead(authUser.uid, id).catch(() => {})));
    }
  };

  const addEvidenceFile = (item: EvidenceItem) => {
    setDraft((prev) => ({ ...prev, evidenceFiles: [item, ...prev.evidenceFiles] }));
  };

  const removeEvidenceFile = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      evidenceFiles: prev.evidenceFiles.filter((f) => f.id !== id),
    }));
  };

  const resetDemoWorkspace = () => {
    if (!isDemoMode) return;
    setCases(SYNTHETIC_CASES);
    setNotifications(SYNTHETIC_NOTIFICATIONS);
    setDraft(DEMO_INITIAL_DRAFT);
    setSessionEvidenceByCase({});
    setDemoComplaintsByCase({});
    setDemoApprovalsByCase({});
  };

  // =========================================================================
  // Phase 3B: Evidence Workspace, Fact Reconciliation & Versioned Complaints
  // =========================================================================

  const upsertSessionEvidence = useCallback((caseKey: string, record: SessionEvidenceRecord) => {
    setSessionEvidenceByCase((prev) => {
      const existing = prev[caseKey] ?? [];
      const idx = existing.findIndex((item) => item.id === record.id);
      const nextList =
        idx >= 0
          ? existing.map((item, i) => (i === idx ? record : item))
          : [record, ...existing];
      return { ...prev, [caseKey]: nextList };
    });
  }, []);

  const removeSessionEvidence = useCallback((caseKey: string, evidenceId: string) => {
    setSessionEvidenceByCase((prev) => {
      const existing = prev[caseKey] ?? [];
      const target = existing.find((item) => item.id === evidenceId);
      if (target?.previewUrl && target.previewUrl.startsWith('blob:')) {
        try {
          URL.revokeObjectURL(target.previewUrl);
        } catch {
          // ignore
        }
      }
      return {
        ...prev,
        [caseKey]: existing.filter((item) => item.id !== evidenceId),
      };
    });
  }, []);

  const persistCaseEvidenceMetadata = useCallback(
    async (params: {
      caseId: string;
      name: string;
      mimeType: string;
      sizeBytes: number;
      fileSha256?: string;
      userNote?: string;
    }): Promise<{
      ok: boolean;
      evidenceId?: string;
      error?: string;
      diagnostic?: FirestoreSaveDiagnostic;
    }> => {
      const sizeLabel =
        params.sizeBytes >= 1024 * 1024
          ? `${(params.sizeBytes / (1024 * 1024)).toFixed(2)} MB`
          : `${Math.max(1, Math.round(params.sizeBytes / 1024))} KB`;

      if (isDemoMode) {
        const evidenceId = `ev-demo-${Date.now()}`;
        const newItem: EvidenceItem = {
          id: evidenceId,
          name: params.name,
          type: params.mimeType === 'application/pdf' ? 'pdf' : 'image',
          sizeLabel,
          uploadedAt: 'Just now',
          extractedHint: params.userNote || 'Demo Mode evidence metadata',
          isSyntheticDemo: true,
          processingStatus: 'pending',
          extractionSource: 'none',
          cloudSynced: false,
          sizeBytes: params.sizeBytes,
          mimeType: params.mimeType,
          sha256Hex: params.fileSha256,
          userNote: params.userNote,
        };
        setCases((prev) =>
          prev.map((c) =>
            c.id === params.caseId ? { ...c, evidence: [newItem, ...c.evidence] } : c
          )
        );
        return { ok: true, evidenceId };
      }

      if (!authUser || !authUser.emailVerified || firestoreStatus !== 'ready') {
        return {
          ok: false,
          error: 'Sign in with a verified account to save evidence metadata to your case.',
        };
      }

      try {
        const evidenceId = await createPendingEvidenceMetadata({
          uid: authUser.uid,
          caseId: params.caseId,
          name: params.name,
          mimeType: params.mimeType,
          sizeBytes: params.sizeBytes,
          fileSha256: params.fileSha256,
          userNote: params.userNote,
        });
        const refreshed = await listUserCases(authUser.uid, 250);
        setCases(refreshed);
        return { ok: true, evidenceId };
      } catch (err) {
        const diagnostic =
          err instanceof FirestoreOperationError
            ? err.diagnostic
            : buildSanitizedFirestoreDiagnostic(
                err,
                'create_pending_evidence_metadata',
                OperationType.CREATE,
                `users/${authUser.uid}/cases/${params.caseId}/evidence`,
                { expectedUid: authUser.uid, transactionStage: 'evidence_metadata_create' }
              );
        setLastFirestoreDiagnostic(diagnostic);
        return {
          ok: false,
          diagnostic,
          error: 'Unable to save evidence metadata to Firestore right now. Please retry.',
        };
      }
    },
    [authUser, firestoreStatus, isDemoMode]
  );

  const deleteCaseEvidenceMetadata = useCallback(
    async (caseId: string, evidenceId: string): Promise<{ ok: boolean; error?: string }> => {
      if (isDemoMode) {
        setCases((prev) =>
          prev.map((c) =>
            c.id === caseId
              ? { ...c, evidence: c.evidence.filter((ev) => ev.id !== evidenceId) }
              : c
          )
        );
        return { ok: true };
      }

      if (!authUser || !authUser.emailVerified || firestoreStatus !== 'ready') {
        return { ok: false, error: 'Cloud case storage is not ready.' };
      }

      try {
        await deletePendingEvidenceMetadata(authUser.uid, caseId, evidenceId);
        const refreshed = await listUserCases(authUser.uid, 250);
        setCases(refreshed);
        return { ok: true };
      } catch {
        return {
          ok: false,
          error: 'This evidence item could not be removed (items locked by an approved complaint cannot be deleted).',
        };
      }
    },
    [authUser, firestoreStatus, isDemoMode]
  );

  const applyEvidenceReconciliationToCase = useCallback(
    async (params: {
      caseId: string;
      userConfirmed: boolean;
      sourceEvidenceName: string;
      updates: {
        merchant?: string;
        disputedAmountPaise?: number;
        transactionReference?: string;
        transactionDate?: string;
        paymentMethod?: string;
        invoiceOrOrderNumber?: string;
        refundReference?: string;
        paymentOrRefundStatus?: string;
      };
    }): Promise<{ ok: boolean; error?: string; diagnostic?: FirestoreSaveDiagnostic }> => {
      if (!params.userConfirmed) {
        return {
          ok: false,
          error: 'Explicit user confirmation is required before applying evidence updates.',
        };
      }

      const targetCase = cases.find((c) => c.id === params.caseId);
      if (!targetCase) {
        return { ok: false, error: 'Target case not found.' };
      }
      if (isCaseArchived(targetCase) || targetCase.status === 'Resolved') {
        return { ok: false, error: 'Archived or resolved cases cannot be modified.' };
      }

      const nextMerchant = params.updates.merchant?.trim() || targetCase.merchant;
      const nextAmountPaise =
        typeof params.updates.disputedAmountPaise === 'number' &&
        params.updates.disputedAmountPaise > 0
          ? params.updates.disputedAmountPaise
          : targetCase.disputedAmountPaise ?? Math.round(targetCase.disputedAmount * 100);

      const prevIntake = targetCase.structuredIntake;
      const mergedConfirmedFacts = {
        ...(prevIntake?.confirmedFacts ?? {}),
        merchant: nextMerchant,
        ...(nextAmountPaise > 0 ? { amountPaise: nextAmountPaise } : {}),
        ...(params.updates.transactionReference
          ? { transactionReference: params.updates.transactionReference }
          : {}),
        ...(params.updates.transactionDate
          ? { transactionDate: params.updates.transactionDate }
          : {}),
        ...(params.updates.paymentMethod ? { paymentMethod: params.updates.paymentMethod } : {}),
        ...(params.updates.invoiceOrOrderNumber
          ? { invoiceOrOrderNumber: params.updates.invoiceOrOrderNumber }
          : {}),
        ...(params.updates.refundReference
          ? { refundReference: params.updates.refundReference }
          : {}),
        ...(params.updates.paymentOrRefundStatus
          ? { currentRefundStatus: params.updates.paymentOrRefundStatus }
          : {}),
      } as IntakeFactsMap & Record<string, string | number | boolean | null | undefined>;

      const updatedStructuredIntake: PersistedIntakeSummary = {
        schemaVersion: prevIntake?.schemaVersion ?? GRIEVANCE_SCHEMA_VERSION,
        category: targetCase.category,
        subcategory: prevIntake?.subcategory ?? null,
        preferredLanguage: prevIntake?.preferredLanguage ?? language,
        originalDescription: prevIntake?.originalDescription ?? targetCase.summary,
        translatedDescription: prevIntake?.translatedDescription ?? null,
        merchant: nextMerchant,
        transactionReference:
          params.updates.transactionReference ?? prevIntake?.transactionReference ?? null,
        amountPaise: nextAmountPaise > 0 ? nextAmountPaise : null,
        expectedAmountPaise: prevIntake?.expectedAmountPaise ?? null,
        currency: 'INR',
        relevantDates: {
          transactionDate:
            params.updates.transactionDate ?? prevIntake?.relevantDates?.transactionDate ?? null,
          refundRequestDate: prevIntake?.relevantDates?.refundRequestDate ?? null,
          purchaseDate: prevIntake?.relevantDates?.purchaseDate ?? null,
          billingPeriod: prevIntake?.relevantDates?.billingPeriod ?? null,
          promisedTimeline: prevIntake?.relevantDates?.promisedTimeline ?? null,
        },
        confirmedFacts: mergedConfirmedFacts,
        missingInformation: (prevIntake?.missingInformation ?? []).filter(
          (k) => !Object.prototype.hasOwnProperty.call(mergedConfirmedFacts, k)
        ),
        previousResolutionAttempts: prevIntake?.previousResolutionAttempts ?? null,
        desiredOutcome: prevIntake?.desiredOutcome ?? null,
        confirmedAt: new Date().toISOString(),
      };

      const changedLabels = Object.entries(params.updates)
        .filter(([, v]) => v !== undefined && v !== null && String(v).trim().length > 0)
        .map(([k]) => k);
      const auditSummaryText = `User explicitly confirmed updates (${changedLabels.join(', ')}) from supporting evidence "${params.sourceEvidenceName}".`;

      if (isDemoMode) {
        setCases((prev) =>
          prev.map((c) =>
            c.id === params.caseId
              ? {
                  ...c,
                  merchant: nextMerchant,
                  disputedAmount: Math.round(nextAmountPaise / 100),
                  disputedAmountPaise: nextAmountPaise,
                  updatedAt: 'Just now',
                  structuredIntake: updatedStructuredIntake,
                  timeline: [
                    ...c.timeline,
                    {
                      id: `tl-ev-${Date.now()}`,
                      date: 'Today · Just now',
                      title: 'Case details updated from verified evidence (Demo)',
                      actor: 'You',
                      rawActor: 'user',
                      verificationLevel: 'user_reported',
                      detail: auditSummaryText,
                    },
                  ],
                }
              : c
          )
        );
        return { ok: true };
      }

      if (!authUser || !authUser.emailVerified || firestoreStatus !== 'ready') {
        return { ok: false, error: 'Cloud case storage is currently unavailable.' };
      }

      try {
        await applyUserConfirmedEvidenceUpdates({
          uid: authUser.uid,
          caseId: params.caseId,
          userConfirmed: true,
          updates: {
            merchant: params.updates.merchant ? nextMerchant : undefined,
            disputedAmountPaise: params.updates.disputedAmountPaise ? nextAmountPaise : undefined,
          },
          updatedStructuredIntake,
          auditSummaryText,
        });
        const refreshed = await listUserCases(authUser.uid, 250);
        setCases(refreshed);
        return { ok: true };
      } catch (err) {
        const diagnostic =
          err instanceof FirestoreOperationError
            ? err.diagnostic
            : buildSanitizedFirestoreDiagnostic(
                err,
                'apply_user_confirmed_evidence_updates',
                OperationType.UPDATE,
                `users/${authUser.uid}/cases/${params.caseId}`,
                { expectedUid: authUser.uid, transactionStage: 'batch_commit_evidence_updates' }
              );
        setLastFirestoreDiagnostic(diagnostic);
        return {
          ok: false,
          diagnostic,
          error: 'Unable to apply verified evidence updates to Firestore right now. Please retry.',
        };
      }
    },
    [authUser, cases, firestoreStatus, isDemoMode, language]
  );

  const loadCaseComplaintVersions = useCallback(
    async (
      caseId: string
    ): Promise<{
      ok: boolean;
      complaints: ComplaintDraftVersion[];
      approvals: ComplaintApprovalRecord[];
      error?: string;
    }> => {
      if (isDemoMode) {
        return {
          ok: true,
          complaints: demoComplaintsByCase[caseId] ?? [],
          approvals: demoApprovalsByCase[caseId] ?? [],
        };
      }
      if (!authUser || !authUser.emailVerified || firestoreStatus !== 'ready') {
        return {
          ok: false,
          complaints: [],
          approvals: [],
          error: 'Sign in with a verified account to load complaint versions.',
        };
      }
      try {
        const [complaints, approvals] = await Promise.all([
          listCaseComplaints(authUser.uid, caseId),
          listCaseApprovals(authUser.uid, caseId),
        ]);
        const approvalByVersion = new Map(approvals.map((a) => [a.complaintVersion, a]));
        const enriched = complaints.map((c) => {
          const ap = approvalByVersion.get(c.version);
          return ap
            ? { ...c, approvedAt: ap.approvedAt, approvalStatement: ap.approvalStatement }
            : c;
        });
        return { ok: true, complaints: enriched, approvals };
      } catch {
        return {
          ok: false,
          complaints: [],
          approvals: [],
          error: 'Unable to load complaint versions from Firestore right now.',
        };
      }
    },
    [authUser, demoApprovalsByCase, demoComplaintsByCase, firestoreStatus, isDemoMode]
  );

  const saveCaseComplaintDraft = useCallback(
    async (params: {
      caseId: string;
      existingVersion?: number;
      createNewVersion?: boolean;
      draftKind: ComplaintDraftKind;
      recipient: string;
      subject: string;
      body: string;
      attachmentIds: string[];
      language: AppLanguage;
      generatedBy: ComplaintDraftVersion['generatedBy'];
    }): Promise<{
      ok: boolean;
      complaintId?: string;
      version?: number;
      error?: string;
      diagnostic?: FirestoreSaveDiagnostic;
    }> => {
      if (isDemoMode) {
        const existing = demoComplaintsByCase[params.caseId] ?? [];
        const targetExisting = params.existingVersion
          ? existing.find((c) => c.version === params.existingVersion)
          : undefined;

        if (targetExisting && !params.createNewVersion) {
          if (targetExisting.status !== 'draft') {
            return {
              ok: false,
              error:
                'Approved complaint versions cannot be edited. Save as a new draft version instead.',
            };
          }
          const updated: ComplaintDraftVersion = {
            ...targetExisting,
            recipient: params.recipient,
            recipientRequiresVerification: params.recipient.toLowerCase().includes('verif'),
            subject: params.subject,
            body: params.body,
            attachmentIds: params.attachmentIds.slice(0, 5),
            language: params.language,
            updatedAt: 'Just now',
          };
          setDemoComplaintsByCase((prev) => ({
            ...prev,
            [params.caseId]: (prev[params.caseId] ?? []).map((item) =>
              item.version === updated.version ? updated : item
            ),
          }));
          return { ok: true, complaintId: updated.id, version: updated.version };
        }

        const nextVersion = existing.reduce((max, item) => Math.max(max, item.version), 0) + 1;
        const complaintId = `v${nextVersion}`;
        const created: ComplaintDraftVersion = {
          id: complaintId,
          caseId: params.caseId,
          version: nextVersion,
          draftKind: params.draftKind,
          status: 'draft',
          language: params.language,
          recipient: params.recipient,
          recipientRequiresVerification: params.recipient.toLowerCase().includes('verif'),
          subject: params.subject,
          body: params.body,
          attachmentIds: params.attachmentIds.slice(0, 5),
          generatedBy: params.generatedBy,
          createdAt: 'Just now',
          updatedAt: 'Just now',
        };
        setDemoComplaintsByCase((prev) => ({
          ...prev,
          [params.caseId]: [created, ...(prev[params.caseId] ?? [])],
        }));
        setCases((prev) =>
          prev.map((c) =>
            c.id === params.caseId
              ? { ...c, latestComplaintVersion: nextVersion, updatedAt: 'Just now' }
              : c
          )
        );
        return { ok: true, complaintId, version: nextVersion };
      }

      if (!authUser || !authUser.emailVerified || firestoreStatus !== 'ready') {
        return { ok: false, error: 'Cloud case storage is not ready.' };
      }

      try {
        if (params.existingVersion && !params.createNewVersion) {
          await updateComplaintDraftVersion({
            uid: authUser.uid,
            caseId: params.caseId,
            version: params.existingVersion,
            recipient: params.recipient,
            subject: params.subject,
            body: params.body,
            attachmentIds: params.attachmentIds,
          });
          return {
            ok: true,
            complaintId: `v${params.existingVersion}`,
            version: params.existingVersion,
          };
        }

        const created = await createComplaintDraftVersion({
          uid: authUser.uid,
          caseId: params.caseId,
          draftKind: params.draftKind,
          recipient: params.recipient,
          subject: params.subject,
          body: params.body,
          attachmentIds: params.attachmentIds,
        });
        const refreshed = await listUserCases(authUser.uid, 250);
        setCases(refreshed);
        return { ok: true, complaintId: created.complaintId, version: created.version };
      } catch (err) {
        const diagnostic =
          err instanceof FirestoreOperationError
            ? err.diagnostic
            : buildSanitizedFirestoreDiagnostic(
                err,
                'save_case_complaint_draft',
                OperationType.WRITE,
                `users/${authUser.uid}/cases/${params.caseId}/complaints`,
                { expectedUid: authUser.uid, transactionStage: 'save_complaint_draft' }
              );
        setLastFirestoreDiagnostic(diagnostic);
        return {
          ok: false,
          diagnostic,
          error:
            err instanceof Error && err.message.includes('locked')
              ? 'Approved complaint versions cannot be edited. Save as a new draft version instead.'
              : 'Unable to save this complaint draft right now. Please retry.',
        };
      }
    },
    [authUser, demoComplaintsByCase, firestoreStatus, isDemoMode]
  );

  const approveCaseComplaintDraft = useCallback(
    async (params: {
      caseId: string;
      version: number;
      approvalStatement?: string;
    }): Promise<{
      ok: boolean;
      approvalId?: string;
      error?: string;
      diagnostic?: FirestoreSaveDiagnostic;
    }> => {
      const approvalId = `v${params.version}`;
      const statement =
        params.approvalStatement ||
        `User reviewed and approved complaint draft ${approvalId}. No external email or portal submission was triggered.`;

      if (isDemoMode) {
        const list = demoComplaintsByCase[params.caseId] ?? [];
        const target = list.find((c) => c.version === params.version);
        if (!target || target.status !== 'draft') {
          return { ok: false, error: 'Only unapproved draft versions can be approved.' };
        }
        setDemoComplaintsByCase((prev) => ({
          ...prev,
          [params.caseId]: (prev[params.caseId] ?? []).map((item) =>
            item.version === params.version
              ? {
                  ...item,
                  status: 'approved',
                  updatedAt: 'Just now',
                  approvedAt: 'Just now',
                  approvalStatement: statement,
                }
              : item
          ),
        }));
        const approvalRec: ComplaintApprovalRecord = {
          id: approvalId,
          caseId: params.caseId,
          complaintId: approvalId,
          complaintVersion: params.version,
          draftKind: target.draftKind,
          recipient: target.recipient,
          subject: target.subject,
          body: target.body,
          attachmentIds: target.attachmentIds,
          approvalStatement: statement,
          proofScope: 'user_client_approval',
          approvedAt: 'Just now',
        };
        setDemoApprovalsByCase((prev) => ({
          ...prev,
          [params.caseId]: [approvalRec, ...(prev[params.caseId] ?? [])],
        }));
        setCases((prev) =>
          prev.map((c) =>
            c.id === params.caseId
              ? {
                  ...c,
                  status: c.status === 'Escalated' ? 'Escalated' : 'In Progress',
                  lifecycleStage: 'user_approved',
                  latestApprovedVersion: params.version,
                  latestApprovalId: approvalId,
                  updatedAt: 'Just now',
                  nextDeadline: `User approved draft ${approvalId} · Not externally submitted`,
                  evidence: c.evidence.map((ev) =>
                    target.attachmentIds.includes(ev.id)
                      ? { ...ev, lockedByApprovalId: ev.lockedByApprovalId || approvalId }
                      : ev
                  ),
                  timeline: [
                    ...c.timeline,
                    {
                      id: `tl-ap-${Date.now()}`,
                      date: 'Today · Just now',
                      title: `Complaint draft ${approvalId} approved by user (Demo)`,
                      actor: 'You',
                      rawActor: 'user',
                      verificationLevel: 'user_reported',
                      detail: statement,
                    },
                  ],
                }
              : c
          )
        );
        return { ok: true, approvalId };
      }

      if (!authUser || !authUser.emailVerified || firestoreStatus !== 'ready') {
        return { ok: false, error: 'Cloud case storage is not ready.' };
      }

      try {
        const res = await approveExistingComplaintVersion({
          uid: authUser.uid,
          caseId: params.caseId,
          version: params.version,
          approvalStatement: statement,
        });
        const refreshed = await listUserCases(authUser.uid, 250);
        setCases(refreshed);
        return { ok: true, approvalId: res.approvalId };
      } catch (err) {
        const diagnostic =
          err instanceof FirestoreOperationError
            ? err.diagnostic
            : buildSanitizedFirestoreDiagnostic(
                err,
                'approve_existing_complaint_version',
                OperationType.UPDATE,
                `users/${authUser.uid}/cases/${params.caseId}/complaints/${approvalId}`,
                { expectedUid: authUser.uid, transactionStage: 'tx_approve_complaint_and_lock_evidence' }
              );
        setLastFirestoreDiagnostic(diagnostic);
        return {
          ok: false,
          diagnostic,
          error: 'Unable to record approval for this complaint version right now. Please retry.',
        };
      }
    },
    [authUser, demoComplaintsByCase, firestoreStatus, isDemoMode]
  );

  const unreadCount = notifications.filter((n) => n.unread).length;
  const demoBaseProfile = firebaseAuthService.createDemoProfile();
  const user: AuthUserProfile = isDemoMode
    ? demoDisplayName
      ? { ...demoBaseProfile, displayName: demoDisplayName }
      : demoBaseProfile
    : authUser || UNAUTHENTICATED_FALLBACK_PROFILE;

  return (
    <AppContext.Provider
      value={{
        language,
        setLanguage,
        appearance,
        setAppearance,
        resolvedTheme,
        accessibility,
        setAccessibility,
        privacy,
        setPrivacy,
        authUser,
        authLoading,
        isDemoMode,
        sessionNotice,
        clearSessionNotice: () => setSessionNotice(null),
        user,
        enterDemoMode,
        exitDemoMode,
        syncAuthenticatedUser,
        updateDisplayName,
        signOutUser,
        refreshAuthUser,
        deleteAccountAndData,
        firestoreStatus,
        firestoreMessage,
        firestoreLoading,
        lastFirestoreDiagnostic,
        checkFirestoreReadiness,
        cases,
        refreshUserCases,
        checkIntakeDuplicatesLive,
        saveConfirmedIntakeCase,
        archiveDuplicateCases,
        pausedIntakeSession,
        setPausedIntakeSession,
        addCaseFromApproval,
        addCaseReply,
        markCaseResolved,
        notifications,
        markNotificationRead,
        markAllNotificationsRead,
        unreadCount,
        draft,
        setDraft,
        addEvidenceFile,
        removeEvidenceFile,
        resetDemoWorkspace,
        sessionEvidenceByCase,
        upsertSessionEvidence,
        removeSessionEvidence,
        persistCaseEvidenceMetadata,
        deleteCaseEvidenceMetadata,
        applyEvidenceReconciliationToCase,
        loadCaseComplaintVersions,
        saveCaseComplaintDraft,
        approveCaseComplaintDraft,
      }}
    >
      {children}
    </AppContext.Provider>
  );
};

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useApp must be used inside AppProvider');
  }
  return ctx;
}
