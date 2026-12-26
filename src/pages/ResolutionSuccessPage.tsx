import React from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Download, Plus } from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { getTranslations } from '@/src/i18n/translations';
import { cn, formatINR } from '@/src/lib/utils';

export const ResolutionSuccessPage: React.FC = () => {
  const { language, cases, draft, accessibility, isDemoMode, resolvedTheme } = useApp();
  const t = getTranslations(language);

  // Only show Resolution Success for cases actually marked Resolved
  const resolvedCases = cases.filter((c) => c.status === 'Resolved');
  const targetCase =
    resolvedCases.find((c) => c.id === draft.lastResolvedCaseId) || resolvedCases[0];

  const bloomSurface = resolvedTheme === 'dark' ? 'midnight' : 'light';

  if (!targetCase) {
    return (
      <div className="max-w-2xl mx-auto py-8 text-center space-y-4">
        <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-8 space-y-4">
          <div className="flex justify-center">
            <AuroraBloom
              state="idle"
              size={180}
              surface={bloomSurface}
              reducedMotion={accessibility.reducedMotion}
              ariaLabel="Aurora Bloom calm ambient state"
            />
          </div>
          <h1 className="text-xl font-bold text-[#171226] dark:text-white">
            No resolved case yet
          </h1>
          <p className="text-sm text-[#827992] dark:text-[#B4ABC7] max-w-md mx-auto">
            Once you confirm a dispute is resolved from your case timeline, your resolution summary
            and downloadable record will appear here.
          </p>
          <Link
            to="/app/cases"
            className={buttonVariants({ variant: 'primary', size: 'md' })}
          >
            <span>{t.nav.backToCases}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>
      </div>
    );
  }

  const handleDownloadSummary = () => {
    const content = [
      `Resolve — Case Resolution Summary (${isDemoMode ? 'Demo Mode' : 'User Record'})`,
      '--------------------------------------------------------',
      `Case Reference: ${targetCase.referenceCode}`,
      `Merchant / Entity: ${targetCase.merchant}`,
      `Category: ${targetCase.category}`,
      `Disputed Amount: ${formatINR(targetCase.disputedAmount)}`,
      `Status: ${targetCase.status}`,
      '',
      'Summary:',
      targetCase.summary,
      '',
      'Timeline:',
      ...targetCase.timeline.map((t) => `- [${t.date}] (${t.actor}) ${t.title}: ${t.detail}`),
      '',
      isDemoMode
        ? 'Note: Generated from sample demonstration data in Demo Mode.'
        : 'Note: User-tracked resolution summary. Independent bank settlement verification is not claimed.',
    ].join('\n');

    const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${targetCase.referenceCode}_summary.txt`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  return (
    <div className="max-w-2xl mx-auto py-4 sm:py-8">
      <div className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-7 sm:p-10 text-center shadow-[0_8px_36px_rgba(23,18,38,0.05)] space-y-6">
        <div className="flex justify-center">
          <AuroraBloom
            state="completed"
            size={218}
            surface={bloomSurface}
            reducedMotion={accessibility.reducedMotion}
            ariaLabel="Aurora Bloom completed checkmark confirmation"
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-semibold text-[#27866A] dark:text-[#5AD0AB]">
            {isDemoMode ? 'Resolution Confirmed · Demo Mode' : 'Resolution Confirmed by You'}
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
            {t.workflow.resolvedTitle}
          </h1>
          <p className="text-sm sm:text-[15px] text-[#827992] dark:text-[#B4ABC7] max-w-md mx-auto">
            {targetCase.merchant} ({targetCase.referenceCode}) is archived in your resolved case
            record with full documentation.
          </p>
        </div>

        {/* Clean Unboxed Summary Details */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 py-5 border-y border-[#201C36]/8 dark:border-[#C5B5FF]/12 text-left sm:text-center">
          <div>
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">Amount settled</p>
            <p className="mt-1 text-xl font-bold text-[#27866A] dark:text-[#5AD0AB] tabular-nums">
              {formatINR(targetCase.disputedAmount)}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">Reference ID</p>
            <p className="mt-1 text-base font-semibold font-mono-tabular text-[#171226] dark:text-white">
              {targetCase.referenceCode}
            </p>
          </div>
          <div>
            <p className="text-xs text-[#827992] dark:text-[#B4ABC7]">Evidence archived</p>
            <p className="mt-1 text-base font-semibold text-[#171226] dark:text-white tabular-nums">
              {targetCase.evidence.length}{' '}
              {targetCase.evidence.length === 1 ? 'file' : 'files'}
            </p>
          </div>
        </div>

        <p className="text-xs text-[#827992] dark:text-[#9D93B3]">
          {isDemoMode
            ? 'Demo Mode: Demonstrates the final resolution confirmation experience using sample data. No real bank refund was processed.'
            : 'Recorded from your manual confirmation. Resolve does not claim independent bank settlement verification.'}
        </p>

        <div className="pt-2 flex flex-col sm:flex-row items-center justify-center gap-3">
          <Button
            type="button"
            variant="secondary"
            size="md"
            onClick={handleDownloadSummary}
            className="w-full sm:w-auto"
          >
            <Download className="w-4 h-4" />
            <span>{t.workflow.downloadSummaryBtn}</span>
          </Button>

          <Link
            to="/app/cases"
            className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full sm:w-auto')}
          >
            <span>{t.nav.backToCases}</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

        <div>
          <Link
            to="/app"
            className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF] hover:underline"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{t.intake.startAnother}</span>
          </Link>
        </div>
      </div>
    </div>
  );
};
