# Resolve — Official Brand Identity Guidelines

> **Effective:** Phase 2C.1 (Application Branding & Logo Restoration)
> **Scope:** All consumer-facing interfaces, exports, web metadata, favicons, and PWA surfaces.

---

## 1. Official Consumer-Facing Identity

| Attribute | Official Value |
| :--- | :--- |
| **Application Name** | **Resolve** |
| **Official Tagline** | **Life, simplified.** |
| **Landing Page Headline** | **Life is complicated. Solutions shouldn't be.** |
| **Supporting Text** | **One conversation. Less paperwork. More peace of mind.** |

### Naming Rules
- Always write **`Resolve`** with an uppercase `R`, lowercase `esolve`, and **no trailing period**.
- Do **not** use outdated consumer-facing variations: `resolve.`, `resolve`, `RESOLVE`, `RESOLVE AI`, or `Resolve AI`.
- Technical identifiers that govern infrastructure or code stability (such as Firebase project ID `resolve-ai-6a70f`, CSS/TypeScript constants `RESOLVE_COLORS`, `RESOLVE_BRAND`, or storage keys) are internal engineering symbols and are never exposed as consumer brand names.

### Multilingual Brand Retention
- Across English (`en`), Tamil (`ta`), and Hindi (`hi`), the brand name remains **`Resolve`** alongside the canonical rounded-square double-check icon.
- Taglines, headlines, and consumer UI strings localize cleanly into Tamil (`Noto Sans Tamil`) and Hindi (`Noto Sans Devanagari`) via `src/i18n/translations.ts`.

---

## 2. Canonical Brand Logo (`BrandLogo`)

### Visual Concept
- **Container**: Rounded square (`512×512` viewBox, `rx="116"`, ~22.6% corner radius) filled with a refined diagonal purple gradient anchored in Iris Purple (`#7E66DF` → `#6850C5` → `#4C36A3`) and a subtle top satin rim highlight.
- **Symbol**: Pure white (`#FFFFFF`) optically centered **double-check** mark (`stroke-linecap="round"`, `stroke-linejoin="round"`), signifying verified facts and confirmed grievance resolution.
- **No Text Inside Icon**: The icon tile contains strictly the white double-check symbol—never letters, dots, or slogans.

> **Asset Provenance Disclosure:** During Phase 2C.1 workspace inspection, no prior logo file, git history, or artifact copy existed in the repository. The canonical vector SVG (`public/brand/resolve-logo.svg`) and matching React component (`src/components/BrandLogo.tsx`) were recreated faithfully from the approved concept specification and are queued for manual visual sign-off.

### Component Usage (`src/components/BrandLogo.tsx`)
All UI surfaces must import `BrandLogo` (single source of truth) using the purpose-built variant matching the screen's role:
- `variant="primary"` — Prominent horizontal lockup (`44–64px` SVG logo + bold `Resolve` wordmark + `"Life, simplified."` tagline) for the Landing Page hero, Login, Signup, Verify Email, Landing footer, and Profile "About Resolve".
- `variant="compact"` — Compact horizontal navigation lockup (`28–36px` SVG icon + `Resolve` wordmark, **no tagline**) for the desktop sidebar, mobile navigation header, landing top bar, Voice Assistant bar, AI Intelligence Lab header, and onboarding/404 top bars.
- `variant="stacked"` — Large centered vertical splash & onboarding composition (`80–96px` SVG logo stacked above bold `Resolve` wordmark + `"Life, simplified."` tagline) for Onboarding Step 1 welcome, Auth session splash (`ProtectedRoute`), `ErrorBoundary`, and `NotFoundPage`.
- `variant="icon-only"` — Canonical rounded-square purple double-check emblem without text (`24–96px`), synchronized with browser favicons, Apple touch icon, and installable PWA app icons.
- `theme="auto" | "light" | "midnight"` — Adapts wordmark ink (`#171226` on Pearl/White light surfaces, `#FFFFFF` on Midnight `#171226` dark surfaces) and subtle luminance glow.

### Clearspace & Minimum Sizes
- Maintain minimum clearspace around the logo equal to **25% of the icon tile height** on all four sides.
- Sizing contract: `28–36px` for `compact` navigation bars, `44–64px` for `primary` lockups, `80–96px` for `stacked` splash/onboarding compositions, and `16×16` exclusively for browser tab favicons.

### Do / Don't
- **Do** pair the icon with the `Plus Jakarta Sans` Bold `Resolve` wordmark (`-0.03em` tracking).
- **Do** use `public/pwa-maskable-512x512.png` (full-bleed purple gradient with central safe-area padding) for Android adaptive masks and `public/apple-touch-icon.png` (opaque full-bleed) for iOS Home Screen tiles.
- **Don't** substitute Lucide icons, emojis, single-letter `R` monograms, or `AuroraBloom` for the Resolve brand logo.
- **Don't** stretch, recolor outside the purple/white brand palette, or add drop-shadow clutter around the wordmark.

---

## 3. Relationship Between `BrandLogo` and `AuroraBloom`

- **`BrandLogo`** represents **Resolve** as a product and trust identity (headers, navigation, auth, footers, loading/error states, browser tabs, PWA install).
- **`AuroraBloom`** (`src/components/AuroraBloom.tsx`) is exclusively the **signature interactive AI presence** (16 translucent radial petals across `idle`, `listening`, `processing`, `speaking`, and `completed` states). It never replaces the product logo, and technical geometry parameters are kept out of consumer copy.
