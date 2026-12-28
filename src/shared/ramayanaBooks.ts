export type RamayanaBookId =
  | 'BALA_KANDA'
  | 'AYODHYA_KANDA'
  | 'ARANYA_KANDA'
  | 'KISHKINDHA_KANDA'
  | 'SUNDARA_KANDA'
  | 'YUDDHA_KANDA'
  | 'UTTARA_KANDA'
  | 'OTHER_BOOK';

export interface RamayanaBookMissionStub {
  id: string;
  title: string;
  summary: string;
  status: 'PLAYABLE' | 'PLANNED';
  requiresAllAstras?: boolean;
}

export interface RamayanaBookDef {
  id: RamayanaBookId;
  romanNumeral: string;
  sanskritName: string;
  englishTitle: string;
  tagline: string;
  accentHex: string;
  bgTintHex: string;
  playable: boolean;
  missions: RamayanaBookMissionStub[];
}

export const RAMAYANA_BOOKS: readonly RamayanaBookDef[] = [
  {
    id: 'BALA_KANDA',
    romanNumeral: 'I',
    sanskritName: 'बालकाण्ड',
    englishTitle: 'Bala Kanda',
    tagline: 'Book of Youth · Ayodhya Kingdom, Divine Astras & Hanuman Sky Sanctuary',
    accentHex: '#F6C343',
    bgTintHex: '#231C0F',
    playable: true,
    missions: [
      {
        id: 'mission_sabha',
        title: 'Ascend the Royal Simhasana',
        summary: 'Convene the ministers, commanders, and spies inside the 7-story Rajya Sabha.',
        status: 'PLAYABLE',
      },
      {
        id: 'mission_frontier',
        title: 'Clear the Eastern Vanguard',
        summary: 'Head east along the 2.5 km Royal Highway beyond the Sarayu river.',
        status: 'PLAYABLE',
      },
      {
        id: 'mission_outpost',
        title: 'Clear the Obsidian Bastion',
        summary: 'Outplay the bastion defenders along the volcanic ridge to reopen the road.',
        status: 'PLAYABLE',
      },
      {
        id: 'mission_commander',
        title: 'Restore Peace at the Outpost',
        summary: 'Challenge Commander Viradha and bring calm back to the eastern village.',
        status: 'PLAYABLE',
      },
    ],
  },
  {
    id: 'AYODHYA_KANDA',
    romanNumeral: 'II',
    sanskritName: 'अयोध्याकाण्ड',
    englishTitle: 'Ayodhya Kanda',
    tagline: 'Book of Ayodhya · Royal Court, Exile & Devotion of Bharat',
    accentHex: '#FB923C',
    bgTintHex: '#26170E',
    playable: false,
    missions: [],
  },
  {
    id: 'ARANYA_KANDA',
    romanNumeral: 'III',
    sanskritName: 'अरण्यकाण्ड',
    englishTitle: 'Aranya Kanda',
    tagline: 'Book of the Forest · Rishi Ashram, 50 Sages & Viradha Mukti',
    accentHex: '#34D399',
    bgTintHex: '#0F221A',
    playable: true,
    missions: [
      {
        id: 'viradha_mukti',
        title: 'Viradha Mukti',
        summary:
          'Unlocks after all 5 Divine Astras. Answer the fleeing Rishi at Ayodhya, reach the Rishi Village between the Himalayas & Demon Village, battle immortal Viradha with Dhakka, Gada & Gala Pakad, hear Lord Brahma reveal his secret in Hindi, and bury him alive!',
        status: 'PLAYABLE',
        requiresAllAstras: true,
      },
    ],
  },
  {
    id: 'KISHKINDHA_KANDA',
    romanNumeral: 'IV',
    sanskritName: 'किष्किन्धाकाण्ड',
    englishTitle: 'Kishkindha Kanda',
    tagline: 'Book of Kishkindha · Vanara Alliance & Search for Mata Sita',
    accentHex: '#A78BFA',
    bgTintHex: '#1B1429',
    playable: false,
    missions: [],
  },
  {
    id: 'SUNDARA_KANDA',
    romanNumeral: 'V',
    sanskritName: 'सुन्दरकाण्ड',
    englishTitle: 'Sundara Kanda',
    tagline: 'Book of Hanuman · Rescue 50 Captives & Master Anima / Mahima Siddhi',
    accentHex: '#F43F5E',
    bgTintHex: '#261018',
    playable: true,
    missions: [
      {
        id: 'sundara_rescue_50',
        title: 'Rescue of the 50 Captives',
        summary:
          'As Lord Hanuman, lift all 50 captive villagers from the Demon Village and carry them safely back to Ayodhya. Unlocks Anima Siddhi (25/50) & Mahima Lv.1 (50/50).',
        status: 'PLAYABLE',
      },
      {
        id: 'sundara_anima_gates',
        title: 'Lanka Gate Infiltration (Anima Trial)',
        summary:
          'Shrink with Anima Siddhi (Z) to slip under 3 low fortified barrier gates at the Demon Outpost. Unlocks Full Mahima Siddhi (2.4× Giant Form).',
        status: 'PLAYABLE',
      },
      {
        id: 'sundara_mahima_boulders',
        title: 'Titan of Lanka (Mahima Trial)',
        summary:
          'Grow with Mahima Siddhi (M) to clear 3 giant Obsidian Boulders blocking the path. Unlocks Master Siddhi & full 50-NPC carry capacity.',
        status: 'PLAYABLE',
      },
    ],
  },
  {
    id: 'YUDDHA_KANDA',
    romanNumeral: 'VI',
    sanskritName: 'युद्धकाण्ड',
    englishTitle: 'Yuddha Kanda',
    tagline: 'Book of War · Ram Setu & the Epic Battle of Lanka',
    accentHex: '#EF4444',
    bgTintHex: '#281111',
    playable: false,
    missions: [],
  },
  {
    id: 'UTTARA_KANDA',
    romanNumeral: 'VII',
    sanskritName: 'उत्तरकाण्ड',
    englishTitle: 'Uttara Kanda',
    tagline: 'Final Chapter · Ram Rajya & Eternal Legacy',
    accentHex: '#38BDF8',
    bgTintHex: '#0F1E2B',
    playable: false,
    missions: [],
  },
  {
    id: 'OTHER_BOOK',
    romanNumeral: '+',
    sanskritName: 'नया काण्ड',
    englishTitle: 'Other Book of Ramayana',
    tagline: 'New Book Slot · Reserved for your upcoming custom missions',
    accentHex: '#FBBF24',
    bgTintHex: '#241B0D',
    playable: false,
    missions: [],
  },
] as const;

export const RAMAYANA_BOOK_BY_ID: Record<RamayanaBookId, RamayanaBookDef> =
  RAMAYANA_BOOKS.reduce((acc, book) => {
    acc[book.id] = book;
    return acc;
  }, {} as Record<RamayanaBookId, RamayanaBookDef>);

export const SELECTED_BOOK_STORAGE_KEY = 'astras_selected_book_v1';

export function loadSelectedBookId(): RamayanaBookId {
  try {
    const raw = localStorage.getItem(SELECTED_BOOK_STORAGE_KEY) as RamayanaBookId | null;
    if (raw && raw in RAMAYANA_BOOK_BY_ID) {
      return raw;
    }
  } catch {
    // Ignore storage restrictions
  }
  return 'BALA_KANDA';
}

export function saveSelectedBookId(id: RamayanaBookId): void {
  try {
    localStorage.setItem(SELECTED_BOOK_STORAGE_KEY, id);
  } catch {
    // Ignore storage restrictions
  }
}
