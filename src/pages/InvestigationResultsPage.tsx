import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileSearch,
  FileText,
  Paperclip,
} from 'lucide-react';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { SYNTHETIC_INVESTIGATION } from '@/src/data/syntheticDemoData';
import { getTranslations } from '@/src/i18n/translations';
import { cn, formatINR } from '@/src/lib/utils';

const LIVE_MISSING_CHECKLIST = [
  {
    id: 'live-mi-1',
    label: 'Transaction ID, UTR, or order number',
    whyNeeded: 'Helps the merchant or bank locate your payment immediately.',
    provided: false,
  },
  {
    id: 'live-mi-2',
    label: 'Merchant or bank support reply (if any)',
    whyNeeded: 'Shows you already attempted to resolve the issue directly.',
    provided: false,
  },
  {
    id: 'live-mi-3',
    label: 'Recent bank or card statement screenshot',
    whyNeeded: 'Confirms the charge and shows no refund has been credited yet.',
    provided: false,
  },
];

const LIVE_RESOLUTION_STEPS = [
  {
    step: '01',
    title: 'Finalize your complaint letter',
    detail: 'Review dates, amounts, and recipient details before approving your draft.',
  },
  {
    step: '02',
    title: 'Send directly with your original receipts',
    detail: 'Copy or download your approved letter and attach the original files from your device.',
  },
  {
    step: '03',
    title: 'Track replies and follow-up dates',
    detail: 'Record when you send the complaint and log merchant or bank responses in My Cases.',
  },
];

export const InvestigationResultsPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, isDemoMode, draft } = useApp();
  const t = getTranslations(language);

  const [missingItems, setMissingItems] = useState(() =>
    isDemoMode ? SYNTHETIC_INVESTIGATION.missingInfo : LIVE_MISSING_CHECKLIST
  );

  const toggleMissingItem = (id: string) => {
    setMissingItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, provided: !item.provided } : item))
    );
  };

  const displayCategory = isDemoMode ? SYNTHETIC_INVESTIGATION.category : draft.category;
  const displayTitle = isDemoMode
    ? SYNTHETIC_INVESTIGATION.caseTitle
    : draft.complaintSubject.trim() || `${draft.category} — Case Summary`;
  const displayAmount = isDemoMode
    ? SYNTHETIC_INVESTIGATION.disputedAmount
    : draft.disputedAmount;
  const recommendedSteps = isDemoMode
    ? SYNTHETIC_INVESTIGATION.recommendedActions
    : LIVE_RESOLUTION_STEPS;

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="space-y-2">
        <Link
          to="/app/evidence"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-[#827992] hover:text-[#201C36] dark:hover:text-white"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{t.nav.backToEvidence}</span>
        </Link>

        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div className="space-y-1">
            <p className="text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF]">
              {isDemoMode
                ? `${t.nav.demoMode} · ${t.intake.categoryLabels[displayCategory]}`
                : `${t.workflow.investigationTitle} · ${t.intake.categoryLabels[displayCategory]}`}
            </p>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
              {displayTitle}
            </h1>
          </div>

          <div className="sm:text-right shrink-0">
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">{t.cases.disputedAmount}</p>
            <p className="text-2xl font-bold text-[#171226] dark:text-white tabular-nums">
              {displayAmount > 0 ? formatINR(displayAmount) : '—'}
            </p>
          </div>
        </div>
      </div>

      {/* Executive Summary — Strictly Honest Demo vs Live Separation */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-3">
        <div className="flex items-center gap-2 text-xs font-medium text-[#27866A]">
          <FileSearch className="w-4 h-4 shrink-0" />
          <span>
            {isDemoMode
              ? 'Sample investigation summary · Based on sample demo receipts'
              : 'Details reported by you · Ready for complaint drafting'}
          </span>
        </div>

        {isDemoMode ? (
          <>
            <p className="text-[15px] leading-relaxed text-[#201C36] dark:text-[#E5DEF5]">
              {SYNTHETIC_INVESTIGATION.summary}
            </p>
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
              Target authority: {SYNTHETIC_INVESTIGATION.authority}
            </p>
          </>
        ) : (
          <>
            <p className="text-[15px] leading-relaxed text-[#201C36] dark:text-[#E5DEF5]">
              {draft.issueText.trim() ||
                'No issue summary has been written yet. You can add or edit your description on the Evidence page or directly inside the complaint draft.'}
            </p>
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
              Source: Entered directly by you · Automated document extraction has not run on
              attached files yet.
            </p>
          </>
        )}
      </section>

      {/* Evidence Findings (Demo Mode) OR Attached Files Checklist (Live Mode) */}
      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold text-[#171226] dark:text-white">
            {isDemoMode
              ? 'Evidence Findings & Source References'
              : 'Your Attached Evidence Checklist'}
          </h2>
          <p className="text-sm text-[#827992] dark:text-[#B4ABC7]">
            {isDemoMode
              ? 'Every sample finding below is paired with its source reference so you can verify facts before drafting.'
              : 'Files you attached on this device are listed below for reference when preparing your complaint.'}
          </p>
        </div>

        {isDemoMode ? (
          <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
            {SYNTHETIC_INVESTIGATION.findings.map((finding) => (
              <div key={finding.id} className="p-5 sm:p-6 space-y-2">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h3 className="text-[15px] font-semibold text-[#201C36] dark:text-white">
                    {finding.title}
                  </h3>
                  <span className="text-xs font-medium text-[#27866A]">
                    {finding.confidenceLabel}
                  </span>
                </div>
                <p className="text-sm leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
                  {finding.detail}
                </p>
                <p className="pt-1 text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 shrink-0" />
                  <span>Source: {finding.sourceRef}</span>
                </p>
              </div>
            ))}
          </div>
        ) : draft.evidenceFiles.length === 0 ? (
          <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1">
              <p className="text-sm font-semibold text-[#201C36] dark:text-white">
                No files attached yet
              </p>
              <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">
                You can continue drafting without files, or add receipts and screenshots first.
              </p>
            </div>
            <Link
              to="/app/evidence"
              className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'shrink-0')}
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Add Evidence</span>
            </Link>
          </div>
        ) : (
          <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
            {draft.evidenceFiles.map((file) => (
              <div key={file.id} className="p-5 flex items-start gap-3.5">
                <div className="w-10 h-10 rounded-xl bg-[#F4F5F9] dark:bg-[#292045] text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0">
                  <FileText className="w-5 h-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <p className="text-sm font-semibold text-[#201C36] dark:text-white truncate">
                      {file.name}
                    </p>
                    <span className="text-xs text-[#827992] dark:text-[#B4ABC7] tabular-nums">
                      {file.sizeLabel} · On this device
                    </span>
                  </div>
                  <p className="text-xs text-[#827992] dark:text-[#B4ABC7] leading-relaxed">
                    {file.extractedHint}
                  </p>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Missing Information & Recommended Actions Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-stretch">
        {/* Missing Info Interactive Checklist */}
        <section className="h-full rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4 flex flex-col justify-between">
          <div className="space-y-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-base font-semibold text-[#171226] dark:text-white">
                  Helpful Missing Information
                </h2>
                <p className="text-xs text-[#827992] dark:text-[#B4ABC7] mt-0.5">
                  Optional items that help speed up resolution — tap to check off.
                </p>
              </div>
              <AlertCircle className="w-4 h-4 text-[#B46917] shrink-0 mt-1" />
            </div>

            <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
              {missingItems.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  aria-pressed={item.provided}
                  onClick={() => toggleMissingItem(item.id)}
                  className="w-full py-3.5 text-left flex items-start gap-3 cursor-pointer group min-h-[44px]"
                >
                  <CheckCircle2
                    className={`w-5 h-5 shrink-0 mt-0.5 transition-colors ${
                      item.provided
                        ? 'text-[#27866A]'
                        : 'text-[#827992]/40 group-hover:text-[#6850C5]'
                    }`}
                  />
                  <div className="space-y-0.5">
                    <p
                      className={`text-sm font-medium ${
                        item.provided
                          ? 'text-[#827992] line-through'
                          : 'text-[#201C36] dark:text-white'
                      }`}
                    >
                      {item.label}
                    </p>
                    <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">{item.whyNeeded}</p>
                  </div>
                </button>
              ))}
            </div>
          </div>

          <div className="pt-2">
            <Link
              to="/app/evidence"
              className={cn(buttonVariants({ variant: 'secondary', size: 'sm' }), 'w-full')}
            >
              <Paperclip className="w-3.5 h-3.5" />
              <span>Attach Additional Document</span>
            </Link>
          </div>
        </section>

        {/* Recommended Actions */}
        <section className="h-full rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 space-y-4">
          <div>
            <h2 className="text-base font-semibold text-[#171226] dark:text-white">
              Recommended Resolution Path
            </h2>
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7] mt-0.5">
              {isDemoMode
                ? 'Sample escalation ladder for Indian airline refund disputes.'
                : 'Clear next steps to finalize, send, and track your complaint.'}
            </p>
          </div>

          <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
            {recommendedSteps.map((action) => (
              <div key={action.step} className="py-3.5 flex items-start gap-3.5">
                <span className="font-mono-tabular text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF] pt-0.5">
                  {action.step}
                </span>
                <div className="space-y-0.5">
                  <p className="text-sm font-semibold text-[#201C36] dark:text-white">
                    {action.title}
                  </p>
                  <p className="text-xs leading-relaxed text-[#827992] dark:text-[#B4ABC7]">
                    {action.detail}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      {/* Primary Action Footer */}
      <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3 pt-2">
        <Link
          to="/app"
          className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full sm:w-auto')}
        >
          Save for Later
        </Link>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => navigate('/app/review')}
          className="w-full sm:w-auto"
        >
          <span>{t.workflow.reviewApproveTitle}</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};
