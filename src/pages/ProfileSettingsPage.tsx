import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  Cloud,
  Eye,
  FlaskConical,
  Globe,
  LogOut,
  Mic,
  Monitor,
  Moon,
  RefreshCw,
  RotateCcw,
  Shield,
  Sun,
  Trash2,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { Switch } from '@/src/components/ui/switch';
import { useApp, type AppearanceMode } from '@/src/context/AppContext';
import { LANGUAGE_OPTIONS } from '@/src/i18n/translations';
import { formatConsumerError, formatWorkspaceSyncCopy } from '@/src/lib/consumerLabels';
import { cn } from '@/src/lib/utils';

export const ProfileSettingsPage: React.FC = () => {
  const navigate = useNavigate();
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
    firestoreStatus,
    firestoreLoading,
    checkFirestoreReadiness,
    deleteAccountAndData,
  } = useApp();

  const [resetMessage, setResetMessage] = useState<string | null>(null);
  const [signingOut, setSigningOut] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState('');
  const [deletingAccount, setDeletingAccount] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const syncCopy = formatWorkspaceSyncCopy(firestoreStatus, isDemoMode);

  const handleResetDemo = () => {
    resetDemoWorkspace();
    setResetMessage('Sample demo cases and notifications have been restored.');
    window.setTimeout(() => setResetMessage(null), 3500);
  };

  const handleSignOut = async () => {
    if (isDemoMode) {
      exitDemoMode();
      navigate('/login', { replace: true });
      return;
    }
    setSigningOut(true);
    await signOutUser();
    setSigningOut(false);
    navigate('/login', { replace: true });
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
    { mode: 'light', label: 'Light', icon: Sun },
    { mode: 'dark', label: 'Midnight', icon: Moon },
    { mode: 'system', label: 'System', icon: Monitor },
  ];

  return (
    <div className="space-y-8 max-w-3xl">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
          Profile &amp; Settings
        </h1>
        <p className="mt-1 text-sm text-[#827992] dark:text-[#B4ABC7]">
          Manage language, appearance, accessibility, and privacy controls.
        </p>
      </div>

      {/* Account Summary & Live Sign Out */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4 min-w-0">
          <div className="w-12 h-12 rounded-2xl bg-[#ECE7FF] dark:bg-[#6850C5]/30 text-[#4B369E] dark:text-[#C5B5FF] font-bold text-lg flex items-center justify-center shrink-0">
            {user.displayName.charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0">
            <h2 className="text-base font-semibold text-[#171226] dark:text-white truncate">
              {user.displayName}
            </h2>
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7] truncate">
              {user.email} ·{' '}
              {isDemoMode
                ? 'Demo Mode (Sample Data)'
                : user.emailVerified
                  ? 'Verified account'
                  : 'Email verification pending'}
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
          <LogOut className="w-3.5 h-3.5" />
          <span>{isDemoMode ? 'Exit Demo' : signingOut ? 'Signing out...' : 'Sign Out'}</span>
        </Button>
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
        </section>
      )}

      {/* Language Preferences */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Globe className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">Language</h2>
        </div>
        <p className="text-xs sm:text-sm text-[#827992] dark:text-[#B4ABC7]">
          Updates interface copy and native script typography immediately.
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {LANGUAGE_OPTIONS.map((opt) => (
            <button
              key={opt.code}
              type="button"
              aria-pressed={language === opt.code}
              onClick={() => setLanguage(opt.code)}
              className={cn(
                'min-h-[58px] px-4 py-3 rounded-2xl border text-left transition-colors cursor-pointer',
                language === opt.code
                  ? 'border-[#6850C5] dark:border-[#C5B5FF] bg-[#ECE7FF]/50 dark:bg-[#6850C5]/22'
                  : 'border-[#201C36]/10 dark:border-[#C5B5FF]/14 hover:bg-[#F4F5F9] dark:hover:bg-white/5'
              )}
            >
              <p className="text-sm font-semibold text-[#171226] dark:text-white">
                {opt.nativeName}
              </p>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">{opt.englishName}</p>
            </button>
          ))}
        </div>
      </section>

      {/* Appearance */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Moon className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">Appearance</h2>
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
            <h2 className="text-base font-semibold text-[#171226] dark:text-white">Voice</h2>
          </div>
          <Link to="/app/voice">
            <Button variant="secondary" size="sm">
              Open Voice Assistant
            </Button>
          </Link>
        </div>

        <div className="py-2 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-[#201C36] dark:text-white">
              Keep voice transcripts after case closes
            </p>
            <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7]">
              When off, saved voice transcripts are cleared once a case is resolved.
            </p>
          </div>
          <Switch
            ariaLabel="Toggle keep voice transcripts"
            checked={privacy.keepVoiceTranscripts}
            onCheckedChange={(v) => setPrivacy((prev) => ({ ...prev, keepVoiceTranscripts: v }))}
          />
        </div>
      </section>

      {/* Accessibility */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
        <div className="flex items-center gap-2.5">
          <Eye className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF]" />
          <h2 className="text-base font-semibold text-[#171226] dark:text-white">Accessibility</h2>
        </div>

        <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#201C36] dark:text-white">Reduced motion</p>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                Pauses Aurora Bloom petal animations and page motion transitions.
              </p>
            </div>
            <Switch
              ariaLabel="Toggle reduced motion"
              checked={accessibility.reducedMotion}
              onCheckedChange={(v) => setAccessibility((prev) => ({ ...prev, reducedMotion: v }))}
            />
          </div>

          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#201C36] dark:text-white">
                Higher text contrast
              </p>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                Deepens secondary text and container divider contrast.
              </p>
            </div>
            <Switch
              ariaLabel="Toggle higher text contrast"
              checked={accessibility.highContrast}
              onCheckedChange={(v) => setAccessibility((prev) => ({ ...prev, highContrast: v }))}
            />
          </div>

          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#201C36] dark:text-white">Larger text scale</p>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                Increases base typography size for more comfortable reading.
              </p>
            </div>
            <Switch
              ariaLabel="Toggle larger text scale"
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
            Privacy &amp; Data Controls
          </h2>
        </div>

        <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
          <div className="py-3.5 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-medium text-[#201C36] dark:text-white">
                Personal detail redaction reminder
              </p>
              <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7]">
                Reminds you to review and redact card, Aadhaar, or PAN numbers before sharing a
                draft (automatic redaction is planned for a future update).
              </p>
            </div>
            <Switch
              ariaLabel="Toggle personal detail redaction reminder"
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
              <span>Delete Account &amp; Personal Data</span>
            </Button>
          )}

          <Link to="/lab">
            <Button variant="subtle" size="sm">
              <FlaskConical className="w-3.5 h-3.5" />
              <span>AI Intelligence Lab</span>
            </Button>
          </Link>
        </div>

        {!isDemoMode && deleteOpen && (
          <div className="p-4 rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#C43B4B]/25 space-y-3">
            <p className="text-xs font-semibold text-[#C43B4B] dark:text-[#FF8A98]">
              Permanent Account &amp; Data Deletion
            </p>
            <p className="text-xs leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
              This permanently removes your Resolve account, profile, saved cases, drafts,
              approvals, timeline entries, and notifications. Original evidence files remain only on
              your own device. Deleting your Resolve account cannot guarantee removal of content
              previously sent to an external AI processor.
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
                {deletingAccount ? 'Deleting...' : 'Confirm Permanent Deletion'}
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
    </div>
  );
};
