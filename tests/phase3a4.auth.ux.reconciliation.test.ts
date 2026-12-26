import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import type { GrievanceCase } from '@/src/data/syntheticDemoData';
import type { PersistedIntakeSummary } from '@/src/types/grievanceIntake';
import { AppProvider } from '@/src/context/AppContext';
import { APP_LANGUAGES } from '@/src/i18n/languages';
import {
  ACCOUNT_UI_TRANSLATIONS,
  getAccountUiTranslations,
  getDuplicateTranslations,
  getTranslations,
} from '@/src/i18n/translations';
import {
  computeDashboardCaseMetrics,
  computeReliableDuplicateLockId,
  findDuplicateCaseGroups,
  isCaseArchivableDuplicateDraft,
  isReliableTransactionReference,
  normalizeTransactionReference,
} from '@/src/lib/duplicateDetection';
import {
  extractUserFirstName,
  getUserInitials,
  sanitizeDisplayName,
  validateDisplayName,
} from '@/src/lib/userDisplay';
import { LandingPage } from '@/src/pages/LandingPage';
import { LoginPage } from '@/src/pages/LoginPage';
import { SignupPage } from '@/src/pages/SignupPage';
import { IntelligenceLabPage } from '@/src/pages/IntelligenceLabPage';

const ROOT = process.cwd();

function readSrc(relativePath: string): string {
  return readFileSync(resolve(ROOT, relativePath), 'utf-8');
}

function makeIntake(
  overrides: Partial<PersistedIntakeSummary> = {}
): PersistedIntakeSummary {
  return {
    schemaVersion: '2026-04-01',
    category: overrides.category || 'Failed Payment',
    subcategory: null,
    preferredLanguage: 'en',
    originalDescription: 'UPI payment of ₹2,499 failed at Demo Online Store.',
    translatedDescription: null,
    merchant: 'Demo Online Store',
    transactionReference: null,
    amountPaise: 249900,
    expectedAmountPaise: null,
    currency: 'INR',
    relevantDates: {
      transactionDate: '2026-04-10',
      refundRequestDate: null,
      purchaseDate: null,
      billingPeriod: null,
      promisedTimeline: null,
    },
    confirmedFacts: {},
    missingInformation: [],
    previousResolutionAttempts: null,
    desiredOutcome: 'Full refund',
    confirmedAt: '2026-04-10T10:00:00.000Z',
    ...overrides,
  };
}

function makeCase(overrides: Partial<GrievanceCase> = {}): GrievanceCase {
  return {
    id: overrides.id || 'case-default',
    referenceCode: overrides.referenceCode || 'RS-2026-100001',
    title: overrides.title || 'Failed Payment — Demo Online Store',
    merchant: overrides.merchant ?? 'Demo Online Store',
    category: overrides.category || 'Failed Payment',
    disputedAmount: overrides.disputedAmount ?? 2499,
    disputedAmountPaise: overrides.disputedAmountPaise ?? 249900,
    status: overrides.status || 'Action Needed',
    lifecycleStage: overrides.lifecycleStage || 'draft_prepared',
    createdAt: overrides.createdAt || '2026-04-10',
    updatedAt: overrides.updatedAt || '2026-04-12',
    nextDeadline: overrides.nextDeadline || 'Review draft',
    summary: overrides.summary || 'Payment of ₹2,499 debited but order marked failed.',
    authority: overrides.authority || 'RBI CMS / NPCI',
    evidence: overrides.evidence || [],
    timeline: overrides.timeline || [],
    isSyntheticDemo: overrides.isSyntheticDemo ?? false,
    ...overrides,
  };
}

describe('Phase 3A.4 — Duplicate Reconciliation Root Causes (RS-2026-397678 / RS-2026-684359 / RS-2026-879227)', () => {
  it('1. Rejects non-reference strings (Resolve case IDs, amounts, dates, disclaimers) from being treated as reliable UTRs', () => {
    expect(isReliableTransactionReference('RS-2026-397678')).toBe(false);
    expect(isReliableTransactionReference('RS-2026-684359')).toBe(false);
    expect(isReliableTransactionReference('₹2,499')).toBe(false);
    expect(isReliableTransactionReference('INR 2499')).toBe(false);
    expect(isReliableTransactionReference('24 Dec 2026')).toBe(false);
    expect(isReliableTransactionReference('24/12/2026')).toBe(false);
    expect(isReliableTransactionReference('2026-12-24')).toBe(false);
    expect(isReliableTransactionReference("I don't have the UTR for 2499")).toBe(false);
    expect(isReliableTransactionReference('UNKNOWN')).toBe(false);
    expect(isReliableTransactionReference('Not provided')).toBe(false);

    // Real bank UTR / transaction reference MUST remain reliable (label prefix & channel noise stripped)
    expect(isReliableTransactionReference('UTR412345678901')).toBe(true);
    expect(isReliableTransactionReference('412345678901')).toBe(true);
    expect(normalizeTransactionReference('UTR 4123-4567-8901 (UPI)')).toBe('412345678901');
  });

  it('2. Detects RS-2026-397678 and RS-2026-684359 when structuredIntake.merchant is UNKNOWN placeholder', () => {
    const cRetained = makeCase({
      id: 'doc-684359',
      referenceCode: 'RS-2026-684359',
      merchant: 'Demo Online Store',
      structuredIntake: makeIntake({
        merchant: 'UNKNOWN',
        transactionReference: 'UNKNOWN',
      }),
    });
    const cLegacy = makeCase({
      id: 'doc-397678',
      referenceCode: 'RS-2026-397678',
      merchant: 'Demo Online Store',
      structuredIntake: makeIntake({
        merchant: 'Demo Online Store',
        transactionReference: '',
      }),
    });
    const cArchived = makeCase({
      id: 'doc-879227',
      referenceCode: 'RS-2026-879227',
      merchant: 'Demo Online Store',
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      duplicateOfCaseId: 'doc-684359',
    });

    const groups = findDuplicateCaseGroups([cLegacy, cRetained, cArchived]);
    expect(groups).toHaveLength(1);
    expect(groups[0].recommendedKeepCaseId).toBe('doc-684359');
    expect(groups[0].cases.map((c) => c.referenceCode).sort()).toEqual([
      'RS-2026-397678',
      'RS-2026-684359',
    ]);
    expect(groups[0].caseDetails['doc-684359'].retainedArchivedRefs).toEqual(['RS-2026-879227']);
  });

  it('3. Detects RS-2026-397678 and RS-2026-684359 even when one holds a date/amount/case-ID in transactionReference', () => {
    const cRetained = makeCase({
      id: 'doc-684359',
      referenceCode: 'RS-2026-684359',
      structuredIntake: makeIntake({
        transactionReference: 'UTR409876543210',
      }),
    });
    const cLegacy = makeCase({
      id: 'doc-397678',
      referenceCode: 'RS-2026-397678',
      structuredIntake: makeIntake({
        transactionReference: 'RS-2026-397678',
      }),
    });
    const cArchived = makeCase({
      id: 'doc-879227',
      referenceCode: 'RS-2026-879227',
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      duplicateOfCaseId: 'doc-684359',
    });

    const groups = findDuplicateCaseGroups([cLegacy, cRetained, cArchived]);
    expect(groups).toHaveLength(1);
    expect(groups[0].missingReferenceCount).toBe(1);
    expect(groups[0].recommendedKeepCaseId).toBe('doc-684359');
  });

  it('4. Surfaces legacy_mismatched_reference review when RS-2026-684359 anchors archived RS-2026-879227 and RS-2026-397678 has a different legacy reference', () => {
    const cRetained = makeCase({
      id: 'doc-684359',
      referenceCode: 'RS-2026-684359',
      structuredIntake: makeIntake({
        transactionReference: 'UTR998877665544',
      }),
    });
    const cLegacy = makeCase({
      id: 'doc-397678',
      referenceCode: 'RS-2026-397678',
      structuredIntake: makeIntake({
        transactionReference: 'ORD-DEMO-249901',
      }),
    });
    const cArchived = makeCase({
      id: 'doc-879227',
      referenceCode: 'RS-2026-879227',
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      duplicateOfCaseId: 'doc-684359',
    });

    const groups = findDuplicateCaseGroups([cLegacy, cRetained, cArchived]);
    expect(groups).toHaveLength(1);
    expect(groups[0].matchKind).toBe('legacy_mismatched_reference');
    expect(groups[0].recommendedKeepCaseId).toBe('doc-684359');
    const archivable = groups[0].cases.filter(
      (c) => c.id !== groups[0].recommendedKeepCaseId && isCaseArchivableDuplicateDraft(c)
    );
    expect(archivable.map((c) => c.referenceCode)).toEqual(['RS-2026-397678']);

    // Dashboard metrics before vs after user-approved archival of RS-2026-397678
    const beforeMetrics = computeDashboardCaseMetrics([cLegacy, cRetained, cArchived]);
    expect(beforeMetrics.activeCount).toBe(2);
    expect(beforeMetrics.archivedCount).toBe(1);
    expect(beforeMetrics.disputedTotalPaise).toBe(499800);

    const cLegacyArchived: GrievanceCase = {
      ...cLegacy,
      status: 'Archived',
      lifecycleStage: 'archived_duplicate',
      duplicateOfCaseId: 'doc-684359',
    };
    const afterMetrics = computeDashboardCaseMetrics([cLegacyArchived, cRetained, cArchived]);
    expect(afterMetrics.activeCount).toBe(1);
    expect(afterMetrics.archivedCount).toBe(2);
    expect(afterMetrics.disputedTotalPaise).toBe(249900);
    expect(findDuplicateCaseGroups([cLegacyArchived, cRetained, cArchived])).toHaveLength(0);
  });

  it('5. Does NOT falsely flag two genuinely separate legitimate transactions with distinct 12-digit UTRs', () => {
    const tx1 = makeCase({
      id: 'doc-sep-1',
      referenceCode: 'RS-2026-111111',
      structuredIntake: makeIntake({
        transactionReference: '412345678901',
      }),
    });
    const tx2 = makeCase({
      id: 'doc-sep-2',
      referenceCode: 'RS-2026-222222',
      structuredIntake: makeIntake({
        transactionReference: '498765432109',
      }),
    });

    expect(findDuplicateCaseGroups([tx1, tx2])).toHaveLength(0);
  });
});

describe('Phase 3A.4 — Personalized Greeting, Name Validation & Avatar Initials', () => {
  it('6. Extracts real first name and rejects generic/placeholder labels', () => {
    expect(extractUserFirstName('Vigneshwari Subramanian')).toBe('Vigneshwari');
    expect(extractUserFirstName('Aarav Sharma (Demo)')).toBe('Aarav');
    expect(extractUserFirstName('Priya')).toBe('Priya');
    expect(extractUserFirstName('Guest')).toBeNull();
    expect(extractUserFirstName('Resolve User')).toBeNull();
    expect(extractUserFirstName('user@example.com')).toBeNull();
    expect(extractUserFirstName('')).toBeNull();
    expect(extractUserFirstName(undefined)).toBeNull();
  });

  it('7. Computes crisp 1-2 character initials and validates display name within Firestore bounds', () => {
    expect(getUserInitials('Vigneshwari Subramanian', 'v@example.com')).toBe('VS');
    expect(getUserInitials('Vigneshwari', 'v@example.com')).toBe('V');
    expect(getUserInitials('Guest', 'vigneshwari@example.com')).toBe('V');
    expect(getUserInitials('', '')).toBe('R');

    expect(sanitizeDisplayName('  Vigneshwari   K  ')).toBe('Vigneshwari K');
    expect(validateDisplayName('')).toEqual({ ok: false, reason: 'required' });
    expect(validateDisplayName('A')).toEqual({ ok: false, reason: 'length' });
    expect(validateDisplayName('A'.repeat(81))).toEqual({ ok: false, reason: 'length' });
    expect(validateDisplayName('Vigneshwari K')).toEqual({
      ok: true,
      value: 'Vigneshwari K',
    });
  });
});

describe('Phase 3A.4 — Auth-Aware Public & Workspace Surfaces + Security Safeguards', () => {
  it('8. Logged-out LandingPage, LoginPage, SignupPage, and IntelligenceLabPage render cleanly without auth-loading deadlock', () => {
    const landingHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/'] },
        React.createElement(AppProvider, null, React.createElement(LandingPage))
      )
    );
    expect(landingHtml).toContain('Sign In');
    expect(landingHtml).toContain('Get Started');
    expect(landingHtml).not.toContain('data-testid="landing-account-menu"');

    const loginHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/login'] },
        React.createElement(AppProvider, null, React.createElement(LoginPage))
      )
    );
    expect(loginHtml).toContain('Continue with Google');

    const signupHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/signup'] },
        React.createElement(AppProvider, null, React.createElement(SignupPage))
      )
    );
    expect(signupHtml).toContain('Continue with Google');

    const labHtml = renderToStaticMarkup(
      React.createElement(
        MemoryRouter,
        { initialEntries: ['/lab'] },
        React.createElement(AppProvider, null, React.createElement(IntelligenceLabPage))
      )
    );
    expect(labHtml).toContain('Sign In');
    expect(labHtml).not.toContain('data-testid="lab-account-menu"');
  });

  it('9. Auth-aware navigation, AccountMenu, direct sign-out redirect to /, and zero unlocked fallback writes are intact', () => {
    const landingSrc = readSrc('src/pages/LandingPage.tsx');
    expect(landingSrc).toContain('AccountMenu');
    expect(landingSrc).toContain('authLoading');
    expect(landingSrc).toContain('at.myWorkspace');
    expect(landingSrc).toContain('at.openWorkspace');

    const accountMenuSrc = readSrc('src/components/AccountMenu.tsx');
    expect(accountMenuSrc).toContain("navigate('/', { replace: true })");
    expect(accountMenuSrc).toContain('/app/profile#account');
    expect(accountMenuSrc).toContain('/app/profile#settings');
    expect(accountMenuSrc).toContain('ArrowDown');
    expect(accountMenuSrc).toContain('Escape');

    const appShellSrc = readSrc('src/components/AppShell.tsx');
    expect(appShellSrc).toContain('sidebar-account-menu');
    expect(appShellSrc).toContain('mobile-header-account-menu');

    const profileSrc = readSrc('src/pages/ProfileSettingsPage.tsx');
    expect(profileSrc).toContain('id="account"');
    expect(profileSrc).toContain('id="settings"');
    expect(profileSrc).toContain('updateDisplayName');
    expect(profileSrc).toContain("navigate('/', { replace: true })");

    const loginSrc = readSrc('src/pages/LoginPage.tsx');
    const signupSrc = readSrc('src/pages/SignupPage.tsx');
    expect(loginSrc).toContain('import.meta.env.DEV && googleError.code');
    expect(signupSrc).toContain('import.meta.env.DEV && googleError.code');

    const repoSrc = readSrc('src/services/firestoreRepository.ts');
    expect(repoSrc).not.toContain('executeAtomicCommit(false)');

    const rulesSrc = readSrc('firestore.rules');
    expect(rulesSrc).toContain("'displayName'");
    expect(rulesSrc).toContain('isValidDuplicateArchiveUpdate');
  });

  it('10. Account isolation: duplicate lock hashes are strictly user-salted per UID', () => {
    const lockUserA = computeReliableDuplicateLockId(
      'user-uid-alpha',
      'Failed Payment',
      'UTR412345678901'
    );
    const lockUserB = computeReliableDuplicateLockId(
      'user-uid-beta',
      'Failed Payment',
      'UTR412345678901'
    );
    expect(lockUserA).toBeTruthy();
    expect(lockUserB).toBeTruthy();
    expect(lockUserA).not.toBe(lockUserB);
  });
});

describe('Phase 3A.4 — Complete 11-Language Localization Coverage', () => {
  it('11. All 11 supported languages provide complete native-script AccountMenu, greeting, profile, and duplicate review copy', () => {
    expect(APP_LANGUAGES).toHaveLength(11);
    const englishKeys = Object.keys(ACCOUNT_UI_TRANSLATIONS.en).sort();

    for (const lang of APP_LANGUAGES) {
      const dict = getAccountUiTranslations(lang);
      const t = getTranslations(lang);
      const dt = getDuplicateTranslations(lang);

      expect(Object.keys(dict).sort()).toEqual(englishKeys);
      for (const [key, value] of Object.entries(dict)) {
        expect(typeof value, `${lang}.${key} must be string`).toBe('string');
        expect(value.trim().length, `${lang}.${key} must be non-empty`).toBeGreaterThan(0);
      }

      // Required interpolation tokens preserved in every language
      expect(dict.helloUserTemplate, `${lang}.helloUserTemplate`).toContain('{name}');
      expect(dict.matchingRecordsCount, `${lang}.matchingRecordsCount`).toContain('{count}');
      expect(dict.approveArchiveStatement, `${lang}.approveArchiveStatement`).toContain(
        '{archiveRefs}'
      );
      expect(dict.approveArchiveStatement, `${lang}.approveArchiveStatement`).toContain('{keepRef}');
      expect(dict.archivedSuccessSingle, `${lang}.archivedSuccessSingle`).toContain('{keepRef}');
      expect(dict.archivedSuccessPlural, `${lang}.archivedSuccessPlural`).toContain('{count}');
      expect(dict.archivedSuccessPlural, `${lang}.archivedSuccessPlural`).toContain('{keepRef}');
      expect(dict.alreadyArchivedNote, `${lang}.alreadyArchivedNote`).toContain('{keepRef}');

      // Existing dictionaries remain intact for all 11 languages
      expect(t.home.greeting.trim().length).toBeGreaterThan(0);
      expect(dt.legacyMissingRefBadge.trim().length).toBeGreaterThan(0);
    }
  });
});
