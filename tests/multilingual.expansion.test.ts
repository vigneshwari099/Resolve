import fs from 'node:fs';
import path from 'node:path';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import {
  APP_LANGUAGES,
  LANGUAGE_REGISTRY,
  SUPPORTED_SARVAM_LOCALES,
  appLanguageToSarvamLocale,
  filterLanguagesByQuery,
  formatNativeLanguageList,
  getLanguageBySarvamLocale,
  getLanguageDefinition,
  isSarvamCapabilitySupported,
  isValidAppLanguage,
  isValidSarvamLocale,
  resolveSarvamCapabilityLocale,
  sarvamLocaleToAppLanguage,
  type AppLanguage,
} from '@/src/i18n/languages';
import { DICTIONARIES, LANGUAGE_OPTIONS, getTranslations } from '@/src/i18n/translations';
import {
  applyUserConfirmedFact,
  createInitialIntakeRecord,
  deterministicCaseIdFromIdempotencyKey,
  generateIntakeIdempotencyKey,
} from '@/src/types/grievanceIntake';
import { transcribeSarvamSpeech } from '@/server/sarvam/stt';
import { synthesizeSarvamSpeech } from '@/server/sarvam/tts';
import { translateWithSarvam } from '@/server/sarvam/translate';
import { extractDocumentWithSarvam } from '@/server/sarvam/document';
import { buildIntakeSystemPrompt, runSarvamIntakeTurn } from '@/server/sarvam/intake';
import type { SarvamConfig } from '@/server/sarvam/types';
import { AppProvider } from '@/src/context/AppContext';
import { LanguageSelector } from '@/src/components/LanguageSelector';
import { LandingPage } from '@/src/pages/LandingPage';
import { OnboardingPage } from '@/src/pages/OnboardingPage';
import { LoginPage } from '@/src/pages/LoginPage';
import { SignupPage } from '@/src/pages/SignupPage';
import { HomePage } from '@/src/pages/HomePage';
import { VoiceAssistantPage } from '@/src/pages/VoiceAssistantPage';
import { GrievanceIntakePage } from '@/src/pages/GrievanceIntakePage';
import { MyCasesPage } from '@/src/pages/MyCasesPage';
import { ProfileSettingsPage } from '@/src/pages/ProfileSettingsPage';

const ROOT = process.cwd();

const MOCK_SARVAM_CONFIG: SarvamConfig = {
  apiKey: 'mock-test-key-never-sent-to-network',
  baseUrl: 'https://api.sarvam.ai',
  baseUrlHost: 'api.sarvam.ai',
  configured: true,
};

const EXPECTED_11_CODES: readonly AppLanguage[] = [
  'en',
  'ta',
  'hi',
  'te',
  'kn',
  'ml',
  'bn',
  'mr',
  'gu',
  'pa',
  'od',
];

const INDIC_SCRIPT_REGEX: Record<Exclude<AppLanguage, 'en'>, RegExp> = {
  ta: /[\u0B80-\u0BFF]/, // Tamil
  hi: /[\u0900-\u097F]/, // Devanagari
  te: /[\u0C00-\u0C7F]/, // Telugu
  kn: /[\u0C80-\u0CFF]/, // Kannada
  ml: /[\u0D00-\u0D7F]/, // Malayalam
  bn: /[\u0980-\u09FF]/, // Bengali
  mr: /[\u0900-\u097F]/, // Devanagari
  gu: /[\u0A80-\u0AFF]/, // Gujarati
  pa: /[\u0A00-\u0A7F]/, // Gurmukhi
  od: /[\u0B00-\u0B7F]/, // Odia
};

function collectLeafPaths(obj: unknown, prefix = ''): Array<{ path: string; value: unknown }> {
  if (obj === null || typeof obj !== 'object') {
    return [{ path: prefix, value: obj }];
  }
  if (Array.isArray(obj)) {
    return obj.flatMap((item, idx) => collectLeafPaths(item, `${prefix}[${idx}]`));
  }
  return Object.entries(obj as Record<string, unknown>).flatMap(([k, v]) =>
    collectLeafPaths(v, prefix ? `${prefix}.${k}` : k)
  );
}

function renderWithProviders(element: React.ReactElement, initialRoute = '/'): string {
  return renderToStaticMarkup(
    React.createElement(
      MemoryRouter,
      { initialEntries: [initialRoute] },
      React.createElement(AppProvider, null, element)
    )
  );
}

describe('Phase 3A.1 — Centralized 11-Language Registry, Typography & Native Scripts', () => {
  it('defines all 11 target languages in a single canonical registry with accurate Sarvam and BCP-47 mappings', () => {
    expect(APP_LANGUAGES).toEqual(EXPECTED_11_CODES);
    expect(LANGUAGE_REGISTRY).toHaveLength(11);
    expect(LANGUAGE_OPTIONS).toHaveLength(11);
    expect(SUPPORTED_SARVAM_LOCALES).toEqual([
      'en-IN',
      'ta-IN',
      'hi-IN',
      'te-IN',
      'kn-IN',
      'ml-IN',
      'bn-IN',
      'mr-IN',
      'gu-IN',
      'pa-IN',
      'od-IN',
    ]);

    for (const code of EXPECTED_11_CODES) {
      expect(isValidAppLanguage(code)).toBe(true);
      const def = getLanguageDefinition(code);
      expect(def.code).toBe(code);
      expect(def.sarvamLocale).toBe(`${code}-IN`);
      expect(isValidSarvamLocale(def.sarvamLocale)).toBe(true);
      expect(appLanguageToSarvamLocale(code)).toBe(`${code}-IN`);
      expect(sarvamLocaleToAppLanguage(def.sarvamLocale)).toBe(code);
      expect(getLanguageBySarvamLocale(def.sarvamLocale).code).toBe(code);
      expect(def.nativeName.trim().length).toBeGreaterThan(0);
      expect(def.sampleTranscript.trim().length).toBeGreaterThan(10);
      expect(def.sampleGreeting.trim().length).toBeGreaterThan(5);
    }

    // Odia uses Sarvam locale `od-IN` and standard BCP-47 `or` for HTML lang attribute
    const odia = getLanguageDefinition('od');
    expect(odia.sarvamLocale).toBe('od-IN');
    expect(odia.htmlLang).toBe('or');
    expect(odia.nativeName).toBe('ଓଡ଼ିଆ');

    // Invalid codes fall back safely
    expect(isValidAppLanguage('xx')).toBe(false);
    expect(isValidAppLanguage(null)).toBe(false);
    expect(isValidSarvamLocale('fr-FR')).toBe(false);
    expect(sarvamLocaleToAppLanguage('unknown-XX' as never)).toBe('en');
  });

  it('supports searching languages by native script, English name, code, and common aliases', () => {
    expect(filterLanguagesByQuery('Oriya').map((l) => l.code)).toContain('od');
    expect(filterLanguagesByQuery('ଓଡ଼ିଆ').map((l) => l.code)).toEqual(['od']);
    expect(filterLanguagesByQuery('Bangla').map((l) => l.code)).toContain('bn');
    expect(filterLanguagesByQuery('বাংলা').map((l) => l.code)).toEqual(['bn']);
    expect(filterLanguagesByQuery('Gurmukhi').map((l) => l.code)).toContain('pa');
    expect(filterLanguagesByQuery('தமிழ்').map((l) => l.code)).toEqual(['ta']);
    expect(filterLanguagesByQuery('te-IN').map((l) => l.code)).toEqual(['te']);
    expect(filterLanguagesByQuery('').length).toBe(11);
    expect(filterLanguagesByQuery('klingon')).toEqual([]);

    const nativeList = formatNativeLanguageList();
    expect(nativeList).toContain('English');
    expect(nativeList).toContain('தமிழ்');
    expect(nativeList).toContain('हिन्दी');
    expect(nativeList).toContain('తెలుగు');
    expect(nativeList).toContain('ಕನ್ನಡ');
    expect(nativeList).toContain('മലയാളം');
    expect(nativeList).toContain('বাংলা');
    expect(nativeList).toContain('मराठी');
    expect(nativeList).toContain('ગુજરાતી');
    expect(nativeList).toContain('ਪੰਜਾਬੀ');
    expect(nativeList).toContain('ଓଡ଼ିଆ');
  });

  it('ships 100% complete non-empty translation dictionaries in authentic native scripts for all 11 languages', () => {
    const enLeaves = collectLeafPaths(DICTIONARIES.en);
    expect(enLeaves.length).toBeGreaterThan(150);

    for (const code of EXPECTED_11_CODES) {
      const dict = getTranslations(code);
      const leaves = collectLeafPaths(dict);
      expect(leaves.map((l) => l.path), `${code} dictionary keys must match en`).toEqual(
        enLeaves.map((l) => l.path)
      );

      for (const leaf of leaves) {
        expect(typeof leaf.value, `${code}.${leaf.path} must be a string`).toBe('string');
        expect((leaf.value as string).trim().length, `${code}.${leaf.path} must not be empty`).toBeGreaterThan(0);
      }

      if (code !== 'en') {
        const scriptRegex = INDIC_SCRIPT_REGEX[code];
        expect(dict.heroHeadline, `${code} heroHeadline must use native script`).toMatch(scriptRegex);
        expect(dict.home.greeting, `${code} home.greeting must use native script`).toMatch(scriptRegex);
        expect(dict.intake.title, `${code} intake.title must use native script`).toMatch(scriptRegex);
        expect(dict.cases.title, `${code} cases.title must use native script`).toMatch(scriptRegex);
        expect(dict.settings.title, `${code} settings.title must use native script`).toMatch(scriptRegex);
        expect(dict.auth.loginTitle, `${code} auth.loginTitle must use native script`).toMatch(scriptRegex);
      }
    }
  });

  it('loads Unicode Noto Sans script fonts in index.html and defines script CSS rules for all 11 scripts', () => {
    const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const requiredFonts = [
      'Noto+Sans+Tamil',
      'Noto+Sans+Devanagari',
      'Noto+Sans+Telugu',
      'Noto+Sans+Kannada',
      'Noto+Sans+Malayalam',
      'Noto+Sans+Bengali',
      'Noto+Sans+Gujarati',
      'Noto+Sans+Gurmukhi',
      'Noto+Sans+Oriya',
    ];
    for (const font of requiredFonts) {
      expect(html, `index.html must load ${font}`).toContain(font);
    }

    const css = fs.readFileSync(path.join(ROOT, 'src', 'index.css'), 'utf8');
    for (const code of EXPECTED_11_CODES) {
      expect(css, `src/index.css must define --font-sans-${code}`).toContain(`--font-sans-${code}`);
      expect(css, `src/index.css must define .font-script-${code}`).toContain(`.font-script-${code}`);
      if (code !== 'en') {
        expect(css, `src/index.css must target data-app-lang="${code}"`).toContain(
          `data-app-lang="${code}"`
        );
      }
    }
    expect(css).toContain('html[lang="or"]');
  });

  it('eliminates hardcoded 3-language copy across src/ pages and components and avoids inline styles in LanguageSelector', () => {
    const selectorSource = fs.readFileSync(
      path.join(ROOT, 'src', 'components', 'LanguageSelector.tsx'),
      'utf8'
    );
    expect(selectorSource).not.toContain('style={{');

    const scanDirs = [path.join(ROOT, 'src', 'pages'), path.join(ROOT, 'src', 'components')];
    const forbidden = [/Available in 3 languages/i, /English, Tamil, or Hindi/i, /three languages/i];
    for (const dir of scanDirs) {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        if (!entry.isFile() || !entry.name.endsWith('.tsx')) continue;
        const content = fs.readFileSync(path.join(dir, entry.name), 'utf8');
        for (const regex of forbidden) {
          expect(content, `${entry.name} must not contain legacy 3-language copy (${regex})`).not.toMatch(
            regex
          );
        }
      }
    }
  });
});

describe('Phase 3A.1 — Sarvam AI 11-Language Contract Tests (Mocked Network — Zero Live API Calls)', () => {
  it('validates capability routing across all 11 Sarvam locales including od-IN', () => {
    for (const code of EXPECTED_11_CODES) {
      for (const cap of ['stt', 'tts', 'translate', 'llm', 'document'] as const) {
        expect(isSarvamCapabilitySupported(code, cap)).toBe(true);
        expect(resolveSarvamCapabilityLocale(code, cap)).toBe(`${code}-IN`);
      }
    }
  });

  it('supports STT (saaras:v3), TTS (bulbul:v3), Translation (mayura:v1), and Document AI (sarvam-vision-v1) for all 11 locales including od-IN', async () => {
    for (const locale of SUPPORTED_SARVAM_LOCALES) {
      const sttFetch = vi.fn(async () =>
        new Response(
          JSON.stringify({
            request_id: `req-stt-${locale}`,
            transcript: `Mock transcript for ${locale}`,
            language_code: locale,
            language_probability: 0.99,
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      ) as unknown as typeof fetch;

      const sttRes = await transcribeSarvamSpeech(
        {
          audioBuffer: Buffer.from('RIFFmockwavdata'),
          mimeType: 'audio/wav',
          fileName: 'sample.wav',
          languageCode: locale,
        },
        { fetchImpl: sttFetch, config: MOCK_SARVAM_CONFIG }
      );
      expect(sttRes.detectedLanguageCode).toBe(locale);
      expect(sttRes.model).toBe('saaras:v3');

      const ttsFetch = vi.fn(async () =>
        new Response(
          JSON.stringify({
            request_id: `req-tts-${locale}`,
            audios: [Buffer.from('RIFFmockaudio').toString('base64')],
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      ) as unknown as typeof fetch;

      const ttsRes = await synthesizeSarvamSpeech(
        {
          text: 'Test grievance prompt',
          languageCode: locale,
        },
        { fetchImpl: ttsFetch, config: MOCK_SARVAM_CONFIG }
      );
      expect(ttsRes.languageCode).toBe(locale);
      expect(ttsRes.model).toBe('bulbul:v3');

      const translateFetch = vi.fn(async () =>
        new Response(
          JSON.stringify({
            request_id: `req-tr-${locale}`,
            translated_text: `Translated UTR 419283746512 INR 2499 on 2026-04-12 (${locale})`,
            source_language_code: 'en-IN',
          }),
          { status: 200, headers: { 'Content-Type': 'application/json' } }
        )
      ) as unknown as typeof fetch;

      const trRes = await translateWithSarvam(
        {
          input: 'UTR 419283746512 INR 2499 on 2026-04-12',
          sourceLanguageCode: 'en-IN',
          targetLanguageCode: locale,
        },
        { fetchImpl: translateFetch, config: MOCK_SARVAM_CONFIG }
      );
      expect(trRes.targetLanguageCode).toBe(locale);
      expect(trRes.translatedText).toContain('419283746512');
      expect(trRes.translatedText).toContain('2499');
    }

    // Document AI contract check for newly added Odia (od-IN) locale
    let docStep = 0;
    const docFetch = vi.fn(async (url: string | URL) => {
      const urlStr = String(url);
      docStep += 1;
      if (urlStr.includes('/doc-ai/v1/job/parse')) {
        return new Response(JSON.stringify({ job_id: 'job-od-1', status: 'queued' }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      if (urlStr.includes('/status')) {
        return new Response(JSON.stringify({ job_id: 'job-od-1', status: 'completed', total_pages: 1 }), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        });
      }
      return new Response(
        JSON.stringify({ markdown: 'Merchant: Demo Store\nAmount: ₹2,499\nUTR: 419283746512' }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }) as unknown as typeof fetch;

    const docRes = await extractDocumentWithSarvam(
      {
        fileBuffer: Buffer.from('%PDF-1.4 mock receipt'),
        fileName: 'receipt.pdf',
        mimeType: 'application/pdf',
        languageCode: 'od-IN',
      },
      { fetchImpl: docFetch, config: MOCK_SARVAM_CONFIG }
    );
    expect(docRes.model).toBe('sarvam-vision-v1');
    expect(docRes.extractedTextPreview).toContain('419283746512');
    expect(docStep).toBeGreaterThanOrEqual(3);
  });

  it('rejects unsupported locales cleanly without network calls', async () => {
    const spyFetch = vi.fn() as unknown as typeof fetch;
    await expect(
      synthesizeSarvamSpeech(
        { text: 'Hello', languageCode: 'fr-FR' as never },
        { fetchImpl: spyFetch, config: MOCK_SARVAM_CONFIG }
      )
    ).rejects.toMatchObject({ detail: { code: 'SARVAM_INVALID_INPUT', httpStatus: 400 } });

    await expect(
      translateWithSarvam(
        { input: 'Hello', sourceLanguageCode: 'en-IN', targetLanguageCode: 'es-ES' as never },
        { fetchImpl: spyFetch, config: MOCK_SARVAM_CONFIG }
      )
    ).rejects.toMatchObject({ detail: { code: 'SARVAM_INVALID_INPUT', httpStatus: 400 } });

    expect(spyFetch).not.toHaveBeenCalled();
  });

  it('targets the exact native script in Sarvam 105B intake system prompts and preserves original statements verbatim across all 11 languages', async () => {
    for (const code of EXPECTED_11_CODES) {
      const prompt = buildIntakeSystemPrompt(code);
      const def = getLanguageDefinition(code);
      expect(prompt).toContain(def.englishName);
      if (code !== 'en') {
        expect(prompt).toContain(def.nativeName);
      }
      expect(prompt).toContain('Preserve original user statements');
    }

    // Run a mocked Sarvam 105B intake turn in Telugu (te) and verify facts & verbatim statement preservation
    const originalTelugu = 'నా ₹2,499 UPI చెల్లింపు కట్ అయింది, UTR 987654321098, Demo Online Store.';
    const initialRecord = createInitialIntakeRecord({
      ownerUid: 'uid-te-test',
      preferredLanguage: 'te',
      preselectedCategory: 'Failed Payment',
      initialDescription: originalTelugu,
    });

    const intakeFetch = vi.fn(async () =>
      new Response(
        JSON.stringify({
          id: 'chat-te-1',
          model: 'sarvam-105b',
          choices: [
            {
              message: {
                role: 'assistant',
                content: JSON.stringify({
                  category: 'Failed Payment',
                  extractedFacts: {
                    merchant: 'Demo Online Store',
                    amountInr: 2499,
                    paymentMethod: 'UPI',
                    transactionReference: '987654321098',
                    amountDebited: true,
                    beneficiaryReceived: false,
                  },
                  assistantReply: 'ధన్యవాదాలు. ఈ లావాదేవీ జరిగిన తేదీని దయచేసి చెప్పండి.',
                  nextQuestionField: 'transactionDate',
                  readyForReview: false,
                }),
              },
            },
          ],
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      )
    ) as unknown as typeof fetch;

    const turnResult = await runSarvamIntakeTurn(
      {
        uid: 'uid-te-test',
        request: {
          currentRecord: initialRecord,
          userMessage: originalTelugu,
          preferredLanguage: 'te',
          inputMode: 'text',
          conversationHistory: [],
        },
      },
      { fetchImpl: intakeFetch, config: MOCK_SARVAM_CONFIG }
    );

    expect(initialRecord.originalDescription).toBe(originalTelugu);
    expect(turnResult.extractedFacts.merchant).toBe('Demo Online Store');
    expect(turnResult.extractedFacts.amountPaise).toBe(249900);
    expect(turnResult.extractedFacts.transactionReference).toBe('987654321098');
    expect(turnResult.assistantReply).toMatch(INDIC_SCRIPT_REGEX.te);
  });
});

describe('Phase 3A.1 — Mid-Intake Language Switching & Duplicate Prevention Integrity', () => {
  it('preserves caseId, idempotencyKey, ownerUid, original statement, and user-confirmed facts across en -> te -> od -> pa switches', () => {
    const idempotencyKey = generateIntakeIdempotencyKey();
    const expectedCaseId = deterministicCaseIdFromIdempotencyKey(idempotencyKey);

    let record = createInitialIntakeRecord({
      ownerUid: 'uid-switch-test',
      preferredLanguage: 'en',
      preselectedCategory: 'Failed Payment',
      initialDescription: 'Paid ₹2,499 at Demo Online Store via UPI UTR 555444333222.',
      idempotencyKey,
    });

    record = applyUserConfirmedFact(record, 'merchant', 'Demo Online Store');
    record = applyUserConfirmedFact(record, 'amountPaise', 249900);
    record = applyUserConfirmedFact(record, 'transactionReference', '555444333222');

    for (const nextLang of ['te', 'od', 'pa', 'bn', 'kn', 'en'] as const) {
      record = {
        ...record,
        preferredLanguage: nextLang,
        updatedAt: new Date().toISOString(),
      };
      expect(record.ownerUid).toBe('uid-switch-test');
      expect(record.idempotencyKey).toBe(idempotencyKey);
      expect(record.caseId).toBe(expectedCaseId);
      expect(deterministicCaseIdFromIdempotencyKey(record.idempotencyKey)).toBe(expectedCaseId);
      expect(record.originalDescription).toBe(
        'Paid ₹2,499 at Demo Online Store via UPI UTR 555444333222.'
      );
      expect(record.userConfirmedFacts.merchant).toBe('Demo Online Store');
      expect(record.userConfirmedFacts.amountPaise).toBe(249900);
      expect(record.userConfirmedFacts.transactionReference).toBe('555444333222');
    }
  });
});

describe('Phase 3A.1 — Firestore Rules & Blueprint 11-Language Allowlist (Without Weakening Security)', () => {
  it('allows all 11 language codes in firestore.rules and firebase-blueprint.json while preserving archive and delete protections', () => {
    const rules = fs.readFileSync(path.join(ROOT, 'firestore.rules'), 'utf8');
    const blueprint = JSON.parse(fs.readFileSync(path.join(ROOT, 'firebase-blueprint.json'), 'utf8'));

    expect(blueprint.entities.UserProfile.properties.language.enum).toEqual(EXPECTED_11_CODES);

    for (const code of EXPECTED_11_CODES) {
      expect(rules).toContain(`'${code}'`);
    }
    expect(rules).toContain(
      "data.language in ['en', 'ta', 'hi', 'te', 'kn', 'ml', 'bn', 'mr', 'gu', 'pa', 'od']"
    );

    // Ensure Phase 3A security hardening remains intact
    expect(rules).toContain("incoming().status == 'Archived'");
    expect(rules).toContain('isValidDuplicateArchiveUpdate(userId, caseId, existing(), incoming())');
    expect(rules).toContain("afterData.archiveReason == 'duplicate_draft'");
    expect(rules).toContain('isValidRetainedDuplicateTarget');
    const caseDeleteBlock = rules.match(/match \/cases\/\{caseId\}[\s\S]*?allow delete:([^;]+);/);
    expect(caseDeleteBlock?.[1]).toContain('isAccountPendingDeletion(userId)');
    expect(caseDeleteBlock?.[1]).not.toContain('isAccountActive(userId)');
  });
});

describe('Phase 3A.1 — Searchable LanguageSelector & Key Page SSR Verification', () => {
  it('renders LanguageSelector in compact and grid variants with all 11 native scripts', () => {
    const compactHtml = renderWithProviders(
      React.createElement(LanguageSelector, {
        value: 'od',
        onChange: () => {},
        variant: 'compact',
      })
    );
    expect(compactHtml).toContain('ଓଡ଼ିଆ');
    expect(compactHtml).toContain('aria-haspopup="listbox"');

    const gridHtml = renderWithProviders(
      React.createElement(LanguageSelector, {
        value: 'ml',
        onChange: () => {},
        variant: 'grid',
      })
    );
    for (const code of EXPECTED_11_CODES) {
      expect(gridHtml).toContain(getLanguageDefinition(code).nativeName);
    }
  });

  it('renders key multilingual-enabled screens cleanly via SSR with zero undefined artifacts', () => {
    const screens: Array<{ name: string; route: string; el: React.ReactElement }> = [
      { name: 'LandingPage', route: '/', el: React.createElement(LandingPage) },
      { name: 'OnboardingPage', route: '/onboarding', el: React.createElement(OnboardingPage) },
      { name: 'LoginPage', route: '/login', el: React.createElement(LoginPage) },
      { name: 'SignupPage', route: '/signup', el: React.createElement(SignupPage) },
      { name: 'HomePage', route: '/app', el: React.createElement(HomePage) },
      { name: 'VoiceAssistantPage', route: '/app/voice', el: React.createElement(VoiceAssistantPage) },
      { name: 'GrievanceIntakePage', route: '/app/intake', el: React.createElement(GrievanceIntakePage) },
      { name: 'MyCasesPage', route: '/app/cases', el: React.createElement(MyCasesPage) },
      { name: 'ProfileSettingsPage', route: '/app/profile', el: React.createElement(ProfileSettingsPage) },
    ];

    for (const s of screens) {
      const html = renderWithProviders(s.el, s.route);
      expect(html.length, `${s.name} rendered HTML should be non-trivial`).toBeGreaterThan(250);
      expect(html).not.toContain('[object Object]');
      expect(html).not.toContain('undefined');
    }
  });

  it('renders refined LandingPage header with concise navigation labels, valid destinations, and zero lengthy section titles', () => {
    const html = renderWithProviders(React.createElement(LandingPage), '/');
    const headerMatch = html.match(/<header[\s\S]*?<\/header>/);
    expect(headerMatch).not.toBeNull();
    const headerHtml = headerMatch![0];

    // Concise header labels and exact destinations
    expect(headerHtml).toContain('href="#how-it-works"');
    expect(headerHtml).toContain('>How it works<');
    expect(headerHtml).toContain('href="#languages"');
    expect(headerHtml).toContain('>Languages<');
    expect(headerHtml).toContain('href="#privacy"');
    expect(headerHtml).toContain('>Privacy &amp; Safety<');
    expect(headerHtml).toContain('href="/login"');
    expect(headerHtml).toContain('>Sign In<');
    expect(headerHtml).toContain('href="/onboarding"');
    expect(headerHtml).toContain('>Get Started<');
    expect(headerHtml).toContain('data-testid="landing-header-language"');

    // Lengthy section headings must never appear in the header
    expect(headerHtml).not.toContain('Three calm steps from problem to resolution');
    expect(headerHtml).not.toContain('Speak naturally in your preferred language');

    // Every header anchor destination exists on the page
    expect(html).toContain('id="how-it-works"');
    expect(html).toContain('id="languages"');
    expect(html).toContain('id="privacy"');

    // Concise localized nav labels exist for all 11 languages
    for (const code of EXPECTED_11_CODES) {
      const dict = getTranslations(code);
      expect(dict.nav.landingHowItWorks.length).toBeLessThanOrEqual(32);
      expect(dict.nav.landingLanguages.length).toBeLessThanOrEqual(24);
      expect(dict.nav.landingPrivacySafety.length).toBeLessThanOrEqual(36);
    }
  });

  it('replaces the 11-card language wall with a single interactive preview panel defaulting to English and independent of global language', () => {
    const html = renderWithProviders(React.createElement(LandingPage), '/');
    const langSectionMatch = html.match(/<section id="languages"[\s\S]*?<\/section>/);
    expect(langSectionMatch).not.toBeNull();
    const langSectionHtml = langSectionMatch![0];

    // Heading & single interactive panel
    expect(langSectionHtml).toContain('Your language. Your voice.');
    expect(langSectionHtml).toContain('data-testid="language-preview-panel"');
    expect(langSectionHtml).toContain('data-testid="landing-preview-language-selector"');

    // Exactly ONE active language sample & ONE Listen to sample button (no 11-card grid wall)
    expect((langSectionHtml.match(/data-testid="language-preview-sample"/g) || []).length).toBe(1);
    expect((langSectionHtml.match(/data-testid="language-preview-audio-btn"/g) || []).length).toBe(1);
    expect(langSectionHtml).toContain('data-preview-lang="en"');
    expect(langSectionHtml).toContain('data-preview-locale="en-IN"');
    expect(langSectionHtml).toContain('Listen to sample');

    // Verify all 11 preview options have native script, English name, sample greeting, and speech locale
    expect(LANGUAGE_OPTIONS).toHaveLength(11);
    for (const code of EXPECTED_11_CODES) {
      const opt = LANGUAGE_OPTIONS.find((item) => item.code === code);
      expect(opt, `Missing preview option for ${code}`).toBeDefined();
      expect(opt!.nativeName.length).toBeGreaterThan(0);
      expect(opt!.englishName.length).toBeGreaterThan(0);
      expect(opt!.sampleGreeting.length).toBeGreaterThan(10);
      expect(opt!.speechLocale).toMatch(/^[a-z]{2}-IN$/);
    }

    // Source verification: preview selector stops active audio on change, does not mutate global language,
    // supports idle/loading/playing/unavailable states, and makes zero automatic paid API calls
    const landingSource = fs.readFileSync(
      path.join(ROOT, 'src', 'pages', 'LandingPage.tsx'),
      'utf8'
    );
    expect(landingSource).toContain("useState<AppLanguage>('en')");
    expect(landingSource).toContain("type SampleAudioState = 'idle' | 'loading' | 'playing' | 'unavailable'");
    expect(landingSource).toMatch(/handleSelectPreviewLanguage[\s\S]{0,220}stopSampleAudio\(\)/);
    expect(landingSource).toMatch(/handleSelectPreviewLanguage[\s\S]{0,260}setPreviewLanguage\(nextLang\)/);
    expect(landingSource).not.toMatch(/handleSelectPreviewLanguage[\s\S]{0,260}setLanguage\(/);
    expect(landingSource).not.toContain('/api/sarvam');
    expect(landingSource).not.toContain('sarvamClient');
  });
});
