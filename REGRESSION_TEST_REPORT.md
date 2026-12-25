# Resolve — Regression & Security Test Report (Phase 2C.2)

**Date:** 2026-12-24  
**Scope:** Automated unit, security middleware, structural Firestore rules, Sarvam service contract, branding, SSR UI QA, TypeScript strict lint, production build, and live server HTTP checks after all Phase 2C.2 corrections.

---

## 1. Automated Vitest Suite (`npm test -- --run`)

**Result:** **PASS — 6 / 6 test files passed, 75 / 75 tests passed** (Duration: `6.17s`)

| Test File | Tests | Result | Verified Coverage |
|---|---|---|---|
| `tests/ui.qa.regression.test.ts` | 37 | **PASS** | Consumer label/error sanitization, zero dev/technical leakage across 20 consumer files, `src/index.css` `1.65` regional line-height + `scroll-margin-top: 5rem`, `16px` mobile `Input`/`Textarea`, Screenshot 1–5 refinements (`LandingPage`, `IntelligenceLabPage`, `LoginPage`, `SignupPage`), `AuroraBloom` 16-petal/5-state freeze, full SSR rendering of all 16 screens + `VerifyEmailPage`, `NotFoundPage`, `BrandLogo`, `AuroraBloom`, `StateCard` |
| `tests/server.security.test.ts` | 13 | **PASS** | Auth middleware fail-closed checks, expired/revoked Firebase ID token rejection, unverified email denial, transient PDF validation with SHA-256 & `cloudSynced=false`, rate limiting & payload bounds |
| `tests/branding.regression.test.ts` | 9 | **PASS** | Official `Resolve` / `Life, simplified.` tokens, canonical SVG double-check geometry (zero `<text>`), 6 PNG icon exact dimensions, `manifest.webmanifest`, `index.html`, zero legacy brand strings, 4 `BrandLogo` variants & screen assignments |
| `tests/auth.service.test.ts` | 6 | **PASS** | Live Firebase Auth wrapper behavior, error mapping, verification flow |
| `tests/sarvam.service.test.ts` | 5 | **PASS** | Modular Sarvam TTS, STT, LLM JSON classification, Translation, Document AI polling, and 429 retry logic (mocked unit tests — zero paid API calls made) |
| `tests/rules.structural.test.ts` | 5 | **PASS** | Structural consistency of `firestore.rules` and `firebase-blueprint.json` (rules file untouched in Phase 2C.2) |

---

## 2. Build & TypeScript Verification

| Tool | Command | Result | Details |
|---|---|---|---|
| TypeScript Compiler | `tsc --noEmit` (`lint_applet`) | **PASS** | 0 type errors, 0 missing exports/imports |
| Production Bundle | `vite build` (`compile_applet`) | **PASS** | Clean client & asset bundle build |

---

## 3. Live Dev Server HTTP Verification (`http://127.0.0.1:3000`)

Executed after restarting the Express + Vite server (`restart_dev_server`):

| Endpoint | HTTP Status | Notes |
|---|---|---|
| `GET /` | `200` | Application entry loads cleanly |
| `GET /brand/resolve-logo.svg` | `200` | Canonical double-check SVG served |
| `GET /favicon.svg` | `200` | Favicon SVG served |
| `GET /manifest.webmanifest` | `200` | PWA manifest served with `Resolve` identity |
| `GET /api/sarvam/status` | `200` | Returns cached status (`configured: true`, `mode: "feature_tested"`, all 5 capabilities intact; 0 paid probes executed) |

---

## 4. Security & Environment Tool Checks (Honest Reporting)

| Check | Outcome | Exact Reason / Disclosure |
|---|---|---|
| `npm audit --omit=dev` & `npm audit` | **Blocked (`ENOLOCK`)** | Container workspace uses `bun.lock` and has no `package-lock.json`, so `npm audit` exits with `ENOLOCK` (`loadVirtual requires existing shrinkwrap file`). Dependency vulnerability counts could not be computed via `npm audit` without generating a lockfile. |
| Firebase Firestore Emulator runtime tests | **Not Executed** | `java` runtime is not installed in this container (`MISSING:java`). Only static/structural rules tests (`tests/rules.structural.test.ts`, `5/5`) were executed; runtime emulator rule evaluation was NOT run and is NOT claimed as passed. |
| Headless Browser Visual / E2E Tests | **Not Executed** | No browser binary or Playwright runtime (`chromium`, `chromium-browser`, `google-chrome`, `firefox`, `playwright`) is installed in this container. |
| Paid Sarvam Live API Probes | **Intentionally Skipped** | Zero paid Sarvam calls were invoked during Phase 2C.2; existing verified connectivity status remains intact. |
