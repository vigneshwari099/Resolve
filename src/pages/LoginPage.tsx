import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AlertCircle, ArrowLeft, ArrowRight, Eye, EyeOff, ShieldCheck } from 'lucide-react';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { Button } from '@/src/components/ui/button';
import { Input } from '@/src/components/ui/input';
import { useApp } from '@/src/context/AppContext';
import { getAccountUiTranslations, getTranslations } from '@/src/i18n/translations';
import { firebaseAuthService } from '@/src/services/firebaseAuth';

interface AuthErrorBannerState {
  message: string;
  hint?: string;
  code?: string;
}

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const {
    language,
    setLanguage,
    authUser,
    authLoading,
    isDemoMode,
    enterDemoMode,
    syncAuthenticatedUser,
    accessibility,
    resolvedTheme,
    sessionNotice,
    clearSessionNotice,
  } = useApp();
  const t = getTranslations(language);
  const at = getAccountUiTranslations(language);

  const redirectTo =
    (location.state as { from?: string } | null)?.from || '/app';

  const [mode, setMode] = useState<'login' | 'forgot'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [googleError, setGoogleError] = useState<AuthErrorBannerState | null>(null);

  useEffect(() => {
    if (authLoading || isDemoMode || !authUser) {
      return;
    }
    if (authUser.emailVerified) {
      navigate(redirectTo, { replace: true });
    } else {
      navigate('/verify-email', { replace: true });
    }
  }, [authLoading, authUser, isDemoMode, navigate, redirectTo]);

  const handleGoogleSignIn = async () => {
    setFormError(null);
    setGoogleError(null);
    setNotice(null);
    clearSessionNotice();
    setGoogleLoading(true);
    const res = await firebaseAuthService.signInWithGoogle();
    setGoogleLoading(false);

    if (!res.ok) {
      setGoogleError({
        message: res.message,
        hint: res.hint,
        code: res.code,
      });
      return;
    }

    if (res.user) {
      syncAuthenticatedUser(res.user);
    }

    if (res.requiresEmailVerification) {
      navigate('/verify-email', { replace: true });
    } else {
      navigate(redirectTo, { replace: true });
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setGoogleError(null);
    setNotice(null);
    clearSessionNotice();

    if (!email.trim() || !password) {
      setFormError(t.auth.validationEmailInvalid);
      return;
    }

    setSubmitting(true);
    const res = await firebaseAuthService.signInWithEmail(email, password);
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.message);
      return;
    }

    if (res.user) {
      syncAuthenticatedUser(res.user);
    }

    if (res.requiresEmailVerification) {
      navigate('/verify-email', { replace: true });
    } else {
      navigate(redirectTo, { replace: true });
    }
  };

  const handleResetSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setGoogleError(null);
    setNotice(null);

    if (!email.trim()) {
      setFormError('Enter your account email to receive a password reset link.');
      return;
    }

    setSubmitting(true);
    const res = await firebaseAuthService.sendPasswordReset(email);
    setSubmitting(false);

    if (!res.ok) {
      setFormError(res.message);
      return;
    }
    setNotice(res.message);
  };

  const handleEnterDemo = () => {
    clearSessionNotice();
    enterDemoMode();
    navigate('/app');
  };

  if (authLoading || (!isDemoMode && authUser)) {
    return (
      <div className="min-h-dvh bg-[#F4F5F9] dark:bg-[#171226] flex flex-col items-center justify-center px-6 text-center gap-5">
        <BrandLogo variant="primary" size="md" />
        <AuroraBloom
          state="processing"
          size={112}
          surface={resolvedTheme === 'dark' ? 'midnight' : 'light'}
          reducedMotion={accessibility.reducedMotion}
          ariaLabel={at.restoringSession}
        />
        <p className="text-sm font-medium text-[#6C637E] dark:text-[#B4ABC7]">
          {at.restoringSession}
        </p>
      </div>
    );
  }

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
          testId="login-language-selector"
        />
      </div>

      <main className="flex-1 flex flex-col justify-center max-w-[440px] w-full mx-auto py-3 sm:py-5 space-y-5">
        <div className="flex justify-center">
          <Link to="/" aria-label="Resolve home" className="inline-flex">
            <BrandLogo variant="primary" size="md" />
          </Link>
        </div>

        <div className="bg-white dark:bg-[#201936] rounded-2xl sm:rounded-3xl p-6 sm:p-7 border border-[#201C36]/8 dark:border-[#C5B5FF]/14 shadow-[0_6px_28px_rgba(23,18,38,0.05)] space-y-5">
          {mode === 'login' ? (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
                  {t.auth.loginTitle}
                </h1>
                <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7]">
                  {t.auth.loginSubtitle}
                </p>
              </div>

              {sessionNotice && (
                <div
                  role="status"
                  className="p-3 rounded-xl bg-[#ECE7FF]/70 dark:bg-[#6850C5]/20 border border-[#6850C5]/25 text-xs leading-relaxed text-[#201C36] dark:text-[#EAE4FA]"
                >
                  {sessionNotice}
                </div>
              )}

              <div className="space-y-3">
                <Button
                  type="button"
                  variant="secondary"
                  size="lg"
                  disabled={googleLoading || submitting}
                  onClick={handleGoogleSignIn}
                  className="w-full"
                >
                  <svg className="w-4 h-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
                    <path
                      fill="#4285F4"
                      d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.3h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.08 3.57-5.15 3.57-8.64Z"
                    />
                    <path
                      fill="#34A853"
                      d="M12 24c3.24 0 5.95-1.07 7.93-2.9l-3.87-3a7.17 7.17 0 0 1-10.67-3.77H1.39v3.09A12 12 0 0 0 12 24Z"
                    />
                    <path
                      fill="#FBBC05"
                      d="M5.39 14.33a7.2 7.2 0 0 1 0-4.66V6.58H1.39a12 12 0 0 0 0 10.84l4-3.09Z"
                    />
                    <path
                      fill="#EA4335"
                      d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.39 6.58l4 3.09A7.16 7.16 0 0 1 12 4.75Z"
                    />
                  </svg>
                  <span>{googleLoading ? t.auth.signingIn : t.auth.continueWithGoogle}</span>
                </Button>

                {googleError && (
                  <div
                    role="alert"
                    aria-live="assertive"
                    data-auth-error="google"
                    className="p-3.5 rounded-xl bg-[#FDF2F4] dark:bg-[#C43B4B]/15 border border-[#C43B4B]/25 text-xs leading-relaxed text-[#8E2332] dark:text-[#FFB3BC] space-y-1.5"
                  >
                    <div className="flex items-start gap-2">
                      <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-[#C43B4B] dark:text-[#FF8A98]" aria-hidden="true" />
                      <p className="font-semibold text-[#7A1C2A] dark:text-[#FFD1D7]">
                        {googleError.message}
                      </p>
                    </div>
                    {googleError.hint && (
                      <p className="pl-6 text-[#6E2630] dark:text-[#F4C2C9]">
                        {googleError.hint}
                      </p>
                    )}
                    {import.meta.env.DEV && googleError.code && (
                      <p className="pl-6 text-[11px] font-mono opacity-80">
                        Error code: {googleError.code}
                      </p>
                    )}
                  </div>
                )}
              </div>

              <div className="relative flex items-center justify-center">
                <div className="w-full border-t border-[#201C36]/10 dark:border-[#C5B5FF]/14" />
                <span className="px-3 text-xs text-[#6C637E] dark:text-[#B4ABC7] bg-white dark:bg-[#201936] whitespace-nowrap">
                  {t.auth.orWithEmail}
                </span>
                <div className="w-full border-t border-[#201C36]/10 dark:border-[#C5B5FF]/14" />
              </div>

              <form onSubmit={handleLoginSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label
                    htmlFor="login-email"
                    className="block text-[13px] font-medium text-[#201C36] dark:text-[#E5DEF5]"
                  >
                    {t.auth.emailLabel}
                  </label>
                  <Input
                    id="login-email"
                    type="email"
                    autoComplete="email"
                    placeholder={t.auth.emailPlaceholder}
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <label
                      htmlFor="login-password"
                      className="block text-[13px] font-medium text-[#201C36] dark:text-[#E5DEF5]"
                    >
                      {t.auth.passwordLabel}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setNotice(null);
                        setFormError(null);
                        setMode('forgot');
                      }}
                      className="text-xs font-semibold text-[#6850C5] dark:text-[#C5B5FF] hover:underline cursor-pointer"
                    >
                      Forgot password?
                    </button>
                  </div>
                  <div className="relative">
                    <Input
                      id="login-password"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete="current-password"
                      placeholder={t.auth.passwordPlaceholder}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      className="pr-12"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      className="absolute right-0.5 top-1/2 -translate-y-1/2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-lg text-[#6C637E] hover:text-[#171226] dark:hover:text-white cursor-pointer"
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
                    {formError}
                  </p>
                )}

                {notice && (
                  <div
                    role="status"
                    className="p-3 rounded-xl bg-[#ECE7FF]/70 dark:bg-[#6850C5]/20 text-xs leading-relaxed text-[#201C36] dark:text-[#EAE4FA]"
                  >
                    {notice}
                  </div>
                )}

                <Button
                  type="submit"
                  size="lg"
                  variant="primary"
                  disabled={submitting || googleLoading}
                  className="w-full"
                >
                  {submitting ? t.auth.signingIn : t.auth.signInButton}
                </Button>
              </form>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  setNotice(null);
                  setFormError(null);
                  setMode('login');
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#6C637E] hover:text-[#171226] dark:hover:text-white cursor-pointer"
              >
                <ArrowLeft className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Back to sign in</span>
              </button>

              <div className="space-y-1">
                <h1 className="text-2xl font-bold tracking-[-0.02em] text-[#171226] dark:text-white">
                  Reset password
                </h1>
                <p className="text-sm text-[#5C5470] dark:text-[#B4ABC7]">
                  Enter your registered email address to receive a password reset link.
                </p>
              </div>

              <form onSubmit={handleResetSubmit} className="space-y-4" noValidate>
                <div className="space-y-1.5">
                  <label
                    htmlFor="reset-email"
                    className="block text-[13px] font-medium text-[#201C36] dark:text-[#E5DEF5]"
                  >
                    Account email
                  </label>
                  <Input
                    id="reset-email"
                    type="email"
                    placeholder="you@example.com"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>

                {formError && (
                  <p role="alert" className="text-xs font-medium text-[#C43B4B] dark:text-[#FF8A98]">
                    {formError}
                  </p>
                )}

                {notice && (
                  <div
                    role="status"
                    className="p-3 rounded-xl bg-[#ECE7FF]/70 dark:bg-[#6850C5]/20 text-xs leading-relaxed text-[#201C36] dark:text-[#EAE4FA]"
                  >
                    {notice}
                  </div>
                )}

                <Button
                  type="submit"
                  size="lg"
                  variant="primary"
                  disabled={submitting}
                  className="w-full"
                >
                  {submitting ? 'Sending reset link...' : 'Send Password Reset Link'}
                </Button>
              </form>
            </>
          )}

          <div className="pt-4 border-t border-[#201C36]/8 dark:border-[#C5B5FF]/12 space-y-3">
            <p className="text-center text-sm text-[#5C5470] dark:text-[#B4ABC7]">
              {t.auth.noAccountPrompt}{' '}
              <Link
                to="/signup"
                className="font-semibold text-[#6850C5] dark:text-[#C5B5FF] hover:underline"
              >
                {t.auth.createAccountButton}
              </Link>
            </p>

            <div className="flex items-center justify-center">
              <button
                type="button"
                onClick={handleEnterDemo}
                className="min-h-[40px] inline-flex items-center gap-1.5 text-xs font-semibold text-[#6C637E] dark:text-[#B4ABC7] hover:text-[#6850C5] dark:hover:text-[#C5B5FF] transition-colors cursor-pointer"
              >
                <span>{t.nav.demoMode}</span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <p className="flex items-center justify-center gap-1.5 text-[11.5px] text-[#6C637E] dark:text-[#9D93B3] text-center">
              <ShieldCheck className="w-3.5 h-3.5 text-[#27866A] shrink-0" aria-hidden="true" />
              <span>Email verification required · You review every draft before sharing</span>
            </p>
          </div>
        </div>
      </main>
    </div>
  );
};
