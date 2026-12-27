<p align="center">
  <img src="public/brand/resolve-logo.svg" alt="Resolve logo" width="150" />
</p>

# Resolve — Life, simplified.

**Speak. Organize. Resolve.**

A multilingual, voice-first AI agent that helps people turn everyday consumer disputes into actionable, organized grievances.

Built by Vigneshwari Ravindran (solo builder, Team INNOVEXERA) for the **Sarvam Year-End Hackathon 2026 — Stop Procrastinating** track.

## The problem

A failed UPI payment, delayed refund, incorrect bill or unresolved purchase can require repeated calls, receipts, emails and follow-ups. People often postpone raising a grievance because they do not know where to start, cannot easily explain the issue in English, or find the paperwork overwhelming.

Resolve helps people take the first step in their preferred language and maintain one organized record of their issue. It is a consumer-assistance workspace, not a bank, merchant, regulator, or legal representative.

## How Resolve works

1. **Speak or type:** Describe what happened in your preferred language.
2. **Clarify:** Sarvam-powered guided intake asks focused questions and structures the merchant, amount, date, transaction reference and desired outcome.
3. **Review and save:** Correct extracted facts and explicitly confirm the case. Existing matching grievances lead to the original case rather than a new duplicate; ambiguous cases ask for distinguishing details.
4. **Add evidence:** Attach receipts or screenshots and review extracted facts against your confirmed case details.
5. **Draft and follow up:** Prepare a complaint or follow-up letter, review it, and approve a version. Follow-ups stay linked to the existing case and its history.

Resolve does **not** autonomously contact merchants, submit complaints, initiate payments or guarantee a refund. Users retain control over their next action.

## Sarvam AI integrations

Sarvam is central to the interaction and grievance-processing pipeline, not an optional chatbot.

| Product / model | Role in Resolve |
| --- | --- |
| Saaras (`saaras:v3`) | Transcribes spoken grievance descriptions into editable text. |
| Bulbul (`bulbul:v3`) | Reads assistant prompts and responses aloud. |
| Sarvam 105B (`sarvam-105b`) | Drives conversational intake, structured fact extraction, clarification, evidence reconciliation and grounded complaint drafting. |
| Document AI (`sarvam-vision-v1`) | Extracts document text from supporting evidence through an asynchronous document-processing workflow. |
| Mayura (`mayura:v1`) | Translates multilingual content while preserving original statements and critical transaction facts for review. |

See [server-side Sarvam adapters](server/sarvam/) and the [language registry](src/i18n/languages.ts).

## Language support

The application includes English plus ten Indian languages, with native-script UI dictionaries and locale-aware Sarvam adapters.

| Language | Native name | App code |
| --- | --- | --- |
| English | English | en |
| Tamil | தமிழ் | ta |
| Hindi | हिन्दी | hi |
| Telugu | తెలుగు | te |
| Kannada | ಕನ್ನಡ | kn |
| Malayalam | മലയാളം | ml |
| Bengali | বাংলা | bn |
| Marathi | मराठी | mr |
| Gujarati | ગુજરાતી | gu |
| Punjabi | ਪੰਜਾਬੀ | pa |
| Odia | ଓଡ଼ିଆ | od |

The language registry and automated contract tests cover these locales. Live speech, translation and document-processing behavior depends on the configured provider, browser/device capabilities and successful runtime verification. Not every language or workflow has been independently verified end to end against live services.

## Architecture

```mermaid
flowchart TD
  U["Consumer: voice / text / evidence"] --> UI["React + TypeScript workspace"]
  UI --> AUTH["Firebase Authentication"]
  UI --> API["Express API with verified-user authentication"]
  API --> STT["Saaras: speech recognition"]
  API --> TTS["Bulbul: voice responses"]
  API --> LLM["Sarvam 105B: structured reasoning"]
  API --> OCR["Document AI: evidence extraction"]
  API --> TR["Mayura: translation"]
  API --> UI
  UI --> REVIEW["User review and explicit approval"]
  REVIEW --> DB["Firestore: private cases and timeline"]
```

**Stack:** React, TypeScript, Vite, Express, Firebase Authentication, Cloud Firestore, Sarvam AI and Vitest.

### Repository structure

| Path | Purpose |
| --- | --- |
| `src/pages/` | Landing, authentication, intake, case workspace, evidence, drafting and settings |
| `src/i18n/` | Language registry, translations and native-script dictionaries |
| `src/services/` | Authentication, Firestore persistence and AI client services |
| `server/sarvam/` | Server-side model adapters and grievance-processing services |
| `server.ts` | Express API and development server |
| `firestore.rules` | Firestore access and schema rules |
| `firestore.indexes.json` | Required database indexes |
| `tests/` | Automated application, integration-contract and security-rule tests |

## Run locally

### 1. Prerequisites

- A recent Node.js 22 LTS installation and npm.
- A Sarvam AI API key.
- A Firebase project with a registered web app, Authentication and Cloud Firestore.
- A modern browser; microphone permission is required for live voice input.

### 2. Clone and install

```bash
git clone https://github.com/vigneshwari099/Resolve.git
cd Resolve
npm install
```

### 3. Configure environment variables

Copy the provided [environment template](.env.example):

```bash
cp .env.example .env
```

On Windows PowerShell, use `Copy-Item .env.example .env`.

Fill the local `.env` file with your own values:

```dotenv
APP_URL=http://localhost:3000
SARVAM_API_KEY=YOUR_SARVAM_API_KEY
SARVAM_API_BASE_URL=https://api.sarvam.ai
VITE_FIREBASE_API_KEY=YOUR_FIREBASE_WEB_API_KEY
VITE_FIREBASE_AUTH_DOMAIN=YOUR_PROJECT_ID.firebaseapp.com
VITE_FIREBASE_PROJECT_ID=YOUR_PROJECT_ID
VITE_FIREBASE_APP_ID=YOUR_FIREBASE_WEB_APP_ID
```

Keep the Sarvam key server-side. Never commit `.env`, private credentials, real consumer evidence or service-account files. Firebase web configuration identifies the project; actual access is controlled through authentication and database security rules.

### 4. Configure Firebase

In your own Firebase project:

1. Register a web app and copy its configuration into the four `VITE_FIREBASE_*` variables.
2. Enable Email/Password and Google sign-in in Authentication.
3. Add `localhost` and any deployed app hostname to Authentication's authorized domains as needed.
4. Create the default Cloud Firestore database.
5. Publish the repository's [Firestore rules](firestore.rules) and create its [indexes](firestore.indexes.json). Wait for indexes to finish building.

For administrators who prefer the Firebase CLI, use the following from the repository root, replacing the project ID with your own authorized test project:

```bash
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules,firestore:indexes --project YOUR_PROJECT_ID
```

Review the rules before deployment. Do not replace production security rules with public read/write access.

### 5. Start the app

```bash
npm run dev
```

Open **http://localhost:3000**. Create a verified account or sign in with Google, then start a grievance. Run the Express development server rather than only a static frontend preview so that Sarvam API routes are available.

## Try a synthetic grievance

Use test data only:

> I paid ₹2,499 to Demo Online Store through UPI. The money was debited, but the merchant did not receive it. I would like the payment reversed.

Complete the assistant's clarification questions, enter a synthetic transaction reference, review the structured facts and save. Open My Cases to see the saved grievance. Try the same reference again to review the existing-case flow. Attach a synthetic receipt to exercise evidence extraction, then review a complaint draft.

Use distinct transaction references for separate legitimate purchases. Never provide real OTPs, UPI PINs, passwords, or full payment-card details.

## Verification

```bash
npm run lint
npm run build
npm test
# Run all non-emulator Vitest suites:
npx vitest run --exclude tests/firestore.rules.test.ts
# Firestore emulator security-rule suite (requires Java):
npm run test:rules
```

The default test script covers selected regression suites. The expanded test command covers additional multilingual, unique-grievance and evidence/complaint workflows. Mocked tests and recorded synthetic connectivity checks are not substitutes for interactive Google sign-in, paid Sarvam calls, or live Firestore verification.

Developer health endpoint: `GET /api/health`. The app's Intelligence Lab provides synthetic connectivity checks when configured.

## Privacy and responsible AI

- Sarvam requests use server-side credentials; protected API routes verify Firebase authentication.
- Firestore data is scoped to the authenticated owner, subject to the deployed rules.
- AI-extracted information requires user review before confirmation. Sensitive credential patterns are screened or masked; users should still redact documents before sharing.
- The normal intake workflow uses deterministic IDs and duplicate-lock transactions for reliable transaction references. Ambiguous matches require clarification. Client-side enforcement is not equivalent to a trusted server-only case-creation boundary; backend enforcement is a remaining hardening opportunity.
- Follow-ups preserve case context; no silent external complaint submission occurs.
- Approved complaint versions and historical audit records are preserved by the workflow.
- Demo and synthetic data are distinguished from genuine consumer evidence.

## Demo and project status

**Repository:** [github.com/vigneshwari099/Resolve](https://github.com/vigneshwari099/Resolve)

[15-second product preview (MP4)](public/Resolve_Product_Demo_15sec.mp4) — illustrative asset included in the repository; not represented here as a verified live screen recording.

The current build includes guided intake, case persistence, multilingual navigation, duplicate prevention, evidence extraction and complaint drafting interfaces. Remaining validation includes live document extraction, end-to-end complaint generation, expanded-language runtime checks, and a public deployment and real screen-recorded demo. Results should be reported only after they are verified.

## Built for people, not paperwork

Resolve aims to reduce the friction between noticing a problem and taking action — one conversation at a time.
