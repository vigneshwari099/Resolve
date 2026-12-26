import type { GrievanceCategory, IntakeWorkflowState } from '@/src/types/grievanceIntake';

/**
 * Complete application-wide translation schema for Resolve.
 * Every supported language must implement 100% of these keys in authentic native script.
 */
export interface TranslationDictionary {
  // Brand & Landing (also exposed via legacy COPY helper for backward compatibility)
  tagline: string;
  heroHeadline: string;
  heroSupporting: string;
  tryVoicePreview: string;
  getStarted: string;
  signIn: string;
  availableInLanguages: string;
  scopeLine: string;
  howItWorksTitle: string;
  howItWorksSubtitle: string;
  howItWorksSteps: readonly [
    { title: string; description: string },
    { title: string; description: string },
    { title: string; description: string },
  ];
  languagesSectionTitle: string;
  languagesSectionSubtitle: string;
  listenToSample: string;
  preparingSample: string;
  stopSample: string;
  previewLanguageLabel: string;
  previewSampleLabel: string;
  previewIndependentNote: string;
  voiceUnavailableLabel: string;
  audioFallbackNotice: string;
  privacyTitle: string;
  privacyLead: string;
  privacyPoints: readonly [string, string, string];
  illustrativeExample: string;

  // Navigation & Shared UI
  nav: {
    home: string;
    voiceAssistant: string;
    guidedIntake: string;
    myCases: string;
    archivedCases: string;
    updates: string;
    settings: string;
    evidence: string;
    signOut: string;
    demoMode: string;
    backToHome: string;
    backToCases: string;
    backToEvidence: string;
    languageLabel: string;
    landingHowItWorks: string;
    landingLanguages: string;
    landingPrivacySafety: string;
    demoWorkspace: string;
    searchLanguagesPlaceholder: string;
    noLanguagesFound: string;
    switchLanguageAria: string;
    openMenuAria: string;
    closeMenuAria: string;
    skipToContent: string;
  };

  // Authentication (Login, Signup, Verify Email)
  auth: {
    loginTitle: string;
    loginSubtitle: string;
    signupTitle: string;
    signupSubtitle: string;
    verifyTitle: string;
    verifySubtitle: string;
    continueWithGoogle: string;
    orWithEmail: string;
    fullNameLabel: string;
    fullNamePlaceholder: string;
    emailLabel: string;
    emailPlaceholder: string;
    passwordLabel: string;
    passwordPlaceholder: string;
    confirmPasswordLabel: string;
    signInButton: string;
    signingIn: string;
    createAccountButton: string;
    creatingAccount: string;
    noAccountPrompt: string;
    haveAccountPrompt: string;
    verifyContinueButton: string;
    checkingStatus: string;
    resendVerification: string;
    useAnotherAccount: string;
    validationNameRequired: string;
    validationEmailInvalid: string;
    validationPasswordShort: string;
    validationPasswordMismatch: string;
  };

  // Onboarding
  onboarding: {
    step1Of2: string;
    step2Of2: string;
    chooseLanguage: string;
    chooseLanguageSubtitle: string;
    continueBtn: string;
    skipBtn: string;
    backBtn: string;
    openWorkspace: string;
    step2Title: string;
    step2Subtitle: string;
    step2Cards: readonly [
      { title: string; body: string },
      { title: string; body: string },
      { title: string; body: string },
    ];
  };

  // Home Dashboard
  home: {
    greeting: string;
    greetingSub: string;
    inputPlaceholder: string;
    startVoiceBtn: string;
    startGuidedBtn: string;
    uploadEvidenceBtn: string;
    categoriesTitle: string;
    categories: Record<GrievanceCategory, { label: string; description: string }>;
    recentCasesTitle: string;
    viewAllCases: string;
    noCasesTitle: string;
    noCasesDescription: string;
    pausedIntakeTitle: string;
    pausedIntakeResume: string;
    pausedIntakeDiscard: string;
    fileTooLargeError: string;
    fileUnsupportedError: string;
  };

  // Voice Assistant
  voice: {
    states: {
      idle: string;
      listening: string;
      processing: string;
      speaking: string;
      completed: string;
    };
    readyPrompt: string;
    listeningPrompt: string;
    processingPrompt: string;
    completedPrompt: string;
    tapToSpeak: string;
    tapToStop: string;
    useTextInstead: string;
    continueToIntake: string;
    retryRecording: string;
    micUnavailableFallback: string;
    sttUnavailableFallback: string;
    demoBanner: string;
  };

  // Guided Grievance Intake
  intake: {
    title: string;
    subtitle: string;
    statusLabels: Record<IntakeWorkflowState, string>;
    welcomeGeneric: string;
    welcomeWithCategoryPrefix: string;
    categoryLabels: Record<GrievanceCategory, string>;
    inputPlaceholder: string;
    send: string;
    listen: string;
    stopAudio: string;
    recordVoice: string;
    stopRecording: string;
    skipQuestion: string;
    pause: string;
    cancel: string;
    reviewTitle: string;
    reviewSubtitle: string;
    confirmCheckbox: string;
    saveCase: string;
    savingCase: string;
    savedTitle: string;
    alreadySavedTitle: string;
    savedRefreshWarningTitle: string;
    saveErrorTitle: string;
    viewCase: string;
    viewExistingCase: string;
    backToCases: string;
    startAnother: string;
    edit: string;
    saveEdit: string;
    cancelEdit: string;
    missingOptionalNote: string;
    duplicateWarningTitle: string;
    duplicateWarningBody: string;
    separateTransactionConfirm: string;
    voiceFallbackNotice: string;
    ttsFallbackNotice: string;
    skipReplyPrefix: string;
    originalStatementLabel: string;
  };

  // My Cases, Archived Cases & Case Details
  cases: {
    title: string;
    subtitle: string;
    newGrievance: string;
    activeCasesLabel: string;
    inProgressLabel: string;
    disputedTotalLabel: string;
    resolvedLabel: string;
    tabs: {
      all: string;
      actionNeeded: string;
      inProgress: string;
      resolved: string;
      archived: string;
    };
    searchPlaceholder: string;
    loadingTitle: string;
    loadingDescription: string;
    emptyTitle: string;
    emptyDescription: string;
    archivedEmptyTitle: string;
    archivedEmptyDescription: string;
    noMatchesTitle: string;
    noMatchesDescription: string;
    viewActiveCases: string;
    resetFilters: string;
    archivedBanner: string;
    duplicatePanelTitle: string;
    duplicatePanelBody: string;
    reviewAndArchive: string;
    hideReview: string;
    keepActive: string;
    draftDuplicate: string;
    protectedCase: string;
    inspect: string;
    approveArchive: string;
    archiving: string;
    cancel: string;
    detailNotFoundTitle: string;
    detailNotFoundDesc: string;
    archivedDetailHeading: string;
    archivedDetailBody: string;
    openRetainedCase: string;
    disputedAmount: string;
    authority: string;
    prepareFollowUp: string;
    markResolved: string;
    timelineTitle: string;
    evidenceTitle: string;
    logUpdateTitle: string;
    saveUpdate: string;
  };

  // Evidence Upload
  evidence: {
    title: string;
    subtitle: string;
    categoryLabel: string;
    descriptionLabel: string;
    descriptionPlaceholder: string;
    dropTitle: string;
    dropSubtitle: string;
    chooseFiles: string;
    checkingFile: string;
    takePhoto: string;
    consentTitle: string;
    consentBody: string;
    attachedTitle: string;
    emptyText: string;
    privacyTitle: string;
    privacyBody: string;
    backToVoice: string;
    continueSummary: string;
  };

  // Notifications / Updates
  notifications: {
    title: string;
    subtitle: string;
    markAllRead: string;
    emptyTitle: string;
    emptyDescription: string;
  };

  // Profile & Settings
  settings: {
    title: string;
    subtitle: string;
    languageTitle: string;
    languageSubtitle: string;
    appearanceTitle: string;
    appearanceSubtitle: string;
    light: string;
    dark: string;
    system: string;
    accessibilityTitle: string;
    reducedMotion: string;
    highContrast: string;
    largeText: string;
    privacyTitle: string;
    autoMaskPII: string;
    keepVoiceTranscripts: string;
    accountTitle: string;
    deleteAccountBtn: string;
    deleteDialogTitle: string;
    deleteDialogBody: string;
    deleteConfirmBtn: string;
    cancelBtn: string;
  };

  // Remaining Workflow & Utility Pages
  workflow: {
    processingTitle: string;
    processingDoneTitle: string;
    viewSummaryBtn: string;
    investigationTitle: string;
    reviewApproveTitle: string;
    resolvedTitle: string;
    downloadSummaryBtn: string;
    notFoundBadge: string;
    notFoundTitle: string;
    notFoundDescription: string;
    openWorkspaceBtn: string;
  };

  // Shared Status & Error Labels
  errors: {
    genericSaveError: string;
    networkRetry: string;
    sessionExpired: string;
    permissionDenied: string;
  };
}
