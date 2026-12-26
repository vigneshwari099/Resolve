import React, { useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  FileEdit,
  HelpCircle,
  Loader2,
  RotateCcw,
  ShieldCheck,
} from 'lucide-react';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import type { AppLanguage } from '@/src/i18n/languages';
import {
  getDuplicateTranslations,
  getTranslations,
  getUniqueWorkflowTranslations,
} from '@/src/i18n/translations';
import type {
  ClarificationIdentifierKey,
  IntakeDuplicateAssessment,
  PotentialDuplicateMatch,
} from '@/src/lib/duplicateDetection';
import { cn } from '@/src/lib/utils';
import { formatPaiseToInr } from '@/src/types/grievanceIntake';

export interface ClarificationDetailsPayload {
  transactionReference?: string;
  orderNumber?: string;
  affectedItem?: string;
  transactionDate?: string;
}

interface DuplicateGrievancePanelProps {
  assessment: IntakeDuplicateAssessment;
  language: AppLanguage;
  checking?: boolean;
  compact?: boolean;
  separateTransactionConfirmed?: boolean;
  onSeparateTransactionChange?: (confirmed: boolean) => void;
  onViewExistingCase: (caseId: string) => void;
  onFollowUpExistingCase?: (match: PotentialDuplicateMatch) => void;
  onApplyClarificationDetails?: (details: ClarificationDetailsPayload) => void;
  onStartNewGrievance?: () => void;
}

/**
 * Consumer-friendly case identification panel for Grievance Intake:
 * - EXACT_DUPLICATE ("Existing case found"): stops new case creation, displays
 *   existing case reference, merchant, amount, and current status, and routes
 *   directly to Continue Existing Case or Follow Up.
 * - CLARIFICATION_REQUIRED / POTENTIAL_DUPLICATE ("Clarification needed"):
 *   surfaces the resembling case with Continue / Follow Up actions AND targeted
 *   clarification inputs (UTR / payment ref, order number, affected item, date)
 *   so distinct purchases or multi-item orders proceed smoothly without false
 *   duplicate blocking.
 */
export const DuplicateGrievancePanel: React.FC<DuplicateGrievancePanelProps> = ({
  assessment,
  language,
  checking = false,
  compact = false,
  separateTransactionConfirmed = false,
  onSeparateTransactionChange,
  onViewExistingCase,
  onFollowUpExistingCase,
  onApplyClarificationDetails,
  onStartNewGrievance,
}) => {
  const dt = getDuplicateTranslations(language);
  const uw = getUniqueWorkflowTranslations(language);
  const t = getTranslations(language);

  const [clarifyRef, setClarifyRef] = useState('');
  const [clarifyOrder, setClarifyOrder] = useState('');
  const [clarifyItem, setClarifyItem] = useState('');
  const [clarifyDate, setClarifyDate] = useState('');

  if (checking && assessment.classification === 'UNIQUE') {
    return (
      <div
        role="status"
        data-testid="duplicate-check-loading"
        className="rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 px-4 py-3 flex items-center gap-2.5 text-xs text-[#6C637E] dark:text-[#B4ABC7]"
      >
        <Loader2 className="w-3.5 h-3.5 animate-spin text-[#6850C5] dark:text-[#C5B5FF] shrink-0" aria-hidden="true" />
        <span>{dt.checkingLabel}</span>
      </div>
    );
  }

  if (assessment.classification === 'UNIQUE' || assessment.matches.length === 0) {
    return null;
  }

  const isExact = assessment.classification === 'EXACT_DUPLICATE';
  const visibleMatches = isExact && assessment.exactMatch
    ? [assessment.exactMatch]
    : assessment.matches.slice(0, 3);
  const primaryMatch = visibleMatches[0];

  const missingKeys: ClarificationIdentifierKey[] =
    assessment.missingDistinguishingIdentifiers &&
    assessment.missingDistinguishingIdentifiers.length > 0
      ? assessment.missingDistinguishingIdentifiers
      : ['transactionReference', 'orderNumber', 'affectedItem', 'transactionDate'];

  const handleSubmitClarification = (e: React.FormEvent) => {
    e.preventDefault();
    if (!onApplyClarificationDetails) return;
    const payload: ClarificationDetailsPayload = {
      transactionReference: clarifyRef.trim() || undefined,
      orderNumber: clarifyOrder.trim() || undefined,
      affectedItem: clarifyItem.trim() || undefined,
      transactionDate: clarifyDate.trim() || undefined,
    };
    if (
      !payload.transactionReference &&
      !payload.orderNumber &&
      !payload.affectedItem &&
      !payload.transactionDate
    ) {
      return;
    }
    onApplyClarificationDetails(payload);
    setClarifyRef('');
    setClarifyOrder('');
    setClarifyItem('');
    setClarifyDate('');
  };

  const renderMatchCard = (match: PotentialDuplicateMatch) => (
    <div
      key={match.caseId}
      className="rounded-xl bg-white dark:bg-[#201936] border border-[#201C36]/10 dark:border-[#C5B5FF]/16 p-3.5 space-y-3"
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="min-w-0 space-y-0.5">
          <p className="text-xs font-mono-tabular font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
            {match.referenceCode}
          </p>
          <p className="text-sm font-semibold text-[#171226] dark:text-white truncate">
            {match.merchant}
          </p>
        </div>
        <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#4B369E] dark:text-[#E5DEF5]">
          {match.status}
        </span>
      </div>

      <dl className="grid grid-cols-2 sm:grid-cols-3 gap-x-4 gap-y-2 text-xs">
        <div>
          <dt className="text-[#827992] dark:text-[#9D93B3]">{dt.fieldAmount}</dt>
          <dd className="font-mono-tabular font-semibold text-[#171226] dark:text-white">
            {match.amountPaise > 0 ? formatPaiseToInr(match.amountPaise) : dt.notRecorded}
          </dd>
        </div>
        <div>
          <dt className="text-[#827992] dark:text-[#9D93B3]">{dt.fieldStatus}</dt>
          <dd className="font-medium text-[#171226] dark:text-white">{match.status}</dd>
        </div>
        <div>
          <dt className="text-[#827992] dark:text-[#9D93B3]">{dt.fieldDate}</dt>
          <dd className="font-medium text-[#171226] dark:text-white">
            {match.transactionDate || match.createdAt || dt.notRecorded}
          </dd>
        </div>
        {match.transactionReference && (
          <div className="col-span-2 sm:col-span-2">
            <dt className="text-[#827992] dark:text-[#9D93B3]">{dt.fieldTransactionId}</dt>
            <dd className="font-mono-tabular font-medium text-[#171226] dark:text-white break-all">
              {match.transactionReference}
            </dd>
          </div>
        )}
        <div>
          <dt className="text-[#827992] dark:text-[#9D93B3]">
            {t.intake.categoryLabels[match.category] ? 'Category' : dt.fieldReference}
          </dt>
          <dd className="font-medium text-[#171226] dark:text-white">
            {t.intake.categoryLabels[match.category] || match.category}
          </dd>
        </div>
      </dl>

      <div className="flex flex-wrap items-center gap-2 pt-1">
        <Button
          type="button"
          size="sm"
          variant="primary"
          data-testid={`continue-existing-case-${match.caseId}`}
          onClick={() => onViewExistingCase(match.caseId)}
        >
          <span>{uw.continueExistingCase}</span>
          <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
        </Button>

        {onFollowUpExistingCase && (
          <Button
            type="button"
            size="sm"
            variant="secondary"
            data-testid={`followup-existing-case-${match.caseId}`}
            onClick={() => onFollowUpExistingCase(match)}
          >
            <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{uw.followUpCase}</span>
          </Button>
        )}
      </div>
    </div>
  );

  // Compact banner shown early during conversational intake
  if (compact) {
    return (
      <div
        role={isExact ? 'alert' : 'status'}
        data-testid={isExact ? 'intake-state-existing-case-banner' : 'intake-state-clarification-banner'}
        className={cn(
          'rounded-2xl border p-4 space-y-3',
          isExact
            ? 'bg-[#ECE7FF]/75 dark:bg-[#6850C5]/20 border-[#6850C5]/35'
            : 'bg-[#FFF9ED] dark:bg-[#2B2218] border-[#B46917]/30'
        )}
      >
        <div className="flex items-start gap-2.5">
          {isExact ? (
            <ShieldCheck className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF] shrink-0 mt-0.5" aria-hidden="true" />
          ) : (
            <HelpCircle className="w-4 h-4 text-[#B46917] dark:text-[#F4B860] shrink-0 mt-0.5" aria-hidden="true" />
          )}
          <div className="min-w-0 flex-1 space-y-1">
            <p
              className={cn(
                'text-xs font-semibold',
                isExact
                  ? 'text-[#4B369E] dark:text-[#E5DEF5]'
                  : 'text-[#8F500D] dark:text-[#F4B860]'
              )}
            >
              {isExact ? uw.existingCaseFoundBadge : uw.clarificationBadge} · {primaryMatch.referenceCode}
            </p>
            <p className="text-xs text-[#201C36] dark:text-[#E5DEF5] leading-relaxed">
              {isExact ? uw.existingCaseFoundSubtitle : uw.clarificationBody}
            </p>
            <p className="text-xs font-medium text-[#5C5470] dark:text-[#C5B5FF]">
              {primaryMatch.merchant} ·{' '}
              {primaryMatch.amountPaise > 0 ? formatPaiseToInr(primaryMatch.amountPaise) : dt.notRecorded}{' '}
              · {primaryMatch.status}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 pl-6">
          <Button
            type="button"
            size="sm"
            variant="primary"
            onClick={() => onViewExistingCase(primaryMatch.caseId)}
          >
            <span>{uw.continueExistingCase}</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </Button>
          {onFollowUpExistingCase && (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              onClick={() => onFollowUpExistingCase(primaryMatch)}
            >
              <FileEdit className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{uw.followUpCase}</span>
            </Button>
          )}
        </div>
      </div>
    );
  }

  // Full state panel (Review / Existing Case Found / Clarification Required)
  return (
    <div
      role={isExact ? 'alert' : 'region'}
      aria-label={isExact ? uw.existingCaseFoundTitle : uw.clarificationTitle}
      data-testid={
        isExact ? 'intake-state-existing-case' : 'intake-state-clarification-required'
      }
      className={cn(
        'rounded-2xl border p-5 space-y-4',
        isExact
          ? 'bg-[#ECE7FF]/65 dark:bg-[#6850C5]/18 border-[#6850C5]/35'
          : 'bg-[#FFF9ED] dark:bg-[#2B2218] border-[#B46917]/30'
      )}
    >
      <div className="flex items-start gap-3">
        <div
          className={cn(
            'w-9 h-9 rounded-xl flex items-center justify-center shrink-0',
            isExact
              ? 'bg-[#6850C5]/15 text-[#6850C5] dark:text-[#C5B5FF]'
              : 'bg-[#B46917]/15 text-[#B46917] dark:text-[#F4B860]'
          )}
        >
          {isExact ? (
            <ShieldCheck className="w-5 h-5" aria-hidden="true" />
          ) : (
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          )}
        </div>
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={cn(
                'text-xs font-semibold',
                isExact
                  ? 'text-[#4B369E] dark:text-[#C5B5FF]'
                  : 'text-[#8F500D] dark:text-[#F4B860]'
              )}
            >
              {isExact ? uw.existingCaseFoundBadge : uw.clarificationBadge}
            </span>
          </div>
          <h3 className="text-sm sm:text-base font-semibold text-[#171226] dark:text-white">
            {isExact ? uw.existingCaseFoundTitle : uw.clarificationTitle}
          </h3>
          <p className="text-xs sm:text-sm text-[#5C5470] dark:text-[#D5CCE8] leading-relaxed">
            {isExact ? uw.existingCaseFoundSubtitle : uw.clarificationBody}
          </p>
        </div>
      </div>

      <div className="space-y-2.5">{visibleMatches.map(renderMatchCard)}</div>

      {isExact ? (
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <p className="text-xs text-[#4B369E] dark:text-[#D5CCE8]">
            {uw.sameCasePreservedNote}
          </p>
          {onStartNewGrievance && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              onClick={onStartNewGrievance}
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{uw.startNewGrievance}</span>
            </Button>
          )}
        </div>
      ) : (
        <div className="pt-3 border-t border-[#B46917]/20 space-y-4">
          {onApplyClarificationDetails && (
            <form onSubmit={handleSubmitClarification} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {missingKeys.includes('transactionReference') && (
                  <div className="space-y-1">
                    <label
                      htmlFor="clarify-tx-ref"
                      className="block text-xs font-medium text-[#201C36] dark:text-[#E5DEF5]"
                    >
                      {uw.clarificationReferenceLabel}
                    </label>
                    <Input
                      id="clarify-tx-ref"
                      value={clarifyRef}
                      onChange={(e) => setClarifyRef(e.target.value)}
                      placeholder={uw.clarificationReferencePlaceholder}
                    />
                  </div>
                )}
                {missingKeys.includes('orderNumber') && (
                  <div className="space-y-1">
                    <label
                      htmlFor="clarify-order-num"
                      className="block text-xs font-medium text-[#201C36] dark:text-[#E5DEF5]"
                    >
                      {uw.clarificationOrderLabel}
                    </label>
                    <Input
                      id="clarify-order-num"
                      value={clarifyOrder}
                      onChange={(e) => setClarifyOrder(e.target.value)}
                      placeholder={uw.clarificationOrderPlaceholder}
                    />
                  </div>
                )}
                {missingKeys.includes('affectedItem') && (
                  <div className="space-y-1">
                    <label
                      htmlFor="clarify-affected-item"
                      className="block text-xs font-medium text-[#201C36] dark:text-[#E5DEF5]"
                    >
                      {uw.clarificationItemLabel}
                    </label>
                    <Input
                      id="clarify-affected-item"
                      value={clarifyItem}
                      onChange={(e) => setClarifyItem(e.target.value)}
                      placeholder={uw.clarificationItemPlaceholder}
                    />
                  </div>
                )}
                {missingKeys.includes('transactionDate') && (
                  <div className="space-y-1">
                    <label
                      htmlFor="clarify-tx-date"
                      className="block text-xs font-medium text-[#201C36] dark:text-[#E5DEF5]"
                    >
                      {uw.clarificationDateLabel}
                    </label>
                    <Input
                      id="clarify-tx-date"
                      value={clarifyDate}
                      onChange={(e) => setClarifyDate(e.target.value)}
                      placeholder={uw.clarificationDatePlaceholder}
                    />
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="submit"
                  size="sm"
                  variant="secondary"
                  disabled={
                    !clarifyRef.trim() &&
                    !clarifyOrder.trim() &&
                    !clarifyItem.trim() &&
                    !clarifyDate.trim()
                  }
                >
                  {uw.clarificationUpdateRecheck}
                </Button>
              </div>
            </form>
          )}

          {onSeparateTransactionChange && (
            <div className="pt-2 border-t border-[#B46917]/15 space-y-1.5">
              <label className="flex items-start gap-2.5 cursor-pointer select-none">
                <input
                  type="checkbox"
                  data-testid="separate-transaction-confirm-checkbox"
                  checked={separateTransactionConfirmed}
                  onChange={(e) => onSeparateTransactionChange(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#B46917] accent-[#6850C5] cursor-pointer shrink-0"
                />
                <span className="text-xs sm:text-sm font-medium text-[#171226] dark:text-white leading-snug">
                  {uw.clarificationNoRefConfirm}
                </span>
              </label>
              <p className="text-xs text-[#6C637E] dark:text-[#B4ABC7] pl-6">
                {dt.separateTransactionHint}
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
};
