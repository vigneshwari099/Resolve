import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AppProvider } from '@/src/context/AppContext';
import { AppShell } from '@/src/components/AppShell';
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

function walkTsxFiles(dir: string): string[] {
  const results: string[] = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsxFiles(full));
    } else if (full.endsWith('.tsx')) {
      results.push(full);
    }
  }
  return results;
}

function renderWithApp(initialPath: string, element: React.ReactElement): string {
  return renderToStaticMarkup(
    React.createElement(
      AppProvider,
      null,
      React.createElement(
        MemoryRouter,
        { initialEntries: [initialPath] },
        React.createElement(Routes, null, React.createElement(Route, { path: '*', element }))
      )
    )
  );
}

describe('Phase 2E — Interactive Markup Validity & Zero Nested Interactive Elements', () => {
  it('contains zero nested <Button> or <button> inside <Link>, <NavLink>, or <a> in JSX source', () => {
    const violations: string[] = [];
    const files = walkTsxFiles(path.join(ROOT, 'src'));

    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      const linkBlocks = source.matchAll(/<(?:Link|NavLink|a\b)[\s\S]*?<\/(?:Link|NavLink|a)>/g);
      for (const match of linkBlocks) {
        if (/<Button\b|<button\b/.test(match[0])) {
          const line = source.slice(0, match.index ?? 0).split('\n').length;
          violations.push(`${path.relative(ROOT, file)}:${line}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  const RENDERED_SCREENS: { name: string; route: string; element: React.ReactElement }[] = [
    { name: 'LandingPage', route: '/', element: React.createElement(LandingPage) },
    { name: 'SignupPage', route: '/signup', element: React.createElement(SignupPage) },
    { name: 'LoginPage', route: '/login', element: React.createElement(LoginPage) },
    { name: 'VerifyEmailPage', route: '/verify-email', element: React.createElement(VerifyEmailPage) },
    { name: 'OnboardingPage', route: '/onboarding', element: React.createElement(OnboardingPage) },
    { name: 'HomePage', route: '/app', element: React.createElement(HomePage) },
    { name: 'GrievanceIntakePage', route: '/app/intake', element: React.createElement(GrievanceIntakePage) },
    { name: 'VoiceAssistantPage', route: '/app/voice', element: React.createElement(VoiceAssistantPage) },
    { name: 'EvidenceUploadPage', route: '/app/evidence', element: React.createElement(EvidenceUploadPage) },
    { name: 'ProcessingPage', route: '/app/processing', element: React.createElement(ProcessingPage) },
    {
      name: 'InvestigationResultsPage',
      route: '/app/investigation',
      element: React.createElement(InvestigationResultsPage),
    },
    { name: 'ComplaintReviewPage', route: '/app/review', element: React.createElement(ComplaintReviewPage) },
    { name: 'MyCasesPage', route: '/app/cases', element: React.createElement(MyCasesPage) },
    { name: 'CaseDetailPage', route: '/app/cases/case-101', element: React.createElement(CaseDetailPage) },
    { name: 'NotificationsPage', route: '/app/updates', element: React.createElement(NotificationsPage) },
    { name: 'ProfileSettingsPage', route: '/app/profile', element: React.createElement(ProfileSettingsPage) },
    {
      name: 'ResolutionSuccessPage',
      route: '/app/resolved',
      element: React.createElement(ResolutionSuccessPage),
    },
    { name: 'IntelligenceLabPage', route: '/lab', element: React.createElement(IntelligenceLabPage) },
    { name: 'NotFoundPage', route: '/does-not-exist', element: React.createElement(NotFoundPage) },
    { name: 'AppShell', route: '/app', element: React.createElement(AppShell) },
  ];

  for (const screen of RENDERED_SCREENS) {
    it(`renders ${screen.name} with zero nested <button> inside <a> or <a> inside <button>`, () => {
      const html = renderWithApp(screen.route, screen.element);
      expect(html).not.toMatch(/<a\b[^>]*>(?:(?!<\/a>)[\s\S])*?<button\b/i);
      expect(html).not.toMatch(/<button\b[^>]*>(?:(?!<\/button>)[\s\S])*?<a\b/i);
    });
  }
});

describe('Phase 2E — Route Registration & Target Consistency', () => {
  const REGISTERED_STATIC_ROUTES = new Set([
    '/',
    '/signup',
    '/login',
    '/verify-email',
    '/onboarding',
    '/lab',
    '/app',
    '/app/intake',
    '/app/voice',
    '/app/evidence',
    '/app/processing',
    '/app/investigation',
    '/app/review',
    '/app/cases',
    '/app/updates',
    '/app/profile',
    '/app/resolved',
  ]);

  it('registers all expected public and workspace routes in src/App.tsx', () => {
    const appSource = readFile('src/App.tsx');
    expect(appSource).toContain('path="/"');
    expect(appSource).toContain('path="/signup"');
    expect(appSource).toContain('path="/login"');
    expect(appSource).toContain('path="/verify-email"');
    expect(appSource).toContain('path="/onboarding"');
    expect(appSource).toContain('path="/lab"');
    expect(appSource).toContain('path="/app/voice"');
    expect(appSource).toContain('path="/app"');
    expect(appSource).toContain('path="intake"');
    expect(appSource).toContain('path="evidence"');
    expect(appSource).toContain('path="processing"');
    expect(appSource).toContain('path="investigation"');
    expect(appSource).toContain('path="review"');
    expect(appSource).toContain('path="cases"');
    expect(appSource).toContain('path="cases/:id"');
    expect(appSource).toContain('path="updates"');
    expect(appSource).toContain('path="profile"');
    expect(appSource).toContain('path="resolved"');
    expect(appSource).toContain('path="*"');
  });

  it('verifies every static Link target and navigate() path across src/ resolves to a registered route', () => {
    const files = walkTsxFiles(path.join(ROOT, 'src'));
    const invalidTargets: string[] = [];

    for (const file of files) {
      const source = fs.readFileSync(file, 'utf8');
      const matches = [
        ...source.matchAll(/\bto=["'](\/[^"'`#?]*)["']/g),
        ...source.matchAll(/\bnavigate\(\s*["'](\/[^"'`#?]*)["']/g),
      ];

      for (const m of matches) {
        const target = m[1];
        const isCaseDetail = /^\/app\/cases\/[A-Za-z0-9_-]+$/.test(target);
        if (!REGISTERED_STATIC_ROUTES.has(target) && !isCaseDetail) {
          invalidTargets.push(`${path.relative(ROOT, file)} -> ${target}`);
        }
      }
    }

    expect(invalidTargets).toEqual([]);
  });
});

describe('Phase 2E — Fixed Dashboard, Case, Evidence & Auth Interactions', () => {
  it('wires HomePage category cards and Start New Case to /app/intake without injecting demo text in live mode', () => {
    const homeSource = readFile('src/pages/HomePage.tsx');
    expect(homeSource).toContain("navigate('/app/intake'");
    expect(homeSource).toMatch(
      /const nextIssueText = isDemoMode \? userTyped \|\| demoPrompt : userTyped/
    );
    expect(homeSource).toContain('ALLOWED_EVIDENCE_MIME_TYPES');
    expect(homeSource).toContain('MAX_EVIDENCE_BYTES');

    const html = renderWithApp('/app', React.createElement(HomePage));
    expect(html).toContain('Failed Payment');
    expect(html).toContain('Delayed Refund');
    expect(html).toContain('Incorrect Billing');
    expect(html).toContain('Consumer Dispute');
    expect(html).toMatch(/<a[^>]*href="\/app\/cases"[^>]*>[\s\S]*View all cases[\s\S]*<\/a>/);
    expect(html).toMatch(/<a[^>]*href="\/app\/intake"[^>]*>[\s\S]*New Grievance[\s\S]*<\/a>/);
  });

  it('renders an interactive dispute category selector on EvidenceUploadPage', () => {
    const html = renderWithApp('/app/evidence', React.createElement(EvidenceUploadPage));
    expect(html).toContain('role="radiogroup"');
    expect(html).toContain('aria-label="Dispute category"');
    expect(html).toContain('Failed Payment');
    expect(html).toContain('Delayed Refund');
    expect(html).toContain('Incorrect Billing');
    expect(html).toContain('Consumer Dispute');
  });

  it('routes MyCasesPage New Grievance links cleanly to /app/intake', () => {
    const html = renderWithApp('/app/cases', React.createElement(MyCasesPage));
    const intakeLinks = html.match(/<a[^>]*href="\/app\/intake"[^>]*>[\s\S]*?New Grievance[\s\S]*?<\/a>/g) || [];
    expect(intakeLinks.length).toBeGreaterThanOrEqual(2);
  });

  it('populates draft context in CaseDetailPage before navigating on Prepare Follow-up Draft', () => {
    const detailSource = readFile('src/pages/CaseDetailPage.tsx');
    expect(detailSource).toContain('const handlePrepareFollowUp = () =>');
    expect(detailSource).toContain('setDraft((prev) =>');
    expect(detailSource).toContain(
      '`/app/review?caseId=${encodeURIComponent(currentCase.id)}&draftKind=follow_up`'
    );
    expect(detailSource).toContain('onClick={handlePrepareFollowUp}');
  });

  it('signs out unverified accounts before returning to /login when clicking Use another account', () => {
    const verifySource = readFile('src/pages/VerifyEmailPage.tsx');
    expect(verifySource).toMatch(/onClick=\{handleSignOut\}[\s\S]*t\.auth\.useAnotherAccount/);
    expect(verifySource).not.toMatch(/<Link[\s\S]*to="\/login"[\s\S]*useAnotherAccount/);
    const verifyHtml = renderWithApp('/verify-email', React.createElement(VerifyEmailPage));
    expect(verifyHtml).toMatch(/<button[^>]*>Use another account<\/button>/);
  });

  it('renders all AppShell primary navigation and quick action routes without nested buttons', () => {
    const html = renderWithApp('/app', React.createElement(AppShell));
    expect(html).toContain('href="/app"');
    expect(html).toContain('href="/app/cases"');
    expect(html).toContain('href="/app/updates"');
    expect(html).toContain('href="/app/profile"');
    expect(html).toContain('href="/app/voice"');
    expect(html).toContain('href="/app/evidence"');
  });
});
