import React, { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { AppProvider } from '@/src/context/AppContext';
import { AppShell } from '@/src/components/AppShell';
import { ErrorBoundary } from '@/src/components/ErrorBoundary';
import { ProtectedRoute } from '@/src/components/ProtectedRoute';
import { LandingPage } from '@/src/pages/LandingPage';
import { SignupPage } from '@/src/pages/SignupPage';
import { LoginPage } from '@/src/pages/LoginPage';
import { VerifyEmailPage } from '@/src/pages/VerifyEmailPage';
import { OnboardingPage } from '@/src/pages/OnboardingPage';
import { HomePage } from '@/src/pages/HomePage';
import { GrievanceIntakePage } from '@/src/pages/GrievanceIntakePage';
import { VoiceAssistantPage } from '@/src/pages/VoiceAssistantPage';
import { EvidenceUploadPage } from '@/src/pages/EvidenceUploadPage';
import { ProcessingPage } from '@/src/pages/ProcessingPage';
import { InvestigationResultsPage } from '@/src/pages/InvestigationResultsPage';
import { ComplaintReviewPage } from '@/src/pages/ComplaintReviewPage';
import { MyCasesPage } from '@/src/pages/MyCasesPage';
import { CaseDetailPage } from '@/src/pages/CaseDetailPage';
import { NotificationsPage } from '@/src/pages/NotificationsPage';
import { ProfileSettingsPage } from '@/src/pages/ProfileSettingsPage';
import { ResolutionSuccessPage } from '@/src/pages/ResolutionSuccessPage';
import { IntelligenceLabPage } from '@/src/pages/IntelligenceLabPage';
import { NotFoundPage } from '@/src/pages/NotFoundPage';

const ScrollToTop: React.FC = () => {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
};

export default function App() {
  return (
    <ErrorBoundary>
      <AppProvider>
        <BrowserRouter>
          <ScrollToTop />
          <Routes>
            {/* Screen 01: Public Landing Page */}
            <Route path="/" element={<LandingPage />} />

            {/* Screens 02–04: Live Firebase Auth, Verification & Multilingual Onboarding */}
            <Route path="/signup" element={<SignupPage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/verify-email" element={<VerifyEmailPage />} />
            <Route path="/onboarding" element={<OnboardingPage />} />

            {/* Screen 16: Separate AI Intelligence Lab */}
            <Route path="/lab" element={<IntelligenceLabPage />} />

            {/* Protected Workspace Routes (Require Verified Firebase Auth or Explicit Demo Mode) */}
            <Route element={<ProtectedRoute />}>
              {/* Screen 06: Immersive Full-Screen Midnight Voice Assistant */}
              <Route path="/app/voice" element={<VoiceAssistantPage />} />

              {/* Screens 05, 07–15: Authenticated Responsive Workspace Shell */}
              <Route path="/app" element={<AppShell />}>
                <Route index element={<HomePage />} />
                <Route path="intake" element={<GrievanceIntakePage />} />
                <Route path="evidence" element={<EvidenceUploadPage />} />
                <Route path="processing" element={<ProcessingPage />} />
                <Route path="investigation" element={<InvestigationResultsPage />} />
                <Route path="review" element={<ComplaintReviewPage />} />
                <Route path="cases" element={<MyCasesPage />} />
                <Route path="cases/:id" element={<CaseDetailPage />} />
                <Route path="updates" element={<NotificationsPage />} />
                <Route path="profile" element={<ProfileSettingsPage />} />
                <Route path="resolved" element={<ResolutionSuccessPage />} />
              </Route>
            </Route>

            {/* Branded Unavailable / 404 Page */}
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </BrowserRouter>
      </AppProvider>
    </ErrorBoundary>
  );
}
