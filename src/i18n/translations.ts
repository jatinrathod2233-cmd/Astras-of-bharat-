export type AppLanguage = 'en' | 'hi' | 'gu' | 'sa' | 'zh';

export interface LanguageOption {
  code: AppLanguage;
  nativeLabel: string;
  shortLabel: string;
  englishName: string;
}

export const LANGUAGE_OPTIONS: readonly LanguageOption[] = [
  { code: 'en', nativeLabel: 'English', shortLabel: 'EN', englishName: 'English' },
  { code: 'hi', nativeLabel: 'हिन्दी', shortLabel: 'हिं', englishName: 'Hindi' },
  { code: 'gu', nativeLabel: 'ગુજરાતી', shortLabel: 'ગુજ', englishName: 'Gujarati' },
  { code: 'sa', nativeLabel: 'संस्कृतम्', shortLabel: 'सं', englishName: 'Sanskrit' },
  { code: 'zh', nativeLabel: '中文', shortLabel: '中', englishName: 'Chinese' },
] as const;

export const LANGUAGE_STORAGE_KEY = 'astras_ui_language_v1';

export interface MissionText {
  title: string;
  summary: string;
  steps: string[];
}

export interface BookText {
  title: string;
  tagline: string;
}

export interface TranslationPack {
  start: string;
  loadingComplete: string;
  gamePaused: string;
  resume: string;
  restart: string;
  revive: string;
  settings: string;
  journal: string;
  language: string;
  graphicsQuality: string;
  showFps: string;
  on: string;
  off: string;
  books: string;
  booksTitle: string;
  booksSubtitle: string;
  weapons: string;
  close: string;
  active: string;
  playable: string;
  playableNow: string;
  ready: string;
  soon: string;
  queued: string;
  comingSoon: string;
  enterBook: string;
  selectBook: string;
  selectedForNext: string;
  chaptersAndMissions: string;
  missionSingular: string;
  missionPlural: string;
  switchHero: string;
  customizeControls: string;
  hotspotCoop: string;
  heroLabel: string;
  // Pathfinding & Arrival Instructions
  followArrows: string;
  destinationReached: string;
  actionsRequired: string;
  distanceMeters: string;
  trackMission: string;
  tracking: string;
  clearGuide: string;
  goToObjective: string;
  // Sundara Kanda & Siddhi
  siddhi: string;
  anima: string;
  normal: string;
  mahima: string;
  liftCaptives: string;
  toAyodhya: string;
  toDemonVillage: string;
  replay: string;
  safe: string;
  gates: string;
  boulders: string;
  mastered: string;
  carryingPrompt: string;
  pressEOrTap: string;
  deliverSteps: string[];
  masteryDoneHint: string;
  // Books & Missions
  bookTexts: Record<string, BookText>;
  missionTexts: Record<string, MissionText>;
  missionSlotReady: string;
  missionSlotDesc: string;
  // Misc HUD
  pickUp: string;
  equip: string;
  mainWeapon: string;
  moveControls: string;
  lockControls: string;
}

const EN: TranslationPack = {
  start: 'Start',
  loadingComplete: 'Loading 100% Successful',
  gamePaused: 'Game Paused',
  resume: 'Resume',
  restart: 'Restart',
  revive: 'Revive at Palace',
  settings: 'Settings',
  journal: 'Journal',
  language: 'Language',
  graphicsQuality: 'Graphics Quality',
  showFps: 'Show FPS & Tier HUD',
  on: 'On',
  off: 'Off',
  books: 'Books',
  booksTitle: 'Books of Ramayana (Kandas)',
  booksSubtitle: 'Select any mission to activate 3D pathfinding arrows & objective circle',
  weapons: 'Weapons',
  close: 'Close',
  active: 'Active',
  playable: 'Playable',
  playableNow: 'Playable Now',
  ready: 'Ready',
  soon: 'Soon',
  queued: 'Queued',
  comingSoon: 'Missions Coming Soon',
  enterBook: 'Enter',
  selectBook: 'Select',
  selectedForNext: 'Selected for Next Missions',
  chaptersAndMissions: 'Chapters & Missions',
  missionSingular: 'Mission',
  missionPlural: 'Missions',
  switchHero: 'Switch Hero',
  customizeControls: 'Customize Controls',
  hotspotCoop: 'Offline Hotspot Co-op (2–6)',
  heroLabel: 'Hero',
  followArrows: 'Follow the glowing arrows',
  destinationReached: 'Destination Reached',
  actionsRequired: 'Actions Required',
  distanceMeters: 'm',
  trackMission: 'Guide',
  tracking: 'Guided',
  clearGuide: 'Hide',
  goToObjective: 'Go',
  siddhi: 'Siddhi',
  anima: 'Anima',
  normal: 'Normal',
  mahima: 'Mahima',
  liftCaptives: 'Lift Captives',
  toAyodhya: 'To Ayodhya',
  toDemonVillage: 'To Demon Village',
  replay: 'Replay',
  safe: 'Safe',
  gates: 'Gates',
  boulders: 'Boulders',
  mastered: 'Mastered',
  carryingPrompt: 'Carrying captives — Follow green arrows to Ayodhya Sanctuary',
  pressEOrTap: 'Press E or Tap',
  deliverSteps: [
    'Step inside the glowing green Ayodhya Sanctuary circle.',
    'Carried villagers are automatically delivered to safety.',
    'Use "To Demon Village" to rescue the remaining captives.',
  ],
  masteryDoneHint: 'Full Anima (Z) & Mahima (M) Siddhi unlocked for free roam!',
  bookTexts: {
    BALA_KANDA: {
      title: 'Bala Kanda',
      tagline: 'Book of Youth · Ayodhya Kingdom, Divine Astras & Hanuman Sky Sanctuary',
    },
    AYODHYA_KANDA: {
      title: 'Ayodhya Kanda',
      tagline: 'Book of Ayodhya · Royal Court, Exile & Devotion of Bharat',
    },
    ARANYA_KANDA: {
      title: 'Aranya Kanda',
      tagline: 'Book of the Forest · Dandakaranya, Panchavati & Sages',
    },
    KISHKINDHA_KANDA: {
      title: 'Kishkindha Kanda',
      tagline: 'Book of Kishkindha · Vanara Alliance & Search for Mata Sita',
    },
    SUNDARA_KANDA: {
      title: 'Sundara Kanda',
      tagline: 'Book of Hanuman · Rescue 50 Captives & Master Anima / Mahima Siddhi',
    },
    YUDDHA_KANDA: {
      title: 'Yuddha Kanda',
      tagline: 'Book of War · Ram Setu & the Epic Battle of Lanka',
    },
    UTTARA_KANDA: {
      title: 'Uttara Kanda',
      tagline: 'Final Chapter · Ram Rajya & Eternal Legacy',
    },
    OTHER_BOOK: {
      title: 'Other Book of Ramayana',
      tagline: 'New Book Slot · Reserved for your upcoming custom missions',
    },
  },
  missionTexts: {
    mission_sabha: {
      title: 'Ascend the Royal Simhasana',
      summary: 'Enter the grand 7-story Rajya Sabha and ascend the throne to summon your council.',
      steps: [
        'Walk inside the objective circle in front of the golden Simhasana throne.',
        'Press E (or tap Interact) to sit on the throne and summon the ministers.',
      ],
    },
    mission_frontier: {
      title: 'Clear the Eastern Vanguard',
      summary: 'Head east along the 2.5 km Royal Highway beyond the Sarayu river.',
      steps: [
        'Line up your shot with the center reticle.',
        'Use your Bow (F) or Astras (X) to clear 4 vanguard guards.',
      ],
    },
    mission_outpost: {
      title: 'Clear the Obsidian Bastion',
      summary: 'Outplay the bastion defenders along the volcanic ridge to reopen the road.',
      steps: [
        'Keep moving and line up clean shots on the bastion defenders.',
        'Use melee, Bow (F), or Astras (X) to clear all 5 guards.',
      ],
    },
    mission_commander: {
      title: 'Restore Peace at the Outpost',
      summary: 'Challenge Commander Viradha and bring calm back to the eastern village.',
      steps: [
        'Meet Commander Viradha and his guards inside the village plaza.',
        'Use Astras (X) and Chakra (R) to complete all 6 encounters.',
      ],
    },
    sundara_rescue_50: {
      title: 'Rescue of the 50 Captives',
      summary: 'As Lord Hanuman, lift all 50 captive villagers and bring them back to Ayodhya.',
      steps: [
        'Stand near the glowing yellow villager group inside the objective circle.',
        'Press E (or tap "Lift Captives") to carry them safely.',
        'Follow the green arrows back to Ayodhya’s sanctuary ring.',
      ],
    },
    viradha_mukti: {
      title: 'Viradha Mukti',
      summary: 'Unlocks after 5/5 Astras. Rescue 50 Rishis and their wives from the invincible Viradha Rakshas in Tapovan.',
      steps: [
        'Unlock all 5 Divine Astras to summon the fleeing Rishi messenger in Ayodhya.',
        'Travel to Rishi Ashram (Tapovan) between Southern Himalayas and Demon Village.',
        'Fight Viradha using Dhakka, Gada & Gala Pakad until Lord Brahma reveals the burial secret.',
      ],
    },
    sundara_anima_gates: {
      title: 'Lanka Gate Infiltration (Anima Trial)',
      summary: 'Shrink with Anima Siddhi (Z) to slip smoothly under 3 low gates.',
      steps: [
        'Press Z (or tap "Anima") to shrink Lord Hanuman to 0.36× size.',
        'Walk beneath the glowing blue gate to clear it (3 total).',
      ],
    },
    sundara_mahima_boulders: {
      title: 'Titan of Lanka (Mahima Trial)',
      summary: 'Grow with Mahima Siddhi (M) to clear 3 giant Obsidian Boulders.',
      steps: [
        'Press M (or tap "Mahima") to grow Lord Hanuman to giant form.',
        'Walk into the orange-ringed boulder to push it aside (3 total).',
      ],
    },
  },
  missionSlotReady: 'Mission Slot Ready',
  missionSlotDesc:
    'This book is prepared and waiting for its missions. Share your mission list anytime and they will appear here with full pathfinding guidance.',
  pickUp: 'Pick Up',
  equip: 'Equip',
  mainWeapon: 'Main Weapon',
  moveControls: 'Move',
  lockControls: 'Lock',
};

const HI: TranslationPack = {
  start: 'शुरू करें',
  loadingComplete: 'लोडिंग 100% सफल',
  gamePaused: 'खेल रुका है',
  resume: 'जारी रखें',
  restart: 'पुनः प्रारंभ',
  revive: 'महल में पुनर्जीवित हों',
  settings: 'सेटिंग्स',
  journal: 'डायरी',
  language: 'भाषा',
  graphicsQuality: 'ग्राफिक्स गुणवत्ता',
  showFps: 'FPS और टियर दिखाएं',
  on: 'चालू',
  off: 'बंद',
  books: 'काण्ड',
  booksTitle: 'रामायण के काण्ड (पुस्तकें)',
  booksSubtitle: '3D दिशा तीर और लक्ष्य वृत्त सक्रिय करने हेतु कोई भी मिशन चुनें',
  weapons: 'शस्त्र',
  close: 'बंद करें',
  active: 'सक्रिय',
  playable: 'खेलने योग्य',
  playableNow: 'अभी खेलने योग्य',
  ready: 'तैयार',
  soon: 'शीघ्र',
  queued: 'चयनित',
  comingSoon: 'मिशन शीघ्र आ रहे हैं',
  enterBook: 'प्रवेश करें',
  selectBook: 'चुनें',
  selectedForNext: 'अगले मिशन के लिए चयनित',
  chaptersAndMissions: 'अध्याय और मिशन',
  missionSingular: 'मिशन',
  missionPlural: 'मिशन',
  switchHero: 'नायक बदलें',
  customizeControls: 'नियंत्रण सजाएं',
  hotspotCoop: 'ऑफ़लाइन हॉटस्पॉट सह-खेल (2–6)',
  heroLabel: 'नायक',
  followArrows: 'चमकते तीरों का पालन करें',
  destinationReached: 'लक्ष्य स्थान पर पहुँचे',
  actionsRequired: 'मिशन पूर्ण करने हेतु कार्य',
  distanceMeters: 'मी',
  trackMission: 'मार्गदर्शक',
  tracking: 'सक्रिय',
  clearGuide: 'छुपाएं',
  goToObjective: 'जाएं',
  siddhi: 'सिद्धि',
  anima: 'अणिमा',
  normal: 'सामान्य',
  mahima: 'महिमा',
  liftCaptives: 'बंदी उठाएं',
  toAyodhya: 'अयोध्या जाएं',
  toDemonVillage: 'राक्षस ग्राम जाएं',
  replay: 'फिर खेलें',
  safe: 'सुरक्षित',
  gates: 'द्वार',
  boulders: 'चट्टानें',
  mastered: 'सिद्ध',
  carryingPrompt: 'बंदी साथ हैं — हरे तीरों के साथ अयोध्या आश्रय वृत्त में जाएं',
  pressEOrTap: 'E दबाएं या टैप करें',
  deliverSteps: [
    'अयोध्या के चमकते हरे सुरक्षा वृत्त के अंदर कदम रखें।',
    'उठाए गए ग्रामवासी स्वतः सुरक्षित पहुँचा दिए जाएंगे।',
    'शेष बंदियों को बचाने हेतु "राक्षस ग्राम जाएं" दबाएं।',
  ],
  masteryDoneHint: 'मुक्त भ्रमण के लिए पूर्ण अणिमा (Z) व महिमा (M) सिद्धि अनलॉक!',
  bookTexts: {
    BALA_KANDA: {
      title: 'बालकाण्ड',
      tagline: 'अयोध्या राज्य, दिव्यास्त्र और हनुमान आकाश धाम',
    },
    AYODHYA_KANDA: {
      title: 'अयोध्याकाण्ड',
      tagline: 'राजसभा, वनवास और भरत की भक्ति',
    },
    ARANYA_KANDA: {
      title: 'अरण्यकाण्ड',
      tagline: 'दण्डकारण्य, पंचवटी और ऋषि-मुनि',
    },
    KISHKINDHA_KANDA: {
      title: 'किष्किन्धाकाण्ड',
      tagline: 'वानर मैत्री और माता सीता की खोज',
    },
    SUNDARA_KANDA: {
      title: 'सुन्दरकाण्ड',
      tagline: 'हनुमान जी द्वारा 50 बंदियों का उद्धार व अणिमा/महिमा सिद्धि',
    },
    YUDDHA_KANDA: {
      title: 'युद्धकाण्ड',
      tagline: 'राम सेतु और लंका का महायुद्ध',
    },
    UTTARA_KANDA: {
      title: 'उत्तरकाण्ड',
      tagline: 'राम राज्य और शाश्वत विरासत',
    },
    OTHER_BOOK: {
      title: 'रामायण का अन्य काण्ड',
      tagline: 'नया काण्ड स्थान · आपके आगामी मिशनों हेतु सुरक्षित',
    },
  },
  missionTexts: {
    mission_sabha: {
      title: 'राज सिंहासन पर आरोहण',
      summary: '7-मंजिला राजसभा में प्रवेश करें और मंत्रियों को बुलाने हेतु सिंहासन पर बैठें।',
      steps: [
        'स्वर्ण सिंहासन के सामने चमकते लक्ष्य वृत्त में जाएं।',
        'बैठने और सभा बुलाने के लिए E दबाएं (या टैप करें)।',
      ],
    },
    mission_frontier: {
      title: 'पूर्वी मार्ग सुरक्षित करें',
      summary: 'सरयू नदी पार 2.5 किमी राजमार्ग पर पूर्व की ओर जाकर मार्ग खुला करें।',
      steps: [
        'मध्य लक्ष्य चिह्न से आराम से निशाना साधें।',
        'धनुष (F) या अस्त्र (X) से 4 रक्षकों को हटाकर रास्ता साफ करें।',
      ],
    },
    mission_outpost: {
      title: 'ओब्सिडियन चौकी खाली करें',
      summary: 'ज्वालामुखी पहाड़ी के पास चौकी पार कर रास्ता पुनः खोलें।',
      steps: [
        'सजग रहें और चौकी के रक्षकों पर सही निशाना लगाएं।',
        'गदा, धनुष (F) या अस्त्रों (X) से 5 रक्षकों को हराएं।',
      ],
    },
    mission_commander: {
      title: 'पूर्वी ग्राम में शांति लौटाएं',
      summary: 'सेनापति विराध से मिलकर पूर्वी क्षेत्र में शांत व्यवस्था स्थापित करें।',
      steps: [
        'ग्राम के चौक में सेनापति विराध और उनके रक्षकों से मुकाबला करें।',
        'अस्त्र (X) व चक्र (R) से सभी 6 चुनौतियाँ पूर्ण करें।',
      ],
    },
    sundara_rescue_50: {
      title: '50 बंदियों का उद्धार',
      summary: 'हनुमान जी के रूप में सभी 50 ग्रामवासियों को उठाकर सुरक्षित अयोध्या लाएं।',
      steps: [
        'लक्ष्य वृत्त के अंदर चमकते पीले बंदी समूह के पास खड़े हों।',
        'उन्हें उठाने के लिए E दबाएं (या "बंदी उठाएं" टैप करें)।',
        'हरे तीरों का पालन कर अयोध्या के सुरक्षा वृत्त में पहुँचाएं।',
      ],
    },
    viradha_mukti: {
      title: 'विराध मुक्ति',
      summary: 'सभी 5 दिव्य अस्त्र प्राप्त होने पर अनलॉक। तपोवन में 50 ऋषियों व उनकी पत्नियों को विराध राक्षस से मुक्त कराएं।',
      steps: [
        '5/5 अस्त्र प्राप्त कर अयोध्या में भागे हुए ऋषि से बात करें।',
        'दक्षिणी हिमालय व राक्षस ग्राम के बीच ऋषि आश्रम (तपोवन) जाएं।',
        'धक्का, गदा व गला पकड़ से विराध से लड़ें और ब्रह्मदेव के उपदेश अनुसार उसे जीवित दफ़न करें।',
      ],
    },
    sundara_anima_gates: {
      title: 'लंका द्वार प्रवेश (अणिमा परीक्षा)',
      summary: 'अणिमा सिद्धि (Z) से सूक्ष्म रूप लेकर 3 निचले द्वारों से निकलें।',
      steps: [
        'सूक्ष्म रूप (0.36×) के लिए Z दबाएं या "अणिमा" चुनें।',
        'नीले चमकते द्वार के नीचे से गुज़रकर उसे पार करें (कुल 3)।',
      ],
    },
    sundara_mahima_boulders: {
      title: 'लंका का महाकाय वीर (महिमा परीक्षा)',
      summary: 'महिमा सिद्धि (M) से विशाल रूप लेकर 3 ओब्सिडियन चट्टानें तोड़ें।',
      steps: [
        'विशाल रूप लेने हेतु M दबाएं या "महिमा" चुनें।',
        'नारंगी वृत्त वाली चट्टान के भीतर जाकर उसे चूर-चूर करें (कुल 3)।',
      ],
    },
  },
  missionSlotReady: 'मिशन स्थान तैयार है',
  missionSlotDesc:
    'यह काण्ड आपके आगामी मिशनों के लिए तैयार है। मिशन जुड़ते ही मार्गदर्शक तीर स्वतः सक्रिय होंगे।',
  pickUp: 'उठाएं',
  equip: 'सज्ज करें',
  mainWeapon: 'मुख्य शस्त्र',
  moveControls: 'हिलाएं',
  lockControls: 'लॉक',
};

const GU: TranslationPack = {
  start: 'શરૂ કરો',
  loadingComplete: 'લોડિંગ 100% સફળ',
  gamePaused: 'રમત અટકાવેલ છે',
  resume: 'ચાલુ રાખો',
  restart: 'ફરી શરૂ કરો',
  revive: 'મહેલમાં પુનર્જીવિત થાઓ',
  settings: 'સેટિંગ્સ',
  journal: 'નોંધપોથી',
  language: 'ભાષા',
  graphicsQuality: 'ગ્રાફિક્સ ગુણવત્તા',
  showFps: 'FPS અને ટિયર બતાવો',
  on: 'ચાલુ',
  off: 'બંધ',
  books: 'કાંડ',
  booksTitle: 'રામાયણના કાંડ (પુસ્તકો)',
  booksSubtitle: '3D દિશા તીર અને લક્ષ્ય વર્તુળ ચાલુ કરવા કોઈપણ મિશન પસંદ કરો',
  weapons: 'શસ્ત્રો',
  close: 'બંધ કરો',
  active: 'સક્રિય',
  playable: 'રમવા યોગ્ય',
  playableNow: 'હમણાં રમવા યોગ્ય',
  ready: 'તૈયાર',
  soon: 'ટૂંકમાં',
  queued: 'પસંદ કરેલ',
  comingSoon: 'મિશન ટૂંક સમયમાં આવશે',
  enterBook: 'પ્રવેશ કરો',
  selectBook: 'પસંદ કરો',
  selectedForNext: 'આગળના મિશન માટે પસંદ કરેલ',
  chaptersAndMissions: 'અધ્યાયો અને મિશનો',
  missionSingular: 'મિશન',
  missionPlural: 'મિશનો',
  switchHero: 'નાયક બદલો',
  customizeControls: 'નિયંત્રણ ગોઠવો',
  hotspotCoop: 'ઓફલાઈન હોટસ્પોટ કો-ઓપ (2–6)',
  heroLabel: 'નાયક',
  followArrows: 'ચમકતા તીરોને અનુસરો',
  destinationReached: 'લક્ષ્ય સ્થળે પહોંચી ગયા',
  actionsRequired: 'મિશન પૂર્ણ કરવાનાં પગલાં',
  distanceMeters: 'મી',
  trackMission: 'માર્ગદર્શક',
  tracking: 'સક્રિય',
  clearGuide: 'છુપાવો',
  goToObjective: 'જાઓ',
  siddhi: 'સિદ્ધિ',
  anima: 'અણિમા',
  normal: 'સામાન્ય',
  mahima: 'મહિમા',
  liftCaptives: 'કેદીઓ ઉપાડો',
  toAyodhya: 'અયોધ્યા જાઓ',
  toDemonVillage: 'રાક્ષસ ગામ જાઓ',
  replay: 'ફરી રમો',
  safe: 'સુરક્ષિત',
  gates: 'દ્વાર',
  boulders: 'ખડકો',
  mastered: 'સિદ્ધ',
  carryingPrompt: 'કેદીઓ સાથે છે — લીલા તીરોને અનુસરી અયોધ્યા સુરક્ષા વર્તુળમાં જાઓ',
  pressEOrTap: 'E દબાવો અથવા ટેપ કરો',
  deliverSteps: [
    'અયોધ્યાના ચમકતા લીલા સુરક્ષા વર્તુળમાં પ્રવેશ કરો.',
    'ઉપાડેલા ગ્રામજનો આપોઆપ સુરક્ષિત પહોંચી જશે.',
    'બાકીના કેદીઓને બચાવવા "રાક્ષસ ગામ જાઓ" દબાવો.',
  ],
  masteryDoneHint: 'મુક્ત ભ્રમણ માટે પૂર્ણ અણિમા (Z) અને મહિમા (M) સિદ્ધિ અનલોક!',
  bookTexts: {
    BALA_KANDA: {
      title: 'બાલકાંડ',
      tagline: 'અયોધ્યા રાજ્ય, દિવ્યાસ્ત્રો અને હનુમાન આકાશ ધામ',
    },
    AYODHYA_KANDA: {
      title: 'અયોધ્યાકાંડ',
      tagline: 'રાજસભા, વનવાસ અને ભરતની ભક્તિ',
    },
    ARANYA_KANDA: {
      title: 'અરણ્યકાંડ',
      tagline: 'દંડકારણ્ય, પંચવટી અને ઋષિ-મુનિઓ',
    },
    KISHKINDHA_KANDA: {
      title: 'કિષ્કિંધાકાંડ',
      tagline: 'વાનર મૈત્રી અને માતા સીતાની શોધ',
    },
    SUNDARA_KANDA: {
      title: 'સુંદરકાંડ',
      tagline: 'હનુમાનજી દ્વારા 50 કેદીઓનો ઉદ્ધાર અને અણિમા/મહિમા સિદ્ધિ',
    },
    YUDDHA_KANDA: {
      title: 'યુદ્ધકાંડ',
      tagline: 'રામ સેતુ અને લંકાનું મહાયુદ્ધ',
    },
    UTTARA_KANDA: {
      title: 'ઉત્તરકાંડ',
      tagline: 'રામ રાજ્ય અને શાશ્વત વારસો',
    },
    OTHER_BOOK: {
      title: 'રામાયણનો અન્ય કાંડ',
      tagline: 'નવો કાંડ · તમારા આવનારા મિશનો માટે અનામત',
    },
  },
  missionTexts: {
    mission_sabha: {
      title: 'રાજ સિંહાસન પર આરોહણ',
      summary: '7-માળની રાજસભામાં પ્રવેશ કરો અને મંત્રીઓને બોલાવવા સિંહાસન પર બેસો.',
      steps: [
        'સુવર્ણ સિંહાસન સામે ચમકતા લક્ષ્ય વર્તુળમાં ચાલો.',
        'સિંહાસન પર બેસવા E દબાવો (અથવા ટેપ કરો).',
      ],
    },
    mission_frontier: {
      title: 'પૂર્વીય માર્ગ સુરક્ષિત કરો',
      summary: 'સરયૂ નદી પાર 2.5 કિમી રાજમાર્ગ પર પૂર્વમાં જઈ રસ્તો ખુલ્લો કરો.',
      steps: [
        'વચ્ચેના લક્ષ્ય ચિહ્નથી સરળતાથી નિશાન સાધો.',
        'ધનુષ (F) અથવા અસ્ત્ર (X) થી 4 રક્ષકોને પાર કરો.',
      ],
    },
    mission_outpost: {
      title: 'ઓબ્સિડિયન ચોકી ખુલ્લી કરો',
      summary: 'જ્વાળામુખી ટેકરી પાસે ચોકીના રક્ષકોને પાર કરી માર્ગ ખોલો.',
      steps: [
        'સતર્ક રહીને રક્ષકો પર સ્પષ્ટ નિશાન લગાવો.',
        'ગદા, ધનુષ (F) અથવા અસ્ત્રો (X) થી 5 રક્ષકોને હરાવો.',
      ],
    },
    mission_commander: {
      title: 'પૂર્વીય ગામમાં શાંતિ લાવો',
      summary: 'સેનાપતિ વિરાધને મળીને પૂર્વીય ગામમાં સુલેહ-શાંતિ સ્થાપો.',
      steps: [
        'ગામના ચોકમાં સેનાપતિ વિરાધ અને રક્ષકો સાથે મુકાબલો કરો.',
        'અસ્ત્ર (X) અને ચક્ર (R) થી તમામ 6 પડકારો પૂર્ણ કરો.',
      ],
    },
    sundara_rescue_50: {
      title: '50 કેદીઓનો ઉદ્ધાર',
      summary: 'હનુમાનજી રૂપે તમામ 50 ગ્રામજનોને ઉપાડીને સુરક્ષિત અયોધ્યા લાવો.',
      steps: [
        'લક્ષ્ય વર્તુળની અંદર ચમકતા પીળા કેદી સમૂહ પાસે ઊભા રહો.',
        'તેમને ઉપાડવા E દબાવો (અથવા "કેદીઓ ઉપાડો" ટેપ કરો).',
        'લીલા તીરોને અનુસરીને અયોધ્યાના સુરક્ષા વર્તુળમાં પહોંચાડો.',
      ],
    },
    viradha_mukti: {
      title: 'વિરાધ મુક્તિ',
      summary: 'બધા 5 દિવ્ય અસ્ત્ર મળ્યા પછી અનલૉક થાય. તપોવનમાં 50 ઋષિઓ અને તેમની પત્નીઓને વિરાધ રાક્ષસથી મુક્ત કરો.',
      steps: [
        '5/5 અસ્ત્ર મેળવી અયોધ્યામાં આવેલા ઋષિની વાત સાંભળો.',
        'દક્ષિણ હિમાલય અને રાક્ષસ ગામ વચ્ચેના ઋષિ આશ્રમ (તપોવન) જાઓ.',
        'ધક્કા, ગદા અને ગળું પકડથી લડો અને બ્રહ્મદેવના ઉપદેશ મુજબ વિરાધને જીવતો દાટી દો.',
      ],
    },
    sundara_anima_gates: {
      title: 'લંકા દ્વાર પ્રવેશ (અણિમા પરીક્ષા)',
      summary: 'અણિમા સિદ્ધિ (Z) થી સૂક્ષ્મ બની 3 નીચા દ્વાર પાર કરો.',
      steps: [
        'સૂક્ષ્મ રૂપ (0.36×) માટે Z દબાવો અથવા "અણિમા" પસંદ કરો.',
        'વાદળી ચમકતા દ્વાર નીચેથી પસાર થઈ તેને ભેદો (કુલ 3).',
      ],
    },
    sundara_mahima_boulders: {
      title: 'લંકાનો મહાકાય વીર (મહિમા પરીક્ષા)',
      summary: 'મહિમા સિદ્ધિ (M) થી વિશાળ બની 3 ઓબ્સિડિયન ખડકો તોડો.',
      steps: [
        'વિશાળ રૂપ લેવા M દબાવો અથવા "મહિમા" પસંદ કરો.',
        'નારંગી વર્તુળવાળા ખડક સાથે અથડાઈ તેને તોડી નાખો (કુલ 3).',
      ],
    },
  },
  missionSlotReady: 'મિશન સ્થાન તૈયાર છે',
  missionSlotDesc:
    'આ કાંડ તમારા આવનારા મિશનો માટે તૈયાર છે. મિશન ઉમેરતા જ માર્ગદર્શક તીર શરૂ થઈ જશે.',
  pickUp: 'ઉપાડો',
  equip: 'પસંદ કરો',
  mainWeapon: 'મુખ્ય શસ્ત્ર',
  moveControls: 'ખસેડો',
  lockControls: 'લોક',
};

const SA: TranslationPack = {
  start: 'प्रारम्भः',
  loadingComplete: 'स्थापनं १००% सफलम्',
  gamePaused: 'क्रीडा स्थगिता',
  resume: 'पुनः चालयतु',
  restart: 'पुनः आरम्भः',
  revive: 'प्रासादे पुनर्जीवनम्',
  settings: 'विन्यासाः',
  journal: 'अभिलिखितम्',
  language: 'भाषा',
  graphicsQuality: 'दृश्यगुणवत्ता',
  showFps: 'वेगः (FPS) दृश्यता',
  on: 'सक्रियम्',
  off: 'निष्क्रियम्',
  books: 'काण्डाः',
  booksTitle: 'रामायणस्य काण्डाः',
  booksSubtitle: 'त्रिविमीयमार्गदर्शकबाणान् लक्ष्यचक्रं च सक्रियीकर्तुं कार्यं चिनुत',
  weapons: 'आयुधानि',
  close: 'पिदधातु',
  active: 'सक्रियम्',
  playable: 'क्रीडनीयम्',
  playableNow: 'अधुना क्रीडनीयम्',
  ready: 'सज्जम्',
  soon: 'शीघ्रम्',
  queued: 'चयनितम्',
  comingSoon: 'कार्याणि शीघ्रम् आगच्छन्ति',
  enterBook: 'प्रविशतु',
  selectBook: 'चिनोतु',
  selectedForNext: 'आगामिकार्येभ्यः चयनितम्',
  chaptersAndMissions: 'अध्यायाः कार्याणि च',
  missionSingular: 'कार्यम्',
  missionPlural: 'कार्याणि',
  switchHero: 'नायकपरिवर्तनम्',
  customizeControls: 'नियन्त्रणविन्यासः',
  hotspotCoop: 'सहक्रीडा (२–६)',
  heroLabel: 'नायकः',
  followArrows: 'प्रदीप्तान् बाणान् अनुसरतु',
  destinationReached: 'लक्ष्यस्थानं प्राप्तम्',
  actionsRequired: 'करणीयानि कार्याणि',
  distanceMeters: 'मी',
  trackMission: 'मार्गदर्शकः',
  tracking: 'निर्देशितम्',
  clearGuide: 'गोपयतु',
  goToObjective: 'गच्छतु',
  siddhi: 'सिद्धिः',
  anima: 'अणिमा',
  normal: 'सामान्यम्',
  mahima: 'महिमा',
  liftCaptives: 'बन्दिनः उत्थापयतु',
  toAyodhya: 'अयोध्यां गच्छतु',
  toDemonVillage: 'राक्षसग्रामं गच्छतु',
  replay: 'पुनः क्रीडतु',
  safe: 'सुरक्षितम्',
  gates: 'द्वाराणि',
  boulders: 'शिलाः',
  mastered: 'सिद्धम्',
  carryingPrompt: 'बन्दिनः सह सन्ति — हरितबाणैः अयोध्यासुरक्षाचक्रं गच्छतु',
  pressEOrTap: 'E नुदतु अथवा स्पृशतु',
  deliverSteps: [
    'अयोध्यायाः हरितसुरक्षाचक्रस्य अन्तः प्रविशतु।',
    'उत्थापिताः ग्रामवासिनः स्वतः सुरक्षायां स्थास्यन्ति।',
    'अवशिष्टान् रक्षितुं "राक्षसग्रामं गच्छतु" नुदतु।',
  ],
  masteryDoneHint: 'स्वतन्त्रविहारार्थं पूर्ण अणिमा (Z) महिमा (M) सिद्धिः लब्धा!',
  bookTexts: {
    BALA_KANDA: {
      title: 'बालकाण्डम्',
      tagline: 'अयोध्याराज्यं दिव्यास्त्राणि हनुमद्धाम च',
    },
    AYODHYA_KANDA: {
      title: 'अयोध्याकाण्डम्',
      tagline: 'राजसभा वनवासः भरतभक्तिश्च',
    },
    ARANYA_KANDA: {
      title: 'अरण्यकाण्डम्',
      tagline: 'दण्डकारण्यं पञ्चवटी ऋषयश्च',
    },
    KISHKINDHA_KANDA: {
      title: 'किष्किन्धाकाण्डम्',
      tagline: 'वानरमैत्री सीतान्वेषणं च',
    },
    SUNDARA_KANDA: {
      title: 'सुन्दरकाण्डम्',
      tagline: 'हनुमता ५० बन्दिनां रक्षा अणिमा/महिमा सिद्धिप्राप्तिश्च',
    },
    YUDDHA_KANDA: {
      title: 'युद्धकाण्डम्',
      tagline: 'रामसेतुः लङ्कामहायुद्धं च',
    },
    UTTARA_KANDA: {
      title: 'उत्तरकाण्डम्',
      tagline: 'रामराज्यं शाश्वतकीर्तिश्च',
    },
    OTHER_BOOK: {
      title: 'अन्यत् रामायणकाण्डम्',
      tagline: 'नूतनकाण्डस्थानम् · आगामिकार्येभ्यः सुरक्षितम्',
    },
  },
  missionTexts: {
    mission_sabha: {
      title: 'राजसिंहासनारोहणम्',
      summary: 'सप्तभूमिकायां राजसभायां प्रविश्य सिंहासनम् आरोहतु।',
      steps: [
        'स्वर्णसिंहासनस्य पुरतः प्रदीप्ते लक्ष्यचक्रे तिष्ठतु।',
        'उपवेष्टुं मन्त्रिणः आह्वातुं च E नुदतु।',
      ],
    },
    mission_frontier: {
      title: 'पूर्वमार्गसंरक्षणम्',
      summary: 'सरयूतीरम् अतिक्रम्य पूर्वदिशि मार्गं सुगमं करोतु।',
      steps: [
        'मध्यलक्ष्यचिह्नेन स्थिरतया लक्ष्यीकरोतु।',
        'धनुषा (F) अस्त्रेण (X) वा ४ रक्षकान् अतिक्रामतु।',
      ],
    },
    mission_outpost: {
      title: 'शिलादुर्गमार्गविमोचनम्',
      summary: 'गिरिपार्श्वे स्थितान् रक्षकान् अतिक्रम्य मार्गम् उद्घाटयतु।',
      steps: [
        'सजगः भूत्वा रक्षकान् लक्ष्यीकरोतु।',
        'गदया धनुषा (F) अस्त्रैः (X) वा ५ रक्षकान् विजयतु।',
      ],
    },
    mission_commander: {
      title: 'पूर्वग्रामे शान्तिस्थापनम्',
      summary: 'सेनापतिं विराधम् उपगम्य ग्रामे सौहार्दं शान्तिं च स्थापयतु।',
      steps: [
        'ग्रामे सेनापतिना विराधेन सह स्पर्धां करोतु।',
        'अस्त्रेण (X) चक्रेण (R) वा सर्वाणि ६ कार्याणि साधयतु।',
      ],
    },
    sundara_rescue_50: {
      title: 'पञ्चाशत् बन्दिनां रक्षा',
      summary: 'हनुमद्रूपेण सर्वान् ५० ग्रामवासिनः उत्थाप्य अयोध्यां नयतु।',
      steps: [
        'लक्ष्यचक्रे स्थितानां पीतबन्दिनां समीपे तिष्ठतु।',
        'तान् उत्थापयितुं E नुदतु अथवा स्पृशतु।',
        'हरितबाणान् अनुसरन् अयोध्यासुरक्षाचक्रे प्रापयतु।',
      ],
    },
    viradha_mukti: {
      title: 'विराधमुक्तिः',
      summary: 'पञ्चास्त्रलाभात् अनन्तरं उद्घाटितम्। तपोवने ५० ऋषीन् पत्न्यश्च विराधात् मोचयतु।',
      steps: [
        'पञ्च अस्त्राणि प्राप्य अयोध्यायां आगतं ऋषिं शृणोतु।',
        'दक्षिणहिमालयराक्षसग्राममध्यस्थं ऋषिआश्रमं गच्छतु।',
        'धक्का-गदा-गलग्रहैः युध्यित्वा ब्रह्मणः वचनात् विराधं जीवितं निखनतु।',
      ],
    },
    sundara_anima_gates: {
      title: 'लङ्काद्वारप्रवेशः (अणिमापरीक्षा)',
      summary: 'अणिमासिद्ध्या (Z) सूक्ष्मरूपं धृत्वा त्रीणि द्वाराणि अतिक्रामतु।',
      steps: [
        'सूक्ष्मरूपाय (०.३६×) Z नुदतु अथवा "अणिमा" चिनोतु।',
        'नीलद्वारस्य अधः गत्वा प्रविशतु (त्रयः कुलम्)।',
      ],
    },
    sundara_mahima_boulders: {
      title: 'लङ्कामहाकायवीरः (महिमापरीक्षा)',
      summary: 'महिमासिद्ध्या (M) विशालरूपं धृत्वा तिस्रः शिलाः भिनत्तु।',
      steps: [
        'विशालरूपाय M नुदतु अथवा "महिमा" चिनोतु।',
        'नारङ्गचक्रयुक्तां शिलां प्रविश्य भिनत्तु (त्रयः कुलम्)।',
      ],
    },
  },
  missionSlotReady: 'कार्यस्थानं सज्जम्',
  missionSlotDesc:
    'एतत् काण्डं आगामिकार्येभ्यः सज्जम् अस्ति। यदा कार्याणि योजयिष्यन्ते तदा मार्गदर्शकाः सक्रियिष्यन्ते।',
  pickUp: 'गृह्णातु',
  equip: 'धारयतु',
  mainWeapon: 'मुख्यायुधम्',
  moveControls: 'चालयतु',
  lockControls: 'स्थिरम्',
};

const ZH: TranslationPack = {
  start: '开始',
  loadingComplete: '加载 100% 完成',
  gamePaused: '游戏暂停',
  resume: '继续游戏',
  restart: '重新开始',
  revive: '在宫殿复活',
  settings: '设置',
  journal: '日志',
  language: '语言',
  graphicsQuality: '画质设置',
  showFps: '显示 FPS 与档位',
  on: '开启',
  off: '关闭',
  books: '篇章',
  booksTitle: '罗摩衍那篇章 (Kandas)',
  booksSubtitle: '选择任意任务即可开启 3D 路径箭头与目标光环指引',
  weapons: '武器',
  close: '关闭',
  active: '当前',
  playable: '可游玩',
  playableNow: '现可游玩',
  ready: '就绪',
  soon: '敬请期待',
  queued: '已选定',
  comingSoon: '任务即将推出',
  enterBook: '进入',
  selectBook: '选择',
  selectedForNext: '已选为下一篇章',
  chaptersAndMissions: '章节与任务',
  missionSingular: '个任务',
  missionPlural: '个任务',
  switchHero: '切换英雄',
  customizeControls: '自定义按键',
  hotspotCoop: '离线热点联机 (2–6人)',
  heroLabel: '英雄',
  followArrows: '跟随发光箭头前进',
  destinationReached: '已抵达目的地',
  actionsRequired: '完成任务所需操作',
  distanceMeters: '米',
  trackMission: '导航',
  tracking: '导航中',
  clearGuide: '隐藏',
  goToObjective: '前往',
  siddhi: '神通',
  anima: '微缩',
  normal: '正常',
  mahima: '巨化',
  liftCaptives: '救起村民',
  toAyodhya: '前往阿逾陀',
  toDemonVillage: '前往恶魔村',
  replay: '重玩',
  safe: '已获救',
  gates: '城门',
  boulders: '巨石',
  mastered: '已精通',
  carryingPrompt: '已携同村民 — 跟随绿色箭头返回阿逾陀安全光环',
  pressEOrTap: '按 E 键或点击',
  deliverSteps: [
    '走入阿逾陀发光的绿色安全光环内。',
    '携带的村民将自动安全安置。',
    '点击“前往恶魔村”继续营救剩余村民。',
  ],
  masteryDoneHint: '已完全解锁微缩 (Z) 与巨化 (M) 神通，自由探索吧！',
  bookTexts: {
    BALA_KANDA: {
      title: '童年篇 (Bala Kanda)',
      tagline: '阿逾陀王国 · 神圣阿斯特拉与哈奴曼天空圣殿',
    },
    AYODHYA_KANDA: {
      title: '阿逾陀篇 (Ayodhya Kanda)',
      tagline: '宫廷朝议 · 流放与婆罗多的虔诚',
    },
    ARANYA_KANDA: {
      title: '森林篇 (Aranya Kanda)',
      tagline: '檀陀伽林 · 般遮筏提与诸位仙人',
    },
    KISHKINDHA_KANDA: {
      title: '猴国篇 (Kishkindha Kanda)',
      tagline: '猿族结盟 · 搜寻悉多女神',
    },
    SUNDARA_KANDA: {
      title: '美妙篇 (Sundara Kanda)',
      tagline: '哈奴曼营救50名村民并掌握微缩/巨化神通',
    },
    YUDDHA_KANDA: {
      title: '战斗篇 (Yuddha Kanda)',
      tagline: '罗摩桥 · 楞伽史诗决战',
    },
    UTTARA_KANDA: {
      title: '后篇 (Uttara Kanda)',
      tagline: '罗摩盛世与永恒传承',
    },
    OTHER_BOOK: {
      title: '罗摩衍那新篇章',
      tagline: '新篇章预留位 · 等待你的自定义任务',
    },
  },
  missionTexts: {
    mission_sabha: {
      title: '登上皇家狮座',
      summary: '进入七层宏伟议事殿，登上王座召集众大臣。',
      steps: [
        '走入金色狮座前方的发光目标光环。',
        '按 E 键（或点击交互）登上王座召集众臣。',
      ],
    },
    mission_frontier: {
      title: '畅通东部大道',
      summary: '沿 2.5 公里皇家大道向东越过萨拉育河，清理前哨守卫。',
      steps: [
        '用屏幕中央准星稳稳瞄准目标。',
        '发射弓箭 (F) 或使用武器 (X) 击败 4 名守卫。',
      ],
    },
    mission_outpost: {
      title: '开启黑曜石要塞通道',
      summary: '沿着火山山脊突破守卫，重新打通道路。',
      steps: [
        '保持移动并瞄准要塞守卫。',
        '使用近战、弓箭 (F) 或武器 (X) 通过全部 5 名守卫。',
      ],
    },
    mission_commander: {
      title: '恢复东部村庄安宁',
      summary: '迎战指挥官维拉达，让村庄恢复平静与明朗。',
      steps: [
        '在村庄广场与指挥官维拉达及其守卫交手。',
        '使用武器 (X) 与法轮 (R) 完成全部 6 项挑战。',
      ],
    },
    sundara_rescue_50: {
      title: '营救50名被俘村民',
      summary: '化身哈奴曼举起所有 50 名村民并安全带回阿逾陀。',
      steps: [
        '站到目标光环内发光的黄色村民群旁。',
        '按 E 键（或点击“救起村民”）将其举起。',
        '跟随绿色箭头返回阿逾陀安全光环交付。',
      ],
    },
    viradha_mukti: {
      title: '维拉达解脱（Viradha Mukti）',
      summary: '集齐全部 5 件神兵后解锁。在塔波万仙村营救 50 位仙人及其妻子。',
      steps: [
        '集齐 5 件神兵并在阿逾陀倾听逃来的仙人求助。',
        '前往南喜马拉雅与恶魔村之间的仙人村（塔波万）。',
        '用推击、金锤与锁喉对抗维拉达，并依梵天启示将其活埋。',
      ],
    },
    sundara_anima_gates: {
      title: '潜入楞伽低门（微缩试炼）',
      summary: '施展微缩神通 (Z) 钻过 3 座低矮防线门。',
      steps: [
        '按 Z 键（或点击“微缩”）将哈奴曼缩小至 0.36×。',
        '从蓝色发光闸门下方穿过完成渗透（共 3 座）。',
      ],
    },
    sundara_mahima_boulders: {
      title: '楞伽巨人（巨化试炼）',
      summary: '施展巨化神通 (M) 击碎 3 块巨大的黑曜石巨石。',
      steps: [
        '按 M 键（或点击“巨化”）化身巨人形态。',
        '撞向橙色光环环绕的黑曜石巨石将其击碎（共 3 块）。',
      ],
    },
  },
  missionSlotReady: '任务槽位已就绪',
  missionSlotDesc: '此篇章已准备就绪。随时添加任务后将自动配备完整路径指引。',
  pickUp: '拾取',
  equip: '装备',
  mainWeapon: '主武器',
  moveControls: '移动',
  lockControls: '锁定',
};

export const TRANSLATIONS: Record<AppLanguage, TranslationPack> = {
  en: EN,
  hi: HI,
  gu: GU,
  sa: SA,
  zh: ZH,
};

export function loadSavedLanguage(): AppLanguage {
  try {
    const raw = localStorage.getItem(LANGUAGE_STORAGE_KEY) as AppLanguage | null;
    if (raw && raw in TRANSLATIONS) {
      return raw;
    }
  } catch {
    // Ignore storage errors
  }
  return 'en';
}

export function saveLanguage(lang: AppLanguage): void {
  try {
    localStorage.setItem(LANGUAGE_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}
