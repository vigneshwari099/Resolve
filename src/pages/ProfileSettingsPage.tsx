import React, { useEffect, useMemo, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Archive,
  Check,
  CheckCircle2,
  Cloud,
  Eye,
  FlaskConical,
  Globe,
  Loader2,
  LogOut,
  Mic,
  Monitor,
  Moon,
  Pencil,
  RefreshCw,
  RotateCcw,
  Shield,
  Sun,
  Trash2,
  X,
} from 'lucide-react';
import { DevFirestoreDiagnosticPanel } from '@/src/components/DevFirestoreDiagnosticPanel';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Switch } from '@/src/components/ui/switch';
import { useApp, type AppearanceMode } from '@/src/context/AppContext';
import {
  getAccountUiTranslations,
  getDuplicateTranslations,
  getTranslations,
  getUniqueWorkflowTranslations,
} from '@/src/i18n/translations';
import { formatConsumerError, formatWorkspaceSyncCopy } from '@/src/lib/consumerLabels';
import {
  findDuplicateCaseGroups,
  isCaseArchivableDuplicateDraft,
  type DuplicateCaseGroup,
} from '@/src/lib/duplicateDetection';
import { getUserInitials, validateDisplayName } from '@/src/lib/userDisplay';
import { cn, formatINRFromPaise } from '@/src/lib/utils';

export const ProfileSettingsPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    user,
    isDemoMode,
    language,
    setLanguage,
    appearance,
    setAppearance,
    accessibility,
    setAccessibility,
    privacy,
    setPrivacy,
    resetDemoWorkspace,
    signOutUser,
    exitDemoMode,
    updateDisplayName,
    firestoreStatus,
    firestoreLoading,
    lastFirestoreDiagnostic,
    checkFirestoreReadiness,
    deleteAccountAndData,
    cases,
    archiveDuplicateCases,
  } = useApp();

  const t = getTranslations(language);
  const at = getAccountUiTranslations(language);
  const dt = getDuplicateTranslations(language);
  const ut = getUniqueWorkflowTranslations(language);

  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [photoFailed, setPhotoFailed] = useState(false);
  const [editingName, setEditingName] = useState(false);
  const [nameInput, setNameInput] = useState(user.displayName);
  const [savingName, setSavingName] = useState(false);
  const [nameError, setNameError] = useState<string | null>(null);
  const [nameSuccess, setNameSuccess] = useState<string | null>(null);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [selectedKeepByGroup, setSelectedKeepByGroup] = useState<Record<string, string>>({});
  const [archiveApprovalByGroup, setArchiveApprovalByGroup] = useState<Record<string, boolean>>({});
  const [archivingGroupKey, setArchivingGroupKey] = useState<string | null>(null);
  const [maintenanceFeedback, setMaintenanceFeedback] = useState<{
    kind: 'success' | 'error';
    message: string;
  } | null>(null);

  const legacyDuplicateGroups = useMemo(
    () => (isDemoMode ? [] : findDuplicateCaseGroups(cases)),
    [cases, isDemoMode]
  );

  const handleLegacyMaintenanceArchive = async (group: DuplicateCaseGroup) => {
    if (!archiveApprovalByGroup[group.groupKey] || archivingGroupKey) return;
    const keepCaseId = selectedKeepByGroup[group.groupKey] || group.recommendedKeepCaseId;
    const caseIdsToArchive = group.cases
      .filter((c) => c.id !== keepCaseId && isCaseArchivableDuplicateDraft(c))
      .map((c) => c.id);

    if (caseIdsToArchive.length === 0) {
      setMaintenanceFeedback({ kind: 'error', message: at.noArchivableDraftsError });
      return;
    }

    setArchivingGroupKey(group.groupKey);
    setMaintenanceFeedback(null);
    try {
      const res = await archiveDuplicateCases({
        keepCaseId,
        caseIdsToArchive,
        userApproved: true,
      });
      if (res.ok) {
        const keptCase = group.cases.find((c) => c.id === keepCaseId);
        const keptLabel = keptCase?.referenceCode || keepCaseId;
        const archivedCount = res.archivedCaseIds.length;
        setArchiveApprovalByGroup((prev) => ({ ...prev, [group.groupKey]: false }));
        setMaintenanceFeedback({
          kind: 'success',
          message:
            archivedCount === 1
              ? at.archivedSuccessSingle.replace('{keepRef}', keptLabel)
              : at.archivedSuccessPlural
                  .replace('{count}', String(archivedCount))
                  .replace('{keepRef}', keptLabel),
        });
      } else {
        setMaintenanceFeedback({
          kind: 'error',
          message: res.error || at.archiveGenericError,
        });
      }
    } finally {
      setArchivingGroupKey(null);
    }
  };

  useEffect(() => {
    setPhotoFailed(false);
  }, [user.photoURL]);

  useEffect(() => {
    if (!editingName) {
      setNameInput(user.displayName);
    }
  }, [user.displayName, editingName]);

  useEffect(() => {
    if (!location.hash || typeof document === 'undefined') return;
    const targetId = location.hash.replace(/^#/, '');
    if (!targetId) return;
    const el = document.getElementById(targetId);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  }, [location.hash]);

  const syncCopy = formatWorkspaceSyncCopy(firestoreStatus, isDemoMode);
  const initials = getUserInitials(user.displayName, user.email);
  const showPhoto = Boolean(user.photoURL && !photoFailed);

  const handleResetDemo = () => {
    resetDemoWorkspace();
    setResetMessage('Sample demo cases and notifications have been restored.');
    window.setTimeout(() => setResetMessage(null), 3500);
  };

  const handleSignOut = async () => {
    if (isDemoMode) {
      exitDemoMode();
      navigate('/', { replace: true });
      return;
    }
    setSigningOut(true);
    await signOutUser();
    setSigningOut(false);
    navigate('/', { replace: true });
  };

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    setNameError(null);
    setNameSuccess(null);

    const validation = validateDisplayName(nameInput);
    if (!validation.ok) {
      setNameError(
        validation.reason === 'required' ? at.nameRequiredError : at.nameLengthError
      );
      return;
    }

    setSavingName(true);
    const res = await updateDisplayName(validation.value);
    setSavingName(false);

    if (!res.ok) {
      setNameError(
        res.error === 'required'
          ? at.nameRequiredError
          : res.error === 'length'
            ? at.nameLengthError
            : res.error || at.nameSaveError
      );
      return;
    }

    setEditingName(false);
    setNameSuccess(at.nameUpdatedSuccess);
    window.setTimeout(() => setNameSuccess(null), 4000);
  };

  const handleDeleteAccount = async () => {
    if (deleteConfirmText.trim().toUpperCase() !== 'DELETE') {
      setDeleteError('Type DELETE to confirm permanent account and data removal.');
      return;
    }
    setDeletingAccount(true);
    setDeleteError(null);
    const res = await deleteAccountAndData();
    setDeletingAccount(false);
    if (!res.ok) {
      setDeleteError(formatConsumerError(res.message));
      return;
    }
    navigate('/login', { replace: true });
  };

  const appearanceOptions: {
    mode: AppearanceMode;
    label: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    { mode: 'light', label: t.settings.light, icon: Sun },
    { mode: 'dark', label: t.settings.dark, icon: Moon },
    { mode: 'system', label: t.settings.system, icon: Monitor },
  ];

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
          {t.settings.title}
        </h1>
        <p className="mt-1 text-sm text-[#827992] dark:text-[#B4ABC7]">
          {t.settings.subtitle}
        </p>
      </div>

      {/* Account Summary, Display Name Editing & Live Sign Out */}
      <section
        id="account"
        className="scroll-mt-24 rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-12 h-12 rounded-2xl bg-[#ECE7FF] dark:bg-[#6850C5]/30 text-[#4B369E] dark:text-[#C5B5FF] font-bold text-base flex items-center justify-center shrink-0 overflow-hidden border border-[#6850C5]/15 dark:border-[#C5B5FF]/20">
              {showPhoto ? (
                <img
                  src={user.photoURL!}
                  alt={user.displayName}
                  referrerPolicy="no-referrer"
                  onError={() => setPhotoFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span aria-hidden="true">{initials}</span>
              )}
            </div>
            <div className="min-w-0 space-y-0.5">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  data-testid="profile-display-name"
                  className="text-base font-semibold text-[#171226] dark:text-white truncate"
                >
                  {user.displayName}
                </h2>
                {!editingName && (
                  <button
                    type="button"
                    onClick={() => {
                      setNameInput(user.displayName);
                      setNameError(null);
                      setNameSuccess(null);
                      setEditingName(true);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:bg-[#ECE7FF]/70 dark:hover:bg-[#6850C5]/25 transition-colors cursor-pointer"
                  >
                    <Pencil className="w-3 h-3" aria-hidden="true" />
                    <span>{at.editName}</span>
                  </button>
                )}
              </div>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7] truncate">
                {user.email}
              </p>
              <p className="text-[11.5px] font-medium flex items-center gap-1.5 pt-0.5">
                {isDemoMode ? (
                  <span className="text-[#6850C5] dark:text-[#C5B5FF]">{at.demoAccount}</span>
                ) : user.emailVerified ? (
                  <span className="inline-flex items-center gap-1 text-[#27866A] dark:text-[#5AD0AB]">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{at.verifiedAccount}</span>
                  </span>
                ) : (
                  <span className="text-[#B46917] dark:text-[#F4B860]">
                    {at.verificationRequired}
                  </span>
                )}
              </p>
            </div>
          </div>

          <Button
            type="button"
            variant="secondary"
            size="sm"
            disabled={signingOut}
            onClick={handleSignOut}
            className="shrink-0 w-full sm:w-auto"
          >
            <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isDemoMode
                ? at.exitDemoSignIn
                : signingOut
                  ? at.signingOut
                  : at.signOut}
            </span>
          </Button>
        </div>

        {editingName && (
          <form
            onSubmit={handleSaveName}
            className="pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-2.5"
            noValidate
          >
            <label
              htmlFor="profile-display-name-input"
              className="block text-xs font-medium text-[#201C36] dark:text-[#E5DEF5]"
            >
              {at.displayNameLabel}
            </label>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <Input
                id="profile-display-name-input"
                type="text"
                autoComplete="name"
                maxLength={80}
                placeholder={at.displayNamePlaceholder}
                value={nameInput}
                onChange={(e) => setNameInput(e.target.value)}
                className="flex-1"
              />
              <div className="flex items-center gap-2 shrink-0">
                <Button
                  type="submit"
                  variant="primary"
                  size="sm"
                  disabled={savingName}
                >
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{savingName ? at.savingName : at.saveName}</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  disabled={savingName}
                  onClick={() => {
                    setEditingName(false);
                    setNameInput(user.displayName);
                    setNameError(null);
                  }}
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>{at.cancelEdit}</span>
                </Button>
              </div>
            </div>
            {nameError && (
              <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
                {nameError}
              </p>
            )}
          </form>
        )}

        {nameSuccess && (
          <p
            role="status"
            className="text-xs font-medium text-[#27866A] dark:text-[#5AD0AB] flex items-center gap-1.5"
          >
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{nameSuccess}</span>
          </p>
        )}
      </section>

      {/* Account & Cloud Sync (Live Auth Only) */}
      {!isDemoMode && (
        <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Cloud className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
              <h2 className="text-base font-semibold text-[#171226] dark:text-white">
                Workspace Sync
              </h2>
            </div>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={firestoreLoading}
              onClick={() => void checkFirestoreReadiness()}
            >
              <RefreshCw className={cn('w-3.5 h-3.5', firestoreLoading && 'animate-spin')} />
              <span>Check Sync</span>
            </Button>
          </div>

          <p className="text-xs font-semibold text-[#201C36] dark:text-[#E5DEF5]">
            {syncCopy.title}
          </p>
          <p className="text-xs leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
            {syncCopy.detail}
          </p>
          <DevFirestoreDiagnosticPanel
            diagnostic={lastFirestoreDiagnostic}
            title="Dev Diagnostics — Workspace Sync (Sanitized)"
          />
        </section>
      )}

      {/* Language Preferences — Searchable 11-Language Selector */}
      <section
        id="settings"
        className="scroll-mt-24 rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4"
      >
        <div className="flex items-center gap-2.5">
          <Globe className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">
            {t.settings.languageTitle}
          </h2>
        </div>
        <p className="text-xs sm:text-sm text-[#827992] dark:text-[#B4ABC7]">
          {t.settings.languageSubtitle}
        </p>

        <LanguageSelector
          value={language}
          onChange={setLanguage}
          variant="grid"
          showSearch
          testId="settings-language-selector"
        />
      </section>

      {/* Appearance */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Moon className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">
            {t.settings.appearanceTitle}
          </h2>
        </div>

        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          {appearanceOptions.map((opt) => {
            const Icon = opt.icon;
            const active = appearance === opt.mode;
            return (
              <button
                key={opt.mode}
                type="button"
                aria-pressed={active}
                onClick={() => setAppearance(opt.mode)}
                className={cn(
                  'min-h-[52px] px-2 sm:px-3 py-2.5 rounded-2xl border flex items-center justify-center gap-1.5 sm:gap-2 text-xs sm:text-sm font-medium transition-colors cursor-pointer whitespace-nowrap',
                  active
                    ? 'border-[#6850C5] dark:border-[#C5B5FF] bg-[#ECE7FF]/50 dark:bg-[#6850C5]/22 text-[#4B369E] dark:text-[#C5B5FF]'
                    : 'border-[#201C36]/10 dark:border-[#C5B5FF]/14 text-[#827992] dark:text-[#B4ABC7] hover:text-[#201C36] dark:hover:text-white'
                )}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span>{opt.label}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Voice Preferences */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <Mic className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#171226] dark:text-white">
              {t.nav.voiceAssistant}
            </h2>
          </div>
          <Link
            to="/app/voice"
            className={buttonVariants({ variant: 'secondary', size: 'sm' })}
          >
            {t.home.startVoiceBtn}
          </Link>
        </div>

        <div className="py-2 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#201C36] dark:text-white">
              {t.settings.keepVoiceTranscripts}
            </p>
            <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7]">
              When off, spoken transcripts and derived copies are not stored in browser storage,
              paused drafts, or saved case summaries.
            </p>
          </div>
          <Switch
            ariaLabel={t.settings.keepVoiceTranscripts}
            checked={privacy.keepVoiceTranscripts}
            onCheckedChange={(v) => setPrivacy((prev) => ({ ...prev, keepVoiceTranscripts: v }))}
          />
        </div>
      </section>

      {/* Accessibility */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Eye className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">
            {t.settings.accessibilityTitle}
          </h2>
        </div>

        <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#201C36] dark:text-white">
                {t.settings.reducedMotion}
              </p>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                Pauses Aurora Bloom petal animations and page motion transitions.
              </p>
            </div>
            <Switch
              ariaLabel={t.settings.reducedMotion}
              checked={accessibility.reducedMotion}
              onCheckedChange={(v) => setAccessibility((prev) => ({ ...prev, reducedMotion: v }))}
            />
          </div>

          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#201C36] dark:text-white">
                {t.settings.highContrast}
              </p>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                Deepens secondary text and container divider contrast.
              </p>
            </div>
            <Switch
              ariaLabel={t.settings.highContrast}
              checked={accessibility.highContrast}
              onCheckedChange={(v) => setAccessibility((prev) => ({ ...prev, highContrast: v }))}
            />
          </div>

          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#201C36] dark:text-white">
                {t.settings.largeText}
              </p>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                Increases base typography size for more comfortable reading.
              </p>
            </div>
            <Switch
              ariaLabel={t.settings.largeText}
              checked={accessibility.largeText}
              onCheckedChange={(v) => setAccessibility((prev) => ({ ...prev, largeText: v }))}
            />
          </div>
        </div>
      </section>

      {/* Privacy & Data Controls */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Shield className="w-4 h-4 text-[#27866A]" />
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">
            {t.settings.privacyTitle}
          </h2>
        </div>

        <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#201C36] dark:text-white">
                {t.settings.autoMaskPII}
              </p>
              <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7]">
                Reminds you to review and redact card, Aadhaar, or PAN numbers before sharing a
                draft (automatic redaction is planned for a future update).
              </p>
            </div>
            <Switch
              ariaLabel={t.settings.autoMaskPII}
              checked={privacy.autoMaskPII}
              onCheckedChange={(v) => setPrivacy((prev) => ({ ...prev, autoMaskPII: v }))}
            />
          </div>
        </div>

        <div className="pt-3 flex flex-wrap items-center justify-between gap-3 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12">
          {isDemoMode ? (
            <Button type="button" variant="secondary" size="sm" onClick={handleResetDemo}>
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset Demo Data</span>
            </Button>
          ) : (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setDeleteOpen((prev) => !prev);
                setDeleteError(null);
              }}
              className="text-[#C43B4B] dark:text-[#FF8A98] border-[#C43B4B]/25 hover:bg-[#FCECEF] dark:hover:bg-[#C43B4B]/15"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>{t.settings.deleteAccountBtn}</span>
            </Button>
          )}

          <Link
            to="/lab"
            className={buttonVariants({ variant: 'subtle', size: 'sm' })}
          >
            <FlaskConical className="w-3.5 h-3.5" />
            <span>AI Intelligence Lab</span>
          </Link>
        </div>

        {!isDemoMode && deleteOpen && (
          <div className="p-4 rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#C43B4B]/25 space-y-3">
            <p className="text-xs font-semibold text-[#C43B4B] dark:text-[#FF8A98]">
              {t.settings.deleteDialogTitle}
            </p>
            <p className="text-xs leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
              {t.settings.deleteDialogBody}
            </p>
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
              <Input
                type="text"
                aria-label="Type DELETE to confirm"
                placeholder="Type DELETE to confirm"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                className="flex-1"
              />
              <Button
                type="button"
                variant="primary"
                size="sm"
                disabled={deletingAccount}
                onClick={handleDeleteAccount}
                className="bg-[#C43B4B] hover:bg-[#A62E3C] text-white"
              >
                {deletingAccount ? '...' : t.settings.deleteConfirmBtn}
              </Button>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setDeleteOpen(false)}
              >
                {t.settings.cancelBtn}
              </Button>
            </div>
            {deleteError && (
              <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
                {deleteError}
              </p>
            )}
          </div>
        )}

        {resetMessage && (
          <p role="status" className="text-xs font-medium text-[#27866A]">
            {resetMessage}
          </p>
        )}
      </section>

      {/* Optional Collapsed Legacy Record Maintenance (Strict separation from ordinary consumer navigation) */}
      {!isDemoMode && legacyDuplicateGroups.length > 0 && (
        <details
          data-testid="legacy-record-maintenance"
          className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-5 sm:p-6 space-y-4"
        >
          <summary className="cursor-pointer select-none flex items-center justify-between gap-3 text-sm font-semibold text-[#5C5470] dark:text-[#C5B5FF]">
            <span className="inline-flex items-center gap-2">
              <Archive className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>
                {ut.legacyMaintenanceTitle} ({legacyDuplicateGroups.length})
              </span>
            </span>
          </summary>

          <div className="pt-3 space-y-4">
            <p className="text-xs leading-relaxed text-[#6C637E] dark:text-[#B4ABC7]">
              {ut.legacyMaintenanceHint}
            </p>

            {maintenanceFeedback && (
              <p
                role={maintenanceFeedback.kind === 'error' ? 'alert' : 'status'}
                className={cn(
                  'rounded-xl border px-3.5 py-2.5 text-xs font-medium',
                  maintenanceFeedback.kind === 'success'
                    ? 'bg-[#27866A]/10 border-[#27866A]/25 text-[#1C6750] dark:text-[#5AD0AB]'
                    : 'bg-[#C43B4B]/10 border-[#C43B4B]/25 text-[#C43B4B] dark:text-[#FF8A98]'
                )}
              >
                {maintenanceFeedback.message}
              </p>
            )}

            <div className="space-y-3">
              {legacyDuplicateGroups.map((group) => {
                const keepCaseId =
                  selectedKeepByGroup[group.groupKey] || group.recommendedKeepCaseId;
                const keptCase = group.cases.find((c) => c.id === keepCaseId);
                const archivableCases = group.cases.filter(
                  (c) => c.id !== keepCaseId && isCaseArchivableDuplicateDraft(c)
                );
                const isBusy = archivingGroupKey === group.groupKey;
                const isApproved = Boolean(archiveApprovalByGroup[group.groupKey]);

                return (
                  <div
                    key={group.groupKey}
                    className="rounded-2xl bg-[#F4F5F9]/70 dark:bg-[#171226]/70 border border-[#201C36]/10 dark:border-[#C5B5FF]/14 p-4 space-y-3"
                  >
                    <div className="space-y-1">
                      <p className="text-xs sm:text-sm font-semibold text-[#171226] dark:text-white">
                        {group.merchant} · {group.category} · {formatINRFromPaise(group.amountPaise)}
                      </p>
                      <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7] font-mono-tabular">
                        {at.matchingRecordsCount.replace('{count}', String(group.cases.length))}{' '}
                        {group.cases.map((c) => c.referenceCode).join(', ')}
                      </p>
                    </div>

                    <div className="space-y-2">
                      {group.cases.map((item) => {
                        const isKept = item.id === keepCaseId;
                        const detail = group.caseDetails[item.id];
                        return (
                          <div
                            key={item.id}
                            className="rounded-xl bg-white dark:bg-[#201936] border border-[#201C36]/10 dark:border-[#C5B5FF]/14 px-3 py-2 flex flex-wrap items-center justify-between gap-2"
                          >
                            <label className="flex items-start gap-2.5 cursor-pointer min-w-0 flex-1">
                              <input
                                type="radio"
                                name={`maint-keep-${group.groupKey}`}
                                checked={isKept}
                                disabled={isBusy}
                                onChange={() => {
                                  setSelectedKeepByGroup((prev) => ({
                                    ...prev,
                                    [group.groupKey]: item.id,
                                  }));
                                  setArchiveApprovalByGroup((prev) => ({
                                    ...prev,
                                    [group.groupKey]: false,
                                  }));
                                }}
                                className="mt-0.5 h-4 w-4 accent-[#6850C5] cursor-pointer shrink-0"
                              />
                              <div className="min-w-0 space-y-0.5">
                                <p className="text-xs font-semibold text-[#171226] dark:text-white font-mono-tabular">
                                  {item.referenceCode}{' '}
                                  <span className="font-sans font-medium text-[#6850C5] dark:text-[#C5B5FF]">
                                    {isKept ? `· ${t.cases.keepActive}` : `· ${t.cases.draftDuplicate}`}
                                  </span>
                                </p>
                                <p className="text-[11px] text-[#6C637E] dark:text-[#B4ABC7]">
                                  {item.status} · {item.updatedAt}
                                  {` · ${dt.fieldTransactionId}: ${
                                    detail?.transactionReference || dt.notRecorded
                                  }`}
                                </p>
                              </div>
                            </label>
                            <Link
                              to={`/app/cases/${item.id}`}
                              className="text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline shrink-0"
                            >
                              {t.cases.inspect}
                            </Link>
                          </div>
                        );
                      })}
                    </div>

                    {archivableCases.length > 0 && (
                      <div className="space-y-2.5 pt-1">
                        <label className="flex items-start gap-2 cursor-pointer select-none">
                          <input
                            type="checkbox"
                            checked={isApproved}
                            disabled={isBusy}
                            onChange={(e) =>
                              setArchiveApprovalByGroup((prev) => ({
                                ...prev,
                                [group.groupKey]: e.target.checked,
                              }))
                            }
                            className="mt-0.5 h-4 w-4 rounded border-[#6850C5] accent-[#6850C5] cursor-pointer shrink-0"
                          />
                          <span className="text-xs text-[#171226] dark:text-white leading-snug">
                            {at.approveArchiveStatement
                              .replace(
                                '{archiveRefs}',
                                archivableCases.map((c) => c.referenceCode).join(', ')
                              )
                              .replace('{keepRef}', keptCase?.referenceCode || '')}
                          </span>
                        </label>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          disabled={!isApproved || isBusy}
                          onClick={() => void handleLegacyMaintenanceArchive(group)}
                        >
                          {isBusy ? (
                            <>
                              <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                              <span>{t.cases.archiving}</span>
                            </>
                          ) : (
                            <>
                              <Archive className="w-3.5 h-3.5" aria-hidden="true" />
                              <span>
                                {t.cases.approveArchive} ({archivableCases.length})
                              </span>
                            </>
                          )}
                        </Button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </details>
      )}
    </div>
  );
};
