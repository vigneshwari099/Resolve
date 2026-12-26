import type { AppLanguage } from '@/src/i18n/languages';

/**
 * 11-language native-script dictionary for:
 * - Global AccountMenu & authenticated navigation
 * - Personalized workspace greetings
 * - Profile display-name editing & validation
 * - Localized My Cases duplicate review & archival copy
 */
export interface AccountUiTranslationSet {
  // Auth-aware navigation & AccountMenu
  myWorkspace: string;
  openWorkspace: string;
  myProfile: string;
  settings: string;
  signOut: string;
  signingOut: string;
  verifiedAccount: string;
  verificationRequired: string;
  demoAccount: string;
  exitDemoSignIn: string;
  accountMenuAria: string;
  restoringSession: string;
  quickActions: string;

  // Personalized workspace greeting
  helloUserTemplate: string; // e.g. "Hello, {name}."
  helpPrompt: string; // e.g. "How can we help you today?"

  // Profile display-name editing
  editName: string;
  displayNameLabel: string;
  displayNamePlaceholder: string;
  saveName: string;
  savingName: string;
  cancelEdit: string;
  nameUpdatedSuccess: string;
  nameRequiredError: string;
  nameLengthError: string;
  nameSaveError: string;

  // Localized My Cases duplicate review & archival controls
  chooseKeepHeading: string;
  matchingRecordsCount: string; // "{count} matching records:"
  approveArchiveStatement: string; // "I approve archiving {archiveRefs} as duplicate drafts linked to {keepRef}. Evidence and timeline history will remain preserved, and archived drafts will be excluded from active dashboard totals."
  noArchivableDraftsError: string;
  allOtherProtectedNote: string;
  archivedSuccessSingle: string; // "Archived 1 duplicate draft record while keeping {keepRef} active. Evidence and timeline history remain preserved under Archived Cases."
  archivedSuccessPlural: string; // "Archived {count} duplicate draft records while keeping {keepRef} active. Evidence and timeline history remain preserved under Archived Cases."
  alreadyArchivedNote: string; // "Those duplicate drafts were already archived under {keepRef}."
  noEligibleToArchiveNote: string;
  archiveGenericError: string;
  duplicateOfPrefix: string;
  viewArchive: string;
  openTimeline: string;
  legacyMismatchRefBadge: string;
  legacyMismatchRefNote: string;
}

export const ACCOUNT_UI_TRANSLATIONS: Record<AppLanguage, AccountUiTranslationSet> = {
  en: {
    myWorkspace: 'My Workspace',
    openWorkspace: 'Open Workspace',
    myProfile: 'My Profile',
    settings: 'Settings',
    signOut: 'Sign Out',
    signingOut: 'Signing out…',
    verifiedAccount: 'Verified account',
    verificationRequired: 'Verification required',
    demoAccount: 'Demo Mode · Sample data',
    exitDemoSignIn: 'Exit Demo & Sign In',
    accountMenuAria: 'Account menu',
    restoringSession: 'Restoring your session…',
    quickActions: 'Quick actions',
    helloUserTemplate: 'Hello, {name}.',
    helpPrompt: 'How can we help you today?',
    editName: 'Edit name',
    displayNameLabel: 'Display name',
    displayNamePlaceholder: 'Enter your name',
    saveName: 'Save name',
    savingName: 'Saving…',
    cancelEdit: 'Cancel',
    nameUpdatedSuccess: 'Your profile name has been updated.',
    nameRequiredError: 'Please enter your display name.',
    nameLengthError: 'Display name must be between 2 and 80 characters.',
    nameSaveError: 'Unable to update your profile name right now. Please try again.',
    chooseKeepHeading: '1. Choose the one case to keep active:',
    matchingRecordsCount: '{count} matching records:',
    approveArchiveStatement:
      'I approve archiving {archiveRefs} as duplicate drafts linked to {keepRef}. Evidence and timeline history will remain preserved, and archived drafts will be excluded from active dashboard totals.',
    noArchivableDraftsError:
      'No unapproved draft duplicates are eligible to archive in this group.',
    allOtherProtectedNote:
      'All other records in this group already have approved complaints, active progress, or resolved status and cannot be archived through duplicate review.',
    archivedSuccessSingle:
      'Archived 1 duplicate draft record while keeping {keepRef} active. Evidence and timeline history remain preserved under Archived Cases.',
    archivedSuccessPlural:
      'Archived {count} duplicate draft records while keeping {keepRef} active. Evidence and timeline history remain preserved under Archived Cases.',
    alreadyArchivedNote: 'Those duplicate drafts were already archived under {keepRef}.',
    noEligibleToArchiveNote: 'No eligible duplicate drafts required archiving.',
    archiveGenericError: 'Unable to archive duplicate drafts right now.',
    duplicateOfPrefix: 'Duplicate of',
    viewArchive: 'View archive',
    openTimeline: 'Open timeline',
    legacyMismatchRefBadge: 'Potential duplicate · Different references',
    legacyMismatchRefNote:
      'These records share the same merchant, category, and amount, but show different or partial references. Inspect both before confirming they represent the same transaction.',
  },
  ta: {
    myWorkspace: 'என் பணியிடம்',
    openWorkspace: 'பணியிடத்தைத் திற',
    myProfile: 'என் சுயவிவரம்',
    settings: 'அமைப்புகள்',
    signOut: 'வெளியேறு',
    signingOut: 'வெளியேறுகிறது…',
    verifiedAccount: 'சரிபார்க்கப்பட்ட கணக்கு',
    verificationRequired: 'சரிபார்ப்பு தேவை',
    demoAccount: 'மாதிரி முறை · மாதிரி தரவு',
    exitDemoSignIn: 'மாதிரியிலிருந்து வெளியேறி உள்நுழையவும்',
    accountMenuAria: 'கணக்கு மெனு',
    restoringSession: 'உங்கள் அமர்வு மீட்டமைக்கப்படுகிறது…',
    quickActions: 'விரைவு செயல்கள்',
    helloUserTemplate: 'வணக்கம், {name}.',
    helpPrompt: 'இன்று நாங்கள் உங்களுக்கு எவ்வாறு உதவலாம்?',
    editName: 'பெயரைத் திருத்து',
    displayNameLabel: 'காட்சிப் பெயர்',
    displayNamePlaceholder: 'உங்கள் பெயரை உள்ளிடவும்',
    saveName: 'பெயரைச் சேமி',
    savingName: 'சேமிக்கிறது…',
    cancelEdit: 'ரத்து செய்',
    nameUpdatedSuccess: 'உங்கள் சுயவிவரப் பெயர் புதுப்பிக்கப்பட்டது.',
    nameRequiredError: 'தயவுசெய்து உங்கள் பெயரை உள்ளிடவும்.',
    nameLengthError: 'பெயர் 2 முதல் 80 எழுத்துகளுக்குள் இருக்க வேண்டும்.',
    nameSaveError: 'இப்போது உங்கள் பெயரைப் புதுப்பிக்க முடியவில்லை. மீண்டும் முயற்சிக்கவும்.',
    chooseKeepHeading: '1. செயலில் வைத்திருக்க ஒரு வழக்கைத் தேர்ந்தெடுக்கவும்:',
    matchingRecordsCount: '{count} பொருந்தும் பதிவுகள்:',
    approveArchiveStatement:
      '{keepRef} உடன் இணைக்கப்பட்ட நகல் வரைவுகளாக {archiveRefs} ஐ காப்பகப்படுத்த ஒப்புதல் அளிக்கிறேன். ஆதாரங்களும் காலவரிசையும் பாதுகாக்கப்படும், மேலும் காப்பகப்படுத்தப்பட்ட வரைவுகள் செயலில் உள்ள முகப்பு மொத்தத்திலிருந்து விலக்கப்படும்.',
    noArchivableDraftsError:
      'இந்தக் குழுவில் காப்பகப்படுத்தத் தகுதியான அங்கீகரிக்கப்படாத நகல் வரைவுகள் இல்லை.',
    allOtherProtectedNote:
      'இந்தக் குழுவில் உள்ள மற்ற பதிவுகள் ஏற்கனவே அங்கீகரிக்கப்பட்ட புகார்கள் அல்லது செயல்பாட்டில் உள்ளதால் நகல் மதிப்பாய்வு மூலம் காப்பகப்படுத்த முடியாது.',
    archivedSuccessSingle:
      '{keepRef} ஐ செயலில் வைத்தபடி 1 நகல் வரைவு பதிவு காப்பகப்படுத்தப்பட்டது. ஆதாரங்களும் காலவரிசையும் காப்பகப்படுத்தப்பட்ட வழக்குகளில் பாதுகாக்கப்படும்.',
    archivedSuccessPlural:
      '{keepRef} ஐ செயலில் வைத்தபடி {count} நகல் வரைவு பதிவுகள் காப்பகப்படுத்தப்பட்டன. ஆதாரங்களும் காலவரிசையும் காப்பகப்படுத்தப்பட்ட வழக்குகளில் பாதுகாக்கப்படும்.',
    alreadyArchivedNote: 'இந்த நகல் வரைவுகள் ஏற்கனவே {keepRef} கீழ் காப்பகப்படுத்தப்பட்டுள்ளன.',
    noEligibleToArchiveNote: 'காப்பகப்படுத்தத் தகுதியான நகல் வரைவுகள் எதுவுமில்லை.',
    archiveGenericError: 'இப்போது நகல் வரைவுகளைக் காப்பகப்படுத்த முடியவில்லை.',
    duplicateOfPrefix: 'இதன் நகல்',
    viewArchive: 'காப்பகத்தைக் காண்க',
    openTimeline: 'காலவரிசையைத் திற',
    legacyMismatchRefBadge: 'சாத்தியமான நகல் · வேறுபட்ட எண்கள்',
    legacyMismatchRefNote:
      'இந்தப் பதிவுகளில் ஒரே வணிகர், வகை மற்றும் தொகை உள்ளது, ஆனால் வேறுபட்ட குறிப்பு எண்கள் உள்ளன. ஒரே பரிவர்த்தனை என்பதை உறுதிப்படுத்துவதற்கு முன் இரண்டையும் சரிபார்க்கவும்.',
  },
  hi: {
    myWorkspace: 'मेरा कार्यक्षेत्र',
    openWorkspace: 'कार्यक्षेत्र खोलें',
    myProfile: 'मेरी प्रोफ़ाइल',
    settings: 'सेटिंग्स',
    signOut: 'साइन आउट',
    signingOut: 'साइन आउट हो रहा है…',
    verifiedAccount: 'सत्यापित खाता',
    verificationRequired: 'सत्यापन आवश्यक',
    demoAccount: 'डेमो मोड · नमूना डेटा',
    exitDemoSignIn: 'डेमो छोड़ें और साइन इन करें',
    accountMenuAria: 'खाता मेनू',
    restoringSession: 'आपका सत्र बहाल किया जा रहा है…',
    quickActions: 'त्वरित कार्रवाइयाँ',
    helloUserTemplate: 'नमस्ते, {name}।',
    helpPrompt: 'आज हम आपकी कैसे मदद कर सकते हैं?',
    editName: 'नाम संपादित करें',
    displayNameLabel: 'प्रदर्शित नाम',
    displayNamePlaceholder: 'अपना नाम दर्ज करें',
    saveName: 'नाम सहेजें',
    savingName: 'सहेजा जा रहा है…',
    cancelEdit: 'रद्द करें',
    nameUpdatedSuccess: 'आपका प्रोफ़ाइल नाम अपडेट हो गया है।',
    nameRequiredError: 'कृपया अपना नाम दर्ज करें।',
    nameLengthError: 'प्रदर्शित नाम 2 से 80 अक्षरों के बीच होना चाहिए।',
    nameSaveError: 'अभी आपका नाम अपडेट नहीं हो सका। कृपया पुनः प्रयास करें।',
    chooseKeepHeading: '1. सक्रिय रखने के लिए एक मामला चुनें:',
    matchingRecordsCount: '{count} मिलते-जुलते रिकॉर्ड:',
    approveArchiveStatement:
      'मैं {archiveRefs} को {keepRef} से जुड़े डुप्लिकेट ड्राफ़्ट के रूप में आर्काइव करने की स्वीकृति देता/देती हूँ। साक्ष्य और टाइमलाइन सुरक्षित रहेंगे और आर्काइव किए गए ड्राफ़्ट सक्रिय डैशबोर्ड योग से बाहर रखे जाएंगे।',
    noArchivableDraftsError:
      'इस समूह में आर्काइव करने योग्य कोई अपुष्ट डुप्लिकेट ड्राफ़्ट नहीं है।',
    allOtherProtectedNote:
      'इस समूह के अन्य सभी रिकॉर्ड पहले से स्वीकृत शिकायत, सक्रिय प्रगति या समाधान स्थिति में हैं और डुप्लिकेट समीक्षा के माध्यम से आर्काइव नहीं किए जा सकते।',
    archivedSuccessSingle:
      '{keepRef} को सक्रिय रखते हुए 1 डुप्लिकेट ड्राफ़्ट रिकॉर्ड आर्काइव किया गया। साक्ष्य और टाइमलाइन इतिहास संग्रहीत मामलों में सुरक्षित हैं।',
    archivedSuccessPlural:
      '{keepRef} को सक्रिय रखते हुए {count} डुप्लिकेट ड्राफ़्ट रिकॉर्ड आर्काइव किए गए। साक्ष्य और टाइमलाइन इतिहास संग्रहीत मामलों में सुरक्षित हैं।',
    alreadyArchivedNote: 'ये डुप्लिकेट ड्राफ़्ट पहले ही {keepRef} के अंतर्गत आर्काइव किए जा चुके हैं।',
    noEligibleToArchiveNote: 'आर्काइव करने के लिए कोई योग्य डुप्लिकेट ड्राफ़्ट नहीं है।',
    archiveGenericError: 'अभी डुप्लिकेट ड्राफ़्ट आर्काइव नहीं किए जा सके।',
    duplicateOfPrefix: 'डुप्लिकेट:',
    viewArchive: 'आर्काइव देखें',
    openTimeline: 'टाइमलाइन खोलें',
    legacyMismatchRefBadge: 'संभावित डुप्लिकेट · भिन्न संदर्भ',
    legacyMismatchRefNote:
      'इन रिकॉर्ड में समान व्यापारी, श्रेणी और राशि है, लेकिन अलग या आंशिक संदर्भ दिखते हैं। एक ही लेन-देन की पुष्टि करने से पहले दोनों की जाँच करें।',
  },
  te: {
    myWorkspace: 'నా వర్క్‌స్పేస్',
    openWorkspace: 'వర్క్‌స్పేస్ తెరవండి',
    myProfile: 'నా ప్రొఫైల్',
    settings: 'సెట్టింగ్‌లు',
    signOut: 'సైన్ అవుట్',
    signingOut: 'సైన్ అవుట్ అవుతోంది…',
    verifiedAccount: 'ధృవీకరించబడిన ఖాతా',
    verificationRequired: 'ధృవీకరణ అవసరం',
    demoAccount: 'డెమో మోడ్ · నమూనా డేటా',
    exitDemoSignIn: 'డెమో నుండి నిష్క్రమించి సైన్ ఇన్ చేయండి',
    accountMenuAria: 'ఖాతా మెనూ',
    restoringSession: 'మీ సెషన్ పునరుద్ధరించబడుతోంది…',
    quickActions: 'త్వరిత చర్యలు',
    helloUserTemplate: 'నమస్కారం, {name}.',
    helpPrompt: 'ఈరోజు మేము మీకు ఎలా సహాయం చేయగలము?',
    editName: 'పేరు సవరించండి',
    displayNameLabel: 'ప్రదర్శన పేరు',
    displayNamePlaceholder: 'మీ పేరు నమోదు చేయండి',
    saveName: 'పేరు సేవ్ చేయండి',
    savingName: 'సేవ్ అవుతోంది…',
    cancelEdit: 'రద్దు చేయండి',
    nameUpdatedSuccess: 'మీ ప్రొఫైల్ పేరు అప్‌డేట్ చేయబడింది.',
    nameRequiredError: 'దయచేసి మీ పేరు నమోదు చేయండి.',
    nameLengthError: 'పేరు 2 నుండి 80 అక్షరాల మధ్య ఉండాలి.',
    nameSaveError: 'ప్రస్తుతం మీ పేరును అప్‌డేట్ చేయలేకపోయాము. మళ్లీ ప్రయత్నించండి.',
    chooseKeepHeading: '1. సక్రియంగా ఉంచడానికి ఒక కేసును ఎంచుకోండి:',
    matchingRecordsCount: '{count} సరిపోలిన రికార్డులు:',
    approveArchiveStatement:
      '{keepRef} కు లింక్ చేయబడిన నకిలీ డ్రాఫ్ట్‌లుగా {archiveRefs} ను ఆర్కైవ్ చేయడానికి నేను ఆమోదిస్తున్నాను. ఆధారాలు మరియు టైమ్‌లైన్ భద్రంగా ఉంటాయి మరియు ఆర్కైవ్ చేసిన డ్రాఫ్ట్‌లు సక్రియ డాష్‌బోర్డ్ మొత్తం నుండి మినహాయించబడతాయి.',
    noArchivableDraftsError:
      'ఈ సమూహంలో ఆర్కైవ్ చేయడానికి అర్హమైన ఆమోదించబడని నకిలీ డ్రాఫ్ట్‌లు లేవు.',
    allOtherProtectedNote:
      'ఈ సమూహంలోని ఇతర రికార్డులు ఇప్పటికే ఆమోదించబడిన ఫిర్యాదులు లేదా సక్రియ పురోగతిలో ఉన్నందున నకిలీ సమీక్ష ద్వారా ఆర్కైవ్ చేయలేము.',
    archivedSuccessSingle:
      '{keepRef} ను సక్రియంగా ఉంచుతూ 1 నకిలీ డ్రాఫ్ట్ రికార్డు ఆర్కైవ్ చేయబడింది. ఆధారాలు మరియు టైమ్‌లైన్ ఆర్కైవ్ చేసిన కేసులలో భద్రంగా ఉంటాయి.',
    archivedSuccessPlural:
      '{keepRef} ను సక్రియంగా ఉంచుతూ {count} నకిలీ డ్రాఫ్ట్ రికార్డులు ఆర్కైవ్ చేయబడ్డాయి. ఆధారాలు మరియు టైమ్‌లైన్ ఆర్కైవ్ చేసిన కేసులలో భద్రంగా ఉంటాయి.',
    alreadyArchivedNote: 'ఆ నకిలీ డ్రాఫ్ట్‌లు ఇప్పటికే {keepRef} క్రింద ఆర్కైవ్ చేయబడ్డాయి.',
    noEligibleToArchiveNote: 'ఆర్కైవ్ చేయాల్సిన నకిలీ డ్రాఫ్ట్‌లు ఏవీ లేవు.',
    archiveGenericError: 'ప్రస్తుతం నకిలీ డ్రాఫ్ట్‌లను ఆర్కైవ్ చేయలేకపోయాము.',
    duplicateOfPrefix: 'దీని నకిలీ',
    viewArchive: 'ఆర్కైవ్ చూడండి',
    openTimeline: 'టైమ్‌లైన్ తెరవండి',
    legacyMismatchRefBadge: 'సంభావ్య నకిలీ · వేర్వేరు రిఫరెన్సులు',
    legacyMismatchRefNote:
      'ఈ రికార్డులలో ఒకే వ్యాపారి, వర్గం మరియు మొత్తం ఉన్నాయి, కానీ వేర్వేరు రిఫరెన్స్ నంబర్లు కనిపిస్తున్నాయి. ఒకే లావాదేవీ అని నిర్ధారించే ముందు రెండింటినీ పరిశీలించండి.',
  },
  kn: {
    myWorkspace: 'ನನ್ನ ಕಾರ್ಯಕ್ಷೇತ್ರ',
    openWorkspace: 'ಕಾರ್ಯಕ್ಷೇತ್ರ ತೆರೆಯಿರಿ',
    myProfile: 'ನನ್ನ ಪ್ರೊಫೈಲ್',
    settings: 'ಸೆಟ್ಟಿಂಗ್‌ಗಳು',
    signOut: 'ಸೈನ್ ಔಟ್',
    signingOut: 'ಸೈನ್ ಔಟ್ ಆಗುತ್ತಿದೆ…',
    verifiedAccount: 'ಪರಿಶೀಲಿಸಿದ ಖಾತೆ',
    verificationRequired: 'ಪರಿಶೀಲನೆ ಅಗತ್ಯವಿದೆ',
    demoAccount: 'ಡೆಮೊ ಮೋಡ್ · ಮಾದರಿ ಡೇಟಾ',
    exitDemoSignIn: 'ಡೆಮೊದಿಂದ ನಿರ್ಗಮಿಸಿ ಸೈನ್ ಇನ್ ಮಾಡಿ',
    accountMenuAria: 'ಖಾತೆ ಮೆನು',
    restoringSession: 'ನಿಮ್ಮ ಸೆಷನ್ ಮರುಸ್ಥಾಪಿಸಲಾಗುತ್ತಿದೆ…',
    quickActions: 'ತ್ವರಿತ ಕ್ರಿಯೆಗಳು',
    helloUserTemplate: 'ನಮಸ್ಕಾರ, {name}.',
    helpPrompt: 'ಇಂದು ನಾವು ನಿಮಗೆ ಹೇಗೆ ಸಹಾಯ ಮಾಡಬಹುದು?',
    editName: 'ಹೆಸರು ಸಂಪಾದಿಸಿ',
    displayNameLabel: 'ಪ್ರದರ್ಶನ ಹೆಸರು',
    displayNamePlaceholder: 'ನಿಮ್ಮ ಹೆಸರನ್ನು ನಮೂದಿಸಿ',
    saveName: 'ಹೆಸರು ಉಳಿಸಿ',
    savingName: 'ಉಳಿಸಲಾಗುತ್ತಿದೆ…',
    cancelEdit: 'ರದ್ದುಮಾಡಿ',
    nameUpdatedSuccess: 'ನಿಮ್ಮ ಪ್ರೊಫೈಲ್ ಹೆಸರು ನವೀಕರಿಸಲಾಗಿದೆ.',
    nameRequiredError: 'ದಯವಿಟ್ಟು ನಿಮ್ಮ ಹೆಸರನ್ನು ನಮೂದಿಸಿ.',
    nameLengthError: 'ಹೆಸರು 2 ರಿಂದ 80 ಅಕ್ಷರಗಳ ನಡುವೆ ಇರಬೇಕು.',
    nameSaveError: 'ಈಗ ನಿಮ್ಮ ಹೆಸರನ್ನು ನವೀಕರಿಸಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ. ಮತ್ತೆ ಪ್ರಯತ್ನಿಸಿ.',
    chooseKeepHeading: '1. ಸಕ್ರಿಯವಾಗಿರಿಸಲು ಒಂದು ಪ್ರಕರಣವನ್ನು ಆಯ್ಕೆಮಾಡಿ:',
    matchingRecordsCount: '{count} ಹೊಂದಾಣಿಕೆಯ ದಾಖಲೆಗಳು:',
    approveArchiveStatement:
      '{keepRef} ಗೆ ಲಿಂಕ್ ಮಾಡಲಾದ ನಕಲಿ ಡ್ರಾಫ್ಟ್‌ಗಳಾಗಿ {archiveRefs} ಅನ್ನು ಆರ್ಕೈವ್ ಮಾಡಲು ನಾನು ಅನುಮೋದಿಸುತ್ತೇನೆ. ಸಾಕ್ಷ್ಯ ಮತ್ತು ಟೈಮ್‌ಲೈನ್ ಸುರಕ್ಷಿತವಾಗಿರುತ್ತವೆ ಮತ್ತು ಆರ್ಕೈವ್ ಮಾಡಿದ ಡ್ರಾಫ್ಟ್‌ಗಳನ್ನು ಸಕ್ರಿಯ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಮೊತ್ತದಿಂದ ಹೊರಗಿಡಲಾಗುತ್ತದೆ.',
    noArchivableDraftsError:
      'ಈ ಗುಂಪಿನಲ್ಲಿ ಆರ್ಕೈವ್ ಮಾಡಲು ಅರ್ಹವಾದ ಅನುಮೋದಿಸದ ನಕಲಿ ಡ್ರಾಫ್ಟ್‌ಗಳಿಲ್ಲ.',
    allOtherProtectedNote:
      'ಈ ಗುಂಪಿನ ಇತರ ದಾಖಲೆಗಳು ಈಗಾಗಲೇ ಅನುಮೋದಿತ ದೂರುಗಳು ಅಥವಾ ಸಕ್ರಿಯ ಪ್ರಗತಿಯಲ್ಲಿರುವುದರಿಂದ ನಕಲಿ ಪರಿಶೀಲನೆಯ ಮೂಲಕ ಆರ್ಕೈವ್ ಮಾಡಲಾಗುವುದಿಲ್ಲ.',
    archivedSuccessSingle:
      '{keepRef} ಅನ್ನು ಸಕ್ರಿಯವಾಗಿರಿಸಿ 1 ನಕಲಿ ಡ್ರಾಫ್ಟ್ ದಾಖಲೆಯನ್ನು ಆರ್ಕೈವ್ ಮಾಡಲಾಗಿದೆ. ಸಾಕ್ಷ್ಯ ಮತ್ತು ಟೈಮ್‌ಲೈನ್ ಆರ್ಕೈವ್ ಮಾಡಿದ ಪ್ರಕರಣಗಳಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿವೆ.',
    archivedSuccessPlural:
      '{keepRef} ಅನ್ನು ಸಕ್ರಿಯವಾಗಿರಿಸಿ {count} ನಕಲಿ ಡ್ರಾಫ್ಟ್ ದಾಖಲೆಗಳನ್ನು ಆರ್ಕೈವ್ ಮಾಡಲಾಗಿದೆ. ಸಾಕ್ಷ್ಯ ಮತ್ತು ಟೈಮ್‌ಲೈನ್ ಆರ್ಕೈವ್ ಮಾಡಿದ ಪ್ರಕರಣಗಳಲ್ಲಿ ಸುರಕ್ಷಿತವಾಗಿವೆ.',
    alreadyArchivedNote: 'ಆ ನಕಲಿ ಡ್ರಾಫ್ಟ್‌ಗಳನ್ನು ಈಗಾಗಲೇ {keepRef} ಅಡಿಯಲ್ಲಿ ಆರ್ಕೈವ್ ಮಾಡಲಾಗಿದೆ.',
    noEligibleToArchiveNote: 'ಆರ್ಕೈವ್ ಮಾಡಬೇಕಾದ ಅರ್ಹ ನಕಲಿ ಡ್ರಾಫ್ಟ್‌ಗಳಿಲ್ಲ.',
    archiveGenericError: 'ಈಗ ನಕಲಿ ಡ್ರಾಫ್ಟ್‌ಗಳನ್ನು ಆರ್ಕೈವ್ ಮಾಡಲು ಸಾಧ್ಯವಾಗಲಿಲ್ಲ.',
    duplicateOfPrefix: 'ಇದರ ನಕಲು',
    viewArchive: 'ಆರ್ಕೈವ್ ನೋಡಿ',
    openTimeline: 'ಟೈಮ್‌ಲೈನ್ ತೆರೆಯಿರಿ',
    legacyMismatchRefBadge: 'ಸಂಭಾವ್ಯ ನಕಲು · ವಿಭಿನ್ನ ಉಲ್ಲೇಖಗಳು',
    legacyMismatchRefNote:
      'ಈ ದಾಖಲೆಗಳು ಒಂದೇ ವ್ಯಾಪಾರಿ, ವರ್ಗ ಮತ್ತು ಮೊತ್ತವನ್ನು ಹೊಂದಿವೆ, ಆದರೆ ವಿಭಿನ್ನ ಉಲ್ಲೇಖ ಸಂಖ್ಯೆಗಳನ್ನು ತೋರಿಸುತ್ತವೆ. ಒಂದೇ ವಹಿವಾಟು ಎಂದು ದೃಢೀಕರಿಸುವ ಮೊದಲು ಎರಡನ್ನೂ ಪರಿಶೀಲಿಸಿ.',
  },
  ml: {
    myWorkspace: 'എന്റെ വർക്ക്‌സ്‌പേസ്',
    openWorkspace: 'വർക്ക്‌സ്‌പേസ് തുറക്കുക',
    myProfile: 'എന്റെ പ്രൊഫൈൽ',
    settings: 'ക്രമീകരണങ്ങൾ',
    signOut: 'സൈൻ ഔട്ട്',
    signingOut: 'സൈൻ ഔട്ട് ചെയ്യുന്നു…',
    verifiedAccount: 'പരിശോധിച്ച അക്കൗണ്ട്',
    verificationRequired: 'പരിശോധന ആവശ്യമാണ്',
    demoAccount: 'ഡെമോ മോഡ് · മാതൃകാ ഡാറ്റ',
    exitDemoSignIn: 'ഡെമോയിൽ നിന്ന് പുറത്തുകടന്ന് സൈൻ ഇൻ ചെയ്യുക',
    accountMenuAria: 'അക്കൗണ്ട് മെനു',
    restoringSession: 'നിങ്ങളുടെ സെഷൻ പുനഃസ്ഥാപിക്കുന്നു…',
    quickActions: 'ദ്രുത പ്രവർത്തനങ്ങൾ',
    helloUserTemplate: 'നമസ്കാരം, {name}.',
    helpPrompt: 'ഇന്ന് ഞങ്ങൾക്ക് നിങ്ങളെ എങ്ങനെ സഹായിക്കാനാകും?',
    editName: 'പേര് തിരുത്തുക',
    displayNameLabel: 'പ്രദർശന പേര്',
    displayNamePlaceholder: 'നിങ്ങളുടെ പേര് നൽകുക',
    saveName: 'പേര് സേവ് ചെയ്യുക',
    savingName: 'സേവ് ചെയ്യുന്നു…',
    cancelEdit: 'റദ്ദാക്കുക',
    nameUpdatedSuccess: 'നിങ്ങളുടെ പ്രൊഫൈൽ പേര് അപ്‌ഡേറ്റ് ചെയ്തു.',
    nameRequiredError: 'ദയവായി നിങ്ങളുടെ പേര് നൽകുക.',
    nameLengthError: 'പേര് 2 മുതൽ 80 അക്ഷരങ്ങൾക്കിടയിലായിരിക്കണം.',
    nameSaveError: 'ഇപ്പോൾ നിങ്ങളുടെ പേര് അപ്‌ഡേറ്റ് ചെയ്യാനായില്ല. വീണ്ടും ശ്രമിക്കുക.',
    chooseKeepHeading: '1. സജീവമായി നിലനിർത്താൻ ഒരു കേസ് തിരഞ്ഞെടുക്കുക:',
    matchingRecordsCount: '{count} പൊരുത്തപ്പെടുന്ന രേഖകൾ:',
    approveArchiveStatement:
      '{keepRef} മായി ബന്ധിപ്പിച്ച ഡ്യൂപ്ലിക്കേറ്റ് ഡ്രാഫ്റ്റുകളായി {archiveRefs} ആർക്കൈവ് ചെയ്യാൻ ഞാൻ അനുമതി നൽകുന്നു. തെളിവുകളും ടൈംലൈനും സുരക്ഷിതമായി നിലനിൽക്കും, ആർക്കൈവ് ചെയ്ത ഡ്രാഫ്റ്റുകൾ സജീവ ഡാഷ്‌ബോർഡ് തുകയിൽ നിന്ന് ഒഴിവാക്കും.',
    noArchivableDraftsError:
      'ഈ ഗ്രൂപ്പിൽ ആർക്കൈവ് ചെയ്യാൻ യോഗ്യമായ അംഗീകരിക്കപ്പെടാത്ത ഡ്യൂപ്ലിക്കേറ്റ് ഡ്രാഫ്റ്റുകളില്ല.',
    allOtherProtectedNote:
      'ഈ ഗ്രൂപ്പിലെ മറ്റ് രേഖകൾ ഇതിനകം അംഗീകരിച്ച പരാതികളോ സജീവ പുരോഗതിയിലുള്ളവയോ ആയതിനാൽ ഡ്യൂപ്ലിക്കേറ്റ് അവലോകനത്തിലൂടെ ആർക്കൈവ് ചെയ്യാനാകില്ല.',
    archivedSuccessSingle:
      '{keepRef} സജീവമായി നിലനിർത്തി 1 ഡ്യൂപ്ലിക്കേറ്റ് ഡ്രാഫ്റ്റ് രേഖ ആർക്കൈവ് ചെയ്തു. തെളിവുകളും ടൈംലൈനും ആർക്കൈവ് ചെയ്ത കേസുകളിൽ സുരക്ഷിതമാണ്.',
    archivedSuccessPlural:
      '{keepRef} സജീവമായി നിലനിർത്തി {count} ഡ്യൂപ്ലിക്കേറ്റ് ഡ്രാഫ്റ്റ് രേഖകൾ ആർക്കൈവ് ചെയ്തു. തെളിവുകളും ടൈംലൈനും ആർക്കൈവ് ചെയ്ത കേസുകളിൽ സുരക്ഷിതമാണ്.',
    alreadyArchivedNote: 'ആ ഡ്യൂപ്ലിക്കേറ്റ് ഡ്രാഫ്റ്റുകൾ ഇതിനകം {keepRef} കീഴിൽ ആർക്കൈവ് ചെയ്തിട്ടുണ്ട്.',
    noEligibleToArchiveNote: 'ആർക്കൈവ് ചെയ്യേണ്ട യോഗ്യമായ ഡ്യൂപ്ലിക്കേറ്റ് ഡ്രാഫ്റ്റുകളൊന്നുമില്ല.',
    archiveGenericError: 'ഇപ്പോൾ ഡ്യൂപ്ലിക്കേറ്റ് ഡ്രാഫ്റ്റുകൾ ആർക്കൈവ് ചെയ്യാനായില്ല.',
    duplicateOfPrefix: 'ഇതിന്റെ ഡ്യൂപ്ലിക്കേറ്റ്',
    viewArchive: 'ആർക്കൈവ് കാണുക',
    openTimeline: 'ടൈംലൈൻ തുറക്കുക',
    legacyMismatchRefBadge: 'സാധ്യമായ ഡ്യൂപ്ലിക്കേറ്റ് · വ്യത്യസ്ത റഫറൻസുകൾ',
    legacyMismatchRefNote:
      'ഈ രേഖകളിൽ ഒരേ വ്യാപാരി, വിഭാഗം, തുക എന്നിവയുണ്ട്, എന്നാൽ വ്യത്യസ്ത റഫറൻസ് നമ്പറുകൾ കാണിക്കുന്നു. ഒരേ ഇടപാടാണെന്ന് സ്ഥിരീകരിക്കുന്നതിന് മുമ്പ് രണ്ടും പരിശോധിക്കുക.',
  },
  bn: {
    myWorkspace: 'আমার ওয়ার্কস্পেস',
    openWorkspace: 'ওয়ার্কস্পেস খুলুন',
    myProfile: 'আমার প্রোফাইল',
    settings: 'সেটিংস',
    signOut: 'সাইন আউট',
    signingOut: 'সাইন আউট হচ্ছে…',
    verifiedAccount: 'যাচাইকৃত অ্যাকাউন্ট',
    verificationRequired: 'যাচাইকরণ প্রয়োজন',
    demoAccount: 'ডেমো মোড · নমুনা ডেটা',
    exitDemoSignIn: 'ডেমো থেকে বের হয়ে সাইন ইন করুন',
    accountMenuAria: 'অ্যাকাউন্ট মেনু',
    restoringSession: 'আপনার সেশন পুনরুদ্ধার হচ্ছে…',
    quickActions: 'দ্রুত কাজ',
    helloUserTemplate: 'নমস্কার, {name}।',
    helpPrompt: 'আজ আমরা আপনাকে কীভাবে সাহায্য করতে পারি?',
    editName: 'নাম সম্পাদনা করুন',
    displayNameLabel: 'প্রদর্শিত নাম',
    displayNamePlaceholder: 'আপনার নাম লিখুন',
    saveName: 'নাম সংরক্ষণ করুন',
    savingName: 'সংরক্ষণ হচ্ছে…',
    cancelEdit: 'বাতিল করুন',
    nameUpdatedSuccess: 'আপনার প্রোফাইল নাম আপডেট হয়েছে।',
    nameRequiredError: 'অনুগ্রহ করে আপনার নাম লিখুন।',
    nameLengthError: 'নাম ২ থেকে ৮০ অক্ষরের মধ্যে হতে হবে।',
    nameSaveError: 'এই মুহূর্তে আপনার নাম আপডেট করা যায়নি। অনুগ্রহ করে আবার চেষ্টা করুন।',
    chooseKeepHeading: '১. সক্রিয় রাখার জন্য একটি কেস নির্বাচন করুন:',
    matchingRecordsCount: '{count}টি মিল থাকা রেকর্ড:',
    approveArchiveStatement:
      'আমি {keepRef}-এর সাথে যুক্ত ডুপ্লিকেট খসড়া হিসেবে {archiveRefs} আর্কাইভ করার অনুমোদন দিচ্ছি। প্রমাণ এবং টাইমলাইন সুরক্ষিত থাকবে এবং আর্কাইভ করা খসড়াগুলো সক্রিয় ড্যাশবোর্ডের মোট হিসাব থেকে বাদ থাকবে।',
    noArchivableDraftsError:
      'এই গ্রুপে আর্কাইভ করার যোগ্য কোনো অননুমোদিত ডুপ্লিকেট খসড়া নেই।',
    allOtherProtectedNote:
      'এই গ্রুপের অন্যান্য রেকর্ডগুলোতে ইতিমধ্যে অনুমোদিত অভিযোগ বা সক্রিয় অগ্রগতি থাকায় ডুপ্লিকেট পর্যালোচনার মাধ্যমে আর্কাইভ করা যাবে না।',
    archivedSuccessSingle:
      '{keepRef} সক্রিয় রেখে ১টি ডুপ্লিকেট খসড়া রেকর্ড আর্কাইভ করা হয়েছে। প্রমাণ ও টাইমলাইন আর্কাইভ করা কেসে সুরক্ষিত রয়েছে।',
    archivedSuccessPlural:
      '{keepRef} সক্রিয় রেখে {count}টি ডুপ্লিকেট খসড়া রেকর্ড আর্কাইভ করা হয়েছে। প্রমাণ ও টাইমলাইন আর্কাইভ করা কেসে সুরক্ষিত রয়েছে।',
    alreadyArchivedNote: 'এই ডুপ্লিকেট খসড়াগুলো আগেই {keepRef}-এর অধীনে আর্কাইভ করা হয়েছে।',
    noEligibleToArchiveNote: 'আর্কাইভ করার মতো কোনো যোগ্য ডুপ্লিকেট খসড়া নেই।',
    archiveGenericError: 'এই মুহূর্তে ডুপ্লিকেট খসড়া আর্কাইভ করা যায়নি।',
    duplicateOfPrefix: 'এর ডুপ্লিকেট',
    viewArchive: 'আর্কাইভ দেখুন',
    openTimeline: 'টাইমলাইন খুলুন',
    legacyMismatchRefBadge: 'সম্ভাব্য ডুপ্লিকেট · ভিন্ন রেফারেন্স',
    legacyMismatchRefNote:
      'এই রেকর্ডগুলোতে একই বিক্রেতা, বিভাগ এবং পরিমাণ রয়েছে, তবে ভিন্ন বা আংশিক রেফারেন্স দেখা যাচ্ছে। একই লেনদেন নিশ্চিত করার আগে দুটোই যাচাই করুন।',
  },
  mr: {
    myWorkspace: 'माझे कार्यक्षेत्र',
    openWorkspace: 'कार्यक्षेत्र उघडा',
    myProfile: 'माझे प्रोफाइल',
    settings: 'सेटिंग्ज',
    signOut: 'साइन आउट',
    signingOut: 'साइन आउट होत आहे…',
    verifiedAccount: 'सत्यापित खाते',
    verificationRequired: 'सत्यापन आवश्यक',
    demoAccount: 'डेमो मोड · नमुना डेटा',
    exitDemoSignIn: 'डेमो सोडा आणि साइन इन करा',
    accountMenuAria: 'खाते मेनू',
    restoringSession: 'तुमचे सत्र पुनर्स्थापित केले जात आहे…',
    quickActions: 'त्वरित कृती',
    helloUserTemplate: 'नमस्कार, {name}.',
    helpPrompt: 'आज आम्ही तुम्हाला कशी मदत करू शकतो?',
    editName: 'नाव संपादित करा',
    displayNameLabel: 'प्रदर्शित नाव',
    displayNamePlaceholder: 'तुमचे नाव प्रविष्ट करा',
    saveName: 'नाव जतन करा',
    savingName: 'जतन होत आहे…',
    cancelEdit: 'रद्द करा',
    nameUpdatedSuccess: 'तुमचे प्रोफाइल नाव अद्यतनित झाले आहे.',
    nameRequiredError: 'कृपया तुमचे नाव प्रविष्ट करा.',
    nameLengthError: 'नाव २ ते ८० अक्षरांदरम्यान असावे.',
    nameSaveError: 'सध्या तुमचे नाव अद्यतनित करता आले नाही. कृपया पुन्हा प्रयत्न करा.',
    chooseKeepHeading: '१. सक्रिय ठेवण्यासाठी एक प्रकरण निवडा:',
    matchingRecordsCount: '{count} जुळणाऱ्या नोंदी:',
    approveArchiveStatement:
      '{keepRef} शी जोडलेले डुप्लिकेट मसुदे म्हणून {archiveRefs} संग्रहित करण्यास मी मान्यता देतो/देते. पुरावे आणि टाइमलाइन सुरक्षित राहतील आणि संग्रहित मसुदे सक्रिय डॅशबोर्ड बेरजेतून वगळले जातील.',
    noArchivableDraftsError:
      'या गटात संग्रहित करण्यासाठी पात्र असे कोणतेही अमान्य डुप्लिकेट मसुदे नाहीत.',
    allOtherProtectedNote:
      'या गटातील इतर सर्व नोंदींना आधीच मंजूर तक्रारी किंवा सक्रिय प्रगती असल्याने डुप्लिकेट पुनरावलोकनाद्वारे संग्रहित करता येत नाहीत.',
    archivedSuccessSingle:
      '{keepRef} सक्रिय ठेवून १ डुप्लिकेट मसुदा नोंद संग्रहित केली आहे. पुरावे आणि टाइमलाइन संग्रहित प्रकरणांमध्ये सुरक्षित आहेत.',
    archivedSuccessPlural:
      '{keepRef} सक्रिय ठेवून {count} डुप्लिकेट मसुदा नोंदी संग्रहित केल्या आहेत. पुरावे आणि टाइमलाइन संग्रहित प्रकरणांमध्ये सुरक्षित आहेत.',
    alreadyArchivedNote: 'ते डुप्लिकेट मसुदे आधीच {keepRef} अंतर्गत संग्रहित केले आहेत.',
    noEligibleToArchiveNote: 'संग्रहित करण्यासाठी कोणतेही पात्र डुप्लिकेट मसुदे नाहीत.',
    archiveGenericError: 'सध्या डुप्लिकेट मसुदे संग्रहित करता आले नाहीत.',
    duplicateOfPrefix: 'याची प्रत',
    viewArchive: 'संग्रह पहा',
    openTimeline: 'टाइमलाइन उघडा',
    legacyMismatchRefBadge: 'संभाव्य डुप्लिकेट · भिन्न संदर्भ',
    legacyMismatchRefNote:
      'या नोंदींमध्ये समान व्यापारी, श्रेणी आणि रक्कम आहे, परंतु वेगळे किंवा अपूर्ण संदर्भ दिसतात. एकच व्यवहार असल्याची खात्री करण्यापूर्वी दोन्ही तपासा.',
  },
  gu: {
    myWorkspace: 'મારું વર્કસ્પેસ',
    openWorkspace: 'વર્કસ્પેસ ખોલો',
    myProfile: 'મારી પ્રોફાઇલ',
    settings: 'સેટિંગ્સ',
    signOut: 'સાઇન આઉટ',
    signingOut: 'સાઇન આઉટ થઈ રહ્યું છે…',
    verifiedAccount: 'ચકાસાયેલ ખાતું',
    verificationRequired: 'ચકાસણી જરૂરી',
    demoAccount: 'ડેમો મોડ · નમૂના ડેટા',
    exitDemoSignIn: 'ડેમો બંધ કરો અને સાઇન ઇન કરો',
    accountMenuAria: 'ખાતા મેનૂ',
    restoringSession: 'તમારું સત્ર પુનઃસ્થાપિત થઈ રહ્યું છે…',
    quickActions: 'ઝડપી ક્રિયાઓ',
    helloUserTemplate: 'નમસ્તે, {name}.',
    helpPrompt: 'આજે અમે તમને કેવી રીતે મદદ કરી શકીએ?',
    editName: 'નામ સંપાદિત કરો',
    displayNameLabel: 'દર્શાવવાનું નામ',
    displayNamePlaceholder: 'તમારું નામ દાખલ કરો',
    saveName: 'નામ સાચવો',
    savingName: 'સાચવી રહ્યા છીએ…',
    cancelEdit: 'રદ કરો',
    nameUpdatedSuccess: 'તમારું પ્રોફાઇલ નામ અપડેટ થઈ ગયું છે.',
    nameRequiredError: 'કૃપા કરીને તમારું નામ દાખલ કરો.',
    nameLengthError: 'નામ ૨ થી ૮૦ અક્ષરોની વચ્ચે હોવું જોઈએ.',
    nameSaveError: 'અત્યારે તમારું નામ અપડેટ થઈ શક્યું નહીં. કૃપા કરીને ફરી પ્રયાસ કરો.',
    chooseKeepHeading: '૧. સક્રિય રાખવા માટે એક કેસ પસંદ કરો:',
    matchingRecordsCount: '{count} મેળ ખાતી નોંધો:',
    approveArchiveStatement:
      'હું {keepRef} સાથે જોડાયેલા ડુપ્લિકેટ ડ્રાફ્ટ તરીકે {archiveRefs} ને આર્કાઇવ કરવાની મંજૂરી આપું છું. પુરાવા અને ટાઇમલાઇન સુરક્ષિત રહેશે અને આર્કાઇવ કરેલા ડ્રાફ્ટ સક્રિય ડેશબોર્ડ કુલમાંથી બાકાત રહેશે.',
    noArchivableDraftsError:
      'આ જૂથમાં આર્કાઇવ કરવા યોગ્ય કોઈ અસ્વીકૃત ડુપ્લિકેટ ડ્રાફ્ટ નથી.',
    allOtherProtectedNote:
      'આ જૂથની અન્ય નોંધોમાં પહેલેથી મંજૂર ફરિયાદો અથવા સક્રિય પ્રગતિ હોવાથી ડુપ્લિકેટ સમીક્ષા દ્વારા આર્કાઇવ કરી શકાતી નથી.',
    archivedSuccessSingle:
      '{keepRef} સક્રિય રાખીને ૧ ડુપ્લિકેટ ડ્રાફ્ટ નોંધ આર્કાઇવ કરવામાં આવી. પુરાવા અને ટાઇમલાઇન આર્કાઇવ કરેલા કેસોમાં સુરક્ષિત છે.',
    archivedSuccessPlural:
      '{keepRef} સક્રિય રાખીને {count} ડુપ્લિકેટ ડ્રાફ્ટ નોંધો આર્કાઇવ કરવામાં આવી. પુરાવા અને ટાઇમલાઇન આર્કાઇવ કરેલા કેસોમાં સુરક્ષિત છે.',
    alreadyArchivedNote: 'તે ડુપ્લિકેટ ડ્રાફ્ટ પહેલેથી {keepRef} હેઠળ આર્કાઇવ થઈ ચૂક્યા છે.',
    noEligibleToArchiveNote: 'આર્કાઇવ કરવા માટે કોઈ યોગ્ય ડુપ્લિકેટ ડ્રાફ્ટ નથી.',
    archiveGenericError: 'અત્યારે ડુપ્લિકેટ ડ્રાફ્ટ આર્કાઇવ થઈ શક્યા નહીં.',
    duplicateOfPrefix: 'આની નકલ',
    viewArchive: 'આર્કાઇવ જુઓ',
    openTimeline: 'ટાઇમલાઇન ખોલો',
    legacyMismatchRefBadge: 'સંભવિત ડુપ્લિકેટ · અલગ સંદર્ભો',
    legacyMismatchRefNote:
      'આ નોંધોમાં સમાન વેપારી, શ્રેણી અને રકમ છે, પરંતુ અલગ અથવા આંશિક સંદર્ભ દેખાય છે. એક જ વ્યવહાર હોવાની પુષ્ટિ કરતા પહેલા બંને તપાસો.',
  },
  pa: {
    myWorkspace: 'ਮੇਰਾ ਵਰਕਸਪੇਸ',
    openWorkspace: 'ਵਰਕਸਪੇਸ ਖੋਲ੍ਹੋ',
    myProfile: 'ਮੇਰੀ ਪ੍ਰੋਫਾਈਲ',
    settings: 'ਸੈਟਿੰਗਾਂ',
    signOut: 'ਸਾਈਨ ਆਊਟ',
    signingOut: 'ਸਾਈਨ ਆਊਟ ਹੋ ਰਿਹਾ ਹੈ…',
    verifiedAccount: 'ਤਸਦੀਕਸ਼ੁਦਾ ਖਾਤਾ',
    verificationRequired: 'ਤਸਦੀਕ ਲੋੜੀਂਦੀ ਹੈ',
    demoAccount: 'ਡੈਮੋ ਮੋਡ · ਨਮੂਨਾ ਡੇਟਾ',
    exitDemoSignIn: 'ਡੈਮੋ ਛੱਡੋ ਅਤੇ ਸਾਈਨ ਇਨ ਕਰੋ',
    accountMenuAria: 'ਖਾਤਾ ਮੀਨੂ',
    restoringSession: 'ਤੁਹਾਡਾ ਸੈਸ਼ਨ ਬਹਾਲ ਕੀਤਾ ਜਾ ਰਿਹਾ ਹੈ…',
    quickActions: 'ਤੁਰੰਤ ਕਾਰਵਾਈਆਂ',
    helloUserTemplate: 'ਸਤ ਸ੍ਰੀ ਅਕਾਲ, {name}।',
    helpPrompt: 'ਅੱਜ ਅਸੀਂ ਤੁਹਾਡੀ ਕਿਵੇਂ ਮਦਦ ਕਰ ਸਕਦੇ ਹਾਂ?',
    editName: 'ਨਾਮ ਸੰਪਾਦਿਤ ਕਰੋ',
    displayNameLabel: 'ਦਿਖਾਉਣ ਵਾਲਾ ਨਾਮ',
    displayNamePlaceholder: 'ਆਪਣਾ ਨਾਮ ਦਰਜ ਕਰੋ',
    saveName: 'ਨਾਮ ਸੁਰੱਖਿਅਤ ਕਰੋ',
    savingName: 'ਸੁਰੱਖਿਅਤ ਹੋ ਰਿਹਾ ਹੈ…',
    cancelEdit: 'ਰੱਦ ਕਰੋ',
    nameUpdatedSuccess: 'ਤੁਹਾਡਾ ਪ੍ਰੋਫਾਈਲ ਨਾਮ ਅੱਪਡੇਟ ਹੋ ਗਿਆ ਹੈ।',
    nameRequiredError: 'ਕਿਰਪਾ કરીને ਆਪਣਾ ਨਾਮ ਦਰਜ ਕਰੋ।',
    nameLengthError: 'ਨਾਮ 2 ਤੋਂ 80 ਅੱਖਰਾਂ ਦੇ ਵਿਚਕਾਰ ਹੋਣਾ ਚਾਹੀਦਾ ਹੈ।',
    nameSaveError: 'ਇਸ ਵੇਲੇ ਤੁਹਾਡਾ ਨਾਮ ਅੱਪਡੇਟ ਨਹੀਂ ਹੋ ਸਕਿਆ। ਕਿਰਪਾ કરીને ਦੁਬਾਰਾ ਕੋਸ਼ਿਸ਼ ਕਰੋ।',
    chooseKeepHeading: '1. ਸਰਗਰਮ ਰੱਖਣ ਲਈ ਇੱਕ ਕੇਸ ਚੁਣੋ:',
    matchingRecordsCount: '{count} ਮਿਲਦੇ-ਜੁਲਦੇ ਰਿਕਾਰਡ:',
    approveArchiveStatement:
      'ਮੈਂ {keepRef} ਨਾਲ ਜੁੜੇ ਡੁਪਲੀਕੇਟ ਡਰਾਫਟ ਵਜੋਂ {archiveRefs} ਨੂੰ ਆਰਕਾਈਵ ਕਰਨ ਦੀ ਮਨਜ਼ੂਰੀ ਦਿੰਦਾ/ਦਿੰਦੀ ਹਾਂ। ਸਬੂਤ ਅਤੇ ਟਾਈਮਲਾਈਨ ਸੁਰੱਖਿਅਤ ਰਹਿਣਗੇ ਅਤੇ ਆਰਕਾਈਵ ਕੀਤੇ ਡਰਾਫਟ ਸਰਗਰਮ ਡੈਸ਼ਬੋਰਡ ਕੁੱਲ ਤੋਂ ਬਾਹਰ ਰਹਿਣਗੇ।',
    noArchivableDraftsError:
      'ਇਸ ਸਮੂਹ ਵਿੱਚ ਆਰਕਾਈਵ ਕਰਨ ਯੋਗ ਕੋਈ ਅਣ-ਮਨਜ਼ੂਰ ਡੁਪਲੀਕੇਟ ਡਰਾਫਟ ਨਹੀਂ ਹੈ।',
    allOtherProtectedNote:
      'ਇਸ ਸਮੂਹ ਦੇ ਹੋਰ ਰਿਕਾਰਡਾਂ ਵਿੱਚ ਪਹਿਲਾਂ ਹੀ ਮਨਜ਼ੂਰ ਸ਼ਿਕਾਇਤਾਂ ਜਾਂ ਸਰਗਰਮ ਪ੍ਰਗਤੀ ਹੈ ਅਤੇ ਡੁਪਲੀਕੇਟ ਸਮੀਖਿਆ ਰਾਹੀਂ ਆਰਕਾਈਵ ਨਹੀਂ ਕੀਤੇ ਜਾ ਸਕਦੇ।',
    archivedSuccessSingle:
      '{keepRef} ਨੂੰ ਸਰਗਰਮ ਰੱਖਦੇ ਹੋਏ 1 ਡੁਪਲੀਕੇਟ ਡਰਾਫਟ ਰਿਕਾਰਡ ਆਰਕਾਈਵ ਕੀਤਾ ਗਿਆ। ਸਬੂਤ ਅਤੇ ਟਾਈਮਲਾਈਨ ਆਰਕਾਈਵ ਕੀਤੇ ਕੇਸਾਂ ਵਿੱਚ ਸੁਰੱਖਿਅਤ ਹਨ।',
    archivedSuccessPlural:
      '{keepRef} ਨੂੰ ਸਰਗਰਮ ਰੱਖਦੇ ਹੋਏ {count} ਡੁਪਲੀਕੇਟ ਡਰਾਫਟ ਰਿਕਾਰਡ ਆਰਕਾਈਵ ਕੀਤੇ ਗਏ। ਸਬੂਤ ਅਤੇ ਟਾਈਮਲਾਈਨ ਆਰਕਾਈਵ ਕੀਤੇ ਕੇਸਾਂ ਵਿੱਚ ਸੁਰੱਖਿਅਤ ਹਨ।',
    alreadyArchivedNote: 'ਉਹ ਡੁਪਲੀਕੇਟ ਡਰਾਫਟ ਪਹਿਲਾਂ ਹੀ {keepRef} ਹੇਠ ਆਰਕਾਈਵ ਕੀਤੇ ਜਾ ਚੁੱਕੇ ਹਨ।',
    noEligibleToArchiveNote: 'ਆਰਕਾਈਵ ਕਰਨ ਲਈ ਕੋਈ ਯੋਗ ਡੁਪਲੀਕੇਟ ਡਰਾਫਟ ਨਹੀਂ ਹੈ।',
    archiveGenericError: 'ਇਸ ਵੇਲੇ ਡੁਪਲੀਕੇਟ ਡਰਾਫਟ ਆਰਕਾਈਵ ਨਹੀਂ ਕੀਤੇ ਜਾ ਸਕੇ।',
    duplicateOfPrefix: 'ਇਸ ਦੀ ਨਕਲ',
    viewArchive: 'ਆਰਕਾਈਵ ਦੇਖੋ',
    openTimeline: 'ਟਾਈਮਲਾਈਨ ਖੋਲ੍ਹੋ',
    legacyMismatchRefBadge: 'ਸੰਭਾਵੀ ਡੁਪਲੀਕੇਟ · ਵੱਖਰੇ ਹਵਾਲੇ',
    legacyMismatchRefNote:
      'ਇਨ੍ਹਾਂ ਰਿਕਾਰਡਾਂ ਵਿੱਚ ਇੱਕੋ ਵਪਾਰੀ, ਸ਼੍ਰੇਣੀ ਅਤੇ ਰਕਮ ਹੈ, ਪਰ ਵੱਖਰੇ ਜਾਂ ਅੰਸ਼ਕ ਹਵਾਲੇ ਦਿਖਾਈ ਦਿੰਦੇ ਹਨ। ਇੱਕੋ ਲੈਣ-ਦੇਣ ਦੀ ਪੁਸ਼ਟੀ ਕਰਨ ਤੋਂ ਪਹਿਲਾਂ ਦੋਵਾਂ ਦੀ ਜਾਂਚ ਕਰੋ।',
  },
  od: {
    myWorkspace: 'ମୋ ୱାର୍କସ୍ପେସ୍',
    openWorkspace: 'ୱାର୍କସ୍ପେସ୍ ଖୋଲନ୍ତୁ',
    myProfile: 'ମୋ ପ୍ରୋଫାଇଲ୍',
    settings: 'ସେଟିଂସ୍',
    signOut: 'ସାଇନ୍ ଆଉଟ୍',
    signingOut: 'ସାଇନ୍ ଆଉଟ୍ ହେଉଛି…',
    verifiedAccount: 'ଯାଞ୍ଚ ହୋଇଥିବା ଖାତା',
    verificationRequired: 'ଯାଞ୍ଚ ଆବଶ୍ୟକ',
    demoAccount: 'ଡେମୋ ମୋଡ୍ · ନମୁନା ତଥ୍ୟ',
    exitDemoSignIn: 'ଡେମୋରୁ ବାହାରି ସାଇନ୍ ଇନ୍ କରନ୍ତୁ',
    accountMenuAria: 'ଖାତା ମେନୁ',
    restoringSession: 'ଆପଣଙ୍କ ସେସନ୍ ପୁନଃସ୍ଥାପନ ହେଉଛି…',
    quickActions: 'ତ୍ୱରିତ କାର୍ଯ୍ୟ',
    helloUserTemplate: 'ନମସ୍କାର, {name}।',
    helpPrompt: 'ଆଜି ଆମେ ଆପଣଙ୍କୁ କିପରି ସାହାଯ୍ୟ କରିପାରିବୁ?',
    editName: 'ନାମ ସମ୍ପାଦନା କରନ୍ତୁ',
    displayNameLabel: 'ପ୍ରଦର୍ଶନ ନାମ',
    displayNamePlaceholder: 'ଆପଣଙ୍କ ନାମ ଲେଖନ୍ତୁ',
    saveName: 'ନାମ ସଂରକ୍ଷଣ କରନ୍ତୁ',
    savingName: 'ସଂରକ୍ଷଣ ହେଉଛି…',
    cancelEdit: 'ବାତିଲ୍ କରନ୍ତୁ',
    nameUpdatedSuccess: 'ଆପଣଙ୍କ ପ୍ରୋଫାଇଲ୍ ନାମ ଅପଡେଟ୍ ହୋଇଛି।',
    nameRequiredError: 'ଦୟାକରି ଆପଣଙ୍କ ନାମ ଲେଖନ୍ତୁ।',
    nameLengthError: 'ନାମ ୨ ରୁ ୮୦ ଅକ୍ଷର ମଧ୍ୟରେ ହେବା ଆବଶ୍ୟକ।',
    nameSaveError: 'ଏବେ ଆପଣଙ୍କ ନାମ ଅପଡେଟ୍ ହୋଇପାରିଲା ନାହିଁ। ଦୟାକରି ପୁଣି ଚେଷ୍ଟା କରନ୍ତୁ।',
    chooseKeepHeading: '୧. ସକ୍ରିୟ ରଖିବା ପାଇଁ ଗୋଟିଏ ମାମଲା ବାଛନ୍ତୁ:',
    matchingRecordsCount: '{count}ଟି ମିଳୁଥିବା ରେକର୍ଡ:',
    approveArchiveStatement:
      'ମୁଁ {keepRef} ସହିତ ଯୋଡ଼ାଯାଇଥିବା ନକଲି ଡ୍ରାଫ୍ଟ ଭାବେ {archiveRefs} କୁ ଆର୍କାଇଭ୍ କରିବାକୁ ଅନୁମୋଦନ କରୁଛି। ପ୍ରମାଣ ଏବଂ ଟାଇମଲାଇନ୍ ସୁରକ୍ଷିତ ରହିବ ଏବଂ ଆର୍କାଇଭ୍ ହୋଇଥିବା ଡ୍ରାଫ୍ଟ ସକ୍ରିୟ ଡ୍ୟାସବୋର୍ଡ ମୋଟରୁ ବାଦ ପଡ଼ିବ।',
    noArchivableDraftsError:
      'ଏହି ଗୋଷ୍ଠୀରେ ଆର୍କାଇଭ୍ କରିବା ଯୋଗ୍ୟ କୌଣସି ଅଣ-ଅନୁମୋଦିତ ନକଲି ଡ୍ରାଫ୍ଟ ନାହିଁ।',
    allOtherProtectedNote:
      'ଏହି ଗୋଷ୍ଠୀର ଅନ୍ୟ ରେକର୍ଡଗୁଡ଼ିକରେ ପୂର୍ବରୁ ଅନୁମୋଦିତ ଅଭିଯୋଗ କିମ୍ବା ସକ୍ରିୟ ଅଗ୍ରଗତି ଥିବାରୁ ନକଲି ସମୀକ୍ଷା ମାଧ୍ୟମରେ ଆର୍କାଇଭ୍ କରାଯାଇପାରିବ ନାହିଁ।',
    archivedSuccessSingle:
      '{keepRef} କୁ ସକ୍ରିୟ ରଖି ୧ଟି ନକଲି ଡ୍ରାଫ୍ଟ ରେକର୍ଡ ଆର୍କାଇଭ୍ କରାଗଲା। ପ୍ରମାଣ ଏବଂ ଟାଇମଲାଇନ୍ ଆର୍କାଇଭ୍ ମାମଲାରେ ସୁରକ୍ଷିତ ଅଛି।',
    archivedSuccessPlural:
      '{keepRef} କୁ ସକ୍ରିୟ ରଖି {count}ଟି ନକଲି ଡ୍ରାଫ୍ଟ ରେକର୍ଡ ଆର୍କାଇଭ୍ କରାଗଲା। ପ୍ରମାଣ ଏବଂ ଟାଇମଲାଇନ୍ ଆର୍କାଇଭ୍ ମାମଲାରେ ସୁରକ୍ଷିତ ଅଛି।',
    alreadyArchivedNote: 'ସେହି ନକଲି ଡ୍ରାଫ୍ଟଗୁଡ଼ିକ ପୂର୍ବରୁ {keepRef} ଅଧୀନରେ ଆର୍କାଇଭ୍ ହୋଇସାରିଛି।',
    noEligibleToArchiveNote: 'ଆର୍କାଇଭ୍ କରିବା ପାଇଁ କୌଣସି ଯୋଗ୍ୟ ନକଲି ଡ୍ରାଫ୍ଟ ନାହିଁ।',
    archiveGenericError: 'ଏବେ ନକଲି ଡ୍ରାଫ୍ଟଗୁଡ଼ିକୁ ଆର୍କାଇଭ୍ କରାଯାଇପାରିଲା ନାହିଁ।',
    duplicateOfPrefix: 'ଏହାର ନକଲି',
    viewArchive: 'ଆର୍କାଇଭ୍ ଦେଖନ୍ତୁ',
    openTimeline: 'ଟାଇମଲାଇନ୍ ଖୋଲନ୍ତୁ',
    legacyMismatchRefBadge: 'ସମ୍ଭାବ୍ୟ ନକଲି · ଭିନ୍ନ ରେଫରେନ୍ସ',
    legacyMismatchRefNote:
      'ଏହି ରେକର୍ଡଗୁଡ଼ିକରେ ସମାନ ବ୍ୟବସାୟୀ, ବର୍ଗ ଏବଂ ପରିମାଣ ଅଛି, କିନ୍ତୁ ଭିନ୍ନ କିମ୍ବା ଆଂଶିକ ରେଫରେନ୍ସ ଦେଖାଯାଉଛି। ସମାନ କାରବାର ନିଶ୍ଚିତ କରିବା ପୂର୍ବରୁ ଉଭୟ ଯାଞ୍ଚ କରନ୍ତୁ।',
  },
};

export function getAccountUiTranslations(language: AppLanguage): AccountUiTranslationSet {
  return ACCOUNT_UI_TRANSLATIONS[language] ?? ACCOUNT_UI_TRANSLATIONS.en;
}
