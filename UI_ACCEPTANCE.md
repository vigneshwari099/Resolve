# Resolve — UI Acceptance Checklist (Final Brand & Content Placement Correction)

**Date:** 2026-12-24  
**Scope:** Acceptance criteria for Phase 2C.3 + Final Brand Hierarchy, Content Placement & Complete Visual Audit.

---

## Automated & Code-Level Acceptance Criteria

| Criterion | Status | Evidence |
|---|---|---|
| Single canonical `BrandLogo.tsx` (`BrandWordmark.tsx` deleted); strictly **1** active `BrandLogo` lockup per rendered route; mutually exclusive desktop (`hidden lg:flex`) vs mobile (`lg:hidden`) `AppShell` branding | **PASS** | `src/components/BrandLogo.tsx`, `src/components/AppShell.tsx`, `tests/branding.regression.test.ts` (12/12) |
| `"Life, simplified."` appears exclusively inside `BrandLogo` directly beneath `Resolve` — zero standalone taglines, zero concatenation with `"English · தமிழ் · हिन्दी"`, zero localized tagline drift | **PASS** | `LandingPage.tsx`, `OnboardingPage.tsx`, `tests/branding.regression.test.ts` (12/12 rendered DOM checks across EN/TA/HI) |
| Exact Landing Page hierarchy: `72px` header (`Resolve` + `Life, simplified.` left; `How it works`, `Languages`, `Privacy`, `Sign in` center; `Get Started` right), hero order (`h1` -> supporting copy -> actions -> `Globe` + `"Available in 3 languages"` · `English · தமிழ் · हिन्दी` -> scope -> user-control reassurance), plain-text footer (no duplicate logo) | **PASS** | `src/pages/LandingPage.tsx`, `tests/branding.regression.test.ts`, `tests/ui.qa.regression.test.ts` |
| Root cause of external `"RESOLVE AI"` top banner confirmed outside app bundle without CSS hacks | **PASS** | Zero matches in `src/`, `index.html`, `manifest.webmanifest`; originates from AI Studio preview wrapper reading locked `/metadata.json` |
| Primary consumer navigation (`LandingPage` header + `AppShell` sidebar) free of technical `AI Intelligence Lab` link; `/lab` remains accessible via Profile & Settings, Landing footer, and Demo Walkthrough drawer | **PASS** | `LandingPage.tsx`, `AppShell.tsx`, `tests/ui.qa.regression.test.ts` |
| Onboarding Step 1 & Step 2 aligned: Step 1 single stacked primary logo with canonical `"Life, simplified."`; Step 2 compact header logo (`showTagline`), `144px` `AuroraBloom`, mobile-first primary CTA stacking (`flex-col-reverse sm:flex-row`) | **PASS** | `src/pages/OnboardingPage.tsx`, `tests/branding.regression.test.ts`, `tests/ui.qa.regression.test.ts` |
| Consumer workspace refined: Home greeting `"How can we help you today?"` + Recent cases cards; Voice Assistant `320px`-safe Midnight header + 5 human state labels + Demo-only simulated amplitude; Profile Settings 6 sections | **PASS** | `HomePage.tsx`, `VoiceAssistantPage.tsx`, `ProfileSettingsPage.tsx`, `tests/ui.qa.regression.test.ts` |
| Truthful privacy & processing disclosures across Landing, Onboarding, and Evidence Upload (`No permanent cloud file storage` + `Consent-gated processing`) | **PASS** | `LandingPage.tsx`, `OnboardingPage.tsx`, `EvidenceUploadPage.tsx`, `tests/ui.qa.regression.test.ts` |
| AI Intelligence Lab (`/lab`) 4-tab layout (`Overview`, `Diagnostics`, `Benchmarks`, `AuroraBloom`), single header lockup (`showTagline`, zero duplicate header title), mobile-scrollable benchmark tables, collapsed diagnostics accordion | **PASS** | `src/pages/IntelligenceLabPage.tsx`, `tests/branding.regression.test.ts`, `tests/ui.qa.regression.test.ts` |
| All 16 approved screens + auxiliary routes (`NotFoundPage`, `ProtectedRoute`, `ErrorBoundary`) render cleanly via SSR with `min-h-dvh` resilience and zero leaked dev artifacts | **PASS** | `tests/ui.qa.regression.test.ts` (40/40), `tests/branding.regression.test.ts` (12/12) |
| Live Firebase Auth, Firestore repository & security rules, `AuroraBloom` 16-petal geometry, and server-side Sarvam integration preserved intact | **PASS** | `npm test -- --run` (81/81 across 6 test files), `tsc --noEmit`, `vite build`, HTTP `200` on live routes |
| Zero paid Sarvam API calls triggered during UI/UX correction | **PASS** | Only cached `GET /api/sarvam/status` checked |

---

## Pending Manual Visual Sign-Off (Required Before Phase 3)

Because no headless browser binary (`chromium`/`chrome`/`firefox`/`playwright`) is installed in this container, final visual acceptance requires human browser verification across desktop (`1280px`–`1920px`), tablet (`768px`–`1024px`), mobile (`320px`–`390px`), short mobile/landscape heights, Light & Midnight themes, and English/Tamil/Hindi scripts:

- [ ] **Journey A — Landing & Onboarding (`/` → `/onboarding`):** Confirm `Resolve` + `Life, simplified.` sits inside the Landing top-left header lockup; confirm hero opens directly with `Life is complicated. / Solutions shouldn't be.` (NO misplaced tagline above `<h1>`, NO concatenated tagline+languages); confirm `Globe` + `"Available in 3 languages"` · `English · தமிழ் · हिन्दी` appears cleanly below the CTAs; confirm footer has no duplicate logo; confirm Onboarding Step 1 has strictly 1 stacked lockup with `"Life, simplified."` intact in EN/TA/HI and Step 2 has compact header lockup + `Start with Voice` first on mobile.
- [ ] **Journey B — Authentication (`/signup`, `/login`, `/verify-email`):** Verify `max-w-[440px]` above-the-fold CTA visibility, single horizontal `BrandLogo` with tagline directly below `Resolve`, and `16px` mobile typing without iOS zoom.
- [ ] **Journey C — Consumer Workspace (`/app`, `/app/voice`, `/app/evidence`, `/app/cases`, `/app/cases/:id`, `/app/processing`, `/app/investigation`, `/app/review`, `/app/updates`, `/app/resolved`):** Verify desktop sidebar shows `Resolve` + `Life, simplified.` while mobile header shows compact `Resolve` (never both simultaneously), Voice Midnight header fits cleanly at `320px`, and privacy copy accurately states consent-gated processing.
- [ ] **Journey D — Settings & Localization (`/app/profile`):** Verify zero duplicate bottom brand card, 6 organized settings sections, Light/Midnight contrast parity, and English/Tamil/Hindi script rendering (`1.65` line-height).
- [ ] **Journey E — AI Intelligence Lab (`/lab`) & Recovery Routes (`/404`):** Verify single header lockup (`Resolve` + `Life, simplified.`, no duplicate `AI Intelligence Lab` next to logo), 4 tabs, horizontal table scrolling on mobile benchmarks, and clean `/404` recovery card.

