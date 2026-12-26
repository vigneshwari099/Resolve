import React from 'react';
import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { useApp } from '@/src/context/AppContext';
import { getAccountUiTranslations } from '@/src/i18n/translations';
import { VerifyEmailPage } from '@/src/pages/VerifyEmailPage';

/**
 * Enforces live Firebase authentication and verified-email access restrictions
 * for all protected workspace routes (/app/*).
 *
 * Explicitly entered Demo Mode bypasses auth ONLY when clearly labelled as
 * synthetic demo data; production mode never fabricates a signed-in user.
 */
export const ProtectedRoute: React.FC = () => {
  const { authUser, authLoading, isDemoMode, accessibility, resolvedTheme, language } = useApp();
  const location = useLocation();
  const at = getAccountUiTranslations(language);

  if (isDemoMode) {
    return <Outlet />;
  }

  if (authLoading) {
    return (
      <div className="min-h-dvh bg-[#F4F5F9] dark:bg-[#171226] flex flex-col items-center justify-center px-6 py-8 text-center gap-7">
        <BrandLogo variant="primary" orientation="stacked" size="md" />
        <AuroraBloom
          state="idle"
          size={140}
          surface={resolvedTheme === 'dark' ? 'midnight' : 'light'}
          reducedMotion={accessibility.reducedMotion}
        />
        <p className="text-sm font-medium text-[#827992] dark:text-[#B4ABC7]">
          {at.restoringSession}
        </p>
      </div>
    );
  }

  if (!authUser) {
    return <Navigate to="/login" replace state={{ from: location.pathname }} />;
  }

  if (!authUser.emailVerified) {
    return <VerifyEmailPage />;
  }

  return <Outlet />;
};
