import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  CreditCard,
  Edit3,
  FileEdit,
  FileWarning,
  HelpCircle,
  Loader2,
  Mic,
  MicOff,
  PauseCircle,
  ReceiptIndianRupee,
  RefreshCcw,
  RotateCcw,
  Send,
  ShieldCheck,
  Square,
  Volume2,
  XCircle,
} from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import {
  DuplicateGrievancePanel,
  type ClarificationDetailsPayload,
} from '@/src/components/DuplicateGrievancePanel';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { Input, Textarea } from '@/src/components/ui/input';
import { useApp } from '@/src/context/AppContext';
import {
  getDuplicateTranslations,
  getTranslations,
  getUniqueWorkflowTranslations,
} from '@/src/i18n/translations';
import {
  extensionForAudioMime,
  pickSupportedRecorderMimeType,
  playEncodedAudio,
  type AudioPlaybackHandle,
} from '@/src/lib/audioPlayback';
import {
  classifyIntakeDuplicate,
  type IntakeDuplicateAssessment,
  type PotentialDuplicateMatch,
} from '@/src/lib/duplicateDetection';
import {
  clearPersistedIntakeSession,
  generateIntakeSessionId,
  loadPersistedIntakeSession,
  savePersistedIntakeSession,
  type SavedCaseOutcomeMeta,
} from '@/src/lib/intakeSessionStorage';
import { cn } from '@/src/lib/utils';
import {
  LANGUAGE_TO_SARVAM_LOCALE,
  SarvamClientError,
  sarvamClient,
} from '@/src/services/sarvam';
import type { AuroraBloomState } from '@/src/theme/tokens';
import {
  CATEGORY_FIELD_DEFINITIONS,
  GRIEVANCE_CATEGORIES,
  UNKNOWN_FACT,
  applyUserCategoryChange,
  applyUserConfirmedFact,
  canTransitionIntakeState,
  computeIntakeProgress,
  computeMissingFields,
  createInitialIntakeRecord,
  finalizeUserConfirmation,
  formatFactValueForDisplay,
  formatPaiseToInr,
  getEffectiveFactValue,
  getFieldLabel,
  hasFactValue,
  isValidGrievanceCategory,
  mergeAiExtractionSafely,
  parseInrToPaise,
  redactSensitiveUserData,
  transitionIntakeState,
  type GrievanceCategory,
  type IntakeConversationTurn,
  type IntakeFactKey,
  type IntakeFactValue,
  type IntakeWorkflowState,
  type StructuredGrievanceRecord,
  type SupportedIntakeLanguage,
} from '@/src/types/grievanceIntake';

interface IntakeRouteState {
  category?: GrievanceCategory;
  initialText?: string;
  mode?: 'voice' | 'text';
  resumePaused?: boolean;
  freshStart?: boolean;
  freshToken?: number;
}

function getIntakeUiCopy(lang: SupportedIntakeLanguage) {
  const dict = getTranslations(lang);
  const intake = dict.intake;
  const uw = getUniqueWorkflowTranslations(lang);
  return {
    pageTitle: intake.title,
    subtitle: intake.subtitle,
    welcomeGeneric: intake.welcomeGeneric,
    welcomeWithCategory: (cat: string) => `${intake.welcomeWithCategoryPrefix} ${cat}.`,
    categoryLabels: intake.categoryLabels,
    inputPlaceholder: intake.inputPlaceholder,
    send: intake.send,
    skipDetail: intake.skipQuestion,
    reviewNow: intake.reviewTitle,
    pause: intake.pause,
    cancel: intake.cancel,
    listen: intake.listen,
    stopAudio: intake.stopAudio,
    startVoice: intake.recordVoice,
    stopVoice: intake.stopRecording,
    editTranscriptHint: intake.originalStatementLabel,
    reviewTitle: intake.reviewTitle,
    reviewSubtitle: intake.reviewSubtitle,
    confirmCheckbox: intake.confirmCheckbox,
    saveCase: intake.saveCase,
    savingCase: intake.savingCase,
    backToChat: dict.nav.backToHome,
    savedTitle: uw.newCaseSavedTitle,
    savedSubtitle: uw.newCaseSavedSubtitle,
    skipReplyPrefix: intake.skipReplyPrefix,
    statusLabels: intake.statusLabels,
    backToHome: dict.nav.backToHome,
  };
}

const CATEGORY_ICONS: Record<GrievanceCategory, React.FC<{ className?: string }>> = {
  'Failed Payment': CreditCard,
  'Delayed Refund': RefreshCcw,
  'Incorrect Billing': ReceiptIndianRupee,
  'Consumer Dispute': FileWarning,
};

function statusLabelForState(
  state: IntakeWorkflowState,
  lang: SupportedIntakeLanguage
): string {
  return getTranslations(lang).intake.statusLabels[state];
}

export const GrievanceIntakePage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const [searchParams] = useSearchParams();
  const {
    language,
    setLanguage,
    accessibility,
    privacy,
    resolvedTheme,
    user,
    isDemoMode,
    cases,
    setDraft,
    refreshUserCases,
    checkIntakeDuplicatesLive,
    saveConfirmedIntakeCase,
    pausedIntakeSession,
    setPausedIntakeSession,
  } = useApp();

  const routeState = (location.state as IntakeRouteState | null) ?? null;
  const queryCategory = searchParams.get('category');
  const initialCategory: GrievanceCategory | null =
    routeState?.category && isValidGrievanceCategory(routeState.category)
      ? routeState.category
      : queryCategory && isValidGrievanceCategory(queryCategory)
        ? queryCategory
        : null;

  const activeOwnerUid = isDemoMode ? user.uid || 'demo-user' : user.uid || '';
  const shouldResumePaused =
    Boolean(routeState?.resumePaused) && Boolean(pausedIntakeSession) && !initialCategory;
  const hasFreshLaunchIntent =
    Boolean(routeState?.freshStart) ||
    Boolean(routeState?.initialText?.trim()) ||
    Boolean(initialCategory);

  const uiCopy = getIntakeUiCopy(language);
  const uw = getUniqueWorkflowTranslations(language);

  const [initialBootState] = useState<{
    sessionId: string;
    record: StructuredGrievanceRecord;
    messages: IntakeConversationTurn[];
    activeQuestionField: IntakeFactKey | null;
    savedResult: SavedCaseOutcomeMeta | null;
    originatedFromVoice: boolean;
    restoredUnfinishedDraft: boolean;
  }>(() => {
    const persisted = !shouldResumePaused
      ? loadPersistedIntakeSession(activeOwnerUid, isDemoMode)
      : null;

    if (shouldResumePaused && pausedIntakeSession) {
      return {
        sessionId: persisted?.sessionId || generateIntakeSessionId(),
        record: pausedIntakeSession.record,
        messages: pausedIntakeSession.messages,
        activeQuestionField: pausedIntakeSession.activeQuestionField,
        savedResult: null,
        originatedFromVoice: Boolean(pausedIntakeSession.originatedFromVoice),
        restoredUnfinishedDraft: true,
      };
    }

    // Never restore a completed SAVED session when the user intentionally launched a new grievance
    if (persisted && !hasFreshLaunchIntent) {
      const restoredSaved: SavedCaseOutcomeMeta | null = persisted.savedResult
        ? { ...persisted.savedResult }
        : null;
      const isUnfinishedDraft =
        !restoredSaved &&
        persisted.record.intakeStatus !== 'SAVED' &&
        Boolean(
          persisted.record.originalDescription?.trim() ||
            persisted.record.merchant ||
            persisted.record.amountPaise
        );
      return {
        sessionId: persisted.sessionId,
        record: persisted.record,
        messages: [
          {
            id: 'welcome-0',
            role: 'assistant',
            text: getIntakeUiCopy(language).welcomeGeneric,
            language,
            timestamp: new Date().toISOString(),
            inputMode: 'system',
            askedFieldKey: null,
          },
        ],
        activeQuestionField: persisted.activeQuestionField,
        savedResult: restoredSaved,
        originatedFromVoice: Boolean(persisted.originatedFromVoice),
        restoredUnfinishedDraft: isUnfinishedDraft,
      };
    }

    if (hasFreshLaunchIntent && activeOwnerUid) {
      clearPersistedIntakeSession(activeOwnerUid, isDemoMode);
    }

    const initialCopy = getIntakeUiCopy(language);
    const greeting = initialCategory
      ? initialCopy.welcomeWithCategory(initialCopy.categoryLabels[initialCategory])
      : initialCopy.welcomeGeneric;

    return {
      sessionId: generateIntakeSessionId(),
      record: createInitialIntakeRecord({
        ownerUid: activeOwnerUid || 'pending-user',
        preferredLanguage: language,
        preselectedCategory: initialCategory,
        initialDescription: routeState?.initialText || '',
      }),
      messages: [
        {
          id: 'welcome-0',
          role: 'assistant',
          text: greeting,
          language,
          timestamp: new Date().toISOString(),
          inputMode: 'system',
          askedFieldKey: null,
        },
      ],
      activeQuestionField: null,
      savedResult: null,
      originatedFromVoice: routeState?.mode === 'voice',
      restoredUnfinishedDraft: false,
    };
  });

  const [sessionId, setSessionId] = useState<string>(initialBootState.sessionId);
  const [record, setRecord] = useState<StructuredGrievanceRecord>(initialBootState.record);
  const [messages, setMessages] = useState<IntakeConversationTurn[]>(initialBootState.messages);
  const [activeQuestionField, setActiveQuestionField] = useState<IntakeFactKey | null>(
    initialBootState.activeQuestionField
  );
  const [originatedFromVoice, setOriginatedFromVoice] = useState<boolean>(
    initialBootState.originatedFromVoice
  );

  const [inputText, setInputText] = useState<string>('');
  const [fromVoiceTranscript, setFromVoiceTranscript] = useState<boolean>(false);
  const [sendingTurn, setSendingTurn] = useState<boolean>(false);
  const [turnError, setTurnError] = useState<{
    message: string;
    retryable: boolean;
    sessionExpired?: boolean;
  } | null>(null);
  const [safetyNotice, setSafetyNotice] = useState<string | null>(null);

  // Voice capture & playback states
  const [isRecording, setIsRecording] = useState<boolean>(false);
  const [isTranscribing, setIsTranscribing] = useState<boolean>(false);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const [audioLevel, setAudioLevel] = useState<number>(0.2);
  const [speakingMessageId, setSpeakingMessageId] = useState<string | null>(null);
  const [loadingAudioId, setLoadingAudioId] = useState<string | null>(null);

  // Review & confirmation state
  const [editingFieldKey, setEditingFieldKey] = useState<IntakeFactKey | null>(null);
  const [editingDraftValue, setEditingDraftValue] = useState<string>('');
  const [confirmationChecked, setConfirmationChecked] = useState<boolean>(false);
  const [separateTransactionConfirmed, setSeparateTransactionConfirmed] = useState<boolean>(false);
  const [checkingDuplicates, setCheckingDuplicates] = useState<boolean>(false);
  const [liveDuplicateState, setLiveDuplicateState] = useState<{
    fingerprint: string;
    assessment: IntakeDuplicateAssessment;
  } | null>(null);
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [isRetryingRefresh, setIsRetryingRefresh] = useState<boolean>(false);
  const [lockVerificationFailed, setLockVerificationFailed] = useState<boolean>(false);
  const [restoredDraftNotice, setRestoredDraftNotice] = useState<boolean>(
    initialBootState.restoredUnfinishedDraft
  );
  const [saveError, setSaveError] = useState<{
    message: string;
    sessionExpired?: boolean;
  } | null>(null);
  const [savedCaseResult, setSavedCaseResult] = useState<SavedCaseOutcomeMeta | null>(
    initialBootState.savedResult
  );

  const streamRef = useRef<MediaStream | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const recordedChunksRef = useRef<Blob[]>([]);
  const audioCtxRef = useRef<AudioContext | null>(null);
  const rafRef = useRef<number | null>(null);
  const playbackRef = useRef<AudioPlaybackHandle | null>(null);
  const turnAbortRef = useRef<AbortController | null>(null);
  const lastSubmittedRef = useRef<{
    text: string;
    mode: 'voice' | 'text';
    skippedField?: IntakeFactKey | null;
  } | null>(null);
  const autoSubmittedInitialRef = useRef<boolean>(false);
  const saveLockRef = useRef<boolean>(false);
  const chatEndRef = useRef<HTMLDivElement | null>(null);

  const workflowState = record.intakeStatus;
  const progressPercent = useMemo(() => computeIntakeProgress(record), [record]);
  const missingFields = useMemo(() => computeMissingFields(record), [record]);

  const bloomState: AuroraBloomState = useMemo(() => {
    if (isRecording) return 'listening';
    if (isTranscribing || sendingTurn || workflowState === 'SAVING') return 'processing';
    if (speakingMessageId) return 'speaking';
    if (workflowState === 'SAVED' || workflowState === 'REVIEW_REQUIRED') return 'completed';
    return 'idle';
  }, [isRecording, isTranscribing, sendingTurn, speakingMessageId, workflowState]);

  const stopRecordingMedia = () => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current) {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setAudioLevel(0.2);
  };

  const stopAssistantAudio = () => {
    if (playbackRef.current) {
      playbackRef.current.stop();
      playbackRef.current = null;
    }
    setSpeakingMessageId(null);
    setLoadingAudioId(null);
  };

  useEffect(() => {
    return () => {
      stopRecordingMedia();
      stopAssistantAudio();
      turnAbortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (typeof chatEndRef.current?.scrollIntoView === 'function') {
      chatEndRef.current.scrollIntoView({ behavior: accessibility.reducedMotion ? 'auto' : 'smooth' });
    }
  }, [messages.length, accessibility.reducedMotion]);

  // Keep preferredLanguage synchronized on the record when user switches language
  useEffect(() => {
    setRecord((prev) =>
      prev.preferredLanguage === language
        ? prev
        : { ...prev, preferredLanguage: language, updatedAt: new Date().toISOString() }
    );
  }, [language]);

  // Persist minimized owner-scoped session recovery state in sessionStorage ONLY
  // (never localStorage, never conversation history, reduced to opaque receipt after save).
  useEffect(() => {
    if (!activeOwnerUid) return;
    if (record.intakeStatus === 'CANCELLED') {
      clearPersistedIntakeSession(activeOwnerUid, isDemoMode);
      return;
    }
    savePersistedIntakeSession(
      activeOwnerUid,
      isDemoMode,
      {
        version: 2,
        ownerUid: activeOwnerUid,
        sessionId,
        record: {
          ...record,
          ownerUid: activeOwnerUid,
        },
        messages: [],
        activeQuestionField,
        savedResult: savedCaseResult,
        originatedFromVoice,
        updatedAt: new Date().toISOString(),
      },
      {
        keepVoiceTranscripts: privacy.keepVoiceTranscripts,
        originatedFromVoice,
      }
    );
  }, [
    activeOwnerUid,
    isDemoMode,
    sessionId,
    record,
    activeQuestionField,
    savedCaseResult,
    originatedFromVoice,
    privacy.keepVoiceTranscripts,
  ]);

  // Owner-scoped intelligent case identification (local immediate + live paginated check)
  const duplicateFingerprint = useMemo(
    () =>
      [
        record.category ?? '',
        record.merchant ?? '',
        record.amountPaise ?? '',
        record.transactionReference ?? '',
        String(record.userConfirmedFacts?.invoiceOrOrderNumber ?? ''),
        String(record.userConfirmedFacts?.productOrService ?? ''),
        record.relevantDates.transactionDate ?? '',
        record.relevantDates.purchaseDate ?? '',
        record.relevantDates.refundRequestDate ?? '',
        record.caseId,
      ].join('|'),
    [
      record.category,
      record.merchant,
      record.amountPaise,
      record.transactionReference,
      record.userConfirmedFacts,
      record.relevantDates.transactionDate,
      record.relevantDates.purchaseDate,
      record.relevantDates.refundRequestDate,
      record.caseId,
    ]
  );

  const localDuplicateAssessment = useMemo(
    () =>
      classifyIntakeDuplicate(record, cases, {
        source: 'local_cache',
        includeSameCaseId: false,
      }),
    [record, cases]
  );

  // Trigger fresh owner-scoped check as early as sufficient transaction details appear
  // (during conversation AND immediately on Review & Confirmation).
  useEffect(() => {
    if (workflowState === 'SAVED' || workflowState === 'CANCELLED') return;
    const confirmedOrder =
      typeof record.userConfirmedFacts?.invoiceOrOrderNumber === 'string'
        ? record.userConfirmedFacts.invoiceOrOrderNumber.trim()
        : '';
    const hasCheckableSignal = Boolean(
      (record.transactionReference && record.transactionReference !== UNKNOWN_FACT) ||
        (confirmedOrder && confirmedOrder !== UNKNOWN_FACT) ||
        (record.merchant &&
          record.merchant !== UNKNOWN_FACT &&
          typeof record.amountPaise === 'number' &&
          record.amountPaise > 0)
    );
    if (!hasCheckableSignal) {
      setLiveDuplicateState(null);
      return;
    }

    let cancelled = false;
    const delayMs =
      workflowState === 'REVIEW_REQUIRED' || workflowState === 'CONFIRMED' ? 0 : 300;
    const timer = window.setTimeout(() => {
      setCheckingDuplicates(true);
      void checkIntakeDuplicatesLive(record)
        .then((assessment) => {
          if (cancelled) return;
          const filteredMatches = assessment.matches.filter(
            (m) => m.matchKind !== 'same_intake_session'
          );
          const filteredExact =
            filteredMatches.find((m) => m.classification === 'EXACT_DUPLICATE') ?? null;
          const normalizedAssessment: IntakeDuplicateAssessment = {
            ...assessment,
            matches: filteredMatches,
            exactMatch: filteredExact,
            primaryMatch: filteredMatches[0] ?? null,
            classification: filteredExact
              ? 'EXACT_DUPLICATE'
              : filteredMatches.length > 0
                ? 'CLARIFICATION_REQUIRED'
                : 'UNIQUE',
            requiresClarification: !filteredExact && filteredMatches.length > 0,
          };
          setLiveDuplicateState({
            fingerprint: duplicateFingerprint,
            assessment: normalizedAssessment,
          });
        })
        .catch(() => {
          // Local classification remains active seamlessly
        })
        .finally(() => {
          if (!cancelled) setCheckingDuplicates(false);
        });
    }, delayMs);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [duplicateFingerprint, workflowState, checkIntakeDuplicatesLive, record]);

  const effectiveDuplicateAssessment: IntakeDuplicateAssessment = useMemo(() => {
    if (liveDuplicateState && liveDuplicateState.fingerprint === duplicateFingerprint) {
      return liveDuplicateState.assessment;
    }
    return localDuplicateAssessment;
  }, [liveDuplicateState, duplicateFingerprint, localDuplicateAssessment]);

  const isExactDuplicateBlocked =
    effectiveDuplicateAssessment.classification === 'EXACT_DUPLICATE';
  const hasPotentialDuplicates =
    effectiveDuplicateAssessment.classification === 'CLARIFICATION_REQUIRED' ||
    effectiveDuplicateAssessment.classification === 'POTENTIAL_DUPLICATE';

  // Reset separate-transaction acknowledgment whenever the matched set changes
  const duplicateIdsKey = effectiveDuplicateAssessment.matches
    .map((m) => `${m.classification}:${m.caseId}`)
    .join(',');
  useEffect(() => {
    setSeparateTransactionConfirmed(false);
  }, [duplicateIdsKey]);

  // Consume freshStart route state cleanly: reset when clicking New Grievance while already mounted
  // on a completed session, and clear freshStart from history.state so browser reload preserves progress.
  const consumedFreshKeyRef = useRef<string | null>(
    routeState?.freshStart ? location.key : null
  );
  useEffect(() => {
    if (!routeState?.freshStart) return;
    const alreadyConsumedOnMount = consumedFreshKeyRef.current === location.key;
    if (!alreadyConsumedOnMount) {
      consumedFreshKeyRef.current = location.key;
      handleRestartFresh();
    }
    // Clear freshStart from history state once consumed (preserve auto-submit initialText first)
    if (!routeState.initialText?.trim()) {
      navigate('/app/intake', { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [location.key, routeState?.freshStart]);

  // If navigated from Home text input or Voice Assistant with an initial description, run turn 1 automatically
  useEffect(() => {
    const initialText = routeState?.initialText?.trim();
    if (initialText && !autoSubmittedInitialRef.current && !shouldResumePaused) {
      autoSubmittedInitialRef.current = true;
      void submitConversationTurn({
        text: initialText,
        mode: routeState?.mode === 'voice' ? 'voice' : 'text',
      });
      navigate('/app/intake', { replace: true, state: null });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const safeTransitionRecord = (
    targetState: IntakeWorkflowState,
    updater?: (prev: StructuredGrievanceRecord) => StructuredGrievanceRecord
  ) => {
    setRecord((prev) => {
      const nextBase = updater ? updater(prev) : prev;
      if (nextBase.intakeStatus === targetState) return nextBase;
      if (!canTransitionIntakeState(nextBase.intakeStatus, targetState)) {
        return nextBase;
      }
      return {
        ...nextBase,
        intakeStatus: transitionIntakeState(nextBase.intakeStatus, targetState),
        updatedAt: new Date().toISOString(),
      };
    });
  };

  const handleSelectCategoryChip = (category: GrievanceCategory) => {
    setRecord((prev) => {
      const updated = applyUserCategoryChange(prev, category);
      if (updated.intakeStatus === 'INITIAL') {
        return {
          ...updated,
          intakeStatus: transitionIntakeState('INITIAL', 'COLLECTING'),
        };
      }
      return updated;
    });
    const localizedCat = uiCopy.categoryLabels[category];
    setMessages((prev) => {
      if (prev.length === 1 && prev[0].id === 'welcome-0') {
        return [
          {
            ...prev[0],
            text: uiCopy.welcomeWithCategory(localizedCat),
            language,
          },
        ];
      }
      return prev;
    });
  };

  const submitConversationTurn = async (params: {
    text: string;
    mode: 'voice' | 'text';
    skippedField?: IntakeFactKey | null;
  }) => {
    const cleaned = params.text.trim();
    if (!cleaned || sendingTurn) return;

    setTurnError(null);
    setSafetyNotice(null);
    setVoiceError(null);
    stopAssistantAudio();
    lastSubmittedRef.current = params;

    const redactedUserText = redactSensitiveUserData(cleaned);
    const userTurn: IntakeConversationTurn = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: redactedUserText,
      originalText: redactedUserText,
      language,
      timestamp: new Date().toISOString(),
      inputMode: params.mode,
    };

    if (params.mode === 'voice') {
      setOriginatedFromVoice(true);
    }

    // Prepare updated record before sending so originalDescription & skipped field are accurate
    let nextRecord = record;
    if (!nextRecord.originalDescription.trim()) {
      nextRecord = {
        ...nextRecord,
        originalDescription: redactedUserText,
        updatedAt: new Date().toISOString(),
      };
    }
    if (params.skippedField) {
      nextRecord = applyUserConfirmedFact(nextRecord, params.skippedField, UNKNOWN_FACT);
    }
    if (nextRecord.intakeStatus === 'INITIAL' || nextRecord.intakeStatus === 'ERROR') {
      nextRecord = {
        ...nextRecord,
        intakeStatus: transitionIntakeState(nextRecord.intakeStatus, 'COLLECTING'),
      };
    }

    setRecord(nextRecord);
    const nextMessages = [...messages, userTurn];
    setMessages(nextMessages);
    setInputText('');
    setFromVoiceTranscript(false);

    // Explicit Demo Mode transparent walkthrough (does not claim to call live AI)
    if (isDemoMode) {
      setSendingTurn(true);
      window.setTimeout(() => {
        const inferredCategory: GrievanceCategory =
          nextRecord.category ??
          (/refund|cancel/i.test(cleaned)
            ? 'Delayed Refund'
            : /bill|invoice|overcharg|double/i.test(cleaned)
              ? 'Incorrect Billing'
              : /upi|debit|payment|failed/i.test(cleaned)
                ? 'Failed Payment'
                : 'Consumer Dispute');

        const amountMatch = cleaned.match(/(?:₹|rs\.?|inr)\s*([\d,]+(?:\.\d{1,2})?)/i);
        const parsedPaise = amountMatch ? parseInrToPaise(amountMatch[1]) : null;
        const demoFacts = {
          ...(parsedPaise ? { amountPaise: parsedPaise } : {}),
          ...(/upi/i.test(cleaned) ? { paymentMethod: 'UPI' } : {}),
          ...(/debit|deducted/i.test(cleaned) ? { amountDebited: true } : {}),
          ...(/merchant.*(?:not|failed)|didn't receive|not received/i.test(cleaned)
            ? { beneficiaryReceived: false }
            : {}),
        };

        const merged = mergeAiExtractionSafely(nextRecord, {
          category: inferredCategory,
          extractedFacts: demoFacts,
          nextState: 'REVIEW_REQUIRED',
        });
        setRecord(merged);
        setActiveQuestionField(null);
        setMessages((prev) => [
          ...prev,
          {
            id: `assistant-demo-${Date.now()}`,
            role: 'assistant',
            text: 'Demo Mode: I organized your sample description into the review summary below. Sign in with your verified account for full live multilingual AI conversation.',
            language,
            timestamp: new Date().toISOString(),
            inputMode: 'system',
          },
        ]);
        setSendingTurn(false);
      }, accessibility.reducedMotion ? 150 : 450);
      return;
    }

    // Live authenticated AI intake turn via /api/intake/turn
    setSendingTurn(true);
    turnAbortRef.current?.abort();
    const controller = new AbortController();
    turnAbortRef.current = controller;

    try {
      const response = await sarvamClient.runIntakeTurnLive(
        {
          userMessage: redactedUserText,
          preferredLanguage: language,
          inputMode: params.mode,
          currentRecord: nextRecord,
          conversationHistory: nextMessages.slice(-8).map((m) => ({
            role: m.role,
            text: m.text,
          })),
          userSkippedField: params.skippedField ?? null,
        },
        controller.signal
      );

      if (response.safetyNotice) {
        setSafetyNotice(response.safetyNotice);
      }

      const merged = mergeAiExtractionSafely(nextRecord, {
        category: response.category,
        subcategory: response.subcategory,
        extractedFacts: response.extractedFacts,
        translatedDescription: response.translatedDescription,
        askedFieldKey: response.nextQuestionField,
        nextState: response.nextState,
      });

      setRecord(merged);
      setActiveQuestionField(response.nextQuestionField);
      setMessages((prev) => [
        ...prev,
        {
          id: `assistant-${Date.now()}`,
          role: 'assistant',
          text: response.assistantReply,
          language,
          timestamp: new Date().toISOString(),
          inputMode: 'system',
          askedFieldKey: response.nextQuestionField,
        },
      ]);
    } catch (err) {
      if (err instanceof SarvamClientError && err.code === 'REQUEST_ABORTED') {
        return;
      }
      const message =
        err instanceof SarvamClientError
          ? err.message
          : 'Unable to reach the assistant right now. Please try again.';
      const retryable = err instanceof SarvamClientError ? err.retryable : true;
      const sessionExpired = err instanceof SarvamClientError ? err.isSessionExpired : false;

      setTurnError({ message, retryable, sessionExpired });
      safeTransitionRecord('ERROR');
    } finally {
      setSendingTurn(false);
    }
  };

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!inputText.trim()) return;
    void submitConversationTurn({
      text: inputText,
      mode: fromVoiceTranscript ? 'voice' : 'text',
    });
  };

  const handleSkipCurrentQuestion = () => {
    if (!activeQuestionField || sendingTurn) return;
    const label = getFieldLabel(record.category, activeQuestionField);
    const skipMsg = `${uiCopy.skipReplyPrefix} ${label}.`;
    void submitConversationTurn({
      text: skipMsg,
      mode: 'text',
      skippedField: activeQuestionField,
    });
  };

  const handleRetryLastTurn = () => {
    const last = lastSubmittedRef.current;
    if (!last) {
      setTurnError(null);
      return;
    }
    void submitConversationTurn(last);
  };

  // Real browser MediaRecorder -> /api/sarvam/stt live voice capture
  const startVoiceRecording = async () => {
    setVoiceError(null);
    stopAssistantAudio();

    if (isDemoMode) {
      setIsTranscribing(true);
      const locale = LANGUAGE_TO_SARVAM_LOCALE[language];
      const demoResult = await sarvamClient.transcribeSpeech({ locale });
      setInputText(demoResult.transcript);
      setFromVoiceTranscript(true);
      setIsTranscribing(false);
      return;
    }

    if (
      typeof navigator === 'undefined' ||
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === 'undefined'
    ) {
      setVoiceError(
        'Voice recording is not supported in this browser. You can type your grievance below.'
      );
      return;
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = pickSupportedRecorderMimeType();
      const recorder = mimeType
        ? new MediaRecorder(stream, { mimeType })
        : new MediaRecorder(stream);
      recordedChunksRef.current = [];
      recorderRef.current = recorder;

      recorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          recordedChunksRef.current.push(ev.data);
        }
      };

      recorder.onstop = () => {
        const finalMime = recorder.mimeType || mimeType || 'audio/webm';
        const audioBlob = new Blob(recordedChunksRef.current, { type: finalMime });
        recordedChunksRef.current = [];
        stopRecordingMedia();

        if (audioBlob.size < 256) {
          setVoiceError('No clear audio was captured. Please try speaking again or type below.');
          return;
        }

        void (async () => {
          setIsTranscribing(true);
          try {
            const locale = LANGUAGE_TO_SARVAM_LOCALE[language];
            const res = await sarvamClient.transcribeSpeechLive({
              audioBlob,
              locale,
              filename: `intake-voice.${extensionForAudioMime(finalMime)}`,
            });
            if (!res.transcript) {
              setVoiceError(
                'We could not recognize speech from that recording. Please retry or type your message.'
              );
            } else {
              setInputText((prev) =>
                prev.trim() ? `${prev.trim()} ${res.transcript}` : res.transcript
              );
              setFromVoiceTranscript(true);
            }
          } catch (err) {
            setVoiceError(
              err instanceof SarvamClientError
                ? err.message
                : 'Voice transcription failed. You can retry or type your issue below.'
            );
          } finally {
            setIsTranscribing(false);
          }
        })();
      };

      // Audio level meter driving AuroraBloom
      try {
        const AudioCtx =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
        const ctx = new AudioCtx();
        audioCtxRef.current = ctx;
        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        const data = new Uint8Array(analyser.frequencyBinCount);
        const tick = () => {
          analyser.getByteTimeDomainData(data);
          let sum = 0;
          for (let i = 0; i < data.length; i += 1) {
            const n = (data[i] - 128) / 128;
            sum += n * n;
          }
          const rms = Math.sqrt(sum / data.length);
          setAudioLevel(Math.min(1, Math.max(0.12, rms * 4.5)));
          rafRef.current = requestAnimationFrame(tick);
        };
        tick();
      } catch {
        // Visualizer optional; recording still proceeds cleanly
      }

      recorder.start();
      setIsRecording(true);
    } catch {
      stopRecordingMedia();
      setVoiceError(
        'Microphone permission was denied or unavailable. Allow microphone access or type your details below.'
      );
    }
  };

  const stopVoiceRecording = () => {
    setIsRecording(false);
    const rec = recorderRef.current;
    if (rec && rec.state !== 'inactive') {
      rec.stop();
    } else {
      stopRecordingMedia();
    }
  };

  const cancelVoiceRecording = () => {
    const rec = recorderRef.current;
    if (rec) {
      rec.onstop = null;
      if (rec.state !== 'inactive') {
        rec.stop();
      }
    }
    recordedChunksRef.current = [];
    setIsRecording(false);
    stopRecordingMedia();
  };

  const handlePlayAssistantMessage = async (msg: IntakeConversationTurn) => {
    if (speakingMessageId === msg.id || loadingAudioId === msg.id) {
      stopAssistantAudio();
      return;
    }
    stopAssistantAudio();

    if (isDemoMode) {
      setVoiceError('Audio playback is available when signed in to your live Resolve account.');
      return;
    }

    setLoadingAudioId(msg.id);
    setVoiceError(null);
    try {
      const locale = LANGUAGE_TO_SARVAM_LOCALE[msg.language || language];
      const tts = await sarvamClient.synthesizeSpeechLive({
        text: msg.text,
        locale,
      });
      setLoadingAudioId(null);
      setSpeakingMessageId(msg.id);
      playbackRef.current = playEncodedAudio({
        encodedPayload: tts.audioBase64,
        contentType: tts.contentType,
        onEnded: () => {
          playbackRef.current = null;
          setSpeakingMessageId(null);
        },
        onError: () => {
          playbackRef.current = null;
          setSpeakingMessageId(null);
          setVoiceError('Unable to play audio on this device.');
        },
      });
    } catch (err) {
      setLoadingAudioId(null);
      setVoiceError(
        err instanceof SarvamClientError
          ? err.message
          : 'Audio playback could not be started right now.'
      );
    }
  };

  const beginInlineEdit = (key: IntakeFactKey) => {
    const current = getEffectiveFactValue(record, key);
    setEditingFieldKey(key);
    if (current === undefined || current === null || current === UNKNOWN_FACT) {
      setEditingDraftValue('');
    } else if (key === 'amountPaise' || key === 'expectedAmountPaise') {
      setEditingDraftValue(typeof current === 'number' ? String(current / 100) : String(current));
    } else if (typeof current === 'boolean') {
      setEditingDraftValue(current ? 'yes' : 'no');
    } else {
      setEditingDraftValue(String(current));
    }
  };

  const commitInlineEdit = (key: IntakeFactKey, markAsUnknown = false) => {
    let nextValue: IntakeFactValue = null;
    if (markAsUnknown) {
      nextValue = UNKNOWN_FACT;
    } else if (key === 'amountPaise' || key === 'expectedAmountPaise') {
      nextValue = editingDraftValue.trim() ? parseInrToPaise(editingDraftValue) : null;
    } else if (key === 'amountDebited' || key === 'beneficiaryReceived') {
      const lower = editingDraftValue.trim().toLowerCase();
      nextValue = lower === 'yes' || lower === 'true' ? true : lower === 'no' || lower === 'false' ? false : null;
    } else {
      nextValue = editingDraftValue.trim() ? editingDraftValue.trim() : null;
    }

    setRecord((prev) => applyUserConfirmedFact(prev, key, nextValue));
    setEditingFieldKey(null);
    setEditingDraftValue('');
  };

  const handleOpenReview = () => {
    stopAssistantAudio();
    setSaveError(null);
    setConfirmationChecked(false);
    setSeparateTransactionConfirmed(false);
    safeTransitionRecord('REVIEW_REQUIRED');
  };

  const handleReturnToConversation = () => {
    setSaveError(null);
    setConfirmationChecked(false);
    setSeparateTransactionConfirmed(false);
    safeTransitionRecord('COLLECTING');
  };

  const handlePauseIntake = () => {
    stopAssistantAudio();
    stopRecordingMedia();
    const shouldOmitVoice = !privacy.keepVoiceTranscripts && originatedFromVoice;
    const sanitizedMessages = privacy.keepVoiceTranscripts
      ? messages
      : messages.filter((m) => m.inputMode !== 'voice');
    const sanitizedRecord: StructuredGrievanceRecord = shouldOmitVoice
      ? {
          ...record,
          originalDescription: '',
          translatedDescription: null,
        }
      : record;
    setPausedIntakeSession({
      record: sanitizedRecord,
      messages: sanitizedMessages,
      activeQuestionField,
      originatedFromVoice,
    });
    navigate('/app');
  };

  const handleCancelIntake = () => {
    stopAssistantAudio();
    stopRecordingMedia();
    turnAbortRef.current?.abort();
    setPausedIntakeSession(null);
    if (activeOwnerUid) {
      clearPersistedIntakeSession(activeOwnerUid, isDemoMode);
    }
    safeTransitionRecord('CANCELLED');
  };

  const handleRestartFresh = () => {
    setPausedIntakeSession(null);
    if (activeOwnerUid) {
      clearPersistedIntakeSession(activeOwnerUid, isDemoMode);
    }
    const fresh = createInitialIntakeRecord({
      ownerUid: activeOwnerUid || 'pending-user',
      preferredLanguage: language,
      preselectedCategory: null,
    });
    setSessionId(generateIntakeSessionId());
    setRecord(fresh);
    setMessages([
      {
        id: `welcome-${Date.now()}`,
        role: 'assistant',
        text: getIntakeUiCopy(language).welcomeGeneric,
        language,
        timestamp: new Date().toISOString(),
        inputMode: 'system',
      },
    ]);
    setActiveQuestionField(null);
    setOriginatedFromVoice(false);
    setConfirmationChecked(false);
    setSeparateTransactionConfirmed(false);
    setLiveDuplicateState(null);
    setLockVerificationFailed(false);
    setRestoredDraftNotice(false);
    setSaveError(null);
    setTurnError(null);
    setSavedCaseResult(null);
  };

  const handleFollowUpExistingCase = (match: {
    caseId: string;
    referenceCode: string;
    merchant?: string;
    category?: GrievanceCategory;
    amountPaise?: number;
  }) => {
    const linkedCase = cases.find((c) => c.id === match.caseId);
    const merchantName = linkedCase?.merchant || match.merchant || '';
    const categoryName = linkedCase?.category || match.category || 'Failed Payment';
    const amountRupees = linkedCase
      ? typeof linkedCase.disputedAmountPaise === 'number'
        ? Math.round(linkedCase.disputedAmountPaise / 100)
        : linkedCase.disputedAmount
      : Math.round((match.amountPaise ?? 0) / 100);
    const summaryText = linkedCase?.summary || '';
    const authorityName = linkedCase?.authority || merchantName;

    setDraft((prev) => ({
      ...prev,
      category: categoryName,
      issueText: summaryText || prev.issueText,
      complaintRecipient: authorityName || prev.complaintRecipient,
      disputedAmount: amountRupees || prev.disputedAmount,
      complaintSubject: `Follow-up: ${linkedCase?.title || `${categoryName} — ${merchantName}`} (${match.referenceCode})`,
    }));

    navigate(
      `/app/review?caseId=${encodeURIComponent(match.caseId)}&draftKind=follow_up`,
      {
        state: {
          caseId: match.caseId,
          draftKind: 'follow_up',
        },
      }
    );
  };

  const handleApplyClarificationDetails = (details: ClarificationDetailsPayload) => {
    setRecord((prev) => {
      let next = prev;
      if (details.transactionReference) {
        next = applyUserConfirmedFact(next, 'transactionReference', details.transactionReference);
      }
      if (details.orderNumber) {
        next = applyUserConfirmedFact(next, 'invoiceOrOrderNumber', details.orderNumber);
      }
      if (details.affectedItem) {
        next = applyUserConfirmedFact(next, 'productOrService', details.affectedItem);
      }
      if (details.transactionDate) {
        next = applyUserConfirmedFact(next, 'transactionDate', details.transactionDate);
      }
      return next;
    });
    setSeparateTransactionConfirmed(false);
    setLockVerificationFailed(false);
    setSaveError(null);
  };

  const handleRetryPostSaveRefresh = async () => {
    if (!savedCaseResult || isRetryingRefresh) return;
    setIsRetryingRefresh(true);
    try {
      const res = await refreshUserCases();
      if (res.ok) {
        setSavedCaseResult((prev) =>
          prev
            ? {
                ...prev,
                outcome: 'saved',
                refreshErrorMessage: undefined,
              }
            : null
        );
      }
    } finally {
      setIsRetryingRefresh(false);
    }
  };

  const handleConfirmAndSave = async () => {
    if (!confirmationChecked || saveLockRef.current || isSaving) return;
    if (isExactDuplicateBlocked) return;
    if (hasPotentialDuplicates && !separateTransactionConfirmed) return;

    saveLockRef.current = true;
    setIsSaving(true);
    setSaveError(null);
    setLockVerificationFailed(false);

    try {
      // Transition strictly: REVIEW_REQUIRED -> CONFIRMED -> SAVING
      const confirmedRecord = finalizeUserConfirmation(record);
      const savingRecord: StructuredGrievanceRecord = {
        ...confirmedRecord,
        intakeStatus: canTransitionIntakeState(confirmedRecord.intakeStatus, 'SAVING')
          ? transitionIntakeState(confirmedRecord.intakeStatus, 'SAVING')
          : 'SAVING',
        updatedAt: new Date().toISOString(),
      };
      setRecord(savingRecord);

      const result = await saveConfirmedIntakeCase(savingRecord, {
        originatedFromVoice,
        separateTransactionConfirmed,
      });

      if (result.outcome === 'exact_duplicate_blocked') {
        if (result.duplicateAssessment) {
          setLiveDuplicateState({
            fingerprint: duplicateFingerprint,
            assessment: result.duplicateAssessment,
          });
        } else if (result.duplicateMatch) {
          setLiveDuplicateState({
            fingerprint: duplicateFingerprint,
            assessment: {
              classification: 'EXACT_DUPLICATE',
              matches: [result.duplicateMatch],
              exactMatch: result.duplicateMatch,
              primaryMatch: result.duplicateMatch,
              reliableLockId: null,
              checkedCaseCount: cases.length,
              source: 'firestore_live',
            },
          });
        }
        setRecord((prev) => ({
          ...prev,
          intakeStatus: 'REVIEW_REQUIRED',
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      if (result.outcome === 'potential_duplicate_requires_confirmation') {
        if (result.duplicateAssessment) {
          setLiveDuplicateState({
            fingerprint: duplicateFingerprint,
            assessment: result.duplicateAssessment,
          });
        }
        setSeparateTransactionConfirmed(false);
        setRecord((prev) => ({
          ...prev,
          intakeStatus: 'REVIEW_REQUIRED',
          updatedAt: new Date().toISOString(),
        }));
        return;
      }

      if (result.outcome === 'lock_verification_failed' || result.lockVerificationFailed) {
        setRecord((prev) => ({
          ...prev,
          intakeStatus: 'REVIEW_REQUIRED',
          updatedAt: new Date().toISOString(),
        }));
        setLockVerificationFailed(true);
        setSaveError({
          message: uw.verificationFailedBody,
          sessionExpired: false,
        });
        return;
      }

      if (!result.ok || !result.caseId || result.outcome === 'save_failed') {
        setRecord((prev) => ({
          ...prev,
          intakeStatus: canTransitionIntakeState(prev.intakeStatus, 'CONFIRMED')
            ? transitionIntakeState(prev.intakeStatus, 'CONFIRMED')
            : 'REVIEW_REQUIRED',
        }));
        setSaveError({
          message:
            result.error ||
            'Unable to save your case right now. Your details are preserved — please retry.',
          sessionExpired: result.sessionExpired,
        });
        return;
      }

      const savedMeta: SavedCaseOutcomeMeta = {
        caseId: result.caseId,
        referenceCode: result.referenceCode || '',
        outcome:
          result.outcome === 'already_saved'
            ? 'already_saved'
            : result.outcome === 'saved_refresh_failed'
              ? 'saved_refresh_failed'
              : 'saved',
        savedAt: new Date().toISOString(),
        refreshErrorMessage: result.refreshWarning?.sanitizedMessage,
      };

      const shouldScrubVoiceNow = !privacy.keepVoiceTranscripts && originatedFromVoice;
      if (shouldScrubVoiceNow) {
        setMessages((prev) => prev.filter((m) => m.inputMode !== 'voice'));
      }
      setRecord((prev) => ({
        ...prev,
        ...(shouldScrubVoiceNow
          ? { originalDescription: '', translatedDescription: null }
          : {}),
        intakeStatus: canTransitionIntakeState(prev.intakeStatus, 'SAVED')
          ? transitionIntakeState(prev.intakeStatus, 'SAVED')
          : 'SAVED',
        updatedAt: new Date().toISOString(),
      }));
      setSavedCaseResult(savedMeta);
    } finally {
      saveLockRef.current = false;
      setIsSaving(false);
    }
  };

  const activeCategoryFields = record.category
    ? CATEGORY_FIELD_DEFINITIONS[record.category]
    : [];

  // Summary fact keys to show on Review screen (category fields + desiredOutcome)
  const reviewFieldKeys: IntakeFactKey[] = useMemo(() => {
    const keys = activeCategoryFields.map((f) => f.key);
    if (!keys.includes('desiredOutcome')) keys.push('desiredOutcome');
    if (!keys.includes('previousAttempts')) keys.push('previousAttempts');
    return keys;
  }, [activeCategoryFields]);

  const isReviewStage =
    workflowState === 'REVIEW_REQUIRED' ||
    workflowState === 'CONFIRMED' ||
    workflowState === 'SAVING';

  return (
    <div className="space-y-6">
      {/* Top Intake Header + Language Switcher + Controls */}
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            to="/app"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827992] hover:text-[#201C36] dark:hover:text-white min-h-[36px]"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uiCopy.backToHome}</span>
          </Link>

          <div className="flex flex-wrap items-center gap-2">
            {/* Centralized 11-Language Selector (preserves intake session & facts) */}
            <LanguageSelector
              value={language}
              onChange={setLanguage}
              variant="compact"
              align="right"
              testId="intake-language-selector"
            />

            {workflowState !== 'SAVED' && workflowState !== 'CANCELLED' && (
              <>
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handlePauseIntake}
                >
                  <PauseCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{uiCopy.pause}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={handleCancelIntake}
                >
                  <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{uiCopy.cancel}</span>
                </Button>
              </>
            )}
          </div>
        </div>

        <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="shrink-0 hidden sm:block">
              <AuroraBloom
                state={bloomState}
                audioLevel={audioLevel}
                size={68}
                surface={resolvedTheme === 'dark' ? 'midnight' : 'light'}
                reducedMotion={accessibility.reducedMotion}
              />
            </div>
            <div className="min-w-0">
              {(() => {
                const isExistingSavedState =
                  workflowState === 'SAVED' && savedCaseResult?.outcome === 'already_saved';
                const isNewSavedState =
                  workflowState === 'SAVED' &&
                  savedCaseResult !== null &&
                  savedCaseResult.outcome !== 'already_saved';
                const isExistingReviewState = !isNewSavedState && isExactDuplicateBlocked;

                const headerTitle = isNewSavedState
                  ? uw.newCaseSavedTitle
                  : isExistingSavedState || isExistingReviewState
                    ? uw.existingCaseFoundBadge
                    : lockVerificationFailed
                      ? uw.verificationFailedTitle
                      : isReviewStage
                        ? uiCopy.reviewTitle
                        : uiCopy.pageTitle;

                const headerSubtitle = isNewSavedState
                  ? uw.newCaseSavedSubtitle
                  : isExistingSavedState || isExistingReviewState
                    ? uw.existingCaseFoundSubtitle
                    : lockVerificationFailed
                      ? uw.verificationFailedBody
                      : isReviewStage
                        ? uiCopy.reviewSubtitle
                        : uiCopy.subtitle;

                return (
                  <>
                    <p className="text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF]">
                      {isExistingSavedState || isExistingReviewState
                        ? uw.existingCaseFoundBadge
                        : statusLabelForState(workflowState, language)}
                      {record.category ? ` · ${uiCopy.categoryLabels[record.category]}` : ''}
                      {isDemoMode ? ' · Demo Mode' : ''}
                    </p>
                    <h1 className="mt-0.5 text-xl sm:text-2xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
                      {headerTitle}
                    </h1>
                    <p className="mt-1 text-xs sm:text-sm text-[#6C637E] dark:text-[#B4ABC7]">
                      {headerSubtitle}
                    </p>
                  </>
                );
              })()}
            </div>
          </div>

          {/* Concise Progress Indicator */}
          {workflowState !== 'CANCELLED' && (
            <div className="sm:w-44 shrink-0 space-y-1.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#6C637E] dark:text-[#B4ABC7] font-medium">Progress</span>
                <span className="font-semibold text-[#171226] dark:text-white tabular-nums">
                  {workflowState === 'SAVED' ? 100 : progressPercent}%
                </span>
              </div>
              <div
                role="progressbar"
                aria-label="Grievance intake progress"
                aria-valuenow={workflowState === 'SAVED' ? 100 : progressPercent}
                aria-valuemin={0}
                aria-valuemax={100}
                className="h-2 rounded-full bg-[#ECE7FF] dark:bg-[#292045] overflow-hidden"
              >
                <div
                  className="h-full rounded-full bg-[#6850C5] dark:bg-[#C5B5FF] transition-all duration-300"
                  style={{ width: `${workflowState === 'SAVED' ? 100 : progressPercent}%` }}
                />
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Unfinished Draft Restored Banner (distinct from completed cases) */}
      {restoredDraftNotice && workflowState !== 'SAVED' && workflowState !== 'CANCELLED' && (
        <div
          role="status"
          data-testid="unfinished-draft-restored-banner"
          className="rounded-2xl bg-[#F4F5F9] dark:bg-[#201936] border border-[#201C36]/10 dark:border-[#C5B5FF]/16 px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs"
        >
          <div className="flex items-center gap-2 text-[#201C36] dark:text-[#EAE4FA]">
            <span className="font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
              {uw.unfinishedDraftBadge}
            </span>
            <span className="text-[#5C5470] dark:text-[#B4ABC7]">{uw.unfinishedDraftHint}</span>
          </div>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleRestartFresh}
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uw.startNewGrievance}</span>
          </Button>
        </div>
      )}

      {/* Safety Notice Banner (e.g., credential protection) */}
      {safetyNotice && (
        <div
          role="status"
          className="rounded-2xl bg-[#ECE7FF]/70 dark:bg-[#6850C5]/20 border border-[#6850C5]/25 px-4 py-3 flex items-start gap-2.5 text-xs sm:text-sm text-[#201C36] dark:text-[#EAE4FA]"
        >
          <ShieldCheck className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF] shrink-0 mt-0.5" aria-hidden="true" />
          <span>{safetyNotice}</span>
        </div>
      )}

      {/* CANCELLED STATE */}
      {workflowState === 'CANCELLED' && (
        <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-[#F4F5F9] dark:bg-[#292045] text-[#6C637E] dark:text-[#C5B5FF] mx-auto flex items-center justify-center">
            <XCircle className="w-6 h-6" aria-hidden="true" />
          </div>
          <div className="space-y-1 max-w-md mx-auto">
            <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
              Intake cancelled
            </h2>
            <p className="text-sm text-[#6C637E] dark:text-[#B4ABC7]">
              No case was saved to your workspace. You can start a fresh grievance anytime or return
              to Home.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
            <Button type="button" variant="primary" size="md" onClick={handleRestartFresh}>
              <RotateCcw className="w-4 h-4" aria-hidden="true" />
              <span>{uw.startNewGrievance}</span>
            </Button>
            <Link to="/app" className={buttonVariants({ variant: 'secondary', size: 'md' })}>
              Return to Home
            </Link>
          </div>
        </section>
      )}

      {/* MUTUALLY EXCLUSIVE COMPLETION STATES: NEW CASE SAVED vs EXISTING CASE FOUND */}
      {workflowState === 'SAVED' && savedCaseResult && (() => {
        const linkedCase = cases.find((c) => c.id === savedCaseResult.caseId);
        const isExisting = savedCaseResult.outcome === 'already_saved';
        const isRefreshPending = savedCaseResult.outcome === 'saved_refresh_failed';

        if (isExisting) {
          return (
            <section
              data-testid="intake-state-existing-case"
              className="rounded-3xl bg-white dark:bg-[#201936] border border-[#6850C5]/35 p-8 text-center space-y-5"
            >
              <div className="w-14 h-14 rounded-2xl mx-auto flex items-center justify-center bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF]">
                <ShieldCheck className="w-7 h-7" aria-hidden="true" />
              </div>

              <div className="space-y-2 max-w-lg mx-auto">
                <p className="text-xs font-mono-tabular font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                  {uw.existingCaseFoundBadge} · {savedCaseResult.referenceCode}
                </p>
                <h2 className="text-xl font-bold text-[#171226] dark:text-white">
                  {uw.existingCaseFoundTitle}
                </h2>
                <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7] leading-relaxed">
                  {uw.existingCaseFoundSubtitle}
                </p>
                {linkedCase && (
                  <p className="text-xs font-medium text-[#201C36] dark:text-[#E5DEF5] pt-1">
                    {linkedCase.merchant} ·{' '}
                    {typeof linkedCase.disputedAmountPaise === 'number'
                      ? formatPaiseToInr(linkedCase.disputedAmountPaise)
                      : `₹${linkedCase.disputedAmount.toLocaleString('en-IN')}`}{' '}
                    · {linkedCase.status}
                  </p>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
                <Link
                  to={`/app/cases/${savedCaseResult.caseId}`}
                  className={buttonVariants({ variant: 'primary', size: 'md' })}
                >
                  <span>{uw.continueExistingCase}</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Link>

                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  onClick={() =>
                    handleFollowUpExistingCase({
                      caseId: savedCaseResult.caseId,
                      referenceCode: savedCaseResult.referenceCode,
                      merchant: linkedCase?.merchant,
                      category: linkedCase?.category,
                      amountPaise: linkedCase?.disputedAmountPaise,
                    })
                  }
                >
                  <FileEdit className="w-4 h-4" aria-hidden="true" />
                  <span>{uw.followUpCase}</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="md"
                  onClick={handleRestartFresh}
                >
                  <RotateCcw className="w-4 h-4" aria-hidden="true" />
                  <span>{uw.startNewGrievance}</span>
                </Button>
              </div>
            </section>
          );
        }

        return (
          <section
            data-testid="intake-state-new-case-saved"
            className={cn(
              'rounded-3xl bg-white dark:bg-[#201936] border p-8 text-center space-y-5',
              isRefreshPending ? 'border-[#B46917]/35' : 'border-[#27866A]/30'
            )}
          >
            <div
              className={cn(
                'w-14 h-14 rounded-2xl mx-auto flex items-center justify-center',
                isRefreshPending
                  ? 'bg-[#B46917]/12 text-[#B46917] dark:text-[#F4B860]'
                  : 'bg-[#27866A]/12 text-[#27866A] dark:text-[#5AD0AB]'
              )}
            >
              {isRefreshPending ? (
                <AlertTriangle className="w-7 h-7" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="w-7 h-7" aria-hidden="true" />
              )}
            </div>

            <div className="space-y-1.5 max-w-lg mx-auto">
              <p
                className={cn(
                  'text-xs font-mono-tabular font-semibold',
                  isRefreshPending
                    ? 'text-[#B46917] dark:text-[#F4B860]'
                    : 'text-[#27866A] dark:text-[#5AD0AB]'
                )}
              >
                {savedCaseResult.referenceCode}
              </p>
              <h2 className="text-xl font-bold text-[#171226] dark:text-white">
                {isRefreshPending
                  ? 'Case saved — dashboard refresh pending'
                  : uw.newCaseSavedTitle}
              </h2>
              <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7] leading-relaxed">
                {isRefreshPending
                  ? 'Your grievance case was saved in your workspace, and your case list will sync shortly. You do not need to save again.'
                  : uw.newCaseSavedSubtitle}
              </p>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
              <Link
                to={`/app/cases/${savedCaseResult.caseId}`}
                className={buttonVariants({ variant: 'primary', size: 'md' })}
              >
                <span>Open Saved Case</span>
                <ArrowRight className="w-4 h-4" aria-hidden="true" />
              </Link>

              {isRefreshPending && (
                <Button
                  type="button"
                  variant="secondary"
                  size="md"
                  disabled={isRetryingRefresh}
                  onClick={() => void handleRetryPostSaveRefresh()}
                >
                  {isRetryingRefresh ? (
                    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <RefreshCcw className="w-4 h-4" aria-hidden="true" />
                  )}
                  <span>{isRetryingRefresh ? 'Refreshing...' : 'Retry Refresh'}</span>
                </Button>
              )}

              <Link
                to={`/app/review?caseId=${encodeURIComponent(savedCaseResult.caseId)}`}
                className={buttonVariants({ variant: 'secondary', size: 'md' })}
              >
                Review Complaint Draft
              </Link>

              <Link
                to="/app/cases"
                className={buttonVariants({ variant: 'secondary', size: 'md' })}
              >
                View My Cases
              </Link>

              <Button
                type="button"
                variant="ghost"
                size="md"
                onClick={handleRestartFresh}
              >
                <RotateCcw className="w-4 h-4" aria-hidden="true" />
                <span>{uw.startNewGrievance}</span>
              </Button>
            </div>
          </section>
        );
      })()}

      {/* REVIEW & CONFIRMATION STAGE */}
      {isReviewStage && (
        <div className="space-y-6">
          <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-6">
            {/* Category Selector */}
            <div className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
                  1. Grievance Category
                </h2>
                <span className="text-xs text-[#6C637E] dark:text-[#B4ABC7]">
                  Select or adjust if needed
                </span>
              </div>
              <div
                role="group"
                aria-label="Confirm grievance category"
                className="grid grid-cols-2 sm:grid-cols-4 gap-2.5"
              >
                {GRIEVANCE_CATEGORIES.map((cat) => {
                  const Icon = CATEGORY_ICONS[cat];
                  const active = record.category === cat;
                  return (
                    <button
                      key={cat}
                      type="button"
                      aria-pressed={active}
                      onClick={() => setRecord((prev) => applyUserCategoryChange(prev, cat))}
                      className={cn(
                        'min-h-[44px] px-3 py-2.5 rounded-xl border text-left text-xs font-medium flex items-center gap-2 transition-colors cursor-pointer',
                        active
                          ? 'bg-[#ECE7FF] dark:bg-[#6850C5]/30 border-[#6850C5] dark:border-[#C5B5FF] text-[#4B369E] dark:text-white'
                          : 'bg-[#F4F5F9]/60 dark:bg-[#171226] border-[#201C36]/10 dark:border-[#C5B5FF]/15 text-[#5C5470] dark:text-[#B4ABC7] hover:border-[#6850C5]/40'
                      )}
                    >
                      <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{uiCopy.categoryLabels[cat]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Problem Description (Original vs Translated) */}
            <div className="space-y-3 pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12">
              <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
                2. Problem Description
              </h2>
              <div className="space-y-2">
                <label
                  htmlFor="review-original-description"
                  className="block text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]"
                >
                  Your original statement (preserved exactly as shared)
                </label>
                <Textarea
                  id="review-original-description"
                  rows={3}
                  value={record.originalDescription}
                  onChange={(e) =>
                    setRecord((prev) => ({
                      ...prev,
                      originalDescription: e.target.value,
                      updatedAt: new Date().toISOString(),
                    }))
                  }
                />
              </div>
              {record.translatedDescription &&
                record.translatedDescription.trim() !== record.originalDescription.trim() && (
                  <div className="rounded-xl bg-[#F4F5F9] dark:bg-[#171226] p-3.5 space-y-1">
                    <p className="text-[11px] font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                      English reference translation (auto-generated — verify accuracy)
                    </p>
                    <p className="text-sm text-[#201C36] dark:text-[#E5DEF5]">
                      {record.translatedDescription}
                    </p>
                  </div>
                )}
            </div>

            {/* Structured Confirmed vs Suggested Fields */}
            <div className="space-y-3 pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
                  3. Structured Case Details
                </h2>
                <span className="text-xs text-[#6C637E] dark:text-[#B4ABC7]">
                  Tap Edit on any item to update or confirm
                </span>
              </div>

              <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12 rounded-2xl border border-[#201C36]/8 dark:border-[#C5B5FF]/14 overflow-hidden">
                {reviewFieldKeys.map((key) => {
                  const val = getEffectiveFactValue(record, key);
                  const isUserConfirmed = Object.prototype.hasOwnProperty.call(
                    record.userConfirmedFacts,
                    key
                  );
                  const isAiSuggested =
                    !isUserConfirmed &&
                    Object.prototype.hasOwnProperty.call(record.aiExtractedFacts, key) &&
                    hasFactValue(val);
                  const isEditing = editingFieldKey === key;

                  return (
                    <div
                      key={key}
                      className="p-4 bg-white dark:bg-[#201936] flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-[#201C36] dark:text-[#EAE4FA]">
                            {getFieldLabel(record.category, key)}
                          </span>
                          {isUserConfirmed && (
                            <span className="text-[11px] font-medium text-[#27866A] dark:text-[#5AD0AB]">
                              · Confirmed by you
                            </span>
                          )}
                          {isAiSuggested && (
                            <span className="text-[11px] font-medium text-[#6850C5] dark:text-[#C5B5FF]">
                              · Assistant interpretation — please verify
                            </span>
                          )}
                        </div>

                        {isEditing ? (
                          <div className="pt-1 flex flex-wrap items-center gap-2">
                            {key === 'amountDebited' || key === 'beneficiaryReceived' ? (
                              <div className="flex items-center gap-2">
                                {(['yes', 'no'] as const).map((opt) => (
                                  <button
                                    key={opt}
                                    type="button"
                                    onClick={() => setEditingDraftValue(opt)}
                                    className={cn(
                                      'min-h-[38px] px-3 rounded-lg text-xs font-medium border cursor-pointer',
                                      editingDraftValue === opt
                                        ? 'bg-[#6850C5] text-white border-[#6850C5]'
                                        : 'border-[#201C36]/15 text-[#201C36] dark:text-white'
                                    )}
                                  >
                                    {opt === 'yes' ? 'Yes' : 'No'}
                                  </button>
                                ))}
                              </div>
                            ) : (
                              <Input
                                type={
                                  key === 'amountPaise' || key === 'expectedAmountPaise'
                                    ? 'number'
                                    : 'text'
                                }
                                aria-label={`Edit ${getFieldLabel(record.category, key)}`}
                                placeholder={
                                  key === 'amountPaise' || key === 'expectedAmountPaise'
                                    ? 'Amount in INR (e.g., 2499)'
                                    : `Enter ${getFieldLabel(record.category, key).toLowerCase()}`
                                }
                                value={editingDraftValue}
                                onChange={(e) => setEditingDraftValue(e.target.value)}
                                className="max-w-xs"
                              />
                            )}
                            <Button
                              type="button"
                              size="sm"
                              variant="primary"
                              onClick={() => commitInlineEdit(key, false)}
                            >
                              <Check className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>Save</span>
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="secondary"
                              onClick={() => commitInlineEdit(key, true)}
                            >
                              Not available
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              onClick={() => setEditingFieldKey(null)}
                            >
                              Cancel
                            </Button>
                          </div>
                        ) : (
                          <p
                            className={cn(
                              'text-sm',
                              hasFactValue(val)
                                ? 'text-[#171226] dark:text-white font-medium'
                                : 'text-[#827992] dark:text-[#9D93B3] italic'
                            )}
                          >
                            {formatFactValueForDisplay(key, val)}
                          </p>
                        )}
                      </div>

                      {!isEditing && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => beginInlineEdit(key)}
                          className="self-start sm:self-center shrink-0"
                        >
                          <Edit3 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Edit</span>
                        </Button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Missing / Unverified Details */}
            {missingFields.length > 0 && (
              <div className="rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] p-4 space-y-1.5">
                <p className="text-xs font-semibold text-[#201C36] dark:text-[#EAE4FA]">
                  Missing or unverified details (optional to add now)
                </p>
                <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7] leading-relaxed">
                  {missingFields.map((k) => getFieldLabel(record.category, k)).join(' · ')}. You can
                  edit any item above now or save the case and add details later.
                </p>
              </div>
            )}

            {/* Intelligent Case Identification Panel (Existing Case Found vs Clarification Needed) */}
            <div data-testid="potential-duplicate-warning">
              <DuplicateGrievancePanel
                assessment={effectiveDuplicateAssessment}
                language={language}
                checking={checkingDuplicates}
                separateTransactionConfirmed={separateTransactionConfirmed}
                onSeparateTransactionChange={
                  workflowState === 'SAVING' || isSaving
                    ? undefined
                    : setSeparateTransactionConfirmed
                }
                onViewExistingCase={(existingCaseId) => navigate(`/app/cases/${existingCaseId}`)}
                onFollowUpExistingCase={(match) => handleFollowUpExistingCase(match)}
                onApplyClarificationDetails={handleApplyClarificationDetails}
                onStartNewGrievance={handleRestartFresh}
              />
            </div>

            {/* Mutually Exclusive Verification-Failed Retry Card */}
            {lockVerificationFailed && !isExactDuplicateBlocked && (
              <div
                role="alert"
                data-testid="intake-state-verification-failed"
                className="rounded-2xl border border-[#C43B4B]/30 bg-[#FFF5F6] dark:bg-[#2A171C] p-5 space-y-3"
              >
                <div className="flex items-start gap-3">
                  <AlertCircle className="w-5 h-5 text-[#C43B4B] dark:text-[#FF8A98] shrink-0 mt-0.5" aria-hidden="true" />
                  <div className="space-y-1">
                    <h3 className="text-sm font-semibold text-[#171226] dark:text-white">
                      {uw.verificationFailedTitle}
                    </h3>
                    <p className="text-xs sm:text-sm text-[#5C5470] dark:text-[#F3CFD4] leading-relaxed">
                      {uw.verificationFailedBody}
                    </p>
                  </div>
                </div>
                <div className="pl-8">
                  <Button
                    type="button"
                    size="sm"
                    variant="primary"
                    disabled={isSaving || !confirmationChecked}
                    onClick={() => void handleConfirmAndSave()}
                  >
                    <RefreshCcw className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>{uw.retrySafely}</span>
                  </Button>
                </div>
              </div>
            )}

            {/* Non-Action Scope Notice + Mandatory Explicit Confirmation (hidden when existing case stops creation) */}
            {!isExactDuplicateBlocked && (
              <div className="pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-4">
                <div className="rounded-2xl bg-[#ECE7FF]/55 dark:bg-[#6850C5]/18 border border-[#6850C5]/20 p-4 text-xs leading-relaxed text-[#201C36] dark:text-[#E5DEF5]">
                  Saving records this grievance inside your private Resolve workspace only. Resolve
                  will never send emails, contact merchants or banks, initiate payments, or submit
                  complaints externally without your explicit action.
                </div>

                <label className="flex items-start gap-3 cursor-pointer select-none">
                  <input
                    type="checkbox"
                    checked={confirmationChecked}
                    disabled={workflowState === 'SAVING' || isSaving}
                    onChange={(e) => setConfirmationChecked(e.target.checked)}
                    className="mt-1 h-4 w-4 rounded border-[#6850C5] accent-[#6850C5] cursor-pointer shrink-0"
                  />
                  <span className="text-sm text-[#171226] dark:text-white leading-snug">
                    {uiCopy.confirmCheckbox}
                  </span>
                </label>

                {saveError && !lockVerificationFailed && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#C43B4B]/10 border border-[#C43B4B]/25 px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]"
                  >
                    <span>{saveError.message}</span>
                    {saveError.sessionExpired && (
                      <Link
                        to="/login"
                        className="underline font-semibold text-[#C43B4B] dark:text-[#FF8A98]"
                      >
                        Sign in again
                      </Link>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <Button
                    type="button"
                    variant="secondary"
                    size="md"
                    disabled={workflowState === 'SAVING' || isSaving}
                    onClick={handleReturnToConversation}
                  >
                    <ArrowLeft className="w-4 h-4" aria-hidden="true" />
                    <span>{uiCopy.backToChat}</span>
                  </Button>

                  <Button
                    type="button"
                    variant="primary"
                    size="lg"
                    aria-busy={workflowState === 'SAVING' || isSaving}
                    disabled={
                      !confirmationChecked ||
                      isExactDuplicateBlocked ||
                      (hasPotentialDuplicates && !separateTransactionConfirmed) ||
                      checkingDuplicates ||
                      workflowState === 'SAVING' ||
                      isSaving
                    }
                    onClick={() => void handleConfirmAndSave()}
                  >
                    {workflowState === 'SAVING' || isSaving ? (
                      <>
                        <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
                        <span>{uiCopy.savingCase}</span>
                      </>
                    ) : (
                      <>
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                        <span>{uiCopy.saveCase}</span>
                      </>
                    )}
                  </Button>
                </div>
              </div>
            )}
          </section>
        </div>
      )}

      {/* CONVERSATIONAL INTAKE STAGE */}
      {!isReviewStage && workflowState !== 'SAVED' && workflowState !== 'CANCELLED' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Main Conversation Column */}
          <section className="lg:col-span-8 rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 flex flex-col overflow-hidden">
            {/* Optional Category Quick-Picker when not yet chosen */}
            {!record.category && (
              <div className="p-4 sm:p-5 border-b border-[#201C36]/8 dark:border-[#C5B5FF]/12 bg-[#F4F5F9]/55 dark:bg-[#171226]/55 space-y-2.5">
                <p className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                  Choose a category or simply describe your issue below — Resolve will identify it
                  automatically:
                </p>
                <div className="flex flex-wrap gap-2">
                  {GRIEVANCE_CATEGORIES.map((cat) => {
                    const Icon = CATEGORY_ICONS[cat];
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => handleSelectCategoryChip(cat)}
                        className="min-h-[40px] px-3 py-1.5 rounded-xl bg-white dark:bg-[#201936] border border-[#201C36]/10 dark:border-[#C5B5FF]/15 hover:border-[#6850C5] text-xs font-medium text-[#201C36] dark:text-[#EAE4FA] inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Icon className="w-3.5 h-3.5 text-[#6850C5] dark:text-[#C5B5FF]" aria-hidden="true" />
                        <span>{uiCopy.categoryLabels[cat]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Early Case Identification Banner During Conversational Intake */}
            {effectiveDuplicateAssessment.classification !== 'UNIQUE' && (
              <div className="px-4 sm:px-5 pt-4">
                <DuplicateGrievancePanel
                  assessment={effectiveDuplicateAssessment}
                  language={language}
                  compact
                  onViewExistingCase={(existingCaseId) => navigate(`/app/cases/${existingCaseId}`)}
                  onFollowUpExistingCase={(match) => handleFollowUpExistingCase(match)}
                />
              </div>
            )}

            {/* Message Thread */}
            <div
              aria-live="polite"
              className="p-4 sm:p-6 space-y-4 max-h-[460px] overflow-y-auto"
            >
              {messages.map((msg) => {
                const isUser = msg.role === 'user';
                const isSpeakingThis = speakingMessageId === msg.id;
                const isLoadingThis = loadingAudioId === msg.id;

                return (
                  <div
                    key={msg.id}
                    className={cn('flex flex-col gap-1.5', isUser ? 'items-end' : 'items-start')}
                  >
                    <div
                      className={cn(
                        'max-w-[88%] sm:max-w-[80%] rounded-2xl px-4 py-3 text-sm leading-relaxed',
                        isUser
                          ? 'bg-[#6850C5] text-white rounded-br-md'
                          : 'bg-[#F4F5F9] dark:bg-[#171226] text-[#171226] dark:text-[#F4F5F9] border border-[#201C36]/6 dark:border-[#C5B5FF]/12 rounded-bl-md'
                      )}
                    >
                      <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>

                    {!isUser && !isDemoMode && (
                      <button
                        type="button"
                        onClick={() => void handlePlayAssistantMessage(msg)}
                        aria-label={isSpeakingThis ? uiCopy.stopAudio : uiCopy.listen}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:bg-[#ECE7FF]/60 dark:hover:bg-white/6 transition-colors cursor-pointer min-h-[32px]"
                      >
                        {isLoadingThis ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                        ) : isSpeakingThis ? (
                          <Square className="w-3 h-3" aria-hidden="true" />
                        ) : (
                          <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                        <span>{isSpeakingThis ? uiCopy.stopAudio : uiCopy.listen}</span>
                      </button>
                    )}
                  </div>
                );
              })}

              {sendingTurn && (
                <div className="flex items-start">
                  <div className="rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#201C36]/6 dark:border-[#C5B5FF]/12 px-4 py-3 text-xs text-[#6C637E] dark:text-[#B4ABC7] inline-flex items-center gap-2">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6850C5]" aria-hidden="true" />
                    <span>Understanding your details...</span>
                  </div>
                </div>
              )}

              <div ref={chatEndRef} />
            </div>

            {/* Inline Errors (API / Voice) */}
            {(turnError || voiceError) && (
              <div className="px-4 sm:px-6 pb-3 space-y-2">
                {turnError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#C43B4B]/10 border border-[#C43B4B]/25 px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-[#C43B4B] dark:text-[#FF8A98]"
                  >
                    <span className="flex items-center gap-1.5">
                      <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span>{turnError.message}</span>
                    </span>
                    <div className="flex items-center gap-2">
                      {turnError.sessionExpired ? (
                        <Link to="/login" className="underline font-semibold">
                          Sign in again
                        </Link>
                      ) : turnError.retryable ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          onClick={handleRetryLastTurn}
                        >
                          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Retry</span>
                        </Button>
                      ) : null}
                    </div>
                  </div>
                )}

                {voiceError && (
                  <div
                    role="alert"
                    className="rounded-xl bg-[#B46917]/10 border border-[#B46917]/25 px-3.5 py-2.5 text-xs text-[#8A4F10] dark:text-[#F4B860]"
                  >
                    {voiceError}
                  </div>
                )}
              </div>
            )}

            {/* Composer: Voice Capture + Editable Transcript + Text Input + Skip */}
            <div className="p-4 sm:p-5 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 bg-[#F4F5F9]/45 dark:bg-[#171226]/55 space-y-3">
              {/* Helpful quick controls above input */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {activeQuestionField && (
                    <Button
                      type="button"
                      size="sm"
                      variant="secondary"
                      disabled={sendingTurn}
                      onClick={handleSkipCurrentQuestion}
                    >
                      <HelpCircle className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{uiCopy.skipDetail}</span>
                    </Button>
                  )}

                  {isRecording && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      onClick={cancelVoiceRecording}
                    >
                      Cancel recording
                    </Button>
                  )}
                </div>

                {record.originalDescription.trim().length > 0 && (
                  <Button
                    type="button"
                    size="sm"
                    variant="secondary"
                    disabled={sendingTurn}
                    onClick={handleOpenReview}
                  >
                    <span>{uiCopy.reviewNow}</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </Button>
                )}
              </div>

              {fromVoiceTranscript && inputText.trim() && (
                <p className="text-xs text-[#6850C5] dark:text-[#C5B5FF] font-medium">
                  {uiCopy.editTranscriptHint}
                </p>
              )}

              <form onSubmit={handleFormSubmit} className="flex items-end gap-2">
                <button
                  type="button"
                  disabled={isTranscribing || sendingTurn}
                  onClick={() => (isRecording ? stopVoiceRecording() : void startVoiceRecording())}
                  aria-label={isRecording ? uiCopy.stopVoice : uiCopy.startVoice}
                  title={isRecording ? uiCopy.stopVoice : uiCopy.startVoice}
                  className={cn(
                    'min-h-[46px] min-w-[46px] rounded-xl flex items-center justify-center transition-colors shrink-0 cursor-pointer disabled:opacity-50',
                    isRecording
                      ? 'bg-[#C43B4B] text-white'
                      : 'bg-[#ECE7FF] dark:bg-[#292045] text-[#6850C5] dark:text-[#C5B5FF] hover:bg-[#DFD7FF]'
                  )}
                >
                  {isTranscribing ? (
                    <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
                  ) : isRecording ? (
                    <MicOff className="w-5 h-5" aria-hidden="true" />
                  ) : (
                    <Mic className="w-5 h-5" aria-hidden="true" />
                  )}
                </button>

                <div className="flex-1 min-w-0">
                  <Input
                    type="text"
                    aria-label="Your grievance message"
                    placeholder={
                      isRecording
                        ? 'Listening... tap the microphone button when finished speaking'
                        : isTranscribing
                          ? 'Transcribing your voice recording...'
                          : uiCopy.inputPlaceholder
                    }
                    value={inputText}
                    disabled={sendingTurn || isTranscribing}
                    onChange={(e) => setInputText(e.target.value)}
                  />
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  size="md"
                  disabled={!inputText.trim() || sendingTurn || isTranscribing}
                  className="min-h-[46px] shrink-0"
                >
                  <Send className="w-4 h-4" aria-hidden="true" />
                  <span className="hidden sm:inline">{uiCopy.send}</span>
                </Button>
              </form>

              <p className="text-[11px] text-[#827992] dark:text-[#9D93B3]">
                For your security, never share OTPs, UPI/ATM PINs, CVV, passwords, or full card
                numbers.
              </p>
            </div>
          </section>

          {/* Right Live Structured Summary Column */}
          <aside className="lg:col-span-4 space-y-4">
            <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-semibold text-[#171226] dark:text-white">
                  Captured Details
                </h2>
                {record.amountPaise ? (
                  <span className="text-sm font-bold font-mono-tabular text-[#6850C5] dark:text-[#C5B5FF]">
                    {formatPaiseToInr(record.amountPaise)}
                  </span>
                ) : null}
              </div>

              {!record.category ? (
                <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7] leading-relaxed">
                  As you share what happened, Resolve will automatically organize the merchant,
                  amount, dates, and reference details here for your verification.
                </p>
              ) : (
                <div className="space-y-3">
                  <div className="divide-y divide-[#201C36]/6 dark:divide-[#C5B5FF]/10">
                    {activeCategoryFields.map((def) => {
                      const val = getEffectiveFactValue(record, def.key);
                      const confirmed = Object.prototype.hasOwnProperty.call(
                        record.userConfirmedFacts,
                        def.key
                      );
                      const hasVal = hasFactValue(val);
                      return (
                        <div key={def.key} className="py-2 flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <p className="text-[11px] font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                              {def.label}
                              {confirmed ? ' · Confirmed' : hasVal ? ' · Suggested' : ''}
                            </p>
                            <p
                              className={cn(
                                'text-xs mt-0.5 truncate',
                                hasVal
                                  ? 'text-[#171226] dark:text-white font-medium'
                                  : 'text-[#827992] dark:text-[#9D93B3]'
                              )}
                            >
                              {formatFactValueForDisplay(def.key, val)}
                            </p>
                          </div>
                          {hasVal && (
                            <CheckCircle2
                              className={cn(
                                'w-3.5 h-3.5 shrink-0 mt-1',
                                confirmed
                                  ? 'text-[#27866A] dark:text-[#5AD0AB]'
                                  : 'text-[#6850C5] dark:text-[#C5B5FF]'
                              )}
                              aria-hidden="true"
                            />
                          )}
                        </div>
                      );
                    })}
                  </div>

                  {record.originalDescription.trim().length > 0 && (
                    <Button
                      type="button"
                      variant="primary"
                      size="sm"
                      disabled={sendingTurn}
                      onClick={handleOpenReview}
                      className="w-full"
                    >
                      <span>{uiCopy.reviewNow}</span>
                      <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                    </Button>
                  )}
                </div>
              )}
            </section>
          </aside>
        </div>
      )}
    </div>
  );
};
