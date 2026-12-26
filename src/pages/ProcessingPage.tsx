import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, CheckCircle2, Circle, Info, Loader2 } from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { getTranslations } from '@/src/i18n/translations';
import { sarvamClient, type SarvamWorkflowStage } from '@/src/services/sarvam';
import { cn } from '@/src/lib/utils';

export const ProcessingPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, accessibility, draft, isDemoMode, resolvedTheme } = useApp();
  const t = getTranslations(language);
  const [stages, setStages] = useState<SarvamWorkflowStage[]>(() =>
    sarvamClient.getWorkflowStages()
  );
  const [activeIndex, setActiveIndex] = useState(0);
  const [stagesComplete, setStagesComplete] = useState(false);

  useEffect(() => {
    setStages((prev) =>
      prev.map((s, idx) => ({
        ...s,
        status: idx < activeIndex ? 'complete' : idx === activeIndex ? 'active' : 'pending',
      }))
    );

    if (activeIndex >= stages.length) {
      setStagesComplete(true);
      return;
    }

    const timer = window.setTimeout(() => {
      setActiveIndex((prev) => prev + 1);
    }, accessibility.reducedMotion ? 500 : 1000);

    return () => window.clearTimeout(timer);
  }, [activeIndex, stages.length, accessibility.reducedMotion]);

  const handleRestartStages = () => {
    setStagesComplete(false);
    setActiveIndex(0);
  };

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      {/* Focused Centerpiece */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 p-6 sm:p-10 text-center space-y-5 shadow-[0_6px_28px_rgba(23,18,38,0.05)]">
        <div className="flex justify-center">
          <AuroraBloom
            state={stagesComplete ? 'completed' : 'processing'}
            size={212}
            surface={resolvedTheme === 'dark' ? 'midnight' : 'light'}
            reducedMotion={accessibility.reducedMotion}
          />
        </div>

        <div className="space-y-2">
          <p className="text-xs font-medium text-[#6850C5] dark:text-[#C5B5FF]">
            {isDemoMode ? 'Demo Mode · ' : ''}
            {draft.category} · {draft.evidenceFiles.length} file
            {draft.evidenceFiles.length === 1 ? '' : 's'} attached
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
            {stagesComplete ? t.workflow.processingDoneTitle : t.workflow.processingTitle}
          </h1>
          <p className="text-sm text-[#827992] dark:text-[#B4ABC7] max-w-lg mx-auto">
            {stagesComplete
              ? 'Review your case details, check any helpful missing items, and refine your complaint letter next.'
              : 'We are stepping through the details you shared so everything is clear and structured before you review your draft.'}
          </p>
        </div>

        <div className="inline-flex items-start gap-2.5 text-left px-4 py-3 rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] text-xs text-[#827992] dark:text-[#B4ABC7] max-w-xl mx-auto">
          <Info className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF] shrink-0 mt-0.5" />
          <span>
            {isDemoMode ? (
              <>
                <strong className="text-[#201C36] dark:text-white">Demo Mode:</strong> Showing a
                sample walkthrough of how Resolve prepares your case summary.
              </>
            ) : (
              <>
                <strong className="text-[#201C36] dark:text-white">Guided preparation:</strong>{' '}
                Your case summary is built from the details and file checklist you provided. You
                review and approve every word before anything is finalized.
              </>
            )}
          </span>
        </div>
      </section>

      {/* Workflow Stages */}
      <section className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12">
        {stages.map((stage, idx) => {
          const isComplete = stage.status === 'complete';
          const isActive = stage.status === 'active';
          return (
            <div key={stage.id} className="p-5 flex items-start gap-4">
              <div className="mt-0.5 shrink-0">
                {isComplete ? (
                  <CheckCircle2 className="w-5 h-5 text-[#27866A]" />
                ) : isActive ? (
                  <Loader2
                    className={cn(
                      'w-5 h-5 text-[#6850C5] dark:text-[#C5B5FF]',
                      !accessibility.reducedMotion && 'animate-spin'
                    )}
                  />
                ) : (
                  <Circle className="w-5 h-5 text-[#827992]/40" />
                )}
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <h2 className="text-[15px] font-semibold text-[#201C36] dark:text-white">
                    0{idx + 1}. {stage.title}
                  </h2>
                  <span className="text-xs text-[#827992] dark:text-[#9D93B3]">
                    {stage.engine}
                  </span>
                </div>
                <p className="text-sm text-[#827992] dark:text-[#B4ABC7] leading-relaxed">
                  {stage.description}
                </p>
              </div>
            </div>
          );
        })}
      </section>

      {/* Actions */}
      <div className="flex flex-col-reverse sm:flex-row items-center justify-between gap-3">
        <div className="flex flex-col sm:flex-row items-center gap-3 w-full sm:w-auto">
          <Link
            to="/app/evidence"
            className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full sm:w-auto')}
          >
            {t.nav.backToEvidence}
          </Link>
          {stagesComplete && (
            <Button
              type="button"
              variant="ghost"
              size="md"
              onClick={handleRestartStages}
              className="w-full sm:w-auto"
            >
              Replay Steps
            </Button>
          )}
        </div>

        <Button
          type="button"
          variant="primary"
          size="lg"
          onClick={() => navigate('/app/investigation')}
          className="w-full sm:w-auto"
        >
          <span>{t.workflow.viewSummaryBtn}</span>
          <ArrowRight className="w-4 h-4" />
        </Button>
      </div>
    </div>
  );
};
