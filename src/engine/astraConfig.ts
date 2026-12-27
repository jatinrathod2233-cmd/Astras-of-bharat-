import { AstraId } from '../types/world';

/**
 * ============================================================================
 *  DIVINE ASTRAS QUEST — CENTRAL TUNING & BALANCE CONFIGURATION
 * ============================================================================
 *  Adjust all Astra power values, cooldowns, energy costs, VFX scales,
 *  challenge coordinates, mantra settings, and Brahmastra trial difficulty here.
 */

/** Global difficulty multiplier for the 4-stage Brahmastra final trial (1.0 = intended hard challenge). */
export const BRAHMASTRA_TRIAL_DIFFICULTY = 1.0;

/** Shared Astra Energy Pool used whenever Lord Ram fires any unlocked Divyastra. */
export const ASTRA_MAX_ENERGY = 100;
export const ASTRA_ENERGY_REGEN_PER_SEC = 7.5;

/** Order shown in the Divyastra Radial Wheel & Collection Bar. */
export const ASTRA_ORDER: readonly AstraId[] = [
  'AGNEYASTRA',
  'VARUNASTRA',
  'VAYAVYASTRA',
  'NAGASTRA',
  'BRAHMASTRA',
] as const;

export interface AstraPowerConfig {
  id: AstraId;
  name: string;
  sanskritTitle: string;
  gujaratiLabel: string;
  /** Direct / initial impact damage */
  damage: number;
  /** Splash / AoE damage around impact */
  splashDamage: number;
  /** Damage over time per second (Fire burn or Naga venom) */
  dotDamagePerSec: number;
  /** Duration of burn / venom / bind / tornado effect (seconds) */
  effectDurationSec: number;
  /** Area-of-effect radius (meters) */
  radius: number;
  /** Arrow flight speed (meters / second) */
  projectileSpeed: number;
  /** Per-astra cooldown between uses (seconds) */
  cooldownSec: number;
  /** Astra Energy consumed per shot */
  energyCost: number;
  /** Radial knockback impulse (Varunastra / Brahmastra) */
  knockbackForce: number;
  /** Upward lift height (Vayavyastra tornado) */
  liftHeight: number;
  /** Split serpent count (Nagastra) */
  splitCount: number;
  /** Crater radius & depth (Brahmastra) */
  craterRadius: number;
  craterDepth: number;
  craterDurationSec: number;
  /** Heavy dark ash & smoke haze duration (Brahmastra) */
  ashHazeDurationSec: number;
  /** Screen camera shake impulse on detonation */
  cameraShake: number;
  /** Slow-motion scale & duration on Brahmastra lightning impact (HIGH/MEDIUM only) */
  slowMoFactor: number;
  slowMoDurationSec: number;
  /** Signature primary & secondary visual colors */
  primaryHex: number;
  secondaryHex: number;
  cssAccent: string;
  /** Journal & unlock popup story text */
  oneLineStory: string;
  journalStory: string;
  journalHint: string;
}

export const ASTRA_CONFIG: Record<AstraId, AstraPowerConfig> = {
  AGNEYASTRA: {
    id: 'AGNEYASTRA',
    name: 'Agneyastra',
    sanskritTitle: 'Astra of Sacred Fire',
    gujaratiLabel: 'આગ્નેયાસ્ત્ર',
    damage: 86,
    splashDamage: 74,
    dotDamagePerSec: 18,
    effectDurationSec: 4.0,
    radius: 8.2,
    projectileSpeed: 46,
    cooldownSec: 4.5,
    energyCost: 22,
    knockbackForce: 5,
    liftHeight: 0,
    splitCount: 1,
    craterRadius: 0,
    craterDepth: 0,
    craterDurationSec: 0,
    ashHazeDurationSec: 0,
    cameraShake: 0.35,
    slowMoFactor: 1,
    slowMoDurationSec: 0,
    primaryHex: 0xff6b1a,
    secondaryHex: 0xffc64b,
    cssAccent: '#FF7A1A',
    oneLineStory: 'Born of Agni Dev’s bright flame, lighting up the path with bold solar fire.',
    journalStory:
      'Forged in the sacred hearth of Agni, this blazing arrow bursts into a warm solar fireball that pushes back hostile forces.',
    journalHint:
      'Visit the ruined Fire Temple beside the eastern volcanoes. Light the four fire bowls in glowing rune order while sidestepping the sparks.',
  },
  VARUNASTRA: {
    id: 'VARUNASTRA',
    name: 'Varunastra',
    sanskritTitle: 'Astra of Endless Oceans',
    gujaratiLabel: 'વારુણાસ્ત્ર',
    damage: 54,
    splashDamage: 50,
    dotDamagePerSec: 0,
    effectDurationSec: 2.2,
    radius: 9.0,
    projectileSpeed: 44,
    cooldownSec: 5.0,
    energyCost: 22,
    knockbackForce: 18,
    liftHeight: 0,
    splitCount: 1,
    craterRadius: 0,
    craterDepth: 0,
    craterDurationSec: 0,
    ashHazeDurationSec: 0,
    cameraShake: 0.25,
    slowMoFactor: 1,
    slowMoDurationSec: 0,
    primaryHex: 0x22b8ff,
    secondaryHex: 0xb2f0ff,
    cssAccent: '#38BDF8',
    oneLineStory: 'Commands the fresh Sarayu tides, pushing rivals back and cooling wild flames.',
    journalStory:
      'Blessed by Varuna, Lord of Celestial Waters, this arrow sends out a clear ocean wave that moves opponents back and clears fire hazards.',
    journalHint:
      'Dive into the Sarayu River channel south of the northern bridge. Tap the three glowing pearl switches before surfacing to open the sunken shrine.',
  },
  VAYAVYASTRA: {
    id: 'VAYAVYASTRA',
    name: 'Vayavyastra',
    sanskritTitle: 'Astra of the Tempest',
    gujaratiLabel: 'વાયવ્યાસ્ત્ર',
    damage: 42,
    splashDamage: 24,
    dotDamagePerSec: 18,
    effectDurationSec: 3.4,
    radius: 9.5,
    projectileSpeed: 52,
    cooldownSec: 6.0,
    energyCost: 26,
    knockbackForce: 0,
    liftHeight: 4.8,
    splitCount: 1,
    craterRadius: 0,
    craterDepth: 0,
    craterDurationSec: 0,
    ashHazeDurationSec: 0,
    cameraShake: 0.28,
    slowMoFactor: 1,
    slowMoDurationSec: 0,
    primaryHex: 0x7bffb8,
    secondaryHex: 0xeafff4,
    cssAccent: '#6EE7B7',
    oneLineStory: 'Channels Vayu’s brisk gale to sweep nearby rivals up into a swirling breeze.',
    journalStory:
      'Invoking Vayu, Lord of the Winds, this arrow opens a bright whirlwind that pulls nearby rivals together and lifts them off their feet.',
    journalHint:
      'Climb the floating Wind Spire northwest of Panchavati using the glowing updraft pillars before the timer wraps up.',
  },
  NAGASTRA: {
    id: 'NAGASTRA',
    name: 'Nagastra',
    sanskritTitle: 'Astra of Coiled Serpents',
    gujaratiLabel: 'નાગાસ્ત્ર',
    damage: 38,
    splashDamage: 28,
    dotDamagePerSec: 14,
    effectDurationSec: 2.8,
    radius: 14.0,
    projectileSpeed: 42,
    cooldownSec: 6.5,
    energyCost: 28,
    knockbackForce: 0,
    liftHeight: 0,
    splitCount: 4,
    craterRadius: 0,
    craterDepth: 0,
    craterDurationSec: 0,
    ashHazeDurationSec: 0,
    cameraShake: 0.22,
    slowMoFactor: 1,
    slowMoDurationSec: 0,
    primaryHex: 0x35e86e,
    secondaryHex: 0xa6ff96,
    cssAccent: '#4ADE80',
    oneLineStory: 'Splits into swift emerald serpents that track and briefly hold rivals in place.',
    journalStory:
      'Shaped by the ancient serpent sages, this arrow divides mid-flight into glowing green serpents that seek out targets and slow them down.',
    journalHint:
      'Visit the Serpent Temple in southern Panchavati. Its stone gate opens after sunset—clear the guardian test inside.',
  },
  BRAHMASTRA: {
    id: 'BRAHMASTRA',
    name: 'Brahmastra',
    sanskritTitle: 'Supreme Celestial Lotus Weapon',
    gujaratiLabel: 'બ્રહ્માસ્ત્ર',
    damage: 320,
    splashDamage: 240,
    dotDamagePerSec: 0,
    effectDurationSec: 5.0,
    radius: 18.0,
    projectileSpeed: 64,
    cooldownSec: 28.0,
    energyCost: 65,
    knockbackForce: 28,
    liftHeight: 0,
    splitCount: 1,
    craterRadius: 2.8,
    craterDepth: 1.25,
    craterDurationSec: 5.2,
    ashHazeDurationSec: 4.5,
    cameraShake: 1.15,
    slowMoFactor: 0.35,
    slowMoDurationSec: 0.42,
    primaryHex: 0xffd27a,
    secondaryHex: 0xff5fa2,
    cssAccent: '#FBBF24',
    oneLineStory: 'The radiant lotus of Brahma, called through mantra and light to restore balance.',
    journalStory:
      'A famed celestial weapon summoned with steady focus and bright thunder. Its golden beam quickly settles even the toughest encounters.',
    journalHint: 'The crowning trial at Ayodhya’s central sanctum.',
  },
};

/** Exact world coordinates for the 5 Astra challenges (clear of existing roads/buildings). */
export const ASTRA_CHALLENGE_LOCATIONS = {
  AGNEYASTRA_TEMPLE: { x: 2562, z: 24 },
  VARUNASTRA_SHRINE: { x: 39.2, z: -28 }, // Deep 20-ft Sarayu River basin between the two bridges
  VAYAVYASTRA_SPIRE: { x: -94, z: -84 },
  NAGASTRA_TEMPLE: { x: -98, z: 50 },
  BRAHMASTRA_ALTAR: { x: 0, z: 22 }, // Mahadev Central Sanctuary Trial Sanctum
} as const;

/** Hindi Mantra + Distinct Warrior Voiceover Configuration for Brahmastra */
export const BRAHMASTRA_MANTRA_CONFIG = {
  mantraText:
    'ॐ ब्रह्मास्त्राय नमः। हे ब्रह्मा देव के दिव्य अस्त्र, प्रकट हो।',
  releaseText: 'ब्रह्मास्त्र! जागो, और अंधकार का नाश करो!',
  lang: 'hi-IN',
  pitch: 0.68, // Deep resonant sage-warrior Hindi tone
  rate: 0.82,
  releasePitch: 0.78, // Distinct thunderous warrior commander Hindi tone
  releaseRate: 0.96,
  volume: 1.0,
  /** Server-synthesized Hindi Gemini TTS WAV endpoints (with hi-IN SpeechSynthesis fallback). */
  summonAudioUrl: '/api/audio/brahmastra/summon',
  releaseAudioUrl: '/api/audio/brahmastra/release',
  /** Optional custom audio file override (leave empty to use server Hindi TTS + fallback). */
  customAudioUrl: '',
} as const;
