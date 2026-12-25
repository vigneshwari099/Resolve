import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, Check, FileCheck2, Mic, ShieldCheck } from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { Button } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { COPY, LANGUAGE_OPTIONS } from '@/src/i18n/translations';
import { cn } from '@/src/lib/utils';

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, setLanguage, accessibility, resolvedTheme } = useApp();
  const copy = COPY[language];
  const [step, setStep] = useState<1 | 2>(1);

  return (
    <div className="min-h-dvh bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#F4F5F9] flex flex-col px-4 py-4 sm:px-6 sm:py-6">
      {/* Top Bar: Step 1 keeps a clean return link + progress (primary lockup is centered inside card); Step 2 uses one header lockup */}
      <header className="max-w-[720px] w-full mx-auto flex items-center justify-between h-14 gap-4">
        {step === 1 ? (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7] hover:text-[#171226] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Back to home</span>
          </Link>
        ) : (
          <Link to="/" aria-label="Resolve — Life, simplified." className="inline-flex items-center min-h-[44px]">
            <BrandLogo variant="compact" size="sm" showTagline />
          </Link>
        )}

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span
              className={cn(
                'h-1.5 rounded-full transition-all duration-200',
                step === 1 ? 'w-6 bg-[#6850C5] dark:bg-[#C5B5FF]' : 'w-2 bg-[#6850C5]/35 dark:bg-[#C5B5FF]/35'
              )}
            />
            <span
              className={cn(
                'h-1.5 rounded-full transition-all duration-200',
                step === 2 ? 'w-6 bg-[#6850C5] dark:bg-[#C5B5FF]' : 'w-2 bg-[#201C36]/15 dark:bg-[#C5B5FF]/20'
              )}
            />
          </div>
          <span className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7] tabular-nums whitespace-nowrap">
            Step {step} of 2
          </span>
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center max-w-[720px] w-full mx-auto py-4 sm:py-6">
        <div className="bg-white dark:bg-[#201936] rounded-[20px] p-6 sm:p-8 border border-[#201C36]/8 dark:border-[#C5B5FF]/14 shadow-[0_8px_30px_rgba(23,18,38,0.05)]">
          {step === 1 ? (
            <div className="space-y-7">
              <div className="flex flex-col items-center text-center space-y-5">
                <BrandLogo
                  variant="primary"
                  orientation="stacked"
                  size="md"
                />
                <div className="space-y-1.5">
                  <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
                    Choose your language
                  </h1>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7] max-w-md mx-auto">
                    Speak, read, and review your cases in the language you prefer. You can switch
                    anytime in Settings.
                  </p>
                </div>
              </div>

              <div
                role="radiogroup"
                aria-label="Select preferred language"
                className="grid grid-cols-1 sm:grid-cols-3 gap-3.5 items-stretch"
              >
                {LANGUAGE_OPTIONS.map((opt) => {
                  const selected = language === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setLanguage(opt.code)}
                      className={cn(
                        'text-left p-5 rounded-2xl border transition-all duration-150 cursor-pointer flex flex-col justify-between h-full min-h-[144px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6850C5] dark:focus-visible:outline-[#C5B5FF]',
                        selected
                          ? 'bg-[#ECE7FF]/50 dark:bg-[#6850C5]/22 border-[#6850C5] dark:border-[#C5B5FF] shadow-[0_4px_16px_rgba(104,80,197,0.12)]'
                          : 'bg-[#F4F5F9]/75 dark:bg-[#171226]/70 border-[#201C36]/8 dark:border-[#C5B5FF]/12 hover:border-[#6850C5]/45'
                      )}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xl font-bold leading-snug text-[#171226] dark:text-white">
                            {opt.nativeName}
                          </p>
                          <p className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7] mt-0.5">
                            {opt.englishName}
                          </p>
                        </div>
                        <span
                          className={cn(
                            'w-6 h-6 rounded-full flex items-center justify-center shrink-0 transition-colors mt-0.5',
                            selected
                              ? 'bg-[#6850C5] text-white'
                              : 'border border-[#201C36]/18 dark:border-[#C5B5FF]/25'
                          )}
                        >
                          {selected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                        </span>
                      </div>
                      <p
                        lang={opt.code}
                        className="mt-4 text-[13px] leading-[1.65] text-[#5C5470] dark:text-[#C8C0DA]"
                      >
                        {opt.sampleGreeting}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="pt-1 flex justify-end">
                <Button
                  type="button"
                  size="lg"
                  variant="primary"
                  onClick={() => setStep(2)}
                  className="w-full sm:w-auto sm:min-w-[180px]"
                >
                  <span>Continue</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
              </div>
            </div>
          ) : (
            <div className="space-y-7">
              <div className="space-y-5">
                <button
                  type="button"
                  onClick={() => setStep(1)}
                  className="inline-flex items-center gap-1.5 min-h-[36px] text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7] hover:text-[#171226] dark:hover:text-white transition-colors cursor-pointer"
                >
                  <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Change language</span>
                </button>

                <div className="flex flex-col sm:flex-row items-center gap-6 text-center sm:text-left">
                  <div className="shrink-0">
                    <AuroraBloom
                      state="idle"
                      size={144}
                      surface={resolvedTheme === 'dark' ? 'midnight' : 'light'}
                      reducedMotion={accessibility.reducedMotion}
                      ariaLabel="Resolve voice assistant visual"
                    />
                  </div>
                  <div className="space-y-2">
                    <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.02em] leading-[1.2] text-[#171226] dark:text-white">
                      Built for calm, transparent resolution.
                    </h1>
                    <p className="text-sm sm:text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
                      {copy.supportingText}
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12 border-y border-[#201C36]/8 dark:border-[#C5B5FF]/12">
                <div className="py-4 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0">
                    <Mic className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="text-[15px] font-semibold text-[#171226] dark:text-white">
                      Describe your issue by voice or text
                    </h2>
                    <p className="text-sm leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
                      Explain what happened naturally in English, Tamil, or Hindi and switch between
                      voice and writing anytime.
                    </p>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0">
                    <FileCheck2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="text-[15px] font-semibold text-[#171226] dark:text-white">
                      Review every draft before taking action
                    </h2>
                    <p className="text-sm leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
                      Edit dates, amounts, and complaint wording, then approve your draft before
                      copying or sharing it externally.
                    </p>
                  </div>
                </div>

                <div className="py-4 flex items-start gap-4">
                  <div className="w-10 h-10 rounded-xl bg-[#E8F5F0] dark:bg-[#27866A]/22 text-[#27866A] dark:text-[#5AD0AB] flex items-center justify-center shrink-0">
                    <ShieldCheck className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="space-y-0.5">
                    <h2 className="text-[15px] font-semibold text-[#171226] dark:text-white">
                      Stay in control of your evidence and information
                    </h2>
                    <p className="text-sm leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
                      Resolve does not store original receipts in cloud storage. When you request AI
                      assistance, files are transmitted temporarily only for processing with your
                      consent.
                    </p>
                  </div>
                </div>
              </div>

              <div className="pt-1 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  onClick={() => navigate('/app')}
                  className="w-full sm:w-auto"
                >
                  <span>Open Workspace</span>
                  <ArrowRight className="w-4 h-4" aria-hidden="true" />
                </Button>
                <Button
                  type="button"
                  size="lg"
                  variant="primary"
                  onClick={() => navigate('/app/voice')}
                  className="w-full sm:w-auto"
                >
                  <Mic className="w-4 h-4" aria-hidden="true" />
                  <span>Start with Voice</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
