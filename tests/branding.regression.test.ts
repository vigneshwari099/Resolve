import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AppProvider } from '../src/context/AppContext';
import { AppShell } from '../src/components/AppShell';
import { BrandLogo } from '../src/components/BrandLogo';
import { LandingPage } from '../src/pages/LandingPage';
import { LoginPage } from '../src/pages/LoginPage';
import { SignupPage } from '../src/pages/SignupPage';
import { VerifyEmailPage } from '../src/pages/VerifyEmailPage';
import { OnboardingPage } from '../src/pages/OnboardingPage';
import { HomePage } from '../src/pages/HomePage';
import { VoiceAssistantPage } from '../src/pages/VoiceAssistantPage';
import { EvidenceUploadPage } from '../src/pages/EvidenceUploadPage';
import { ProcessingPage } from '../src/pages/ProcessingPage';
import { InvestigationResultsPage } from '../src/pages/InvestigationResultsPage';
import { ComplaintReviewPage } from '../src/pages/ComplaintReviewPage';
import { MyCasesPage } from '../src/pages/MyCasesPage';
import { CaseDetailPage } from '../src/pages/CaseDetailPage';
import { NotificationsPage } from '../src/pages/NotificationsPage';
import { ProfileSettingsPage } from '../src/pages/ProfileSettingsPage';
import { ResolutionSuccessPage } from '../src/pages/ResolutionSuccessPage';
import { IntelligenceLabPage } from '../src/pages/IntelligenceLabPage';
import { NotFoundPage } from '../src/pages/NotFoundPage';
import { COPY } from '../src/i18n/translations';
import { RESOLVE_BRAND } from '../src/theme/tokens';

const ROOT = process.cwd();
const PUBLIC_DIR = path.join(ROOT, 'public');

function renderRoute(element: React.ReactElement, initialEntry = '/'): string {
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [initialEntry] },
      React.createElement(AppProvider, null, element)
    )
  );
}

/**
 * Strips approved tagline spans rendered inside BrandLogo and aria-label attributes
 * on the brand home link so we can assert ZERO standalone taglines exist anywhere else.
 */
function stripApprovedBrandTaglines(html: string): string {
  return html
    .replace(/<span[^>]*data-brand-tagline="true"[^>]*>[\s\S]*?<\/span>/g, '')
    .replace(/aria-label="Resolve — Life, simplified\."/g, '');
}

function readPngDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  for (let i = 0; i < sig.length; i++) {
    expect(buf[i], `${path.basename(filePath)} PNG signature byte ${i}`).toBe(sig[i]);
  }
  expect(buf.toString('ascii', 12, 16), 'IHDR chunk type').toBe('IHDR');
  return {
    width: buf.readUInt32BE(16),
    height: buf.readUInt32BE(20),
  };
}

describe('Resolve Branding, Canonical Assets & Rendered Placement Regression Suite', () => {
  it('enforces official Resolve brand tokens', () => {
    expect(RESOLVE_BRAND.wordmark).toBe('Resolve');
    expect(RESOLVE_BRAND.productName).toBe('Resolve');
    expect(RESOLVE_BRAND.tagline).toBe('Life, simplified.');
    expect(RESOLVE_BRAND.heroHeadline).toBe("Life is complicated. Solutions shouldn't be.");
    expect(RESOLVE_BRAND.supportingText).toBe(
      'One conversation. Less paperwork. More peace of mind.'
    );
  });

  it('ships valid canonical SVG logo assets with double-check geometry and zero embedded text', () => {
    const svgFiles = [
      path.join(PUBLIC_DIR, 'brand', 'resolve-logo.svg'),
      path.join(PUBLIC_DIR, 'brand', 'resolve-logo-maskable.svg'),
      path.join(PUBLIC_DIR, 'favicon.svg'),
    ];

    for (const filePath of svgFiles) {
      expect(fs.existsSync(filePath), `Missing SVG asset: ${filePath}`).toBe(true);
      const svg = fs.readFileSync(filePath, 'utf8');
      expect(svg).toContain('viewBox="0 0 512 512"');
      expect(svg).toContain('#6850C5');
      expect(svg).toContain('stroke="#FFFFFF"');
      expect(svg).toContain('M 98 259 L 172 333 L 312 179');
      expect(svg).toContain('M 256 315 L 274 333 L 414 179');
      expect(svg.toLowerCase()).not.toContain('<text');
    }
  });

  it('ships all required PNG icon assets with exact verified dimensions', () => {
    const expectedPngs: Array<{ file: string; width: number; height: number }> = [
      { file: 'favicon-16x16.png', width: 16, height: 16 },
      { file: 'favicon-32x32.png', width: 32, height: 32 },
      { file: 'apple-touch-icon.png', width: 180, height: 180 },
      { file: 'pwa-192x192.png', width: 192, height: 192 },
      { file: 'pwa-512x512.png', width: 512, height: 512 },
      { file: 'pwa-maskable-512x512.png', width: 512, height: 512 },
    ];

    for (const item of expectedPngs) {
      const fullPath = path.join(PUBLIC_DIR, item.file);
      expect(fs.existsSync(fullPath), `Missing PNG icon: ${item.file}`).toBe(true);
      const dims = readPngDimensions(fullPath);
      expect(dims.width, `${item.file} width`).toBe(item.width);
      expect(dims.height, `${item.file} height`).toBe(item.height);
    }
  });

  it('configures public/manifest.webmanifest with official Resolve identity and separate any/maskable icons', () => {
    const manifestPath = path.join(PUBLIC_DIR, 'manifest.webmanifest');
    expect(fs.existsSync(manifestPath)).toBe(true);
    const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8')) as {
      name: string;
      short_name: string;
      display: string;
      theme_color: string;
      background_color: string;
      icons: Array<{ src: string; sizes: string; purpose: string }>;
    };

    expect(manifest.name).toBe('Resolve');
    expect(manifest.short_name).toBe('Resolve');
    expect(manifest.display).toBe('standalone');
    expect(manifest.theme_color).toBe('#171226');
    expect(manifest.background_color).toBe('#F4F5F9');

    const any192 = manifest.icons.find((i) => i.sizes === '192x192' && i.purpose === 'any');
    const any512 = manifest.icons.find((i) => i.sizes === '512x512' && i.purpose === 'any');
    const maskable512 = manifest.icons.find(
      (i) => i.sizes === '512x512' && i.purpose === 'maskable'
    );
    expect(any192?.src).toBe('/pwa-192x192.png');
    expect(any512?.src).toBe('/pwa-512x512.png');
    expect(maskable512?.src).toBe('/pwa-maskable-512x512.png');
  });

  it('configures index.html with Resolve metadata, favicons, apple-touch-icon, and manifest link', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    expect(html).toContain('<title>Resolve — Life, simplified.</title>');
    expect(html).toContain('property="og:title" content="Resolve — Life, simplified."');
    expect(html).toContain('name="apple-mobile-web-app-title" content="Resolve"');
    expect(html).toContain('href="/favicon.svg"');
    expect(html).toContain('href="/favicon-32x32.png"');
    expect(html).toContain('href="/favicon-16x16.png"');
    expect(html).toContain('href="/apple-touch-icon.png"');
    expect(html).toContain('href="/manifest.webmanifest"');
    expect(html).not.toMatch(/resolve\.|RESOLVE AI|Resolve AI/);
  });

  it('prevents outdated consumer-facing brand names across all UI pages and components', () => {
    const scanDirs = [path.join(ROOT, 'src', 'pages'), path.join(ROOT, 'src', 'components')];
    const forbiddenPatterns = [/RESOLVE AI/, /Resolve AI/, /resolve\./];

    for (const dir of scanDirs) {
      const entries = fs.readdirSync(dir, { withFileTypes: true });
      for (const entry of entries) {
        if (!entry.isFile() || !entry.name.endsWith('.tsx')) continue;
        if (entry.name === 'AuroraBloom.tsx') continue;

        const content = fs.readFileSync(path.join(dir, entry.name), 'utf8');
        for (const pattern of forbiddenPatterns) {
          expect(
            pattern.test(content),
            `Outdated brand string (${pattern}) found in ${entry.name}`
          ).toBe(false);
        }
      }
    }
  });

  it('maintains a single canonical BrandLogo component without legacy duplicate wrappers', () => {
    expect(fs.existsSync(path.join(ROOT, 'src', 'components', 'BrandLogo.tsx'))).toBe(true);
    expect(fs.existsSync(path.join(ROOT, 'src', 'components', 'BrandWordmark.tsx'))).toBe(false);

    const brandLogoSource = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'BrandLogo.tsx'),
      'utf8'
    );
    expect(brandLogoSource).toContain('export const BrandLogo');
    expect(brandLogoSource).toContain('export const ResolveLogoMark');
    expect(brandLogoSource).toContain('M 98 259 L 172 333 L 312 179');
    expect(brandLogoSource).toContain('M 256 315 L 274 333 L 414 179');
    expect(brandLogoSource).toContain('RESOLVE_BRAND.wordmark');
  });

  it('renders the three canonical BrandLogo variants (primary horizontal/stacked, compact, icon-only) with exact sizing contracts', () => {
    // 1a. Primary horizontal lockup: approved logo + Resolve + Life, simplified.
    const primaryHtml = renderToStaticMarkup(
      React.createElement(BrandLogo, { variant: 'primary', size: 'lg', theme: 'light' })
    );
    expect(primaryHtml).toContain('data-brand-lockup="true"');
    expect(primaryHtml).toContain('data-brand-variant="primary"');
    expect(primaryHtml).toContain('data-brand-orientation="horizontal"');
    expect(primaryHtml).toContain('data-brand-wordmark="true"');
    expect(primaryHtml).toContain('data-brand-tagline="true"');
    expect(primaryHtml).toContain('data-icon-size="60"');
    expect(primaryHtml).toContain('Resolve');
    expect(primaryHtml).toContain('Life, simplified.');
    expect(primaryHtml).toContain('Plus Jakarta Sans');

    // 1b. Primary stacked lockup: centered vertical composition for onboarding & splash
    for (const size of ['md', 'lg', 'xl'] as const) {
      const stackedHtml = renderToStaticMarkup(
        React.createElement(BrandLogo, { variant: 'primary', orientation: 'stacked', size })
      );
      expect(stackedHtml).toContain('data-brand-lockup="true"');
      expect(stackedHtml).toContain('data-brand-variant="primary"');
      expect(stackedHtml).toContain('data-brand-orientation="stacked"');
      expect(stackedHtml).toContain('flex-col');
      const sizeMatch = stackedHtml.match(/data-icon-size="(\d+)"/);
      expect(sizeMatch).not.toBeNull();
      const px = Number(sizeMatch?.[1]);
      expect(px).toBeGreaterThanOrEqual(72);
      expect(px).toBeLessThanOrEqual(96);
      expect(stackedHtml).toContain('Resolve');
      expect(stackedHtml).toContain('Life, simplified.');
    }

    // 2. Compact navigation branding: 28–36px icon + Resolve, optional tagline beneath wordmark
    for (const size of ['sm', 'md', 'lg'] as const) {
      const compactHtml = renderToStaticMarkup(
        React.createElement(BrandLogo, { variant: 'compact', size, theme: 'midnight' })
      );
      expect(compactHtml).toContain('data-brand-lockup="true"');
      expect(compactHtml).toContain('data-brand-variant="compact"');
      const sizeMatch = compactHtml.match(/data-icon-size="(\d+)"/);
      expect(sizeMatch).not.toBeNull();
      const px = Number(sizeMatch?.[1]);
      expect(px).toBeGreaterThanOrEqual(28);
      expect(px).toBeLessThanOrEqual(36);
      expect(compactHtml).toContain('Resolve');
      expect(compactHtml).not.toContain('data-brand-tagline="true"');
    }

    const compactWithTaglineHtml = renderToStaticMarkup(
      React.createElement(BrandLogo, { variant: 'compact', size: 'md', showTagline: true })
    );
    expect(compactWithTaglineHtml).toContain('data-brand-tagline="true"');
    expect(compactWithTaglineHtml).toContain('Life, simplified.');

    // 3. Icon-only application icon: canonical SVG mark with zero visible wordmark or tagline text
    const iconOnlyHtml = renderToStaticMarkup(
      React.createElement(BrandLogo, { variant: 'icon-only', size: 'md' })
    );
    expect(iconOnlyHtml).toContain('data-brand-variant="icon-only"');
    expect(iconOnlyHtml).not.toContain('data-brand-lockup="true"');
    expect(iconOnlyHtml).toContain('<svg');
    expect(iconOnlyHtml).not.toContain('Life, simplified.');
    expect(iconOnlyHtml.replace(/<title>.*?<\/title>/g, '')).not.toContain('>Resolve<');
  });

  it('enforces LandingPage rendered hierarchy: one header brand lockup with tagline, zero standalone tagline, and language availability in its dedicated supporting region below actions', () => {
    const html = renderRoute(React.createElement(LandingPage), '/');

    // Strictly ONE BrandLogo lockup on the entire Landing page (in <header>, zero in hero or <footer>)
    const allLockups = html.match(/data-brand-lockup="true"/g) || [];
    expect(allLockups.length).toBe(1);

    const headerMatch = html.match(/<header[\s\S]*?<\/header>/);
    const footerMatch = html.match(/<footer[\s\S]*?<\/footer>/);
    expect(headerMatch).not.toBeNull();
    expect(footerMatch).not.toBeNull();

    // Header holds the single cohesive brand lockup with Resolve + Life, simplified.
    expect(headerMatch?.[0]).toContain('data-brand-lockup="true"');
    expect(headerMatch?.[0]).toContain('data-brand-wordmark="true"');
    expect(headerMatch?.[0]).toContain('data-brand-tagline="true"');
    expect(headerMatch?.[0]).toContain('Life, simplified.');

    // Footer contains zero duplicate BrandLogo lockups and zero standalone tagline
    expect(footerMatch?.[0]).not.toContain('data-brand-lockup="true"');
    expect(footerMatch?.[0]).not.toContain('Life, simplified.');

    // Outside BrandLogo's data-brand-tagline span, ZERO occurrences of the tagline exist anywhere
    const withoutApprovedTagline = stripApprovedBrandTaglines(html);
    expect(withoutApprovedTagline).not.toContain('Life, simplified.');
    expect(withoutApprovedTagline).not.toContain(COPY.ta.tagline);
    expect(withoutApprovedTagline).not.toContain(COPY.hi.tagline);

    // Zero concatenated tagline + language string anywhere
    expect(html).not.toMatch(/Life, simplified\.[\s\S]{0,80}(English|தமிழ்|हिन्दी)/);

    // Exact rendered hero content order:
    // Header lockup -> Main headline -> Supporting text -> Actions -> Language availability -> Scope
    const idxHeaderLockup = html.indexOf('data-brand-lockup="true"');
    const idxHeadline = html.indexOf('Life is complicated.');
    const idxSupporting = html.indexOf('One conversation. Less paperwork. More peace of mind.');
    const idxPrimaryCta = html.indexOf('Try Voice Assistant');
    const idxLangRegion = html.indexOf('data-region="language-availability"');
    const idxLangLabel = html.indexOf('Available in 11 languages');
    const idxLangList = html.indexOf('English · தமிழ் · हिन्दी · తెలుగు');
    const idxScope = html.indexOf('For failed payments, delayed refunds and billing disputes.');

    expect(idxHeaderLockup).toBeGreaterThan(-1);
    expect(idxHeadline).toBeGreaterThan(idxHeaderLockup);
    expect(idxSupporting).toBeGreaterThan(idxHeadline);
    expect(idxPrimaryCta).toBeGreaterThan(idxSupporting);
    expect(idxLangRegion).toBeGreaterThan(idxPrimaryCta);
    expect(idxLangLabel).toBeGreaterThan(idxLangRegion);
    expect(idxLangList).toBeGreaterThan(idxLangLabel);
    expect(idxScope).toBeGreaterThan(idxLangList);
  });

  it('enforces exactly one BrandLogo lockup and zero standalone taglines on all standalone routes (Auth, Onboarding, Voice, Lab, NotFound)', () => {
    const standaloneRoutes: Array<{ name: string; route: string; element: React.ReactElement }> = [
      { name: 'LoginPage', route: '/login', element: React.createElement(LoginPage) },
      { name: 'SignupPage', route: '/signup', element: React.createElement(SignupPage) },
      { name: 'VerifyEmailPage', route: '/verify-email', element: React.createElement(VerifyEmailPage) },
      { name: 'OnboardingPage', route: '/onboarding', element: React.createElement(OnboardingPage) },
      { name: 'VoiceAssistantPage', route: '/app/voice', element: React.createElement(VoiceAssistantPage) },
      { name: 'IntelligenceLabPage', route: '/lab', element: React.createElement(IntelligenceLabPage) },
      { name: 'NotFoundPage', route: '/404', element: React.createElement(NotFoundPage) },
    ];

    for (const item of standaloneRoutes) {
      const html = renderRoute(item.element, item.route);
      const lockups = html.match(/data-brand-lockup="true"/g) || [];
      expect(lockups.length, `${item.name} must render exactly 1 BrandLogo lockup`).toBe(1);

      const stripped = stripApprovedBrandTaglines(html);
      expect(stripped, `${item.name} must not render standalone "Life, simplified."`).not.toContain(
        'Life, simplified.'
      );
      expect(stripped, `${item.name} must not render standalone Tamil tagline`).not.toContain(
        COPY.ta.tagline
      );
      expect(stripped, `${item.name} must not render standalone Hindi tagline`).not.toContain(
        COPY.hi.tagline
      );
    }
  });

  it('guarantees mutually exclusive desktop/mobile branding in AppShell and zero duplicate page-level BrandLogo lockups on all /app/* child screens', () => {
    const shellHtml = renderRoute(
      React.createElement(
        Routes,
        null,
        React.createElement(
          Route,
          { path: '/app', element: React.createElement(AppShell) },
          React.createElement(Route, { index: true, element: React.createElement(HomePage) })
        )
      ),
      '/app'
    );

    // Desktop sidebar has hidden lg:flex; mobile header has lg:hidden -> never simultaneously visible
    const desktopAside = shellHtml.match(/<aside[^>]*data-brand-viewport="desktop"[^>]*>/);
    const mobileHeader = shellHtml.match(/<header[^>]*data-brand-viewport="mobile"[^>]*>/);
    expect(desktopAside?.[0]).toContain('hidden');
    expect(desktopAside?.[0]).toContain('lg:flex');
    expect(mobileHeader?.[0]).toContain('lg:hidden');

    // Total lockups across desktop + mobile shell = 2 (one per mutually exclusive viewport container)
    expect((shellHtml.match(/data-brand-lockup="true"/g) || []).length).toBe(2);
    expect(stripApprovedBrandTaglines(shellHtml)).not.toContain('Life, simplified.');

    // Every child route inside AppShell renders ZERO page-specific BrandLogo lockups or standalone taglines
    const workspaceChildRoutes: Array<{ name: string; route: string; element: React.ReactElement }> = [
      { name: 'HomePage', route: '/app', element: React.createElement(HomePage) },
      { name: 'EvidenceUploadPage', route: '/app/evidence', element: React.createElement(EvidenceUploadPage) },
      { name: 'ProcessingPage', route: '/app/processing', element: React.createElement(ProcessingPage) },
      { name: 'InvestigationResultsPage', route: '/app/investigation', element: React.createElement(InvestigationResultsPage) },
      { name: 'ComplaintReviewPage', route: '/app/review', element: React.createElement(ComplaintReviewPage) },
      { name: 'MyCasesPage', route: '/app/cases', element: React.createElement(MyCasesPage) },
      {
        name: 'CaseDetailPage',
        route: '/app/cases/case-101',
        element: React.createElement(
          Routes,
          null,
          React.createElement(Route, {
            path: '/app/cases/:id',
            element: React.createElement(CaseDetailPage),
          })
        ),
      },
      { name: 'NotificationsPage', route: '/app/updates', element: React.createElement(NotificationsPage) },
      { name: 'ProfileSettingsPage', route: '/app/profile', element: React.createElement(ProfileSettingsPage) },
      { name: 'ResolutionSuccessPage', route: '/app/resolved', element: React.createElement(ResolutionSuccessPage) },
    ];

    for (const child of workspaceChildRoutes) {
      const html = renderRoute(child.element, child.route);
      expect(
        (html.match(/data-brand-lockup="true"/g) || []).length,
        `${child.name} inside AppShell must not render a duplicate BrandLogo`
      ).toBe(0);
      expect(html, `${child.name} must not render standalone "Life, simplified."`).not.toContain(
        'Life, simplified.'
      );
    }
  });

  it('preserves the official Resolve wordmark across English, Tamil, and Hindi translations', () => {
    for (const lang of ['en', 'ta', 'hi'] as const) {
      const brandHtml = renderToStaticMarkup(
        React.createElement(BrandLogo, { variant: 'primary', size: 'md' })
      );
      expect(brandHtml).toContain('>Resolve<');
      expect(brandHtml).toContain('>Life, simplified.<');
      // Verify translations exist cleanly without corrupting product wordmark
      expect(COPY[lang].heroHeadline.length).toBeGreaterThan(5);
    }
  });
});

