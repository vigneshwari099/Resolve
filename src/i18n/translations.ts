import {
  APP_LANGUAGES,
  LANGUAGE_REGISTRY,
  type AppLanguage,
  type LanguageDefinition,
  type SarvamLocaleCode,
} from '@/src/i18n/languages';
import type { TranslationDictionary } from '@/src/i18n/types';
import { EN_DICTIONARY, HI_DICTIONARY, TA_DICTIONARY } from '@/src/i18n/dictionaries/core';
import { KN_DICTIONARY, ML_DICTIONARY, TE_DICTIONARY } from '@/src/i18n/dictionaries/south';
import { BN_DICTIONARY, GU_DICTIONARY, MR_DICTIONARY } from '@/src/i18n/dictionaries/eastWest';
import { OD_DICTIONARY, PA_DICTIONARY } from '@/src/i18n/dictionaries/northEast';

export interface LanguageOption {
  code: AppLanguage;
  nativeName: string;
  englishName: string;
  scriptName: string;
  regionLabel: string;
  htmlLang: string;
  sarvamLocale: SarvamLocaleCode;
  speechLocale: string;
  sampleGreeting: string;
}

/**
 * Single centralized list of all 11 supported Resolve languages,
 * derived directly from LANGUAGE_REGISTRY.
 */
export const LANGUAGE_OPTIONS: LanguageOption[] = LANGUAGE_REGISTRY.map(
  (lang: LanguageDefinition) => ({
    code: lang.code,
    nativeName: lang.nativeName,
    englishName: lang.englishName,
    scriptName: lang.scriptName,
    regionLabel: lang.code === 'en' ? 'English (India)' : `${lang.englishName} · ${lang.scriptName}`,
    htmlLang: lang.htmlLang,
    sarvamLocale: lang.sarvamLocale,
    speechLocale: lang.browserSpeechLocale,
    sampleGreeting: lang.sampleGreeting,
  })
);

export const DICTIONARIES: Record<AppLanguage, TranslationDictionary> = {
  en: EN_DICTIONARY,
  ta: TA_DICTIONARY,
  hi: HI_DICTIONARY,
  te: TE_DICTIONARY,
  kn: KN_DICTIONARY,
  ml: ML_DICTIONARY,
  bn: BN_DICTIONARY,
  mr: MR_DICTIONARY,
  gu: GU_DICTIONARY,
  pa: PA_DICTIONARY,
  od: OD_DICTIONARY,
};

export function getTranslations(language: AppLanguage): TranslationDictionary {
  return DICTIONARIES[language] ?? DICTIONARIES.en;
}

/**
 * Backward-compatible COPY export used across existing components and tests.
 * Backed directly by DICTIONARIES so every language shares one single source of truth.
 */
export interface TranslationCopy {
  tagline: string;
  heroHeadline: string;
  heroSupporting: string;
  supportingText: string;
  tryVoicePreview: string;
  getStarted: string;
  signIn: string;
  availableInLanguages: string;
  scopeLine: string;
  homeGreeting: string;
  homeGreetingSub: string;
  nav: {
    home: string;
    cases: string;
    updates: string;
    profile: string;
    voice: string;
    evidence: string;
    intake: string;
    archived: string;
  };
  voice: {
    idlePrompt: string;
    listeningPrompt: string;
    processingPrompt: string;
    speakingPrompt: string;
    completedPrompt: string;
  };
  home: {
    greeting: string;
    subtitle: string;
    placeholder: string;
    speakButton: string;
    continueButton: string;
  };
  onboardingChooseLang: string;
  onboardingContinue: string;
  privacyTitle: string;
  privacyLead: string;
}

export const COPY: Record<AppLanguage, TranslationCopy> = APP_LANGUAGES.reduce(
  (acc, code) => {
    const d = DICTIONARIES[code];
    acc[code] = {
      tagline: d.tagline,
      heroHeadline: d.heroHeadline,
      heroSupporting: d.heroSupporting,
      supportingText: d.heroSupporting,
      tryVoicePreview: d.tryVoicePreview,
      getStarted: d.getStarted,
      signIn: d.signIn,
      availableInLanguages: d.availableInLanguages,
      scopeLine: d.scopeLine,
      homeGreeting: d.home.greeting,
      homeGreetingSub: d.home.greetingSub,
      nav: {
        home: d.nav.home,
        cases: d.nav.myCases,
        updates: d.nav.updates,
        profile: d.nav.settings,
        voice: d.nav.voiceAssistant,
        evidence: d.nav.evidence,
        intake: d.nav.guidedIntake,
        archived: d.nav.archivedCases,
      },
      voice: {
        idlePrompt: d.voice.states.idle,
        listeningPrompt: d.voice.states.listening,
        processingPrompt: d.voice.states.processing,
        speakingPrompt: d.voice.states.speaking,
        completedPrompt: d.voice.states.completed,
      },
      home: {
        greeting: d.home.greeting,
        subtitle: d.home.greetingSub,
        placeholder: d.home.inputPlaceholder,
        speakButton: d.home.startVoiceBtn,
        continueButton: d.home.startGuidedBtn,
      },
      onboardingChooseLang: d.onboarding.chooseLanguage,
      onboardingContinue: d.onboarding.continueBtn,
      privacyTitle: d.privacyTitle,
      privacyLead: d.privacyLead,
    };
    return acc;
  },
  {} as Record<AppLanguage, TranslationCopy>
);

export type { AppLanguage, LanguageDefinition, SarvamLocaleCode, TranslationDictionary };
export { APP_LANGUAGES, LANGUAGE_REGISTRY };
export {
  DUPLICATE_TRANSLATIONS,
  getDuplicateTranslations,
  type DuplicateTranslationSet,
} from '@/src/i18n/dictionaries/duplicates';
export {
  ACCOUNT_UI_TRANSLATIONS,
  getAccountUiTranslations,
  type AccountUiTranslationSet,
} from '@/src/i18n/dictionaries/account';
export {
  EVIDENCE_COMPLAINT_TRANSLATIONS,
  getEvidenceComplaintTranslations,
  type EvidenceComplaintTranslationSet,
} from '@/src/i18n/dictionaries/evidenceComplaint';
export {
  UNIQUE_WORKFLOW_TRANSLATIONS,
  getUniqueWorkflowTranslations,
  type UniqueWorkflowTranslationSet,
} from '@/src/i18n/dictionaries/uniqueWorkflow';
