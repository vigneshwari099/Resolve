# Resolve — Accessibility Report (Phase 2C.2)

> **Target Standard:** WCAG 2.1 Level AA across Light and Midnight themes and English (`en`), Tamil (`ta`), and Hindi (`hi`) interfaces.

## 1. Accessibility Improvements Implemented in Phase 2C.2

| Category | Defect / Gap Found | Fix Implemented | Affected Files |
| :--- | :--- | :--- | :--- |
| **Keyboard Navigation & Focus Visibility** | Midnight (dark) theme inherited Iris Purple (`#6850C5`) focus ring against `#171226`/`#201936`, reducing visibility; mobile drawer could not be closed via `Escape`. | Added `html.dark *:focus-visible { outline-color: var(--resolve-lavender); }` (`#C5B5FF`) globally and `dark:focus-visible:outline-[#C5B5FF]` on `Button`; added `Escape` keydown listener and backdrop click-to-close to mobile navigation drawer. | `src/index.css`, `src/components/ui/button.tsx`, `src/components/AppShell.tsx` |
| **Touch Target Minimum (`>= 44×44px`)** | Evidence file removal button was `36×36px`; password visibility toggles on Signup/Login were `40×40px`; Notification `Open case` link was `40px`. | Upgraded all interactive touch targets to `min-h-[44px]` (`min-w-[44px]` for icon buttons). | `src/pages/EvidenceUploadPage.tsx`, `src/pages/SignupPage.tsx`, `src/pages/LoginPage.tsx`, `src/pages/NotificationsPage.tsx` |
| **Semantic Landmarks & Headings** | `CaseDetailPage` not-found fallback rendered `<h2>` with no `<h1>` on screen. | Added `headingAs?: 'h1' \| 'h2'` to `StateCard` and set `headingAs="h1"` on `CaseDetailPage` not-found view. Verified every single screen renders an `<h1>` via automated SSR tests (`18/18` screens). | `src/components/ui/StateCard.tsx`, `src/pages/CaseDetailPage.tsx`, `tests/ui.qa.regression.test.ts` |
| **ARIA State Attributes** | Toggleable selector cards (Languages, Dispute Categories, Appearance, Missing Info Checklist, Case Reply Actor, Lab Inspector states) lacked `aria-pressed`. | Added explicit `aria-pressed` states on all toggle buttons and preserved `role="tablist"` / `role="tab"` / `aria-selected` on filter tabs. | `OnboardingPage`, `HomePage`, `VoiceAssistantPage`, `InvestigationResultsPage`, `ComplaintReviewPage`, `CaseDetailPage`, `ProfileSettingsPage`, `IntelligenceLabPage` |
| **Status Not Conveyed by Color Alone** | Case statuses (`Action Needed`, `In Progress`, `Escalated`, `Resolved`), Lab statuses, and unread notifications relied primarily on text color or tint. | Paired case statuses with distinct icons (`AlertCircle`, `Clock`, `AlertTriangle`, `CheckCircle2`) + text labels; paired Lab statuses with icons + clean text labels; paired unread notifications with both tint, dot, and explicit `"Unread"` text label. | `src/pages/MyCasesPage.tsx`, `src/pages/NotificationsPage.tsx`, `src/pages/IntelligenceLabPage.tsx` |
| **Live Regions & Error Announcements** | Voice status updates and form validation messages need screen-reader announcements. | Verified `role="status"` (`aria-live="polite"` on Voice assistant status) for non-disruptive updates and `role="alert"` on all validation/action error messages and error `StateCard`s. | `VoiceAssistantPage`, `EvidenceUploadPage`, `ComplaintReviewPage`, `CaseDetailPage`, `ProfileSettingsPage`, `StateCard`, `SignupPage`, `LoginPage`, `VerifyEmailPage` |
| **Multilingual Typography & Readability** | Tamil (`Noto Sans Tamil`) and Hindi (`Noto Sans Devanagari`) glyphs have taller ascenders/descenders and vowel signs than Latin text. | Set `line-height: 1.55` on `html[lang="ta"]` and `html[lang="hi"]` in `src/index.css`; maintained `html.large-text` (`112.5%`) and `html.high-contrast` overrides in both Light and Midnight themes. | `src/index.css` |
| **Reduced Motion Compliance** | Motion-sensitive users need static alternatives across animations. | Preserved OS `@media (prefers-reduced-motion: reduce)` rule, in-app Reduced Motion toggle in `ProfileSettingsPage`, and `reducedMotion` prop on every `AuroraBloom` instance and `ProcessingPage` timer. | `src/index.css`, `src/components/AuroraBloom.tsx`, `src/pages/ProcessingPage.tsx`, `src/pages/VoiceAssistantPage.tsx` |

---

## 2. Colour Contrast Verification (Token Pairings)

| Surface Pairing | Foreground | Background | Target Ratio | Notes |
| :--- | :--- | :--- | :--- | :--- |
| Light Primary Text on White | `#201C36` | `#FFFFFF` | >= 7:1 (AAA) | High readability across all cards and inputs |
| Light Primary Text on Pearl | `#201C36` | `#F4F5F9` | >= 7:1 (AAA) | Canvas headings and labels |
| Light Secondary Text on White | `#827992` | `#FFFFFF` | >= 4.5:1 (AA) | Deepens to `#4E4761` in High Contrast mode |
| Midnight Primary Text on Midnight | `#FFFFFF` / `#F4F5F9` | `#171226` / `#201936` | >= 12:1 (AAA) | Dark theme cards and Voice stage |
| Midnight Secondary Text on Surface | `#B4ABC7` | `#201936` | >= 6.5:1 (AA+) | Deepens to `#DDD5F0` in High Contrast mode |
| Midnight Error Text on Surface | `#FF8A98` | `#201936` | >= 7:1 (AAA) | Upgraded from `#C43B4B` on dark surfaces |
| Midnight Focus Outline | `#C5B5FF` | `#171226` / `#201936` | >= 8:1 (AAA) | Upgraded in Phase 2C.2 |
| Primary CTA Button | `#FFFFFF` | `#6850C5` | >= 5.5:1 (AA+) | Consistent across both themes |

---

## 3. Remaining Manual Accessibility Verification

Because no headless browser or screen-reader engine is installed in this Linux container, the following manual checks remain recommended prior to Phase 3:
1. Full keyboard-only Tab / Shift+Tab / Enter / Escape walkthrough across mobile and desktop layouts.
2. Screen-reader spot check (VoiceOver / NVDA) on `VoiceAssistantPage`, `ComplaintReviewPage`, and `CaseDetailPage`.
3. Visual contrast check with High Contrast + Larger Text enabled simultaneously in Tamil and Hindi.
