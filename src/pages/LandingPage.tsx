import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  CheckCircle2,
  FileCheck2,
  FileSearch,
  FileText,
  Globe,
  Loader2,
  Menu,
  Mic,
  ShieldCheck,
  Square,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { AccountMenu } from '@/src/components/AccountMenu';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { Button, buttonVariants } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { formatNativeLanguageList, type AppLanguage } from '@/src/i18n/languages';
import {
  COPY,
  LANGUAGE_OPTIONS,
  getAccountUiTranslations,
  getTranslations,
} from '@/src/i18n/translations';
import { cn } from '@/src/lib/utils';

const STEP_ICONS = [Mic, FileSearch, FileCheck2] as const;
const STEP_NUMBERS = ['01', '02', '03'] as const;

type SampleAudioState = 'idle' | 'loading' | 'playing' | 'unavailable';

function scriptFontClass(code: AppLanguage): string {
  return `font-script-${code}`;
}

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    language,
    setLanguage,
    accessibility,
    resolvedTheme,
    authUser,
    authLoading,
    isDemoMode,
    enterDemoMode,
    exitDemoMode,
    signOutUser,
  } = useApp();
  const copy = COPY[language];
  const t = getTranslations(language);
  const at = getAccountUiTranslations(language);

  const isSignedIn = !authLoading && (Boolean(authUser) || isDemoMode);
  const workspacePath = authUser && !authUser.emailVerified && !isDemoMode ? '/verify-email' : '/app';

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Interactive language preview state — defaults to English and remains strictly
  // independent from the global application language preference.
  const [previewLanguage, setPreviewLanguage] = useState<AppLanguage>('en');
  const [audioState, setAudioState] = useState<SampleAudioState>('idle');
  const [audioNotice, setAudioNotice] = useState<string | null>(null);
  const audioSessionRef = useRef(0);

  const nativeLanguageList = useMemo(() => formatNativeLanguageList(), []);

  const previewOption = useMemo(
    () => LANGUAGE_OPTIONS.find((opt) => opt.code === previewLanguage) ?? LANGUAGE_OPTIONS[0],
    [previewLanguage]
  );

  const stopSampleAudio = () => {
    audioSessionRef.current += 1;
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setAudioState('idle');
    setAudioNotice(null);
  };

  useEffect(() => {
    return () => {
      audioSessionRef.current += 1;
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleOpenDemo = () => {
    if (authUser) {
      navigate(workspacePath);
      return;
    }
    enterDemoMode();
    navigate('/app');
  };

  const handleMobileSignOut = async () => {
    setMobileMenuOpen(false);
    if (isDemoMode) {
      exitDemoMode();
    } else {
      await signOutUser();
    }
    navigate('/', { replace: true });
  };

  const handleSelectPreviewLanguage = (nextLang: AppLanguage) => {
    // Immediately stop any active audio and clear notices without touching global language
    // or triggering any network / paid API call.
    stopSampleAudio();
    setPreviewLanguage(nextLang);
  };

  const handleToggleSampleAudio = () => {
    if (audioState === 'playing' || audioState === 'loading') {
      stopSampleAudio();
      return;
    }

    setAudioNotice(null);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setAudioState('unavailable');
      setAudioNotice(
        `${previewOption.nativeName} (${previewOption.englishName}): ${t.audioFallbackNotice}`
      );
      return;
    }

    const synth = window.speechSynthesis;
    const sessionId = ++audioSessionRef.current;
    setAudioState('loading');

    const startPlayback = () => {
      if (audioSessionRef.current !== sessionId) return;

      try {
        synth.cancel();
        const voices = synth.getVoices();
        const langPrefix = previewOption.htmlLang.toLowerCase();
        const targetLocale = previewOption.speechLocale.toLowerCase();
        const matchedVoice =
          voices.find((v) => v.lang.toLowerCase() === targetLocale) ||
          voices.find((v) => v.lang.toLowerCase().startsWith(`${langPrefix}-`)) ||
          voices.find((v) => v.lang.toLowerCase() === langPrefix);

        if (voices.length > 0 && !matchedVoice && previewOption.code !== 'en') {
          setAudioState('unavailable');
          setAudioNotice(
            `${previewOption.nativeName} (${previewOption.englishName}): ${t.audioFallbackNotice}`
          );
          return;
        }

        const utterance = new SpeechSynthesisUtterance(previewOption.sampleGreeting);
        utterance.lang = previewOption.speechLocale;
        utterance.rate = 0.96;
        if (matchedVoice) {
          utterance.voice = matchedVoice;
        }

        utterance.onstart = () => {
          if (audioSessionRef.current === sessionId) {
            setAudioState('playing');
          }
        };
        utterance.onend = () => {
          if (audioSessionRef.current === sessionId) {
            setAudioState('idle');
          }
        };
        utterance.onerror = () => {
          if (audioSessionRef.current === sessionId) {
            setAudioState('unavailable');
            setAudioNotice(
              `${previewOption.nativeName} (${previewOption.englishName}): ${t.audioFallbackNotice}`
            );
          }
        };

        setAudioState('playing');
        synth.speak(utterance);
      } catch {
        if (audioSessionRef.current === sessionId) {
          setAudioState('unavailable');
          setAudioNotice(
            `${previewOption.nativeName} (${previewOption.englishName}): ${t.audioFallbackNotice}`
          );
        }
      }
    };

    // Allow browser voice list a tiny tick to hydrate if not yet populated
    if (synth.getVoices().length === 0) {
      window.setTimeout(startPlayback, 120);
    } else {
      startPlayback();
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#F4F5F9]">
      {/* Consistent 72px Responsive Top Navigation with Single Cohesive Brand Lockup */}
      <header className="sticky top-0 z-30 bg-[#F4F5F9]/92 dark:bg-[#171226]/92 backdrop-blur-md border-b border-[#201C36]/8 dark:border-[#C5B5FF]/12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4 lg:gap-8">
          <Link
            to="/"
            aria-label="Resolve — Life, simplified."
            className="min-h-[44px] flex items-center shrink-0"
          >
            <BrandLogo variant="compact" size="md" showTagline />
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#5C5470] dark:text-[#C8C0DA]"
          >
            <a
              href="#how-it-works"
              className="hover:text-[#171226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.landingHowItWorks}
            </a>
            <a
              href="#languages"
              className="hover:text-[#171226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.landingLanguages}
            </a>
            <a
              href="#privacy"
              className="hover:text-[#171226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              {t.nav.landingPrivacySafety}
            </a>
            {!authLoading && !isSignedIn && (
              <Link
                to="/login"
                className="hover:text-[#171226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                {t.signIn}
              </Link>
            )}
          </nav>

          <div className="flex items-center gap-2.5 shrink-0">
            <LanguageSelector
              value={language}
              onChange={setLanguage}
              variant="compact"
              align="right"
              testId="landing-header-language"
            />
            {authLoading ? (
              <div
                aria-hidden="true"
                data-testid="landing-auth-loading-placeholder"
                className="hidden sm:block h-9 w-[124px] rounded-xl bg-[#201C36]/6 dark:bg-white/10 animate-pulse"
              />
            ) : isSignedIn ? (
              <>
                <Link
                  to={workspacePath}
                  data-testid="landing-header-workspace-cta"
                  className={cn(
                    buttonVariants({ size: 'sm', variant: 'primary' }),
                    'hidden sm:inline-flex whitespace-nowrap shrink-0'
                  )}
                >
                  {at.myWorkspace}
                </Link>
                <AccountMenu
                  variant="header"
                  align="right"
                  placement="bottom"
                  testId="landing-account-menu"
                />
              </>
            ) : (
              <Link
                to="/onboarding"
                data-testid="landing-header-get-started"
                className={cn(
                  buttonVariants({ size: 'sm', variant: 'primary' }),
                  'hidden sm:inline-flex whitespace-nowrap shrink-0'
                )}
              >
                {copy.getStarted}
              </Link>
            )}
            <button
              type="button"
              aria-label={mobileMenuOpen ? t.nav.closeMenuAria : t.nav.openMenuAria}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="lg:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#201C36]/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Responsive Mobile & Tablet Menu Panel */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="lg:hidden border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 bg-white dark:bg-[#201936] px-4 py-4 space-y-1 shadow-lg"
          >
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#F4F5F9] dark:hover:bg-white/8"
            >
              {t.nav.landingHowItWorks}
            </a>
            <a
              href="#languages"
              onClick={() => setMobileMenuOpen(false)}
              className="block min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#F4F5F9] dark:hover:bg-white/8"
            >
              {t.nav.landingLanguages}
            </a>
            <a
              href="#privacy"
              onClick={() => setMobileMenuOpen(false)}
              className="block min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#F4F5F9] dark:hover:bg-white/8"
            >
              {t.nav.landingPrivacySafety}
            </a>
            {!authLoading && (
              <div className="pt-3 mt-2 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 flex flex-col gap-2">
                {isSignedIn ? (
                  <>
                    <Link
                      to={workspacePath}
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
                    >
                      {at.myWorkspace}
                    </Link>
                    <Link
                      to="/app/profile#account"
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full')}
                    >
                      {at.myProfile}
                    </Link>
                    <button
                      type="button"
                      onClick={() => void handleMobileSignOut()}
                      className="min-h-[44px] w-full rounded-xl px-4 py-2.5 text-sm font-medium text-[#C43B4B] dark:text-[#FF8A98] hover:bg-[#FCECEF] dark:hover:bg-[#C43B4B]/15 transition-colors cursor-pointer"
                    >
                      {at.signOut}
                    </button>
                  </>
                ) : (
                  <>
                    <Link
                      to="/login"
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(buttonVariants({ variant: 'secondary', size: 'md' }), 'w-full')}
                    >
                      {t.signIn}
                    </Link>
                    <Link
                      to="/onboarding"
                      onClick={() => setMobileMenuOpen(false)}
                      className={cn(buttonVariants({ variant: 'primary', size: 'md' }), 'w-full')}
                    >
                      {copy.getStarted}
                    </Link>
                  </>
                )}
              </div>
            )}
          </nav>
        )}
      </header>

      {/* Hero Section — Balanced Two-Column Editorial Layout without Duplicate Branding */}
      <section className="relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[720px] max-w-[140vw] h-[380px] rounded-full opacity-50 dark:opacity-28 blur-3xl bg-radial from-[#C5B5FF]/45 via-[#F0B6DF]/20 to-transparent"
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-8 pb-14 sm:pt-10 sm:pb-18 lg:pt-12 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-center">
            {/* Left Column: Headline, Description, Actions, Language Availability & Scope */}
            <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
              <h1 className="text-[2.125rem] sm:text-[2.85rem] lg:text-[3.5rem] font-bold tracking-[-0.03em] leading-[1.12] text-[#171226] dark:text-white text-balance">
                {language === 'en' ? (
                  <>
                    <span className="block">Life is complicated.</span>
                    <span className="block">Solutions shouldn&apos;t be.</span>
                  </>
                ) : (
                  copy.heroHeadline
                )}
              </h1>

              <p className="text-base sm:text-lg leading-relaxed text-[#5C5470] dark:text-[#C8C0DA] max-w-xl mx-auto lg:mx-0">
                {copy.supportingText}
              </p>

              <div className="pt-1 flex flex-col sm:flex-row items-stretch sm:items-center justify-center lg:justify-start gap-3">
                {authLoading ? (
                  <div
                    aria-hidden="true"
                    className="h-12 w-full sm:w-44 rounded-xl bg-[#201C36]/6 dark:bg-white/10 animate-pulse"
                  />
                ) : isSignedIn ? (
                  <>
                    <Link
                      to={workspacePath}
                      data-testid="landing-hero-workspace-cta"
                      className={cn(buttonVariants({ size: 'lg', variant: 'primary' }), 'w-full sm:w-auto')}
                    >
                      <span>{at.openWorkspace}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </Link>

                    <Link
                      to="/app/voice"
                      className={cn(buttonVariants({ size: 'lg', variant: 'secondary' }), 'w-full sm:w-auto')}
                    >
                      <Mic className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF] shrink-0" aria-hidden="true" />
                      <span>{t.home.startVoiceBtn}</span>
                    </Link>
                  </>
                ) : (
                  <>
                    <Link
                      to="/onboarding"
                      className={cn(buttonVariants({ size: 'lg', variant: 'primary' }), 'w-full sm:w-auto')}
                    >
                      <span>{copy.getStarted}</span>
                      <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                    </Link>

                    <Button
                      type="button"
                      size="lg"
                      variant="secondary"
                      onClick={() => {
                        enterDemoMode();
                        navigate('/app/voice');
                      }}
                      className="w-full sm:w-auto"
                    >
                      <Mic className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF] shrink-0" aria-hidden="true" />
                      <span>{copy.tryVoicePreview}</span>
                    </Button>
                  </>
                )}
              </div>

              {/* Language Availability Indicator — Separate from Brand Lockup & Headline */}
              <div
                data-region="language-availability"
                className="pt-5 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-2.5 max-w-xl mx-auto lg:mx-0"
              >
                <div className="flex flex-wrap items-center justify-center lg:justify-start gap-x-2.5 gap-y-1 text-sm">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#171226] dark:text-white">
                    <Globe
                      className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF] shrink-0"
                      aria-hidden="true"
                    />
                    <span>{t.availableInLanguages}</span>
                  </span>
                  <span aria-hidden="true" className="text-[#827992]/60 dark:text-[#C5B5FF]/40">
                    ·
                  </span>
                  <span className="font-medium text-[#5C5470] dark:text-[#C8C0DA] leading-[1.68]">
                    {nativeLanguageList}
                  </span>
                </div>

                <p className="text-[13px] leading-relaxed text-[#6C637E] dark:text-[#A99FC0]">
                  {t.scopeLine}
                </p>
              </div>
            </div>

            {/* Right Column: Prominent AuroraBloom & Clean Illustrative Workspace Preview */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="w-full max-w-[440px] rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 shadow-[0_12px_36px_rgba(23,18,38,0.06)] p-6 space-y-5">
                <div className="flex items-center justify-center py-1">
                  <AuroraBloom
                    state="idle"
                    audioLevel={0.35}
                    size={240}
                    surface={resolvedTheme === 'dark' ? 'midnight' : 'light'}
                    reducedMotion={accessibility.reducedMotion}
                    ariaLabel="Resolve voice assistant visual"
                  />
                </div>

                <div className="pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-4">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                      {t.illustrativeExample}
                    </span>
                    <span className="text-[#827992] dark:text-[#9D93B3]">{t.nav.demoMode}</span>
                  </div>

                  <div className="space-y-3.5">
                    <div className="flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#F4F5F9] dark:bg-[#292045] text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0 mt-0.5">
                        <FileText className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-[#171226] dark:text-white truncate">
                            {t.home.categories['Delayed Refund'].label}
                          </p>
                          <span className="text-sm font-bold tabular-nums text-[#201C36] dark:text-[#EAE4FA] shrink-0">
                            ₹14,850
                          </span>
                        </div>
                        <p className="text-[13px] text-[#5C5470] dark:text-[#B4ABC7] leading-snug">
                          {t.home.categories['Delayed Refund'].description}
                        </p>
                      </div>
                    </div>

                    <div className="pt-3.5 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/10 flex items-start gap-3">
                      <div className="w-9 h-9 rounded-xl bg-[#E8F5F0] dark:bg-[#27866A]/22 text-[#27866A] dark:text-[#5AD0AB] flex items-center justify-center shrink-0 mt-0.5">
                        <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-baseline justify-between gap-2">
                          <p className="text-sm font-semibold text-[#171226] dark:text-white truncate">
                            {t.home.categories['Failed Payment'].label}
                          </p>
                          <span className="text-xs font-semibold text-[#27866A] dark:text-[#5AD0AB] shrink-0">
                            {t.cases.tabs.actionNeeded}
                          </span>
                        </div>
                        <p className="text-[13px] text-[#5C5470] dark:text-[#B4ABC7] leading-snug">
                          {t.home.categories['Failed Payment'].description}
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three-Step Product Explanation — Balanced Equal-Height Step Cards */}
      <section
        id="how-it-works"
        className="py-16 sm:py-20 bg-white dark:bg-[#201936] border-y border-[#201C36]/8 dark:border-[#C5B5FF]/12"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-sm font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
              {t.nav.landingHowItWorks}
            </p>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[-0.02em] leading-[1.2] text-[#171226] dark:text-white text-balance">
              {t.howItWorksTitle}
            </h2>
            <p className="text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
              {t.howItWorksSubtitle}
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {t.howItWorksSteps.map((step, index) => {
              const Icon = STEP_ICONS[index];
              const number = STEP_NUMBERS[index];
              return (
                <div
                  key={number}
                  className="h-full rounded-2xl bg-[#F4F5F9]/75 dark:bg-[#171226]/70 border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-6 flex flex-col"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono-tabular text-sm font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                      {number}
                    </span>
                  </div>

                  <h3 className="mt-5 text-lg font-semibold text-[#171226] dark:text-white">
                    {step.title}
                  </h3>
                  <p className="mt-2.5 text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7] flex-1">
                    {step.description}
                  </p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* Interactive Language Preview Section — Single Focused Panel (Independent of Global Language) */}
      <section id="languages" className="py-16 sm:py-20">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-sm font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
              {t.availableInLanguages}
            </p>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[-0.02em] leading-[1.2] text-[#171226] dark:text-white text-balance">
              {t.languagesSectionTitle}
            </h2>
            <p className="text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
              {t.languagesSectionSubtitle}
            </p>
          </div>

          <div
            data-testid="language-preview-panel"
            className="rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 shadow-[0_8px_32px_rgba(23,18,38,0.05)]"
          >
            <div className="grid grid-cols-1 lg:grid-cols-12">
              {/* Left Control Column: Searchable 11-Language Selector */}
              <div className="lg:col-span-5 p-6 sm:p-8 border-b lg:border-b-0 lg:border-r border-[#201C36]/8 dark:border-[#C5B5FF]/12 flex flex-col justify-between gap-6">
                <div className="space-y-3">
                  <label className="block text-xs font-semibold text-[#5C5470] dark:text-[#C8C0DA]">
                    {t.previewLanguageLabel}
                  </label>

                  <LanguageSelector
                    value={previewLanguage}
                    uiLanguage={language}
                    onChange={handleSelectPreviewLanguage}
                    variant="compact"
                    align="left"
                    showSearch
                    showEnglishInTrigger
                    className="w-full"
                    triggerClassName="w-full justify-between min-h-[48px] px-4 py-2.5 text-sm rounded-xl"
                    ariaLabel={t.previewLanguageLabel}
                    testId="landing-preview-language-selector"
                  />

                  <div className="pt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-[#6C637E] dark:text-[#B4ABC7]">
                    <span className="font-medium text-[#201C36] dark:text-[#EAE4FA]">
                      {previewOption.englishName}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span>{previewOption.regionLabel}</span>
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-[#6C637E] dark:text-[#9D93B3]">
                  {t.previewIndependentNote}
                </p>
              </div>

              {/* Right Sample Stage: Single Active Language Native Script + Audio Sample Button */}
              <div className="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-6">
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#6C637E] dark:text-[#B4ABC7]">
                    <span className="font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                      {t.previewSampleLabel}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      lang={previewOption.htmlLang}
                      className={cn(
                        'font-medium text-[#201C36] dark:text-white',
                        scriptFontClass(previewOption.code)
                      )}
                    >
                      {previewOption.nativeName}
                    </span>
                    {previewOption.code !== 'en' && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>{previewOption.englishName}</span>
                      </>
                    )}
                  </div>

                  <blockquote
                    data-testid="language-preview-sample"
                    data-preview-lang={previewOption.code}
                    data-preview-locale={previewOption.speechLocale}
                    lang={previewOption.htmlLang}
                    className={cn(
                      'text-lg sm:text-[21px] font-medium leading-[1.72] text-[#171226] dark:text-white',
                      scriptFontClass(previewOption.code)
                    )}
                  >
                    “{previewOption.sampleGreeting}”
                  </blockquote>
                </div>

                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-3">
                    <Button
                      type="button"
                      size="md"
                      variant={audioState === 'playing' ? 'midnight' : 'secondary'}
                      onClick={handleToggleSampleAudio}
                      data-testid="language-preview-audio-btn"
                      data-audio-state={audioState}
                      aria-label={
                        audioState === 'playing'
                          ? `${t.stopSample} — ${previewOption.englishName}`
                          : `${t.listenToSample} — ${previewOption.englishName}`
                      }
                      className="min-h-[44px]"
                    >
                      {audioState === 'loading' ? (
                        <>
                          <Loader2 className="w-4 h-4 animate-spin shrink-0" aria-hidden="true" />
                          <span>{t.preparingSample}</span>
                        </>
                      ) : audioState === 'playing' ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current shrink-0" aria-hidden="true" />
                          <span>{t.stopSample}</span>
                        </>
                      ) : audioState === 'unavailable' ? (
                        <>
                          <VolumeX className="w-4 h-4 text-[#827992] shrink-0" aria-hidden="true" />
                          <span>{t.voiceUnavailableLabel}</span>
                        </>
                      ) : (
                        <>
                          <Volume2
                            className="w-4 h-4 text-[#6850C5] dark:text-[#C5B5FF] shrink-0"
                            aria-hidden="true"
                          />
                          <span>{t.listenToSample}</span>
                        </>
                      )}
                    </Button>
                  </div>

                  {audioNotice && (
                    <p
                      role="status"
                      aria-live="polite"
                      data-testid="language-preview-audio-notice"
                      className="text-xs leading-relaxed text-[#6C637E] dark:text-[#C8C0DA]"
                    >
                      {audioNotice}
                    </p>
                  )}
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Privacy & User Control Section — Midnight Surface with Honest Consumer Copy */}
      <section id="privacy" className="py-16 sm:py-20 bg-[#171226] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3.5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#C5B5FF]">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>{t.privacyTitle}</span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[-0.02em] leading-[1.2] text-white text-balance">
              {t.privacyLead}
            </h2>
            <p className="text-[15px] sm:text-base leading-relaxed text-[#D7CEF2] max-w-2xl">
              {language === 'en'
                ? 'Review every fact, edit your complaint wording in your preferred language, and explicitly approve each draft before sharing it. Resolve does not store original evidence files in cloud storage—when you request AI processing, files are transmitted temporarily only with your consent.'
                : `${t.privacyPoints[0]} ${t.privacyPoints[1]} ${t.privacyPoints[2]}`}
            </p>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row lg:justify-end gap-3">
            {isSignedIn ? (
              <>
                <Link
                  to={workspacePath}
                  className={cn(buttonVariants({ size: 'lg', variant: 'primary' }), 'w-full sm:w-auto')}
                >
                  {at.openWorkspace}
                </Link>
                <Link
                  to="/app/cases"
                  className={cn(buttonVariants({ size: 'lg', variant: 'outlineDark' }), 'w-full sm:w-auto')}
                >
                  {t.nav.myCases}
                </Link>
              </>
            ) : !authLoading ? (
              <>
                <Button
                  type="button"
                  size="lg"
                  variant="primary"
                  onClick={handleOpenDemo}
                  className="w-full sm:w-auto"
                >
                  {t.nav.demoMode}
                </Button>
                <Link
                  to="/signup"
                  className={cn(buttonVariants({ size: 'lg', variant: 'outlineDark' }), 'w-full sm:w-auto')}
                >
                  {t.auth.createAccountButton}
                </Link>
              </>
            ) : null}
          </div>
        </div>
      </section>

      {/* Restrained Product Footer */}
      <footer className="py-8 bg-white dark:bg-[#201936] border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 flex flex-col md:flex-row items-center justify-between gap-5">
          <div className="flex flex-wrap items-center justify-center md:justify-start gap-x-2.5 gap-y-1 text-xs text-[#6C637E] dark:text-[#B4ABC7]">
            <span className="font-semibold text-[#171226] dark:text-white">Resolve</span>
            <span aria-hidden="true" className="text-[#827992]/40">
              ·
            </span>
            <span>Consumer grievance resolution workspace</span>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-x-6 gap-y-2 text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]">
            <a href="#how-it-works" className="hover:text-[#171226] dark:hover:text-white transition-colors">
              {t.nav.landingHowItWorks}
            </a>
            <a href="#languages" className="hover:text-[#171226] dark:hover:text-white transition-colors">
              {t.nav.landingLanguages}
            </a>
            <a href="#privacy" className="hover:text-[#171226] dark:hover:text-white transition-colors">
              {t.nav.landingPrivacySafety}
            </a>
            {!isSignedIn && (
              <button
                type="button"
                onClick={handleOpenDemo}
                className="hover:text-[#171226] dark:hover:text-white transition-colors cursor-pointer"
              >
                {t.nav.demoWorkspace}
              </button>
            )}
            <Link to="/lab" className="hover:text-[#171226] dark:hover:text-white transition-colors">
              AI Intelligence Lab
            </Link>
            {!authLoading &&
              (isSignedIn ? (
                <Link
                  to={workspacePath}
                  className="hover:text-[#171226] dark:hover:text-white transition-colors"
                >
                  {at.myWorkspace}
                </Link>
              ) : (
                <Link to="/login" className="hover:text-[#171226] dark:hover:text-white transition-colors">
                  {t.signIn}
                </Link>
              ))}
          </div>
        </div>
      </footer>
    </div>
  );
};
