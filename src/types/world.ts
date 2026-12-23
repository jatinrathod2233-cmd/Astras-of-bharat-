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
  | 'MINISTER'
  | 'COMMANDER'
  | 'SPY'
  | 'SERVANT'
  | 'GROOM'
  | 'SOLDIER';

export type MountKind = 'NONE' | 'RATHA' | 'HORSE' | 'ELEPHANT';

export type PlayableHeroId = 'RAM' | 'HANUMAN' | 'LAKSHMAN' | 'BHARAT';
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
  showStoryIntro: boolean;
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
