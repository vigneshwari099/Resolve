# Resolve — Brand Asset Inventory

> **Phase:** 2C.1 (Application Branding & Logo Restoration)
> **Source Status:** Recreated from approved concept specification (original logo file was not present in the repository, git history, or artifact directory; requires manual visual sign-off).

---

## 1. Canonical Vector Sources

| Asset Path | Dimensions / ViewBox | Format | Purpose | Status |
| :--- | :--- | :--- | :--- | :--- |
| `public/brand/resolve-logo.svg` | `512×512` (`0 0 512 512`) | SVG | Master scalable Resolve logo (rounded-square Iris Purple gradient `#7E66DF → #6850C5 → #4C36A3`, pure white double-check, zero text) | Recreated (canonical) |
| `public/brand/resolve-logo-maskable.svg` | `512×512` (`0 0 512 512`) | SVG | Full-bleed purple gradient source with double-check scaled to `0.72` inside central safe area (~18% all-side padding) for adaptive masks | Recreated (canonical) |
| `public/favicon.svg` | `512×512` (`0 0 512 512`) | SVG | Modern browser crisp vector favicon (slightly bolded stroke for legibility at 16–32px) | Generated from canonical geometry |

---

## 2. Rasterized Browser, iOS & PWA Icon Assets

All PNG assets are deterministically generated via `scripts/generate-brand-icons.mjs` using supersampled anti-aliased rendering of the exact canonical vector geometry (`512×512` coordinate system):

| Asset Path | Exact Pixel Size | Format | Purpose | Masking / Background |
| :--- | :--- | :--- | :--- | :--- |
| `public/favicon-16x16.png` | `16×16` | PNG (RGBA) | Legacy browser tab favicon (1x) | Rounded square, transparent outer corners |
| `public/favicon-32x32.png` | `32×32` | PNG (RGBA) | Browser tab & bookmark favicon (2x) | Rounded square, transparent outer corners |
| `public/apple-touch-icon.png` | `180×180` | PNG (RGBA, opaque) | iOS / iPadOS Safari Home Screen icon | Full-bleed purple gradient (iOS applies squircle mask; zero black corners) |
| `public/pwa-192x192.png` | `192×192` | PNG (RGBA) | PWA launcher icon (`purpose: "any"`) | Rounded square, subtle satin rim |
| `public/pwa-512x512.png` | `512×512` | PNG (RGBA) | PWA splash / install & OpenGraph icon (`purpose: "any"`) | Rounded square, subtle satin rim |
| `public/pwa-maskable-512x512.png` | `512×512` | PNG (RGBA, opaque) | Android adaptive / maskable PWA icon (`purpose: "maskable"`) | Full-bleed purple gradient + safe-area padding (`0.72` scale) |

---

## 3. Manifest & Metadata Files

| File Path | Role | Brand Metadata |
| :--- | :--- | :--- |
| `public/manifest.webmanifest` | Web App Manifest | `name: "Resolve"`, `short_name: "Resolve"`, `display: "standalone"`, `theme_color: "#171226"`, `background_color: "#F4F5F9"`, separate `any` + `maskable` icons |
| `index.html` | HTML Entry Metadata | `<title>Resolve — Life, simplified.</title>`, `og:title`, `twitter:title`, `apple-mobile-web-app-title="Resolve"`, favicons, `apple-touch-icon`, manifest link |

---

## 4. UI Component & Generator Code

| File Path | Role |
| :--- | :--- |
| `src/components/BrandLogo.tsx` | Single centralized React component (`BrandLogo` + `ResolveLogoMark`) supporting `icon`, `wordmark`, `tagline`, `compact`, Light/Midnight themes, and responsive sizes |
| `src/components/BrandWordmark.tsx` | Backwards-compatible wrapper forwarding directly to `BrandLogo` |
| `src/theme/tokens.ts` | Centralized `RESOLVE_BRAND` tokens (`wordmark: 'Resolve'`, `productName: 'Resolve'`, `tagline: 'Life, simplified.'`) |
| `scripts/generate-brand-icons.mjs` | Deterministic supersampled PNG generator from exact canonical vector coordinates |
| `tests/branding.regression.test.ts` | Automated Vitest suite verifying SVG/PNG presence, PNG IHDR dimensions, manifest, HTML meta, and zero outdated UI brand strings |
