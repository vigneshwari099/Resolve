/**
 * Resolve — Centralized Multilingual Registry (Single Source of Truth)
 *
 * Shared across frontend React UI, voice/intake workflows, and Express Sarvam AI
 * proxy modules. Keep this file pure TypeScript with zero browser-only globals.
 *
 * Target languages (English + 10 Indian languages):
 * en (English), ta (Tamil), hi (Hindi), te (Telugu), kn (Kannada),
 * ml (Malayalam), bn (Bengali), mr (Marathi), gu (Gujarati), pa (Punjabi), od (Odia).
 *
 * Sarvam AI provider locale codes verified against official docs.sarvam.ai:
 * - Saaras v3 (/speech-to-text): supports all 11 locales including `od-IN`
 * - Bulbul v3 (/text-to-speech): supports all 11 locales including `od-IN`
 * - Mayura v1 (/translate): supports all 11 locales including `od-IN`
 * - Sarvam 105B (/v2/chat/completions): supports all 11 languages
 * - Document AI (sarvam-vision-v1): supports all 11 locales including `od-IN`
 */

export type AppLanguage =
  | 'en'
  | 'ta'
  | 'hi'
  | 'te'
  | 'kn'
  | 'ml'
  | 'bn'
  | 'mr'
  | 'gu'
  | 'pa'
  | 'od';

export type SarvamLocaleCode =
  | 'en-IN'
  | 'ta-IN'
  | 'hi-IN'
  | 'te-IN'
  | 'kn-IN'
  | 'ml-IN'
  | 'bn-IN'
  | 'mr-IN'
  | 'gu-IN'
  | 'pa-IN'
  | 'od-IN';

export type SarvamCapabilityKey = 'stt' | 'tts' | 'translate' | 'llm' | 'document';

export interface SarvamCapabilityDescriptor {
  supported: boolean;
  model: string;
  providerCode: SarvamLocaleCode;
  verificationNote: string;
}

export interface LanguageDefinition {
  /** Internal application language code used in state, URLs, and preferences */
  code: AppLanguage;
  /** Standard BCP-47 HTML lang attribute (uses ISO 639-1 'or' for Odia) */
  htmlLang: string;
  /** Native script display label */
  nativeName: string;
  /** English display name */
  englishName: string;
  /** Writing system / script family name */
  scriptName: string;
  /** Official Sarvam AI REST API language code */
  sarvamLocale: SarvamLocaleCode;
  /** BCP-47 locale passed to browser Web Speech synthesis fallback */
  browserSpeechLocale: string;
  /** Primary Unicode font family loaded via Google Fonts */
  fontFamily: string;
  /** Search terms (native, English, alternate romanizations, codes) */
  searchKeywords: readonly string[];
  /** Native-script sample greeting */
  sampleGreeting: string;
  /** Native-script synthetic sample transcript for Demo Mode previews */
  sampleTranscript: string;
  /** Per-service Sarvam AI language capability metadata */
  capabilities: Record<SarvamCapabilityKey, SarvamCapabilityDescriptor>;
}

/**
 * Legacy 3-language subset previously permitted in Firestore UserProfile rules
 * prior to Phase 3A.1 rule deployment. Used strictly as a safe write-compatibility
 * fallback if live Firebase rules have not yet been republished in Firebase Console.
 */
export const LEGACY_FIRESTORE_LANGUAGES: readonly AppLanguage[] = ['en', 'ta', 'hi'] as const;

export const APP_LANGUAGES: readonly AppLanguage[] = [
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
] as const;

export const SUPPORTED_SARVAM_LOCALES: readonly SarvamLocaleCode[] = [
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
] as const;

function buildSarvamCapabilities(
  locale: SarvamLocaleCode,
  priorLiveProbed: boolean
): Record<SarvamCapabilityKey, SarvamCapabilityDescriptor> {
  const note = priorLiveProbed
    ? 'Officially documented by Sarvam AI and previously live-probed in Resolve.'
    : 'Officially documented by Sarvam AI (docs.sarvam.ai); verified via contract tests pending live API key probe.';
  return {
    stt: { supported: true, model: 'saaras:v3', providerCode: locale, verificationNote: note },
    tts: { supported: true, model: 'bulbul:v3', providerCode: locale, verificationNote: note },
    translate: { supported: true, model: 'mayura:v1', providerCode: locale, verificationNote: note },
    llm: { supported: true, model: 'sarvam-105b', providerCode: locale, verificationNote: note },
    document: {
      supported: true,
      model: 'sarvam-vision-v1',
      providerCode: locale,
      verificationNote: note,
    },
  };
}

export const LANGUAGE_REGISTRY: readonly LanguageDefinition[] = [
  {
    code: 'en',
    htmlLang: 'en',
    nativeName: 'English',
    englishName: 'English',
    scriptName: 'Latin',
    sarvamLocale: 'en-IN',
    browserSpeechLocale: 'en-IN',
    fontFamily: "'Plus Jakarta Sans', system-ui, -apple-system, sans-serif",
    searchKeywords: ['en', 'en-in', 'english', 'indian english'],
    sampleGreeting: 'Hi, I am Resolve. Tell me about the payment or refund issue.',
    sampleTranscript:
      'My flight with AeroLink Airways was cancelled 23 days ago, and my refund of ₹14,850 has still not arrived in my bank account.',
    capabilities: buildSarvamCapabilities('en-IN', true),
  },
  {
    code: 'ta',
    htmlLang: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    scriptName: 'Tamil',
    sarvamLocale: 'ta-IN',
    browserSpeechLocale: 'ta-IN',
    fontFamily: "'Noto Sans Tamil', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['ta', 'ta-in', 'tamil', 'tamizh', 'தமிழ்'],
    sampleGreeting: 'வணக்கம், நான் Resolve. உங்கள் கட்டண அல்லது பணம் திரும்பப் பெறும் பிரச்சனையைச் சொல்லுங்கள்.',
    sampleTranscript:
      'எனது UPI பரிவர்த்தனை தோல்வியடைந்தது, ஆனால் என் கணக்கிலிருந்து ₹2,499 பிடித்தம் செய்யப்பட்டது; இன்னும் பணம் திரும்ப வரவில்லை.',
    capabilities: buildSarvamCapabilities('ta-IN', true),
  },
  {
    code: 'hi',
    htmlLang: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    scriptName: 'Devanagari',
    sarvamLocale: 'hi-IN',
    browserSpeechLocale: 'hi-IN',
    fontFamily: "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['hi', 'hi-in', 'hindi', 'हिन्दी', 'हिंदी'],
    sampleGreeting: 'नमस्ते, मैं Resolve हूँ। कृपया अपने भुगतान या रिफंड की समस्या बताएं।',
    sampleTranscript:
      'मेरा ऑनलाइन भुगतान विफल हो गया, लेकिन बैंक खाते से ₹2,499 कट गए और रिफंड अभी तक वापस नहीं आया है।',
    capabilities: buildSarvamCapabilities('hi-IN', true),
  },
  {
    code: 'te',
    htmlLang: 'te',
    nativeName: 'తెలుగు',
    englishName: 'Telugu',
    scriptName: 'Telugu',
    sarvamLocale: 'te-IN',
    browserSpeechLocale: 'te-IN',
    fontFamily: "'Noto Sans Telugu', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['te', 'te-in', 'telugu', 'telgu', 'తెలుగు'],
    sampleGreeting: 'నమస్కారం, నేను Resolve. మీ చెల్లింపు లేదా రీఫండ్ సమస్యను చెప్పండి.',
    sampleTranscript:
      'నా UPI చెల్లింపు విఫలమైంది, కానీ నా ఖాతా నుండి ₹2,499 కట్ అయ్యాయి; ఇంకా రీఫండ్ తిరిగి రాలేదు.',
    capabilities: buildSarvamCapabilities('te-IN', false),
  },
  {
    code: 'kn',
    htmlLang: 'kn',
    nativeName: 'ಕನ್ನಡ',
    englishName: 'Kannada',
    scriptName: 'Kannada',
    sarvamLocale: 'kn-IN',
    browserSpeechLocale: 'kn-IN',
    fontFamily: "'Noto Sans Kannada', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['kn', 'kn-in', 'kannada', 'kanada', 'ಕನ್ನಡ'],
    sampleGreeting: 'ನಮಸ್ಕಾರ, ನಾನು Resolve. ನಿಮ್ಮ ಪಾವತಿ ಅಥವಾ ಮರುಪಾವತಿ ಸಮಸ್ಯೆಯನ್ನು ತಿಳಿಸಿ.',
    sampleTranscript:
      'ನನ್ನ UPI ಪಾವತಿ ವಿಫಲವಾಗಿದೆ, ಆದರೆ ನನ್ನ ಖಾತೆಯಿಂದ ₹2,499 ಕಡಿತಗೊಂಡಿದೆ ಮತ್ತು ಇನ್ನೂ ಮರುಪಾವತಿ ಬಂದಿಲ್ಲ.',
    capabilities: buildSarvamCapabilities('kn-IN', false),
  },
  {
    code: 'ml',
    htmlLang: 'ml',
    nativeName: 'മലയാളം',
    englishName: 'Malayalam',
    scriptName: 'Malayalam',
    sarvamLocale: 'ml-IN',
    browserSpeechLocale: 'ml-IN',
    fontFamily: "'Noto Sans Malayalam', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['ml', 'ml-in', 'malayalam', 'മലയാളം'],
    sampleGreeting: 'നമസ്കാരം, ഞാൻ Resolve ആണ്. നിങ്ങളുടെ പേയ്‌മെന്റ് അല്ലെങ്കിൽ റീഫണ്ട് പ്രശ്നം പറയൂ.',
    sampleTranscript:
      'എന്റെ UPI പേയ്‌മെന്റ് പരാജയപ്പെട്ടു, പക്ഷേ അക്കൗണ്ടിൽ നിന്ന് ₹2,499 കുറച്ചു; ഇതുവരെ റീഫണ്ട് ലഭിച്ചിട്ടില്ല.',
    capabilities: buildSarvamCapabilities('ml-IN', false),
  },
  {
    code: 'bn',
    htmlLang: 'bn',
    nativeName: 'বাংলা',
    englishName: 'Bengali',
    scriptName: 'Bengali',
    sarvamLocale: 'bn-IN',
    browserSpeechLocale: 'bn-IN',
    fontFamily: "'Noto Sans Bengali', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['bn', 'bn-in', 'bengali', 'bangla', 'বাংলা'],
    sampleGreeting: 'নমস্কার, আমি Resolve। আপনার পেমেন্ট বা রিফান্ডের সমস্যাটি বলুন।',
    sampleTranscript:
      'আমার UPI পেমেন্ট ব্যর্থ হয়েছে, কিন্তু অ্যাকাউন্ট থেকে ₹2,499 কেটে নেওয়া হয়েছে এবং এখনো রিফান্ড পাইনি।',
    capabilities: buildSarvamCapabilities('bn-IN', false),
  },
  {
    code: 'mr',
    htmlLang: 'mr',
    nativeName: 'मराठी',
    englishName: 'Marathi',
    scriptName: 'Devanagari',
    sarvamLocale: 'mr-IN',
    browserSpeechLocale: 'mr-IN',
    fontFamily: "'Noto Sans Devanagari', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['mr', 'mr-in', 'marathi', 'मराठी'],
    sampleGreeting: 'नमस्कार, मी Resolve आहे. तुमची पेमेंट किंवा रिफंडची समस्या सांगा.',
    sampleTranscript:
      'माझे UPI पेमेंट अयशस्वी झाले, पण बँक खात्यातून ₹2,499 वजा झाले आणि अजून रिफंड मिळालेला नाही.',
    capabilities: buildSarvamCapabilities('mr-IN', false),
  },
  {
    code: 'gu',
    htmlLang: 'gu',
    nativeName: 'ગુજરાતી',
    englishName: 'Gujarati',
    scriptName: 'Gujarati',
    sarvamLocale: 'gu-IN',
    browserSpeechLocale: 'gu-IN',
    fontFamily: "'Noto Sans Gujarati', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['gu', 'gu-in', 'gujarati', 'gujrati', 'ગુજરાતી'],
    sampleGreeting: 'નમસ્તે, હું Resolve છું. તમારી પેમેન્ટ અથવા રિફંડની સમસ્યા જણાવો.',
    sampleTranscript:
      'મારું UPI પેમેન્ટ નિષ્ફળ ગયું, પરંતુ ખાતામાંથી ₹2,499 કપાઈ ગયા છે અને હજુ સુધી રિફંડ મળ્યું નથી.',
    capabilities: buildSarvamCapabilities('gu-IN', false),
  },
  {
    code: 'pa',
    htmlLang: 'pa',
    nativeName: 'ਪੰਜਾਬੀ',
    englishName: 'Punjabi',
    scriptName: 'Gurmukhi',
    sarvamLocale: 'pa-IN',
    browserSpeechLocale: 'pa-IN',
    fontFamily: "'Noto Sans Gurmukhi', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['pa', 'pa-in', 'punjabi', 'panjabi', 'gurmukhi', 'ਪੰਜਾਬੀ'],
    sampleGreeting: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, ਮੈਂ Resolve ਹਾਂ। ਕਿਰਪਾ ਕਰਕੇ ਆਪਣੀ ਭੁਗਤਾਨ ਜਾਂ ਰਿਫੰਡ ਸਮੱਸਿਆ ਦੱਸੋ।',
    sampleTranscript:
      'ਮੇਰਾ UPI ਭੁਗਤਾਨ ਅਸਫਲ ਹੋ ਗਿਆ, ਪਰ ਮੇਰੇ ਖਾਤੇ ਵਿੱਚੋਂ ₹2,499 ਕੱਟ ਲਏ ਗਏ ਅਤੇ ਅਜੇ ਤੱਕ ਰਿਫੰਡ ਨਹੀਂ ਆਇਆ।',
    capabilities: buildSarvamCapabilities('pa-IN', false),
  },
  {
    code: 'od',
    htmlLang: 'or',
    nativeName: 'ଓଡ଼ିଆ',
    englishName: 'Odia',
    scriptName: 'Odia',
    sarvamLocale: 'od-IN',
    browserSpeechLocale: 'or-IN',
    fontFamily: "'Noto Sans Oriya', 'Plus Jakarta Sans', sans-serif",
    searchKeywords: ['od', 'od-in', 'or', 'or-in', 'odia', 'oriya', 'ଓଡ଼ିଆ'],
    sampleGreeting: 'ନମସ୍କାର, ମୁଁ Resolve। ଆପଣଙ୍କ ପେମେଣ୍ଟ କିମ୍ବା ରିଫଣ୍ଡ ସମସ୍ୟା ବିଷୟରେ କୁହନ୍ତୁ।',
    sampleTranscript:
      'ମୋର UPI ପେମେଣ୍ଟ ବିଫଳ ହେଲା, କିନ୍ତୁ ଖାତାରୁ ₹2,499 କଟିଯାଇଛି ଏବଂ ଏପର୍ଯ୍ୟନ୍ତ ରିଫଣ୍ଡ ଫେରିନାହିଁ।',
    capabilities: buildSarvamCapabilities('od-IN', false),
  },
] as const;

const LANGUAGE_BY_CODE: Record<AppLanguage, LanguageDefinition> = LANGUAGE_REGISTRY.reduce(
  (acc, item) => {
    acc[item.code] = item;
    return acc;
  },
  {} as Record<AppLanguage, LanguageDefinition>
);

const LANGUAGE_BY_SARVAM_LOCALE: Record<SarvamLocaleCode, LanguageDefinition> =
  LANGUAGE_REGISTRY.reduce(
    (acc, item) => {
      acc[item.sarvamLocale] = item;
      return acc;
    },
    {} as Record<SarvamLocaleCode, LanguageDefinition>
  );

export function isValidAppLanguage(value: unknown): value is AppLanguage {
  return typeof value === 'string' && Object.prototype.hasOwnProperty.call(LANGUAGE_BY_CODE, value);
}

export function isValidSarvamLocale(value: unknown): value is SarvamLocaleCode {
  return (
    typeof value === 'string' &&
    Object.prototype.hasOwnProperty.call(LANGUAGE_BY_SARVAM_LOCALE, value)
  );
}

export function getLanguageDefinition(code: AppLanguage): LanguageDefinition {
  return LANGUAGE_BY_CODE[code] ?? LANGUAGE_BY_CODE.en;
}

export function getLanguageBySarvamLocale(locale: SarvamLocaleCode): LanguageDefinition {
  return LANGUAGE_BY_SARVAM_LOCALE[locale] ?? LANGUAGE_BY_SARVAM_LOCALE['en-IN'];
}

export function appLanguageToSarvamLocale(code: AppLanguage): SarvamLocaleCode {
  return getLanguageDefinition(code).sarvamLocale;
}

export function sarvamLocaleToAppLanguage(locale: SarvamLocaleCode): AppLanguage {
  return getLanguageBySarvamLocale(locale).code;
}

export function resolveSarvamCapabilityLocale(
  langOrLocale: AppLanguage | SarvamLocaleCode,
  capability: SarvamCapabilityKey
): SarvamLocaleCode {
  const def = isValidAppLanguage(langOrLocale)
    ? getLanguageDefinition(langOrLocale)
    : getLanguageBySarvamLocale(langOrLocale);
  return def.capabilities[capability].providerCode;
}

export function isSarvamCapabilitySupported(
  langOrLocale: AppLanguage | SarvamLocaleCode,
  capability: SarvamCapabilityKey
): boolean {
  const def = isValidAppLanguage(langOrLocale)
    ? getLanguageDefinition(langOrLocale)
    : getLanguageBySarvamLocale(langOrLocale);
  return def.capabilities[capability].supported;
}

export function filterLanguagesByQuery(query: string): readonly LanguageDefinition[] {
  const trimmed = query.trim().toLowerCase();
  if (!trimmed) return LANGUAGE_REGISTRY;
  return LANGUAGE_REGISTRY.filter((lang) => {
    if (lang.nativeName.toLowerCase().includes(trimmed)) return true;
    if (lang.englishName.toLowerCase().includes(trimmed)) return true;
    if (lang.scriptName.toLowerCase().includes(trimmed)) return true;
    return lang.searchKeywords.some((kw) => kw.toLowerCase().includes(trimmed));
  });
}

export function formatNativeLanguageList(separator = ' · '): string {
  return LANGUAGE_REGISTRY.map((lang) => lang.nativeName).join(separator);
}

export function formatEnglishLanguageName(localeOrCode: AppLanguage | SarvamLocaleCode): string {
  const def = isValidAppLanguage(localeOrCode)
    ? getLanguageDefinition(localeOrCode)
    : getLanguageBySarvamLocale(localeOrCode);
  return def.englishName;
}
