# Resolve — Visual QA Report (Phase 2C.2)

**Date:** 2026-12-24  
**Scope:** Application-wide visual hierarchy, brand consistency, theme polarity, multilingual legibility, and diagnostic cleanliness across all 16 Resolve screens.

---

## Verification Methodology & Honest Limitation

- **Executed Automated Verification:**
  - Server-side React DOM rendering (`renderToStaticMarkup`) across all 16 screens + `VerifyEmailPage`, `NotFoundPage`, `BrandLogo` (4 variants × 2 themes), `AuroraBloom` (5 states × 2 surfaces), and `StateCard` (4 variants).
  - Source-level design system, typography, accessibility, and anti-leakage regression assertions (`tests/ui.qa.regression.test.ts` — 37 tests; `tests/branding.regression.test.ts` — 9 tests).
  - TypeScript strict validation (`tsc --noEmit`), Vite production build (`npm run build`), and live HTTP `200` checks against port 3000.
- **Not Executed (Environment Limitation):**
  - Headless browser pixel-diffing or automated screenshot capture was **not possible** because no browser binary (`chromium`, `google-chrome`, `firefox`) or `playwright` installation exists in this container.
  - Final pixel-level visual approval must be performed manually in the live browser preview.

---

## Screen-by-Screen Visual QA Status

| # | Screen / Route | Visual Refinements Verified | Theme Polarity (Light & Midnight) | Multilingual (EN/TA/HI) | Status |
|---|---|---|---|---|---|
| 1 | Landing Page (`/`) | Duplicate hero logo removed; `252px` `AuroraBloom`; `p-4` preview cards with sample caption; 3 equal-height step cards; clean language cards with `Listen to sample`; honest Midnight privacy block; mobile nav menu | Verified in SSR & classes | Verified (`1.65` line-height, zero locale codes) | Code Verified · Manual Visual Review Pending |
| 2 | Signup (`/signup`) | Compact `max-w-[440px]` card; primary `BrandLogo size="md"`; oversized security banner removed; `16px` mobile inputs; CTA positioned cleanly above fold | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 3 | Login (`/login`) | Compact `max-w-[440px]` card; primary `BrandLogo size="md"`; oversized security banner removed; `16px` mobile inputs; `Sign in` CTA above fold | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 4 | Onboarding (`/onboarding`) | Stacked `BrandLogo`, tightened vertical rhythm, `1.65` regional greeting line-height, accurate device-only copy | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 5 | Home Dashboard (`/app`) | Consistent `AppShell` navigation, `16px` mobile quick composer input, clean consumer labels | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 6 | Voice Assistant (`/app/voice`) | Frozen `AuroraBloom` 5-state showcase, transcript controls, bilingual/trilingual support | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 7 | Evidence Upload (`/app/evidence`) | `44px` file removal targets, `16px` mobile summary textarea, honest device-only storage indicators | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 8 | Processing (`/app/processing`) | Clean consumer workflow stage labels (zero Sarvam model IDs or phase tags) | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 9 | Investigation Results (`/app/investigation`) | Strict Demo vs Live separation, honest `Matched in sample receipt` copy, clear missing-item guidance | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 10 | Complaint Review (`/app/review`) | Explicit user review & approval controls, clean version badge, zero jargon | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 11 | My Cases (`/app/cases`) | Clean lifecycle labels (`Draft ready`, `Approved by you`, `Exported for submission`, etc.) | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 12 | Case Detail (`/app/cases/:id`) | Safe unknown-ID handling (`Case not found` state card), clear user-reported vs verified actor distinction | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 13 | Notifications (`/app/notifications`) | Friendly consumer labels, zero raw error enums | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 14 | Profile & Settings (`/app/profile`) | Renamed auto-masking toggle to `Personal detail redaction reminder`, Light/Midnight switcher, reduced motion & high-contrast options | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 15 | Resolution Success (`/app/resolved`) | Guarded so unresolved cases never show Resolution Success (`No resolved case yet`) | Verified | Verified | Code Verified · Manual Visual Review Pending |
| 16 | AI Intelligence Lab (`/lab`) | 5 measured overview cards, 5 uniform capability cards (`Test passed` / `Not tested` / `Unavailable` / `Test failed`), collapsible `Detailed Diagnostics` with structured INR/key-value parsing, separate `Planned Performance Targets (Illustrative)` with `WER` labels | Verified | Verified (`English, Tamil, Hindi`) | Code Verified · Manual Visual Review Pending |
| + | Verify Email (`/verify-email`) & 404 | Compact auth card alignment; clean `NotFoundPage` recovery route | Verified | Verified | Code Verified · Manual Visual Review Pending |

---

## Brand & Visual Freeze Compliance

- **Official brand:** `Resolve` + `Life, simplified.` across all 16 screens, HTML metadata, and PWA manifest.
- **Canonical logo:** Purple rounded-square double-check mark (`#6850C5` + `#FFFFFF`) preserved across `primary`, `compact`, `stacked`, and `icon-only` variants.
- **`AuroraBloom`:** Untouched 16-petal geometry (`22.5°` step) and 5 approved states (`idle`, `listening`, `processing`, `speaking`, `completed`).
- **Color palette:** Midnight `#171226`, Iris Purple `#6850C5`, Lavender `#C5B5FF`, Pearl `#F4F5F9`, Pure White `#FFFFFF`, Primary Text `#201C36`, Secondary Text `#827992`, Success `#27866A`.
