import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Check,
  CheckCircle2,
  FileCheck2,
  FileSearch,
  FileText,
  Globe,
  Menu,
  Mic,
  ShieldCheck,
  Square,
  Volume2,
  X,
} from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { Button } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { COPY, LANGUAGE_OPTIONS, type LanguageOption } from '@/src/i18n/translations';
import { cn } from '@/src/lib/utils';

const STEPS = [
  {
    number: '01',
    title: 'Tell us what happened',
    icon: Mic,
    description:
      'Describe a failed payment, delayed refund, or billing issue by voice or text in English, Tamil, or Hindi — naturally, without rigid forms.',
  },
  {
    number: '02',
    title: 'Organize the evidence',
    icon: FileSearch,
    description:
      'Attach payment receipts, bank screenshots, or cancellation emails so Resolve helps organize key details, compare timelines, and spot missing documents.',
  },
  {
    number: '03',
    title: 'Review, approve and track',
    icon: FileCheck2,
    description:
      'Review and edit your complaint draft, approve it before taking further action, and track follow-ups and responses in one calm place.',
  },
];

export const LandingPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, setLanguage, accessibility, resolvedTheme, enterDemoMode } = useApp();
  const copy = COPY[language];

  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [speakingCode, setSpeakingCode] = useState<string | null>(null);
  const [audioNotice, setAudioNotice] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const handleOpenDemo = () => {
    enterDemoMode();
    navigate('/app');
  };

  const handleAudioPreview = (opt: LanguageOption, e: React.MouseEvent) => {
    e.stopPropagation();
    setAudioNotice(null);

    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setAudioNotice(`Voice preview is unavailable in this browser for ${opt.englishName}.`);
      return;
    }

    const synth = window.speechSynthesis;
    if (speakingCode === opt.code) {
      synth.cancel();
      setSpeakingCode(null);
      return;
    }

    try {
      synth.cancel();
      const utterance = new SpeechSynthesisUtterance(opt.sampleGreeting);
      utterance.lang = opt.speechLocale;
      utterance.rate = 0.96;
      const voices = synth.getVoices();
      const matchedVoice =
        voices.find((v) => v.lang.toLowerCase() === opt.speechLocale.toLowerCase()) ||
        voices.find((v) =>
          v.lang.toLowerCase().startsWith(opt.speechLocale.split('-')[0].toLowerCase())
        );
      if (matchedVoice) {
        utterance.voice = matchedVoice;
      }
      utterance.onend = () => setSpeakingCode(null);
      utterance.onerror = () => {
        setSpeakingCode(null);
        setAudioNotice(`Browser speech preview is not available for ${opt.englishName} on this device.`);
      };
      setSpeakingCode(opt.code);
      synth.speak(utterance);
    } catch {
      setSpeakingCode(null);
      setAudioNotice(`Voice preview is unavailable in this browser for ${opt.englishName}.`);
    }
  };

  return (
    <div className="min-h-screen bg-[#F4F5F9] dark:bg-[#171226] text-[#201C36] dark:text-[#F4F5F9]">
      {/* Consistent 72px Responsive Top Navigation with Single Cohesive Brand Lockup */}
      <header className="sticky top-0 z-30 bg-[#F4F5F9]/92 dark:bg-[#171226]/92 backdrop-blur-md border-b border-[#201C36]/8 dark:border-[#C5B5FF]/12">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 h-[72px] flex items-center justify-between gap-4">
          <Link to="/" aria-label="Resolve — Life, simplified." className="min-h-[44px] flex items-center shrink-0">
            <BrandLogo variant="compact" size="md" showTagline />
          </Link>

          <nav
            aria-label="Landing navigation"
            className="hidden md:flex items-center gap-7 text-sm font-medium text-[#6C637E] dark:text-[#B4ABC7]"
          >
            <a
              href="#how-it-works"
              className="hover:text-[#171226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              How it works
            </a>
            <a
              href="#languages"
              className="hover:text-[#171226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Languages
            </a>
            <a
              href="#privacy"
              className="hover:text-[#171226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Privacy
            </a>
            <Link
              to="/login"
              className="hover:text-[#171226] dark:hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              Sign in
            </Link>
          </nav>

          <div className="flex items-center gap-2 shrink-0">
            <Link to="/onboarding" className="hidden sm:inline-flex">
              <Button size="sm" variant="primary">
                {copy.getStarted}
              </Button>
            </Link>
            <button
              type="button"
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              aria-expanded={mobileMenuOpen}
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-xl text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#201C36]/6 dark:hover:bg-white/10 transition-colors cursor-pointer"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Responsive Mobile Menu Panel */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 bg-white dark:bg-[#201936] px-4 py-4 space-y-1 shadow-lg"
          >
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#F4F5F9] dark:hover:bg-white/8"
            >
              How it works
            </a>
            <a
              href="#languages"
              onClick={() => setMobileMenuOpen(false)}
              className="block min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#F4F5F9] dark:hover:bg-white/8"
            >
              Languages
            </a>
            <a
              href="#privacy"
              onClick={() => setMobileMenuOpen(false)}
              className="block min-h-[44px] px-3 py-2.5 rounded-xl text-sm font-medium text-[#201C36] dark:text-[#F4F5F9] hover:bg-[#F4F5F9] dark:hover:bg-white/8"
            >
              Privacy
            </a>
            <div className="pt-3 mt-2 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 flex flex-col gap-2">
              <Link to="/login" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="secondary" size="md" className="w-full">
                  Sign in
                </Button>
              </Link>
              <Link to="/onboarding" onClick={() => setMobileMenuOpen(false)}>
                <Button variant="primary" size="md" className="w-full">
                  {copy.getStarted}
                </Button>
              </Link>
            </div>
          </nav>
        )}
      </header>

      {/* Hero Section — Balanced Two-Column Editorial Layout without Duplicate Branding */}
      <section className="relative overflow-x-clip">
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -top-12 left-1/2 -translate-x-1/2 w-[720px] max-w-[140vw] h-[380px] rounded-full opacity-50 dark:opacity-28 blur-3xl"
          style={{
            background:
              'radial-gradient(circle, rgba(197,181,255,0.46) 0%, rgba(240,182,223,0.2) 48%, rgba(244,245,249,0) 76%)',
          }}
        />

        <div className="relative max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 pt-6 pb-12 sm:pt-8 sm:pb-16 lg:pt-10 lg:pb-18">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Left Column: Headline, Description, Actions, Language Availability & Scope */}
            <div className="lg:col-span-7 space-y-5 text-center lg:text-left">
              <h1
                className="font-bold tracking-[-0.03em] leading-[1.08] text-[#171226] dark:text-white"
                style={{ fontSize: 'clamp(2.125rem, 4.4vw, 3.65rem)' }}
              >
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
                <Link to="/onboarding" className="w-full sm:w-auto">
                  <Button size="lg" variant="primary" className="w-full sm:w-auto">
                    <span>{copy.getStarted}</span>
                    <ArrowRight className="w-4 h-4 shrink-0" aria-hidden="true" />
                  </Button>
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
                    <span>Available in 3 languages</span>
                  </span>
                  <span aria-hidden="true" className="text-[#827992]/60 dark:text-[#C5B5FF]/40">
                    ·
                  </span>
                  <span className="font-medium text-[#5C5470] dark:text-[#C8C0DA]">
                    English · தமிழ் · हिन्दी
                  </span>
                </div>

                <div className="space-y-1 text-[13px] leading-relaxed text-[#6C637E] dark:text-[#A99FC0]">
                  <p>For failed payments, delayed refunds and billing disputes.</p>
                  <p>You review and approve every draft before taking action.</p>
                </div>
              </div>
            </div>

            {/* Right Column: Prominent AuroraBloom & Readable Illustrative Example Cards */}
            <div className="lg:col-span-5 flex flex-col items-center">
              <div className="w-full max-w-[440px] rounded-3xl bg-white dark:bg-[#201936] border border-[#201C36]/8 dark:border-[#C5B5FF]/14 shadow-[0_12px_36px_rgba(23,18,38,0.06)] p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-center py-1">
                  <AuroraBloom
                    state="idle"
                    audioLevel={0.35}
                    size={252}
                    surface={resolvedTheme === 'dark' ? 'midnight' : 'light'}
                    reducedMotion={accessibility.reducedMotion}
                    ariaLabel="Resolve voice assistant visual"
                  />
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between px-1">
                    <span className="text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                      Illustrative workspace example
                    </span>
                    <span className="text-xs text-[#827992] dark:text-[#9D93B3]">
                      Sample figures only
                    </span>
                  </div>

                  <div className="rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-white dark:bg-[#292045] text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0">
                      <FileText className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-[#171226] dark:text-white">
                          Evidence organized
                        </p>
                        <span className="text-sm font-bold tabular-nums text-[#201C36] dark:text-[#EAE4FA] shrink-0">
                          ₹14,850
                        </span>
                      </div>
                      <p className="text-[13px] text-[#5C5470] dark:text-[#B4ABC7] leading-snug">
                        Sample receipt and cancellation dates structured into one case timeline
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl bg-[#F4F5F9] dark:bg-[#171226] border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-4 flex items-start gap-3.5">
                    <div className="w-10 h-10 rounded-xl bg-[#E8F5F0] dark:bg-[#27866A]/22 text-[#27866A] dark:text-[#5AD0AB] flex items-center justify-center shrink-0">
                      <CheckCircle2 className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className="text-sm font-semibold text-[#171226] dark:text-white">
                          Complaint draft ready
                        </p>
                        <span className="text-xs font-semibold text-[#27866A] dark:text-[#5AD0AB] shrink-0">
                          Awaiting approval
                        </span>
                      </div>
                      <p className="text-[13px] text-[#5C5470] dark:text-[#B4ABC7] leading-snug">
                        Editable notice prepared for your review before you decide to share it
                      </p>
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
        className="py-14 sm:py-18 bg-white dark:bg-[#201936] border-y border-[#201C36]/8 dark:border-[#C5B5FF]/12"
      >
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl space-y-2">
            <p className="text-sm font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
              How Resolve works
            </p>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[-0.02em] leading-[1.18] text-[#171226] dark:text-white">
              From frustrating dispute to clear resolution in three calm steps.
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 md:grid-cols-3 gap-6 items-stretch">
            {STEPS.map((step) => {
              const Icon = step.icon;
              return (
                <div
                  key={step.number}
                  className="h-full rounded-2xl bg-[#F4F5F9]/75 dark:bg-[#171226]/70 border border-[#201C36]/8 dark:border-[#C5B5FF]/12 p-6 flex flex-col"
                >
                  <div className="flex items-center justify-between gap-3">
                    <div className="w-11 h-11 rounded-xl bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center shrink-0">
                      <Icon className="w-5 h-5" aria-hidden="true" />
                    </div>
                    <span className="font-mono-tabular text-sm font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
                      Step {step.number}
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

      {/* Multilingual Support Section — Uniform Cards & Functional Audio Preview */}
      <section id="languages" className="py-14 sm:py-18">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 space-y-8">
          <div className="max-w-2xl space-y-2.5">
            <p className="text-sm font-semibold text-[#6850C5] dark:text-[#C5B5FF]">
              Built for everyday Indian languages
            </p>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[-0.02em] leading-[1.18] text-[#171226] dark:text-white">
              Speak comfortably in English, தமிழ், or हिन्दी.
            </h2>
            <p className="text-[15px] leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
              Choose your preferred language below to update the interface immediately, or listen to
              a sample greeting.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-5 items-stretch">
            {LANGUAGE_OPTIONS.map((opt) => {
              const selected = language === opt.code;
              const isSpeaking = speakingCode === opt.code;
              return (
                <div
                  key={opt.code}
                  className={cn(
                    'h-full rounded-2xl border p-6 transition-all flex flex-col justify-between gap-5',
                    selected
                      ? 'bg-white dark:bg-[#201936] border-[#6850C5] dark:border-[#C5B5FF] shadow-[0_8px_24px_rgba(104,80,197,0.12)]'
                      : 'bg-white/85 dark:bg-[#201936]/75 border-[#201C36]/8 dark:border-[#C5B5FF]/12 hover:border-[#6850C5]/40'
                  )}
                >
                  <div className="space-y-4">
                    <div className="flex items-start justify-between gap-3">
                      <button
                        type="button"
                        aria-pressed={selected}
                        onClick={() => setLanguage(opt.code)}
                        className="text-left flex-1 min-w-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#6850C5] rounded-lg"
                      >
                        <p className="text-[22px] font-bold leading-snug text-[#171226] dark:text-white">
                          {opt.nativeName}
                        </p>
                        <p className="mt-1 text-[13px] font-medium text-[#6C637E] dark:text-[#B4ABC7]">
                          {opt.regionLabel}
                        </p>
                      </button>

                      <button
                        type="button"
                        aria-label={`Select ${opt.englishName}`}
                        aria-pressed={selected}
                        onClick={() => setLanguage(opt.code)}
                        className={cn(
                          'w-7 h-7 rounded-full flex items-center justify-center shrink-0 transition-colors cursor-pointer mt-0.5',
                          selected
                            ? 'bg-[#6850C5] text-white'
                            : 'border border-[#201C36]/20 dark:border-[#C5B5FF]/25 text-transparent hover:border-[#6850C5]'
                        )}
                      >
                        <Check className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </div>

                    <p
                      lang={opt.code}
                      className="text-sm sm:text-[15px] leading-[1.65] text-[#201C36]/85 dark:text-[#E2DBF4]"
                    >
                      “{opt.sampleGreeting}”
                    </p>
                  </div>

                  <div className="pt-3 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 flex items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={(e) => handleAudioPreview(opt, e)}
                      aria-label={
                        isSpeaking
                          ? `Stop ${opt.englishName} audio preview`
                          : `Play ${opt.englishName} audio preview`
                      }
                      className="min-h-[40px] inline-flex items-center gap-2 text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF] hover:underline cursor-pointer"
                    >
                      {isSpeaking ? (
                        <>
                          <Square className="w-3.5 h-3.5 fill-current" aria-hidden="true" />
                          <span>Stop preview</span>
                        </>
                      ) : (
                        <>
                          <Volume2 className="w-4 h-4" aria-hidden="true" />
                          <span>Listen to sample</span>
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      onClick={() => setLanguage(opt.code)}
                      className={cn(
                        'min-h-[40px] text-xs font-semibold cursor-pointer',
                        selected
                          ? 'text-[#27866A] dark:text-[#5AD0AB]'
                          : 'text-[#6C637E] dark:text-[#B4ABC7] hover:text-[#171226] dark:hover:text-white'
                      )}
                    >
                      {selected ? 'Active language' : 'Use language'}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>

          {audioNotice && (
            <p
              role="status"
              className="text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7]"
            >
              {audioNotice}
            </p>
          )}
        </div>
      </section>

      {/* Privacy & User Control Section — Midnight Surface with Honest Consumer Copy */}
      <section id="privacy" className="py-14 sm:py-18 bg-[#171226] text-white">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-3.5">
            <div className="inline-flex items-center gap-2 text-sm font-semibold text-[#C5B5FF]">
              <ShieldCheck className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Always in your control</span>
            </div>
            <h2 className="text-2xl sm:text-3xl lg:text-[34px] font-bold tracking-[-0.02em] leading-[1.18] text-white">
              You stay in charge of every word, document, and submission.
            </h2>
            <p className="text-[15px] sm:text-base leading-relaxed text-[#D7CEF2] max-w-2xl">
              Review every fact, edit your complaint wording in your preferred language, and
              explicitly approve each draft before sharing it. Resolve does not store original
              evidence files in cloud storage—when you request AI processing, files are transmitted
              temporarily only with your consent.
            </p>
          </div>

          <div className="lg:col-span-5 flex flex-col sm:flex-row lg:justify-end gap-3">
            <Button
              type="button"
              size="lg"
              variant="primary"
              onClick={handleOpenDemo}
              className="w-full sm:w-auto"
            >
              Explore Demo Workspace
            </Button>
            <Link to="/signup" className="w-full sm:w-auto">
              <Button size="lg" variant="outlineDark" className="w-full sm:w-auto">
                Create Account
              </Button>
            </Link>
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
              How it works
            </a>
            <a href="#languages" className="hover:text-[#171226] dark:hover:text-white transition-colors">
              Languages
            </a>
            <a href="#privacy" className="hover:text-[#171226] dark:hover:text-white transition-colors">
              Privacy
            </a>
            <button
              type="button"
              onClick={handleOpenDemo}
              className="hover:text-[#171226] dark:hover:text-white transition-colors cursor-pointer"
            >
              Demo Workspace
            </button>
            <Link to="/lab" className="hover:text-[#171226] dark:hover:text-white transition-colors">
              AI Intelligence Lab
            </Link>
            <Link to="/login" className="hover:text-[#171226] dark:hover:text-white transition-colors">
              Sign in
            </Link>
          </div>
        </div>
      </footer>
    </div>
  );
};
