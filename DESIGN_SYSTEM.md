# Resolve — Design System (Phase 2C.3 + Final Brand Correction)

**Brand Name:** `Resolve`  
**Tagline:** `Life, simplified.`  
**Hero Headline:** `Life is complicated. Solutions shouldn't be.`  
**Supporting Text:** `One conversation. Less paperwork. More peace of mind.`

---

## 1. Approved Color Palette (Locked)

| Token | Hex | Usage |
|---|---|---|
| Midnight | `#171226` | Midnight theme canvas, high-contrast privacy section background |
| Iris Purple | `#6850C5` | Primary brand mark, primary CTAs, active controls |
| Lavender | `#C5B5FF` | Midnight focus rings (`:focus-visible`), dark-mode highlights, soft accents |
| Pearl | `#F4F5F9` | Light theme canvas background |
| Pure White | `#FFFFFF` | Light theme elevated cards, primary surfaces |
| Primary Text | `#201C36` | Primary light-theme copy & headings |
| Secondary Text | `#827992` / `#5C5470` | Accessible secondary copy & metadata |
| Success | `#27866A` | Verified / completed / `Test passed` indicators |

---

## 2. Typography & Multilingual Scale

- **Primary UI & Display Font:** `Plus Jakarta Sans` (regular, medium, semibold, bold) for English copy, navigation, cards, and headings.
- **Regional Script Fonts:** `Noto Sans Tamil` (`html[lang="ta"]`) and `Noto Sans Devanagari` (`html[lang="hi"]`) loaded directly in `index.html` and mapped via CSS variables in `src/index.css`.
- **Tabular / Technical Figures:** `JetBrains Mono` (`.font-mono-tabular`) reserved for currency amounts (`₹2,400`), timestamps, and expandable diagnostic telemetry.
- **Responsive Hierarchy:**
  - Hero heading: `clamp(2.125rem, 4.4vw, 3.65rem)` (~`34px` on mobile, ~`58px` on large desktops)
  - Section headings: `24–28px` on mobile, `28–36px` on desktop
  - Card headings: `16–20px`
  - Body text: `14–16px`
  - Supporting text: `12–14px`
  - Form input text: `16px` (`text-base`) on mobile, `15px` on desktop (`sm:text-[15px]`)
- **Multilingual Support (`en`, `ta`, `hi`):**
  - `html[lang="ta"]` and `html[lang="hi"]` enforce `line-height: 1.65` globally in `src/index.css` so Tamil and Devanagari diacritics render without clipping or vertical crowding.
  - Consumer-facing copy never displays raw BCP-47 locale codes (`(en-IN)`, `(ta-IN)`, `(hi-IN)`).

---

## 3. Canonical Brand Logo Variants (`src/components/BrandLogo.tsx`)

`src/components/BrandLogo.tsx` is the **sole canonical brand component** (`BrandWordmark.tsx` has been deleted). Canonical SVG mark: `#6850C5` rounded square with crisp white (`#FFFFFF`) double-check strokes (`viewBox="0 0 512 512"`, zero embedded `<text>`). Strictly consolidated to **3 purposeful variants**:

| Variant | Orientation / Icon Size | Wordmark & Tagline | Approved Usage |
|---|---|---|---|
| `primary` | `orientation="horizontal"` (`44px`–`60px`, default `md` = `52px`) or `orientation="stacked"` (`68px`–`96px`) | `Resolve` + `Life, simplified.` directly beneath wordmark | Login, Signup, Verify Email (`horizontal`); Onboarding Step 1, ProtectedRoute splash, ErrorBoundary, NotFound (`stacked`) |
| `compact` | Horizontal `30px` (`sm`) / `34px` (`md`) / `36px` (`lg`), staying within `28–36px` (`showTagline?: boolean`) | `Resolve` + `Life, simplified.` (`showTagline={true}`) where header/sidebar space permits; `Resolve` only where vertical/horizontal space is genuinely restricted (`56px` mobile bar, Midnight voice header) | Landing `72px` Header (`showTagline`), Desktop `AppShell` Sidebar (`showTagline`), Onboarding Step 2 Header (`showTagline`), Intelligence Lab `72px` Header (`showTagline`), Mobile `AppShell` Header (`sm`, no tagline), Voice Midnight Header (`sm`, no tagline) |
| `icon-only` | Configurable rounded-square mark | Icon mark only | Compact badges, app icons, favicons |

### Non-Negotiable Brand Hierarchy & Content Placement Rules
- **Cohesive Lockup Only:** The logo icon, `Resolve`, and `Life, simplified.` form one brand lockup inside `BrandLogo` (`data-brand-lockup="true"`, `data-brand-wordmark="true"`, `data-brand-tagline="true"`). Never render `"Life, simplified."` standalone in hero eyebrows, language indicators, card footers, or unrelated sections, and never concatenate it with language labels (`English · தமிழ் · हिन्दी`).
- **Single-Lockup Rule:** Strictly **1** active `BrandLogo` lockup per rendered route. Landing footer uses plain text (`Resolve · Consumer grievance resolution workspace`) rather than a duplicate logo. Workspace routes inside `AppShell` (`/app/*`) render zero page-level logos, and `AppShell` enforces mutually exclusive responsive visibility between desktop sidebar (`hidden lg:flex`) and mobile header (`lg:hidden`).
- **Canonical Brand Preservation Across Locales:** `Resolve` and `Life, simplified.` remain intact across English, Tamil, and Hindi.
- **Landing Hero Content Hierarchy:** Exact order: (1) `<h1>` `Life is complicated.` / `Solutions shouldn't be.` -> (2) `One conversation. Less paperwork. More peace of mind.` -> (3) `Get Started` & `Try Voice Assistant` -> (4) dedicated language availability indicator (`Globe` + `"Available in 3 languages"` · `English · தமிழ் · हिन्दी`) -> (5) scope line (`"For failed payments, delayed refunds and billing disputes."`) -> (6) user-control reassurance (`"You review and approve every draft before taking action."`).

---

## 4. Signature Centerpiece: `AuroraBloom` (Frozen)

- **Geometry:** 16-petal radial SVG (`22.5°` angular increment) — strictly frozen.
- **States (5):** `idle`, `listening`, `processing`, `speaking`, `completed`.
- **Voice Assistant Human Labels:** `Ready to listen`, `Listening`, `Processing your request`, `Speaking`, `Ready for review`. Simulated amplitude is restricted exclusively to Demo Mode.
- **Landing Hero & Onboarding Step 2:** `252px` (`max-w-[252px]`) on Landing Hero; `144px` prominent centerpiece on Onboarding Step 2 (`Welcome to Resolve`).
- **Accessibility:** Full `reducedMotion` support and high-contrast compatibility, plus dedicated simulated inspector tab in `/lab` (`AuroraBloom` tab).

---

## 5. Layout, Form, Navigation & Privacy Ergonomics (Phase 2C.3)

- **Container & Component Proportions:**
  - Desktop content containers: `1200–1280px` (`max-w-6xl` / `max-w-7xl`)
  - Auth cards (`/login`, `/signup`, `/verify-email`): `400–460px` (`max-w-[440px]`)
  - Onboarding cards (`/onboarding`): `600–760px` (`max-w-2xl`)
  - Card border radius: `16–20px` (`rounded-2xl` / `rounded-[20px]`)
  - Primary CTA height: `48px` (`min-h-[48px]`)
  - Input height: `46–52px` (`min-h-[48px]`) with `16px` (`text-base`) mobile font size preventing iOS Safari focus zoom
  - Interactive icon buttons: `>= 44×44px` touch targets
- **Sticky Header Anchor Safety:** `section[id] { scroll-margin-top: 5rem; }` prevents fixed/sticky headers from obscuring anchor-navigated sections.
- **Consumer vs Technical Navigation Separation:** Primary Landing header (`How it works`, `Languages`, `Privacy`, `Sign in`, `Get Started`) and consumer `AppShell` sidebar (`Home`, `Cases`, `Evidence`, `Profile` + `Voice Assistant` & `Upload Evidence` quick actions) stay strictly consumer-focused. `AI Intelligence Lab` (`/lab`) is surfaced via Profile & Settings, Landing footer, and the Demo Walkthrough drawer.
- **4-Tab Intelligence Lab Architecture (`/lab`):** Organized via accessible `role="tablist"` into `Overview`, `Diagnostics` (expandable accordion collapsed by default, structured INR & status fields, deduplicated payload size), `Benchmarks` (measured connectivity vs illustrative targets), and `AuroraBloom` (simulated state & reduced-motion inspector).
- **Truthful Privacy & Processing Copy:** Consumer screens never claim uploaded evidence stays exclusively on-device when server validation or consent-gated Sarvam AI document reading is used. Copy consistently states **"No permanent cloud file storage"** and **"Consent-gated processing"** with temporary transmission only upon user consent.

