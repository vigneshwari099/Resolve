# Resolve — Screenshot-Based UI/UX Corrections (Phase 2C.2)

**Date:** 2026-12-24  
**Scope:** Direct visual, typographic, alignment, copy, and diagnostic refinements addressing the five review screenshots (Landing Hero, How Resolve Works, Languages & Privacy, AI Intelligence Lab, Login & Signup) plus application-wide consistency across all 16 Resolve screens.

---

## Global Finding: Top-of-Page `"RESOLVE AI"` Label

### Investigation
All application source files (`src/**`), HTML entry (`index.html`), PWA manifest (`public/manifest.webmanifest`), and project metadata (`metadata.json`) were inspected:
- Zero occurrences of `"RESOLVE AI"` exist in `index.html`, `public/manifest.webmanifest`, or any React page/component under `src/`.
- `/metadata.json` line 2 stores `"name": "RESOLVE AI"`.
- The Google AI Studio preview shell renders an external top wrapper bar outside the application `<iframe>` using the project name from `metadata.json`.

### Resolution & Constraint Disclosure
- **No CSS hacks** were added to attempt hiding the external AI Studio wrapper bar.
- Per AI Studio platform rules, `metadata.json` app names are locked after initial applet creation and cannot be renamed programmatically inside the build environment.
- Inside the Resolve application DOM, `<title>`, OpenGraph tags, PWA manifest, and all 16 screens exclusively display **`Resolve`** and **`Life, simplified.`** with the approved purple rounded-square double-check mark.
- When deployed outside the AI Studio preview wrapper (standalone hosting / custom domain), the external `"RESOLVE AI"` wrapper bar does not exist.

---

## Screenshot 1 — Landing Page Hero

### Identified Defects
1. **Redundant logo placement:** The hero section rendered a second large `Resolve` logo directly below the navigation header, creating brand repetition and pushing the headline downward.
2. **Excessive vertical whitespace:** Large top padding and the duplicate logo created awkward vertical emptiness above the fold.
3. **Hero visual prominence:** `AuroraBloom` in the hero preview card was smaller than ideal and felt visually overshadowed by surrounding padding.
4. **Small, cramped preview cards:** The evidence and complaint draft cards inside the hero preview used tiny text and tight padding, and did not explicitly clarify that the example figures (`₹2,400`) were illustrative sample data.
5. **Missing mobile navigation menu:** The top header lacked a responsive mobile menu toggle on smaller viewports.

### Implemented Corrections (`src/pages/LandingPage.tsx`)
- Removed the duplicate hero logo; preserved the clean compact `Resolve` logo (`variant="compact" size="md"`) in the `h-16` sticky header and kept the primary `BrandLogo` (`variant="primary" size="sm"`) in the footer.
- Restored a concise editorial kicker (`Life, simplified. · English · தமிழ் · हिन्दी`) and tightened hero vertical padding (`pt-8 sm:pt-10 lg:pt-12`) for crisp above-the-fold framing.
- Refined responsive display typography (`clamp(2.125rem, 4.4vw, 3.65rem)`, bold Plus Jakarta Sans) and aligned `Get Started` + `Try Voice Assistant` CTA buttons cleanly (`size="lg"`).
- Enlarged the hero `AuroraBloom` to `252px` (`w-full max-w-[252px]`) so the 16-petal animated centerpiece commands visual balance without altering its locked geometry or 5 animation states.
- Upgraded the Evidence and Complaint Draft preview cards to uniform `p-4` padding, `w-10 h-10` icon tiles, readable `text-sm` titles, `text-[13px]` supporting text, and an explicit caption: **`Illustrative workspace example · Sample figures only`**.
- Added an accessible responsive mobile navigation menu (`Menu`/`X` toggle, `aria-expanded`, `aria-controls`) in the landing header.

---

## Screenshot 2 — "How Resolve Works" Section

### Identified Defects
1. **Weak card framing:** The three process steps read as flat text columns without uniform visual boundaries or height alignment.
2. **Inconsistent visual rhythm:** Step markers, iconography, and vertical spacing lacked cohesive card structure across desktop and mobile viewports.
3. **Overstated capability wording:** Copy implied automated verification/redaction capabilities not yet active in the current build.

### Implemented Corrections (`src/pages/LandingPage.tsx`, `src/index.css`)
- Preserved the approved section headline: **"From frustrating dispute to clear resolution in three calm steps."**
- Built three equal-height elevated step cards (`grid-cols-1 md:grid-cols-3`, `flex flex-col h-full`, consistent `p-6 sm:p-7` padding) with uniform icon containers (`Mic`, `FileSearch`, `FileCheck2`), crisp step numbering (`Step 01`, `Step 02`, `Step 03`), and concise titles:
  - **Step 01:** `Tell us what happened`
  - **Step 02:** `Organize the evidence`
  - **Step 03:** `Review, approve and track`
- Replaced overstated claims with accurate consumer-first descriptions (device-only review, user-approved draft preparation, timeline tracking).
- Added `scroll-margin-top: 5rem` on `section[id]` in `src/index.css` so sticky header navigation links never obscure section headings.

---

## Screenshot 3 — Language Support & Privacy / User Control Sections

### Identified Defects
1. **Raw BCP-47 locale codes in consumer UI:** Language cards exposed `(en-IN)`, `(ta-IN)`, and `(hi-IN)` directly to consumers.
2. **Tight regional script line-height:** Tamil and Hindi sample copy needed more generous vertical breathing room (`1.65`) to avoid diacritic crowding.
3. **Non-interactive language preview:** Users could select a language but had no functional voice preview control on the card.
4. **Technical phrasing & overstated privacy copy:** The Midnight privacy section displayed engineering jargon (`"Human-in-the-loop by design"`) and claimed automatic sensitive-digit masking and exact source verification not yet implemented.
5. **Asymmetric Privacy CTA layout:** Action buttons lacked balanced visual hierarchy on the Midnight `#171226` canvas.

### Implemented Corrections (`src/pages/LandingPage.tsx`, `src/i18n/translations.ts`, `src/index.css`)
- Removed `(en-IN)`, `(ta-IN)`, and `(hi-IN)` from consumer-facing `regionLabel` values in `src/i18n/translations.ts` (replaced with `"Indian English · Voice and text"`, `"Tamil · Native script and voice"`, `"Hindi · Devanagari and voice"`) while retaining an internal `speechLocale` property strictly for speech/API calls.
- Raised regional line-height to `1.65` in `src/index.css` (`html[lang="ta"]`, `html[lang="hi"]`) and applied `leading-[1.65]` to multilingual card samples.
- Added functional browser `window.speechSynthesis` audio preview controls (`Listen to sample` / `Stop preview`) to each language card with an honest fallback status notice (`role="status"`) when speech synthesis is unavailable.
- In the Midnight `#171226` privacy section, preserved **"You stay in charge of every word, document, and submission."**, replaced `"Human-in-the-loop by design"` with **"Always in your control"**, removed unimplemented auto-masking/exact-verification claims, and balanced the two actions (`Explore Demo Workspace` primary + `Create Account` secondary) in a clean `lg:grid-cols-12` grid.

---

## Screenshot 4 — AI Intelligence Lab (`/lab`)

### Identified Defects
1. **Raw key=value diagnostic dumps:** Sanitized probe strings (`category=Delayed Refund, merchant=Synthetic Rail Express, amount=2400, urgency=high` and `jobState=completed, polls=1, extractedChars=400`) rendered directly in the main UI without formatting or currency units.
2. **Ambiguous status labels:** Technical enum labels and `"Verified"`-style phrasing risked blurring synthetic connectivity tests with production accuracy verification.
3. **Unlabeled benchmark percentages:** Values like `4.1%` and `5.4%` lacked explicit metric units (`Word Error Rate (WER)`) and were not visually separated clearly enough from actual live measurements.
4. **Dense, cluttered hierarchy:** Summary metrics, capability statuses, low-level HTTP diagnostics, and illustrative planning targets competed for attention at the same visual level.

### Implemented Corrections (`src/pages/IntelligenceLabPage.tsx`, `src/data/syntheticDemoData.ts`)
- Implemented a clean `h-16` sticky header with compact `Resolve` logo, subtle divider + `AI Intelligence Lab`, and `Consumer Workspace` link.
- Added **5 Actual Measured Overview Cards** derived strictly from live `serviceStatus` / `lastConnectivityReport`:
  1. Connected AI capabilities
  2. Live connectivity probes
  3. Average measured latency
  4. Supported languages
  5. Latest test timestamp
- Built **5 uniform Capability Cards** (`Speech recognition`, `Voice generation`, `Language reasoning`, `Translation`, `Document intelligence`) showing model name, unambiguous status badges (**`Test passed`**, **`Test failed`**, **`Not tested`**, **`Unavailable`**), human-readable languages (`English, Tamil, Hindi`), measured latency, and usage metrics.
- Moved low-level probe telemetry (HTTP status, endpoint, model ID, token/audio/page counts, and parsed fields) into a collapsible **`Detailed Diagnostics`** panel (`aria-expanded`).
- Built `formatProbeFields()` to convert raw key=value strings cleanly without modifying backend API contracts:
  - `category=Delayed Refund, merchant=Synthetic Rail Express, amount=2400, urgency=high` → `Category: Delayed Refund`, `Merchant: Synthetic Rail Express`, `Amount (INR): ₹2,400`, `Urgency: High`
  - `jobState=completed, polls=1, extractedChars=400` → `Document processing: Completed`, `Status checks: 1`, `Extracted characters: 400`
- Strictly separated **`Planned Performance Targets (Illustrative)`** into its own clearly badged section in `src/data/syntheticDemoData.ts` & `IntelligenceLabPage.tsx`, explicitly labeling `≤ 4.1% Word Error Rate (WER)`, `≤ 5.4% Word Error Rate (WER)`, `≤ 4.8% Word Error Rate (WER)`, and `MOS` as illustrative planning targets, and marking unbenchmarked Document/LLM targets honestly as `Illustrative target (not yet benchmarked)`.
- Preserved the verified signed-in confirmation guard (`probeConfirmed`) before running live synthetic probes and preserved the `AuroraBloom` State & Accessibility Inspector.

---

## Screenshot 5 — Login & Signup Screens (`/login`, `/signup`, `/verify-email`)

### Identified Defects
1. **Primary CTA pushed below the fold:** Oversized vertical header spacing combined with a large multi-line security banner pushed the `Sign in` / `Create Account` button toward or below the bottom of standard desktop and laptop viewports.
2. **Misleading security banner wording:** The removed banner implied cloud Firestore persistence was already active and overstated login security properties.
3. **Mobile input zoom risk:** Inputs used sub-16px font size on small viewports, which triggers automatic zoom on iOS Safari.

### Implemented Corrections (`src/pages/LoginPage.tsx`, `src/pages/SignupPage.tsx`, `src/pages/VerifyEmailPage.tsx`, `src/components/ui/input.tsx`)
- Tightened auth layout into a balanced `max-w-[440px]` centered container with natural scrolling (`min-h-dvh`, `py-4 sm:py-6`), grouping the approved primary `BrandLogo` (`variant="primary" size="md"` = `52px` icon + `Resolve` + `Life, simplified.`) closely above the card so the primary `Sign in` / `Create Account` button stays comfortably visible in standard desktop viewports.
- Removed the bulky security banner and replaced it with a single concise, accurate reassurance caption at the card footer: **`Email verification required · You review every draft before sharing`**.
- Updated shared `Input` and `Textarea` in `src/components/ui/input.tsx` (plus inline inputs in `HomePage.tsx` and `EvidenceUploadPage.tsx`) to `text-base sm:text-[15px]` (`16px` on mobile) with `min-h-[48px]` touch targets and accessible focus rings.
- Preserved 100% of live Firebase Authentication functionality (Google OAuth, Email/Password signup & login, password reset, email verification resend & refresh).

---

## Additional Remaining-Screen Refinements

- **`src/pages/OnboardingPage.tsx`:** Tightened vertical rhythm, applied `leading-[1.65]` to multilingual greetings, and replaced unimplemented automatic-redaction copy with accurate device-only guidance.
- **`src/pages/ProfileSettingsPage.tsx`:** Renamed `"Automatic personal detail masking"` to **`"Personal detail redaction reminder"`** with honest copy stating that automatic redaction is planned for a future release.
- **`src/data/syntheticDemoData.ts`:** Replaced `"Verified in sample receipt"` with `"Matched in sample receipt"` and `"masked automatically"` with `"redact full card number before sharing"`.
- **`src/pages/HomePage.tsx` & `src/pages/EvidenceUploadPage.tsx`:** Standardized composer and evidence summary inputs to `16px` mobile (`text-base sm:text-[15px]`).

---

## Visual Evidence & Automation Limitation Disclosure

- **Before/After Screenshots:** Automated headless browser screenshot capture could not be executed in this container because no browser binary or automation driver (`chromium`, `chromium-browser`, `google-chrome`, `firefox`, `playwright`) is installed in the runtime environment.
- **What Was Verified Automatically:** Full SSR HTML rendering across all 16 Resolve screens + core components via Vitest (`75/75` tests passing), TypeScript strict check (`tsc --noEmit`), Vite production build (`npm run build`), and live HTTP `200` verification against the running Express + Vite server.
- **Required Next Step:** Manual visual inspection and sign-off by the product owner in the live AI Studio preview across desktop, tablet, and mobile viewports (Light and Midnight themes; English, Tamil, and Hindi).
