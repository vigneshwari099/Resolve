import type { AppLanguage } from '@/src/theme/tokens';

export interface LanguageOption {
  code: AppLanguage;
  nativeName: string;
  englishName: string;
  regionLabel: string;
  /** Internal BCP-47 tag used only for browser speech synthesis / API calls */
  speechLocale: 'en-IN' | 'ta-IN' | 'hi-IN';
  sampleGreeting: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    regionLabel: 'Indian English · Voice and text',
    speechLocale: 'en-IN',
    sampleGreeting: 'Tell me what went wrong, and we will sort it out together.',
  },
  {
    code: 'ta',
    nativeName: 'தமிழ்',
    englishName: 'Tamil',
    regionLabel: 'Tamil · Native script and voice',
    speechLocale: 'ta-IN',
    sampleGreeting: 'என்ன பிரச்சனை என்பதைச் சொல்லுங்கள், ஒன்றாகத் தீர்வு காண்போம்.',
  },
  {
    code: 'hi',
    nativeName: 'हिन्दी',
    englishName: 'Hindi',
    regionLabel: 'Hindi · Devanagari and voice',
    speechLocale: 'hi-IN',
    sampleGreeting: 'हमें बताइए क्या हुआ, हम मिलकर इसे सुलझाएंगे।',
  },
];

export interface AppCopy {
  tagline: string;
  heroHeadline: string;
  supportingText: string;
  getStarted: string;
  tryVoicePreview: string;
  tapToSpeak: string;
  textPlaceholder: string;
  nav: {
    home: string;
    cases: string;
    updates: string;
    profile: string;
    voice: string;
    evidence: string;
    lab: string;
  };
  categories: {
    failedPayment: { title: string; subtitle: string };
    delayedRefund: { title: string; subtitle: string };
    incorrectBilling: { title: string; subtitle: string };
    consumerDispute: { title: string; subtitle: string };
  };
  voice: {
    listeningPrompt: string;
    idlePrompt: string;
    processingPrompt: string;
    speakingPrompt: string;
    switchToText: string;
  };
}

export const COPY: Record<AppLanguage, AppCopy> = {
  en: {
    tagline: 'Life, simplified.',
    heroHeadline: "Life is complicated. Solutions shouldn't be.",
    supportingText: 'One conversation. Less paperwork. More peace of mind.',
    getStarted: 'Get Started',
    tryVoicePreview: 'Try Voice Assistant',
    tapToSpeak: 'Tap to Speak',
    textPlaceholder: 'Describe a failed payment, delayed refund, or billing issue...',
    nav: {
      home: 'Home',
      cases: 'My Cases',
      updates: 'Updates',
      profile: 'Profile',
      voice: 'Voice Assistant',
      evidence: 'Evidence',
      lab: 'AI Intelligence Lab',
    },
    categories: {
      failedPayment: {
        title: 'Failed Payment',
        subtitle: 'UPI or card debited, merchant not credited',
      },
      delayedRefund: {
        title: 'Delayed Refund',
        subtitle: 'Cancelled flight, hotel, or order past refund window',
      },
      incorrectBilling: {
        title: 'Incorrect Billing',
        subtitle: 'Duplicate charges, hidden fees, or telecom overbilling',
      },
      consumerDispute: {
        title: 'Consumer Dispute',
        subtitle: 'Damaged delivery, warranty refusal, or service shortfall',
      },
    },
    voice: {
      listeningPrompt: 'Listening closely — speak naturally in your language.',
      idlePrompt: 'Tap the microphone and tell me what happened.',
      processingPrompt: 'Organizing key facts and checking timelines...',
      speakingPrompt: 'Here is what I understood from your case summary.',
      switchToText: 'Switch to Text',
    },
  },
  ta: {
    tagline: 'வாழ்க்கை, எளிமையாக.',
    heroHeadline: 'வாழ்க்கை சிக்கலானது. தீர்வுகள் அப்படி இருக்கக் கூடாது.',
    supportingText: 'ஒரு உரையாடல். குறைந்த காகித வேலை. அதிக மன அமைதி.',
    getStarted: 'தொடங்குங்கள்',
    tryVoicePreview: 'குரல் உதவியாளர்',
    tapToSpeak: 'பேசத் தொடவும்',
    textPlaceholder: 'தோல்வியடைந்த கட்டணம், தாமதமான பணத்தைத் திரும்பப் பெறுதல் பற்றி எழுதுங்கள்...',
    nav: {
      home: 'முகப்பு',
      cases: 'வழக்குகள்',
      updates: 'புதுப்பிப்புகள்',
      profile: 'சுயவிவரம்',
      voice: 'குரல் உதவியாளர்',
      evidence: 'ஆதாரங்கள்',
      lab: 'AI ஆய்வகம்',
    },
    categories: {
      failedPayment: {
        title: 'தோல்வியடைந்த கட்டணம்',
        subtitle: 'UPI அல்லது கார்டு கழிக்கப்பட்டு வரவு வைக்கப்படாதது',
      },
      delayedRefund: {
        title: 'தாமதமான பணம் திரும்பல்',
        subtitle: 'ரத்து செய்யப்பட்ட டிக்கெட் அல்லது ஆர்டர் பணம் நிலுவையில்',
      },
      incorrectBilling: {
        title: 'தவறான பில்லிங்',
        subtitle: 'இரட்டைக் கட்டணம் அல்லது கூடுதல் பில் விவகாரம்',
      },
      consumerDispute: {
        title: 'நுகர்வோர் புகார்',
        subtitle: 'சேதமடைந்த பொருள் அல்லது சேவை குறைபாடு',
      },
    },
    voice: {
      listeningPrompt: 'கவனமாகக் கேட்கிறேன் — உங்கள் மொழியில் இயல்பாகப் பேசுங்கள்.',
      idlePrompt: 'மைக்ரோஃபோனைத் தொட்டு என்ன நடந்தது என்று சொல்லுங்கள்.',
      processingPrompt: 'முக்கிய விவரங்களை ஒழுங்குபடுத்துகிறேன்...',
      speakingPrompt: 'உங்கள் புகாரின் சுருக்கத்தை சரிபார்க்கவும்.',
      switchToText: 'உரைக்கு மாறு',
    },
  },
  hi: {
    tagline: 'जीवन, सरल बनाया गया।',
    heroHeadline: 'जीवन जटिल है। समाधान नहीं होने चाहिए।',
    supportingText: 'एक बातचीत। कम कागज़ी कार्रवाई। अधिक मानसिक शांति।',
    getStarted: 'शुरू करें',
    tryVoicePreview: 'वॉइस असिस्टेंट आज़माएं',
    tapToSpeak: 'बोलने के लिए टैप करें',
    textPlaceholder: 'असफल भुगतान, विलंबित रिफंड या बिलिंग समस्या के बारे में लिखें...',
    nav: {
      home: 'होम',
      cases: 'मेरे केस',
      updates: 'अपडेट्स',
      profile: 'प्रोफ़ाइल',
      voice: 'वॉइस असिस्टेंट',
      evidence: 'सबूत अपलोड',
      lab: 'AI इंटेलिजेंस लैब',
    },
    categories: {
      failedPayment: {
        title: 'असफल भुगतान',
        subtitle: 'UPI या कार्ड से पैसे कटे लेकिन व्यापारी को नहीं मिले',
      },
      delayedRefund: {
        title: 'विलंबित रिफंड',
        subtitle: 'रद्द की गई फ्लाइट या ऑर्डर का रिफंड समय सीमा से बाहर',
      },
      incorrectBilling: {
        title: 'गलत बिलिंग',
        subtitle: 'दोहरा शुल्क, छिपे चार्ज या अधिक बिल',
      },
      consumerDispute: {
        title: 'उपभोक्ता विवाद',
        subtitle: 'क्षतिग्रस्त डिलीवरी या सेवा में कमी',
      },
    },
    voice: {
      listeningPrompt: 'ध्यान से सुन रहा हूँ — अपनी भाषा में सहजता से बोलें।',
      idlePrompt: 'माइक्रोफ़ोन टैप करें और बताएं क्या हुआ।',
      processingPrompt: 'मुख्य तथ्य और समयरेखा व्यवस्थित हो रही है...',
      speakingPrompt: 'आपके मामले का संक्षिप्त विवरण यहाँ है।',
      switchToText: 'टेक्स्ट पर जाएं',
    },
  },
};
