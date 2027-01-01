export type PlayMode = 'TITLE' | 'PLAYING' | 'PAUSED' | 'DEFEATED' | 'VICTORY';

export type DistrictId =
  | 'ROYAL_PALACE'
  | 'SARAYU_GHAT'
  | 'BAZAAR_CHOWK'
  | 'PANCHAVATI_GROVE'
  | 'RAKSHASA_OUTPOST';

export interface MissionDef {
  id: string;
  title: string;
  giver: string;
  district: DistrictId;
  description: string;
  targetCount: number;
  waypoint: { x: number; z: number };
  rewardKarma: number;
}

export interface RadarBlip {
  id: string;
  kind: 'RATHA' | 'ENEMY' | 'COMMANDER' | 'WAYPOINT' | 'TEMPLE' | 'ASTRA_OBJECTIVE' | 'ALLY_PLAYER';
  x: number;
  z: number;
}

export type AstraId =
  | 'AGNEYASTRA'
  | 'VARUNASTRA'
  | 'VAYAVYASTRA'
  | 'NAGASTRA'
  | 'BRAHMASTRA';

export type BrahmaTrialStage = 0 | 1 | 2 | 3 | 4;

export interface AstraStatusEntry {
  id: AstraId;
  name: string;
  title: string;
  unlocked: boolean;
  story: string;
  hint: string;
}

export interface AstraUnlockPopup {
  id: AstraId;
  name: string;
  oneLineStory: string;
}

export interface EnemySummonWarning {
  active: boolean;
  bossName: string;
  remainingSec: number;
  totalSec: number;
  interrupted: boolean;
}

export interface AstraQuestHudState {
  astras: AstraStatusEntry[];
  unlockedCount: number;
  activeAstraId: AstraId | null;
  objectiveTitle: string;
  objectiveDetail: string;
  objectiveDistanceM: number;
  challengeSubProgress: string | null;
  challengeTimerSec: number | null;
  underwaterBreath: number | null; // 0..100 when diving for Varunastra
  brahmaTrialStage: BrahmaTrialStage; // 0 when not in trial, 1..4 inside trial
  allCompleted: boolean;
}

export interface AstraInventoryEntry {
  id: AstraId;
  collectedAt: number;
  sourceShrineLabel: string;
}

export interface NearbyAstraPickup {
  id: AstraId;
  name: string;
  sanskritTitle: string;
  cssAccent: string;
  sourceShrineLabel: string;
  distanceM: number;
  collected: boolean;
}

export interface AstraPickupToast {
  id: AstraId;
  name: string;
  cssAccent: string;
  sourceShrineLabel: string;
  collectedAt: number;
}

export type NpcRole =
  | 'CITIZEN'
  | 'WOMAN'
  | 'CHILD'
  | 'MINISTER'
  | 'COMMANDER'
  | 'SPY'
  | 'SERVANT'
  | 'GROOM'
  | 'SOLDIER';

export interface NpcDialogueCaption {
  speakerLabel: string;
  hindiText: string;
  role: NpcRole;
  expiresAtMs: number;
}

export type MountKind = 'NONE' | 'RATHA' | 'HORSE' | 'ELEPHANT';

export type PlayableHeroId = 'RAM' | 'HANUMAN' | 'LAKSHMAN' | 'BHARAT' | 'SUGRIVA';
export type CameraPerspective = 'FIRST_PERSON' | 'SECOND_PERSON';

export type QualityTier = 'EXTREME' | 'ULTRA' | 'HIGH' | 'MEDIUM' | 'LOW';
export type QualityMode = 'AUTO' | QualityTier;

export interface HardwareBenchmarkSummary {
  completed: boolean;
  cpuScore: number;
  gpuScore: number;
  ramScore: number;
  compositeScore: number;
  lockedTier: QualityTier;
  targetFps: number;
  recommendedResScale: number;
  gpuName: string;
  cores: number;
  memoryGb: number | null;
  durationMs: number;
}

export interface WorldHudSnapshot {
  activeHeroId: PlayableHeroId;
  cameraPerspective: CameraPerspective;
  isFlying: boolean;
  heroAbilityCooldown: number;
  heroAbilityMaxCooldown: number;
  hp: number;
  maxHp: number;
  prana: number;
  maxPrana: number;
  energy: number;
  maxEnergy: number;
  staminaBoostSec: number;
  cherryEatProgress: number; // 0..1 while eating a mountain cherry (2.0s)
  karma: number;
  wantedLevel: number; // 0 to 5 stars
  inChariot: boolean;
  nearChariot: boolean;
  mountKind: MountKind;
  nearMountLabel: string | null;
  nearMountFull?: boolean;
  mountedSeatIndex: 0 | 1 | null;
  mountedPartnerName: string | null;
  mountedOccupantCount: number;
  canSwitchSeat: boolean;
  nearThrone: boolean;
  onThrone: boolean;
  autoDriveActive: boolean;
  chariotSpeedKmh: number;
  stealthActive: boolean;
  stealthSpotted: boolean;
  chakraCooldown: number;
  chakraMaxCooldown: number;
  districtName: string;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  missionTitle: string;
  missionProgress: number;
  missionTarget: number;
  completedMissions: number;
  totalMissions: number;
  demonVillageDistanceM: number;
  ascensionActive: boolean;
  ascensionElapsed: number;
  courtSeatedCount: number;
  courtTotalCount: number;
  promptHint: string | null;
  blips: RadarBlip[];
  webglError: string | null;
  assetsReady: boolean;
  assetProgress: number;
  assetStage: string;
  qualityMode: QualityMode;
  qualityTier: QualityTier;
  fps: number;
  targetFps: number;
  resolutionScale: number;
  hardwareBenchmark: HardwareBenchmarkSummary | null;
  // Divine Astras Quest HUD fields
  selectedAstra: AstraId | null;
  astraEnergy: number;
  maxAstraEnergy: number;
  astraCooldowns: Record<AstraId, number>;
  brahmastraAimReady: boolean;
  brahmastraSummoning: boolean;
  brahmaFlashAlpha: number;
  brahmaFadeAlpha: number;
  astraQuest: AstraQuestHudState;
  astraUnlockPopup: AstraUnlockPopup | null;
  enemySummonWarning: EnemySummonWarning | null;
  npcCaption: NpcDialogueCaption | null;
  aimTarget: AimTargetHudState | null;
  trainingWeapons: TrainingWeaponHudState;
  hanumanSiddhi: HanumanSiddhiHudState;
  missionGuide: MissionGuideHudState | null;
  showStoryIntro: boolean;
  goldMudras?: number;
  bazaarInventory?: Record<string, number>;
  nearBazaarShopId?: 'JALEBI' | 'MITHAI' | 'FRUITS' | null;
  nearBazaarShopTitle?: string | null;
  nearbyTalkNpc?: { speakerLabel: string; role: NpcRole } | null;
  isSitting?: boolean;
  viradhaMukti?: ViradhaMuktiHudState;
  isUnarmed?: boolean;
  hanumanGadaState?: 'HAND' | 'FLYING_TO_PALACE' | 'AT_PALACE' | 'RETURNING';
}

export type ViradhaMuktiPhase =
  | 'LOCKED'
  | 'MESSENGER_AYODHYA'
  | 'GO_TO_VILLAGE'
  | 'CLEAR_GUARDS'
  | 'BOSS_FIGHT'
  | 'BRAHMA_APPEAR'
  | 'FINISHER_BURIAL'
  | 'COMPLETE';

export type ViradhaMoveKind = 'DHAKKA' | 'GADA' | 'NECK_GRAB';

export type ViradhaFinisherStage =
  | 'NONE'
  | 'SPLIT_EARTH'
  | 'GADA_KO'
  | 'LIFT_AND_THROW'
  | 'KICK_SEAL';

export interface ViradhaMuktiHudState {
  unlocked: boolean;
  astrasUnlockedCount: number;
  phase: ViradhaMuktiPhase;
  guardsDefeated: number;
  guardsTotal: number;
  viradhaHp: number;
  viradhaMaxHp: number;
  rishisCount: number;
  wivesCount: number;
  inRishiVillage: boolean;
  nearMessenger: boolean;
  nearViradha: boolean;
  bossActive: boolean;
  timeFrozen: boolean;
  activeMove: ViradhaMoveKind | null;
  finisherStage: ViradhaFinisherStage;
  moveCooldownSec: number;
  immunityNotice: string | null;
  brahmaSpeakerLabel: string | null;
  brahmaHindiLine: string | null;
  cinematicCaption: string | null;
  viradhaStunned?: boolean;
  impactFlashAlpha?: number;
  finisherProgress?: number;
  hitStopActive?: boolean;
}

export interface MissionGuideHudState {
  missionId: string;
  targetX: number;
  targetZ: number;
  distanceM: number;
  /** Relative bearing in degrees from camera forward (-180..180, 0 = straight ahead) */
  relativeAngleDeg: number;
  arrived: boolean;
  arrivalRadius: number;
  accentHex: string;
  isDeliverMode: boolean;
  /** Optional quick action inside the arrival instructions card */
  quickAction: 'NONE' | 'LIFT' | 'ANIMA' | 'MAHIMA' | 'INTERACT';
}

export type HanumanSizeMode = 'NORMAL' | 'ANIMA' | 'MAHIMA';

export interface HanumanSiddhiHudState {
  missionActive: boolean;
  missionStage: 1 | 2 | 3 | 4; // 1=50-NPC Rescue, 2=Anima Gates, 3=Mahima Boulders, 4=Mastery Complete
  missionTitle: string;
  missionHint: string;
  rescuedCount: number;
  totalCaptives: number;
  carryingCount: number;
  carryCap: number;
  nearCaptivesCount: number;
  gatesPassed: number;
  totalGates: number;
  bouldersSmashed: number;
  totalBoulders: number;
  animaUnlocked: boolean;
  mahimaUnlocked: boolean;
  mahimaLevel: 0 | 1 | 2; // 0=locked, 1=1.75x, 2=2.4x full
  masterUnlocked: boolean;
  sizeMode: HanumanSizeMode;
  currentScale: number;
  atDemonVillage: boolean;
}

export type TrainingWeaponId =
  | 'GADA'
  | 'BHALA'
  | 'KHADGA'
  | 'PARASHU'
  | 'TRISHUL'
  | 'TALWAR';

export interface TrainingWeaponHudState {
  ownedWeapons: TrainingWeaponId[];
  equippedWeapon: TrainingWeaponId | null; // null = hero's own main weapon in hand
  nearbyWeapon: {
    id: TrainingWeaponId;
    name: string;
    accentHex: string;
    damageMult: number;
    alreadyOwned: boolean;
  } | null;
}

export interface AimTargetHudState {
  locked: boolean;
  label: string;
  distanceM: number;
  screenX: number; // 0..100 viewport percent
  screenY: number; // 0..100 viewport percent
  hpPct: number;   // 0..100
}

export type DemonVariant =
  | 'BOAR_DEMON'
  | 'RABBIT_DEMON'
  | 'BRUTE_HUMAN'
  | 'SORCERER_HUMAN'
  | 'SHADOW_GHOST';

export interface InputState {
  moveX: number; // -1..1 (right joystick or A/D)
  moveY: number; // -1..1 (right joystick or W/S; +1 = forward)
  cameraDeltaX: number;
  cameraDeltaY: number;
  sprint: boolean;
  jumpPressed: boolean;
  fireHeld: boolean;
  astraPressed: boolean; // Sudarshan Chakra trigger
  shootAstraPressed: boolean; // Non-cancellable Divyastra bow shoot trigger
  selectedAstra: AstraId | null;
  interactPressed: boolean;
  switchSeatPressed: boolean;
  stealthTogglePressed: boolean;
  autoDriveTogglePressed: boolean;
  flyTogglePressed: boolean;
  heroSpecialPressed: boolean;
}
