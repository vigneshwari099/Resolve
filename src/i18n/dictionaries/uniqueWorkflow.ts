import type { AppLanguage } from '@/src/i18n/languages';

/**
 * 11-language native-script copy for the Simplified Unique Grievance
 * and Follow-Up Workflow (strictly mutually exclusive states, zero technical jargon).
 */
export interface UniqueWorkflowTranslationSet {
  newCaseSavedTitle: string;
  newCaseSavedSubtitle: string;
  existingCaseFoundBadge: string;
  existingCaseFoundTitle: string;
  existingCaseFoundSubtitle: string;
  continueExistingCase: string;
  followUpCase: string;
  startNewGrievance: string;
  clarificationBadge: string;
  clarificationTitle: string;
  clarificationBody: string;
  clarificationReferenceLabel: string;
  clarificationReferencePlaceholder: string;
  clarificationOrderLabel: string;
  clarificationOrderPlaceholder: string;
  clarificationItemLabel: string;
  clarificationItemPlaceholder: string;
  clarificationDateLabel: string;
  clarificationDatePlaceholder: string;
  clarificationUpdateRecheck: string;
  clarificationNoRefConfirm: string;
  verificationFailedTitle: string;
  verificationFailedBody: string;
  retrySafely: string;
  unfinishedDraftBadge: string;
  unfinishedDraftHint: string;
  legacyMaintenanceTitle: string;
  legacyMaintenanceHint: string;
  sameCasePreservedNote: string;
}

export const UNIQUE_WORKFLOW_TRANSLATIONS: Record<AppLanguage, UniqueWorkflowTranslationSet> = {
  en: {
    newCaseSavedTitle: 'New case saved successfully',
    newCaseSavedSubtitle:
      'Your grievance is saved in your workspace. Open your case to attach evidence, track updates, or draft a formal complaint.',
    existingCaseFoundBadge: 'Existing case found',
    existingCaseFoundTitle: 'An existing case already covers this transaction',
    existingCaseFoundSubtitle:
      'Continue on your existing case to add follow-ups, evidence, or responses instead of creating another record.',
    continueExistingCase: 'Continue Existing Case',
    followUpCase: 'Follow Up',
    startNewGrievance: 'Start New Grievance',
    clarificationBadge: 'Clarification needed',
    clarificationTitle: 'Help us confirm if this is a new issue or an existing case',
    clarificationBody:
      'You already have a case with the same merchant and amount. Continue that case if this is a follow-up, or add a distinguishing detail below to proceed as a separate issue.',
    clarificationReferenceLabel: 'Payment reference / UTR (if available)',
    clarificationReferencePlaceholder: 'e.g. 12-digit UPI UTR or bank reference',
    clarificationOrderLabel: 'Order or invoice number',
    clarificationOrderPlaceholder: 'e.g. ORD-2026-1042',
    clarificationItemLabel: 'Affected product or item',
    clarificationItemPlaceholder: 'e.g. Wireless Mouse or Flight Ticket',
    clarificationDateLabel: 'Transaction date',
    clarificationDatePlaceholder: 'e.g. 2026-12-25',
    clarificationUpdateRecheck: 'Update details & re-check',
    clarificationNoRefConfirm:
      'This is a separate transaction and I do not have a reference number yet',
    verificationFailedTitle: 'Unable to verify case uniqueness',
    verificationFailedBody:
      'We could not safely verify whether this transaction already has a case right now. Your draft is preserved and no case was created — please retry safely.',
    retrySafely: 'Retry Safely',
    unfinishedDraftBadge: 'Unfinished draft',
    unfinishedDraftHint: 'You have an unfinished grievance draft in this session.',
    legacyMaintenanceTitle: 'Legacy Record Maintenance',
    legacyMaintenanceHint: 'Optional maintenance for older unarchived draft records.',
    sameCasePreservedNote:
      'All previous evidence, complaint versions, and responses stay preserved in your existing case.',
  },
  ta: {
    newCaseSavedTitle: 'புதிய வழக்கு வெற்றிகரமாக சேமிக்கப்பட்டது',
    newCaseSavedSubtitle:
      'உங்கள் புகார் உங்கள் பணியிடத்தில் சேமிக்கப்பட்டது. சான்றுகளை இணைக்க, புதுப்பிப்புகளைப் பின்தொடர அல்லது புகார் வரைவு தயாரிக்க வழக்கைத் திறக்கவும்.',
    existingCaseFoundBadge: 'ஏற்கனவே உள்ள வழக்கு',
    existingCaseFoundTitle: 'இந்த பரிவர்த்தனைக்கு ஏற்கனவே ஒரு வழக்கு உள்ளது',
    existingCaseFoundSubtitle:
      'புதிய வழக்கை உருவாக்காமல், பின்தொடர்வுகள், சான்றுகள் அல்லது பதில்களைச் சேர்க்க உங்கள் ஏற்கனவே உள்ள வழக்கைத் தொடரவும்.',
    continueExistingCase: 'ஏற்கனவே உள்ள வழக்கைத் தொடரவும்',
    followUpCase: 'பின்தொடரவும்',
    startNewGrievance: 'புதிய புகாரைத் தொடங்கு',
    clarificationBadge: 'தெளிவுபடுத்தல் தேவை',
    clarificationTitle: 'இது புதிய பிரச்சினையா அல்லது ஏற்கனவே உள்ள வழக்கா என்பதை உறுதிப்படுத்தவும்',
    clarificationBody:
      'இதே வணிகர் மற்றும் தொகையுடன் ஒரு வழக்கு ஏற்கனவே உள்ளது. இது பின்தொடர்வு என்றால் அந்த வழக்கைத் தொடரவும், அல்லது தனிப் பரிவர்த்தனை என்றால் வேறுபடுத்தும் விவரத்தைக் கீழே சேர்க்கவும்.',
    clarificationReferenceLabel: 'கட்டண குறிப்பு எண் / UTR (இருந்தால்)',
    clarificationReferencePlaceholder: 'எ.கா. 12 இலக்க UPI UTR அல்லது வங்கி குறிப்பு',
    clarificationOrderLabel: 'ஆர்டர் அல்லது ரசீது எண்',
    clarificationOrderPlaceholder: 'எ.கா. ORD-2026-1042',
    clarificationItemLabel: 'பாதிக்கப்பட்ட பொருள் அல்லது சேவை',
    clarificationItemPlaceholder: 'எ.கா. வயர்லெஸ் மவுஸ் அல்லது விமான டிக்கெட்',
    clarificationDateLabel: 'பரிவர்த்தனை தேதி',
    clarificationDatePlaceholder: 'எ.கா. 2026-12-25',
    clarificationUpdateRecheck: 'விவரங்களைப் புதுப்பித்து மீண்டும் சரிபார்க்கவும்',
    clarificationNoRefConfirm:
      'இது தனி பரிவர்த்தனை, என்னிடம் இன்னும் குறிப்பு எண் இல்லை',
    verificationFailedTitle: 'வழக்கு தனித்துவத்தைச் சரிபார்க்க முடியவில்லை',
    verificationFailedBody:
      'இந்த பரிவர்த்தனைக்கு ஏற்கனவே வழக்கு உள்ளதா என்பதை இப்போது பாதுகாப்பாக சரிபார்க்க முடியவில்லை. உங்கள் வரைவு பாதுகாக்கப்பட்டுள்ளது, புதிய வழக்கு உருவாக்கப்படவில்லை — மீண்டும் முயற்சிக்கவும்.',
    retrySafely: 'பாதுகாப்பாக மீண்டும் முயற்சிக்கவும்',
    unfinishedDraftBadge: 'முழுமையடையாத வரைவு',
    unfinishedDraftHint: 'இந்த அமர்வில் முழுமையடையாத புகார் வரைவு உள்ளது.',
    legacyMaintenanceTitle: 'பழைய பதிவுகள் பராமரிப்பு',
    legacyMaintenanceHint: 'பழைய காப்பகப்படுத்தப்படாத வரைவு பதிவுகளுக்கான விருப்ப பராமரிப்பு.',
    sameCasePreservedNote:
      'முந்தைய சான்றுகள், புகார் பதிப்புகள் மற்றும் பதில்கள் அனைத்தும் உங்கள் ஏற்கனவே உள்ள வழக்கில் பாதுகாக்கப்படுகின்றன.',
  },
  hi: {
    newCaseSavedTitle: 'नया मामला सफलतापूर्वक सहेजा गया',
    newCaseSavedSubtitle:
      'आपकी शिकायत आपके कार्यक्षेत्र में सहेजी गई है। साक्ष्य जोड़ने, अपडेट ट्रैक करने या शिकायत ड्राफ्ट करने के लिए मामला खोलें।',
    existingCaseFoundBadge: 'मौजूदा मामला मिला',
    existingCaseFoundTitle: 'इस लेनदेन के लिए पहले से एक मामला दर्ज है',
    existingCaseFoundSubtitle:
      'नया रिकॉर्ड बनाने के बजाय फॉलो-अप, साक्ष्य या जवाब जोड़ने के लिए अपने मौजूदा मामले को जारी रखें।',
    continueExistingCase: 'मौजूदा मामला जारी रखें',
    followUpCase: 'फॉलो-अप करें',
    startNewGrievance: 'नई शिकायत शुरू करें',
    clarificationBadge: 'स्पष्टीकरण आवश्यक',
    clarificationTitle: 'कृपया पुष्टि करें कि यह नया मुद्दा है या मौजूदा मामला',
    clarificationBody:
      'इसी व्यापारी और राशि के लिए पहले से एक मामला मौजूद है। यदि यह उसी का फॉलो-अप है तो उस मामले को जारी रखें, या अलग लेनदेन के लिए नीचे पहचान विवरण जोड़ें।',
    clarificationReferenceLabel: 'भुगतान संदर्भ / UTR (यदि उपलब्ध हो)',
    clarificationReferencePlaceholder: 'उदा. 12-अंकीय UPI UTR या बैंक संदर्भ',
    clarificationOrderLabel: 'ऑर्डर या चालान संख्या',
    clarificationOrderPlaceholder: 'उदा. ORD-2026-1042',
    clarificationItemLabel: 'प्रभावित उत्पाद या वस्तु',
    clarificationItemPlaceholder: 'उदा. वायरलेस माउस या फ्लाइट टिकट',
    clarificationDateLabel: 'लेनदेन की तारीख',
    clarificationDatePlaceholder: 'उदा. 2026-12-25',
    clarificationUpdateRecheck: 'विवरण अपडेट करें और पुनः जांचें',
    clarificationNoRefConfirm:
      'यह एक अलग लेनदेन है और मेरे पास अभी संदर्भ संख्या नहीं है',
    verificationFailedTitle: 'मामले की विशिष्टता सत्यापित नहीं हो सकी',
    verificationFailedBody:
      'हम अभी सुरक्षित रूप से यह सत्यापित नहीं कर सके कि इस लेनदेन का मामला पहले से है या नहीं। आपका ड्राफ्ट सुरक्षित है और कोई नया मामला नहीं बनाया गया — कृपया सुरक्षित रूप से पुनः प्रयास करें।',
    retrySafely: 'सुरक्षित रूप से पुनः प्रयास करें',
    unfinishedDraftBadge: 'अधूरा ड्राफ्ट',
    unfinishedDraftHint: 'इस सत्र में आपका एक अधूरा शिकायत ड्राफ्ट सुरक्षित है।',
    legacyMaintenanceTitle: 'पुराने रिकॉर्ड का रखरखाव',
    legacyMaintenanceHint: 'पुराने ड्राफ्ट रिकॉर्ड्स के लिए वैकल्पिक रखरखाव।',
    sameCasePreservedNote:
      'सभी पिछले साक्ष्य, शिकायत संस्करण और उत्तर आपके मौजूदा मामले में सुरक्षित रहते हैं।',
  },
  te: {
    newCaseSavedTitle: 'కొత్త కేసు విజయవంతంగా సేవ్ చేయబడింది',
    newCaseSavedSubtitle:
      'మీ ఫిర్యాదు మీ వర్క్‌స్పేస్‌లో సేవ్ చేయబడింది. ఆధారాలు జోడించడానికి, అప్‌డేట్‌లను ట్రాక్ చేయడానికి లేదా ఫిర్యాదు డ్రాఫ్ట్ చేయడానికి కేసును తెరవండి.',
    existingCaseFoundBadge: 'ఇప్పటికే ఉన్న కేసు',
    existingCaseFoundTitle: 'ఈ లావాదేవీకి ఇప్పటికే ఒక కేసు నమోదై ఉంది',
    existingCaseFoundSubtitle:
      'కొత్త రికార్డును సృష్టించకుండా ఫాలో-అప్‌లు, ఆధారాలు లేదా సమాధానాలను జోడించడానికి మీ ప్రస్తుత కేసును కొనసాగించండి.',
    continueExistingCase: 'ప్రస్తుత కేసును కొనసాగించండి',
    followUpCase: 'ఫాలో అప్ చేయండి',
    startNewGrievance: 'కొత్త ఫిర్యాదు ప్రారంభించండి',
    clarificationBadge: 'స్పష్టత అవసరం',
    clarificationTitle: 'ఇది కొత్త సమస్యనా లేదా ప్రస్తుత కేసునా అని నిర్ధారించండి',
    clarificationBody:
      'ఇదే వ్యాపారి మరియు మొత్తంతో ఇప్పటికే ఒక కేసు ఉంది. ఇది ఫాలో-అప్ అయితే ఆ కేసును కొనసాగించండి, లేదా వేరే లావాదేవీ అయితే గుర్తింపు వివరాలను క్రింద జోడించండి.',
    clarificationReferenceLabel: 'చెల్లింపు రిఫరెన్స్ / UTR (అందుబాటులో ఉంటే)',
    clarificationReferencePlaceholder: 'ఉదా. 12 అంకెల UPI UTR లేదా బ్యాంక్ రిఫరెన్స్',
    clarificationOrderLabel: 'ఆర్డర్ లేదా ఇన్‌వాయిస్ నంబర్',
    clarificationOrderPlaceholder: 'ఉదా. ORD-2026-1042',
    clarificationItemLabel: 'ప్రభావిత ఉత్పత్తి లేదా వస్తువు',
    clarificationItemPlaceholder: 'ఉదా. వైర్‌లెస్ మౌస్ లేదా ఫ్లైట్ టికెట్',
    clarificationDateLabel: 'లావాదేవీ తేదీ',
    clarificationDatePlaceholder: 'ఉదా. 2026-12-25',
    clarificationUpdateRecheck: 'వివరాలను అప్‌డేట్ చేసి మళ్ళీ తనిఖీ చేయండి',
    clarificationNoRefConfirm:
      'ఇది వేరే లావాదేవీ మరియు నా వద్ద ఇంకా రిఫరెన్స్ నంబర్ లేదు',
    verificationFailedTitle: 'కేసు ప్రత్యేకతను ధృవీకరించలేకపోయాము',
    verificationFailedBody:
      'ఈ లావాదేవీకి ఇప్పటికే కేసు ఉందో లేదో ఇప్పుడు సురక్షితంగా తనిఖీ చేయలేకపోయాము. మీ డ్రాఫ్ట్ భద్రంగా ఉంది, కొత్త కేసు సృష్టించబడలేదు — దయచేసి మళ్లీ ప్రయత్నించండి.',
    retrySafely: 'సురక్షితంగా మళ్లీ ప్రయత్నించండి',
    unfinishedDraftBadge: 'అసంపూర్తి డ్రాఫ్ట్',
    unfinishedDraftHint: 'ఈ సెషన్‌లో మీకు అసంపూర్తి ఫిర్యాదు డ్రాఫ్ట్ ఉంది.',
    legacyMaintenanceTitle: 'పాత రికార్డుల నిర్వహణ',
    legacyMaintenanceHint: 'పాత డ్రాఫ్ట్ రికార్డుల కోసం ఐచ్ఛిక నిర్వహణ.',
    sameCasePreservedNote:
      'మునుపటి ఆధారాలు, ఫిర్యాదు వెర్షన్లు మరియు ప్రతిస్పందనలు అన్నీ మీ ప్రస్తుత కేసులో సురక్షితంగా ఉంటాయి.',
  },
  kn: {
    newCaseSavedTitle: 'ಹೊಸ ಪ್ರಕರಣ ಯಶಸ್ವಿಯಾಗಿ ಉಳಿಸಲಾಗಿದೆ',
    newCaseSavedSubtitle:
      'ನಿಮ್ಮ ದೂರು ನಿಮ್ಮ ಕಾರ್ಯಕ್ಷೇತ್ರದಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ. ಪುರಾವೆ ಸೇರಿಸಲು, ನವೀಕರಣಗಳನ್ನು ಟ್ರ್ಯಾಕ್ ಮಾಡಲು ಅಥವಾ ದೂರು ರಚಿಸಲು ಪ್ರಕರಣವನ್ನು ತೆರೆಯಿರಿ.',
    existingCaseFoundBadge: 'ಅಸ್ತಿತ್ವದಲ್ಲಿರುವ ಪ್ರಕರಣ',
    existingCaseFoundTitle: 'ಈ ವಹಿವಾಟಿಗೆ ಈಗಾಗಲೇ ಒಂದು ಪ್ರಕರಣವಿದೆ',
    existingCaseFoundSubtitle:
      'ಹೊಸ ದಾಖಲೆ ರಚಿಸದೆ ಫಾಲೋ-ಅಪ್, ಪುರಾವೆ ಅಥವಾ ಪ್ರತಿಕ್ರಿಯೆಗಳನ್ನು ಸೇರಿಸಲು ನಿಮ್ಮ ಅಸ್ತಿತ್ವದಲ್ಲಿರುವ ಪ್ರಕರಣವನ್ನು ಮುಂದುವರಿಸಿ.',
    continueExistingCase: 'ಅಸ್ತಿತ್ವದಲ್ಲಿರುವ ಪ್ರಕರಣ ಮುಂದುವರಿಸಿ',
    followUpCase: 'ಫಾಲೋ-ಅಪ್ ಮಾಡಿ',
    startNewGrievance: 'ಹೊಸ ದೂರು ಪ್ರಾರಂಭಿಸಿ',
    clarificationBadge: 'ಸ್ಪಷ್ಟನೆ ಅಗತ್ಯವಿದೆ',
    clarificationTitle: 'ಇದು ಹೊಸ ಸಮಸ್ಯೆಯೇ ಅಥವಾ ಅಸ್ತಿತ್ವದಲ್ಲಿರುವ ಪ್ರಕರಣವೇ ಎಂದು ಖಚಿತಪಡಿಸಿ',
    clarificationBody:
      'ಇದೇ ವ್ಯಾಪಾರಿ ಮತ್ತು ಮೊತ್ತಕ್ಕೆ ಈಗಾಗಲೇ ಒಂದು ಪ್ರಕರಣವಿದೆ. ಇದು ಫಾಲೋ-ಅಪ್ ಆಗಿದ್ದರೆ ಆ ಪ್ರಕರಣವನ್ನು ಮುಂದುವರಿಸಿ, ಅಥವಾ ಪ್ರತ್ಯೇಕ ವಹಿವಾಟಾಗಿದ್ದರೆ ಕೆಳಗೆ ವಿವರ ಸೇರಿಸಿ.',
    clarificationReferenceLabel: 'ಪಾವತಿ ಉಲ್ಲೇಖ / UTR (ಲಭ್ಯವಿದ್ದರೆ)',
    clarificationReferencePlaceholder: 'ಉದಾ. 12 ಅಂಕಿಯ UPI UTR ಅಥವಾ ಬ್ಯಾಂಕ್ ಉಲ್ಲೇಖ',
    clarificationOrderLabel: 'ಆರ್ಡರ್ ಅಥವಾ ಇನ್‌ವಾಯ್ಸ್ ಸಂಖ್ಯೆ',
    clarificationOrderPlaceholder: 'ಉದಾ. ORD-2026-1042',
    clarificationItemLabel: 'ಸಂಬಂಧಿತ ಉತ್ಪನ್ನ ಅಥವಾ ವಸ್ತು',
    clarificationItemPlaceholder: 'ಉದಾ. ವೈರ್‌ಲೆಸ್ ಮೌಸ್ ಅಥವಾ ವಿಮಾನ ಟಿಕೆಟ್',
    clarificationDateLabel: 'ವಹಿವಾಟಿನ ದಿನಾಂಕ',
    clarificationDatePlaceholder: 'ಉದಾ. 2026-12-25',
    clarificationUpdateRecheck: 'ವಿವರಗಳನ್ನು ನವೀಕರಿಸಿ ಮತ್ತು ಮರುಪರಿಶೀಲಿಸಿ',
    clarificationNoRefConfirm:
      'ಇದು ಪ್ರತ್ಯೇಕ ವಹಿವಾಟು ಮತ್ತು ನನ್ನ ಬಳಿ ಇನ್ನೂ ಉಲ್ಲೇಖ ಸಂಖ್ಯೆ ಇಲ್ಲ',
    verificationFailedTitle: 'ಪ್ರಕರಣದ ಅನನ್ಯತೆಯನ್ನು ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ',
    verificationFailedBody:
      'ಈ ವಹಿವಾಟಿಗೆ ಈಗಾಗಲೇ ಪ್ರಕರಣವಿದೆಯೇ ಎಂದು ಸುರಕ್ಷಿತವಾಗಿ ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ನಿಮ್ಮ ಕರಡು ಸುರಕ್ಷಿತವಾಗಿದೆ ಮತ್ತು ಹೊಸ ಪ್ರಕರಣ ರಚಿಸಲಾಗಿಲ್ಲ — ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    retrySafely: 'ಸುರಕ್ಷಿತವಾಗಿ ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ',
    unfinishedDraftBadge: 'ಅಪೂರ್ಣ ಕರಡು',
    unfinishedDraftHint: 'ಈ ಸೆಷನ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಅಪೂರ್ಣ ದೂರು ಕರಡು ಉಳಿದಿದೆ.',
    legacyMaintenanceTitle: 'ಹಳೆಯ ದಾಖಲೆಗಳ ನಿರ್ವಹಣೆ',
    legacyMaintenanceHint: 'ಹಳೆಯ ಕರಡು ದಾಖಲೆಗಳಿಗಾಗಿ ಐಚ್ಛಿಕ ನಿರ್ವಹಣೆ.',
    sameCasePreservedNote:
      'ಎಲ್ಲಾ ಹಿಂದಿನ ಪುರಾವೆಗಳು, ದೂರು ಆವೃತ್ತಿಗಳು ಮತ್ತು ಪ್ರತಿಕ್ರಿಯೆಗಳು ನಿಮ್ಮ ಅಸ್ತಿತ್ವದಲ್ಲಿರುವ ಪ್ರಕರಣದಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತವೆ.',
  },
  ml: {
    newCaseSavedTitle: 'പുതിയ കേസ് വിജയകരമായി സേവ് ചെയ്തു',
    newCaseSavedSubtitle:
      'നിങ്ങളുടെ പരാതി വർക്ക്‌സ്‌പേസിൽ സേവ് ചെയ്തിട്ടുണ്ട്. തെളിവുകൾ ചേർക്കാനും അപ്‌ഡേറ്റുകൾ ട്രാക്ക് ചെയ്യാനും പരാതി തയ്യാറാക്കാനും കേസ് തുറക്കുക.',
    existingCaseFoundBadge: 'നിലവിലുള്ള കേസ് കണ്ടെത്തി',
    existingCaseFoundTitle: 'ഈ ഇടപാടിന് ഇതിനകം ഒരു കേസ് നിലവിലുണ്ട്',
    existingCaseFoundSubtitle:
      'പുതിയ റെക്കോർഡ് സൃഷ്ടിക്കാതെ ഫോളോ-അപ്പ്, തെളിവുകൾ അല്ലെങ്കിൽ മറുപടികൾ ചേർക്കാൻ നിങ്ങളുടെ നിലവിലുള്ള കേസ് തുടരുക.',
    continueExistingCase: 'നിലവിലുള്ള കേസ് തുടരുക',
    followUpCase: 'ഫോളോ അപ്പ് ചെയ്യുക',
    startNewGrievance: 'പുതിയ പരാതി ആരംഭിക്കുക',
    clarificationBadge: 'വ്യക്തത ആവശ്യമാണ്',
    clarificationTitle: 'ഇത് പുതിയ പ്രശ്നമാണോ നിലവിലുള്ള കേസ് ആണോ എന്ന് ഉറപ്പാക്കുക',
    clarificationBody:
      'ഇതേ വ്യാപാരിയും തുകയും ഉള്ള ഒരു കേസ് ഇതിനകം ഉണ്ട്. ഇത് ഫോളോ-അപ്പ് ആണെങ്കിൽ ആ കേസ് തുടരുക, അല്ലെങ്കിൽ വ്യത്യസ്ത ഇടപാടാണെങ്കിൽ താഴെ തിരിച്ചറിയൽ വിവരം ചേർക്കുക.',
    clarificationReferenceLabel: 'പേയ്‌മെന്റ് റഫറൻസ് / UTR (ലഭ്യമെങ്കിൽ)',
    clarificationReferencePlaceholder: 'ഉദാ. 12 അക്ക UPI UTR അല്ലെങ്കിൽ ബാങ്ക് റഫറൻസ്',
    clarificationOrderLabel: 'ഓർഡർ അല്ലെങ്കിൽ ഇൻവോയ്സ് നമ്പർ',
    clarificationOrderPlaceholder: 'ഉദാ. ORD-2026-1042',
    clarificationItemLabel: 'ബാധിക്കപ്പെട്ട ഉൽപ്പന്നം അല്ലെങ്കിൽ ഇനം',
    clarificationItemPlaceholder: 'ഉദാ. വയർലെസ് മൗസ് അല്ലെങ്കിൽ ഫ്ലൈറ്റ് ടിക്കറ്റ്',
    clarificationDateLabel: 'ഇടപാട് തീയതി',
    clarificationDatePlaceholder: 'ഉദാ. 2026-12-25',
    clarificationUpdateRecheck: 'വിവരങ്ങൾ അപ്‌ഡേറ്റ് ചെയ്ത് വീണ്ടും പരിശോധിക്കുക',
    clarificationNoRefConfirm:
      'ഇത് വ്യത്യസ്ത ഇടപാടാണ്, എന്റെ പക്കൽ ഇതുവരെ റഫറൻസ് നമ്പർ ഇല്ല',
    verificationFailedTitle: 'കേസിന്റെ പ്രത്യേകത പരിശോധിക്കാനായില്ല',
    verificationFailedBody:
      'ഈ ഇടപാടിന് ഇതിനകം കേസ് ഉണ്ടോ എന്ന് സുരക്ഷിതമായി പരിശോധിക്കാനായില്ല. നിങ്ങളുടെ ഡ്രാഫ്റ്റ് സുരക്ഷിതമാണ്, പുതിയ കേസ് സൃഷ്ടിച്ചിട്ടില്ല — ദയവായി വീണ്ടും ശ്രമിക്കുക.',
    retrySafely: 'സുരക്ഷിതമായി വീണ്ടും ശ്രമിക്കുക',
    unfinishedDraftBadge: 'അപൂർണ്ണ ഡ്രാഫ്റ്റ്',
    unfinishedDraftHint: 'ഈ സെഷനിൽ പൂർത്തിയാക്കാത്ത ഒരു പരാതി ഡ്രാഫ്റ്റ് ഉണ്ട്.',
    legacyMaintenanceTitle: 'പഴയ രേഖകളുടെ പരിപാലനം',
    legacyMaintenanceHint: 'പഴയ ഡ്രാഫ്റ്റ് രേഖകൾക്കായുള്ള ഓപ്ഷണൽ പരിപാലനം.',
    sameCasePreservedNote:
      'മുൻ തെളിവുകൾ, പരാതി പതിപ്പുകൾ, മറുപടികൾ എന്നിവയെല്ലാം നിങ്ങളുടെ നിലവിലുള്ള കേസിൽ സുരക്ഷിതമായി തുടരും.',
  },
  bn: {
    newCaseSavedTitle: 'নতুন মামলা সফলভাবে সংরক্ষিত হয়েছে',
    newCaseSavedSubtitle:
      'আপনার অভিযোগ আপনার ওয়ার্কস্পেসে সংরক্ষিত হয়েছে। প্রমাণ যোগ করতে, আপডেট ট্র্যাক করতে বা অভিযোগ খসড়া করতে মামলাটি খুলুন।',
    existingCaseFoundBadge: 'বিদ্যমান মামলা পাওয়া গেছে',
    existingCaseFoundTitle: 'এই লেনদেনের জন্য ইতিমধ্যেই একটি মামলা রয়েছে',
    existingCaseFoundSubtitle:
      'নতুন রেকর্ড তৈরি না করে ফলো-আপ, প্রমাণ বা উত্তর যোগ করতে আপনার বিদ্যমান মামলায় এগিয়ে যান।',
    continueExistingCase: 'বিদ্যমান মামলা চালিয়ে যান',
    followUpCase: 'ফলো-আপ করুন',
    startNewGrievance: 'নতুন অভিযোগ শুরু করুন',
    clarificationBadge: 'স্পষ্টীকরণ প্রয়োজন',
    clarificationTitle: 'এটি নতুন সমস্যা নাকি বিদ্যমান মামলা তা নিশ্চিত করুন',
    clarificationBody:
      'একই বিক্রেতা ও পরিমাণের জন্য আপনার ইতিমধ্যে একটি মামলা আছে। এটি ফলো-আপ হলে সেই মামলায় চালিয়ে যান, অথবা আলাদা লেনদেন হলে নিচে শনাক্তকারী বিবরণ যোগ করুন।',
    clarificationReferenceLabel: 'পেমেন্ট রেফারেন্স / UTR (থাকলে)',
    clarificationReferencePlaceholder: 'যেমন ১২-অঙ্কের UPI UTR বা ব্যাংক রেফারেন্স',
    clarificationOrderLabel: 'অর্ডার বা ইনভয়েস নম্বর',
    clarificationOrderPlaceholder: 'যেমন ORD-2026-1042',
    clarificationItemLabel: 'সংশ্লিষ্ট পণ্য বা আইটেম',
    clarificationItemPlaceholder: 'যেমন ওয়্যারলেস মাউস বা ফ্লাইট টিকিট',
    clarificationDateLabel: 'লেনদেনের তারিখ',
    clarificationDatePlaceholder: 'যেমন 2026-12-25',
    clarificationUpdateRecheck: 'বিবরণ আপডেট করে পুনরায় যাচাই করুন',
    clarificationNoRefConfirm:
      'এটি একটি আলাদা লেনদেন এবং আমার কাছে এখনও রেফারেন্স নম্বর নেই',
    verificationFailedTitle: 'মামলার স্বতন্ত্রতা যাচাই করা যায়নি',
    verificationFailedBody:
      'এই লেনদেনের জন্য ইতিমধ্যে মামলা আছে কিনা তা এখন নিরাপদে যাচাই করা যায়নি। আপনার খসড়া সুরক্ষিত আছে এবং কোনো নতুন মামলা তৈরি হয়নি — অনুগ্রহ করে নিরাপদে আবার চেষ্টা করুন।',
    retrySafely: 'নিরাপদে আবার চেষ্টা করুন',
    unfinishedDraftBadge: 'অসমাপ্ত খসড়া',
    unfinishedDraftHint: 'এই সেশনে আপনার একটি অসমাপ্ত অভিযোগ খসড়া রয়েছে।',
    legacyMaintenanceTitle: 'পুরানো রেকর্ড রক্ষণাবেক্ষণ',
    legacyMaintenanceHint: 'পুরানো খসড়া রেকর্ডের জন্য ঐচ্ছিক রক্ষণাবেক্ষণ।',
    sameCasePreservedNote:
      'আগের সমস্ত প্রমাণ, অভিযোগের সংস্করণ এবং উত্তর আপনার বিদ্যমান মামলায় সুরক্ষিত থাকে।',
  },
  mr: {
    newCaseSavedTitle: 'नवीन केस यशस्वीरित्या जतन झाली',
    newCaseSavedSubtitle:
      'तुमची तक्रार तुमच्या कार्यक्षेत्रात जतन झाली आहे. पुरावे जोडण्यासाठी, अपडेट्स पाहण्यासाठी किंवा तक्रार मसुदा तयार करण्यासाठी केस उघडा.',
    existingCaseFoundBadge: 'विद्यमान केस आढळली',
    existingCaseFoundTitle: 'या व्यवहारासाठी आधीच एक केस नोंदवली आहे',
    existingCaseFoundSubtitle:
      'नवीन नोंद तयार करण्याऐवजी फॉलो-अप, पुरावे किंवा प्रतिसाद जोडण्यासाठी तुमची विद्यमान केस सुरू ठेवा.',
    continueExistingCase: 'विद्यमान केस सुरू ठेवा',
    followUpCase: 'फॉलो-अप करा',
    startNewGrievance: 'नवीन तक्रार सुरू करा',
    clarificationBadge: 'स्पष्टीकरण आवश्यक',
    clarificationTitle: 'हा नवीन विषय आहे की विद्यमान केस याची खात्री करा',
    clarificationBody:
      'याच विक्रेत्यासाठी आणि रकमेसाठी आधीच एक केस आहे. हा फॉलो-अप असल्यास ती केस सुरू ठेवा, किंवा वेगळा व्यवहार असल्यास खाली ओळख तपशील जोडा.',
    clarificationReferenceLabel: 'पेमेंट संदर्भ / UTR (उपलब्ध असल्यास)',
    clarificationReferencePlaceholder: 'उदा. १२-अंकी UPI UTR किंवा बँक संदर्भ',
    clarificationOrderLabel: 'ऑर्डर किंवा बिल क्रमांक',
    clarificationOrderPlaceholder: 'उदा. ORD-2026-1042',
    clarificationItemLabel: 'संबंधित उत्पादन किंवा वस्तू',
    clarificationItemPlaceholder: 'उदा. वायरलेस माउस किंवा फ्लाइट तिकीट',
    clarificationDateLabel: 'व्यवहाराची तारीख',
    clarificationDatePlaceholder: 'उदा. 2026-12-25',
    clarificationUpdateRecheck: 'तपशील अद्यतनित करा आणि पुन्हा तपासा',
    clarificationNoRefConfirm:
      'हा वेगळा व्यवहार आहे आणि माझ्याकडे अद्याप संदर्भ क्रमांक नाही',
    verificationFailedTitle: 'केसची वेगळेपणा पडताळणी होऊ शकली नाही',
    verificationFailedBody:
      'या व्यवहारासाठी आधीच केस आहे का हे सध्या सुरक्षितपणे तपासता आले नाही. तुमचा मसुदा सुरक्षित आहे आणि नवीन केस तयार झालेली नाही — कृपया पुन्हा प्रयत्न करा.',
    retrySafely: 'सुरक्षितपणे पुन्हा प्रयत्न करा',
    unfinishedDraftBadge: 'अपूर्ण मसुदा',
    unfinishedDraftHint: 'या सत्रात तुमचा एक अपूर्ण तक्रार मसुदा आहे.',
    legacyMaintenanceTitle: 'जुन्या नोंदींची देखभाल',
    legacyMaintenanceHint: 'जुन्या मसुदा नोंदींसाठी पर्यायी देखभाल.',
    sameCasePreservedNote:
      'मागील सर्व पुरावे, तक्रार आवृत्त्या आणि प्रतिसाद तुमच्या विद्यमान केसमध्ये सुरक्षित राहतात.',
  },
  gu: {
    newCaseSavedTitle: 'નવો કેસ સફળતાપૂર્વક સાચવાયો',
    newCaseSavedSubtitle:
      'તમારી ફરિયાદ તમારા વર્કસ્પેસમાં સાચવાઈ છે. પુરાવા ઉમેરવા, અપડેટ્સ ટ્રૅક કરવા અથવા ફરિયાદનો મુસદ્દો તૈયાર કરવા કેસ ખોલો.',
    existingCaseFoundBadge: 'હાલનો કેસ મળ્યો',
    existingCaseFoundTitle: 'આ વ્યવહાર માટે પહેલેથી જ એક કેસ નોંધાયેલો છે',
    existingCaseFoundSubtitle:
      'નવો રેકોર્ડ બનાવવાને બદલે ફોલો-અપ, પુરાવા અથવા જવાબો ઉમેરવા માટે તમારો હાલનો કેસ ચાલુ રાખો.',
    continueExistingCase: 'હાલનો કેસ ચાલુ રાખો',
    followUpCase: 'ફોલો-અપ કરો',
    startNewGrievance: 'નવી ફરિયાદ શરૂ કરો',
    clarificationBadge: 'સ્પષ્ટતા જરૂરી',
    clarificationTitle: 'આ નવો મુદ્દો છે કે હાલનો કેસ તે ખાતરી કરો',
    clarificationBody:
      'આ જ વેપારી અને રકમ માટે પહેલેથી એક કેસ છે. જો આ ફોલો-અપ હોય તો તે કેસ ચાલુ રાખો, અથવા અલગ વ્યવહાર માટે નીચે ઓળખ વિગત ઉમેરો.',
    clarificationReferenceLabel: 'ચુકવણી સંદર્ભ / UTR (જો ઉપલબ્ધ હોય તો)',
    clarificationReferencePlaceholder: 'દા.ત. 12-અંકનો UPI UTR અથવા બેંક સંદર્ભ',
    clarificationOrderLabel: 'ઓર્ડર અથવા ઇનવોઇસ નંબર',
    clarificationOrderPlaceholder: 'દા.ત. ORD-2026-1042',
    clarificationItemLabel: 'સંબંધિત ઉત્પાદન અથવા વસ્તુ',
    clarificationItemPlaceholder: 'દા.ત. વાયરલેસ માઉસ અથવા ફ્લાઇટ ટિકિટ',
    clarificationDateLabel: 'વ્યવહારની તારીખ',
    clarificationDatePlaceholder: 'દા.ત. 2026-12-25',
    clarificationUpdateRecheck: 'વિગતો અપડેટ કરો અને ફરી તપાસો',
    clarificationNoRefConfirm:
      'આ એક અલગ વ્યવહાર છે અને મારી પાસે હજી સંદર્ભ નંબર નથી',
    verificationFailedTitle: 'કેસની અનન્યતા ચકાસી શકાઈ નથી',
    verificationFailedBody:
      'આ વ્યવહાર માટે પહેલેથી કેસ છે કે નહીં તે અત્યારે સુરક્ષિત રીતે ચકાસી શકાયું નથી. તમારો મુસદ્દો સુરક્ષિત છે અને કોઈ નવો કેસ બન્યો નથી — કૃપા કરીને સુરક્ષિત રીતે ફરી પ્રયાસ કરો.',
    retrySafely: 'સુરક્ષિત રીતે ફરી પ્રયાસ કરો',
    unfinishedDraftBadge: 'અધૂરો મુસદ્દો',
    unfinishedDraftHint: 'આ સત્રમાં તમારો એક અધૂરો ફરિયાદ મુસદ્દો છે.',
    legacyMaintenanceTitle: 'જૂના રેકોર્ડ્સની જાળવણી',
    legacyMaintenanceHint: 'જૂના મુસદ્દા રેકોર્ડ્સ માટે વૈકલ્પિક જાળવણી.',
    sameCasePreservedNote:
      'અગાઉના તમામ પુરાવા, ફરિયાદની આવૃત્તિઓ અને પ્રતિસાદો તમારા હાલના કેસમાં સુરક્ષિત રહે છે.',
  },
  pa: {
    newCaseSavedTitle: 'ਨਵਾਂ ਕੇਸ ਸਫਲਤਾਪੂਰਵਕ ਸੇਵ ਹੋ ਗਿਆ',
    newCaseSavedSubtitle:
      'ਤੁਹਾਡੀ ਸ਼ਿਕਾਇਤ ਤੁਹਾਡੇ ਵਰਕਸਪੇਸ ਵਿੱਚ ਸੇਵ ਹੋ ਗਈ ਹੈ। ਸਬੂਤ ਜੋੜਨ, ਅੱਪਡੇਟ ਟਰੈਕ ਕਰਨ ਜਾਂ ਸ਼ਿਕਾਇਤ ਡਰਾਫਟ ਕਰਨ ਲਈ ਕੇਸ ਖੋਲ੍ਹੋ।',
    existingCaseFoundBadge: 'ਮੌਜੂਦਾ ਕੇਸ ਮਿਲਿਆ',
    existingCaseFoundTitle: 'ਇਸ ਲੈਣ-ਦੇਣ ਲਈ ਪਹਿਲਾਂ ਹੀ ਇੱਕ ਕੇਸ ਦਰਜ ਹੈ',
    existingCaseFoundSubtitle:
      'ਨਵਾਂ ਰਿਕਾਰਡ ਬਣਾਉਣ ਦੀ ਬਜਾਏ ਫਾਲੋ-ਅੱਪ, ਸਬੂਤ ਜਾਂ ਜਵਾਬ ਜੋੜਨ ਲਈ ਆਪਣਾ ਮੌਜੂਦਾ ਕੇਸ ਜਾਰੀ ਰੱਖੋ।',
    continueExistingCase: 'ਮੌਜੂਦਾ ਕੇਸ ਜਾਰੀ ਰੱਖੋ',
    followUpCase: 'ਫਾਲੋ-ਅੱਪ ਕਰੋ',
    startNewGrievance: 'ਨਵੀਂ ਸ਼ਿਕਾਇਤ ਸ਼ੁਰੂ ਕਰੋ',
    clarificationBadge: 'ਸਪੱਸ਼ਟੀਕਰਨ ਲੋੜੀਂਦਾ',
    clarificationTitle: 'ਪੁਸ਼ਟੀ ਕਰੋ ਕਿ ਇਹ ਨਵਾਂ ਮਸਲਾ ਹੈ ਜਾਂ ਮੌਜੂਦਾ ਕੇਸ',
    clarificationBody:
      'ਇਸੇ ਵਪਾਰੀ ਅਤੇ ਰਕਮ ਲਈ ਪਹਿਲਾਂ ਹੀ ਇੱਕ ਕੇਸ ਮੌਜੂਦ ਹੈ। ਜੇ ਇਹ ਫਾਲੋ-ਅੱਪ ਹੈ ਤਾਂ ਉਸ ਕੇਸ ਨੂੰ ਜਾਰੀ ਰੱਖੋ, ਜਾਂ ਵੱਖਰੇ ਲੈਣ-ਦੇਣ ਲਈ ਹੇਠਾਂ ਪਛਾਣ ਵੇਰਵਾ ਜੋੜੋ।',
    clarificationReferenceLabel: 'ਭੁਗਤਾਨ ਰੈਫਰੈਂਸ / UTR (ਜੇ ਉਪਲਬਧ ਹੋਵੇ)',
    clarificationReferencePlaceholder: 'ਜਿਵੇਂ 12-ਅੰਕਾਂ ਦਾ UPI UTR ਜਾਂ ਬੈਂਕ ਰੈਫਰੈਂਸ',
    clarificationOrderLabel: 'ਆਰਡਰ ਜਾਂ ਇਨਵੌਇਸ ਨੰਬਰ',
    clarificationOrderPlaceholder: 'ਜਿਵੇਂ ORD-2026-1042',
    clarificationItemLabel: 'ਪ੍ਰਭਾਵਿਤ ਉਤਪਾਦ ਜਾਂ ਵਸਤੂ',
    clarificationItemPlaceholder: 'ਜਿਵੇਂ ਵਾਇਰਲੈੱਸ ਮਾਊਸ ਜਾਂ ਫਲਾਈਟ ਟਿਕਟ',
    clarificationDateLabel: 'ਲੈਣ-ਦੇਣ ਦੀ ਮਿਤੀ',
    clarificationDatePlaceholder: 'ਜਿਵੇਂ 2026-12-25',
    clarificationUpdateRecheck: 'ਵੇਰਵੇ ਅੱਪਡੇਟ ਕਰੋ ਅਤੇ ਦੁਬਾਰਾ ਜਾਂਚੋ',
    clarificationNoRefConfirm:
      'ਇਹ ਵੱਖਰਾ ਲੈਣ-ਦੇਣ ਹੈ ਅਤੇ ਮੇਰੇ ਕੋਲ ਅਜੇ ਰੈਫਰੈਂਸ ਨੰਬਰ ਨਹੀਂ ਹੈ',
    verificationFailedTitle: 'ਕੇਸ ਦੀ ਵਿਲੱਖਣਤਾ ਦੀ ਪੁਸ਼ਟੀ ਨਹੀਂ ਹੋ ਸਕੀ',
    verificationFailedBody:
      'ਅਸੀਂ ਇਸ ਵੇਲੇ ਸੁਰੱਖਿਅਤ ਢੰਗ ਨਾਲ ਪੁਸ਼ਟੀ ਨਹੀਂ ਕਰ ਸਕੇ ਕਿ ਇਸ ਲੈਣ-ਦੇਣ ਦਾ ਕੇਸ ਪਹਿਲਾਂ ਹੈ ਜਾਂ ਨਹੀਂ। ਤੁਹਾਡਾ ਡਰਾਫਟ ਸੁਰੱਖਿਅਤ ਹੈ ਅਤੇ ਕੋਈ ਨਵਾਂ ਕੇਸ ਨਹੀਂ ਬਣਿਆ — ਕਿਰਪਾ ਕਰਕੇ ਸੁਰੱਖਿਅਤ ਢੰਗ ਨਾਲ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
    retrySafely: 'ਸੁਰੱਖਿਅਤ ਢੰਗ ਨਾਲ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ',
    unfinishedDraftBadge: 'ਅਧੂਰਾ ਡਰਾਫਟ',
    unfinishedDraftHint: 'ਇਸ ਸੈਸ਼ਨ ਵਿੱਚ ਤੁਹਾਡਾ ਇੱਕ ਅਧੂਰਾ ਸ਼ਿਕਾਇਤ ਡਰਾਫਟ ਹੈ।',
    legacyMaintenanceTitle: 'ਪੁਰਾਣੇ ਰਿਕਾਰਡਾਂ ਦੀ ਸੰਭਾਲ',
    legacyMaintenanceHint: 'ਪੁਰਾਣੇ ਡਰਾਫਟ ਰਿਕਾਰਡਾਂ ਲਈ ਵਿਕਲਪਿਕ ਸੰਭਾਲ।',
    sameCasePreservedNote:
      'ਸਾਰੇ ਪਿਛਲੇ ਸਬੂਤ, ਸ਼ਿਕਾਇਤ ਸੰਸਕਰਣ ਅਤੇ ਜਵਾਬ ਤੁਹਾਡੇ ਮੌਜੂਦਾ ਕੇਸ ਵਿੱਚ ਸੁਰੱਖਿਅਤ ਰਹਿੰਦੇ ਹਨ।',
  },
  od: {
    newCaseSavedTitle: 'ନୂଆ କେସ୍ ସଫଳତାର ସହ ସେଭ୍ ହେଲା',
    newCaseSavedSubtitle:
      'ଆପଣଙ୍କ ଅଭିଯୋଗ ଆପଣଙ୍କ ୱାର୍କସ୍ପେସ୍‌ରେ ସେଭ୍ ହୋଇଛି। ପ୍ରମାଣ ଯୋଡ଼ିବା, ଅପଡେଟ୍ ଟ୍ରାକ୍ କରିବା କିମ୍ବା ଅଭିଯୋଗ ଡ୍ରାଫ୍ଟ କରିବା ପାଇଁ କେସ୍ ଖୋଲନ୍ତୁ।',
    existingCaseFoundBadge: 'ବିଦ୍ୟମାନ କେସ୍ ମିଳିଲା',
    existingCaseFoundTitle: 'ଏହି କାରବାର ପାଇଁ ପୂର୍ବରୁ ଏକ କେସ୍ ଅଛି',
    existingCaseFoundSubtitle:
      'ନୂଆ ରେକର୍ଡ ତିଆରି ନ କରି ଫଲୋ-ଅପ୍, ପ୍ରମାଣ କିମ୍ବା ଉତ୍ତର ଯୋଡ଼ିବା ପାଇଁ ଆପଣଙ୍କ ବିଦ୍ୟମାନ କେସ୍ ଜାରି ରଖନ୍ତୁ।',
    continueExistingCase: 'ବିଦ୍ୟମାନ କେସ୍ ଜାରି ରଖନ୍ତୁ',
    followUpCase: 'ଫଲୋ-ଅପ୍ କରନ୍ତୁ',
    startNewGrievance: 'ନୂଆ ଅଭିଯୋଗ ଆରମ୍ଭ କରନ୍ତୁ',
    clarificationBadge: 'ସ୍ପଷ୍ଟୀକରଣ ଆବଶ୍ୟକ',
    clarificationTitle: 'ଏହା ନୂଆ ସମସ୍ୟା ନା ବିଦ୍ୟମାନ କେସ୍ ନିଶ୍ଚିତ କରନ୍ତୁ',
    clarificationBody:
      'ସମାନ ବିକ୍ରେତା ଏବଂ ରାଶି ପାଇଁ ପୂର୍ବରୁ ଏକ କେସ୍ ଅଛି। ଏହା ଫଲୋ-ଅପ୍ ହେଲେ ସେହି କେସ୍ ଜାରି ରଖନ୍ତୁ, କିମ୍ବା ଭିନ୍ନ କାରବାର ପାଇଁ ତଳେ ଚିହ୍ନଟ ବିବରଣୀ ଯୋଡ଼ନ୍ତୁ।',
    clarificationReferenceLabel: 'ପେମେଣ୍ଟ ରେଫରେନ୍ସ / UTR (ଉପଲବ୍ଧ ଥିଲେ)',
    clarificationReferencePlaceholder: 'ଯଥା ୧୨-ଅଙ୍କ UPI UTR କିମ୍ବା ବ୍ୟାଙ୍କ ରେଫରେନ୍ସ',
    clarificationOrderLabel: 'ଅର୍ଡର କିମ୍ବା ଇନଭଏସ୍ ନମ୍ବର',
    clarificationOrderPlaceholder: 'ଯଥା ORD-2026-1042',
    clarificationItemLabel: 'ପ୍ରଭାବିତ ଉତ୍ପାଦ କିମ୍ବା ସାମଗ୍ରୀ',
    clarificationItemPlaceholder: 'ଯଥା ୱାୟାରଲେସ୍ ମାଉସ୍ କିମ୍ବା ଫ୍ଲାଇଟ୍ ଟିକେଟ୍',
    clarificationDateLabel: 'କାରବାର ତାରିଖ',
    clarificationDatePlaceholder: 'ଯଥା 2026-12-25',
    clarificationUpdateRecheck: 'ବିବରଣୀ ଅପଡେଟ୍ କରି ପୁନଃ ଯାଞ୍ଚ କରନ୍ତୁ',
    clarificationNoRefConfirm:
      'ଏହା ଏକ ଭିନ୍ନ କାରବାର ଏବଂ ମୋ ପାଖରେ ଏପର୍ଯ୍ୟନ୍ତ ରେଫରେନ୍ସ ନମ୍ବର ନାହିଁ',
    verificationFailedTitle: 'କେସ୍‌ର ଅନନ୍ୟତା ଯାଞ୍ଚ ହୋଇପାରିଲା ନାହିଁ',
    verificationFailedBody:
      'ଏହି କାରବାର ପାଇଁ ପୂର୍ବରୁ କେସ୍ ଅଛି କି ନାହିଁ ତାହା ବର୍ତ୍ତମାନ ସୁରକ୍ଷିତ ଭାବରେ ଯାଞ୍ଚ ହୋଇପାରିଲା ନାହିଁ। ଆପଣଙ୍କ ଡ୍ରାଫ୍ଟ ସୁରକ୍ଷିତ ଅଛି ଏବଂ କୌଣସି ନୂଆ କେସ୍ ତିଆରି ହୋଇନାହିଁ — ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
    retrySafely: 'ସୁରକ୍ଷିତ ଭାବରେ ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ',
    unfinishedDraftBadge: 'ଅସମ୍ପୂର୍ଣ୍ଣ ଡ୍ରାଫ୍ଟ',
    unfinishedDraftHint: 'ଏହି ସେସନ୍‌ରେ ଆପଣଙ୍କର ଏକ ଅସମ୍ପୂର୍ଣ୍ଣ ଅଭିଯୋଗ ଡ୍ରାଫ୍ଟ ଅଛି।',
    legacyMaintenanceTitle: 'ପୁରୁଣା ରେକର୍ଡ ରକ୍ଷଣାବେକ୍ଷଣ',
    legacyMaintenanceHint: 'ପୁରୁଣା ଡ୍ରାଫ୍ଟ ରେକର୍ଡ ପାଇଁ ବୈକଳ୍ପିକ ରକ୍ଷଣାବେକ୍ଷଣ।',
    sameCasePreservedNote:
      'ପୂର୍ବର ସମସ୍ତ ପ୍ରମାଣ, ଅଭିଯୋଗ ସଂସ୍କରଣ ଏବଂ ଉତ୍ତର ଆପଣଙ୍କ ବିଦ୍ୟମାନ କେସ୍‌ରେ ସୁରକ୍ଷିତ ରହେ।',
  },
};

export function getUniqueWorkflowTranslations(lang: AppLanguage): UniqueWorkflowTranslationSet {
  return UNIQUE_WORKFLOW_TRANSLATIONS[lang] ?? UNIQUE_WORKFLOW_TRANSLATIONS.en;
}
