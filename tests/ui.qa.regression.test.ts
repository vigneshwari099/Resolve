import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import {
  formatConsumerError,
  formatLifecycleStage,
  formatTimelineActorLabel,
  formatWorkspaceSyncCopy,
} from '@/src/lib/consumerLabels';
import { COPY } from '@/src/i18n/translations';
import { AURORA_BLOOM_SPEC } from '@/src/theme/tokens';
import { AppProvider } from '@/src/context/AppContext';
import { AuroraBloom } from '@/src/components/AuroraBloom';
import { BrandLogo } from '@/src/components/BrandLogo';
import { StateCard } from '@/src/components/ui/StateCard';
import { LandingPage } from '@/src/pages/LandingPage';
import { LoginPage } from '@/src/pages/LoginPage';
import { SignupPage } from '@/src/pages/SignupPage';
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

const ROOT = process.cwd();

function readFile(relPath: string): string {
  return fs.readFileSync(path.join(ROOT, relPath), 'utf8');
}

const CONSUMER_FILES = [
  'src/pages/LandingPage.tsx',
  'src/pages/SignupPage.tsx',
  'src/pages/LoginPage.tsx',
  'src/pages/VerifyEmailPage.tsx',
  'src/pages/OnboardingPage.tsx',
  'src/pages/HomePage.tsx',
  'src/pages/GrievanceIntakePage.tsx',
  'src/pages/VoiceAssistantPage.tsx',
  'src/pages/EvidenceUploadPage.tsx',
  'src/pages/ProcessingPage.tsx',
  'src/pages/InvestigationResultsPage.tsx',
  'src/pages/ComplaintReviewPage.tsx',
  'src/pages/MyCasesPage.tsx',
  'src/pages/CaseDetailPage.tsx',
  'src/pages/NotificationsPage.tsx',
  'src/pages/ProfileSettingsPage.tsx',
  'src/pages/ResolutionSuccessPage.tsx',
  'src/pages/NotFoundPage.tsx',
  'src/components/AppShell.tsx',
  'src/components/ProtectedRoute.tsx',
  'src/components/ErrorBoundary.tsx',
];

const FORBIDDEN_CONSUMER_PATTERNS: { label: string; regex: RegExp }[] = [
  { label: 'Phase 1/2/2B/3 developer tag', regex: /\bPhase\s+[123][A-Z]?\b/i },
  { label: 'firestore.rules reference', regex: /firestore\.rules/i },
  { label: 'firestore.indexes reference', regex: /firestore\.indexes/i },
  { label: 'Cloud Firestore infrastructure label', regex: /Cloud Firestore/i },
  { label: 'Spark no-cost architecture jargon', regex: /Spark no-cost/i },
  { label: 'base64 technical jargon', regex: /\bbase64\b/i },
  { label: 'SHA-256 technical jargon', regex: /SHA-256/i },
  { label: 'server RAM technical jargon', regex: /server RAM/i },
  { label: 'SARVAM_API_KEY env var', regex: /SARVAM_API_KEY/ },
  { label: 'Raw Sarvam model ID', regex: /\b(saaras:v3|bulbul:v3|sarvam-vision-v1|mayura:v1|Sarvam-105B)\b/ },
  { label: 'Raw unknown_error string', regex: /\bunknown_error\b/ },
  { label: 'Lorem ipsum placeholder', regex: /Lorem ipsum/i },
  { label: 'TODO/FIXME marker', regex: /\b(TODO|FIXME)\b/ },
  { label: 'Raw object stringify artifact', regex: /\[object Object\]/ },
];

describe('Phase 2C.2 — Consumer Label & Error Sanitization', () => {
  it('maps all internal lifecycle stage enums to clean consumer labels', () => {
    expect(formatLifecycleStage('draft_prepared')).toBe('Draft ready');
    expect(formatLifecycleStage('user_approved')).toBe('Approved by you');
    expect(formatLifecycleStage('exported_for_submission')).toBe('Exported for submission');
    expect(formatLifecycleStage('submission_reported_by_user')).toBe('Submission recorded');
    expect(formatLifecycleStage('response_received_user_reported')).toBe('Response reported by you');
    expect(formatLifecycleStage('user_confirmed_resolution')).toBe('Resolution confirmed by you');
    expect(formatLifecycleStage('closed')).toBe('Closed');
    expect(formatLifecycleStage(undefined)).toBeNull();
  });

  it('maps raw permission, network, and unknown errors to friendly consumer copy', () => {
    expect(formatConsumerError('permission-denied')).toBe(
      'You do not currently have access to this information.'
    );
    expect(formatConsumerError('network-error')).toBe('Unable to connect. Please try again.');
    expect(formatConsumerError('Cloud Firestore denied by firestore.rules')).toBe(
      'You do not currently have access to this information.'
    );
    expect(formatConsumerError('unknown_error')).toBe(
      'Unable to complete this action right now. Please try again.'
    );
  });

  it('keeps workspace sync status messages free of infrastructure jargon', () => {
    for (const status of ['idle', 'checking', 'ready', 'permission_denied', 'offline'] as const) {
      const copy = formatWorkspaceSyncCopy(status, false);
      const combined = `${copy.label} ${copy.title} ${copy.detail}`;
      expect(combined).not.toMatch(/Cloud Firestore|firestore\.rules|unknown_error|Phase/i);
    }
  });

  it('distinguishes user-reported vs verified timeline actors clearly', () => {
    expect(formatTimelineActorLabel('Merchant', 'user_reported_merchant')).toEqual({
      label: 'Merchant',
      distinction: 'Reported by you',
      tone: 'merchant_reported',
    });
    expect(formatTimelineActorLabel('Merchant', 'independently_verified_merchant')).toEqual({
      label: 'Merchant',
      distinction: 'Verified response',
      tone: 'verified',
    });
    expect(formatTimelineActorLabel('You', 'user')).toEqual({
      label: 'You',
      distinction: 'Recorded by you',
      tone: 'user',
    });
    expect(formatTimelineActorLabel('Resolve')).toEqual({
      label: 'Resolve',
      distinction: 'Case guidance',
      tone: 'resolve',
    });
  });
});

describe('Phase 2C.2 — Zero Developer/Technical Leakage on Consumer Screens', () => {
  it('ensures zero forbidden technical/dev patterns appear in any consumer screen or shell', () => {
    for (const file of CONSUMER_FILES) {
      const content = readFile(file);
      for (const { label, regex } of FORBIDDEN_CONSUMER_PATTERNS) {
        expect(content, `${file} must not expose ${label}`).not.toMatch(regex);
      }
    }
  });

  it('ensures getWorkflowStages() in sarvam.ts exposes zero model IDs or Phase tags', () => {
    const sarvamFile = readFile('src/services/sarvam.ts');
    const stagesIdx = sarvamFile.indexOf('getWorkflowStages()');
    expect(stagesIdx).toBeGreaterThan(-1);
    const stagesBlock = sarvamFile.slice(stagesIdx);
    expect(stagesBlock).not.toMatch(/saaras:v3|sarvam-vision-v1|mayura:v1|Sarvam-105B|Phase\s+[123]/i);
  });

  it('ensures IntelligenceLabPage keeps diagnostics sanitized and hides env var names', () => {
    const lab = readFile('src/pages/IntelligenceLabPage.tsx');
    expect(lab).not.toContain('SARVAM_API_KEY');
    expect(lab).not.toContain('Phase 2B');
    expect(lab).not.toContain('22.5° radial · state=');
    expect(lab).toContain('Server-side credentials isolated');
    expect(lab).toContain('probeConfirmed');
  });
});

describe('Phase 2C.2 — Layout, Accessibility & Integrity Safeguards', () => {
  it('removes global body overflow-x: hidden and sets Midnight focus ring, anchor offset, and regional script line-height', () => {
    const css = readFile('src/index.css');
    expect(css).not.toMatch(/body\s*\{[^}]*overflow-x:\s*hidden/);
    expect(css).toContain('min-height: 100dvh');
    expect(css).toMatch(/html\.dark\s+\*?:focus-visible/);
    expect(css).toContain('#C5B5FF');
    expect(css).toContain('line-height: 1.68');
    expect(css).toContain('scroll-margin-top: 5rem');
  });

  it('enforces 16px mobile input font-size on shared Input and Textarea components to prevent iOS zoom', () => {
    const inputSrc = readFile('src/components/ui/input.tsx');
    expect(inputSrc).toContain('text-base sm:text-[15px]');
  });

  it('guards ResolutionSuccessPage so unresolved cases never show Resolution Success', () => {
    const resolvedPage = readFile('src/pages/ResolutionSuccessPage.tsx');
    expect(resolvedPage).toContain("cases.filter((c) => c.status === 'Resolved')");
    expect(resolvedPage).not.toMatch(/\|\|\s*cases\[0\]/);
  });

  it('prevents CaseDetailPage from silently falling back to cases[0] for unknown IDs', () => {
    const detailPage = readFile('src/pages/CaseDetailPage.tsx');
    expect(detailPage).toContain('id ? cases.find((c) => c.id === id) : cases[0]');
    expect(detailPage).toContain('formatLifecycleStage');
  });

  it('enforces Demo vs Live separation on InvestigationResultsPage', () => {
    const invPage = readFile('src/pages/InvestigationResultsPage.tsx');
    expect(invPage).toContain('isDemoMode');
    expect(invPage).toContain('LIVE_MISSING_CHECKLIST');
  });

  it('enforces 44px mobile touch targets on EvidenceUploadPage file removal buttons', () => {
    const evPage = readFile('src/pages/EvidenceUploadPage.tsx');
    expect(evPage).toContain('min-h-[44px] min-w-[44px]');
  });

  it('preserves AuroraBloom 16-petal specification and 5 approved states unchanged', () => {
    expect(AURORA_BLOOM_SPEC.petalCount).toBe(16);
    expect(AURORA_BLOOM_SPEC.angleStepDegrees).toBe(22.5);
    expect(AURORA_BLOOM_SPEC.states).toEqual([
      'idle',
      'listening',
      'processing',
      'speaking',
      'completed',
    ]);
  });

  it('provides authentic English, Tamil, and Hindi translations across all copy sections', () => {
    expect(COPY.en.tagline).toBe('Life, simplified.');
    expect(COPY.ta.heroHeadline).toMatch(/[\u0B80-\u0BFF]/);
    expect(COPY.hi.heroHeadline).toMatch(/[\u0900-\u097F]/);
    expect(COPY.en.tryVoicePreview).toBe('Try Voice Assistant');
    expect(COPY.ta.tryVoicePreview).toMatch(/[\u0B80-\u0BFF]/);
    expect(COPY.hi.tryVoicePreview).toMatch(/[\u0900-\u097F]/);
  });
});

describe('Phase 2C.3 — Product Experience, Brand Consistency & Navigation Refinements', () => {
  const renderPage = (element: React.ReactElement, initialEntry = '/') =>
    renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [initialEntry] },
        React.createElement(AppProvider, null, element)
      )
    );

  it('renders LandingPage with cohesive header brand lockup, clean consumer nav, separate language availability block, 3-step cards, and accurate privacy copy', () => {
    const html = renderPage(React.createElement(LandingPage), '/');
    const headerMatch = html.match(/<header[\s\S]*?<\/header>/);
    expect(headerMatch).not.toBeNull();
    expect(headerMatch?.[0]).toContain('data-brand-tagline="true"');
    expect(headerMatch?.[0]).toContain('Life, simplified.');
    expect(headerMatch?.[0]).not.toContain('AI Lab');
    expect(headerMatch?.[0]).not.toContain('AI Intelligence Lab');
    expect(html).toContain('data-region="language-availability"');
    expect(html).toContain('Available in 11 languages');
    expect(html).toContain('For failed payments, delayed refunds and billing disputes.');
    expect(html).toContain('AI Intelligence Lab'); // Available in footer secondary links
    expect(html).toContain('Illustrative workspace example');
    expect(html).toContain('Tell us what happened');
    expect(html).toContain('Organize the evidence');
    expect(html).toContain('Review, approve and track');
    expect(html).toContain('Always in your control');
    expect(html).toContain('transmitted temporarily only with your consent');
    expect(html).toContain('Listen to sample');
    expect(html).not.toContain('Human-in-the-loop');
    expect(html).not.toContain('(en-IN)');
    expect(html).not.toContain('(ta-IN)');
    expect(html).not.toContain('(hi-IN)');
    expect(html).not.toContain('Original receipts remain on your device');
  });

  it('renders OnboardingPage Step 1 with exactly one BrandLogo lockup and no standalone card tagline or redundant footer', () => {
    const html = renderPage(React.createElement(OnboardingPage), '/onboarding');
    const brandMatches = html.match(/data-brand-variant="/g) || [];
    expect(brandMatches.length).toBe(1);
    expect(html).toContain('data-brand-variant="primary"');
    expect(html).toContain('data-brand-orientation="stacked"');
    expect(html).toContain('Step 1 of 2');
    expect(html).toContain('Choose your language');
    expect(html).not.toContain('Resolve · Life, simplified.');
  });

  it('renders IntelligenceLabPage as a structured four-tab workspace with Overview, Diagnostics, Benchmarks, and AuroraBloom', () => {
    const html = renderPage(React.createElement(IntelligenceLabPage), '/lab');
    const headerMatch = html.match(/<header[\s\S]*?<\/header>/);
    expect(headerMatch?.[0]).toContain('data-brand-lockup="true"');
    expect(headerMatch?.[0]).not.toContain('AI Intelligence Lab');
    expect(html).toContain('AI Intelligence Lab');
    expect(html).toContain('role="tablist"');
    expect(html).toContain('Overview');
    expect(html).toContain('Diagnostics');
    expect(html).toContain('Benchmarks');
    expect(html).toContain('AuroraBloom');
    expect(html).toContain('Connected capabilities');
    expect(html).toContain('Successful synthetic tests');
    expect(html).toContain('Average measured latency');
    expect(html).not.toContain('category=Delayed Refund');
    expect(html).not.toContain('jobState=completed');
  });

  it('keeps AppShell consumer sidebar free of technical AI Intelligence Lab navigation', () => {
    const shellSrc = readFile('src/components/AppShell.tsx');
    const shortcutsSection = shellSrc.slice(
      shellSrc.indexOf('workspaceShortcuts'),
      shellSrc.indexOf('return (')
    );
    expect(shortcutsSection).not.toContain('/lab');
  });

  it('renders HomePage with calm consumer greeting and VoiceAssistantPage with explicit human state labels', () => {
    const homeHtml = renderPage(React.createElement(HomePage), '/app');
    expect(homeHtml).toContain('How can we help you today?');

    const voiceHtml = renderPage(React.createElement(VoiceAssistantPage), '/app/voice');
    expect(voiceHtml).toContain('Ready to listen');
  });

  it('renders LoginPage and SignupPage with compact above-the-fold layout and single primary brand lockup', () => {
    const loginHtml = renderPage(React.createElement(LoginPage), '/login');
    const signupHtml = renderPage(React.createElement(SignupPage), '/signup');
    expect((loginHtml.match(/data-brand-variant="/g) || []).length).toBe(1);
    expect((signupHtml.match(/data-brand-variant="/g) || []).length).toBe(1);
    expect(loginHtml).toContain('Continue with Google');
    expect(loginHtml).toContain('Sign In');
    expect(loginHtml).not.toContain('Real Firebase Authentication active');
    expect(signupHtml).toContain('Continue with Google');
    expect(signupHtml).toContain('Create Account');
    expect(signupHtml).not.toContain('Real Firebase Authentication active');
  });
});

describe('Phase 2C.3 — Rendered SSR DOM Verification (All 16 Screens + Core Components)', () => {
  const renderPage = (element: React.ReactElement, initialEntry = '/') =>
    renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: [initialEntry] },
        React.createElement(AppProvider, null, element)
      )
    );

  it('renders BrandLogo (all 3 canonical variants), AuroraBloom (all 5 states), and StateCard (all 4 variants) cleanly', () => {
    for (const variant of ['primary', 'compact', 'icon-only'] as const) {
      for (const theme of ['light', 'midnight'] as const) {
        const html = renderToStaticMarkup(React.createElement(BrandLogo, { variant, theme }));
        expect(html).toContain('<svg');
        expect(html).toContain(`data-brand-variant="${variant}"`);
        expect(html).not.toContain('undefined');
        expect(html).not.toContain('NaN');
      }
    }

    for (const state of AURORA_BLOOM_SPEC.states) {
      for (const surface of ['light', 'midnight'] as const) {
        const html = renderToStaticMarkup(
          React.createElement(AuroraBloom, { state, surface, reducedMotion: true })
        );
        expect(html).toContain('<svg');
        expect(html).not.toContain('NaN');
      }
    }

    for (const variant of ['loading', 'empty', 'unavailable', 'error'] as const) {
      const html = renderToStaticMarkup(
        React.createElement(StateCard, {
          variant,
          title: 'State Title',
          description: 'Helpful state description',
        })
      );
      expect(html).toContain('State Title');
      expect(html).toContain('Helpful state description');
    }
  });

  const SCREENS: { name: string; route: string; element: React.ReactElement }[] = [
    { name: 'LandingPage', route: '/', element: React.createElement(LandingPage) },
    { name: 'SignupPage', route: '/signup', element: React.createElement(SignupPage) },
    { name: 'LoginPage', route: '/login', element: React.createElement(LoginPage) },
    { name: 'VerifyEmailPage', route: '/verify-email', element: React.createElement(VerifyEmailPage) },
    { name: 'OnboardingPage', route: '/onboarding', element: React.createElement(OnboardingPage) },
    { name: 'HomePage', route: '/app', element: React.createElement(HomePage) },
    {
      name: 'GrievanceIntakePage',
      route: '/app/intake',
      element: React.createElement(GrievanceIntakePage),
    },
    { name: 'VoiceAssistantPage', route: '/app/voice', element: React.createElement(VoiceAssistantPage) },
    { name: 'EvidenceUploadPage', route: '/app/evidence', element: React.createElement(EvidenceUploadPage) },
    { name: 'ProcessingPage', route: '/app/processing', element: React.createElement(ProcessingPage) },
    {
      name: 'InvestigationResultsPage',
      route: '/app/investigation',
      element: React.createElement(InvestigationResultsPage),
    },
    {
      name: 'ComplaintReviewPage',
      route: '/app/review',
      element: React.createElement(ComplaintReviewPage),
    },
    { name: 'MyCasesPage', route: '/app/cases', element: React.createElement(MyCasesPage) },
    {
      name: 'CaseDetailPage (unknown ID)',
      route: '/app/cases/unknown-id-999',
      element: React.createElement(
        Routes,
        null,
        React.createElement(Route, {
          path: '/app/cases/:id',
          element: React.createElement(CaseDetailPage),
        })
      ),
    },
    {
      name: 'NotificationsPage',
      route: '/app/notifications',
      element: React.createElement(NotificationsPage),
    },
    {
      name: 'ProfileSettingsPage',
      route: '/app/profile',
      element: React.createElement(ProfileSettingsPage),
    },
    {
      name: 'ResolutionSuccessPage',
      route: '/app/resolved',
      element: React.createElement(ResolutionSuccessPage),
    },
    {
      name: 'IntelligenceLabPage',
      route: '/lab',
      element: React.createElement(IntelligenceLabPage),
    },
    { name: 'NotFoundPage', route: '/missing', element: React.createElement(NotFoundPage) },
  ];

  for (const screen of SCREENS) {
    it(`renders ${screen.name} via SSR with clean headings and zero leaked artifacts`, () => {
      const html = renderPage(screen.element, screen.route);
      expect(html.length).toBeGreaterThan(200);
      expect(html).toContain('<h1');
      expect(html).not.toContain('[object Object]');
      expect(html).not.toContain('NaN');
      expect(html).not.toMatch(/\bPhase\s+[123][A-Z]?\b/i);
      expect(html).not.toMatch(/firestore\.rules|SARVAM_API_KEY|RESOLVE AI|Lorem ipsum/i);
      if (screen.name === 'CaseDetailPage (unknown ID)') {
        expect(html).toContain('Case not found');
      }
      if (screen.name === 'ResolutionSuccessPage') {
        expect(html).toContain('No resolved case yet');
      }
    });
  }
});
