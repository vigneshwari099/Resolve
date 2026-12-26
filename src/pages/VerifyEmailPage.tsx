import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, LogOut, Mail, RefreshCw } from 'lucide-react';
import { BrandLogo } from '@/src/components/BrandLogo';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { Button } from '@/src/components/ui/button';
import { useApp } from '@/src/context/AppContext';
import { getTranslations } from '@/src/i18n/translations';
import { firebaseAuthService } from '@/src/services/firebaseAuth';

export const VerifyEmailPage: React.FC = () => {
  const navigate = useNavigate();
  const { language, setLanguage, authUser, refreshAuthUser, signOutUser } = useApp();
  const t = getTranslations(language);

  const [checking, setChecking] = useState(false);
  const [resending, setResending] = useState(false);
  const [cooldown, setCooldown] = useState<number>(() =>
    firebaseAuthService.getVerificationCooldownSeconds()
  );
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = window.setInterval(() => {
      setCooldown(firebaseAuthService.getVerificationCooldownSeconds());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldown]);

  useEffect(() => {
    if (authUser?.emailVerified) {
      navigate('/app', { replace: true });
    }
  }, [authUser?.emailVerified, navigate]);

  const handleCheckStatus = async () => {
    setChecking(true);
    setErrorMessage(null);
    setStatusMessage(null);
    const res = await refreshAuthUser();
    setChecking(false);
    if (res.ok && res.user?.emailVerified) {
      navigate('/app', { replace: true });
    } else if (res.ok) {
      setStatusMessage(res.message);
    } else {
      setErrorMessage(res.message);
    }
  };

  const handleResend = async () => {
    setResending(true);
    setErrorMessage(null);
    setStatusMessage(null);
    const res = await firebaseAuthService.resendVerificationEmail();
    setResending(false);
    setCooldown(firebaseAuthService.getVerificationCooldownSeconds());
    if (res.ok) {
      setStatusMessage(res.message);
    } else {
      setErrorMessage(res.message);
    }
  };

  const handleSignOut = async () => {
    await signOutUser();
    navigate('/', { replace: true });
  };

  const handleUseAnotherAccount = async () => {
    await signOutUser();
    navigate('/login', { replace: true });
  };

  return (
    <div className="min-h-dvh bg-[#F4F5F9] dark:bg-[#171226] flex flex-col px-4 py-4 sm:px-6 sm:py-6">
      <div className="max-w-[440px] w-full mx-auto flex items-center justify-between gap-3">
        <Link
          to="/"
          className="inline-flex items-center gap-1.5 min-h-[40px] text-xs font-medium text-[#6C637E] dark:text-[#B4ABC7] hover:text-[#171226] dark:hover:text-white transition-colors"
        >
          <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
          <span>{t.nav.backToHome}</span>
        </Link>
        <LanguageSelector
          value={language}
          onChange={setLanguage}
          variant="compact"
          align="right"
          testId="verify-language-selector"
        />
      </div>

      <main className="flex-1 flex flex-col justify-center max-w-[440px] w-full mx-auto py-3 sm:py-5 space-y-5">
        <div className="flex justify-center">
          <Link to="/" aria-label="Resolve home" className="inline-flex">
            <BrandLogo variant="primary" size="md" />
          </Link>
        </div>

        <div className="bg-white dark:bg-[#201936] rounded-2xl sm:rounded-3xl p-6 sm:p-7 border border-[#201C36]/8 dark:border-[#C5B5FF]/14 shadow-[0_6px_28px_rgba(23,18,38,0.05)] space-y-5">
          <div className="w-11 h-11 rounded-xl bg-[#ECE7FF] dark:bg-[#6850C5]/25 text-[#6850C5] dark:text-[#C5B5FF] flex items-center justify-center">
            <Mail className="w-5 h-5" aria-hidden="true" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
              {t.auth.verifyTitle}
            </h1>
            <p className="text-sm leading-relaxed text-[#5C5470] dark:text-[#B4ABC7]">
              {t.auth.verifySubtitle}{' '}
              <span className="font-semibold text-[#171226] dark:text-white">
                {authUser?.email || ''}
              </span>
            </p>
          </div>

          {errorMessage && (
            <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
              {errorMessage}
            </p>
          )}

          {statusMessage && (
            <div
              role="status"
              className="p-3 rounded-xl bg-[#ECE7FF]/70 dark:bg-[#6850C5]/20 text-xs leading-relaxed text-[#201C36] dark:text-[#EAE4FA]"
            >
              {statusMessage}
            </div>
          )}

          <div className="space-y-3">
            <Button
              type="button"
              variant="primary"
              size="lg"
              disabled={checking}
              onClick={handleCheckStatus}
              className="w-full"
            >
              <CheckCircle2 className="w-4 h-4" aria-hidden="true" />
              <span>{checking ? t.auth.checkingStatus : t.auth.verifyContinueButton}</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="md"
              disabled={resending || cooldown > 0}
              onClick={handleResend}
              className="w-full"
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>
                {cooldown > 0
                  ? `${t.auth.resendVerification} (${cooldown}s)`
                  : resending
                    ? '...'
                    : t.auth.resendVerification}
              </span>
            </Button>
          </div>

          <div className="pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 flex items-center justify-between">
            <button
              type="button"
              onClick={handleSignOut}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6C637E] hover:text-[#171226] dark:hover:text-white cursor-pointer min-h-[36px]"
            >
              <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{t.nav.signOut}</span>
            </button>
            <button
              type="button"
              onClick={handleUseAnotherAccount}
              className="text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF] hover:underline cursor-pointer min-h-[36px]"
            >
              {t.auth.useAnotherAccount}
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
