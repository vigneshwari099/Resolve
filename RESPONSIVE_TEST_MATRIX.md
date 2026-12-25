# Resolve — Responsive Test Matrix (Phase 2C.3)

**Date:** 2026-12-24  
**Verification Basis:** Tailwind CSS breakpoint audit, CSS rules inspection (`src/index.css`), and SSR DOM structural verification (`tests/ui.qa.regression.test.ts` — 40/40, `tests/branding.regression.test.ts` — 9/9).  
**Honest Disclosure:** No headless browser binary (`chromium`/`firefox`/`playwright`) or physical mobile simulator is installed in this container; live visual viewport rendering requires manual confirmation in the AI Studio preview and on real mobile/desktop browsers.

---

## Breakpoint & Viewport Engineering Standards Applied

| Viewport Width | Device Class | Layout & Ergonomics Implemented | Code / SSR Verification | Live Browser Verification |
|---|---|---|---|---|
| `320px` | Ultra-compact mobile | Single-column stacking (`grid-cols-1`), collapsible Landing mobile nav menu (no `AI Lab` clutter), responsive `clamp()` hero typography (`34px` min with `text-wrap: balance`), `16px` (`text-base`) inputs, `min-w-0` flex children, horizontal scroll-safe 4-tab bar in `/lab` | Verified in CSS, components & SSR tests | Manual review pending |
| `360px` | Compact Android mobile | Single-column step, onboarding & language cards, `min-h-[44px]`/`min-h-[48px]` touch targets, `scroll-margin-top: 5rem`, bottom tab navigation (`AppShell`), Recent cases cards stack cleanly | Verified in CSS, components & SSR tests | Manual review pending |
| `390px` | Standard iOS mobile | `16px` mobile inputs preventing iOS Safari focus zoom, `252px` (`Landing`) & `144px` (`Onboarding Step 2`) `AuroraBloom` scale smoothly via `max-w-full`, balanced vertical spacing on auth & onboarding screens | Verified in CSS, components & SSR tests | Manual review pending |
| `430px` | Large mobile | Centered `max-w-[440px]` auth cards fit cleanly with natural scrolling (`min-h-dvh`), readable `p-4` preview cards and Voice state cards | Verified in CSS, components & SSR tests | Manual review pending |
| `768px` | Tablet portrait | `md:grid-cols-3` for "How Resolve Works" and Language cards, `sm:grid-cols-2` for Intelligence Lab overview & capability grids, consumer desktop header links active (`How it works`, `Languages`, `Privacy`, `Sign in`, `Get Started`) | Verified in CSS, components & SSR tests | Manual review pending |
| `1024px` | Tablet landscape / small laptop | `lg:grid-cols-12` Hero & Midnight Privacy grids, persistent consumer `AppShell` sidebar (`lg:pl-64`) with `Quick actions` (`Voice Assistant`, `Upload Evidence`), compact auth card keeps CTA above fold | Verified in CSS, components & SSR tests | Manual review pending |
| `1280px` | Standard laptop | `max-w-6xl` / `max-w-7xl` (`1200–1280px`) centered containers, 5-column Intelligence Lab overview cards, 4-tab bar inline without wrapping, spacious workspace layout | Verified in CSS, components & SSR tests | Manual review pending |
| `1440px` | Desktop | Hero heading reaches ~`58px`, balanced 2-column hero with centered `252px` `AuroraBloom`, crisp card rhythm without excessive whitespace | Verified in CSS, components & SSR tests | Manual review pending |
| `1920px` | Wide desktop | Max-width containers (`max-w-5xl`–`max-w-7xl`) prevent stretched line lengths and keep visual density anchored centrally | Verified in CSS, components & SSR tests | Manual review pending |
| Short Heights & Landscape (`568px`–`667px` height) | Viewport height & landscape resilience | Auth, Onboarding, Voice, and Workspace pages use `min-h-dvh` (never fixed `h-screen` clipping) so forms, `AuroraBloom`, and 4-tab panels scroll naturally in short or landscape viewports | Verified in CSS & components | Manual review pending |

---

## Screen-Specific Responsive Coverage

| Screen | Mobile (`320px`–`430px`) | Tablet (`768px`–`1024px`) | Desktop (`1280px`–`1440px`) | Key Phase 2C.3 Responsive Updates |
|---|---|---|---|---|
| Landing (`/`) | Collapsible clean consumer mobile nav menu, stacked hero & cards, full-width CTAs | 3-column steps & language cards, readable preview card | 12-column hero with `252px` `AuroraBloom`, balanced Midnight privacy grid | Removed `AI Lab` from header nav, restrained compact footer lockup, updated consent-gated privacy copy |
| Onboarding (`/onboarding`) | Step 1 single stacked `BrandLogo` + single-column `radiogroup` language cards; Step 2 `144px` `AuroraBloom` + stacked benefits & CTAs | Centered `max-w-2xl` (`672px`) card with `Step 1/2 of 2` progress bar | Balanced vertical rhythm with zero duplicate headers/footers | Removed duplicate logo/standalone tagline/footer; Step 2 redesigned with `AuroraBloom` & 3 concise benefits |
| Login, Signup & Verify Email (`/login`, `/signup`, `/verify-email`) | `16px` inputs, `min-h-[48px]` buttons, `44px` show-password button | Centered `max-w-[440px]` card | Compact vertical spacing keeps primary CTA above fold | Canonical `<BrandLogo variant="primary" size="md" />` single-lockup consistency |
| AI Intelligence Lab (`/lab`) | Scroll-safe 4-tab `role="tablist"` (`overflow-x-auto`), stacked overview/capability cards, collapsible diagnostics accordion, scroll-safe benchmarks table | 2-column capability & metric grid, inline 4-tab navigation | 5-column overview metrics, uniform non-truncating capability cards, 4 dedicated tabs (`Overview`, `Diagnostics`, `Benchmarks`, `AuroraBloom`) | Full 4-tab restructuring; all 9 diagnostic checks collapsed by default; deduplicated audio byte payload |
| Consumer Workspace (`/app`, `/app/voice`, `/app/evidence`, `/app/profile`) | Mobile top header + bottom navigation bar, `16px` inputs, `44px` action targets, stacked Recent cases & Voice state cards | Responsive 2-column grids for Recent cases & settings cards | Persistent consumer left sidebar (`AppShell`) without `AI Lab` + spacious content column | `"How can we help you today?"` + Recent cases on Home; 5 human state labels + retry actions on Voice; 6 organized settings sections without duplicate bottom logo on Profile |
| Error & Utility (`ProtectedRoute`, `ErrorBoundary`, `NotFoundPage`) | Centered single-column fallback card with `min-h-[48px]` action buttons | Centered `max-w-md` card | Clean viewport centering (`min-h-dvh`) | Canonical `<BrandLogo variant="primary" orientation="stacked" size="md" />` with zero duplicate logos or redundant footers |

