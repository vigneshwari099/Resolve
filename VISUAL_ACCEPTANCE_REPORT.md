# Resolve — Visual Acceptance Report (Final Brand & Content Placement Correction)

**Date:** 2026-12-24  
**Preview URL:** `https://ais-dev-3hmfy3qspokatt6tmb7u3v-862665313784.asia-east1.run.app`

---

## 1. Honest Disclosure: Automated Browser Verification & Screenshots Unavailable

- **Environment Check Executed:** `which chromium chromium-browser google-chrome firefox playwright` confirmed **none** of these browser binaries are installed in this container runtime.
- Therefore, **live browser rendering, responsive pixel inspection, and before-and-after screenshots could NOT be executed automatically**, and **no browser verification has been claimed or fabricated**.
- **What WAS Verified Automatically (Code & Rendered SSR DOM Only):**
  - `tsc --noEmit` (0 errors) & `vite build` (clean production bundle).
  - `81/81` automated Vitest tests across 6 test files — including `12/12` rendered DOM branding regression tests verifying strictly 1 lockup per route, zero standalone `"Life, simplified."`, zero tagline-language concatenation, exact Landing hero DOM order, mutually exclusive desktop/mobile `AppShell` branding, and preserved `Resolve` + `Life, simplified.` across English/Tamil/Hindi.
  - Live HTTP `200` checks against port 3000 (`/`, `/login`, `/signup`, `/onboarding`, `/lab`, `/brand/resolve-logo.svg`, `/favicon.svg`, `/manifest.webmanifest`, `/api/sarvam/status` — 0 paid Sarvam API calls).
- **Untested in a Real Browser (Must Be Visually Verified Manually Before Phase 3):**
  - **Viewports:** `320px`, `375px`, `390px`, `768px`, `1024px`, `1280px`, `1440px`, `1920px`, plus short mobile/landscape viewport heights (`<= 568px` height).
  - **Themes:** Live Light and Midnight contrast, hairline borders, and focus ring visibility.
  - **Scripts & Fonts:** Live `Plus Jakarta Sans`, `Noto Sans Tamil`, and `Noto Sans Devanagari` rendering, diacritic clearance (`line-height: 1.65`), and button wrapping across English, தமிழ், and हिन्दी.
  - **Interactive States:** Mobile header drawer, `AuroraBloom` SVG animations, Voice Assistant `320px` header fit, Lab tab switching and horizontal benchmark table scrolling.
- **Automated SSR/Vitest/HTTP checks are NOT a substitute for visual acceptance.** Manual visual approval in a real browser is **mandatory before Phase 3**.

---

## 2. Manual Visual Inspection Guide (Journeys A–E)

### Journey A — Landing → Signup → Onboarding → Workspace
1. Open `/` at `1440px`, `1280px`, `768px`, `375px`, and `320px`:
   - Confirm sticky `72px` header renders `Resolve` + `Life, simplified.` directly beneath the wordmark on the left; `How it works`, `Languages`, `Privacy`, `Sign in` in the center; `Get Started` on the right (NO `AI Lab` in top nav).
   - Confirm hero opens cleanly with `Life is complicated.` / `Solutions shouldn't be.` (NO `"Life, simplified."` above `<h1>`, NO concatenation with `English · தமிழ் · हिन्दी`).
   - Confirm exact hero order below `<h1>`: `One conversation. Less paperwork. More peace of mind.` -> `Get Started` & `Try Voice Assistant` -> dedicated `Globe` + `"Available in 3 languages"` · `English · தமிழ் · हिन्दी` block -> `"For failed payments, delayed refunds and billing disputes."` -> `"You review and approve every draft before taking action."`.
   - Confirm `252px` `AuroraBloom`, readable sample preview cards, equal-height 3-step cards, uniform EN/TA/HI language cards with `Listen to sample`, accurate Midnight privacy copy, and plain-text footer (`Resolve · Consumer grievance resolution workspace` — NO duplicate footer `BrandLogo`).
2. Click `Get Started` → `/onboarding`:
   - **Step 1:** Confirm strictly **1** centered stacked `Resolve` + `Life, simplified.` lockup (NO header logo, NO standalone tagline, NO redundant footer). Switch to `தமிழ்` and `हिन्दी` to verify `"Life, simplified."` remains canonical and regional diacritics render cleanly at `320px`–`390px`.
   - **Step 2:** Click `Continue`. Confirm **1** compact header lockup (`Resolve` + `Life, simplified.`) + `Step 2 of 2`, `144px` `AuroraBloom`, `"Built for calm, transparent resolution."`, 3 accurate benefits, and `Start with Voice` stacked above `Open Workspace` on narrow mobile screens (aligned right on desktop).
3. Inspect `/signup`, `/login`, and `/verify-email`:
   - Confirm single horizontal `primary` lockup (`Resolve` + `Life, simplified.`), compact `max-w-[440px]` card keeping primary CTA visible above the fold, and `16px` mobile inputs without Safari focus zoom.

### Journey B — Workspace Home → Voice → Evidence → Complaint Review
1. Open `/app` (via Demo Mode or verified account) at desktop (`>= 1024px`) and mobile (`< 1024px`):
   - Confirm desktop sidebar renders `Resolve` + `Life, simplified.` while mobile header renders compact `Resolve` — never both simultaneously.
   - Confirm `"How can we help you today?"` greeting, `AuroraBloom`, 4 category cards, and Recent cases cards clearly distinguishing Demo Mode sample cases.
2. Open `/app/voice` at `320px`, `375px`, and `1440px`:
   - Confirm Midnight surface, single compact `Resolve` lockup with zero header collision at `320px`, explicit state labels (`Ready to listen` → `Ready for review`), and `Try Again` / `Retry Mic` + text fallback.
3. Open `/app/evidence` → `/app/processing` → `/app/investigation` → `/app/review` → `/app/resolved`:
   - Confirm zero page-level duplicate logos, honest `"No permanent cloud file storage"` & consent-gated Sarvam processing wording, zero raw JSON, and clear draft → approve → export → external submission separation.

### Journey C — My Cases → Case Detail → Notifications
1. Open `/app/cases`, `/app/cases/case-101`, and `/app/updates`:
   - Confirm uncluttered cards, chronological timeline, clear distinction between `Reported by you` and `Verified response`, and clean `Case not found` state on an unknown ID.

### Journey D — Settings → Language & Theme Switching
1. Open `/app/profile`:
   - Confirm zero duplicate bottom `BrandLogo` card and clean sections: `Account`, `Language`, `Appearance`, `Voice`, `Accessibility`, `Privacy` (containing secondary `AI Intelligence Lab` link).
   - Switch between Light and Midnight themes and across English, தமிழ், and हिन्दी verifying contrast, font loading, and zero clipping.

### Journey E — AI Intelligence Lab (4 Tabs) & Recovery Routes
1. Open `/lab` at `1440px` and `375px`:
   - Confirm sticky `72px` header renders single `Resolve` + `Life, simplified.` lockup (NO duplicate `| AI Intelligence Lab` subtitle beside the logo) and `Consumer Workspace` link on right.
   - **Tab 1 (`Overview`):** Verify 5 measured metric cards and 5 capability cards with zero truncated titles.
   - **Tab 2 (`Diagnostics`):** Verify all 9 checks default to collapsed; expand LLM (`₹2,400` INR) and TTS checks (verify audio size is NOT duplicated).
   - **Tab 3 (`Benchmarks`):** Verify Measured Connectivity Latency vs Planned Performance Targets separation and smooth horizontal scrolling on narrow mobile screens.
   - **Tab 4 (`AuroraBloom`):** Verify all 5 simulated states, amplitude slider, Light/Midnight preview, and reduced-motion toggle.
2. Open an invalid route (`/does-not-exist`):
   - Confirm single stacked `primary` `BrandLogo` inside the centered `NotFoundPage` recovery card.

---

## 3. Acceptance Sign-Off Status

- **Code, SSR DOM & Automated Verification Gate:** Passed (`81/81` tests, `tsc --noEmit`, `vite build`, HTTP `200`).
- **Visual Browser Acceptance Gate:** **PENDING — manual visual inspection & approval in a real browser required before Phase 3.**
