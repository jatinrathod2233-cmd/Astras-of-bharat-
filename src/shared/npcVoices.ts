import type { NpcRole } from '../types/world';

export type NpcVoiceLineKind = 'greet' | 'talk' | 'play';

export interface NpcVoicePersona {
  role: NpcRole;
  speakerLabel: string;
  geminiVoice: string;
  style: string;
  fallbackPitch: number;
  fallbackRate: number;
  fallbackGender: 'female' | 'child' | 'male';
}

export interface NpcVoiceLine {
  id: string;
  role: NpcRole;
  kind: NpcVoiceLineKind;
  speakerLabel: string;
  hindiText: string;
}

export const NPC_VOICE_PERSONAS: Record<NpcRole, NpcVoicePersona> = {
  WOMAN: {
    role: 'WOMAN',
    speakerLabel: 'अयोध्या नारी',
    geminiVoice: 'Aoede',
    style:
      'Warm, graceful, respectful Indian village woman speaking natural everyday Hindi with serene warmth and gentle smile.',
    fallbackPitch: 1.14,
    fallbackRate: 0.94,
    fallbackGender: 'female',
  },
  CHILD: {
    role: 'CHILD',
    speakerLabel: 'ग्राम बालक',
    geminiVoice: 'Puck',
    style:
      'Joyful, playful, energetic young Indian child speaking cheerful Hindi while playing tag and laughing with friends.',
    fallbackPitch: 1.42,
    fallbackRate: 1.08,
    fallbackGender: 'child',
  },
  CITIZEN: {
    role: 'CITIZEN',
    speakerLabel: 'अयोध्यावासी',
    geminiVoice: 'Orus',
    style:
      'Friendly, humble, warm Indian townsman speaking clear natural Hindi with deep devotion to Ayodhya.',
    fallbackPitch: 0.95,
    fallbackRate: 0.95,
    fallbackGender: 'male',
  },
  MINISTER: {
    role: 'MINISTER',
    speakerLabel: 'महामंत्री',
    geminiVoice: 'Charon',
    style:
      'Wise, dignified royal Indian minister speaking refined respectful Hindi with calm courtly composure.',
    fallbackPitch: 0.85,
    fallbackRate: 0.90,
    fallbackGender: 'male',
  },
  COMMANDER: {
    role: 'COMMANDER',
    speakerLabel: 'सेनापति',
    geminiVoice: 'Fenrir',
    style:
      'Strong, heroic Indian army commander speaking crisp, loyal Hindi with martial pride and courage.',
    fallbackPitch: 0.80,
    fallbackRate: 0.96,
    fallbackGender: 'male',
  },
  SOLDIER: {
    role: 'SOLDIER',
    speakerLabel: 'राज सैनिक',
    geminiVoice: 'Zephyr',
    style:
      'Alert, disciplined royal palace guard speaking respectful and steady Hindi.',
    fallbackPitch: 0.90,
    fallbackRate: 1.0,
    fallbackGender: 'male',
  },
  SPY: {
    role: 'SPY',
    speakerLabel: 'गुप्तचर',
    geminiVoice: 'Charon',
    style:
      'Quiet, observant, discreet scout speaking calm low-voiced Hindi with cautious precision.',
    fallbackPitch: 0.84,
    fallbackRate: 0.97,
    fallbackGender: 'male',
  },
  SERVANT: {
    role: 'SERVANT',
    speakerLabel: 'राज सेवक',
    geminiVoice: 'Orus',
    style:
      'Polite, eager, gentle royal attendant speaking humble welcoming Hindi.',
    fallbackPitch: 1.02,
    fallbackRate: 0.95,
    fallbackGender: 'male',
  },
  GROOM: {
    role: 'GROOM',
    speakerLabel: 'अश्वपाल',
    geminiVoice: 'Zephyr',
    style:
      'Kind, steady royal stable keeper speaking warm earthy Hindi with pride in the horses and elephants.',
    fallbackPitch: 0.92,
    fallbackRate: 0.94,
    fallbackGender: 'male',
  },
};

export const NPC_VOICE_LINES: readonly NpcVoiceLine[] = [
  // Female villagers (Ayodhya village, courtyard & river ghats)
  {
    id: 'woman_greet_1',
    role: 'WOMAN',
    kind: 'greet',
    speakerLabel: 'अयोध्या नारी',
    hindiText: 'जय श्री राम! अयोध्या में आपका स्वागत है।',
  },
  {
    id: 'woman_greet_2',
    role: 'WOMAN',
    kind: 'greet',
    speakerLabel: 'अयोध्या नारी',
    hindiText: 'नमस्कार! सरयू तट आज कितना शांत और सुंदर है।',
  },
  {
    id: 'woman_talk_1',
    role: 'WOMAN',
    kind: 'talk',
    speakerLabel: 'अयोध्या नारी',
    hindiText: 'भगवान राम के राज्य में हर घर सुख और शांति से भरा है।',
  },
  {
    id: 'woman_talk_2',
    role: 'WOMAN',
    kind: 'talk',
    speakerLabel: 'अयोध्या नारी',
    hindiText: 'मैं पूजा के लिए सरयू से पवित्र जल और फूल ले जा रही हूँ।',
  },

  // Playing village kids (tag/chase + tree circle & jumping)
  {
    id: 'child_play_1',
    role: 'CHILD',
    kind: 'play',
    speakerLabel: 'ग्राम बालक',
    hindiText: 'हाहा! पकड़ो पकड़ो, मैं आगे निकल गया!',
  },
  {
    id: 'child_play_2',
    role: 'CHILD',
    kind: 'play',
    speakerLabel: 'ग्राम बालक',
    hindiText: 'चलो पेड़ के चारों ओर घूम कर खेलें! हीही!',
  },
  {
    id: 'child_greet_1',
    role: 'CHILD',
    kind: 'greet',
    speakerLabel: 'ग्राम बालक',
    hindiText: 'नमस्ते भैया! क्या आप भी हमारे साथ खेलेंगे?',
  },
  {
    id: 'child_talk_1',
    role: 'CHILD',
    kind: 'talk',
    speakerLabel: 'ग्राम बालक',
    hindiText: 'मैं बड़ा होकर आपके जैसा वीर योद्धा बनूँगा!',
  },

  // Ordinary townsfolk
  {
    id: 'citizen_greet_1',
    role: 'CITIZEN',
    kind: 'greet',
    speakerLabel: 'अयोध्यावासी',
    hindiText: 'जय सिया राम! आपका दिन मंगलमय हो।',
  },
  {
    id: 'citizen_talk_1',
    role: 'CITIZEN',
    kind: 'talk',
    speakerLabel: 'अयोध्यावासी',
    hindiText: 'आज बाज़ार और घाट पर बड़ी रौनक है।',
  },
  {
    id: 'citizen_talk_2',
    role: 'CITIZEN',
    kind: 'talk',
    speakerLabel: 'अयोध्यावासी',
    hindiText: 'सरयू का जल बहुत शीतल और पावन है।',
  },

  // Ministers
  {
    id: 'minister_greet_1',
    role: 'MINISTER',
    kind: 'greet',
    speakerLabel: 'महामंत्री',
    hindiText: 'प्रणाम! राजसभा आपके मार्गदर्शन की प्रतीक्षा कर रही है।',
  },
  {
    id: 'minister_talk_1',
    role: 'MINISTER',
    kind: 'talk',
    speakerLabel: 'महामंत्री',
    hindiText: 'अयोध्या की प्रजा सुरक्षित, सुखी और धर्मनिष्ठ है।',
  },

  // Commanders
  {
    id: 'commander_greet_1',
    role: 'COMMANDER',
    kind: 'greet',
    speakerLabel: 'सेनापति',
    hindiText: 'जय श्री राम! सेना आपकी आज्ञा के लिए सदैव तैयार है।',
  },
  {
    id: 'commander_talk_1',
    role: 'COMMANDER',
    kind: 'talk',
    speakerLabel: 'सेनापति',
    hindiText: 'हमारी सीमाएँ पूरी तरह सुरक्षित हैं। कोई शत्रु भीतर नहीं आ सकता।',
  },

  // Soldiers
  {
    id: 'soldier_greet_1',
    role: 'SOLDIER',
    kind: 'greet',
    speakerLabel: 'राज सैनिक',
    hindiText: 'प्रणाम स्वामी! नगर द्वार पर सब कुशल-मंगल है।',
  },
  {
    id: 'soldier_talk_1',
    role: 'SOLDIER',
    kind: 'talk',
    speakerLabel: 'राज सैनिक',
    hindiText: 'हम दिन-रात अयोध्या के आँगन और घाट की रक्षा करते हैं।',
  },

  // Spies
  {
    id: 'spy_greet_1',
    role: 'SPY',
    kind: 'greet',
    speakerLabel: 'गुप्तचर',
    hindiText: 'शांत रहिए... चारों दिशाओं पर हमारी पैनी नज़र है।',
  },
  {
    id: 'spy_talk_1',
    role: 'SPY',
    kind: 'talk',
    speakerLabel: 'गुप्तचर',
    hindiText: 'पूर्व की पहाड़ियों के पार राक्षसों की हलचल देखी गई है।',
  },

  // Servants
  {
    id: 'servant_greet_1',
    role: 'SERVANT',
    kind: 'greet',
    speakerLabel: 'राज सेवक',
    hindiText: 'स्वागत है! कहिए, मैं आपकी क्या सेवा करूँ?',
  },
  {
    id: 'servant_talk_1',
    role: 'SERVANT',
    kind: 'talk',
    speakerLabel: 'राज सेवक',
    hindiText: 'राजमहल के आँगन में दीप और पुष्प सजा दिए गए हैं।',
  },

  // Grooms
  {
    id: 'groom_greet_1',
    role: 'GROOM',
    kind: 'greet',
    speakerLabel: 'अश्वपाल',
    hindiText: 'प्रणाम! हमारे अश्व और हाथी सवारी के लिए बिल्कुल तैयार हैं।',
  },
  {
    id: 'groom_talk_1',
    role: 'GROOM',
    kind: 'talk',
    speakerLabel: 'अश्वपाल',
    hindiText: 'ये राजसी घोड़े पवन की गति से दौड़ते हैं।',
  },
];

const LINES_BY_ID = new Map<string, NpcVoiceLine>();
const LINES_BY_ROLE = new Map<NpcRole, NpcVoiceLine[]>();

for (const line of NPC_VOICE_LINES) {
  LINES_BY_ID.set(line.id, line);
  const bucket = LINES_BY_ROLE.get(line.role);
  if (bucket) {
    bucket.push(line);
  } else {
    LINES_BY_ROLE.set(line.role, [line]);
  }
}

export function getNpcVoiceLineById(id: string): NpcVoiceLine | undefined {
  return LINES_BY_ID.get(id);
}

export function pickNpcVoiceLine(
  role: NpcRole,
  kind: NpcVoiceLineKind,
  excludeLineId?: string | null
): NpcVoiceLine {
  const roleLines = LINES_BY_ROLE.get(role) ?? LINES_BY_ROLE.get('CITIZEN')!;
  const preferred = roleLines.filter((l) => l.kind === kind);
  const pool = preferred.length > 0 ? preferred : roleLines;
  const candidates =
    pool.length > 1 && excludeLineId
      ? pool.filter((l) => l.id !== excludeLineId)
      : pool;
  if (candidates.length === 0) return pool[0];
  return candidates[Math.floor(Math.random() * candidates.length)];
}
