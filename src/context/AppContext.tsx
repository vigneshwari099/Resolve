import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type { AppLanguage } from '@/src/theme/tokens';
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
  appendUserTimelineEntry,
  createApprovedCaseWithVersionedComplaint,
  ensureUserProfileDoc,
  listUserCases,
  listUserNotifications,
  markCaseUserResolved,
  markUserNotificationRead,
  purgeAllUserFirestoreData,
  updateUserProfilePreferences,
} from '@/src/services/firestoreRepository';

export type AppearanceMode = 'light' | 'dark' | 'system';

interface DraftWorkflowState {
  category: GrievanceCase['category'];
  issueText: string;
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
  signOutUser: () => Promise<AuthActionResult>;
  refreshAuthUser: () => Promise<AuthActionResult>;
  deleteAccountAndData: () => Promise<{ ok: boolean; message: string; requiresRecentLogin?: boolean }>;

  // Live Cloud Firestore Readiness & Persistence States
  firestoreStatus: FirestoreReadinessStatus;
  firestoreMessage: string;
  firestoreLoading: boolean;
  checkFirestoreReadiness: () => Promise<void>;

  // Cases, Notifications & Draft Workflow
  cases: GrievanceCase[];
  addCaseFromApproval: (params: {
    merchant: string;
    category: GrievanceCase['category'];
    title: string;
    disputedAmount: number;
    authority: string;
    summary: string;
  }) => Promise<{ ok: boolean; caseItem?: GrievanceCase; error?: string }>;
  addCaseReply: (
    caseId: string,
    actor: 'You' | 'Merchant',
    detail: string
  ) => Promise<{ ok: boolean; error?: string }>;
  markCaseResolved: (caseId: string) => Promise<{ ok: boolean; error?: string }>;
  notifications: NotificationItem[];
  markNotificationRead: (id: string) => Promise<void>;
  markAllNotificationsRead: () => Promise<void>;
  unreadCount: number;
  draft: DraftWorkflowState;
  setDraft: React.Dispatch<React.SetStateAction<DraftWorkflowState>>;
  addEvidenceFile: (item: EvidenceItem) => void;
  removeEvidenceFile: (id: string) => void;
  resetDemoWorkspace: () => void;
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
  provider: 'password',
  isDemoMode: false,
};

export const AppProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [language, setLanguageState] = useState<AppLanguage>(() => {
    const saved = typeof localStorage !== 'undefined' ? localStorage.getItem('resolve_lang') : null;
    return saved === 'ta' || saved === 'hi' ? saved : 'en';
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

  const [privacy, setPrivacy] = useState<PrivacySettings>({
    autoMaskPII: true,
    keepVoiceTranscripts: false,
  });

  // Live Auth State — NEVER fabricates an authenticated user in production mode
  const [authUser, setAuthUser] = useState<AuthUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState<boolean>(true);
  const [isDemoMode, setIsDemoMode] = useState<boolean>(false);
  const [sessionNotice, setSessionNotice] = useState<string | null>(null);

  // Live Firestore Readiness & State
  const [firestoreStatus, setFirestoreStatus] = useState<FirestoreReadinessStatus>('idle');
  const [firestoreMessage, setFirestoreMessage] = useState<string>('');
  const [firestoreLoading, setFirestoreLoading] = useState<boolean>(false);

  // Domain State: starts empty in production; only holds synthetic data in explicit Demo Mode
  const [cases, setCases] = useState<GrievanceCase[]>([]);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [draft, setDraft] = useState<DraftWorkflowState>(EMPTY_LIVE_DRAFT);

  // Subscribe to real Firebase Auth state
  useEffect(() => {
    const unsubscribe = firebaseAuthService.subscribeToAuthState((nextUser) => {
      setAuthUser(nextUser);
      setAuthLoading(false);
      if (nextUser) {
        // Real authenticated user always exits Demo Mode
        setIsDemoMode(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Load real Cloud Firestore data for verified authenticated user (no synthetic fallback!)
  const checkFirestoreReadiness = useCallback(async () => {
    if (isDemoMode || !authUser || !authUser.emailVerified) {
      return;
    }

    setFirestoreLoading(true);
    setFirestoreStatus('checking');
    const readiness = await testFirestoreReadiness(authUser.uid);
    setFirestoreStatus(readiness.status);
    setFirestoreMessage(readiness.message);

    if (readiness.status !== 'ready') {
      // Strictly preserve empty live collections — never silently inject synthetic demo data
      setCases([]);
      setNotifications([]);
      setFirestoreLoading(false);
      return;
    }

    try {
      await ensureUserProfileDoc({
        uid: authUser.uid,
        displayName: authUser.displayName,
        email: authUser.email,
        preferredLanguage: language,
        appearanceMode: appearance,
        accessibility,
        privacy,
      });
      const [liveCases, liveNotifications] = await Promise.all([
        listUserCases(authUser.uid, 25),
        listUserNotifications(authUser.uid, 30),
      ]);
      setCases(liveCases);
      setNotifications(liveNotifications);
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.toLowerCase().includes('permission')) {
        setFirestoreStatus('permission_denied');
        setFirestoreMessage('You do not currently have access to cloud case storage.');
      } else {
        setFirestoreStatus('offline');
        setFirestoreMessage('Unable to connect. Please try again.');
      }
      setCases([]);
      setNotifications([]);
    } finally {
      setFirestoreLoading(false);
    }
  }, [accessibility, appearance, authUser, isDemoMode, language, privacy]);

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

  // Sync language attribute to <html>
  useEffect(() => {
    document.documentElement.lang = language;
    localStorage.setItem('resolve_lang', language);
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
    setLanguageState(lang);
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
    setIsDemoMode(true);
    setSessionNotice(null);
  };

  const exitDemoMode = () => {
    setIsDemoMode(false);
    setCases([]);
    setNotifications([]);
    setDraft(EMPTY_LIVE_DRAFT);
  };

  const signOutUser = async (): Promise<AuthActionResult> => {
    setIsDemoMode(false);
    const res = await firebaseAuthService.logout();
    setAuthUser(null);
    setCases([]);
    setNotifications([]);
    setDraft(EMPTY_LIVE_DRAFT);
    setFirestoreStatus('idle');
    setFirestoreMessage('');
    return res;
  };

  const refreshAuthUser = async (): Promise<AuthActionResult> => {
    const res = await firebaseAuthService.reloadCurrentUser();
    if (res.ok && res.user) {
      setAuthUser(res.user);
    } else if (res.code === 'auth/user-token-expired' || res.code === 'auth/id-token-expired') {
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

    setAuthUser(null);
    setCases([]);
    setNotifications([]);
    setDraft(EMPTY_LIVE_DRAFT);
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
  }): Promise<{ ok: boolean; caseItem?: GrievanceCase; error?: string }> => {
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
          'Cloud Firestore is not yet ready for live writes. Publish the reviewed firestore.rules first.',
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

      const refreshed = await listUserCases(authUser.uid, 25);
      setCases(refreshed);
      const found = refreshed.find((c) => c.id === created.caseId);
      setDraft((prev) => ({ ...prev, lastResolvedCaseId: created.caseId }));
      return { ok: true, caseItem: found };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? 'Could not persist case to Cloud Firestore. Ensure reviewed security rules are published.'
            : 'Failed to save case.',
      };
    }
  };

  const addCaseReply = async (
    caseId: string,
    actor: 'You' | 'Merchant',
    detail: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const trimmed = detail.trim();
    if (!trimmed) return { ok: false, error: 'Please enter a message first.' };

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
      const refreshed = await listUserCases(authUser.uid, 25);
      setCases(refreshed);
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to save timeline entry to Cloud Firestore.' };
    }
  };

  const markCaseResolved = async (caseId: string): Promise<{ ok: boolean; error?: string }> => {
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
      const refreshed = await listUserCases(authUser.uid, 25);
      setCases(refreshed);
      setDraft((prev) => ({ ...prev, lastResolvedCaseId: caseId }));
      return { ok: true };
    } catch {
      return { ok: false, error: 'Unable to update case status in Cloud Firestore.' };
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
  };

  const unreadCount = notifications.filter((n) => n.unread).length;
  const user: AuthUserProfile = isDemoMode
    ? firebaseAuthService.createDemoProfile()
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
        signOutUser,
        refreshAuthUser,
        deleteAccountAndData,
        firestoreStatus,
        firestoreMessage,
        firestoreLoading,
        checkFirestoreReadiness,
        cases,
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
