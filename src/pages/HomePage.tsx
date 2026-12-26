import React, { useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Camera,
  CreditCard,
  FileWarning,
  Mic,
  Paperclip,
  ReceiptIndianRupee,
  RefreshCcw,
  Send,
} from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { getAccountUiTranslations, getTranslations } from '@/src/i18n/translations';
import { extractUserFirstName } from '@/src/lib/userDisplay';
import { cn, formatINR } from '@/src/lib/utils';
import {
  ALLOWED_EVIDENCE_MIME_TYPES,
  MAX_EVIDENCE_BYTES,
} from '@/src/services/firestoreRepository';
import type { GrievanceCase } from '@/src/data/syntheticDemoData';
import { isCaseArchived } from '@/src/lib/duplicateDetection';

export const HomePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    user,
    language,
    accessibility,
    resolvedTheme,
    draft,
    setDraft,
    addEvidenceFile,
    cases,
    isDemoMode,
    pausedIntakeSession,
  } = useApp();
  const t = getTranslations(language);
  const at = getAccountUiTranslations(language);
  const firstName = extractUserFirstName(user.displayName);
  const heroHeading = firstName
    ? at.helloUserTemplate.replace('{name}', firstName)
    : t.home.greeting;
  const heroSubtitle = firstName ? at.helpPrompt : t.home.greetingSub;

  const [inputValue, setInputValue] = useState(draft.issueText);
  const [attachmentError, setAttachmentError] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const recentCases = cases.filter((c) => !isCaseArchived(c)).slice(0, 2);

  const issueCards: {
    key: GrievanceCase['category'];
    title: string;
    subtitle: string;
    prompt: string;
    icon: React.FC<{ className?: string }>;
  }[] = [
    {
      key: 'Failed Payment',
      title: t.home.categories['Failed Payment'].label,
      subtitle: t.home.categories['Failed Payment'].description,
      prompt: 'My UPI payment of ₹4,250 was debited from my bank account, but the merchant marked the transaction as failed.',
      icon: CreditCard,
    },
    {
      key: 'Delayed Refund',
      title: t.home.categories['Delayed Refund'].label,
      subtitle: t.home.categories['Delayed Refund'].description,
      prompt: 'My flight booking refund of ₹14,850 has been pending for 23 days after airline cancellation.',
      icon: RefreshCcw,
    },
    {
      key: 'Incorrect Billing',
      title: t.home.categories['Incorrect Billing'].label,
      subtitle: t.home.categories['Incorrect Billing'].description,
      prompt: 'I was charged twice on my monthly broadband autopay even after receiving a cancellation confirmation.',
      icon: ReceiptIndianRupee,
    },
    {
      key: 'Consumer Dispute',
      title: t.home.categories['Consumer Dispute'].label,
      subtitle: t.home.categories['Consumer Dispute'].description,
      prompt: 'I received a defective appliance and the merchant is refusing a refund within the replacement window.',
      icon: FileWarning,
    },
  ];

  const handleSubmitText = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = inputValue.trim();
    if (cleaned) {
      setDraft((prev) => ({ ...prev, issueText: cleaned }));
    }
    navigate('/app/intake', {
      state: {
        initialText: cleaned || undefined,
        mode: 'text',
        freshStart: true,
        freshToken: Date.now(),
      },
    });
  };

  const handleLocalAttachment = (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setAttachmentError(null);
    let addedCount = 0;

    for (const file of Array.from(files)) {
      if (file.size === 0 || file.size > MAX_EVIDENCE_BYTES) {
        setAttachmentError(`${file.name}: ${t.home.fileTooLargeError}`);
        continue;
      }

      if (
        !ALLOWED_EVIDENCE_MIME_TYPES.includes(
          file.type as (typeof ALLOWED_EVIDENCE_MIME_TYPES)[number]
        )
      ) {
        setAttachmentError(`${file.name}: ${t.home.fileUnsupportedError}`);
        continue;
      }

      const isImage = file.type.startsWith('image/');
      addEvidenceFile({
        id: `ev-local-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        name: file.name,
        type: isImage ? 'image' : 'pdf',
        sizeLabel:
          file.size >= 1024 * 1024
            ? `${(file.size / (1024 * 1024)).toFixed(2)} MB`
            : `${Math.max(1, Math.round(file.size / 1024))} KB`,
        sizeBytes: file.size,
        mimeType: file.type,
        processingStatus: 'pending',
        extractionSource: 'none',
        cloudSynced: false,
        uploadedAt: 'Just now',
        extractedHint: isDemoMode
          ? 'Saved on this device · Ready for your demo case checklist.'
          : 'Saved on this device only · Review consent and details on Evidence page.',
        previewUrl: isImage ? URL.createObjectURL(file) : undefined,
        isSyntheticDemo: isDemoMode,
      });
      addedCount += 1;
    }

    if (addedCount > 0) {
      navigate('/app/evidence');
    }
  };

  const handleSelectCategory = (category: GrievanceCase['category'], demoPrompt: string) => {
    const userTyped = inputValue.trim();
    const nextIssueText = isDemoMode ? userTyped || demoPrompt : userTyped;
    setDraft((prev) => ({
      ...prev,
      category,
      issueText: nextIssueText || prev.issueText,
    }));
    if (nextIssueText && nextIssueText !== inputValue) {
      setInputValue(nextIssueText);
    }
    navigate('/app/intake', {
      state: {
        category,
        initialText: nextIssueText || undefined,
        mode: 'text',
        freshStart: true,
        freshToken: Date.now(),
      },
    });
  };

  return (
    <div className="space-y-8">
      {/* Resume Paused Grievance Intake Banner */}
      {pausedIntakeSession && (
        <section className="rounded-2xl bg-[#ECE7FF]/75 dark:bg-[#6850C5]/22 border border-[#6850C5]/30 px-5 py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[#171226] dark:text-white">
              {t.home.pausedIntakeTitle}
            </p>
            <p className="text-xs text-[#5C5470] dark:text-[#C5B5FF]">
              {pausedIntakeSession.record.category
                ? t.intake.categoryLabels[pausedIntakeSession.record.category]
                : t.intake.subtitle}
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            onClick={() => navigate('/app/intake', { state: { resumePaused: true } })}
            className="shrink-0"
          >
            <span>{t.home.pausedIntakeResume}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
        </section>
      )}
      {/* Hero & Aurora Bloom Centerpiece */}
      <section className="relative rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 sm:p-8 shadow-[0_4px_24px_rgba(23,18,38,0.04)] overflow-hidden">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-24 left-1/2 -translate-x-1/2 w-[520px] h-[280px] rounded-full opacity-50 dark:opacity-25 blur-3xl bg-radial from-[#C5B5FF]/45 via-[#F0B6DF]/18 to-transparent"
        />

        <div className="relative flex flex-col items-center text-center max-w-2xl mx-auto">
          <AuroraBloom
            state="idle"
            size={184}
            surface={resolvedTheme === 'dark' ? 'midnight' : 'light'}
            reducedMotion={accessibility.reducedMotion}
          />

          <h1
            data-testid="workspace-greeting-heading"
            className="mt-4 text-[1.75rem] sm:text-[2.1rem] font-bold tracking-[-0.025em] leading-[1.2] text-[#171226] dark:text-white"
          >
            {heroHeading}
          </h1>

          <p className="mt-2 text-sm sm:text-base text-[#5C5470] dark:text-[#B4ABC7] max-w-lg">
            {heroSubtitle}
          </p>

          <div className="mt-6">
            <Button
              type="button"
              size="lg"
              variant="primary"
              onClick={() => navigate('/app/voice')}
              className="rounded-full px-8"
            >
              <Mic className="w-4 h-4" />
              <span>{t.home.startVoiceBtn}</span>
            </Button>
          </div>

          {/* Multi-Modal Text + Attachment + Camera Bar */}
          <form
            onSubmit={handleSubmitText}
            className="mt-7 w-full rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#201C36]/10 dark:border-[#C5B5FF]/16 p-2 flex flex-col sm:flex-row items-stretch sm:items-center gap-2"
          >
            <input
              type="text"
              aria-label="Describe your consumer issue"
              placeholder={t.home.inputPlaceholder}
              value={inputValue}
              onChange={(e) => setInputValue(e.target.value)}
              className="flex-1 min-h-[46px] bg-transparent px-3 text-base sm:text-[15px] text-[#201C36] dark:text-[#F4F5F9] placeholder:text-[#827992] focus:outline-none"
            />

            <div className="flex items-center justify-between sm:justify-end gap-1.5 shrink-0">
              <div className="flex items-center gap-1">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".pdf,application/pdf,image/jpeg,image/png,image/webp"
                  multiple
                  className="hidden"
                  onChange={(e) => {
                    handleLocalAttachment(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  aria-label="Attach receipt or document"
                  title="Attach receipt or PDF"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#827992] hover:text-[#6850C5] dark:hover:text-[#C5B5FF] hover:bg-white dark:hover:bg-[#292045] transition-colors cursor-pointer"
                >
                  <Paperclip className="w-[18px] h-[18px]" />
                </button>

                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    handleLocalAttachment(e.target.files);
                    e.target.value = '';
                  }}
                />
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  aria-label="Capture receipt with camera"
                  title="Capture photo evidence"
                  className="min-h-[44px] min-w-[44px] rounded-xl flex items-center justify-center text-[#827992] hover:text-[#6850C5] dark:hover:text-[#C5B5FF] hover:bg-white dark:hover:bg-[#292045] transition-colors cursor-pointer"
                >
                  <Camera className="w-[18px] h-[18px]" />
                </button>
              </div>

              <Button type="submit" size="md" variant="midnight">
                <span>{t.home.startGuidedBtn}</span>
                <Send className="w-3.5 h-3.5" />
              </Button>
            </div>
          </form>

          {attachmentError && (
            <p role="alert" className="mt-3 text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
              {attachmentError}
            </p>
          )}

          {draft.evidenceFiles.length > 0 && (
            <p className="mt-3 text-xs text-[#827992] dark:text-[#9D93B3]">
              {draft.evidenceFiles.length} ·{' '}
              <Link
                to="/app/evidence"
                className="text-[#6850C5] dark:text-[#C5B5FF] font-medium hover:underline"
              >
                {t.home.uploadEvidenceBtn}
              </Link>
            </p>
          )}
        </div>
      </section>

      {/* Four Elegant Issue-Category Cards */}
      <section className="space-y-4">
        <div className="flex items-end justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
              {t.home.categoriesTitle}
            </h2>
            <p className="text-sm text-[#827992] dark:text-[#B4ABC7]">
              {t.home.greetingSub}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {issueCards.map((card) => {
            const Icon = card.icon;
            const isSelected = draft.category === card.key;
            return (
              <button
                key={card.key}
                type="button"
                aria-pressed={isSelected}
                onClick={() => handleSelectCategory(card.key, card.prompt)}
                className={`group text-left p-5 rounded-2xl border transition-all cursor-pointer flex items-start gap-4 h-full ${
                  isSelected
                    ? 'bg-[#ECE7FF]/55 dark:bg-[#6850C5]/22 border-[#6850C5] dark:border-[#C5B5FF]'
                    : 'bg-white dark:bg-[#201936] border-[#201C36]/8 dark:border-[#C5B5FF]/12 hover:border-[#6850C5]/45 dark:hover:border-[#C5B5FF]/40'
                }`}
              >
                <div className="w-11 h-11 rounded-xl bg-[#F4F5F9] dark:bg-[#292045] text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0 group-hover:bg-[#ECE7FF] dark:group-hover:bg-[#6850C5]/30 transition-colors">
                  <Icon className="w-5 h-5" aria-hidden="true" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-[15px] font-semibold text-[#201C36] dark:text-white">
                      {card.title}
                    </h3>
                    <ArrowRight className="w-4 h-4 text-[#827992] opacity-60 group-hover:opacity-100 group-hover:translate-x-0.5 transition-all shrink-0" aria-hidden="true" />
                  </div>
                  <p className="mt-1 text-sm text-[#827992] dark:text-[#B4ABC7] leading-snug">
                    {card.subtitle}
                  </p>
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* Recent Cases & Meaningful Next Actions */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
              {t.home.recentCasesTitle}
            </h2>
            <p className="text-xs sm:text-sm text-[#6C637E] dark:text-[#B4ABC7]">
              {isDemoMode ? t.nav.demoMode : t.cases.subtitle}
            </p>
          </div>
          <Link
            to="/app/cases"
            className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'shrink-0')}
          >
            <span>{t.home.viewAllCases}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Link>
        </div>

        {recentCases.length === 0 ? (
          <div className="rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#171226] dark:text-white">
                {t.home.noCasesTitle}
              </p>
              <p className="text-sm text-[#6C637E] dark:text-[#B4ABC7]">
                {t.home.noCasesDescription}
              </p>
            </div>
            <Link
              to="/app/intake"
              state={{ freshStart: true, freshToken: Date.now() }}
              className={cn(buttonVariants({ variant: 'primary', size: 'sm' }), 'shrink-0')}
            >
              {t.cases.newGrievance}
            </Link>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recentCases.map((item) => (
              <Link
                key={item.id}
                to={`/app/cases/${item.id}`}
                className="group rounded-2xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/12 hover:border-[#6850C5]/45 dark:hover:border-[#C5B5FF]/40 p-5 transition-all flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                      {item.status}
                    </span>
                    <span className="font-mono-tabular font-semibold text-[#201C36] dark:text-[#EAE4FA]">
                      {formatINR(item.disputedAmount)}
                    </span>
                  </div>
                  <h3 className="text-base font-semibold text-[#171226] dark:text-white group-hover:text-[#6850C5] dark:group-hover:text-[#C5B5FF] transition-colors">
                    {item.merchant}
                  </h3>
                  <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7] line-clamp-2">
                    {item.summary}
                  </p>
                </div>

                <div className="pt-3 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/10 flex items-center justify-between gap-2 text-xs">
                  <span className="text-[#6C637E] dark:text-[#9D93B3] truncate">
                    {item.nextDeadline}
                  </span>
                  <span className="inline-flex items-center gap-1 font-semibold text-[#6850C5] dark:text-[#C5B5FF] shrink-0">
                    <span>Open</span>
                    <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
                  </span>
                </div>
              </Link>
            ))}
          </div>
        )}
      </section>
    </div>
  );
};
