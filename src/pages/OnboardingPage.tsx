import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, ArrowRight, FileCheck2, Mic, ShieldCheck } from 'lucide-react';
import { AccountMenu } from '@/src/components/AccountMenu';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { Button } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { getLanguageDefinition } from '@/src/i18n/languages';
import { getTranslations } from '@/src/i18n/translations';
import { cn } from '@/src/lib/utils';

export const OnboardingPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, setLanguage, accessibility, resolvedTheme, authUser, isDemoMode } = useApp();
  const t = getTranslations(language);
  const activeLangDef = getLanguageDefinition(language);
  const [step, setStep] = useState<1 | 2>(1);
  const isSignedIn = Boolean(authUser && !isDemoMode);

  return (
    <div className="min-h-dvh bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#F4F5F9] flex flex-col px-4 py-4 sm:px-6 sm:py-6">
      {/* Top Bar: Step 1 keeps a clean return link + progress; Step 2 uses one header lockup */}
      <header className="max-w-[780px] w-full mx-auto flex items-center justify-between h-14 gap-4">
        {step === 1 ? (
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 min-h-[44px] text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7] hover:text-[#171226] dark:hover:text-white transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{t.nav.backToHome}</span>
          </Link>
        ) : (
          <Link
            to="/"
            aria-label="Resolve — Life, simplified."
            className="inline-flex items-center min-h-[44px]"
          >
            <BrandLogo variant="compact" size="sm" showTagline />
          </Link>
        )}

        <div className="flex items-center gap-2.5 shrink-0">
          <div className="flex items-center gap-1.5" aria-hidden="true">
            <span
              className={cn(
                'h-1.5 rounded-full transition-all duration-200',
                step === 1
                  ? 'w-6 bg-[#6850C5] dark:bg-[#C5B5FF]'
                  : 'w-2 bg-[#6850C5]/35 dark:bg-[#C5B5FF]/35'
              )}
            />
            <span
              className={cn(
                'h-1.5 rounded-full transition-all duration-200',
                step === 2
                  ? 'w-6 bg-[#6850C5] dark:bg-[#C5B5FF]'
                  : 'w-2 bg-[#201C36]/15 dark:bg-[#C5B5FF]/20'
              )}
            />
          </div>
          <span className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7] tabular-nums whitespace-nowrap">
            {step === 1 ? t.onboarding.step1Of2 : t.onboarding.step2Of2}
          </span>
          {isSignedIn && (
            <AccountMenu
              variant="header"
              align="right"
              placement="bottom"
              testId="onboarding-account-menu"
            />
          )}
        </div>
      </header>

      <main className="flex-1 flex flex-col justify-center max-w-[780px] w-full mx-auto py-4 sm:py-6">
        <div className="bg-white dark:bg-[#201936] rounded-[20px] p-6 sm:p-8 border border-[#201C36]/8 dark:border-[#C5B5FF]/14 shadow-[0_8px_30px_rgba(23,18,38,0.05)]">
          {step === 1 ? (
            <div className="space-y-6">
              <div className="flex flex-col items-center text-center space-y-4">
                <BrandLogo variant="primary" orientation="stacked" size="md" />
                <div className="space-y-1.5">
                  <h1 className="text-2xl sm:text-[28px] font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
                    {t.onboarding.chooseLanguage}
                  </h1>
                  <p className="text-sm sm:text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7] max-w-lg mx-auto">
                    {t.onboarding.chooseLanguageSubtitle}
                  </p>
                </div>
              </div>

              <LanguageSelector
                value={language}
                onChange={setLanguage}
                variant="grid"
                showSearch
                testId="onboarding-language-selector"
              />

              {/* Live native-script greeting preview for the selected language */}
              <div className="rounded-2xl bg-[#F4F5F9] dark:bg-[#171226]/70 border border-[#201C36]/8 dark:border-[#C5B5FF]/12 px-4 py-3.5 text-sm text-[#201C36] dark:text-[#EAE4FA]">
                <p className="text-[11px] font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                  {activeLangDef.nativeName} · {activeLangDef.englishName}
                </p>
                <p lang={activeLangDef.htmlLang} className="mt-1 leading-relaxed">
                  “{activeLangDef.sampleGreeting}”
                </p>
              </div>

              <div className="pt-1 flex justify-end">
                <Button
                  type="button"
                  size="lg"
                  variant="primary"
                  onClick={() => setStep(2)}
                  className="w-full sm:w-auto sm:min-w-[180px]"
                >
                  <span>{t.onboarding.continueBtn}</span>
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
                  <span>{t.onboarding.backBtn}</span>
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
                      {t.onboarding.step2Title}
                    </h1>
                    <p className="text-sm sm:text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
                      {t.onboarding.step2Subtitle}
                    </p>
                  </div>
                </div>
              </div>

              <div className="divide-y divide-[#201C36]/8 dark:divide-[#C5B5FF]/12 border-y border-[#201C36]/8 dark:border-[#C5B5FF]/12">
                {t.onboarding.step2Cards.map((card, index) => {
                  const Icon = index === 0 ? Mic : index === 1 ? FileCheck2 : ShieldCheck;
                  return (
                    <div key={card.title} className="py-4 flex items-start gap-4">
                      <div
                        className={cn(
                          'w-10 h-10 rounded-xl flex items-center justify-center shrink-0',
                          index === 2
                            ? 'bg-[#E8F5F0] dark:bg-[#27866A]/22 text-[#27866A] dark:text-[#5AD0AB]'
                            : 'bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF]'
                        )}
                      >
                        <Icon className="w-5 h-5" aria-hidden="true" />
                      </div>
                      <div className="space-y-0.5">
                        <h2 className="text-[15px] font-semibold text-[#171226] dark:text-white">
                          {card.title}
                        </h2>
                        <p className="text-sm leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
                          {card.body}
                        </p>
                      </div>
                    </div>
                  );
                })}
              </div>

              <div className="pt-1 flex flex-col-reverse sm:flex-row items-stretch sm:items-center justify-end gap-3">
                <Button
                  type="button"
                  size="lg"
                  variant="secondary"
                  onClick={() => navigate('/app')}
                  className="w-full sm:w-auto"
                >
                  <span>{t.onboarding.openWorkspace}</span>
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
                  <span>{t.home.startVoiceBtn}</span>
                </Button>
              </div>
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
