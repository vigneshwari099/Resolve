# Resolve — Route-by-Route Brand Placement Matrix (Final Correction)

**Official Brand:** `Resolve`  
**Official Tagline:** `Life, simplified.`  
**Canonical Component:** `src/components/BrandLogo.tsx` (sole brand component; unused `BrandWordmark.tsx` deleted)  
**Supported Variants:** `primary` (`horizontal` | `stacked`), `compact` (`30/34/36px`, `showTagline` where space permits), `icon-only`  
**Governance Rule:** Strictly **one** active `BrandLogo` lockup per rendered viewport, `"Life, simplified."` rendered exclusively inside `BrandLogo` beneath `Resolve`, zero standalone taglines, zero tagline-language concatenation, mutually exclusive desktop/mobile shell branding, and never confusing `AuroraBloom` with the application logo.

| Route | Screen | Active Brand Lockup | Variant & Orientation | Location | Duplicate / Misplaced Elements Removed |
|---|---|---|---|---|---|
| `/` | Public Landing | `Resolve` + `Life, simplified.` | `compact` (`size="md"`, `showTagline={true}`) | Sticky `72px` top header (left) | Removed misplaced hero eyebrow `"Life, simplified. · English · தமிழ் · हिन्दी"` and duplicate footer `<BrandLogo />` (footer uses plain text `Resolve · Consumer grievance resolution workspace`); moved languages to dedicated `Globe` + `"Available in 3 languages"` · `English · தமிழ் · हिन्दी` block below CTAs |
| `/login` | Sign In | `Resolve` + `Life, simplified.` | `primary` (`orientation="horizontal"`, `size="md"`) | Centered above auth card | Verified strictly 1 lockup, zero standalone tagline |
| `/signup` | Create Account | `Resolve` + `Life, simplified.` | `primary` (`orientation="horizontal"`, `size="md"`) | Centered above auth card | Verified strictly 1 lockup, zero standalone tagline |
| `/verify-email` | Email Verification | `Resolve` + `Life, simplified.` | `primary` (`orientation="horizontal"`, `size="md"`) | Centered above verification card | Verified strictly 1 lockup, zero standalone tagline |
| `/onboarding` (Step 1) | Choose Your Language | `Resolve` + `Life, simplified.` | `primary` (`orientation="stacked"`, `size="md"`) | Centered at top of Step 1 card | Removed duplicate header logo, standalone bottom tagline, redundant footer, and localized tagline override so official `"Life, simplified."` stays canonical across EN/TA/HI |
| `/onboarding` (Step 2) | Welcome to Resolve | `Resolve` + `Life, simplified.` | `compact` (`size="sm"`, `showTagline={true}`) | Top `56px` header bar alongside `Step 2 of 2` (`AuroraBloom` serves as assistant visual, not logo) | Added `showTagline` to Step 2 header; removed redundant footer brand text |
| `/app` | Home Dashboard | `Resolve` + `Life, simplified.` (desktop) / `Resolve` (mobile) via `AppShell` | `compact` (`size="md"` `showTagline` in `hidden lg:flex` desktop sidebar; `size="sm"` no tagline in `lg:hidden` mobile header) | Persistent `AppShell` navigation (mutually exclusive by breakpoint) | Zero page-level logos; desktop sidebar upgraded to `showTagline` |
| `/app/voice` | Voice Assistant | `Resolve` compact lockup | `compact` (`theme="midnight"`, `size="sm"`, omits tagline in compact bar) | Immersive Midnight top bar | Single lockup; tightened `320px` header spacing; `AuroraBloom` clearly distinct as voice visual |
| `/app/evidence` | Supporting Evidence | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Zero page-level duplicate logos |
| `/app/processing` | Case Preparation | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Zero page-level duplicate logos |
| `/app/investigation` | Investigation Results | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Zero page-level duplicate logos |
| `/app/review` | Complaint Review | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Zero page-level duplicate logos |
| `/app/cases` | My Cases | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Zero page-level duplicate logos |
| `/app/cases/:id` | Case Detail & Timeline | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Zero page-level duplicate logos |
| `/app/updates` | Notifications | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Zero page-level duplicate logos |
| `/app/profile` | Profile & Settings | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Removed duplicate bottom `<BrandLogo variant="primary" />` card |
| `/app/resolved` | Resolution Success | via `AppShell` | `compact` (desktop `showTagline` / mobile compact) | Persistent `AppShell` navigation | Zero page-level duplicate logos |
| `/lab` | AI Intelligence Lab | `Resolve` + `Life, simplified.` | `compact` (`size="md"`, `showTagline={true}`) | Sticky `72px` Lab header (left) | Added `showTagline`; removed redundant `| AI Intelligence Lab` header subtitle next to brand lockup (`<h1>` directly below in `<main>`) and cleaned footer brand repetition |
| `/*` | Not Found (`NotFoundPage`) | `Resolve` + `Life, simplified.` | `primary` (`orientation="stacked"`, `size="md"`) | Centered inside recovery card | Removed duplicate header `BrandLogo` and redundant footer text |
| Splash / Error | `ProtectedRoute` & `ErrorBoundary` | `Resolve` + `Life, simplified.` | `primary` (`orientation="stacked"`, `size="md"`) | Centered splash / recovery card (`min-h-dvh`) | Single lockup |
| Browser / OS | Favicon & PWA Manifest | Purple double-check mark | `icon-only` (`favicon.svg`, `pwa-192x192.png`, `pwa-512x512.png`, `apple-touch-icon.png`) | Browser tab, home screen, app switcher | Synchronized with `public/brand/resolve-logo.svg` |

### External Preview Title Note
- The `"RESOLVE AI"` label visible at the very top of Google AI Studio preview screenshots originates from `/metadata.json` (`"name": "RESOLVE AI"`), rendered outside the application iframe by the AI Studio host chrome. Environment rules lock `metadata.json` against renaming inside this session; updating the project display name in the AI Studio project settings (or deploying standalone) removes that external bar.
