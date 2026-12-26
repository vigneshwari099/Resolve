import type { AppLanguage } from '@/src/i18n/languages';

/**
 * 11-language native-script dictionary for Proactive Duplicate Prevention
 * and Legacy Duplicate Case Reconciliation.
 */
export interface DuplicateTranslationSet {
  checkingLabel: string;
  exactBlockedBadge: string;
  exactBlockedTitle: string;
  exactBlockedBody: string;
  exactBlockedLiveBanner: string;
  exactCannotOverrideNote: string;
  potentialBadge: string;
  potentialTitle: string;
  potentialBody: string;
  potentialLiveBanner: string;
  separateTransactionLabel: string;
  separateTransactionHint: string;
  viewExistingCase: string;
  retainedViaArchivedNote: string;
  fieldReference: string;
  fieldMerchant: string;
  fieldAmount: string;
  fieldDate: string;
  fieldPaymentMethod: string;
  fieldTransactionId: string;
  fieldStatus: string;
  notRecorded: string;
  legacyMissingRefBadge: string;
  legacyMissingRefNote: string;
  retainsArchivedPrefix: string;
  comparisonConfirmNote: string;
  lockVerificationRetryMessage: string;
}

export const DUPLICATE_TRANSLATIONS: Record<AppLanguage, DuplicateTranslationSet> = {
  en: {
    checkingLabel: 'Checking your saved cases for duplicates…',
    exactBlockedBadge: 'Duplicate blocked',
    exactBlockedTitle: 'This grievance is already on file',
    exactBlockedBody:
      'An existing case already uses this verified transaction reference for the same issue. Creating another record is blocked so your claim stays in one place.',
    exactBlockedLiveBanner:
      'Matching verified transaction reference found in an existing case. Open it directly instead of creating a duplicate.',
    exactCannotOverrideNote:
      'Exact duplicates with the same transaction reference cannot be saved again. Open your existing case to add updates or evidence.',
    potentialBadge: 'Possible duplicate',
    potentialTitle: 'A similar case already exists in My Cases',
    potentialBody:
      'We found an existing record with matching merchant, amount, or transaction details. Review it first, or confirm below if this is a separate transaction.',
    potentialLiveBanner:
      'A similar case with matching merchant and amount already exists. You can open it now or review before saving.',
    separateTransactionLabel:
      'This is a separate transaction (different payment or order) — allow saving as a new case',
    separateTransactionHint:
      'Only confirm this if the existing case above represents a different payment.',
    viewExistingCase: 'View Existing Case',
    retainedViaArchivedNote: 'Matched via archived duplicate {archivedRef} — showing your retained active case.',
    fieldReference: 'Case Reference',
    fieldMerchant: 'Merchant',
    fieldAmount: 'Amount',
    fieldDate: 'Transaction Date',
    fieldPaymentMethod: 'Payment Method',
    fieldTransactionId: 'Transaction Ref',
    fieldStatus: 'Current Status',
    notRecorded: 'Not recorded',
    legacyMissingRefBadge: 'Legacy match · Reference unavailable',
    legacyMissingRefNote:
      'One or more older drafts do not have a recorded transaction reference. Compare dates and details carefully before archiving a duplicate.',
    retainsArchivedPrefix: 'Retained active case for archived duplicate',
    comparisonConfirmNote:
      'Archive only if you confirm these records represent the same transaction. Evidence and timeline history stay preserved.',
    lockVerificationRetryMessage:
      'We could not safely verify whether this transaction already has a case right now. Your draft is preserved and no new case was created — please retry safely.',
  },
  ta: {
    checkingLabel: 'உங்கள் சேமித்த வழக்குகளில் நகல் உள்ளதா என சரிபார்க்கிறது…',
    exactBlockedBadge: 'நகல் தடுக்கப்பட்டது',
    exactBlockedTitle: 'இந்த புகார் ஏற்கனவே பதிவு செய்யப்பட்டுள்ளது',
    exactBlockedBody:
      'இதே பரிவர்த்தனை குறிப்பு எண்ணுடன் ஒரு வழக்கு ஏற்கனவே உள்ளது. ஒரே கோரிக்கை இரண்டாகப் பிரியாமல் தடுக்க புதிய பதிவு நிறுத்தப்பட்டது.',
    exactBlockedLiveBanner:
      'இதே பரிவர்த்தனை குறிப்பு எண் கொண்ட பழைய வழக்கு கண்டறியப்பட்டது. புதிய நகல் உருவாக்காமல் அதைத் திறக்கவும்.',
    exactCannotOverrideNote:
      'ஒரே பரிவர்த்தனை குறிப்பு எண் கொண்ட வழக்கை மீண்டும் சேமிக்க முடியாது. புதுப்பிப்புகள் சேர்க்க பழைய வழக்கைத் திறக்கவும்.',
    potentialBadge: 'சாத்தியமான நகல்',
    potentialTitle: 'ஒத்த வழக்கு ஏற்கனவே உங்கள் வழக்குகளில் உள்ளது',
    potentialBody:
      'இதே வணிகர், தொகை அல்லது பரிவர்த்தனை விவரங்களுடன் ஒரு வழக்கு உள்ளது. முதலில் அதைப் பார்க்கவும் அல்லது இது தனி பரிவர்த்தனை என்றால் கீழே உறுதிப்படுத்தவும்.',
    potentialLiveBanner:
      'இதே வணிகர் மற்றும் தொகை கொண்ட ஒத்த வழக்கு ஏற்கனவே உள்ளது. அதைப் பார்க்கவும் அல்லது சேமிக்கும் முன் சரிபார்க்கவும்.',
    separateTransactionLabel:
      'இது வேறு பரிவர்த்தனை (தனி கட்டணம் அல்லது ஆர்டர்) — புதிய வழக்காக சேமிக்க அனுமதிக்கவும்',
    separateTransactionHint:
      'மேலே உள்ள வழக்கு வேறு கட்டணத்தைக் குறித்தால் மட்டுமே இதைத் தேர்ந்தெடுக்கவும்.',
    viewExistingCase: 'ஏற்கனவே உள்ள வழக்கைக் காண்க',
    retainedViaArchivedNote:
      'காப்பகப்படுத்தப்பட்ட நகல் {archivedRef} வழியாகப் பொருந்தியது — செயலில் உள்ள முதன்மை வழக்கு காட்டப்படுகிறது.',
    fieldReference: 'வழக்கு எண்',
    fieldMerchant: 'வணிகர்',
    fieldAmount: 'தொகை',
    fieldDate: 'பரிவர்த்தனை தேதி',
    fieldPaymentMethod: 'கட்டண முறை',
    fieldTransactionId: 'பரிவர்த்தனை எண்',
    fieldStatus: 'தற்போதைய நிலை',
    notRecorded: 'பதிவு செய்யப்படவில்லை',
    legacyMissingRefBadge: 'பழைய பதிவு · பரிவர்த்தனை எண் இல்லை',
    legacyMissingRefNote:
      'சில பழைய வரைவுகளில் பரிவர்த்தனை எண் பதிவு செய்யப்படவில்லை. காப்பகப்படுத்துவதற்கு முன் விவரங்களை கவனமாக ஒப்பிடவும்.',
    retainsArchivedPrefix: 'காப்பகப்படுத்தப்பட்ட நகலுக்கான முதன்மை வழக்கு',
    comparisonConfirmNote:
      'இவை ஒரே பரிவர்த்தனை என்பதை உறுதிப்படுத்தினால் மட்டுமே காப்பகப்படுத்தவும். ஆதாரங்களும் காலவரிசையும் பாதுகாக்கப்படும்.',
    lockVerificationRetryMessage:
      'இந்த பரிவர்த்தனை குறிப்பு எண்ணிற்கான நகல்-தடுப்பு பூட்டை இப்போது சரிபார்க்க முடியவில்லை. உங்கள் புகார் விவரங்கள் பாதுகாக்கப்பட்டுள்ளன, புதிய வழக்கு உருவாக்கப்படவில்லை — தயவுசெய்து மீண்டும் முயற்சிக்கவும்.',
  },
  hi: {
    checkingLabel: 'आपके सहेजे गए मामलों में डुप्लिकेट की जाँच की जा रही है…',
    exactBlockedBadge: 'डुप्लिकेट रोका गया',
    exactBlockedTitle: 'यह शिकायत पहले से दर्ज है',
    exactBlockedBody:
      'इस सत्यापित लेन-देन संदर्भ संख्या के साथ एक मामला पहले से मौजूद है। आपका दावा एक ही स्थान पर रखने के लिए नया मामला बनाना रोका गया है।',
    exactBlockedLiveBanner:
      'मौजूदा मामले में यही लेन-देन संदर्भ संख्या मिली है। डुप्लिकेट बनाने के बजाय मौजूदा मामला खोलें।',
    exactCannotOverrideNote:
      'समान लेन-देन संदर्भ संख्या वाले सटीक डुप्लिकेट को दोबारा सहेजा नहीं जा सकता। अपडेट जोड़ने के लिए मौजूदा मामला खोलें।',
    potentialBadge: 'संभावित डुप्लिकेट',
    potentialTitle: 'मेरे मामले में एक समान मामला पहले से मौजूद है',
    potentialBody:
      'हमें समान व्यापारी, राशि या लेन-देन विवरण वाला रिकॉर्ड मिला है। पहले उसे देखें, या यदि यह अलग लेन-देन है तो नीचे पुष्टि करें।',
    potentialLiveBanner:
      'समान व्यापारी और राशि वाला एक मामला पहले से मौजूद है। सहेजने से पहले उसकी जाँच करें।',
    separateTransactionLabel:
      'यह एक अलग लेन-देन (भिन्न भुगतान या ऑर्डर) है — नया मामला सहेजने की अनुमति दें',
    separateTransactionHint:
      'इसकी पुष्टि तभी करें जब ऊपर दिखाया गया मामला किसी अलग भुगतान से संबंधित हो।',
    viewExistingCase: 'मौजूदा मामला देखें',
    retainedViaArchivedNote:
      'संग्रहीत डुप्लिकेट {archivedRef} से मिलान हुआ — आपका सक्रिय मुख्य मामला दिखाया जा रहा है।',
    fieldReference: 'मामला संदर्भ',
    fieldMerchant: 'व्यापारी',
    fieldAmount: 'राशि',
    fieldDate: 'लेन-देन तिथि',
    fieldPaymentMethod: 'भुगतान माध्यम',
    fieldTransactionId: 'लेन-देन संदर्भ',
    fieldStatus: 'वर्तमान स्थिति',
    notRecorded: 'दर्ज नहीं है',
    legacyMissingRefBadge: 'पुराना मिलान · संदर्भ उपलब्ध नहीं',
    legacyMissingRefNote:
      'एक या अधिक पुराने ड्राफ़्ट में लेन-देन संदर्भ दर्ज नहीं है। आर्काइव करने से पहले तारीख और विवरण ध्यान से तुलना करें।',
    retainsArchivedPrefix: 'संग्रहीत डुप्लिकेट का सक्रिय मुख्य मामला',
    comparisonConfirmNote:
      'तभी आर्काइव करें जब आप पुष्टि करें कि ये एक ही लेन-देन हैं। सभी साक्ष्य और टाइमलाइन सुरक्षित रहेंगे।',
    lockVerificationRetryMessage:
      'इस लेन-देन संदर्भ के लिए डुप्लिकेट-सुरक्षा लॉक की अभी पुष्टि नहीं हो सकी। आपका विवरण सुरक्षित है और कोई नया मामला नहीं बनाया गया — कृपया दोबारा सहेजने का प्रयास करें।',
  },
  te: {
    checkingLabel: 'మీ సేవ్ చేసిన కేసులలో నకిలీలను తనిఖీ చేస్తోంది…',
    exactBlockedBadge: 'నకిలీ నిరోధించబడింది',
    exactBlockedTitle: 'ఈ ఫిర్యాదు ఇప్పటికే నమోదైంది',
    exactBlockedBody:
      'ఇదే లావాదేవీ రిఫరెన్స్ నంబర్‌తో ఒక కేసు ఇప్పటికే ఉంది. మీ క్లెయిమ్ ఒకే చోట ఉండేందుకు మరొక కేసు సృష్టించడం నిరోధించబడింది.',
    exactBlockedLiveBanner:
      'ఇదే లావాదేవీ రిఫరెన్స్ నంబర్‌తో ఇప్పటికే ఉన్న కేసు కనుగొనబడింది. కొత్తది సృష్టించకుండా దాన్ని తెరవండి.',
    exactCannotOverrideNote:
      'ఒకే లావాదేవీ రిఫరెన్స్ ఉన్న ఖచ్చితమైన నకిలీని మళ్లీ సేవ్ చేయలేరు. వివరాల కోసం ఇప్పటికే ఉన్న కేసును తెరవండి.',
    potentialBadge: 'సంభావ్య నకిలీ',
    potentialTitle: 'నా కేసులలో ఇలాంటి కేసు ఇప్పటికే ఉంది',
    potentialBody:
      'ఇదే వ్యాపారి, మొత్తం లేదా లావాదేవీ వివరాలతో ఒక రికార్డు ఉంది. ముందు దాన్ని చూడండి లేదా ఇది వేరే లావాదేవీ అయితే క్రింద నిర్ధారించండి.',
    potentialLiveBanner:
      'ఇదే వ్యాపారి మరియు మొత్తంతో ఒక కేసు ఇప్పటికే ఉంది. సేవ్ చేసే ముందు దాన్ని సమీక్షించండి.',
    separateTransactionLabel:
      'ఇది వేరే లావాదేవీ (వేరే చెల్లింపు లేదా ఆర్డర్) — కొత్త కేసుగా సేవ్ చేయడానికి అనుమతించండి',
    separateTransactionHint:
      'పైన ఉన్న కేసు వేరే చెల్లింపుకు చెందినదైతేనే దీన్ని నిర్ధారించండి.',
    viewExistingCase: 'ఇప్పటికే ఉన్న కేసును చూడండి',
    retainedViaArchivedNote:
      'ఆర్కైవ్ చేసిన నకిలీ {archivedRef} ద్వారా సరిపోయింది — మీ క్రియాశీల ప్రధాన కేసు చూపబడుతోంది.',
    fieldReference: 'కేసు రిఫరెన్స్',
    fieldMerchant: 'వ్యాపారి',
    fieldAmount: 'మొత్తం',
    fieldDate: 'లావాదేవీ తేదీ',
    fieldPaymentMethod: 'చెల్లింపు విధానం',
    fieldTransactionId: 'లావాదేవీ రిఫరెన్స్',
    fieldStatus: 'ప్రస్తుత స్థితి',
    notRecorded: 'నమోదు కాలేదు',
    legacyMissingRefBadge: 'పాత సరిపోలిక · రిఫరెన్స్ లేదు',
    legacyMissingRefNote:
      'కొన్ని పాత డ్రాఫ్ట్‌లలో లావాదేవీ రిఫరెన్స్ నమోదు కాలేదు. ఆర్కైవ్ చేసే ముందు వివరాలను జాగ్రత్తగా పోల్చండి.',
    retainsArchivedPrefix: 'ఆర్కైవ్ చేసిన నకిలీకి ప్రధాన క్రియాశీల కేసు',
    comparisonConfirmNote:
      'ఇవి ఒకే లావాదేవీ అని నిర్ధారిస్తేనే ఆర్కైవ్ చేయండి. ఆధారాలు మరియు టైమ్‌లైన్ సురక్షితంగా ఉంటాయి.',
    lockVerificationRetryMessage:
      'ఈ లావాదేవీ రిఫరెన్స్ కోసం నకిలీ-రక్షణ లాక్‌ను ప్రస్తుతం నిర్ధారించలేకపోయాము. మీ వివరాలు భద్రంగా ఉన్నాయి మరియు కొత్త కేసు సృష్టించబడలేదు — దయచేసి మళ్లీ ప్రయత్నించండి.',
  },
  kn: {
    checkingLabel: 'ನಿಮ್ಮ ಉಳಿಸಿದ ಪ್ರಕರಣಗಳಲ್ಲಿ ನಕಲುಗಳನ್ನು ಪರಿಶೀಲಿಸಲಾಗುತ್ತಿದೆ…',
    exactBlockedBadge: 'ನಕಲು ತಡೆಯಲಾಗಿದೆ',
    exactBlockedTitle: 'ಈ ದೂರು ಈಗಾಗಲೇ ದಾಖಲಾಗಿದೆ',
    exactBlockedBody:
      'ಇದೇ ವಹಿವಾಟು ಉಲ್ಲೇಖ ಸಂಖ್ಯೆಯೊಂದಿಗೆ ಒಂದು ಪ್ರಕರಣ ಈಗಾಗಲೇ ಇದೆ. ನಿಮ್ಮ ಹಕ್ಕು ಒಂದೇ ಕಡೆ ಇರುವಂತೆ ಹೊಸ ದಾಖಲೆ ರಚನೆಯನ್ನು ತಡೆಯಲಾಗಿದೆ.',
    exactBlockedLiveBanner:
      'ಇದೇ ವಹಿವಾಟು ಉಲ್ಲೇಖ ಸಂಖ್ಯೆ ಹೊಂದಿರುವ ಪ್ರಕರಣ ಪತ್ತೆಯಾಗಿದೆ. ಹೊಸದು ರಚಿಸುವ ಬದಲು ಅದನ್ನು ತೆರೆಯಿರಿ.',
    exactCannotOverrideNote:
      'ಒಂದೇ ವಹಿವಾಟು ಉಲ್ಲೇಖ ಸಂಖ್ಯೆಯ ನಿಖರ ನಕಲನ್ನು ಮತ್ತೆ ಉಳಿಸಲಾಗುವುದಿಲ್ಲ. ನವೀಕರಣಗಳಿಗೆ ಅಸ್ತಿತ್ವದಲ್ಲಿರುವ ಪ್ರಕರಣವನ್ನು ತೆರೆಯಿರಿ.',
    potentialBadge: 'ಸಂಭಾವ್ಯ ನಕಲು',
    potentialTitle: 'ನನ್ನ ಪ್ರಕರಣಗಳಲ್ಲಿ ಇದೇ ರೀತಿಯ ಪ್ರಕರಣವಿದೆ',
    potentialBody:
      'ಇದೇ ವ್ಯಾಪಾರಿ, ಮೊತ್ತ ಅಥವಾ ವಹಿವಾಟು ವಿವರಗಳ ದಾಖಲೆ ಕಂಡುಬಂದಿದೆ. ಮೊದಲು ಅದನ್ನು ನೋಡಿ, ಅಥವಾ ಇದು ಬೇರೆ ವಹಿವಾಟಾಗಿದ್ದರೆ ಕೆಳಗೆ ದೃಢೀಕರಿಸಿ.',
    potentialLiveBanner:
      'ಇದೇ ವ್ಯಾಪಾರಿ ಮತ್ತು ಮೊತ್ತದ ಪ್ರಕರಣ ಈಗಾಗಲೇ ಇದೆ. ಉಳಿಸುವ ಮೊದಲು ಪರಿಶೀಲಿಸಿ.',
    separateTransactionLabel:
      'ಇದು ಪ್ರತ್ಯೇಕ ವಹಿವಾಟು (ಬೇರೆ ಪಾವತಿ ಅಥವಾ ಆರ್ಡರ್) — ಹೊಸ ಪ್ರಕರಣವಾಗಿ ಉಳಿಸಲು ಅನುಮತಿಸಿ',
    separateTransactionHint:
      'ಮೇಲಿನ ಪ್ರಕರಣವು ಬೇರೆ ಪಾವತಿಯಾಗಿದ್ದರೆ ಮಾತ್ರ ಇದನ್ನು ದೃಢೀಕರಿಸಿ.',
    viewExistingCase: 'ಅಸ್ತಿತ್ವದಲ್ಲಿರುವ ಪ್ರಕರಣ ನೋಡಿ',
    retainedViaArchivedNote:
      'ಆರ್ಕೈವ್ ಮಾಡಿದ ನಕಲು {archivedRef} ಮೂಲಕ ಹೊಂದಾಣಿಕೆಯಾಗಿದೆ — ಸಕ್ರಿಯ ಮುಖ್ಯ ಪ್ರಕರಣವನ್ನು ತೋರಿಸಲಾಗುತ್ತಿದೆ.',
    fieldReference: 'ಪ್ರಕರಣ ಉಲ್ಲೇಖ',
    fieldMerchant: 'ವ್ಯಾಪಾರಿ',
    fieldAmount: 'ಮೊತ್ತ',
    fieldDate: 'ವಹಿವಾಟು ದಿನಾಂಕ',
    fieldPaymentMethod: 'ಪಾವತಿ ವಿಧಾನ',
    fieldTransactionId: 'ವಹಿವಾಟು ಉಲ್ಲೇಖ',
    fieldStatus: 'ಪ್ರಸ್ತುತ ಸ್ಥಿತಿ',
    notRecorded: 'ದಾಖಲಾಗಿಲ್ಲ',
    legacyMissingRefBadge: 'ಹಳೆಯ ಹೊಂದಾಣಿಕೆ · ಉಲ್ಲೇಖ ಲಭ್ಯವಿಲ್ಲ',
    legacyMissingRefNote:
      'ಕೆಲವು ಹಳೆಯ ಡ್ರಾಫ್ಟ್‌ಗಳಲ್ಲಿ ವಹಿವಾಟು ಉಲ್ಲೇಖ ದಾಖಲಾಗಿಲ್ಲ. ಆರ್ಕೈವ್ ಮಾಡುವ ಮೊದಲು ವಿವರಗಳನ್ನು ಎಚ್ಚರಿಕೆಯಿಂದ ಹೋಲಿಸಿ.',
    retainsArchivedPrefix: 'ಆರ್ಕೈವ್ ಮಾಡಿದ ನಕಲಿಗೆ ಉಳಿಸಿಕೊಂಡ ಸಕ್ರಿಯ ಪ್ರಕರಣ',
    comparisonConfirmNote:
      'ಇವು ಒಂದೇ ವಹಿವಾಟು ಎಂದು ದೃಢೀಕರಿಸಿದರೆ ಮಾತ್ರ ಆರ್ಕೈವ್ ಮಾಡಿ. ಸಾಕ್ಷ್ಯ ಮತ್ತು ಟೈಮ್‌ಲೈನ್ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತವೆ.',
    lockVerificationRetryMessage:
      'ಈ ವಹಿವಾಟು ಉಲ್ಲೇಖದ ನಕಲು-ರಕ್ಷಣೆ ಲಾಕ್ ಅನ್ನು ಈಗ ಪರಿಶೀಲಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ನಿಮ್ಮ ವಿವರಗಳು ಸುರಕ್ಷಿತವಾಗಿವೆ ಮತ್ತು ಹೊಸ ಪ್ರಕರಣ ರಚಿಸಲಾಗಿಲ್ಲ — ದಯವಿಟ್ಟು ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
  },
  ml: {
    checkingLabel: 'നിങ്ങളുടെ സംരക്ഷിച്ച കേസുകളിൽ തനിപ്പകർപ്പുകൾ പരിശോധിക്കുന്നു…',
    exactBlockedBadge: 'തനിപ്പകർപ്പ് തടഞ്ഞു',
    exactBlockedTitle: 'ഈ പരാതി ഇതിനകം രേഖപ്പെടുത്തിയിട്ടുണ്ട്',
    exactBlockedBody:
      'ഇതേ ഇടപാട് റഫറൻസ് നമ്പറുള്ള ഒരു കേസ് ഇതിനകം നിലവിലുണ്ട്. നിങ്ങളുടെ ക്ലെയിം ഒരിടത്ത് സൂക്ഷിക്കാൻ പുതിയ കേസ് സൃഷ്ടിക്കുന്നത് തടഞ്ഞു.',
    exactBlockedLiveBanner:
      'ഇതേ ഇടപാട് റഫറൻസ് നമ്പറുള്ള നിലവിലുള്ള കേസ് കണ്ടെത്തി. തനിപ്പകർപ്പ് ഉണ്ടാക്കാതെ അത് തുറക്കുക.',
    exactCannotOverrideNote:
      'ഒരേ ഇടപാട് റഫറൻസുള്ള കൃത്യമായ തനിപ്പകർപ്പ് വീണ്ടും സംരക്ഷിക്കാനാവില്ല. വിവരങ്ങൾ ചേർക്കാൻ നിലവിലുള്ള കേസ് തുറക്കുക.',
    potentialBadge: 'സാധ്യതയുള്ള തനിപ്പകർപ്പ്',
    potentialTitle: 'എന്റെ കേസുകളിൽ സമാനമായ ഒരു കേസ് നിലവിലുണ്ട്',
    potentialBody:
      'ഒരേ വ്യാപാരി, തുക അല്ലെങ്കിൽ ഇടപാട് വിവരങ്ങളുള്ള കേസ് കണ്ടെത്തി. ആദ്യം അത് പരിശോധിക്കുക, അല്ലെങ്കിൽ ഇത് വേറെ ഇടപാടാണെങ്കിൽ താഴെ സ്ഥിരീകരിക്കുക.',
    potentialLiveBanner:
      'ഒരേ വ്യാപാരിയും തുകയും ഉള്ള സമാന കേസ് നിലവിലുണ്ട്. സംരക്ഷിക്കുന്നതിന് മുമ്പ് പരിശോധിക്കുക.',
    separateTransactionLabel:
      'ഇത് വേറെ ഇടപാടാണ് (മറ്റൊരു പേയ്‌മെന്റ് അല്ലെങ്കിൽ ഓർഡർ) — പുതിയ കേസായി സംരക്ഷിക്കാൻ അനുവദിക്കുക',
    separateTransactionHint:
      'മുകളിലുള്ള കേസ് മറ്റൊരു പേയ്‌മെന്റിന്റേതാണെങ്കിൽ മാത്രം ഇത് സ്ഥിരീകരിക്കുക.',
    viewExistingCase: 'നിലവിലുള്ള കേസ് കാണുക',
    retainedViaArchivedNote:
      'ആർക്കൈവ് ചെയ്ത തനിപ്പകർപ്പ് {archivedRef} വഴി പൊരുത്തപ്പെട്ടു — സജീവമായ പ്രധാന കേസ് കാണിക്കുന്നു.',
    fieldReference: 'കേസ് റഫറൻസ്',
    fieldMerchant: 'വ്യാപാരി',
    fieldAmount: 'തുക',
    fieldDate: 'ഇടപാട് തീയതി',
    fieldPaymentMethod: 'പേയ്‌മെന്റ് രീതി',
    fieldTransactionId: 'ഇടപാട് റഫറൻസ്',
    fieldStatus: 'നിലവിലെ സ്ഥിതി',
    notRecorded: 'രേഖപ്പെടുത്തിയിട്ടില്ല',
    legacyMissingRefBadge: 'പഴയ പൊരുത്തം · റഫറൻസ് ലഭ്യമല്ല',
    legacyMissingRefNote:
      'ചില പഴയ ഡ്രാഫ്റ്റുകളിൽ ഇടപാട് റഫറൻസ് രേഖപ്പെടുത്തിയിട്ടില്ല. ആർക്കൈവ് ചെയ്യുന്നതിന് മുമ്പ് വിവരങ്ങൾ ശ്രദ്ധാപൂർവ്വം താരതമ്യം ചെയ്യുക.',
    retainsArchivedPrefix: 'ആർക്കൈവ് ചെയ്ത തനിപ്പകർപ്പിന്റെ സജീവ പ്രധാന കേസ്',
    comparisonConfirmNote:
      'ഇവ ഒരേ ഇടപാടാണെന്ന് ഉറപ്പായാൽ മാത്രം ആർക്കൈവ് ചെയ്യുക. തെളിവുകളും ടൈംലൈനും സുരക്ഷിതമായി തുടരും.',
    lockVerificationRetryMessage:
      'ഈ ഇടപാട് റഫറൻസിനായുള്ള തനിപ്പകർപ്പ്-സുരക്ഷാ ലോക്ക് ഇപ്പോൾ പരിശോധിക്കാനായില്ല. നിങ്ങളുടെ വിവരങ്ങൾ സുരക്ഷിതമാണ്, പുതിയ കേസ് സൃഷ്ടിച്ചിട്ടില്ല — ദയവായി വീണ്ടും ശ്രമിക്കുക.',
  },
  bn: {
    checkingLabel: 'আপনার সংরক্ষিত মামলাগুলোতে ডুপ্লিকেট পরীক্ষা করা হচ্ছে…',
    exactBlockedBadge: 'ডুপ্লিকেট ব্লক করা হয়েছে',
    exactBlockedTitle: 'এই অভিযোগটি ইতিমধ্যেই নথিভুক্ত আছে',
    exactBlockedBody:
      'এই যাচাইকৃত লেনদেন রেফারেন্স নম্বরসহ একটি মামলা ইতিমধ্যেই রয়েছে। আপনার দাবি এক জায়গায় রাখতে নতুন মামলা তৈরি করা বন্ধ করা হয়েছে।',
    exactBlockedLiveBanner:
      'বিদ্যমান মামলায় একই লেনদেন রেফারেন্স পাওয়া গেছে। ডুপ্লিকেট তৈরি না করে সেটি খুলুন।',
    exactCannotOverrideNote:
      'একই লেনদেন রেফারেন্সসহ সঠিক ডুপ্লিকেট আবার সংরক্ষণ করা যাবে না। আপডেট যোগ করতে বিদ্যমান মামলাটি খুলুন।',
    potentialBadge: 'সম্ভাব্য ডুপ্লিকেট',
    potentialTitle: 'আমার মামলায় একটি অনুরূপ মামলা ইতিমধ্যেই রয়েছে',
    potentialBody:
      'একই বিক্রেতা, পরিমাণ বা লেনদেনের বিবরণসহ একটি রেকর্ড পাওয়া গেছে। প্রথমে সেটি দেখুন, অথবা এটি আলাদা লেনদেন হলে নিচে নিশ্চিত করুন।',
    potentialLiveBanner:
      'একই বিক্রেতা ও পরিমাণের একটি অনুরূপ মামলা আগে থেকেই রয়েছে। সংরক্ষণের আগে যাচাই করুন।',
    separateTransactionLabel:
      'এটি একটি আলাদা লেনদেন (ভিন্ন পেমেন্ট বা অর্ডার) — নতুন মামলা হিসেবে সংরক্ষণের অনুমতি দিন',
    separateTransactionHint:
      'উপরের মামলাটি ভিন্ন পেমেন্টের হলে তবেই এটি নিশ্চিত করুন।',
    viewExistingCase: 'বিদ্যমান মামলা দেখুন',
    retainedViaArchivedNote:
      'আর্কাইভ করা ডুপ্লিকেট {archivedRef} এর সাথে মিলেছে — আপনার সক্রিয় মূল মামলা দেখানো হচ্ছে।',
    fieldReference: 'মামলার রেফারেন্স',
    fieldMerchant: 'বিক্রেতা',
    fieldAmount: 'পরিমাণ',
    fieldDate: 'লেনদেনের তারিখ',
    fieldPaymentMethod: 'পেমেন্ট পদ্ধতি',
    fieldTransactionId: 'লেনদেন রেফারেন্স',
    fieldStatus: 'বর্তমান অবস্থা',
    notRecorded: 'নথিভুক্ত নয়',
    legacyMissingRefBadge: 'পুরোনো মিল · রেফারেন্স নেই',
    legacyMissingRefNote:
      'এক বা একাধিক পুরোনো খসড়ায় লেনদেন রেফারেন্স নথিভুক্ত নেই। আর্কাইভ করার আগে তারিখ ও বিবরণ সাবধানে তুলনা করুন।',
    retainsArchivedPrefix: 'আর্কাইভ করা ডুপ্লিকেটের সক্রিয় মূল মামলা',
    comparisonConfirmNote:
      'এগুলো একই লেনদেন নিশ্চিত হলেই কেবল আর্কাইভ করুন। সমস্ত প্রমাণ ও টাইমলাইন সংরক্ষিত থাকবে।',
    lockVerificationRetryMessage:
      'এই লেনদেন রেফারেন্সের ডুপ্লিকেট-সুরক্ষা লকটি এখন যাচাই করা যায়নি। আপনার তথ্য সংরক্ষিত আছে এবং নতুন কোনো মামলা তৈরি হয়নি — অনুগ্রহ করে আবার চেষ্টা করুন।',
  },
  mr: {
    checkingLabel: 'तुमच्या जतन केलेल्या प्रकरणांमध्ये डुप्लिकेट तपासत आहे…',
    exactBlockedBadge: 'डुप्लिकेट थांबवले',
    exactBlockedTitle: 'ही तक्रार आधीच नोंदवलेली आहे',
    exactBlockedBody:
      'याच पडताळलेल्या व्यवहार संदर्भ क्रमांकाचे प्रकरण आधीच उपलब्ध आहे. तुमचा दावा एकाच ठिकाणी राहण्यासाठी नवीन नोंद तयार करणे थांबवले आहे.',
    exactBlockedLiveBanner:
      'विद्यमान प्रकरणात तोच व्यवहार संदर्भ क्रमांक आढळला आहे. डुप्लिकेट तयार न करता ते प्रकरण उघडा.',
    exactCannotOverrideNote:
      'समान व्यवहार संदर्भ असलेले अचूक डुप्लिकेट पुन्हा जतन करता येत नाही. अद्यतने जोडण्यासाठी विद्यमान प्रकरण उघडा.',
    potentialBadge: 'संभाव्य डुप्लिकेट',
    potentialTitle: 'माझ्या प्रकरणांमध्ये असेच प्रकरण आधीच आहे',
    potentialBody:
      'समान व्यापारी, रक्कम किंवा व्यवहार तपशील असलेले प्रकरण सापडले आहे. आधी ते पहा, किंवा हा वेगळा व्यवहार असल्यास खाली पुष्टी करा.',
    potentialLiveBanner:
      'समान व्यापारी आणि रकमेचे प्रकरण आधीच आहे. जतन करण्यापूर्वी त्याची खात्री करा.',
    separateTransactionLabel:
      'हा वेगळा व्यवहार (भिन्न पेमेंट किंवा ऑर्डर) आहे — नवीन प्रकरण म्हणून जतन करू द्या',
    separateTransactionHint:
      'वरील प्रकरण वेगळ्या पेमेंटचे असल्यासच याची पुष्टी करा.',
    viewExistingCase: 'विद्यमान प्रकरण पहा',
    retainedViaArchivedNote:
      'आर्काइव्ह केलेल्या डुप्लिकेट {archivedRef} द्वारे जुळले — तुमचे सक्रिय मुख्य प्रकरण दाखवत आहे.',
    fieldReference: 'प्रकरण संदर्भ',
    fieldMerchant: 'व्यापारी',
    fieldAmount: 'रक्कम',
    fieldDate: 'व्यवहार दिनांक',
    fieldPaymentMethod: 'पेमेंट पद्धत',
    fieldTransactionId: 'व्यवहार संदर्भ',
    fieldStatus: 'सध्याची स्थिती',
    notRecorded: 'नोंद नाही',
    legacyMissingRefBadge: 'जुनी जुळणी · संदर्भ उपलब्ध नाही',
    legacyMissingRefNote:
      'काही जुन्या मसुद्यांमध्ये व्यवहार संदर्भ नोंदवलेला नाही. आर्काइव्ह करण्यापूर्वी तपशील काळजीपूर्वक तपासा.',
    retainsArchivedPrefix: 'आर्काइव्ह डुप्लिकेटसाठी सक्रिय मुख्य प्रकरण',
    comparisonConfirmNote:
      'हे दोन्ही एकाच व्यवहाराचे असल्याची खात्री असल्यासच आर्काइव्ह करा. पुरावे आणि टाइमलाइन सुरक्षित राहतील.',
    lockVerificationRetryMessage:
      'या व्यवहार संदर्भासाठी डुप्लिकेट-सुरक्षा लॉकची आत्ता पडताळणी होऊ शकली नाही. तुमचे तपशील सुरक्षित आहेत आणि नवीन प्रकरण तयार केलेले नाही — कृपया पुन्हा प्रयत्न करा.',
  },
  gu: {
    checkingLabel: 'તમારા સાચવેલા કેસોમાં ડુપ્લિકેટ તપાસી રહ્યું છે…',
    exactBlockedBadge: 'ડુપ્લિકેટ અટકાવ્યું',
    exactBlockedTitle: 'આ ફરિયાદ પહેલેથી નોંધાયેલી છે',
    exactBlockedBody:
      'આ ચકાસાયેલ વ્યવહાર સંદર્ભ નંબર સાથેનો કેસ પહેલેથી જ છે. તમારો દાવો એક જ સ્થાને રહે તે માટે નવો કેસ બનાવવાનું અટકાવવામાં આવ્યું છે.',
    exactBlockedLiveBanner:
      'હાલના કેસમાં આ જ વ્યવહાર સંદર્ભ નંબર મળ્યો છે. ડુપ્લિકેટ બનાવવાને બદલે તે કેસ ખોલો.',
    exactCannotOverrideNote:
      'સમાન વ્યવહાર સંદર્ભ સાથેનું ચોક્કસ ડુપ્લિકેટ ફરીથી સાચવી શકાતું નથી. અપડેટ્સ ઉમેરવા હાલનો કેસ ખોલો.',
    potentialBadge: 'સંભવિત ડુપ્લિકેટ',
    potentialTitle: 'મારા કેસોમાં સમાન કેસ પહેલેથી છે',
    potentialBody:
      'સમાન વેપારી, રકમ અથવા વ્યવહાર વિગતો સાથેનો રેકોર્ડ મળ્યો છે. પહેલાં તેને જુઓ, અથવા આ અલગ વ્યવહાર હોય તો નીચે પુષ્ટિ કરો.',
    potentialLiveBanner:
      'સમાન વેપારી અને રકમનો કેસ પહેલેથી છે. સાચવતા પહેલાં તેની સમીક્ષા કરો.',
    separateTransactionLabel:
      'આ એક અલગ વ્યવહાર (જુદી ચુકવણી અથવા ઓર્ડર) છે — નવા કેસ તરીકે સાચવવાની મંજૂરી આપો',
    separateTransactionHint:
      'ઉપરનો કેસ અલગ ચુકવણીનો હોય તો જ આની પુષ્ટિ કરો.',
    viewExistingCase: 'હાલનો કેસ જુઓ',
    retainedViaArchivedNote:
      'આર્કાઇવ કરેલા ડુપ્લિકેટ {archivedRef} દ્વારા મેળ ખાધો — તમારો સક્રિય મુખ્ય કેસ બતાવે છે.',
    fieldReference: 'કેસ સંદર્ભ',
    fieldMerchant: 'વેપારી',
    fieldAmount: 'રકમ',
    fieldDate: 'વ્યવહાર તારીખ',
    fieldPaymentMethod: 'ચુકવણી પદ્ધતિ',
    fieldTransactionId: 'વ્યવહાર સંદર્ભ',
    fieldStatus: 'વર્તમાન સ્થિતિ',
    notRecorded: 'નોંધાયેલ નથી',
    legacyMissingRefBadge: 'જૂનો મેળ · સંદર્ભ ઉપલબ્ધ નથી',
    legacyMissingRefNote:
      'કેટલાક જૂના ડ્રાફ્ટમાં વ્યવહાર સંદર્ભ નોંધાયેલ નથી. આર્કાઇવ કરતાં પહેલાં તારીખ અને વિગતો ધ્યાનથી સરખાવો.',
    retainsArchivedPrefix: 'આર્કાઇવ ડુપ્લિકેટ માટે સક્રિય મુખ્ય કેસ',
    comparisonConfirmNote:
      'આ એક જ વ્યવહાર છે તેની ખાતરી કરો તો જ આર્કાઇવ કરો. પુરાવા અને ટાઇમલાઇન સુરક્ષિત રહેશે.',
    lockVerificationRetryMessage:
      'આ વ્યવહાર સંદર્ભ માટે ડુપ્લિકેટ-સુરક્ષા લોકની હમણાં ચકાસણી થઈ શકી નથી. તમારી વિગતો સુરક્ષિત છે અને નવો કેસ બનાવવામાં આવ્યો નથી — કૃપા કરીને ફરી પ્રયાસ કરો.',
  },
  pa: {
    checkingLabel: 'ਤੁਹਾਡੇ ਸੁਰੱਖਿਅਤ ਕੇਸਾਂ ਵਿੱਚ ਡੁਪਲੀਕੇਟ ਦੀ ਜਾਂਚ ਕੀਤੀ ਜਾ ਰਹੀ ਹੈ…',
    exactBlockedBadge: 'ਡੁਪਲੀਕੇਟ ਰੋਕਿਆ ਗਿਆ',
    exactBlockedTitle: 'ਇਹ ਸ਼ਿਕਾਇਤ ਪਹਿਲਾਂ ਹੀ ਦਰਜ ਹੈ',
    exactBlockedBody:
      'ਇਸ ਤਸਦੀਕਸ਼ੁਦਾ ਲੈਣ-ਦੇਣ ਹਵਾਲਾ ਨੰਬਰ ਨਾਲ ਇੱਕ ਕੇਸ ਪਹਿਲਾਂ ਹੀ ਮੌਜੂਦ ਹੈ। ਤੁਹਾਡਾ ਦਾਅਵਾ ਇੱਕ ਥਾਂ ਰੱਖਣ ਲਈ ਨਵਾਂ ਕੇਸ ਬਣਾਉਣਾ ਰੋਕਿਆ ਗਿਆ ਹੈ।',
    exactBlockedLiveBanner:
      'ਮੌਜੂਦਾ ਕੇਸ ਵਿੱਚ ਇਹੀ ਲੈਣ-ਦੇਣ ਹਵਾਲਾ ਨੰਬਰ ਮਿਲਿਆ ਹੈ। ਡੁਪਲੀਕੇਟ ਬਣਾਉਣ ਦੀ ਬਜਾਏ ਉਸਨੂੰ ਖੋਲ੍ਹੋ।',
    exactCannotOverrideNote:
      'ਇੱਕੋ ਲੈਣ-ਦੇਣ ਹਵਾਲੇ ਵਾਲੇ ਸਹੀ ਡੁਪਲੀਕੇਟ ਨੂੰ ਦੁਬਾਰਾ ਸੁਰੱਖਿਅਤ ਨਹੀਂ ਕੀਤਾ ਜਾ ਸਕਦਾ। ਅਪਡੇਟ ਜੋੜਨ ਲਈ ਮੌਜੂਦਾ ਕੇਸ ਖੋਲ੍ਹੋ।',
    potentialBadge: 'ਸੰਭਾਵੀ ਡੁਪਲੀਕੇਟ',
    potentialTitle: 'ਮੇਰੇ ਕੇਸਾਂ ਵਿੱਚ ਅਜਿਹਾ ਕੇਸ ਪਹਿਲਾਂ ਹੀ ਮੌਜੂਦ ਹੈ',
    potentialBody:
      'ਇੱਕੋ ਵਪਾਰੀ, ਰਕਮ ਜਾਂ ਲੈਣ-ਦੇਣ ਵੇਰਵੇ ਵਾਲਾ ਰਿਕਾਰਡ ਮਿਲਿਆ ਹੈ। ਪਹਿਲਾਂ ਉਸਨੂੰ ਦੇਖੋ, ਜਾਂ ਜੇ ਇਹ ਵੱਖਰਾ ਲੈਣ-ਦੇਣ ਹੈ ਤਾਂ ਹੇਠਾਂ ਪੁਸ਼ਟੀ ਕਰੋ।',
    potentialLiveBanner:
      'ਇੱਕੋ ਵਪਾਰੀ ਅਤੇ ਰਕਮ ਵਾਲਾ ਕੇਸ ਪਹਿਲਾਂ ਹੀ ਮੌਜੂਦ ਹੈ। ਸੁਰੱਖਿਅਤ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਜਾਂਚ ਕਰੋ।',
    separateTransactionLabel:
      'ਇਹ ਇੱਕ ਵੱਖਰਾ ਲੈਣ-ਦੇਣ (ਵੱਖਰਾ ਭੁਗਤਾਨ ਜਾਂ ਆਰਡਰ) ਹੈ — ਨਵੇਂ ਕੇਸ ਵਜੋਂ ਸੁਰੱਖਿਅਤ ਕਰਨ ਦਿਓ',
    separateTransactionHint:
      'ਇਸਦੀ ਪੁਸ਼ਟੀ ਸਿਰਫ਼ ਤਾਂ ਹੀ ਕਰੋ ਜੇ ਉੱਪਰ ਵਾਲਾ ਕੇਸ ਕਿਸੇ ਵੱਖਰੇ ਭੁਗਤਾਨ ਦਾ ਹੈ।',
    viewExistingCase: 'ਮੌਜੂਦਾ ਕੇਸ ਦੇਖੋ',
    retainedViaArchivedNote:
      'ਆਰਕਾਈਵ ਕੀਤੇ ਡੁਪਲੀਕੇਟ {archivedRef} ਰਾਹੀਂ ਮੇਲ ਖਾਧਾ — ਤੁਹਾਡਾ ਸਰਗਰਮ ਮੁੱਖ ਕੇਸ ਦਿਖਾਇਆ ਜਾ ਰਿਹਾ ਹੈ।',
    fieldReference: 'ਕੇਸ ਹਵਾਲਾ',
    fieldMerchant: 'ਵਪਾਰੀ',
    fieldAmount: 'ਰਕਮ',
    fieldDate: 'ਲੈਣ-ਦੇਣ ਮਿਤੀ',
    fieldPaymentMethod: 'ਭੁਗਤਾਨ ਵਿਧੀ',
    fieldTransactionId: 'ਲੈਣ-ਦੇਣ ਹਵਾਲਾ',
    fieldStatus: 'ਮੌਜੂਦਾ ਸਥਿਤੀ',
    notRecorded: 'ਦਰਜ ਨਹੀਂ',
    legacyMissingRefBadge: 'ਪੁਰਾਣਾ ਮੇਲ · ਹਵਾਲਾ ਉਪਲਬਧ ਨਹੀਂ',
    legacyMissingRefNote:
      'ਕੁਝ ਪੁਰਾਣੇ ਡਰਾਫਟਾਂ ਵਿੱਚ ਲੈਣ-ਦੇਣ ਹਵਾਲਾ ਦਰਜ ਨਹੀਂ ਹੈ। ਆਰਕਾਈਵ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਵੇਰਵਿਆਂ ਦੀ ਧਿਆਨ ਨਾਲ ਤੁਲਨਾ ਕਰੋ।',
    retainsArchivedPrefix: 'ਆਰਕਾਈਵ ਡੁਪਲੀਕੇਟ ਲਈ ਸਰਗਰਮ ਮੁੱਖ ਕੇਸ',
    comparisonConfirmNote:
      'ਸਿਰਫ਼ ਤਾਂ ਹੀ ਆਰਕਾਈਵ ਕਰੋ ਜੇ ਤੁਸੀਂ ਪੁਸ਼ਟੀ ਕਰਦੇ ਹੋ ਕਿ ਇਹ ਇੱਕੋ ਲੈਣ-ਦੇਣ ਹਨ। ਸਬੂਤ ਅਤੇ ਟਾਈਮਲਾਈਨ ਸੁਰੱਖਿਅਤ ਰਹਿਣਗੇ।',
    lockVerificationRetryMessage:
      'ਇਸ ਲੈਣ-ਦੇਣ ਹਵਾਲੇ ਲਈ ਡੁਪਲੀਕੇਟ-ਸੁਰੱਖਿਆ ਲਾਕ ਦੀ ਹੁਣੇ ਪੁਸ਼ਟੀ ਨਹੀਂ ਹੋ ਸਕੀ। ਤੁਹਾਡੇ ਵੇਰਵੇ ਸੁਰੱਖਿਅਤ ਹਨ ਅਤੇ ਕੋਈ ਨਵਾਂ ਕੇਸ ਨਹੀਂ ਬਣਾਇਆ ਗਿਆ — ਕਿਰਪਾ ਕਰਕੇ ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
  },
  od: {
    checkingLabel: 'ଆପଣଙ୍କ ସଞ୍ଚିତ ମାମଲାରେ ଡୁପ୍ଲିକେଟ୍ ଯାଞ୍ଚ କରାଯାଉଛି…',
    exactBlockedBadge: 'ଡୁପ୍ଲିକେଟ୍ ଅବରୋଧିତ',
    exactBlockedTitle: 'ଏହି ଅଭିଯୋଗ ପୂର୍ବରୁ ପଞ୍ଜୀକୃତ ହୋଇଛି',
    exactBlockedBody:
      'ଏହି ଯାଞ୍ଚ ହୋଇଥିବା କାରବାର ରେଫରେନ୍ସ ନମ୍ବର ସହିତ ଏକ ମାମଲା ପୂର୍ବରୁ ଅଛି। ଆପଣଙ୍କ ଦାବି ଗୋଟିଏ ସ୍ଥାନରେ ରଖିବା ପାଇଁ ନୂତନ ମାମଲା ସୃଷ୍ଟି ବନ୍ଦ କରାଯାଇଛି।',
    exactBlockedLiveBanner:
      'ବିଦ୍ୟମାନ ମାମଲାରେ ସମାନ କାରବାର ରେଫରେନ୍ସ ମିଳିଛି। ଡୁପ୍ଲିକେଟ୍ ନ କରି ଏହାକୁ ଖୋଲନ୍ତୁ।',
    exactCannotOverrideNote:
      'ସମାନ କାରବାର ରେଫରେନ୍ସ ଥିବା ସଠିକ୍ ଡୁପ୍ଲିକେଟ୍ ପୁନର୍ବାର ସଞ୍ଚୟ ହୋଇପାରିବ ନାହିଁ। ଅପଡେଟ୍ ଯୋଡ଼ିବାକୁ ବିଦ୍ୟମାନ ମାମଲା ଖୋଲନ୍ତୁ।',
    potentialBadge: 'ସମ୍ଭାବ୍ୟ ଡୁପ୍ଲିକେଟ୍',
    potentialTitle: 'ମୋ ମାମଲାରେ ସମାନ ମାମଲା ପୂର୍ବରୁ ଅଛି',
    potentialBody:
      'ସମାନ ବ୍ୟବସାୟୀ, ରାଶି କିମ୍ବା କାରବାର ବିବରଣୀ ସହିତ ଏକ ରେକର୍ଡ ମିଳିଛି। ପ୍ରଥମେ ତାହା ଦେଖନ୍ତୁ, କିମ୍ବା ଏହା ଭିନ୍ନ କାରବାର ହେଲେ ତଳେ ନିଶ୍ଚିତ କରନ୍ତୁ।',
    potentialLiveBanner:
      'ସମାନ ବ୍ୟବସାୟୀ ଏବଂ ରାଶିର ଏକ ମାମଲା ପୂର୍ବରୁ ଅଛି। ସଞ୍ଚୟ କରିବା ପୂର୍ବରୁ ଯାଞ୍ଚ କରନ୍ତୁ।',
    separateTransactionLabel:
      'ଏହା ଏକ ଭିନ୍ନ କାରବାର (ଅଲଗା ପେମେଣ୍ଟ କିମ୍ବା ଅର୍ଡର) — ନୂତନ ମାମଲା ଭାବେ ସଞ୍ଚୟ କରିବାକୁ ଅନୁମତି ଦିଅନ୍ତୁ',
    separateTransactionHint:
      'ଉପରୋକ୍ତ ମାମଲାଟି ଭିନ୍ନ ପେମେଣ୍ଟର ହୋଇଥିଲେ ମାତ୍ର ଏହା ନିଶ୍ଚିତ କରନ୍ତୁ।',
    viewExistingCase: 'ବିଦ୍ୟମାନ ମାମଲା ଦେଖନ୍ତୁ',
    retainedViaArchivedNote:
      'ଆର୍କାଇଭ୍ ଡୁପ୍ଲିକେଟ୍ {archivedRef} ମାଧ୍ୟମରେ ମେଳ ଖାଇଲା — ଆପଣଙ୍କ ସକ୍ରିୟ ମୁଖ୍ୟ ମାମଲା ଦେଖାଯାଉଛି।',
    fieldReference: 'ମାମଲା ରେଫରେନ୍ସ',
    fieldMerchant: 'ବ୍ୟବସାୟୀ',
    fieldAmount: 'ରାଶି',
    fieldDate: 'କାରବାର ତାରିଖ',
    fieldPaymentMethod: 'ପେମେଣ୍ଟ ପଦ୍ଧତି',
    fieldTransactionId: 'କାରବାର ରେଫରେନ୍ସ',
    fieldStatus: 'ବର୍ତ୍ତମାନ ସ୍ଥିତି',
    notRecorded: 'ନଥିଭୁକ୍ତ ନୁହେଁ',
    legacyMissingRefBadge: 'ପୁରୁଣା ମେଳ · ରେଫରେନ୍ସ ଉପଲବ୍ଧ ନୁହେଁ',
    legacyMissingRefNote:
      'କିଛି ପୁରୁଣା ଡ୍ରାଫ୍ଟରେ କାରବାର ରେଫରେନ୍ସ ନଥିଭୁକ୍ତ ହୋଇନାହିଁ। ଆର୍କାଇଭ୍ କରିବା ପୂର୍ବରୁ ତାରିଖ ଏବଂ ବିବରଣୀ ଭଲଭାବେ ତୁଳନା କରନ୍ତୁ।',
    retainsArchivedPrefix: 'ଆର୍କାଇଭ୍ ଡୁପ୍ଲିକେଟ୍ ପାଇଁ ସକ୍ରିୟ ମୁଖ୍ୟ ମାମଲା',
    comparisonConfirmNote:
      'ଏଗୁଡ଼ିକ ସମାନ କାରବାର ବୋଲି ନିଶ୍ଚିତ ହେଲେ ମାତ୍ର ଆର୍କାଇଭ୍ କରନ୍ତୁ। ପ୍ରମାଣ ଏବଂ ଟାଇମଲାଇନ୍ ସୁରକ୍ଷିତ ରହିବ।',
    lockVerificationRetryMessage:
      'ଏହି କାରବାର ରେଫରେନ୍ସ ପାଇଁ ଡୁପ୍ଲିକେଟ୍-ସୁରକ୍ଷା ଲକ୍ ଏବେ ଯାଞ୍ଚ ହୋଇପାରିଲା ନାହିଁ। ଆପଣଙ୍କ ବିବରଣୀ ସୁରକ୍ଷିତ ଅଛି ଏବଂ କୌଣସି ନୂଆ ମାମଲା ସୃଷ୍ଟି ହୋଇନାହିଁ — ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
  },
};

export function getDuplicateTranslations(language: AppLanguage): DuplicateTranslationSet {
  return DUPLICATE_TRANSLATIONS[language] ?? DUPLICATE_TRANSLATIONS.en;
}
