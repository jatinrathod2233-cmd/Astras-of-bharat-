import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import {
  attachAnimatedBullToGroup,
  preloadAnimatedBullGltf,
  type BullAnimState,
  type BullRigController,
} from './animatedBullGltf';
import type {
  PlayableHeroId,
  ViradhaFinisherStage,
  ViradhaMoveKind,
  ViradhaMuktiHudState,
  ViradhaMuktiPhase,
} from '../types/world';
import {
  groundHeightAt,
  RISHI_MESSENGER_AYODHYA_POS,
  RISHI_VILLAGE_CENTER_X,
  RISHI_VILLAGE_CENTER_Z,
} from './worldData';
import { soundEngine } from '../utils/audio';
import { getProceduralPbrBank } from './proceduralPbr';
import {
  attachBodybuilderMusculature,
  attachHuman206BoneSkeleton,
  buildBhisanRakshasaGada,
  getSharedMusclePbrMaps,
} from './humanSkeleton206';
import {
  getHeroRunFbxDuration,
  sampleHeroRunFbxPose,
  type RunForwardPoseSample,
} from './heroRunFbxRetarget';

const viradhaRunFbxScratch: RunForwardPoseSample = {
  hipOffsetY: 0,
  torsoRotX: 0,
  torsoRotY: 0,
  torsoRotZ: 0,
  headRotX: 0,
  headRotY: 0,
  leftArmX: 0,
  leftArmZ: 0,
  rightArmX: 0,
  rightArmZ: 0,
  leftElbowX: 0,
  rightElbowX: 0,
  leftLegX: 0,
  leftLegZ: 0,
  rightLegX: 0,
  rightLegZ: 0,
  leftKneeX: 0,
  rightKneeX: 0,
  leftAnkleX: 0,
  rightAnkleX: 0,
};

export const VIRADHA_ARENA_X = RISHI_VILLAGE_CENTER_X;
export const VIRADHA_ARENA_Z = RISHI_VILLAGE_CENTER_Z + 18;
export const VIRADHA_PIT_X = RISHI_VILLAGE_CENTER_X;
export const VIRADHA_PIT_Z = RISHI_VILLAGE_CENTER_Z + 27;

const RISHI_COUNT = 50;
const WIVES_COUNT = 50;
const GUARD_COUNT = 6;
const VIRADHA_MAX_HP = 1200;

export const HERO_HINDI_ADDRESS: Record<PlayableHeroId, string> = {
  RAM: 'हे श्री राम',
  HANUMAN: 'हे महाबली हनुमान',
  LAKSHMAN: 'हे वीर लक्ष्मण',
  BHARAT: 'हे धर्मवीर भरत',
  SUGRIVA: 'हे कपिराज सुग्रीव',
};

export const RISHI_CONVERSATION_LINES: readonly string[] = [
  'हे प्रभु, इस तपोवन में हम नित्य श्री राम की आराधना और यज्ञ करते हैं।',
  'वेदों का अध्ययन ही हमारे आश्रम का प्राण है।',
  'यहाँ की गाय, भैंस, बकरी और हिरण सब निर्भय विचरण करते हैं।',
  'जय श्री राम! आइए प्रभो, हमारे आश्रम में आपका स्वागत है।',
  'आहुति दीजिए — ॐ स्वाहा! धर्म और शांति सदा बनी रहे।',
  'देखिए, हमारे बालक नित्य गुरुकुल में धर्म-ग्रंथों का पाठ कर रहे हैं।',
  'विराध राक्षस को किसी अस्त्र या शस्त्र से नहीं मारा जा सकता!',
  'ब्रह्मदेव की कृपा से ही इस राक्षस से मुक्ति मिलेगी!',
];

export const AMBIENT_TAPOVAN_CHATTER: readonly string[] = [
  'ॐ भूर्भुवः स्वः, तत्सवितुर्वरेण्यम्।',
  'जय श्री राम! आज यज्ञ का वातावरण बहुत पावन है।',
  'गौमाता को हरी घास खिलाकर मन प्रसन्न हो जाता है।',
  'बच्चों, ध्यान से वेदों के श्लोक का उच्चारण करो।',
  'सीताराम सीताराम, भज मन सीताराम।',
];

export interface ViradhaCameraOverride {
  position: THREE.Vector3;
  lookAt: THREE.Vector3;
  fov?: number;
  roll?: number;
}

export interface ViradhaHeroPoseOverride {
  x: number;
  y: number;
  z: number;
  yaw: number;
  hipY: number;
  torsoX: number;
  torsoY: number;
  torsoZ: number;
  leftArmX: number;
  rightArmX: number;
  leftArmZ: number;
  rightArmZ: number;
  leftElbow: number;
  rightElbow: number;
  leftHip: number;
  rightHip: number;
  leftKnee: number;
  rightKnee: number;
  showGada: boolean;
}

export interface ViradhaUpdateCallbacks {
  onScreenShake: (amount: number) => void;
  onSpawnBurst: (x: number, y: number, z: number, color: 'FIRE' | 'GOLD' | 'WHITE', count: number) => void;
  onReward: (karma: number, goldMudras: number) => void;
  onNotice: (text: string) => void;
  onDamagePlayer: (dmg: number) => void;
}

interface HumanLimb {
  hip: THREE.Group;
  knee: THREE.Group;
}

interface ResidentAgent {
  group: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: HumanLimb;
  rightLeg: HumanLimb;
  head: THREE.Group;
  mouth: THREE.Mesh;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  waitTimer: number;
  walkSpeed: number;
  canWalk: boolean;
  isTalkingTimer: number;
  baseY: number;
  baseYaw: number;
  phase: number;
  isWife: boolean;
  isChild?: boolean;
  partnerIdx?: number;
}

interface AnimalLegRig {
  hip: THREE.Group;
  knee: THREE.Group;
}

interface AnimalAgent {
  kind: 'COW' | 'BUFFALO' | 'GOAT' | 'DEER' | 'RABBIT';
  root: THREE.Group;
  body: THREE.Group;
  legs: AnimalLegRig[];
  tail: THREE.Group | null;
  neck: THREE.Group;
  head: THREE.Group;
  x: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  speed: number;
  phase: number;
  waitTimer: number;
  voiceTimer: number;
  grazePhase: number;
  callTiltTimer: number;
  baseY: number;
  bullRig?: BullRigController;
  isGalloping?: boolean;
  idleClipTimer?: number;
  idleClipChoice?: BullAnimState;
}

interface ButterflyAgent {
  root: THREE.Group;
  leftWing: THREE.Object3D;
  rightWing: THREE.Object3D;
  cx: number;
  cy: number;
  cz: number;
  radius: number;
  speed: number;
  phase: number;
}

interface GuardAgent {
  id: number;
  root: THREE.Group;
  leftLeg: THREE.Object3D;
  rightLeg: THREE.Object3D;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  hpBarFill: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  yaw: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  phase: number;
  attackCooldown: number;
}

interface ViradhaBossRig {
  root: THREE.Group;
  modelPivot: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  club: THREE.Object3D;
  auraRing: THREE.Mesh;
  dizzyGroup: THREE.Group;
  deflectShield: THREE.Mesh;
  skinMat: THREE.MeshStandardMaterial;
  glbLoaded: boolean;
  stoneStageRoot: THREE.Group;
  stageWorldHeight: number;
  glbMaterials: Array<{
    mat: THREE.MeshStandardMaterial;
    baseEmissive: THREE.Color;
    baseEmissiveIntensity: number;
  }>;
}

interface BrahmaRig {
  root: THREE.Group;
  lotus: THREE.Group;
  body: THREE.Group;
  beam: THREE.Mesh;
  halo: THREE.Mesh;
}

interface DebrisPiece {
  mesh: THREE.Mesh;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  rz: number;
  life: number;
  maxLife: number;
  baseScale: number;
}

interface ShockwaveRing {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

interface DustCloud {
  mesh: THREE.Sprite;
  mat: THREE.SpriteMaterial;
  vx: number;
  vy: number;
  vz: number;
  life: number;
  maxLife: number;
  startScale: number;
  endScale: number;
}

const easeOutCubic = (t: number) => 1 - Math.pow(1 - Math.max(0, Math.min(1, t)), 3);
const easeInCubic = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u * u * u;
};
const easeInOutQuad = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  return u < 0.5 ? 2 * u * u : 1 - Math.pow(-2 * u + 2, 2) / 2;
};
const easeOutBack = (t: number) => {
  const u = Math.max(0, Math.min(1, t));
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + c1 * Math.pow(u - 1, 2);
};

function createSoftDustTexture(): THREE.CanvasTexture {
  const size = 64;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(size / 2, size / 2, 4, size / 2, size / 2, size / 2);
    grad.addColorStop(0, 'rgba(214, 188, 148, 0.95)');
    grad.addColorStop(0.45, 'rgba(156, 124, 86, 0.65)');
    grad.addColorStop(0.8, 'rgba(92, 68, 44, 0.2)');
    grad.addColorStop(1, 'rgba(60, 44, 28, 0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface RishiVillageViradhaSystem {
  group: THREE.Group;
  circleColliders: Array<{ x: number; z: number; r: number }>;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    activeHeroId: PlayableHeroId,
    astrasUnlockedCount: number,
    callbacks: ViradhaUpdateCallbacks
  ) => void;
  startMission: (astrasUnlockedCount: number) => boolean;
  acceptMessengerQuest: () => void;
  triggerBossMove: (move: ViradhaMoveKind, activeHeroId: PlayableHeroId, cb: ViradhaUpdateCallbacks) => boolean;
  continueAfterBrahma: () => void;
  tryWeaponOrAstraHitAt: (
    x: number,
    y: number,
    z: number,
    damage: number,
    isAstra: boolean,
    cb: ViradhaUpdateCallbacks
  ) => boolean;
  talkToNearestRishi: (playerX: number, playerZ: number) => string | null;
  getGuidanceTarget: (astrasUnlockedCount: number) => {
    missionId: string;
    x: number;
    z: number;
    arrivalRadius: number;
    colorHex: number;
    isDeliverMode: boolean;
    quickAction: 'NONE' | 'INTERACT';
  } | null;
  getCinematicCamera: (
    playerX: number,
    playerY: number,
    playerZ: number,
    elapsed: number
  ) => ViradhaCameraOverride | null;
  getHeroPoseOverride: (
    playerX: number,
    playerY: number,
    playerZ: number
  ) => ViradhaHeroPoseOverride | null;
  isTimeFrozen: () => boolean;
  isControlLocked: () => boolean;
  getPhase: () => ViradhaMuktiPhase;
  buildHudState: (
    playerX: number,
    playerZ: number,
    astrasUnlockedCount: number
  ) => ViradhaMuktiHudState;
  getTeleportPoint: (astrasUnlockedCount: number) => { x: number; z: number };
  loadCustomGuardsModel: (source: string | File) => Promise<number>;
}

function makeRng(seed: number): () => number {
  let s = Math.max(1, seed | 0);
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

// Shared low-overhead sculpted geometries reused across ALL 110 Tapovan humans, 28+ animals, guards & flowers (zero per-NPC BufferGeometry churn!)
const _sharedEyeWhiteGeo = new THREE.SphereGeometry(0.0195, 8, 6);
const _sharedIrisGeo = new THREE.CircleGeometry(0.0112, 10);
const _sharedPupilGeo = new THREE.CircleGeometry(0.0056, 8);
const _sharedCatchlightGeo = new THREE.CircleGeometry(0.0024, 6);
const _sharedNoseGeo = (() => {
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.0155, 0.006),
    new THREE.Vector2(0.0145, 0.018),
    new THREE.Vector2(0.0108, 0.036),
    new THREE.Vector2(0.0086, 0.052),
    new THREE.Vector2(0.0, 0.056),
  ];
  const g = new THREE.LatheGeometry(pts, 7);
  g.scale(0.95, 1.0, 0.72);
  g.rotateX(0.32);
  g.computeVertexNormals();
  return g;
})();
const _sharedMouthGeo = (() => {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.026, 0.0025, -0.007),
    new THREE.Vector3(-0.012, 0.004, 0.002),
    new THREE.Vector3(0.0, 0.002, 0.004),
    new THREE.Vector3(0.012, 0.004, 0.002),
    new THREE.Vector3(0.026, 0.0025, -0.007),
  ]);
  const g = new THREE.TubeGeometry(curve, 8, 0.0068, 5, false);
  g.scale(1.0, 0.85, 0.85);
  g.computeVertexNormals();
  return g;
})();
const _sharedBrowLeftGeo = new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.018, 0.044, 0.123),
    new THREE.Vector3(-0.042, 0.053, 0.121),
    new THREE.Vector3(-0.064, 0.046, 0.106),
  ]),
  7,
  0.0044,
  5,
  false
);
const _sharedBrowRightGeo = new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.018, 0.044, 0.123),
    new THREE.Vector3(0.042, 0.053, 0.121),
    new THREE.Vector3(0.064, 0.046, 0.106),
  ]),
  7,
  0.0044,
  5,
  false
);
const _sharedLashGeo = new THREE.TubeGeometry(
  new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.016, 0.0, 0.002),
    new THREE.Vector3(0.0, 0.012, 0.013),
    new THREE.Vector3(0.016, 0.0, 0.002),
  ]),
  7,
  0.0032,
  4,
  false
);
const _sharedEarGeo = new THREE.SphereGeometry(0.028, 6, 5);
const _sharedJointGeo = new THREE.SphereGeometry(1.0, 7, 5);
const _sharedUnitSphere8 = new THREE.SphereGeometry(1.0, 8, 7);
const _sharedUnitSphere10 = new THREE.SphereGeometry(1.0, 10, 8);
const _sharedUnitHairCap = new THREE.SphereGeometry(1.0, 9, 7, 0, Math.PI * 2, 0, Math.PI * 0.6);
const _sharedUnitCyl7 = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 7);
const _sharedUnitCyl8 = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 8);
const _sharedUnitCyl10 = new THREE.CylinderGeometry(1.0, 1.0, 1.0, 10);
const _sharedUnitTaperCyl = new THREE.CylinderGeometry(0.8, 1.0, 1.0, 8);
const _sharedUnitOpenSkirt = new THREE.CylinderGeometry(0.68, 1.0, 1.0, 10, 1, true);
const _sharedUnitBox = new THREE.BoxGeometry(1.0, 1.0, 1.0);
const _sharedUnitCone6 = new THREE.ConeGeometry(1.0, 1.0, 6);
const _sharedUnitTorus10 = new THREE.TorusGeometry(1.0, 0.14, 5, 10);
const _sharedUnitTorus12 = new THREE.TorusGeometry(1.0, 0.11, 5, 12);
const _sharedWingGeo = new THREE.PlaneGeometry(0.28, 0.22);

const _sharedEyeWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f1eb, roughness: 0.18, metalness: 0.0 });
let _sharedIrisMat: THREE.MeshStandardMaterial | null = null;
const _sharedPupilMat = new THREE.MeshStandardMaterial({ color: 0x050507, roughness: 0.08, metalness: 0.1 });
const _sharedCatchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
const _sharedDarkMat = new THREE.MeshStandardMaterial({ color: 0x161212, roughness: 0.68, metalness: 0.02 });
const _sharedBindiMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
const _sharedTilakMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.55 });
const _sharedMouthMat = new THREE.MeshStandardMaterial({ color: 0x8a453c, roughness: 0.48 });
const _sharedGajraMat = new THREE.MeshStandardMaterial({ color: 0xfef9c3, roughness: 0.72 });
const _sharedHoofMat = new THREE.MeshStandardMaterial({ color: 0x201a17, roughness: 0.58 });
const _sharedPinkMat = new THREE.MeshStandardMaterial({ color: 0xe6a8a2, roughness: 0.74 });

interface BuiltHumanRig {
  group: THREE.Group;
  body: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: HumanLimb;
  rightLeg: HumanLimb;
  head: THREE.Group;
  mouth: THREE.Mesh;
}

function buildHumanResident(
  isWife: boolean,
  isChild: boolean,
  skinMat: THREE.Material,
  robeMat: THREE.Material,
  hairMat: THREE.Material,
  goldMat: THREE.Material,
  bookMat?: THREE.Material
): BuiltHumanRig {
  const g = new THREE.Group();
  const s = isChild ? 0.6 : isWife ? 0.94 : 1.02;

  // Grounded anatomical leg metrics: thigh + shin + footSole === hipY -> soles rest flush at y = 0
  const thighLen = (isChild ? 0.25 : 0.41) * s;
  const shinLen = (isChild ? 0.23 : 0.37) * s;
  const footH = 0.055 * s;
  const hipY = thighLen + shinLen + footH;
  const hipHalfW = (isWife ? 0.088 : 0.098) * s;
  // Tucked shoulder sockets embedded inside the chest flanks so arms never detach
  const shoulderHalfW = (isWife ? 0.168 : 0.194) * s;

  // Pelvis / Waist Group (Legs are children of body so hip joints NEVER detach during walk bounce!)
  const body = new THREE.Group();
  body.position.y = hipY;
  g.add(body);

  const makeLeg = (side: -1 | 1): HumanLimb => {
    const hip = new THREE.Group();
    hip.rotation.order = 'YXZ';
    hip.position.set(side * hipHalfW, 0, 0);

    // Embedded rounded hip ball joint prevents pelvis gap during stride bob
    const hipBall = new THREE.Mesh(_sharedJointGeo, robeMat);
    hipBall.scale.setScalar(0.072 * s);
    hip.add(hipBall);

    const thigh = new THREE.Mesh(_sharedUnitTaperCyl, robeMat);
    thigh.scale.set(0.068 * s, thighLen, 0.068 * s);
    thigh.rotation.x = Math.PI; // wider end at top hip
    thigh.position.y = -thighLen * 0.5;
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -thighLen, 0);
    const kneeCap = new THREE.Mesh(_sharedJointGeo, skinMat);
    kneeCap.scale.setScalar(0.052 * s);
    knee.add(kneeCap);

    const shin = new THREE.Mesh(_sharedUnitTaperCyl, skinMat);
    shin.scale.set(0.049 * s, shinLen, 0.049 * s);
    shin.rotation.x = Math.PI;
    shin.position.y = -shinLen * 0.5;
    knee.add(shin);

    const ankleCap = new THREE.Mesh(_sharedJointGeo, skinMat);
    ankleCap.scale.setScalar(0.036 * s);
    ankleCap.position.y = -shinLen;
    knee.add(ankleCap);

    // Barefoot sole resting flush at y = 0
    const foot = new THREE.Mesh(_sharedUnitBox, skinMat);
    foot.scale.set(0.072 * s, footH, 0.185 * s);
    foot.position.set(0, -shinLen - footH * 0.5, 0.05 * s);
    knee.add(foot);

    if (isWife) {
      const payal = new THREE.Mesh(_sharedUnitTorus10, goldMat);
      payal.scale.setScalar(0.044 * s);
      payal.rotation.x = Math.PI / 2;
      payal.position.y = -shinLen + 0.025 * s;
      knee.add(payal);
    }

    hip.add(knee);
    body.add(hip);
    return { hip, knee };
  };

  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);

  // Rounded pelvis socket core sealing both hip balls seamlessly
  const pelvis = new THREE.Mesh(_sharedUnitCyl8, robeMat);
  pelvis.scale.set((isWife ? 0.165 : 0.172) * s, (isChild ? 0.17 : 0.28) * s, (isWife ? 0.13 : 0.132) * s);
  pelvis.position.y = (isChild ? -0.02 : -0.04) * s;
  body.add(pelvis);

  // Flared pleated saree drape for Rishi Patnis (kept above mid-calf with roomy cone so legs never poke through)
  if (isWife) {
    const skirt = new THREE.Mesh(_sharedUnitOpenSkirt, robeMat);
    skirt.scale.set(0.265 * s, 0.44 * s, 0.22 * s);
    skirt.position.y = -0.34 * s;
    body.add(skirt);
    const border = new THREE.Mesh(_sharedUnitTorus12, goldMat);
    border.rotation.x = Math.PI / 2;
    border.scale.set(0.258 * s, 0.215 * s, 0.1 * s);
    border.position.y = -0.555 * s;
    body.add(border);
  } else {
    const belt = new THREE.Mesh(_sharedUnitTorus12, isChild ? goldMat : robeMat);
    belt.rotation.x = Math.PI / 2;
    belt.scale.set(0.162 * s, 0.125 * s, 0.18 * s);
    belt.position.y = 0.06 * s;
    body.add(belt);
  }

  // Sculpted natural human torso (tapered waist -> chest ribcage)
  const lowerTorso = new THREE.Mesh(_sharedUnitTaperCyl, isWife ? robeMat : skinMat);
  lowerTorso.scale.set((isWife ? 0.145 : 0.168) * s, 0.26 * s, (isWife ? 0.11 : 0.125) * s);
  lowerTorso.position.y = 0.19 * s;
  body.add(lowerTorso);

  const chest = new THREE.Mesh(_sharedUnitTaperCyl, isWife ? robeMat : skinMat);
  chest.scale.set((isWife ? 0.175 : 0.205) * s, 0.3 * s, (isWife ? 0.125 : 0.145) * s);
  chest.rotation.x = Math.PI;
  chest.position.y = 0.43 * s;
  body.add(chest);

  // Snug diagonal Uttariya / Silk Pallu sash conforming closely to torso (replaces protruding torus)
  const sash = new THREE.Mesh(_sharedUnitBox, isWife ? goldMat : robeMat);
  sash.scale.set(0.085 * s, 0.44 * s, 0.032 * s);
  sash.position.set(0.01 * s, 0.38 * s, (isWife ? 0.124 : 0.138) * s);
  sash.rotation.z = 0.42;
  body.add(sash);
  const sashBack = new THREE.Mesh(_sharedUnitBox, isWife ? goldMat : robeMat);
  sashBack.scale.set(0.085 * s, 0.42 * s, 0.028 * s);
  sashBack.position.set(0.01 * s, 0.38 * s, -(isWife ? 0.12 : 0.132) * s);
  sashBack.rotation.z = -0.42;
  body.add(sashBack);

  // Collarbone Rudraksha / Golden Mala sitting flush on upper chest
  const mala = new THREE.Mesh(_sharedUnitTorus12, goldMat);
  mala.rotation.x = Math.PI * 0.44;
  mala.scale.set(0.112 * s, 0.095 * s, 0.11 * s);
  mala.position.set(0, 0.54 * s, 0.025 * s);
  body.add(mala);

  // Neck cylinder seated deeply inside upper chest + skull base
  const neck = new THREE.Mesh(_sharedUnitTaperCyl, skinMat);
  neck.scale.set(0.064 * s, 0.15 * s, 0.062 * s);
  neck.position.y = 0.62 * s;
  body.add(neck);

  // Sculpted expressive human head
  const head = new THREE.Group();
  head.position.y = 0.77 * s;
  const skull = new THREE.Mesh(_sharedUnitSphere10, skinMat);
  skull.scale.set(0.128 * s, 0.144 * s, 0.134 * s);
  head.add(skull);

  if (!_sharedIrisMat) {
    _sharedIrisMat = new THREE.MeshStandardMaterial({
      map: getProceduralPbrBank(2).irisMap,
      roughness: 0.16,
      metalness: 0.05,
    });
  }

  for (const sx of [-1, 1]) {
    const ear = new THREE.Mesh(_sharedEarGeo, skinMat);
    ear.scale.set(0.62 * s, 1.28 * s, 0.85 * s);
    ear.position.set(sx * 0.122 * s, 0.0, -0.01 * s);
    head.add(ear);

    const eyeGrp = new THREE.Group();
    eyeGrp.position.set(sx * 0.042 * s, 0.018 * s, 0.114 * s);
    eyeGrp.rotation.y = sx * 0.16;

    const eyeW = new THREE.Mesh(_sharedEyeWhiteGeo, _sharedEyeWhiteMat);
    eyeW.scale.set(1.0 * s, 0.84 * s, 0.72 * s);
    eyeGrp.add(eyeW);

    const iris = new THREE.Mesh(_sharedIrisGeo, _sharedIrisMat);
    iris.scale.setScalar(s);
    iris.position.set(0, 0, 0.0142 * s);
    eyeGrp.add(iris);

    const pupil = new THREE.Mesh(_sharedPupilGeo, _sharedPupilMat);
    pupil.scale.setScalar(s);
    pupil.position.set(0, 0, 0.0148 * s);
    eyeGrp.add(pupil);

    const catchL = new THREE.Mesh(_sharedCatchlightGeo, _sharedCatchlightMat);
    catchL.scale.setScalar(s);
    catchL.position.set(0.0036 * s, 0.0038 * s, 0.0154 * s);
    eyeGrp.add(catchL);

    const lash = new THREE.Mesh(_sharedLashGeo, _sharedDarkMat);
    lash.scale.setScalar(s);
    lash.position.set(0, 0.003 * s, 0.004 * s);
    eyeGrp.add(lash);

    head.add(eyeGrp);
  }
  const lBrow = new THREE.Mesh(_sharedBrowLeftGeo, hairMat);
  lBrow.scale.setScalar(s);
  head.add(lBrow);
  const rBrow = new THREE.Mesh(_sharedBrowRightGeo, hairMat);
  rBrow.scale.setScalar(s);
  head.add(rBrow);

  const nose = new THREE.Mesh(_sharedNoseGeo, skinMat);
  nose.scale.setScalar(s);
  nose.position.set(0, -0.028 * s, 0.132 * s);
  head.add(nose);

  const mouth = new THREE.Mesh(_sharedMouthGeo, _sharedMouthMat);
  mouth.scale.setScalar(s);
  mouth.position.set(0, -0.062 * s, 0.121 * s);
  head.add(mouth);

  if (isWife) {
    const hair = new THREE.Mesh(_sharedUnitHairCap, hairMat);
    hair.scale.set(0.136 * s, 0.15 * s, 0.142 * s);
    hair.position.set(0, 0.024 * s, -0.014 * s);
    head.add(hair);
    const bun = new THREE.Mesh(_sharedUnitSphere8, hairMat);
    bun.scale.setScalar(0.078 * s);
    bun.position.set(0, -0.015 * s, -0.142 * s);
    head.add(bun);
    const gajra = new THREE.Mesh(_sharedUnitTorus10, _sharedGajraMat);
    gajra.scale.setScalar(0.072 * s);
    gajra.position.set(0, -0.015 * s, -0.13 * s);
    head.add(gajra);
    const bindi = new THREE.Mesh(_sharedPupilGeo, _sharedBindiMat);
    bindi.scale.setScalar(s * 0.9);
    bindi.position.set(0, 0.052 * s, 0.126 * s);
    head.add(bindi);
  } else if (!isChild) {
    const hair = new THREE.Mesh(_sharedUnitHairCap, hairMat);
    hair.scale.set(0.136 * s, 0.148 * s, 0.14 * s);
    hair.position.set(0, 0.024 * s, -0.014 * s);
    head.add(hair);
    const jata = new THREE.Mesh(_sharedUnitSphere8, hairMat);
    jata.scale.set(0.072 * s, 0.088 * s, 0.072 * s);
    jata.position.set(0, 0.182 * s, -0.028 * s);
    head.add(jata);
    const beard = new THREE.Mesh(_sharedUnitCone6, hairMat);
    beard.scale.set(0.092 * s, 0.22 * s, 0.068 * s);
    beard.rotation.x = Math.PI + 0.1;
    beard.position.set(0, -0.14 * s, 0.086 * s);
    head.add(beard);
    const tilak = new THREE.Mesh(_sharedUnitBox, _sharedTilakMat);
    tilak.scale.set(0.014 * s, 0.036 * s, 0.008 * s);
    tilak.position.set(0, 0.058 * s, 0.126 * s);
    head.add(tilak);
  } else {
    const hair = new THREE.Mesh(_sharedUnitHairCap, hairMat);
    hair.scale.set(0.138 * s, 0.146 * s, 0.138 * s);
    hair.position.set(0, 0.024 * s, -0.01 * s);
    head.add(hair);
    const shikha = new THREE.Mesh(_sharedUnitCone6, hairMat);
    shikha.scale.set(0.026 * s, 0.11 * s, 0.026 * s);
    shikha.position.set(0, 0.158 * s, -0.06 * s);
    shikha.rotation.x = -0.5;
    head.add(shikha);
    const tilak = new THREE.Mesh(_sharedPupilGeo, _sharedTilakMat);
    tilak.scale.setScalar(s * 1.4);
    tilak.position.set(0, 0.052 * s, 0.128 * s);
    head.add(tilak);
  }
  body.add(head);

  // Articulated 2-segment Arms with deltoid shoulder sockets embedded cleanly inside chest flanks
  const makeArm = (side: -1 | 1): { arm: THREE.Group; elbow: THREE.Group } => {
    const arm = new THREE.Group();
    arm.position.set(side * shoulderHalfW, 0.525 * s, 0);

    const shoulderCap = new THREE.Mesh(_sharedJointGeo, isWife ? robeMat : skinMat);
    shoulderCap.scale.set(0.062 * s, 0.06 * s, 0.06 * s);
    arm.add(shoulderCap);

    const upperLen = 0.27 * s;
    const upper = new THREE.Mesh(_sharedUnitTaperCyl, isWife ? robeMat : skinMat);
    upper.scale.set(0.049 * s, upperLen, 0.049 * s);
    upper.rotation.x = Math.PI;
    upper.position.y = -upperLen * 0.5;
    arm.add(upper);

    const elbow = new THREE.Group();
    elbow.position.set(0, -upperLen, 0);
    const elbowBall = new THREE.Mesh(_sharedJointGeo, skinMat);
    elbowBall.scale.setScalar(0.039 * s);
    elbow.add(elbowBall);

    const foreLen = 0.24 * s;
    const fore = new THREE.Mesh(_sharedUnitTaperCyl, skinMat);
    fore.scale.set(0.039 * s, foreLen, 0.039 * s);
    fore.rotation.x = Math.PI;
    fore.position.y = -foreLen * 0.5;
    elbow.add(fore);

    if (isWife) {
      const bangle = new THREE.Mesh(_sharedUnitTorus10, goldMat);
      bangle.scale.setScalar(0.036 * s);
      bangle.rotation.x = Math.PI / 2;
      bangle.position.y = -foreLen + 0.035 * s;
      elbow.add(bangle);
    }

    const hand = new THREE.Mesh(_sharedJointGeo, skinMat);
    hand.scale.set(0.029 * s, 0.044 * s, 0.022 * s);
    hand.position.y = -foreLen - 0.024 * s;
    elbow.add(hand);

    arm.add(elbow);
    body.add(arm);
    return { arm, elbow };
  };

  const leftArmRig = makeArm(-1);
  const rightArmRig = makeArm(1);

  if (isChild && bookMat) {
    const book = new THREE.Mesh(_sharedUnitBox, bookMat);
    book.scale.set(0.32 * s, 0.036 * s, 0.22 * s);
    book.position.set(0, 0.16 * s, 0.28 * s);
    book.rotation.x = 0.3;
    body.add(book);
  }

  // Attach full 206-bone human skeleton atlas & 640-muscle anatomical manifest to every Tapovan NPC
  attachHuman206BoneSkeleton(g, isWife ? 'TAPOVAN_WIFE' : isChild ? 'TAPOVAN_CHILD' : 'TAPOVAN_RISHI', false);

  return {
    group: g,
    body,
    leftArm: leftArmRig.arm,
    rightArm: rightArmRig.arm,
    leftElbow: leftArmRig.elbow,
    rightElbow: rightArmRig.elbow,
    leftLeg,
    rightLeg,
    head,
    mouth,
  };
}

function buildQuadrupedAnimal(
  kind: AnimalAgent['kind'],
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  hornMat: THREE.Material
): {
  root: THREE.Group;
  body: THREE.Group;
  legs: AnimalLegRig[];
  tail: THREE.Group;
  neck: THREE.Group;
  head: THREE.Group;
} {
  const root = new THREE.Group();
  const isRabbit = kind === 'RABBIT';
  const isGoat = kind === 'GOAT';
  const isDeer = kind === 'DEER';
  const isBuffalo = kind === 'BUFFALO';

  const chestR = isRabbit ? 0.145 : isGoat ? 0.22 : isDeer ? 0.24 : isBuffalo ? 0.44 : 0.38;
  const bodyLen = isRabbit ? 0.34 : isGoat ? 0.72 : isDeer ? 0.94 : isBuffalo ? 1.48 : 1.32;
  const legUpperLen = isRabbit ? 0.115 : isGoat ? 0.28 : isDeer ? 0.44 : isBuffalo ? 0.4 : 0.42;
  const legLowerLen = isRabbit ? 0.095 : isGoat ? 0.26 : isDeer ? 0.42 : isBuffalo ? 0.36 : 0.39;
  const hoofH = isRabbit ? 0.035 : 0.055;
  const baseLegClearY = legUpperLen + legLowerLen + hoofH;
  // Embed shoulder/haunch socket pivots directly INSIDE the ribcage & rump so legs never detach!
  const socketEmbed = chestR * 0.28;
  const legTopY = baseLegClearY + socketEmbed;
  const hipHalfW = chestR * (isRabbit ? 0.56 : isDeer ? 0.58 : 0.6);
  const legZ = bodyLen * 0.34;

  // Body pivot centered at torso height
  const body = new THREE.Group();
  body.position.y = baseLegClearY + chestR * (isRabbit ? 0.48 : 0.66);
  root.add(body);

  // Sculpted organic barrel ribcage + waist + rump using shared unit geometries
  const ribcage = new THREE.Mesh(_sharedUnitSphere10, bodyMat);
  ribcage.scale.set(
    chestR * (isBuffalo ? 1.02 : isDeer ? 0.82 : 0.92),
    chestR * (isBuffalo ? 0.96 : 0.95),
    chestR * 1.24
  );
  ribcage.position.set(0, 0, bodyLen * 0.2);
  body.add(ribcage);

  const belly = new THREE.Mesh(_sharedUnitCyl10, bodyMat);
  belly.rotation.x = Math.PI / 2;
  belly.scale.set(chestR * (isDeer ? 0.8 : 0.9), bodyLen * 0.68, chestR * (isBuffalo ? 0.96 : 0.92));
  belly.position.set(0, -chestR * 0.04, 0);
  body.add(belly);

  const rump = new THREE.Mesh(_sharedUnitSphere10, bodyMat);
  const rumpR = chestR * (isRabbit ? 1.06 : 0.94);
  rump.scale.set(rumpR * (isDeer ? 0.84 : 0.95), rumpR * 0.96, rumpR * 1.12);
  rump.position.set(0, isRabbit ? 0.02 : 0.03, -bodyLen * 0.26);
  body.add(rump);

  // Species anatomical hallmarks
  if (kind === 'COW') {
    const hump = new THREE.Mesh(_sharedUnitSphere8, bodyMat);
    hump.scale.set(0.18, 0.26, 0.24);
    hump.position.set(0, chestR * 0.92, bodyLen * 0.24);
    body.add(hump);
    const dewlap = new THREE.Mesh(_sharedUnitSphere8, accentMat);
    dewlap.scale.set(0.05, 0.2, 0.17);
    dewlap.position.set(0, -chestR * 0.48, bodyLen * 0.36);
    body.add(dewlap);
    const udder = new THREE.Mesh(_sharedUnitSphere8, _sharedPinkMat);
    udder.scale.setScalar(0.13);
    udder.position.set(0, -chestR * 0.76, -bodyLen * 0.14);
    body.add(udder);
    const patch = new THREE.Mesh(_sharedUnitSphere8, accentMat);
    patch.scale.set(chestR * 0.56, chestR * 0.4, chestR * 0.64);
    patch.position.set(0.08, chestR * 0.24, -0.06);
    body.add(patch);
  } else if (kind === 'BUFFALO') {
    const withers = new THREE.Mesh(_sharedUnitSphere8, bodyMat);
    withers.scale.set(0.3, 0.24, 0.33);
    withers.position.set(0, chestR * 0.74, bodyLen * 0.24);
    body.add(withers);
  } else if (kind === 'DEER') {
    const chestPatch = new THREE.Mesh(_sharedUnitSphere8, accentMat);
    chestPatch.scale.set(chestR * 0.46, chestR * 0.64, chestR * 0.54);
    chestPatch.position.set(0, -chestR * 0.12, bodyLen * 0.34);
    body.add(chestPatch);
    const spotOffsets: Array<[number, number, number]> = [
      [-0.17, 0.12, 0.1],
      [0.17, 0.14, 0.05],
      [-0.18, 0.08, -0.14],
      [0.18, 0.1, -0.18],
      [-0.15, 0.18, -0.02],
      [0.15, 0.16, -0.12],
    ];
    for (const [sx, sy, sz] of spotOffsets) {
      const spot = new THREE.Mesh(_sharedJointGeo, accentMat);
      spot.scale.set(0.036, 0.03, 0.044);
      spot.position.set(sx, sy, sz);
      body.add(spot);
    }
  }

  // Articulated Neck Pivot embedded INSIDE chest with rounded base muscle socket (never detaches on graze!)
  const neck = new THREE.Group();
  neck.position.set(0, chestR * (isDeer ? 0.42 : isRabbit ? 0.28 : 0.22), bodyLen * (isRabbit ? 0.34 : 0.33));
  const neckLen = isRabbit ? 0.11 : isGoat ? 0.36 : isDeer ? 0.58 : isBuffalo ? 0.46 : 0.46;
  const neckRBot = isRabbit ? 0.105 : isGoat ? 0.142 : isDeer ? 0.14 : isBuffalo ? 0.29 : 0.245;

  const neckSocket = new THREE.Mesh(_sharedUnitSphere8, bodyMat);
  neckSocket.scale.setScalar(neckRBot * 0.98);
  neck.add(neckSocket);

  const neckTilt = isDeer ? 0.46 : isBuffalo ? 0.88 : isRabbit ? 0.5 : 0.68;
  const neckMesh = new THREE.Mesh(_sharedUnitTaperCyl, bodyMat);
  neckMesh.scale.set(neckRBot, neckLen, neckRBot * 0.92);
  neckMesh.position.set(
    0,
    Math.cos(neckTilt) * neckLen * 0.44,
    Math.sin(neckTilt) * neckLen * 0.44
  );
  neckMesh.rotation.x = neckTilt;
  neck.add(neckMesh);
  body.add(neck);

  // Articulated Head anchored directly at the top tip of the neck
  const head = new THREE.Group();
  head.position.set(
    0,
    Math.cos(neckTilt) * neckLen * 0.88,
    Math.sin(neckTilt) * neckLen * 0.88
  );
  const headR = isRabbit ? 0.105 : isGoat ? 0.145 : isDeer ? 0.14 : isBuffalo ? 0.24 : 0.21;
  const cranium = new THREE.Mesh(_sharedUnitSphere10, bodyMat);
  cranium.scale.set(headR * (isDeer ? 0.86 : 0.94), headR * 0.92, headR * 1.15);
  head.add(cranium);

  const snout = new THREE.Mesh(_sharedUnitTaperCyl, isBuffalo ? bodyMat : accentMat);
  snout.scale.set(headR * 0.64, headR * 1.18, headR * 0.58);
  snout.rotation.x = Math.PI * 0.5 + 0.18;
  snout.position.set(0, -headR * 0.24, headR * 1.02);
  head.add(snout);

  const noseTip = new THREE.Mesh(_sharedJointGeo, isRabbit ? _sharedPinkMat : _sharedDarkMat);
  noseTip.scale.set(headR * 0.32, headR * 0.22, headR * 0.22);
  noseTip.position.set(0, -headR * 0.28, headR * 1.56);
  head.add(noseTip);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(_sharedUnitSphere8, _sharedPupilMat);
    eye.scale.setScalar(headR * 0.16);
    eye.position.set(sx * headR * 0.72, headR * 0.16, headR * 0.52);
    head.add(eye);
  }

  if (isRabbit) {
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(_sharedUnitTaperCyl, bodyMat);
      ear.scale.set(0.025, 0.25, 0.04);
      ear.position.set(sx * 0.055, 0.18, -0.02);
      ear.rotation.set(-0.22, 0, sx * 0.14);
      head.add(ear);
      const inner = new THREE.Mesh(_sharedUnitTaperCyl, _sharedPinkMat);
      inner.scale.set(0.015, 0.2, 0.022);
      inner.position.set(sx * 0.055, 0.175, -0.005);
      inner.rotation.set(-0.22, 0, sx * 0.14);
      head.add(inner);
    }
  } else if (isDeer) {
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(_sharedUnitCone6, bodyMat);
      ear.scale.set(0.048, 0.17, 0.048);
      ear.position.set(sx * 0.125, 0.09, -0.05);
      ear.rotation.set(-0.25, 0, -sx * 0.85);
      head.add(ear);
      const stem = new THREE.Mesh(_sharedUnitTaperCyl, hornMat);
      stem.scale.set(0.019, 0.44, 0.019);
      stem.position.set(sx * 0.09, 0.24, -0.04);
      stem.rotation.set(-0.22, 0, -sx * 0.44);
      head.add(stem);
      const tine1 = new THREE.Mesh(_sharedUnitTaperCyl, hornMat);
      tine1.scale.set(0.013, 0.19, 0.013);
      tine1.position.set(sx * 0.16, 0.28, 0.04);
      tine1.rotation.set(0.42, 0, -sx * 0.25);
      head.add(tine1);
      const tine2 = new THREE.Mesh(_sharedUnitTaperCyl, hornMat);
      tine2.scale.set(0.011, 0.16, 0.011);
      tine2.position.set(sx * 0.2, 0.39, -0.06);
      tine2.rotation.set(-0.48, 0, -sx * 0.58);
      head.add(tine2);
    }
  } else {
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(_sharedJointGeo, bodyMat);
      ear.scale.set(headR * 0.56, headR * 0.16, headR * 0.26);
      ear.position.set(sx * headR * 0.96, headR * 0.08, -headR * 0.12);
      ear.rotation.z = sx * (isGoat ? -0.35 : -0.45);
      head.add(ear);

      const hLen = isBuffalo ? 0.52 : isGoat ? 0.26 : 0.34;
      const hR = isBuffalo ? 0.056 : isGoat ? 0.028 : 0.036;
      const horn = new THREE.Mesh(_sharedUnitCone6, hornMat);
      horn.scale.set(hR, hLen, hR);
      horn.position.set(sx * headR * 0.62, headR * 0.78, -headR * 0.22);
      horn.rotation.set(isBuffalo ? -0.78 : -0.42, 0, -sx * (isBuffalo ? 1.05 : 0.52));
      head.add(horn);
    }
    if (isGoat) {
      const beard = new THREE.Mesh(_sharedUnitCone6, accentMat);
      beard.scale.set(0.038, 0.15, 0.038);
      beard.rotation.x = Math.PI + 0.2;
      beard.position.set(0, -headR * 0.68, headR * 0.92);
      head.add(beard);
    }
  }
  neck.add(head);

  // Articulated 4-Leg Skeleton: Shoulder/Haunch socket INSIDE body -> upper thigh -> knee/hock -> cannon -> hoof at y = 0!
  const legs: AnimalLegRig[] = [];
  const legDefs: Array<[number, number, boolean]> = [
    [-hipHalfW, legZ, true],
    [hipHalfW, legZ, true],
    [-hipHalfW, -legZ, false],
    [hipHalfW, -legZ, false],
  ];
  const fullUpperLen = legUpperLen + socketEmbed;
  for (const [lx, lz, isFront] of legDefs) {
    const hip = new THREE.Group();
    hip.position.set(lx, legTopY, lz);

    const upperR = isRabbit ? 0.068 : isGoat ? 0.068 : isDeer ? 0.066 : isBuffalo ? 0.125 : 0.105;
    const lowerR = upperR * 0.66;

    // Embedded shoulder / thigh muscle ball sealing the leg cleanly into torso
    const socketBall = new THREE.Mesh(_sharedUnitSphere8, bodyMat);
    socketBall.scale.set(upperR * (isFront ? 1.15 : 1.38), upperR * 1.25, upperR * (isFront ? 1.15 : 1.32));
    hip.add(socketBall);

    const upper = new THREE.Mesh(_sharedUnitTaperCyl, bodyMat);
    upper.scale.set(upperR * (isFront ? 0.96 : 1.14), fullUpperLen, upperR * (isFront ? 0.96 : 1.14));
    upper.rotation.x = Math.PI;
    upper.position.y = -fullUpperLen * 0.5;
    hip.add(upper);

    const knee = new THREE.Group();
    knee.position.set(0, -fullUpperLen, 0);
    const kneeJoint = new THREE.Mesh(_sharedJointGeo, bodyMat);
    kneeJoint.scale.setScalar(lowerR * 1.15);
    knee.add(kneeJoint);

    const lower = new THREE.Mesh(_sharedUnitTaperCyl, isDeer ? accentMat : bodyMat);
    lower.scale.set(lowerR, legLowerLen, lowerR);
    lower.rotation.x = Math.PI;
    lower.position.y = -legLowerLen * 0.5;
    knee.add(lower);

    const hoof = new THREE.Mesh(_sharedUnitCyl7, isRabbit ? bodyMat : _sharedHoofMat);
    hoof.scale.set(lowerR * 1.05, hoofH, lowerR * 1.08);
    hoof.position.set(0, -legLowerLen - hoofH * 0.5, isRabbit ? 0.025 : 0.01);
    knee.add(hoof);

    hip.add(knee);
    root.add(hip);
    legs.push({ hip, knee });
  }

  // Articulated Tail anchored cleanly inside the rump
  const tail = new THREE.Group();
  tail.position.set(0, chestR * 0.24, -bodyLen * 0.38);
  const tailBase = new THREE.Mesh(_sharedJointGeo, bodyMat);
  tailBase.scale.setScalar(isRabbit ? 0.05 : 0.045);
  tail.add(tailBase);
  if (isRabbit) {
    const puff = new THREE.Mesh(_sharedUnitSphere8, accentMat);
    puff.scale.setScalar(0.085);
    puff.position.set(0, 0.02, -0.05);
    tail.add(puff);
  } else if (isGoat || isDeer) {
    const stub = new THREE.Mesh(_sharedUnitCone6, accentMat);
    stub.scale.set(0.055, 0.24, 0.055);
    stub.position.set(0, 0.04, -0.08);
    stub.rotation.x = isGoat ? -0.9 : 2.3;
    tail.add(stub);
  } else {
    const strand = new THREE.Mesh(_sharedUnitTaperCyl, bodyMat);
    strand.scale.set(0.022, 0.62, 0.022);
    strand.position.set(0, -0.3, -0.04);
    strand.rotation.x = 0.14;
    tail.add(strand);
    const tuft = new THREE.Mesh(_sharedUnitCone6, accentMat);
    tuft.scale.set(0.052, 0.22, 0.052);
    tuft.position.set(0, -0.62, -0.09);
    tuft.rotation.x = Math.PI + 0.12;
    tail.add(tuft);
  }
  body.add(tail);

  return { root, body, legs, tail, neck, head };
}

function buildViradhaBossRig(): ViradhaBossRig {
  const root = new THREE.Group();
  root.name = 'VIRADHA_BOSS';

  const muscleMaps = getSharedMusclePbrMaps();

  // Hulk-sized muscular physique — NOT green! Fierce dark volcanic bronze/crimson Rakshasa tone
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x522118,
    roughness: 0.78,
    metalness: 0.04,
    bumpMap: muscleMaps.bumpMap,
    bumpScale: 0.12,
    roughnessMap: muscleMaps.roughnessMap,
    emissive: 0x260904,
    emissiveIntensity: 0.18,
  });
  const veinMat = new THREE.MeshBasicMaterial({ color: 0xff5a1f });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x1a171c,
    roughness: 0.56,
    metalness: 0.62,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xc28a24,
    roughness: 0.44,
    metalness: 0.72,
  });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xff6b1a });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffbe0b });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xd8cdb6, roughness: 0.64 });

  const body = new THREE.Group();
  body.position.y = 2.08;
  root.add(body);

  // Colossal Hulk-scale muscular core torso (with sculpted 600+ muscle anatomical overlays below)
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.92, 1.62, 1.12), skinMat);
  chest.position.y = 0.78;
  chest.castShadow = true;
  body.add(chest);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.36, 1.08), armorMat);
  belt.position.y = 0.06;
  body.add(belt);

  const skullBuckle = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 7), goldMat);
  skullBuckle.position.set(0, 0.08, 0.56);
  body.add(skullBuckle);

  // Fierce horned Rakshasa head with heavy brow ridge & war fangs
  const head = new THREE.Group();
  head.position.set(0, 2.04, 0.12);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.58, 12, 10), skinMat);
  skull.scale.set(1.06, 1.0, 1.04);
  head.add(skull);

  const jaw = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.32, 0.54), skinMat);
  jaw.position.set(0, -0.34, 0.18);
  head.add(jaw);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.095, 7, 6), eyeMat);
    eye.position.set(sx * 0.22, 0.08, 0.50);
    head.add(eye);

    const brow = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.09, 0.14), skinMat);
    brow.position.set(sx * 0.22, 0.22, 0.49);
    brow.rotation.z = sx * -0.26;
    head.add(brow);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.12, 0.98, 7), hornMat);
    horn.position.set(sx * 0.46, 0.52, -0.04);
    horn.rotation.set(-0.22, 0, -sx * 0.54);
    head.add(horn);

    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.068, 0.34, 6), hornMat);
    tusk.position.set(sx * 0.2, -0.28, 0.50);
    tusk.rotation.x = Math.PI - 0.35;
    head.add(tusk);
  }
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.58, 0.28, 8), goldMat);
  crown.position.y = 0.42;
  head.add(crown);
  body.add(head);

  // Massive Bodybuilder Arms
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.32, 1.38, 0);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.42, 8, 7), armorMat);
    pauldron.position.y = 0.12;
    pivot.add(pauldron);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.26, 1.12, 8), skinMat);
    upper.position.y = -0.52;
    upper.castShadow = true;
    pivot.add(upper);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.22, 1.02, 8), armorMat);
    fore.position.set(0, -1.36, 0.1);
    fore.castShadow = true;
    pivot.add(fore);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.30, 8, 7), skinMat);
    fist.position.set(0, -1.94, 0.14);
    fist.castShadow = true;
    pivot.add(fist);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Terrifying colossal spiked Bhisan Rakshasa Gada in Viradha's hand!
  const club = buildBhisanRakshasaGada(armorMat, goldMat, emberMat, 1.38);
  club.position.set(0.06, -1.92, 0.22);
  club.rotation.x = Math.PI * 0.44;
  rightArm.add(club);

  // Massive Powerhouse Legs
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.56, 2.08, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.38, 0.30, 1.10, 8), skinMat);
    thigh.position.y = -0.52;
    thigh.castShadow = true;
    pivot.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.29, 0.25, 1.02, 8), armorMat);
    shin.position.y = -1.52;
    shin.castShadow = true;
    pivot.add(shin);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.22, 0.68), armorMat);
    foot.position.set(0, -1.98, 0.16);
    pivot.add(foot);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  // Attach Hulk-scale sculpted bodybuilder musculature (640-muscle silhouette!)
  attachBodybuilderMusculature(body, leftArm, rightArm, leftLeg, rightLeg, skinMat, veinMat, 1.52, -0.05, -0.06);

  // Attach full LIVE 206-bone THREE.Bone human skeleton hierarchy + 640-muscle atlas to Viradha!
  attachHuman206BoneSkeleton(root, 'VIRADHA_BOSS', true);

  // Grounded menace aura ring (mounted in world group, NOT glued to Viradha's flying root!)
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(2.4, 2.95, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.08;
  auraRing.visible = false;

  // Clean translucent deflection flash (no wireframe sphere mesh)
  const deflectShield = new THREE.Mesh(
    new THREE.SphereGeometry(2.35, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  deflectShield.position.y = 2.5;
  deflectShield.visible = false;
  root.add(deflectShield);

  // KO & Stun dizzy stars + halo orbiting directly around Viradha's head
  const dizzyGroup = new THREE.Group();
  dizzyGroup.position.set(0, 0.95, 0);
  dizzyGroup.visible = false;
  const starMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
  const dizzyHalo = new THREE.Mesh(
    new THREE.RingGeometry(0.68, 0.78, 20),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.78,
      depthWrite: false,
    })
  );
  dizzyHalo.rotation.x = Math.PI / 2;
  dizzyGroup.add(dizzyHalo);
  for (let i = 0; i < 6; i++) {
    const ang = (i / 6) * Math.PI * 2;
    const star = new THREE.Mesh(new THREE.OctahedronGeometry(0.16, 0), starMat);
    star.position.set(Math.cos(ang) * 0.76, (i % 2 === 0 ? 0.08 : -0.06), Math.sin(ang) * 0.76);
    dizzyGroup.add(star);
  }
  head.add(dizzyGroup);

  // Dedicated pivot for the user's EXACT untouched viradha.glb body (zero mesh/texture edits)
  const modelPivot = new THREE.Group();
  modelPivot.name = 'VIRADHA_EXACT_GLB_PIVOT';
  root.add(modelPivot);

  // Stationary round stone stage split cleanly from the bottom of viradha.glb so it stays planted in the world!
  const stoneStageRoot = new THREE.Group();
  stoneStageRoot.name = 'VIRADHA_STONE_STAGE';
  stoneStageRoot.visible = false;

  const rig: ViradhaBossRig = {
    root,
    modelPivot,
    body,
    head,
    leftArm,
    rightArm,
    leftLeg,
    rightLeg,
    club,
    auraRing,
    dizzyGroup,
    deflectShield,
    skinMat,
    glbLoaded: false,
    stoneStageRoot,
    stageWorldHeight: 0,
    glbMaterials: [],
  };

  // Stream exact untouched viradha.glb asynchronously so boot stays fast & responsive
  const viradhaGlbLoader = new GLTFLoader();
  viradhaGlbLoader
    .loadAsync('/models/viradha.glb')
    .then((gltf) => {
      const STAGE_CUT_LOCAL_Y = 0.0895; // Exact flat-top boundary of the baked round stone pedestal
      let sourceMesh: THREE.Mesh | null = null;
      gltf.scene.traverse((obj) => {
        if (!sourceMesh && (obj as THREE.Mesh).isMesh) {
          sourceMesh = obj as THREE.Mesh;
        }
      });

      const matRefs: ViradhaBossRig['glbMaterials'] = [];
      const prepareMats = (raw: THREE.Material | THREE.Material[]) => {
        const mats = Array.isArray(raw) ? raw : [raw];
        for (const m of mats) {
          const std = m as THREE.MeshStandardMaterial;
          if (!std?.isMeshStandardMaterial) continue;
          // Preserve original embedded textures & colors; only calm excess reflection glare
          std.envMapIntensity = Math.min(0.32, std.envMapIntensity ?? 0.28);
          std.roughness = Math.max(0.58, std.roughness ?? 0.72);
          std.needsUpdate = true;
          if (!matRefs.some((r) => r.mat === std)) {
            matRefs.push({
              mat: std,
              baseEmissive: std.emissive ? std.emissive.clone() : new THREE.Color(0x000000),
              baseEmissiveIntensity:
                typeof std.emissiveIntensity === 'number' ? std.emissiveIntensity : 0,
            });
          }
        }
      };

      const foundMesh = sourceMesh as THREE.Mesh | null;
      const srcIdx = foundMesh?.geometry?.index ?? null;
      const srcPos = foundMesh?.geometry?.attributes?.position ?? null;
      if (foundMesh && srcIdx && srcPos) {
        const srcGeo = foundMesh.geometry;
        const pos = srcPos;
        const idx = srcIdx;
        const triCount = Math.floor(idx.count / 3);
        const stageIdxArr: number[] = [];
        const bodyIdxArr: number[] = [];

        // Partition triangles cleanly by centroid Y: bottom pedestal vs untouched Viradha body
        for (let t = 0; t < triCount; t++) {
          const a = idx.getX(t * 3);
          const b = idx.getX(t * 3 + 1);
          const c = idx.getX(t * 3 + 2);
          const cy = (pos.getY(a) + pos.getY(b) + pos.getY(c)) / 3;
          if (cy < STAGE_CUT_LOCAL_Y) {
            stageIdxArr.push(a, b, c);
          } else {
            bodyIdxArr.push(a, b, c);
          }
        }

        // Compute body-only X/Z center & Y range so Viradha stands 5.2 m tall with feet strictly at y = 0
        let bodyMinX = Infinity;
        let bodyMaxX = -Infinity;
        let bodyMinY = Infinity;
        let bodyMaxY = -Infinity;
        let bodyMinZ = Infinity;
        let bodyMaxZ = -Infinity;
        for (let i = 0; i < bodyIdxArr.length; i += 3) {
          const vi = bodyIdxArr[i];
          const vx = pos.getX(vi);
          const vy = pos.getY(vi);
          const vz = pos.getZ(vi);
          if (vx < bodyMinX) bodyMinX = vx;
          if (vx > bodyMaxX) bodyMaxX = vx;
          if (vy < bodyMinY) bodyMinY = vy;
          if (vy > bodyMaxY) bodyMaxY = vy;
          if (vz < bodyMinZ) bodyMinZ = vz;
          if (vz > bodyMaxZ) bodyMaxZ = vz;
        }

        const bodyHeightLocal = Math.max(0.001, bodyMaxY - bodyMinY);
        const targetBodyHeight = 5.2;
        const scaleFactor = targetBodyHeight / bodyHeightLocal;
        const bodyCenterX = (bodyMinX + bodyMaxX) * 0.5;
        const bodyCenterZ = (bodyMinZ + bodyMaxZ) * 0.5;

        prepareMats(foundMesh.material);

        // 1. Untouched Viradha body mesh (shares exact vertex/normal/UV buffers, zero distortion)
        const bodyGeo = new THREE.BufferGeometry();
        for (const attrName in srcGeo.attributes) {
          bodyGeo.setAttribute(attrName, srcGeo.attributes[attrName]);
        }
        bodyGeo.setIndex(new THREE.Uint32BufferAttribute(bodyIdxArr, 1));
        bodyGeo.computeBoundingSphere();

        const bodyMesh = new THREE.Mesh(bodyGeo, foundMesh.material);
        bodyMesh.name = 'VIRADHA_BODY_UNTOUCHED';
        bodyMesh.castShadow = true;
        bodyMesh.receiveShadow = true;
        bodyMesh.scale.setScalar(scaleFactor);
        bodyMesh.position.set(
          -bodyCenterX * scaleFactor,
          -bodyMinY * scaleFactor,
          -bodyCenterZ * scaleFactor
        );
        modelPivot.add(bodyMesh);

        // 2. Stationary round stone stage mesh planted permanently in the Tapovan arena
        if (stageIdxArr.length > 0) {
          const stageGeo = new THREE.BufferGeometry();
          for (const attrName in srcGeo.attributes) {
            stageGeo.setAttribute(attrName, srcGeo.attributes[attrName]);
          }
          stageGeo.setIndex(new THREE.Uint32BufferAttribute(stageIdxArr, 1));
          stageGeo.computeBoundingSphere();

          let stageMinY = Infinity;
          let stageMaxY = -Infinity;
          for (let i = 0; i < stageIdxArr.length; i += 3) {
            const sy = pos.getY(stageIdxArr[i]);
            if (sy < stageMinY) stageMinY = sy;
            if (sy > stageMaxY) stageMaxY = sy;
          }

          const stageMesh = new THREE.Mesh(stageGeo, foundMesh.material);
          stageMesh.name = 'VIRADHA_STONE_STAGE_MESH';
          stageMesh.castShadow = true;
          stageMesh.receiveShadow = true;
          stageMesh.scale.setScalar(scaleFactor);
          stageMesh.position.set(
            -bodyCenterX * scaleFactor,
            -stageMinY * scaleFactor,
            -bodyCenterZ * scaleFactor
          );
          stoneStageRoot.add(stageMesh);
          rig.stageWorldHeight = Math.max(0.25, (stageMaxY - stageMinY) * scaleFactor);
        }
      } else {
        // Fallback if GLB structure differs
        const model = gltf.scene;
        const rawBox = new THREE.Box3().setFromObject(model);
        const rawSize = new THREE.Vector3();
        rawBox.getSize(rawSize);
        const scaleFactor = rawSize.y > 0.001 ? 5.2 / rawSize.y : 1.0;
        model.scale.setScalar(scaleFactor);
        model.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(model);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        model.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
        model.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          prepareMats(mesh.material);
        });
        modelPivot.add(model);
      }

      rig.glbMaterials = matRefs;
      rig.glbLoaded = true;

      // Hide fallback procedural body completely — show ONLY the exact viradha.glb body!
      body.visible = false;
      leftLeg.visible = false;
      rightLeg.visible = false;

      // Reposition overhead dizzy stars & shield cleanly around the exact 5.2m GLB stature
      modelPivot.add(dizzyGroup);
      dizzyGroup.position.set(0, 5.55, 0);
      dizzyGroup.scale.setScalar(1.22);
      deflectShield.position.y = 2.65;
      deflectShield.scale.setScalar(1.16);
    })
    .catch((err) => {
      console.warn('Could not load /models/viradha.glb; keeping fallback rig:', err);
    });

  return rig;
}

function buildLordBrahmaRig(): BrahmaRig {
  const root = new THREE.Group();
  root.name = 'LORD_BRAHMA';
  root.visible = false;

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf6c343,
    roughness: 0.25,
    metalness: 0.85,
    emissive: 0x996b10,
    emissiveIntensity: 0.45,
  });
  const robeMat = new THREE.MeshStandardMaterial({
    color: 0xfff8e1,
    roughness: 0.4,
    emissive: 0xfff3c4,
    emissiveIntensity: 0.22,
  });
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xf7cfa0,
    roughness: 0.48,
    emissive: 0x5c3c16,
    emissiveIntensity: 0.15,
  });
  const lotusMat = new THREE.MeshStandardMaterial({
    color: 0xf472b6,
    roughness: 0.4,
    emissive: 0x9d174d,
    emissiveIntensity: 0.25,
  });
  const beardMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });

  // Subtle divine golden radiance during Brahma appearance only (no tall cylinder sheet)
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(2.2, 3.8, 16, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.09,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  beam.position.y = 8;
  root.add(beam);

  // Giant floating sacred pink lotus throne
  const lotus = new THREE.Group();
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const petal = new THREE.Mesh(new THREE.ConeGeometry(0.55, 1.45, 5), lotusMat);
    petal.position.set(Math.cos(ang) * 1.15, 0.2, Math.sin(ang) * 1.15);
    petal.rotation.set(0.95, -ang + Math.PI * 0.5, 0);
    lotus.add(petal);
  }
  const lotusCore = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 0.85, 0.42, 12), goldMat);
  lotus.add(lotusCore);
  root.add(lotus);

  // Brahma seated divine form
  const body = new THREE.Group();
  body.position.y = 0.4;
  const seat = new THREE.Mesh(new THREE.CylinderGeometry(0.75, 0.95, 0.65, 10), robeMat);
  seat.position.y = 0.32;
  body.add(seat);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.44, 1.12, 10), robeMat);
  torso.position.y = 1.15;
  body.add(torso);

  const garland = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 14), goldMat);
  garland.position.set(0, 1.38, 0.18);
  garland.rotation.x = 0.72;
  body.add(garland);

  // Four iconic golden-crowned faces (Chaturmukh Brahma!)
  for (let h = 0; h < 4; h++) {
    const ang = (h / 4) * Math.PI * 2;
    const fGroup = new THREE.Group();
    fGroup.position.set(Math.sin(ang) * 0.28, 2.02, Math.cos(ang) * 0.28);
    fGroup.rotation.y = ang;
    const face = new THREE.Mesh(new THREE.SphereGeometry(0.28, 8, 7), skinMat);
    fGroup.add(face);
    const beard = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.34, 6), beardMat);
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.22, 0.16);
    fGroup.add(beard);
    const mukut = new THREE.Mesh(new THREE.ConeGeometry(0.24, 0.58, 7), goldMat);
    mukut.position.y = 0.45;
    fGroup.add(mukut);
    body.add(fGroup);
  }

  // Four divine arms blessing & holding golden Vedas / Kamandalu
  const armConfigs = [
    [-0.78, 1.48, -0.35, -0.55],
    [0.78, 1.48, -0.35, 0.55],
    [-0.86, 1.15, -0.95, -0.2],
    [0.86, 1.15, -0.95, 0.2],
  ];
  for (let i = 0; i < armConfigs.length; i++) {
    const [ax, ay, rx, rz] = armConfigs[i];
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.09, 0.92, 6), skinMat);
    arm.position.set(ax, ay, 0.18);
    arm.rotation.set(rx, 0, rz);
    body.add(arm);
    if (i === 0) {
      // Sacred Vedas book
      const veda = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.08, 0.28), goldMat);
      veda.position.set(ax - 0.18, ay + 0.42, 0.36);
      body.add(veda);
    }
    if (i === 1) {
      // Golden Kamandalu water pot
      const pot = new THREE.Mesh(new THREE.SphereGeometry(0.18, 7, 6), goldMat);
      pot.position.set(ax + 0.18, ay + 0.36, 0.36);
      body.add(pot);
    }
  }

  // Radiant golden solar halo behind Brahma
  const halo = new THREE.Mesh(
    new THREE.RingGeometry(1.35, 1.85, 28),
    new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  halo.position.set(0, 1.95, -0.65);
  body.add(halo);

  root.add(body);
  return { root, lotus, body, beam, halo };
}

export function buildRishiVillageAndViradhaSystem(
  isMobile = false
): RishiVillageViradhaSystem {
  const group = new THREE.Group();
  group.name = 'RISHI_VILLAGE_VIRADHA_SYSTEM';
  const circleColliders: Array<{ x: number; z: number; r: number }> = [];
  const rng = makeRng(773311);

  const cx = RISHI_VILLAGE_CENTER_X;
  const cz = RISHI_VILLAGE_CENTER_Z;
  const baseGroundY = groundHeightAt(cx, cz);

  // Shared materials (ultra-clean draw budget for mobile + desktop)
  const clayWallMat = new THREE.MeshStandardMaterial({ color: 0xc99c6b, roughness: 0.88 });
  const thatchRoofMat = new THREE.MeshStandardMaterial({ color: 0x8f6b32, roughness: 0.94 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x5c3c22, roughness: 0.85 });
  const brickMat = new THREE.MeshStandardMaterial({ color: 0x9c4c30, roughness: 0.82 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.32, metalness: 0.75 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc68a5c, roughness: 0.7 });
  const childSkinMat = new THREE.MeshStandardMaterial({ color: 0xd19a6e, roughness: 0.7 });
  const rishiRobeMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.82 });
  const wifeMats = [
    new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0xca8a04, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0x0d9488, roughness: 0.78 }),
    new THREE.MeshStandardMaterial({ color: 0xdb2777, roughness: 0.78 }),
  ];
  const whiteHairMat = new THREE.MeshStandardMaterial({ color: 0xe5e7eb, roughness: 0.7 });
  const darkHairMat = new THREE.MeshStandardMaterial({ color: 0x1f1916, roughness: 0.75 });
  const bookMat = new THREE.MeshStandardMaterial({ color: 0xfef3c7, roughness: 0.75 });
  const stonePlazaMat = new THREE.MeshStandardMaterial({ color: 0xb8a382, roughness: 0.9 });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xff8c1a });
  const emberMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

  // 1. Sacred Village Cobblestone Plaza grounded flush into Tapovan meadow
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 30.5, 0.36, isMobile ? 16 : 24),
    stonePlazaMat
  );
  plaza.position.set(cx, baseGroundY - 0.1, cz);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Welcome Tapovan Torana Arch on the North-West approach facing Ayodhya
  const archGroup = new THREE.Group();
  const archAngle = Math.atan2(-cx, -cz);
  archGroup.position.set(
    cx + Math.sin(archAngle) * 58,
    groundHeightAt(cx + Math.sin(archAngle) * 58, cz + Math.cos(archAngle) * 58),
    cz + Math.cos(archAngle) * 58
  );
  archGroup.rotation.y = archAngle;
  for (const sx of [-4.2, 4.2]) {
    const pillar = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.52, 7.6, 8), woodMat);
    pillar.position.set(sx, 3.8, 0);
    archGroup.add(pillar);
  }
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(10.2, 0.9, 0.85), goldMat);
  lintel.position.set(0, 7.5, 0);
  archGroup.add(lintel);
  group.add(archGroup);

  // 2. 12 Thatched Sage Kutiya Huts ringed serenely around the village
  const kutiyaCount = 12;
  for (let i = 0; i < kutiyaCount; i++) {
    const ang = (i / kutiyaCount) * Math.PI * 2;
    const rad = 46 + (i % 2) * 14;
    const hx = cx + Math.cos(ang) * rad;
    const hz = cz + Math.sin(ang) * rad;
    const hy = groundHeightAt(hx, hz);

    const hut = new THREE.Group();
    hut.position.set(hx, hy, hz);
    hut.rotation.y = -ang + Math.PI * 0.5;

    const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 4.8, 0.45, 8), stonePlazaMat);
    plinth.position.y = 0.22;
    hut.add(plinth);

    const walls = new THREE.Mesh(new THREE.CylinderGeometry(3.4, 3.55, 3.2, 8), clayWallMat);
    walls.position.y = 1.95;
    walls.castShadow = true;
    walls.receiveShadow = true;
    hut.add(walls);

    const roof = new THREE.Mesh(new THREE.ConeGeometry(4.75, 3.4, 8), thatchRoofMat);
    roof.position.y = 5.05;
    roof.castShadow = true;
    hut.add(roof);

    const kalash = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 6), goldMat);
    kalash.position.y = 6.9;
    hut.add(kalash);

    const door = new THREE.Mesh(
      new THREE.BoxGeometry(1.15, 2.0, 0.18),
      woodMat
    );
    door.position.set(0, 1.4, 3.38);
    hut.add(door);

    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.14, 6, 5), emberMat);
    lamp.position.set(1.0, 1.15, 3.65);
    hut.add(lamp);

    group.add(hut);
    circleColliders.push({ x: hx, z: hz, r: 4.1 });
  }

  // 3. Three Sacred Yagya Kunds with Animated Fire Cones
  const yagyaFlames: THREE.Mesh[] = [];
  const kundOffsets = [
    [0, 0],
    [-12, -10],
    [12, -10],
  ];
  for (let i = 0; i < kundOffsets.length; i++) {
    const [ox, oz] = kundOffsets[i];
    const kx = cx + ox;
    const kz = cz + oz;
    const ky = groundHeightAt(kx, kz);
    const kund = new THREE.Group();
    kund.position.set(kx, ky + 0.18, kz);

    const step1 = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.35, 4.2), brickMat);
    step1.position.y = 0.17;
    kund.add(step1);
    const step2 = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.42, 3.2), brickMat);
    step2.position.y = 0.52;
    kund.add(step2);
    const coal = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.16, 2.1), emberMat);
    coal.position.y = 0.72;
    kund.add(coal);

    const flame = new THREE.Mesh(new THREE.ConeGeometry(0.92, 2.4, 7), flameMat);
    flame.position.y = 1.85;
    kund.add(flame);
    yagyaFlames.push(flame);

    const innerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.48, 1.7, 6), emberMat);
    innerFlame.position.y = 1.5;
    kund.add(innerFlame);
    yagyaFlames.push(innerFlame);

    group.add(kund);
    circleColliders.push({ x: kx, z: kz, r: 2.3 });
  }

  // Living detail container toggled visible strictly within 360m (massive FPS savings across the open world!)
  const detailGroup = new THREE.Group();
  detailGroup.name = 'TAPOVAN_LIVING_DETAILS';
  group.add(detailGroup);

  // 4. Lush Flower Gardens & Blooming Petals — GPU INSTANCED (2 draw calls instead of 440!)
  const flowerColors = [0xf43f5e, 0xfbbf24, 0xfb923c, 0xa855f7, 0xf472b6, 0x38bdf8];
  const flowerCount = isMobile ? 60 : 110;
  const leafInst = new THREE.InstancedMesh(
    _sharedUnitSphere8,
    new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 }),
    flowerCount
  );
  const bloomInst = new THREE.InstancedMesh(
    _sharedJointGeo,
    new THREE.MeshBasicMaterial({ color: 0xffffff }),
    flowerCount * 3
  );
  const _fMat4 = new THREE.Matrix4();
  const _fPos = new THREE.Vector3();
  const _fQuat = new THREE.Quaternion();
  const _fScale = new THREE.Vector3();
  const _fColor = new THREE.Color();
  for (let i = 0; i < flowerCount; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 16 + rng() * 58;
    const fx = cx + Math.cos(ang) * rad;
    const fz = cz + Math.sin(ang) * rad;
    const fy = groundHeightAt(fx, fz);
    const lr = 0.42 + rng() * 0.25;
    _fPos.set(fx, fy + 0.16, fz);
    _fScale.set(lr, lr * 0.55, lr);
    _fMat4.compose(_fPos, _fQuat, _fScale);
    leafInst.setMatrixAt(i, _fMat4);

    _fColor.setHex(flowerColors[Math.floor(rng() * flowerColors.length)]);
    for (let b = 0; b < 3; b++) {
      _fPos.set(fx + (rng() - 0.5) * 0.52, fy + 0.36 + rng() * 0.16, fz + (rng() - 0.5) * 0.52);
      _fScale.setScalar(0.11);
      _fMat4.compose(_fPos, _fQuat, _fScale);
      const bi = i * 3 + b;
      bloomInst.setMatrixAt(bi, _fMat4);
      bloomInst.setColorAt(bi, _fColor);
    }
  }
  leafInst.instanceMatrix.needsUpdate = true;
  bloomInst.instanceMatrix.needsUpdate = true;
  if (bloomInst.instanceColor) bloomInst.instanceColor.needsUpdate = true;
  detailGroup.add(leafInst, bloomInst);

  // 5. All 50 Rishis + 50 Rishi Patnis (100 Sages!) + 10 Gurukul Children studying Granths
  const residents: ResidentAgent[] = [];
  for (let i = 0; i < RISHI_COUNT; i++) {
    const ring = i < 16 ? 1 : i < 34 ? 2 : 3;
    const ringCount = ring === 1 ? 16 : ring === 2 ? 18 : 16;
    const idxInRing = ring === 1 ? i : ring === 2 ? i - 16 : i - 34;
    const ang = (idxInRing / ringCount) * Math.PI * 2 + ring * 0.25;
    const rad = ring === 1 ? 6.8 : ring === 2 ? 16.5 : 24.5;
    const rx = cx + Math.cos(ang) * rad;
    const rz = cz + Math.sin(ang) * rad;
    const ry = groundHeightAt(rx, rz);

    const rishiRig = buildHumanResident(
      false,
      false,
      skinMat,
      rishiRobeMat,
      i % 3 === 0 ? darkHairMat : whiteHairMat,
      goldMat
    );
    const rYaw = Math.atan2(cx - rx, cz - rz);
    rishiRig.group.position.set(rx, ry, rz);
    rishiRig.group.rotation.y = rYaw;
    detailGroup.add(rishiRig.group);
    residents.push({
      group: rishiRig.group,
      body: rishiRig.body,
      leftArm: rishiRig.leftArm,
      rightArm: rishiRig.rightArm,
      leftElbow: rishiRig.leftElbow,
      rightElbow: rishiRig.rightElbow,
      leftLeg: rishiRig.leftLeg,
      rightLeg: rishiRig.rightLeg,
      head: rishiRig.head,
      mouth: rishiRig.mouth,
      homeX: rx,
      homeZ: rz,
      x: rx,
      z: rz,
      yaw: rYaw,
      targetX: rx,
      targetZ: rz,
      waitTimer: 1.5 + rng() * 5.0,
      walkSpeed: 0.95 + rng() * 0.45,
      canWalk: ring >= 2 || i % 3 === 0,
      isTalkingTimer: 0,
      baseY: ry,
      baseYaw: rYaw,
      phase: rng() * Math.PI * 2,
      isWife: false,
      partnerIdx: i,
    });

    // Wife standing/walking faithfully alongside each Rishi
    const wx = rx + Math.cos(ang + 0.08) * 1.18;
    const wz = rz + Math.sin(ang + 0.08) * 1.18;
    const wy = groundHeightAt(wx, wz);
    const wifeRig = buildHumanResident(
      true,
      false,
      skinMat,
      wifeMats[i % wifeMats.length],
      darkHairMat,
      goldMat
    );
    const wYaw = Math.atan2(cx - wx, cz - wz);
    wifeRig.group.position.set(wx, wy, wz);
    wifeRig.group.rotation.y = wYaw;
    detailGroup.add(wifeRig.group);
    residents.push({
      group: wifeRig.group,
      body: wifeRig.body,
      leftArm: wifeRig.leftArm,
      rightArm: wifeRig.rightArm,
      leftElbow: wifeRig.leftElbow,
      rightElbow: wifeRig.rightElbow,
      leftLeg: wifeRig.leftLeg,
      rightLeg: wifeRig.rightLeg,
      head: wifeRig.head,
      mouth: wifeRig.mouth,
      homeX: wx,
      homeZ: wz,
      x: wx,
      z: wz,
      yaw: wYaw,
      targetX: wx,
      targetZ: wz,
      waitTimer: 2.0 + rng() * 5.5,
      walkSpeed: 0.85 + rng() * 0.4,
      canWalk: ring >= 2 || i % 2 === 1,
      isTalkingTimer: 0,
      baseY: wy,
      baseYaw: wYaw,
      phase: rng() * Math.PI * 2,
      isWife: true,
      partnerIdx: i,
    });
  }

  // 10 Little Gurukul Children seated studying sacred Granths near the side Yagya mats
  const matMesh = new THREE.Mesh(
    new THREE.BoxGeometry(10.5, 0.08, 7.2),
    new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92 })
  );
  matMesh.position.set(cx - 22, groundHeightAt(cx - 22, cz - 14) + 0.05, cz - 14);
  group.add(matMesh);
  for (let i = 0; i < 10; i++) {
    const col = i % 5;
    const row = Math.floor(i / 5);
    const bx = cx - 26 + col * 2.0;
    const bz = cz - 15.5 + row * 2.6;
    const by = groundHeightAt(bx, bz);
    const child = buildHumanResident(
      false,
      true,
      childSkinMat,
      rishiRobeMat,
      darkHairMat,
      goldMat,
      bookMat
    );
    // Natural cross-legged seated study pose flush on the woven mat (YXZ avoids knee twist!)
    child.body.position.y *= 0.42;
    child.leftLeg.hip.position.y = 0.14;
    child.rightLeg.hip.position.y = 0.14;
    child.leftLeg.hip.rotation.order = 'YXZ';
    child.rightLeg.hip.rotation.order = 'YXZ';
    child.leftLeg.hip.rotation.set(-1.38, 0.52, 0.12);
    child.rightLeg.hip.rotation.set(-1.38, -0.52, -0.12);
    child.leftLeg.knee.rotation.x = 1.65;
    child.rightLeg.knee.rotation.x = 1.65;
    child.leftArm.rotation.set(-0.68, 0.25, -0.1);
    child.rightArm.rotation.set(-0.68, -0.25, 0.1);
    child.leftElbow.rotation.x = -0.85;
    child.rightElbow.rotation.x = -0.85;
    child.group.position.set(bx, by + 0.08, bz);
    child.group.rotation.y = 0;
    detailGroup.add(child.group);
    residents.push({
      group: child.group,
      body: child.body,
      leftArm: child.leftArm,
      rightArm: child.rightArm,
      leftElbow: child.leftElbow,
      rightElbow: child.rightElbow,
      leftLeg: child.leftLeg,
      rightLeg: child.rightLeg,
      head: child.head,
      mouth: child.mouth,
      homeX: bx,
      homeZ: bz,
      x: bx,
      z: bz,
      yaw: 0,
      targetX: bx,
      targetZ: bz,
      waitTimer: 99,
      walkSpeed: 0,
      canWalk: false,
      isTalkingTimer: 0,
      baseY: by + 0.08,
      baseYaw: 0,
      phase: rng() * Math.PI * 2,
      isWife: false,
      isChild: true,
    });
  }

  // 6. Distressed Fleeing Rishi Messenger waiting in Ayodhya Courtyard (Act 1)
  const messengerRig = buildHumanResident(
    false,
    false,
    skinMat,
    rishiRobeMat,
    whiteHairMat,
    goldMat
  );
  const msgY = groundHeightAt(RISHI_MESSENGER_AYODHYA_POS.x, RISHI_MESSENGER_AYODHYA_POS.z);
  messengerRig.group.position.set(RISHI_MESSENGER_AYODHYA_POS.x, msgY, RISHI_MESSENGER_AYODHYA_POS.z);
  messengerRig.group.rotation.y = Math.PI;
  const messengerBeacon = new THREE.Mesh(
    new THREE.RingGeometry(1.1, 1.5, 20),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
    })
  );
  messengerBeacon.rotation.x = -Math.PI / 2;
  messengerBeacon.position.y = 0.08;
  messengerRig.group.add(messengerBeacon);
  group.add(messengerRig.group);

  // 7. Wildlife & Farm Animals WITH VOICES (Cows, Buffaloes, Goats, Deer, Rabbits, Butterflies)
  const animals: AnimalAgent[] = [];
  const cowMat = new THREE.MeshStandardMaterial({ color: 0xf5efe6, roughness: 0.78 });
  const cowAccent = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
  const bufMat = new THREE.MeshStandardMaterial({ color: 0x262930, roughness: 0.68 });
  const goatMat = new THREE.MeshStandardMaterial({ color: 0xd6c7b2, roughness: 0.86 });
  const deerMat = new THREE.MeshStandardMaterial({ color: 0xb97a3e, roughness: 0.78 });
  const rabbitMat = new THREE.MeshStandardMaterial({ color: 0xfafaf9, roughness: 0.9 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0x4b4237, roughness: 0.55 });

  preloadAnimatedBullGltf();
  const spawnSpecies = (
    kind: AnimalAgent['kind'],
    count: number,
    mat: THREE.Material,
    accent: THREE.Material,
    baseRad: number,
    speed: number
  ) => {
    for (let i = 0; i < count; i++) {
      const ang = (i / count) * Math.PI * 2 + rng() * 0.6;
      const rad = baseRad + rng() * 24;
      const ax = cx + Math.cos(ang) * rad;
      const az = cz + Math.sin(ang) * rad;
      const ay = groundHeightAt(ax, az);

      // Replace old procedural buffalo/bull completely with real animated pashu.glb/Bull.gltf
      if (kind === 'BUFFALO') {
        const bullRoot = new THREE.Group();
        bullRoot.position.set(ax, ay, az);
        const startYaw = rng() * Math.PI * 2;
        bullRoot.rotation.y = startYaw;
        detailGroup.add(bullRoot);
        const agent: AnimalAgent = {
          kind,
          root: bullRoot,
          body: new THREE.Group(),
          legs: [],
          tail: null,
          neck: new THREE.Group(),
          head: new THREE.Group(),
          x: ax,
          z: az,
          yaw: startYaw,
          homeX: ax,
          homeZ: az,
          targetX: ax,
          targetZ: az,
          speed,
          phase: rng() * Math.PI * 2,
          waitTimer: 0.8 + rng() * 3.5,
          voiceTimer: 3 + rng() * 8,
          grazePhase: rng() * Math.PI * 2,
          callTiltTimer: 0,
          baseY: ay,
          isGalloping: false,
          idleClipTimer: 3.5 + rng() * 4.5,
          idleClipChoice: i % 2 === 0 ? 'Eating' : 'Idle',
        };
        attachAnimatedBullToGroup(bullRoot, rng(), (rig) => {
          agent.bullRig = rig;
        });
        animals.push(agent);
        continue;
      }

      const built = buildQuadrupedAnimal(kind, mat, accent, hornMat);
      built.root.position.set(ax, ay, az);
      detailGroup.add(built.root);
      animals.push({
        kind,
        root: built.root,
        body: built.body,
        legs: built.legs,
        tail: built.tail,
        neck: built.neck,
        head: built.head,
        x: ax,
        z: az,
        yaw: rng() * Math.PI * 2,
        homeX: ax,
        homeZ: az,
        targetX: ax,
        targetZ: az,
        speed,
        phase: rng() * Math.PI * 2,
        waitTimer: 0.8 + rng() * 3.5,
        voiceTimer: 3 + rng() * 8,
        grazePhase: rng() * Math.PI * 2,
        callTiltTimer: 0,
        baseY: ay,
      });
    }
  };
  spawnSpecies('COW', isMobile ? 4 : 6, cowMat, cowAccent, 32, 1.4);
  spawnSpecies('BUFFALO', isMobile ? 3 : 4, bufMat, bufMat, 36, 1.45);
  spawnSpecies('GOAT', isMobile ? 4 : 6, goatMat, cowAccent, 28, 1.85);
  spawnSpecies('DEER', isMobile ? 4 : 6, deerMat, cowMat, 52, 2.7);
  spawnSpecies('RABBIT', isMobile ? 4 : 6, rabbitMat, rabbitMat, 22, 2.1);

  // Fluttering Butterflies (Patangiya) swirling above the flowers
  const butterflies: ButterflyAgent[] = [];
  const bfCount = isMobile ? 12 : 20;
  for (let i = 0; i < bfCount; i++) {
    const bf = new THREE.Group();
    const wMat = new THREE.MeshBasicMaterial({
      color: flowerColors[i % flowerColors.length],
      side: THREE.DoubleSide,
    });
    const lw = new THREE.Mesh(_sharedWingGeo, wMat);
    lw.position.x = -0.14;
    const rw = new THREE.Mesh(_sharedWingGeo, wMat);
    rw.position.x = 0.14;
    bf.add(lw, rw);
    const bcx = cx + (rng() - 0.5) * 68;
    const bcz = cz + (rng() - 0.5) * 68;
    const bcy = groundHeightAt(bcx, bcz) + 1.4 + rng() * 2.4;
    bf.position.set(bcx, bcy, bcz);
    detailGroup.add(bf);
    butterflies.push({
      root: bf,
      leftWing: lw,
      rightWing: rw,
      cx: bcx,
      cy: bcy,
      cz: bcz,
      radius: 2.2 + rng() * 3.8,
      speed: 1.1 + rng() * 1.4,
      phase: rng() * Math.PI * 2,
    });
  }

  // 8. Six shredded bodybuilder Viradha Rakshasa Guards (206 bones & 640 muscles each!)
  const guards: GuardAgent[] = [];
  const gMuscleMaps = getSharedMusclePbrMaps();
  const gSkinMat = new THREE.MeshStandardMaterial({
    color: 0x6a241b,
    roughness: 0.78,
    metalness: 0.04,
    bumpMap: gMuscleMaps.bumpMap,
    bumpScale: 0.09,
    roughnessMap: gMuscleMaps.roughnessMap,
  });
  const gArmorMat = new THREE.MeshStandardMaterial({ color: 0x1e191e, roughness: 0.56, metalness: 0.60 });
  const gBronzeMat = new THREE.MeshStandardMaterial({ color: 0xb07c26, roughness: 0.48, metalness: 0.70 });
  const gEmberMat = new THREE.MeshBasicMaterial({ color: 0xff7a1a });
  const gHornMat = new THREE.MeshStandardMaterial({ color: 0xd4c7af, roughness: 0.65 });
  const gEyeMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  for (let i = 0; i < GUARD_COUNT; i++) {
    const ang = (i / GUARD_COUNT) * Math.PI * 2;
    const gx = VIRADHA_ARENA_X + Math.cos(ang) * 18;
    const gz = VIRADHA_ARENA_Z + Math.sin(ang) * 16;
    const gy = groundHeightAt(gx, gz);

    const gr = new THREE.Group();
    const chestGroup = new THREE.Group();
    chestGroup.position.y = 1.05;
    gr.add(chestGroup);

    const torso = new THREE.Mesh(_sharedUnitBox, gSkinMat);
    torso.scale.set(1.06, 1.08, 0.62);
    torso.position.y = 0.56;
    torso.castShadow = true;
    chestGroup.add(torso);

    const gBelt = new THREE.Mesh(_sharedUnitBox, gArmorMat);
    gBelt.scale.set(0.92, 0.22, 0.60);
    gBelt.position.y = 0.04;
    chestGroup.add(gBelt);

    const gBuckle = new THREE.Mesh(_sharedUnitSphere8, gBronzeMat);
    gBuckle.scale.setScalar(0.14);
    gBuckle.position.set(0, 0.04, 0.31);
    chestGroup.add(gBuckle);

    const head = new THREE.Mesh(_sharedUnitSphere8, gSkinMat);
    head.scale.set(0.35, 0.33, 0.35);
    head.position.y = 1.40;
    chestGroup.add(head);

    for (const sx of [-1, 1]) {
      const eye = new THREE.Mesh(_sharedUnitSphere8, gEyeMat);
      eye.scale.setScalar(0.055);
      eye.position.set(sx * 0.13, 1.44, 0.28);
      chestGroup.add(eye);

      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.42, 5), gHornMat);
      horn.position.set(sx * 0.26, 1.66, 0);
      horn.rotation.z = -sx * 0.48;
      chestGroup.add(horn);
    }

    // Proper shoulder/hip joint pivots with broad bodybuilder stance
    const la = new THREE.Group();
    la.position.set(-0.74, 0.96, 0);
    const laMesh = new THREE.Mesh(_sharedUnitTaperCyl, gSkinMat);
    laMesh.scale.set(0.18, 0.94, 0.18);
    laMesh.position.y = -0.46;
    laMesh.castShadow = true;
    la.add(laMesh);
    const laBracer = new THREE.Mesh(_sharedUnitTaperCyl, gArmorMat);
    laBracer.scale.set(0.15, 0.42, 0.15);
    laBracer.position.y = -0.78;
    la.add(laBracer);
    chestGroup.add(la);

    const ra = new THREE.Group();
    ra.position.set(0.74, 0.96, 0);
    const raMesh = new THREE.Mesh(_sharedUnitTaperCyl, gSkinMat);
    raMesh.scale.set(0.18, 0.94, 0.18);
    raMesh.position.y = -0.46;
    raMesh.castShadow = true;
    ra.add(raMesh);
    const raBracer = new THREE.Mesh(_sharedUnitTaperCyl, gArmorMat);
    raBracer.scale.set(0.15, 0.42, 0.15);
    raBracer.position.y = -0.78;
    ra.add(raBracer);
    // Heavy war club in each bodybuilder guard's hand
    const gClub = buildBhisanRakshasaGada(gArmorMat, gBronzeMat, gEmberMat, 0.54);
    gClub.position.set(0, -0.96, 0.12);
    gClub.rotation.x = Math.PI * 0.45;
    ra.add(gClub);
    chestGroup.add(ra);

    const ll = new THREE.Group();
    ll.position.set(-0.30, 1.05, 0);
    const llMesh = new THREE.Mesh(_sharedUnitTaperCyl, gSkinMat);
    llMesh.scale.set(0.20, 1.05, 0.20);
    llMesh.position.y = -0.52;
    llMesh.castShadow = true;
    ll.add(llMesh);
    gr.add(ll);

    const rl = new THREE.Group();
    rl.position.set(0.30, 1.05, 0);
    const rlMesh = new THREE.Mesh(_sharedUnitTaperCyl, gSkinMat);
    rlMesh.scale.set(0.20, 1.05, 0.20);
    rlMesh.position.y = -0.52;
    rlMesh.castShadow = true;
    rl.add(rlMesh);
    gr.add(rl);

    // Shredded bodybuilder musculature (600+ muscles contour!)
    attachBodybuilderMusculature(chestGroup, la, ra, ll, rl, gSkinMat, null, 0.88, -0.02, -0.04);
    // Full 206-bone skeleton & 640-muscle anatomical atlas per guard
    attachHuman206BoneSkeleton(gr, `VIRADHA_GUARD_${i + 1}`, false);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.25, 0.16),
      new THREE.MeshBasicMaterial({ color: 0x1a090d, side: THREE.DoubleSide })
    );
    hpBg.position.y = 3.25;
    gr.add(hpBg);
    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.18, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
    );
    hpBarFill.position.set(0, 3.25, 0.02);
    gr.add(hpBarFill);

    gr.position.set(gx, gy, gz);
    gr.visible = false;
    group.add(gr);
    guards.push({
      id: i,
      root: gr,
      leftLeg: ll,
      rightLeg: rl,
      leftArm: la,
      rightArm: ra,
      hpBarFill,
      x: gx,
      y: gy,
      z: gz,
      yaw: 0,
      hp: 180,
      maxHp: 180,
      alive: true,
      phase: rng() * Math.PI * 2,
      attackCooldown: 1.5,
    });
  }

  // 9. Colossal Viradha Rakshas Boss + Earth Pit ("khadda") + Rock Slabs + Lord Brahma
  const viradhaRig = buildViradhaBossRig();
  const viradhaBaseY = groundHeightAt(VIRADHA_ARENA_X, VIRADHA_ARENA_Z);
  viradhaRig.root.position.set(VIRADHA_ARENA_X, viradhaBaseY, VIRADHA_ARENA_Z);
  viradhaRig.root.visible = false;
  group.add(viradhaRig.root);

  // Mount stationary round stone stage & grounded aura ring directly in world group (never dragged by boss!)
  viradhaRig.stoneStageRoot.position.set(VIRADHA_ARENA_X, viradhaBaseY, VIRADHA_ARENA_Z);
  viradhaRig.stoneStageRoot.visible = false;
  group.add(viradhaRig.stoneStageRoot);
  viradhaRig.auraRing.position.set(VIRADHA_ARENA_X, viradhaBaseY + 0.08, VIRADHA_ARENA_Z);
  group.add(viradhaRig.auraRing);

  const brahmaRig = buildLordBrahmaRig();
  group.add(brahmaRig.root);

  // Split-earth fractured pit ("khadda"), radial tectonic fissures, crater rim slabs & Dharma seal
  const pitGroup = new THREE.Group();
  const pitBaseY = groundHeightAt(VIRADHA_PIT_X, VIRADHA_PIT_Z);
  pitGroup.position.set(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z);
  pitGroup.visible = false;

  const rimMat = new THREE.MeshStandardMaterial({ color: 0x573b26, roughness: 0.96, metalness: 0.04 });
  const darkRockMat = new THREE.MeshStandardMaterial({ color: 0x2a1b12, roughness: 0.92, metalness: 0.08 });
  const fissureGlowMat = new THREE.MeshBasicMaterial({
    color: 0xff8c1a,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });

  // Deep recessed pit abyss + stepped rocky strata rings
  const pitHole = new THREE.Mesh(
    new THREE.CylinderGeometry(3.6, 2.75, 0.36, 18),
    new THREE.MeshBasicMaterial({ color: 0x070404 })
  );
  pitHole.position.y = 0.05;
  pitGroup.add(pitHole);

  const pitRimStrata = new THREE.Mesh(
    new THREE.TorusGeometry(3.65, 0.44, 7, 18),
    darkRockMat
  );
  pitRimStrata.rotation.x = Math.PI / 2;
  pitRimStrata.position.y = 0.14;
  pitGroup.add(pitRimStrata);

  const pitInnerRing = new THREE.Mesh(
    new THREE.RingGeometry(2.3, 3.6, 18),
    new THREE.MeshBasicMaterial({
      color: 0x1a0e09,
      side: THREE.DoubleSide,
    })
  );
  pitInnerRing.rotation.x = -Math.PI / 2;
  pitInnerRing.position.y = 0.24;
  pitGroup.add(pitInnerRing);

  // 8 jagged radial tectonic fissure cracks tearing outward from the crater
  const fissureCracks: THREE.Group[] = [];
  for (let i = 0; i < 8; i++) {
    const fGroup = new THREE.Group();
    const ang = (i / 8) * Math.PI * 2 + (i % 2 === 0 ? 0.14 : -0.18);
    fGroup.rotation.y = ang;
    const len = 4.6 + (i % 3) * 1.4;
    const crackDark = new THREE.Mesh(
      new THREE.PlaneGeometry(0.42 + (i % 2) * 0.18, len),
      new THREE.MeshBasicMaterial({ color: 0x0d0705, side: THREE.DoubleSide })
    );
    crackDark.rotation.x = -Math.PI / 2;
    crackDark.position.set(0, 0.07, 3.0 + len * 0.45);
    fGroup.add(crackDark);

    const crackGlow = new THREE.Mesh(
      new THREE.PlaneGeometry(0.18, len * 0.88),
      fissureGlowMat
    );
    crackGlow.rotation.x = -Math.PI / 2;
    crackGlow.position.set(0, 0.09, 3.0 + len * 0.44);
    fGroup.add(crackGlow);

    const subBranch = new THREE.Mesh(
      new THREE.PlaneGeometry(0.24, len * 0.45),
      new THREE.MeshBasicMaterial({ color: 0x120906, side: THREE.DoubleSide })
    );
    subBranch.rotation.x = -Math.PI / 2;
    subBranch.rotation.z = i % 2 === 0 ? 0.55 : -0.55;
    subBranch.position.set(i % 2 === 0 ? 0.85 : -0.85, 0.065, 3.2 + len * 0.58);
    fGroup.add(subBranch);

    fGroup.scale.set(0.01, 1, 0.01);
    pitGroup.add(fGroup);
    fissureCracks.push(fGroup);
  }

  // 10 angled fractured earth slabs that heave upward around the rim on earth split & slam flat on seal
  const rimSlabs: Array<{ mesh: THREE.Mesh; baseRotX: number; baseY: number }> = [];
  for (let i = 0; i < 10; i++) {
    const ang = (i / 10) * Math.PI * 2;
    const slabW = 1.65 + (i % 3) * 0.3;
    const slab = new THREE.Mesh(
      new THREE.BoxGeometry(slabW, 0.52, 1.35),
      i % 2 === 0 ? rimMat : darkRockMat
    );
    slab.position.set(Math.cos(ang) * 4.15, 0.12, Math.sin(ang) * 4.15);
    slab.rotation.order = 'YXZ';
    slab.rotation.y = -ang + Math.PI / 2;
    slab.rotation.x = 0;
    pitGroup.add(slab);
    rimSlabs.push({ mesh: slab, baseRotX: 0.46 + (i % 3) * 0.14, baseY: 0.32 + (i % 2) * 0.12 });
  }

  const moundLeft = new THREE.Mesh(new THREE.DodecahedronGeometry(2.35, 0), rimMat);
  moundLeft.scale.set(1.38, 0.62, 1.55);
  moundLeft.position.set(-5.2, 0.48, 0);
  pitGroup.add(moundLeft);

  const moundRight = new THREE.Mesh(new THREE.DodecahedronGeometry(2.35, 0), rimMat);
  moundRight.scale.set(1.38, 0.62, 1.55);
  moundRight.position.set(5.2, 0.48, 0);
  pitGroup.add(moundRight);

  const sealCover = new THREE.Mesh(new THREE.CylinderGeometry(3.85, 4.1, 0.55, 14), rimMat);
  sealCover.position.set(0, 0.24, 0);
  sealCover.visible = false;
  pitGroup.add(sealCover);

  // Sacred golden Dharma seal ring glowing subtly when pit is sealed shut
  const sealGlowMat = new THREE.MeshBasicMaterial({
    color: 0xfbbf24,
    side: THREE.DoubleSide,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
  });
  const sealGlowRing = new THREE.Mesh(new THREE.RingGeometry(2.1, 3.25, 28), sealGlowMat);
  sealGlowRing.rotation.x = -Math.PI / 2;
  sealGlowRing.position.y = 0.56;
  pitGroup.add(sealGlowRing);
  group.add(pitGroup);

  // Upgraded multi-scale tumbling rock debris pool (32 chunks with bounce physics)
  const debrisPool: DebrisPiece[] = [];
  const debrisGeo = new THREE.DodecahedronGeometry(0.32, 0);
  for (let i = 0; i < 32; i++) {
    const dm = new THREE.Mesh(debrisGeo, i % 3 === 0 ? darkRockMat : rimMat);
    dm.visible = false;
    group.add(dm);
    debrisPool.push({
      mesh: dm,
      vx: 0,
      vy: 0,
      vz: 0,
      rx: 0,
      rz: 0,
      life: 0,
      maxLife: 1.5,
      baseScale: 0.55 + (i % 4) * 0.35,
    });
  }
  const spawnDebris = (x: number, y: number, z: number, count: number, power = 1.0) => {
    let spawned = 0;
    for (let i = 0; i < debrisPool.length && spawned < count; i++) {
      const d = debrisPool[i];
      if (d.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const spd = (3.8 + Math.random() * 8.5) * power;
      d.mesh.position.set(x + (Math.random() - 0.5) * 1.4, y + 0.35, z + (Math.random() - 0.5) * 1.4);
      d.mesh.scale.setScalar(d.baseScale * (0.8 + Math.random() * 0.5));
      d.mesh.visible = true;
      d.vx = Math.cos(a) * spd;
      d.vy = (6.0 + Math.random() * 8.5) * power;
      d.vz = Math.sin(a) * spd;
      d.rx = (Math.random() - 0.5) * 11;
      d.rz = (Math.random() - 0.5) * 11;
      d.maxLife = 1.2 + Math.random() * 0.7;
      d.life = d.maxLife;
      spawned++;
    }
  };

  // Dual expanding shockwave rings pool (golden energy + earth pressure wave)
  const shockwaves: ShockwaveRing[] = [];
  const swGeo = new THREE.RingGeometry(0.65, 1.0, 32);
  for (let i = 0; i < 6; i++) {
    const mat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const m = new THREE.Mesh(swGeo, mat);
    m.rotation.x = -Math.PI / 2;
    m.visible = false;
    group.add(m);
    shockwaves.push({ mesh: m, mat, life: 0, maxLife: 0.65, startScale: 0.5, endScale: 8 });
  }
  const spawnShockwave = (
    x: number,
    y: number,
    z: number,
    colorHex: number,
    startScale: number,
    endScale: number,
    maxLife = 0.62
  ) => {
    for (let i = 0; i < shockwaves.length; i++) {
      const sw = shockwaves[i];
      if (sw.life > 0) continue;
      sw.mat.color.setHex(colorHex);
      sw.mat.opacity = 0.88;
      sw.mesh.position.set(x, y + 0.14, z);
      sw.mesh.scale.setScalar(startScale);
      sw.mesh.visible = true;
      sw.startScale = startScale;
      sw.endScale = endScale;
      sw.maxLife = maxLife;
      sw.life = maxLife;
      return;
    }
  };

  // Volumetric billowing earthy dust cloud pool (24 soft sprites)
  const dustTexture = createSoftDustTexture();
  const dustPool: DustCloud[] = [];
  for (let i = 0; i < (isMobile ? 16 : 24); i++) {
    const mat = new THREE.SpriteMaterial({
      map: dustTexture,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const sp = new THREE.Sprite(mat);
    sp.visible = false;
    group.add(sp);
    dustPool.push({
      mesh: sp,
      mat,
      vx: 0,
      vy: 0,
      vz: 0,
      life: 0,
      maxLife: 1.4,
      startScale: 1.4,
      endScale: 5.5,
    });
  }
  const spawnDustPlume = (x: number, y: number, z: number, count: number, spread = 1.0) => {
    let spawned = 0;
    for (let i = 0; i < dustPool.length && spawned < count; i++) {
      const dc = dustPool[i];
      if (dc.life > 0) continue;
      const a = Math.random() * Math.PI * 2;
      const spd = (1.6 + Math.random() * 4.2) * spread;
      dc.mesh.position.set(x + (Math.random() - 0.5) * 1.6, y + 0.5 + Math.random() * 0.5, z + (Math.random() - 0.5) * 1.6);
      dc.vx = Math.cos(a) * spd;
      dc.vy = 1.5 + Math.random() * 2.8;
      dc.vz = Math.sin(a) * spd;
      dc.startScale = 1.3 + Math.random() * 0.9;
      dc.endScale = (4.2 + Math.random() * 2.8) * spread;
      dc.maxLife = 1.15 + Math.random() * 0.7;
      dc.life = dc.maxLife;
      dc.mat.opacity = 0.78;
      dc.mesh.scale.setScalar(dc.startScale);
      dc.mesh.visible = true;
      spawned++;
    }
  };

  // Quest state machine
  let phase: ViradhaMuktiPhase = 'LOCKED';
  let guardsDefeated = 0;
  let viradhaHp = VIRADHA_MAX_HP;
  let viradhaX = VIRADHA_ARENA_X;
  let viradhaY = viradhaBaseY;
  let viradhaZ = VIRADHA_ARENA_Z;
  let viradhaYaw = 0;
  let viradhaAttackCd = 2.0;
  let viradhaTelegraphTimer = 0;
  let viradhaHitCount = 0;
  let moveCooldown = 0;
  let activeMove: ViradhaMoveKind | null = null;
  let activeMoveTimer = 0;
  let activeMoveDuration = 0;
  let activeMoveImpactFired = false;
  let hitStopTimer = 0;
  let impactFlashAlpha = 0;
  let viradhaHitFlashTimer = 0;
  let viradhaStunTimer = 0;
  let fissureGlowAlpha = 0;
  let sealGlowPulse = 0;
  let deflectTimer = 0;
  let immunityNotice: string | null = null;
  let immunityNoticeTimer = 0;
  let brahmaTimer = 0;
  let brahmaVoiceDone = false;
  let brahmaLine = '';
  let finisherStage: ViradhaFinisherStage = 'NONE';
  let finisherTimer = 0;
  let finisherProgress = 0;
  let finisherSfxFired: Record<string, boolean> = {};
  let cinematicCaption: string | null = null;
  let heroBasePos = new THREE.Vector3(VIRADHA_ARENA_X, viradhaBaseY, VIRADHA_ARENA_Z + 6.5);
  let lastHeroId: PlayableHeroId = 'RAM';
  let missionStartedOnce = false;
  let stageJumpTimer = 0;
  let stageJumpLanded = false;
  const stageJumpStart = new THREE.Vector3();
  const stageJumpEnd = new THREE.Vector3();
  let stageColliderAdded = false;
  let knockbackDirX = 0;
  let knockbackDirZ = -1;

  const setPhase = (next: ViradhaMuktiPhase) => {
    phase = next;
    if (next === 'CLEAR_GUARDS') {
      guards.forEach((g) => {
        g.alive = true;
        g.hp = g.maxHp;
        g.root.visible = true;
        g.hpBarFill.scale.x = 1;
      });
      viradhaRig.root.visible = true;
      viradhaRig.stoneStageRoot.visible = true;
      viradhaRig.auraRing.visible = false;
      viradhaRig.dizzyGroup.visible = false;
      viradhaX = VIRADHA_ARENA_X;
      viradhaZ = VIRADHA_ARENA_Z;
      viradhaY = viradhaBaseY + viradhaRig.stageWorldHeight;
      viradhaRig.root.position.set(viradhaX, viradhaY, viradhaZ);
      stageJumpTimer = 0;
      stageJumpLanded = false;
      if (!stageColliderAdded) {
        circleColliders.push({ x: VIRADHA_ARENA_X, z: VIRADHA_ARENA_Z, r: 1.55 });
        stageColliderAdded = true;
      }
    } else if (next === 'BOSS_FIGHT') {
      viradhaRig.root.visible = true;
      viradhaRig.stoneStageRoot.visible = true;
      viradhaRig.auraRing.visible = true;
      viradhaHp = VIRADHA_MAX_HP;
      viradhaHitCount = 0;
      viradhaStunTimer = 0;
      viradhaTelegraphTimer = 0;
      viradhaRig.dizzyGroup.visible = false;
      // Dramatic step-down/leap OFF the stationary round stone stage onto the dirt ground!
      stageJumpStart.set(VIRADHA_ARENA_X, viradhaBaseY + viradhaRig.stageWorldHeight, VIRADHA_ARENA_Z);
      const dx = heroBasePos.x - VIRADHA_ARENA_X;
      const dz = heroBasePos.z - VIRADHA_ARENA_Z;
      const dLen = Math.hypot(dx, dz) || 1;
      const landDist = 5.0;
      stageJumpEnd.set(
        VIRADHA_ARENA_X + (dx / dLen) * landDist,
        groundHeightAt(VIRADHA_ARENA_X + (dx / dLen) * landDist, VIRADHA_ARENA_Z + (dz / dLen) * landDist),
        VIRADHA_ARENA_Z + (dz / dLen) * landDist
      );
      viradhaYaw = Math.atan2(dx, dz);
      viradhaX = stageJumpStart.x;
      viradhaY = stageJumpStart.y;
      viradhaZ = stageJumpStart.z;
      stageJumpTimer = 1.05;
      stageJumpLanded = false;
      soundEngine.playGadaWhoosh(0.65);
    } else if (next === 'COMPLETE') {
      viradhaRig.root.visible = false;
      viradhaRig.auraRing.visible = false;
      viradhaRig.stoneStageRoot.visible = true;
      guards.forEach((g) => {
        g.root.visible = false;
      });
      brahmaRig.root.visible = false;
      pitGroup.visible = true;
      sealCover.visible = true;
      moundLeft.visible = false;
      moundRight.visible = false;
      pitHole.visible = false;
      pitRimStrata.visible = false;
      pitInnerRing.visible = false;
      rimSlabs.forEach((s) => {
        s.mesh.rotation.x = 0.08;
        s.mesh.position.y = 0.08;
      });
      sealGlowPulse = 1.0;
    }
  };

  const triggerBrahmaManifestation = (heroId: PlayableHeroId) => {
    lastHeroId = heroId;
    phase = 'BRAHMA_APPEAR';
    brahmaTimer = 0;
    brahmaVoiceDone = false;
    activeMove = null;
    stageJumpTimer = 0;
    viradhaStunTimer = 0;
    hitStopTimer = 0;
    viradhaRig.auraRing.visible = false;
    viradhaRig.dizzyGroup.visible = false;
    viradhaRig.modelPivot.position.set(0, 0, 0);
    viradhaRig.modelPivot.rotation.set(0, 0, 0);
    viradhaRig.modelPivot.scale.set(1, 1, 1);
    viradhaY = groundHeightAt(viradhaX, viradhaZ);
    viradhaRig.root.position.set(viradhaX, viradhaY, viradhaZ);
    viradhaRig.root.rotation.set(0, Math.atan2(heroBasePos.x - viradhaX, heroBasePos.z - viradhaZ), 0);

    const address = HERO_HINDI_ADDRESS[heroId];
    brahmaLine = `${address}, कोई भी अस्त्र या शस्त्र विराध को मार नहीं सकता! इसका अंत करने के लिए तुम्हें इसे जीवित ही धरती में दफ़न करना होगा!`;
    cinematicCaption = null;

    brahmaRig.root.visible = true;
    const bx = (viradhaX + heroBasePos.x) * 0.5 + 1.8;
    const bz = (viradhaZ + heroBasePos.z) * 0.5 - 3.2;
    brahmaRig.root.position.set(bx, groundHeightAt(bx, bz) + 1.8, bz);
    brahmaRig.root.lookAt(heroBasePos.x, viradhaBaseY + 2.6, heroBasePos.z);

    soundEngine.speakDivineHindiVoice(brahmaLine, {
      divineDrone: true,
      pitch: 0.72,
      rate: 0.85,
      onEnd: () => {
        brahmaVoiceDone = true;
      },
    });
  };

  const beginBurialFinisher = () => {
    brahmaRig.root.visible = false;
    phase = 'FINISHER_BURIAL';
    finisherStage = 'SPLIT_EARTH';
    finisherTimer = 0;
    finisherProgress = 0;
    finisherSfxFired = {};
    hitStopTimer = 0;
    pitGroup.visible = true;
    pitHole.visible = true;
    pitRimStrata.visible = true;
    pitInnerRing.visible = true;
    sealCover.visible = false;
    moundLeft.visible = true;
    moundRight.visible = true;
    moundLeft.position.set(-5.2, 0.48, 0);
    moundRight.position.set(5.2, 0.48, 0);
    pitGroup.scale.set(0.05, 1, 0.05);
    fissureCracks.forEach((f) => f.scale.set(0.01, 1, 0.01));
    rimSlabs.forEach((s) => {
      s.mesh.rotation.x = 0;
      s.mesh.position.y = 0.06;
    });
    viradhaRig.root.visible = true;
    viradhaRig.dizzyGroup.visible = false;
    viradhaRig.modelPivot.position.set(0, 0, 0);
    viradhaRig.modelPivot.rotation.set(0, 0, 0);
    viradhaRig.modelPivot.scale.set(1, 1, 1);
    viradhaRig.body.rotation.set(0, 0, 0);
    viradhaRig.head.rotation.set(0, 0, 0);
    viradhaRig.leftArm.rotation.set(0, 0, 0);
    viradhaRig.rightArm.rotation.set(0, 0, 0);
    viradhaRig.leftLeg.rotation.set(0, 0, 0);
    viradhaRig.rightLeg.rotation.set(0, 0, 0);
    viradhaX = VIRADHA_PIT_X;
    viradhaZ = VIRADHA_PIT_Z - 4.2;
    viradhaY = pitBaseY;
    cinematicCaption = 'एक ही प्रहार से धरती फोड़ दी!';
  };

  const system: RishiVillageViradhaSystem = {
    group,
    circleColliders,

    startMission(astrasUnlockedCount: number): boolean {
      if (astrasUnlockedCount < 5) {
        return false;
      }
      missionStartedOnce = true;
      if (phase === 'LOCKED' || phase === 'COMPLETE') {
        guardsDefeated = 0;
        setPhase('MESSENGER_AYODHYA');
      }
      return true;
    },

    acceptMessengerQuest(): void {
      if (phase === 'MESSENGER_AYODHYA') {
        soundEngine.speakDivineHindiVoice(
          'हे प्रभु! विराध राक्षस ने हमारे तपोवन में सभी पचास ऋषियों और उनकी पत्नियों को बंदी बना लिया है! शीघ्र हमारी रक्षा कीजिए!',
          { pitch: 0.92, rate: 0.92 }
        );
        setPhase('GO_TO_VILLAGE');
      }
    },

    triggerBossMove(
      move: ViradhaMoveKind,
      activeHeroId: PlayableHeroId,
      cb: ViradhaUpdateCallbacks
    ): boolean {
      if (phase !== 'BOSS_FIGHT' || activeMove !== null || moveCooldown > 0 || stageJumpTimer > 0) {
        return false;
      }
      lastHeroId = activeHeroId;
      activeMove = move;
      activeMoveTimer = 0;
      activeMoveImpactFired = false;
      activeMoveDuration = move === 'NECK_GRAB' ? 2.15 : move === 'GADA' ? 1.65 : 1.38;
      moveCooldown = 0.55;
      viradhaHitCount++;
      viradhaTelegraphTimer = 0;
      // Record real horizontal knockback vector from Hero -> Viradha so strikes push him away naturally
      const kdx = viradhaX - heroBasePos.x;
      const kdz = viradhaZ - heroBasePos.z;
      const kd = Math.hypot(kdx, kdz) || 1;
      knockbackDirX = kdx / kd;
      knockbackDirZ = kdz / kd;
      viradhaYaw = Math.atan2(-knockbackDirX, -knockbackDirZ);
      // Delay damage, shake, stun, shockwave & hit-stop until the EXACT visual strike frame in update()!
      if (move === 'GADA') {
        soundEngine.playGadaWhoosh(0.85);
        soundEngine.playCombatDialogue(
          activeHeroId === 'LAKSHMAN' ? 'LAKSHMAN' : 'RAM',
          'पापी विराध! आज तेरा अहंकार चूर हो जाएगा!'
        );
        cb.onNotice('Charging Golden Gada Strike!');
      } else if (move === 'NECK_GRAB') {
        soundEngine.playGadaWhoosh(1.15);
        soundEngine.playCombatDialogue(
          activeHeroId === 'LAKSHMAN' ? 'LAKSHMAN' : 'RAM',
          'छोड़ दे निर्दोष ऋषियों को दुष्ट राक्षस!'
        );
        cb.onNotice('Gala Pakad — Leaping Grapple!');
      } else {
        soundEngine.playGadaWhoosh(1.25);
        soundEngine.playCombatDialogue(
          activeHeroId === 'LAKSHMAN' ? 'LAKSHMAN' : 'RAM',
          'ले! यह महा-प्रहार झेल!'
        );
        cb.onNotice('Power X Strike!');
      }
      return true;
    },

    continueAfterBrahma(): void {
      if (phase === 'BRAHMA_APPEAR') {
        beginBurialFinisher();
      }
    },

    tryWeaponOrAstraHitAt(
      x: number,
      y: number,
      z: number,
      damage: number,
      isAstra: boolean,
      cb: ViradhaUpdateCallbacks
    ): boolean {
      // 1. Check Viradha Guard Rakshasas first (normal combat kills them!)
      if (phase === 'CLEAR_GUARDS') {
        for (let i = 0; i < guards.length; i++) {
          const g = guards[i];
          if (!g.alive) continue;
          const dist = Math.hypot(x - g.x, z - g.z);
          if (dist < 2.8 && Math.abs(y - (g.y + 1.4)) < 2.6) {
            g.hp -= damage;
            g.hpBarFill.scale.x = Math.max(0.01, g.hp / g.maxHp);
            cb.onSpawnBurst(g.x, g.y + 1.5, g.z, 'FIRE', 6);
            if (g.hp <= 0) {
              g.alive = false;
              g.root.visible = false;
              guardsDefeated++;
              soundEngine.playViradhaRoar(0.75);
              cb.onReward(45, 25);
              cb.onNotice(`Viradha Guard defeated (${guardsDefeated}/${GUARD_COUNT})`);
              if (guardsDefeated >= GUARD_COUNT) {
                setPhase('BOSS_FIGHT');
                soundEngine.playViradhaRoar(1.25);
                soundEngine.playCombatDialogue(
                  'VIRADHA',
                  'मूर्ख मानव! मेरे रक्षकों को मारकर तूने अपनी मौत बुला ली! आ, मेरी गदा का सामना कर!'
                );
                cb.onNotice('Viradha Rakshas enters the battle! Use X, Gada & Gala Pakad!');
              }
            }
            return true;
          }
        }
      }

      // 2. Viradha Boss is IMMUNE to Astras & Weapons — deflects with golden sparks!
      if ((phase === 'BOSS_FIGHT' || phase === 'CLEAR_GUARDS') && viradhaRig.root.visible) {
        const dist = Math.hypot(x - viradhaX, z - viradhaZ);
        if (dist < 3.8 && Math.abs(y - (viradhaY + 2.6)) < 4.2) {
          deflectTimer = 0.65;
          immunityNotice = isAstra
            ? 'विराध पर किसी अस्त्र का प्रभाव नहीं! (Immune to Astras)'
            : 'विराध पर किसी शस्त्र का प्रभाव नहीं! (Use X / Gada / Gala Pakad)';
          immunityNoticeTimer = 3.2;
          soundEngine.playViradhaRoar(0.85);
          cb.onSpawnBurst(viradhaX, viradhaY + 2.6, viradhaZ, 'GOLD', 8);
          if (phase === 'BOSS_FIGHT') {
            viradhaHitCount++;
            if (viradhaHitCount >= 4 && !activeMove) {
              triggerBrahmaManifestation(lastHeroId);
            }
          }
          return true;
        }
      }
      return false;
    },

    talkToNearestRishi(playerX: number, playerZ: number): string | null {
      // Check Ayodhya Messenger first
      const msgDist = Math.hypot(
        playerX - RISHI_MESSENGER_AYODHYA_POS.x,
        playerZ - RISHI_MESSENGER_AYODHYA_POS.z
      );
      if (msgDist < 8.5 && phase === 'MESSENGER_AYODHYA') {
        system.acceptMessengerQuest();
        return 'हे प्रभु! विराध राक्षस ने हमारे तपोवन में सभी 50 ऋषियों और उनकी पत्नियों को बंदी बना लिया है!';
      }

      // Check any Rishi or Rishipatni in the Ashram village using live walking positions
      let bestDist = 9.0;
      let speaker: ResidentAgent | null = null;
      for (let i = 0; i < residents.length; i++) {
        const r = residents[i];
        const d = Math.hypot(playerX - r.x, playerZ - r.z);
        if (d < bestDist) {
          bestDist = d;
          speaker = r;
        }
      }
      if (!speaker) return null;
      speaker.isTalkingTimer = 5.5;
      speaker.yaw = Math.atan2(playerX - speaker.x, playerZ - speaker.z);
      const line =
        phase === 'COMPLETE'
          ? 'जय श्री राम! आपने विराध को जीवित दफ़न कर हमारे तपोवन को मुक्त करा दिया!'
          : RISHI_CONVERSATION_LINES[Math.floor(Math.random() * RISHI_CONVERSATION_LINES.length)];
      soundEngine.speakDivineHindiVoice(line, {
        pitch: speaker.isWife ? 1.18 : speaker.isChild ? 1.32 : 0.94,
        rate: 0.95,
      });
      return line;
    },

    getGuidanceTarget(astrasUnlockedCount: number) {
      if (astrasUnlockedCount < 5 || phase === 'LOCKED' || phase === 'COMPLETE') {
        return null;
      }
      if (phase === 'MESSENGER_AYODHYA') {
        return {
          missionId: 'viradha_mukti',
          x: RISHI_MESSENGER_AYODHYA_POS.x,
          z: RISHI_MESSENGER_AYODHYA_POS.z,
          arrivalRadius: 7,
          colorHex: 0x34d399,
          isDeliverMode: false,
          quickAction: 'INTERACT' as const,
        };
      }
      return {
        missionId: 'viradha_mukti',
        x: VIRADHA_ARENA_X,
        z: VIRADHA_ARENA_Z + 12,
        arrivalRadius: 16,
        colorHex: phase === 'BOSS_FIGHT' ? 0xf43f5e : 0x34d399,
        isDeliverMode: false,
        quickAction: 'NONE' as const,
      };
    },

    isTimeFrozen(): boolean {
      return phase === 'BRAHMA_APPEAR';
    },

    isControlLocked(): boolean {
      return phase === 'BRAHMA_APPEAR' || phase === 'FINISHER_BURIAL' || activeMove !== null;
    },

    getPhase(): ViradhaMuktiPhase {
      return phase;
    },

    getTeleportPoint(astrasUnlockedCount: number): { x: number; z: number } {
      if (astrasUnlockedCount < 5 || phase === 'MESSENGER_AYODHYA') {
        return { x: RISHI_MESSENGER_AYODHYA_POS.x, z: RISHI_MESSENGER_AYODHYA_POS.z + 5 };
      }
      return { x: VIRADHA_ARENA_X, z: VIRADHA_ARENA_Z + 14 };
    },

    getCinematicCamera(
      playerX: number,
      playerY: number,
      playerZ: number,
      elapsed: number
    ): ViradhaCameraOverride | null {
      if (phase === 'BRAHMA_APPEAR') {
        const sway = Math.sin(elapsed * 0.42) * 1.45;
        return {
          position: new THREE.Vector3(heroBasePos.x + 6.4 + sway, viradhaBaseY + 3.7, heroBasePos.z + 6.9),
          lookAt: new THREE.Vector3(viradhaX, viradhaBaseY + 3.3, viradhaZ - 2.3),
          fov: 54,
          roll: Math.sin(elapsed * 0.32) * 0.015,
        };
      }

      if (activeMove !== null) {
        const t = Math.min(1, activeMoveTimer / Math.max(0.01, activeMoveDuration));
        if (activeMove === 'DHAKKA') {
          const punch = easeOutCubic(t);
          return {
            position: new THREE.Vector3(
              viradhaX + 6.8 - punch * 1.1,
              viradhaY + 1.85 + Math.sin(t * Math.PI) * 0.45,
              viradhaZ + 4.4 - punch * 0.6
            ),
            lookAt: new THREE.Vector3(viradhaX, viradhaY + 2.15, viradhaZ + 1.2 - punch * 1.2),
            fov: 58 - Math.sin(t * Math.PI) * 7,
            roll: -0.04 * Math.sin(t * Math.PI),
          };
        }
        if (activeMove === 'GADA') {
          const ang = -0.82 + easeInOutQuad(t) * 1.65;
          const impactZoom = t > 0.44 && t < 0.72 ? 10 : 0;
          return {
            position: new THREE.Vector3(
              viradhaX + Math.sin(ang) * 8.4,
              viradhaY + 5.1 - easeOutCubic(t) * 2.5,
              viradhaZ + Math.cos(ang) * 7.8
            ),
            lookAt: new THREE.Vector3(viradhaX, viradhaY + 2.55, viradhaZ + 0.5),
            fov: 62 - impactZoom,
            roll: (t > 0.45 ? 0.06 : -0.04) * Math.sin(t * Math.PI),
          };
        }
        // NECK_GRAB — intense close-up shoulder-level Dutch angle snapping back for the slam
        const slamZoom = t > 0.72 ? easeOutCubic((t - 0.72) / 0.28) : 0;
        return {
          position: new THREE.Vector3(
            viradhaX - 4.7 - slamZoom * 2.4,
            viradhaY + 3.0 - slamZoom * 0.9,
            viradhaZ + 3.4 + slamZoom * 1.6
          ),
          lookAt: new THREE.Vector3(viradhaX, viradhaY + 2.85 - slamZoom * 1.2, viradhaZ + 0.2),
          fov: 52 + slamZoom * 12,
          roll: -0.055 * (1 - slamZoom),
        };
      }

      if (phase === 'FINISHER_BURIAL') {
        if (finisherStage === 'SPLIT_EARTH') {
          const u = Math.min(1, finisherTimer / 2.9);
          // Worm's-eye low heroic angle rising to reveal fractured radial fissures
          const pull = u > 0.48 ? easeOutCubic((u - 0.48) / 0.52) : 0;
          return {
            position: new THREE.Vector3(
              VIRADHA_PIT_X + 7.2 + pull * 3.8,
              pitBaseY + 1.35 + pull * 3.9,
              VIRADHA_PIT_Z + 7.0 + pull * 3.2
            ),
            lookAt: new THREE.Vector3(VIRADHA_PIT_X, pitBaseY + 0.9 + (1 - pull) * 1.2, VIRADHA_PIT_Z),
            fov: 56 + pull * 10,
            roll: u > 0.45 && u < 0.62 ? 0.055 : 0,
          };
        }
        if (finisherStage === 'GADA_KO') {
          const u = Math.min(1, finisherTimer / 2.8);
          const ang = -0.75 + easeInOutQuad(u) * 1.4;
          const slamSnap = u > 0.48 && u < 0.72 ? 1 : 0;
          return {
            position: new THREE.Vector3(
              VIRADHA_PIT_X + Math.sin(ang) * 7.6 - (slamSnap ? 1.4 : 0),
              pitBaseY + 3.8 - u * 1.5,
              VIRADHA_PIT_Z - 2.6 + Math.cos(ang) * 4.8
            ),
            lookAt: new THREE.Vector3(VIRADHA_PIT_X, pitBaseY + 1.7, VIRADHA_PIT_Z - 4.2),
            fov: slamSnap ? 49 : 58,
            roll: slamSnap ? -0.07 : 0.02,
          };
        }
        if (finisherStage === 'LIFT_AND_THROW') {
          const u = Math.min(1, finisherTimer / 4.2);
          // Crane shot following squat heave -> step carry -> side profile parabolic chasm toss
          const pan = easeInOutQuad(u);
          return {
            position: new THREE.Vector3(
              VIRADHA_PIT_X + 8.8 - pan * 2.2,
              pitBaseY + 2.4 + pan * 4.4,
              VIRADHA_PIT_Z - 2.8 + pan * 8.6
            ),
            lookAt: new THREE.Vector3(
              VIRADHA_PIT_X,
              pitBaseY + (u > 0.72 ? 0.4 : 2.6),
              VIRADHA_PIT_Z - 3.0 + pan * 3.0
            ),
            fov: u > 0.72 ? 64 : 56,
            roll: 0,
          };
        }
        // KICK_SEAL — low dramatic silhouette behind kick rising to triumphant wide pullback
        const u = Math.min(1, finisherTimer / 3.2);
        const rise = u > 0.45 ? easeOutCubic((u - 0.45) / 0.55) : 0;
        return {
          position: new THREE.Vector3(
            VIRADHA_PIT_X - 6.8 - rise * 4.8,
            pitBaseY + 1.5 + rise * 5.2,
            VIRADHA_PIT_Z + 6.8 + rise * 4.4
          ),
          lookAt: new THREE.Vector3(VIRADHA_PIT_X, pitBaseY + 0.85, VIRADHA_PIT_Z),
          fov: 55 + rise * 9,
          roll: u > 0.32 && u < 0.48 ? 0.06 : 0,
        };
      }

      void playerX;
      void playerY;
      void playerZ;
      return null;
    },

    getHeroPoseOverride(playerX: number, playerY: number, playerZ: number): ViradhaHeroPoseOverride | null {
      const yawToViradha = Math.atan2(viradhaX - playerX, viradhaZ - playerZ);

      if (phase === 'BRAHMA_APPEAR') {
        return {
          x: heroBasePos.x,
          y: viradhaBaseY,
          z: heroBasePos.z,
          yaw: Math.atan2(viradhaX - heroBasePos.x, viradhaZ - 3.6 - heroBasePos.z),
          hipY: 0.93,
          torsoX: -0.06,
          torsoY: 0,
          torsoZ: 0,
          leftArmX: -1.1,
          rightArmX: -1.1,
          leftArmZ: 0.25,
          rightArmZ: -0.25,
          leftElbow: -0.95,
          rightElbow: -0.95,
          leftHip: 0,
          rightHip: 0,
          leftKnee: 0.08,
          rightKnee: 0.08,
          showGada: false,
        };
      }

      if (activeMove !== null) {
        const t = Math.min(1, activeMoveTimer / Math.max(0.01, activeMoveDuration));
        if (activeMove === 'DHAKKA') {
          // Wind-up pull back (0..0.32) -> Explosive lunging two-palm thrust along real Hero->Viradha axis
          const lunge = t < 0.3 ? -0.18 * (t / 0.3) : t < 0.55 ? easeOutCubic((t - 0.3) / 0.25) : 1 - (t - 0.55) / 0.45;
          const targetHx = viradhaX - knockbackDirX * 2.3;
          const targetHz = viradhaZ - knockbackDirZ * 2.3;
          return {
            x: THREE.MathUtils.lerp(heroBasePos.x, targetHx, Math.max(-0.15, lunge) * 0.85),
            y: groundHeightAt(targetHx, targetHz),
            z: THREE.MathUtils.lerp(heroBasePos.z, targetHz, Math.max(-0.15, lunge) * 0.85),
            yaw: yawToViradha,
            hipY: 0.84,
            torsoX: 0.45 * lunge,
            torsoY: 0,
            torsoZ: 0,
            leftArmX: t < 0.3 ? -0.4 : -1.62 * Math.max(0, lunge),
            rightArmX: t < 0.3 ? -0.4 : -1.62 * Math.max(0, lunge),
            leftArmZ: -0.08,
            rightArmZ: 0.08,
            leftElbow: t < 0.3 ? -1.4 : -0.1,
            rightElbow: t < 0.3 ? -1.4 : -0.1,
            leftHip: -0.52 * lunge,
            rightHip: 0.48 * lunge,
            leftKnee: 0.52 * Math.max(0, lunge),
            rightKnee: 0.14,
            showGada: false,
          };
        }
        if (activeMove === 'GADA') {
          // Heroic airborne leap & overhead Gada wind-up (0..0.46) -> devastating vertical slam (0.46..0.68)
          const airY = t < 0.62 ? Math.sin((t / 0.62) * Math.PI) * 1.45 : 0;
          const swing =
            t < 0.45
              ? THREE.MathUtils.lerp(-0.4, -2.85, easeInOutQuad(t / 0.45))
              : t < 0.62
                ? THREE.MathUtils.lerp(-2.85, -0.35, easeInCubic((t - 0.45) / 0.17))
                : THREE.MathUtils.lerp(-0.35, -0.9, (t - 0.62) / 0.38);
          return {
            x: heroBasePos.x,
            y: viradhaBaseY + airY,
            z: THREE.MathUtils.lerp(heroBasePos.z, viradhaZ + 2.65, easeOutCubic(Math.min(1, t * 1.5)) * 0.78),
            yaw: yawToViradha,
            hipY: t > 0.58 ? 0.8 : 0.92,
            torsoX: t > 0.48 ? 0.44 : -0.26,
            torsoY: 0.22 * (1 - t),
            torsoZ: 0,
            leftArmX: swing * 0.72,
            rightArmX: swing,
            leftArmZ: 0.18,
            rightArmZ: -0.18,
            leftElbow: -0.3,
            rightElbow: -0.15,
            leftHip: -0.38,
            rightHip: 0.35,
            leftKnee: 0.42,
            rightKnee: 0.24,
            showGada: true,
          };
        }
        // NECK_GRAB — Leap onto chest (0..0.28), furious choking shake (0.28..0.72), overhead slam (0.72..1.0)
        const grabIn = easeOutCubic(Math.min(1, t / 0.28));
        const slamDown = t > 0.72 ? easeInCubic((t - 0.72) / 0.28) : 0;
        const shake = t >= 0.28 && t <= 0.72 ? Math.sin((t - 0.28) * Math.PI * 12) * 0.18 : 0;
        const gx = viradhaX - knockbackDirX * (1.75 - slamDown * 0.35);
        const gz = viradhaZ - knockbackDirZ * (1.75 - slamDown * 0.35);
        return {
          x: gx,
          y: groundHeightAt(gx, gz) + (1 - slamDown) * 1.35 * grabIn,
          z: gz,
          yaw: Math.atan2(knockbackDirX, knockbackDirZ),
          hipY: slamDown > 0.5 ? 0.78 : 0.9,
          torsoX: 0.18 + shake + slamDown * 0.35,
          torsoY: shake * 2.2,
          torsoZ: 0,
          leftArmX: -1.72 + slamDown * 0.95,
          rightArmX: -1.72 + slamDown * 0.95,
          leftArmZ: 0.18,
          rightArmZ: -0.18,
          leftElbow: -0.52,
          rightElbow: -0.52,
          leftHip: -0.68 * (1 - slamDown),
          rightHip: -0.52 * (1 - slamDown),
          leftKnee: 0.92 * (1 - slamDown) + 0.3 * slamDown,
          rightKnee: 0.78 * (1 - slamDown) + 0.2 * slamDown,
          showGada: false,
        };
      }

      if (phase === 'FINISHER_BURIAL') {
        if (finisherStage === 'SPLIT_EARTH') {
          const u = Math.min(1, finisherTimer / 2.9);
          // 0..0.46 leap & high knee raise -> 0.46..0.56 explosive single-foot stomp -> crouch landing & rise
          const leapY = u < 0.5 ? Math.sin((u / 0.5) * Math.PI) * 2.2 : 0;
          const stompDown = u < 0.42 ? -1.65 * easeOutCubic(u / 0.42) : THREE.MathUtils.lerp(-1.65, 0.08, easeInCubic((u - 0.42) / 0.14));
          const crouch = u >= 0.5 && u < 0.72 ? 0.7 : 0.92;
          return {
            x: VIRADHA_PIT_X,
            y: pitBaseY + leapY,
            z: VIRADHA_PIT_Z + 3.8,
            yaw: Math.PI,
            hipY: u >= 0.5 ? crouch : 0.96,
            torsoX: u >= 0.5 ? 0.36 * (1 - (u - 0.5) * 1.4) : -0.18,
            torsoY: 0,
            torsoZ: 0,
            leftArmX: u < 0.46 ? -1.1 : -0.55,
            rightArmX: u < 0.46 ? -1.1 : -0.55,
            leftArmZ: -0.55,
            rightArmZ: 0.55,
            leftElbow: -0.5,
            rightElbow: -0.5,
            leftHip: 0,
            rightHip: stompDown,
            leftKnee: u >= 0.5 && u < 0.72 ? 0.55 : 0.12,
            rightKnee: u < 0.44 ? 1.35 * easeOutCubic(u / 0.44) : 0.15,
            showGada: false,
          };
        }
        if (finisherStage === 'GADA_KO') {
          const u = Math.min(1, finisherTimer / 2.8);
          const airY = u >= 0.25 && u < 0.56 ? Math.sin(((u - 0.25) / 0.31) * Math.PI) * 1.2 : 0;
          const swing =
            u < 0.44
              ? THREE.MathUtils.lerp(-0.4, -2.9, easeInOutQuad(u / 0.44))
              : u < 0.56
                ? THREE.MathUtils.lerp(-2.9, -0.35, easeInCubic((u - 0.44) / 0.12))
                : THREE.MathUtils.lerp(-0.35, -0.8, (u - 0.56) / 0.44);
          return {
            x: VIRADHA_PIT_X,
            y: pitBaseY + airY,
            z: THREE.MathUtils.lerp(VIRADHA_PIT_Z - 0.6, VIRADHA_PIT_Z - 1.9, easeOutCubic(Math.min(1, u * 2))),
            yaw: Math.PI,
            hipY: u >= 0.54 && u < 0.78 ? 0.8 : 0.91,
            torsoX: u >= 0.5 ? 0.42 : -0.24,
            torsoY: 0,
            torsoZ: 0,
            leftArmX: swing * 0.7,
            rightArmX: swing,
            leftArmZ: 0.2,
            rightArmZ: -0.2,
            leftElbow: -0.25,
            rightElbow: -0.14,
            leftHip: -0.4,
            rightHip: 0.36,
            leftKnee: 0.42,
            rightKnee: 0.2,
            showGada: true,
          };
        }
        if (finisherStage === 'LIFT_AND_THROW') {
          const u = Math.min(1, finisherTimer / 4.2);
          // 0..0.28 deep squat grapple -> 0.28..0.46 heavy heave overhead -> 0.46..0.72 step carry -> 0.72..1.0 explosive toss!
          const lift = u < 0.22 ? 0 : u < 0.44 ? easeOutBack((u - 0.22) / 0.22) : 1;
          const walkT = u < 0.42 ? 0 : Math.min(1, (u - 0.42) / 0.32);
          const stride = u >= 0.42 && u < 0.74 ? Math.sin(walkT * Math.PI * 4) * 0.32 : 0;
          const hz = THREE.MathUtils.lerp(VIRADHA_PIT_Z - 3.3, VIRADHA_PIT_Z + 1.8, easeInOutQuad(walkT));
          const throwT = u > 0.72 ? easeOutCubic((u - 0.72) / 0.28) : 0;
          return {
            x: VIRADHA_PIT_X,
            y: pitBaseY,
            z: hz,
            yaw: u > 0.34 ? 0 : Math.PI,
            hipY: u < 0.24 ? 0.58 : u < 0.4 ? THREE.MathUtils.lerp(0.58, 0.93, (u - 0.24) / 0.16) : 0.93,
            torsoX: u < 0.24 ? 0.52 : u > 0.72 ? 0.42 * throwT : -0.14,
            torsoY: 0,
            torsoZ: 0,
            leftArmX: u > 0.72 ? THREE.MathUtils.lerp(-2.75, -1.05, throwT) : -2.75 * lift,
            rightArmX: u > 0.72 ? THREE.MathUtils.lerp(-2.75, -1.05, throwT) : -2.75 * lift,
            leftArmZ: -0.22,
            rightArmZ: 0.22,
            leftElbow: u < 0.24 ? -0.9 : -0.22,
            rightElbow: u < 0.24 ? -0.9 : -0.22,
            leftHip: u < 0.24 ? -0.78 : stride,
            rightHip: u < 0.24 ? -0.78 : -stride,
            leftKnee: u < 0.24 ? 1.15 : Math.abs(stride) * 0.45,
            rightKnee: u < 0.24 ? 1.15 : Math.abs(stride) * 0.45,
            showGada: false,
          };
        }
        // KICK_SEAL — wind leg back, snap mighty kick sealing both soil mounds shut!
        const u = Math.min(1, finisherTimer / 3.2);
        const windup = u < 0.28 ? easeInOutQuad(u / 0.28) : 0;
        const kick =
          u >= 0.28 && u < 0.44
            ? easeOutCubic((u - 0.28) / 0.16)
            : u >= 0.44 && u < 0.7
              ? 1 - (u - 0.44) / 0.26
              : 0;
        return {
          x: VIRADHA_PIT_X,
          y: pitBaseY,
          z: VIRADHA_PIT_Z + 4.35,
          yaw: Math.PI,
          hipY: 0.91,
          torsoX: 0.15 * windup - 0.26 * kick,
          torsoY: -0.2 * windup + 0.32 * kick,
          torsoZ: 0,
          leftArmX: 0.35 * kick - 0.25 * windup,
          rightArmX: -0.95 * kick + 0.4 * windup,
          leftArmZ: -0.3,
          rightArmZ: 0.3,
          leftElbow: -0.4,
          rightElbow: -0.4,
          leftHip: 0,
          rightHip: 0.65 * windup - 1.78 * kick,
          leftKnee: 0.12,
          rightKnee: 0.55 * windup + 0.08 * kick,
          showGada: false,
        };
      }

      void playerY;
      void playerZ;
      return null;
    },

    update(
      dt: number,
      elapsed: number,
      playerX: number,
      playerY: number,
      playerZ: number,
      activeHeroId: PlayableHeroId,
      astrasUnlockedCount: number,
      callbacks: ViradhaUpdateCallbacks
    ): void {
      lastHeroId = activeHeroId;

      // Unlock messenger quest automatically once all 5 Divine Astras are gathered!
      if (astrasUnlockedCount >= 5 && phase === 'LOCKED') {
        phase = 'MESSENGER_AYODHYA';
        if (!missionStartedOnce) {
          missionStartedOnce = true;
          callbacks.onNotice('5/5 Astras! Rishi Messenger arrived in Ayodhya — Mission "Viradha Mukti" Unlocked!');
        }
      }

      moveCooldown = Math.max(0, moveCooldown - dt);
      if (deflectTimer > 0) {
        deflectTimer = Math.max(0, deflectTimer - dt);
        viradhaRig.deflectShield.visible = true;
        (viradhaRig.deflectShield.material as THREE.MeshBasicMaterial).opacity =
          Math.min(0.45, deflectTimer * 0.8);
        viradhaRig.deflectShield.rotation.y += dt * 4.5;
      } else {
        viradhaRig.deflectShield.visible = false;
        (viradhaRig.deflectShield.material as THREE.MeshBasicMaterial).opacity = 0;
      }
      if (immunityNoticeTimer > 0) {
        immunityNoticeTimer -= dt;
        if (immunityNoticeTimer <= 0) immunityNotice = null;
      }

      // Freeze world animations cleanly during Lord Brahma's time-freeze revelation!
      const frozen = phase === 'BRAHMA_APPEAR';

      // Distance-cull ALL Tapovan living details beyond 360m so Ayodhya & rest of world stay silky smooth!
      const distToTapovan = Math.hypot(playerX - cx, playerZ - cz);
      const activeBossHere =
        phase === 'CLEAR_GUARDS' ||
        phase === 'BOSS_FIGHT' ||
        phase === 'BRAHMA_APPEAR' ||
        phase === 'FINISHER_BURIAL';
      detailGroup.visible = distToTapovan < 360 || activeBossHere;

      // Animate Yagya flames only when visible
      if (!frozen && detailGroup.visible) {
        for (let i = 0; i < yagyaFlames.length; i++) {
          const f = yagyaFlames[i];
          const flicker = 0.88 + Math.sin(elapsed * 11 + i * 2.1) * 0.16;
          f.scale.set(flicker, 0.92 + Math.cos(elapsed * 9 + i) * 0.22, flicker);
        }
      }

      // Animate Messenger Beacon in Ayodhya
      messengerBeacon.visible = phase === 'MESSENGER_AYODHYA';
      if (messengerBeacon.visible) {
        const s = 1 + Math.sin(elapsed * 4.2) * 0.16;
        messengerBeacon.scale.set(s, s, 1);
        messengerRig.leftArm.rotation.x = -2.2 + Math.sin(elapsed * 8) * 0.35;
        messengerRig.rightArm.rotation.x = -2.2 - Math.sin(elapsed * 8) * 0.35;
      } else {
        messengerRig.leftArm.rotation.x = -0.95;
        messengerRig.rightArm.rotation.x = -0.95;
      }

      // Animate 50 Rishis, 50 Wives & 10 Children only when reasonably near Tapovan!
      const nearVillage = distToTapovan < 165;
      if (!frozen && nearVillage) {
        const captured =
          phase === 'MESSENGER_AYODHYA' ||
          phase === 'GO_TO_VILLAGE' ||
          phase === 'CLEAR_GUARDS' ||
          phase === 'BOSS_FIGHT';
        const cheering = phase === 'COMPLETE';
        const canRoamFree = !captured && !cheering;

        // Ambient respectful Tapovan chanting / chatting voice when hero visits near sages
        if (nearVillage && canRoamFree && !('__tapovanChatterCooldown' in group.userData)) {
          group.userData.__tapovanChatterCooldown = 3.5;
          group.userData.__tapovanChatterIdx = 0;
        }
        if (nearVillage && canRoamFree) {
          group.userData.__tapovanChatterCooldown -= dt;
          if (group.userData.__tapovanChatterCooldown <= 0) {
            group.userData.__tapovanChatterCooldown = 14 + rng() * 10;
            // Pick closest visible resident to speak naturally
            let closest: ResidentAgent | null = null;
            let bestD = 32;
            for (let i = 0; i < residents.length; i++) {
              const cand = residents[i];
              const d = Math.hypot(playerX - cand.x, playerZ - cand.z);
              if (d < bestD) {
                bestD = d;
                closest = cand;
              }
            }
            if (closest) {
              const idx = group.userData.__tapovanChatterIdx % AMBIENT_TAPOVAN_CHATTER.length;
              group.userData.__tapovanChatterIdx = idx + 1;
              closest.isTalkingTimer = 4.6;
              closest.waitTimer = Math.max(closest.waitTimer, 4.6);
              soundEngine.speakDivineHindiVoice(AMBIENT_TAPOVAN_CHATTER[idx], {
                pitch: closest.isWife ? 1.15 : closest.isChild ? 1.3 : 0.92,
                rate: 0.92,
              });
            }
          }
        }

        const isClearOfObstacles = (tx: number, tz: number) => {
          for (let ci = 0; ci < circleColliders.length; ci++) {
            const c = circleColliders[ci];
            if (Math.hypot(tx - c.x, tz - c.z) < c.r + 1.1) return false;
          }
          return true;
        };

        for (let i = 0; i < residents.length; i++) {
          const r = residents[i];
          if (r.isTalkingTimer > 0) r.isTalkingTimer = Math.max(0, r.isTalkingTimer - dt);

          // Animated mouth movement when speaking or chanting
          const isSpeaking = r.isTalkingTimer > 0 || (r.isChild && nearVillage);
          r.mouth.scale.y = isSpeaking
            ? 0.95 + Math.abs(Math.sin(elapsed * 13 + r.phase)) * 1.45
            : 1.0;

          if (r.isChild) {
            // Seated Gurukul students gently sway, recite & nod over open Granths
            r.head.rotation.x = 0.22 + Math.sin(elapsed * 2.4 + r.phase) * 0.14;
            r.head.rotation.y = Math.sin(elapsed * 1.1 + r.phase) * 0.1;
            r.body.rotation.x = 0.08 + Math.sin(elapsed * 1.8 + r.phase) * 0.04;
            r.leftElbow.rotation.x = -0.82 + Math.sin(elapsed * 2.1 + r.phase) * 0.06;
            r.rightElbow.rotation.x = -0.82 - Math.sin(elapsed * 2.1 + r.phase) * 0.06;
            continue;
          }

          const expDamp = Math.exp(-9 * dt);
          if (captured) {
            // Huddled gently trembling while awaiting rescue
            r.head.rotation.y = Math.sin(elapsed * 2.2 + r.phase) * 0.22;
            r.leftLeg.hip.rotation.x *= expDamp;
            r.rightLeg.hip.rotation.x *= expDamp;
            r.leftLeg.knee.rotation.x *= expDamp;
            r.rightLeg.knee.rotation.x *= expDamp;
            r.leftArm.rotation.x = -1.55;
            r.rightArm.rotation.x = -1.55;
            r.leftElbow.rotation.x = -0.7;
            r.rightElbow.rotation.x = -0.7;
            continue;
          }

          if (cheering) {
            // Joyous clapping & jumping after Viradha Mukti!
            r.leftArm.rotation.x = -2.45 + Math.sin(elapsed * 6 + r.phase) * 0.28;
            r.rightArm.rotation.x = -2.45 - Math.sin(elapsed * 6 + r.phase) * 0.28;
            r.leftElbow.rotation.x = -0.2;
            r.rightElbow.rotation.x = -0.2;
            r.group.position.y = r.baseY + Math.abs(Math.sin(elapsed * 4.5 + r.phase)) * 0.22;
            r.leftLeg.hip.rotation.x = 0;
            r.rightLeg.hip.rotation.x = 0;
            continue;
          }

          // Natural articulated strolling & chatting around Tapovan
          if (r.canWalk && r.isTalkingTimer <= 0 && nearVillage) {
            r.waitTimer -= dt;
            if (r.waitTimer <= 0) {
              for (let attempt = 0; attempt < 5; attempt++) {
                const a = rng() * Math.PI * 2;
                const dist = 3.5 + rng() * 11;
                const tx = r.homeX + Math.cos(a) * dist;
                const tz = r.homeZ + Math.sin(a) * dist;
                if (isClearOfObstacles(tx, tz)) {
                  r.targetX = tx;
                  r.targetZ = tz;
                  break;
                }
              }
              r.waitTimer = 5.0 + rng() * 6.5;
            }

            const dx = r.targetX - r.x;
            const dz = r.targetZ - r.z;
            const d = Math.hypot(dx, dz);
            if (d > 0.35) {
              const step = Math.min(d, r.walkSpeed * dt);
              const nx = r.x + (dx / d) * step;
              const nz = r.z + (dz / d) * step;
              r.x = nx;
              r.z = nz;
              r.baseY = groundHeightAt(r.x, r.z);
              const desiredYaw = Math.atan2(dx, dz);
              let diff = desiredYaw - r.yaw;
              while (diff > Math.PI) diff -= Math.PI * 2;
              while (diff < -Math.PI) diff += Math.PI * 2;
              r.yaw += diff * (1 - Math.exp(-5.6 * dt));
              r.phase += dt * 4.8 * (r.walkSpeed / 1.05);

              // Smooth 2-segment human stride with grounded pelvis drop (legs attached inside body!)
              const stride = Math.sin(r.phase);
              const hipAmp = r.isWife ? 0.28 : 0.42;
              const lHip = stride * hipAmp;
              const rHip = -lHip;
              r.leftLeg.hip.rotation.x = lHip;
              r.rightLeg.hip.rotation.x = rHip;
              r.leftLeg.knee.rotation.x = Math.max(0, Math.sin(r.phase + 1.1)) * (r.isWife ? 0.36 : 0.52);
              r.rightLeg.knee.rotation.x = Math.max(0, Math.sin(r.phase + Math.PI + 1.1)) * (r.isWife ? 0.36 : 0.52);
              r.leftArm.rotation.x = -stride * 0.32;
              r.rightArm.rotation.x = stride * 0.32;
              r.leftArm.rotation.y *= expDamp;
              r.rightArm.rotation.y *= expDamp;
              r.leftArm.rotation.z *= expDamp;
              r.rightArm.rotation.z *= expDamp;
              r.leftElbow.rotation.x = -0.24 - Math.max(0, -stride) * 0.28;
              r.rightElbow.rotation.x = -0.24 - Math.max(0, stride) * 0.28;
              r.group.position.set(r.x, r.baseY, r.z);
              r.group.rotation.y = r.yaw;
              const baseHipY = r.isWife ? 0.785 : 0.852;
              const stanceDrop = (r.isWife ? 0.73 : 0.79) * (1 - Math.cos(Math.abs(lHip) * 0.75));
              r.body.position.y = baseHipY - stanceDrop;
              r.body.rotation.z = stride * 0.032;
              r.head.rotation.y = Math.sin(elapsed * 0.8 + r.phase) * 0.1;
              continue;
            }
          }

          // Idle / Praying / Conversing pose with natural hand gestures & head nods
          r.leftLeg.hip.rotation.x *= expDamp;
          r.rightLeg.hip.rotation.x *= expDamp;
          r.leftLeg.knee.rotation.x *= expDamp;
          r.rightLeg.knee.rotation.x *= expDamp;
          r.body.rotation.z *= expDamp;
          r.group.position.set(r.x, r.baseY, r.z);
          r.group.rotation.y = r.yaw;
          r.body.position.y = (r.isWife ? 0.785 : 0.852) + Math.sin(elapsed * 2.0 + r.phase) * 0.01;

          if (r.isTalkingTimer > 0) {
            // Expressive conversational speaking gestures
            r.leftArm.rotation.x = -0.78 + Math.sin(elapsed * 4.5 + r.phase) * 0.22;
            r.rightArm.rotation.x = -0.92 + Math.cos(elapsed * 5.1 + r.phase) * 0.26;
            r.leftElbow.rotation.x = -0.65 + Math.sin(elapsed * 3.8) * 0.2;
            r.rightElbow.rotation.x = -0.78 + Math.cos(elapsed * 4.2) * 0.22;
            r.head.rotation.x = Math.sin(elapsed * 3.2 + r.phase) * 0.1;
            r.head.rotation.y = Math.cos(elapsed * 2.1 + r.phase) * 0.16;
          } else {
            // Gentle namaste / aahuti offering prayer at the sacred Yagya Kunds
            const prayer = Math.sin(elapsed * 1.45 + r.phase) * 0.08;
            r.leftArm.rotation.set(-0.85 + prayer, 0.22, -0.14);
            r.rightArm.rotation.set(-0.85 + prayer, -0.22, 0.14);
            r.leftElbow.rotation.x = -0.92;
            r.rightElbow.rotation.x = -0.92;
            r.head.rotation.x = 0.06 + prayer * 0.6;
            r.head.rotation.y = Math.sin(elapsed * 0.65 + r.phase) * 0.18;
          }
        }
      }

      // Animate Articulated Quadruped Farm Animals & Wildlife (walking, grazing, knee flex & voices!)
      if (!frozen && nearVillage) {
        for (let i = 0; i < animals.length; i++) {
          const a = animals[i];
          if (a.callTiltTimer > 0) a.callTiltTimer = Math.max(0, a.callTiltTimer - dt);
          a.waitTimer -= dt;
          if (a.waitTimer <= 0) {
            const ang = rng() * Math.PI * 2;
            const dist = a.kind === 'BUFFALO' ? 5 + rng() * 19 : 4 + rng() * 16;
            a.targetX = a.homeX + Math.cos(ang) * dist;
            a.targetZ = a.homeZ + Math.sin(ang) * dist;
            a.waitTimer = a.kind === 'BUFFALO' ? 4.2 + rng() * 6.5 : 3.2 + rng() * 5.2;
            if (a.kind === 'BUFFALO') {
              a.isGalloping = dist > 16.5 && rng() < 0.42;
            }
          }
          const dx = a.targetX - a.x;
          const dz = a.targetZ - a.z;
          const d = Math.hypot(dx, dz);

          // Real animated pashu.glb/Bull.gltf driven strictly by its own 13 skeletal animation clips!
          if (a.kind === 'BUFFALO') {
            if (d > 0.65 && a.callTiltTimer <= 0) {
              const moveSpd = a.isGalloping ? a.speed * 2.5 : a.speed;
              const step = Math.min(d, moveSpd * dt);
              a.x += (dx / d) * step;
              a.z += (dz / d) * step;
              const desiredYaw = Math.atan2(dx, dz);
              let yDiff = desiredYaw - a.yaw;
              while (yDiff > Math.PI) yDiff -= Math.PI * 2;
              while (yDiff < -Math.PI) yDiff += Math.PI * 2;
              a.yaw += yDiff * Math.min(1, dt * (a.isGalloping ? 5.8 : 4.2));
              a.baseY = groundHeightAt(a.x, a.z);
              a.root.position.set(a.x, a.baseY, a.z);
              a.root.rotation.y = a.yaw;
              a.bullRig?.setState(a.isGalloping ? 'Gallop' : 'Walk', a.isGalloping ? 1.08 : 0.92);
            } else if (a.callTiltTimer > 0) {
              a.bullRig?.setState('Attack_Headbutt', 1.0);
            } else {
              a.isGalloping = false;
              a.idleClipTimer = (a.idleClipTimer ?? 4) - dt;
              if (a.idleClipTimer <= 0) {
                const idlePool: BullAnimState[] = ['Eating', 'Idle', 'Idle_2', 'Idle_Headlow'];
                a.idleClipChoice = idlePool[Math.floor(rng() * idlePool.length)];
                a.idleClipTimer = a.idleClipChoice === 'Eating' ? 5.8 + rng() * 3.0 : 3.4 + rng() * 3.2;
              }
              a.bullRig?.setState(a.idleClipChoice ?? 'Eating', 1.0);
            }
            a.bullRig?.update(dt);
          } else if (d > 0.6) {
            const step = Math.min(d, a.speed * dt);
            a.x += (dx / d) * step;
            a.z += (dz / d) * step;
            const desiredYaw = Math.atan2(dx, dz);
            let yDiff = desiredYaw - a.yaw;
            while (yDiff > Math.PI) yDiff -= Math.PI * 2;
            while (yDiff < -Math.PI) yDiff += Math.PI * 2;
            a.yaw += yDiff * Math.min(1, dt * 4.6);

            a.phase += dt * (a.kind === 'RABBIT' ? 11 : a.kind === 'DEER' ? 8.2 : 5.6);
            a.baseY = groundHeightAt(a.x, a.z);
            const hop = a.kind === 'RABBIT' ? Math.abs(Math.sin(a.phase)) * 0.28 : 0;
            a.root.position.set(a.x, a.baseY + hop, a.z);
            a.root.rotation.y = a.yaw;

            // Articulated diagonal quadruped gait with realistic knee flexion during swing!
            const amp = a.kind === 'DEER' ? 0.52 : a.kind === 'RABBIT' ? 0.65 : 0.36;
            const sw0 = Math.sin(a.phase);
            const sw1 = Math.sin(a.phase + Math.PI);
            // LF & RH pair
            a.legs[0].hip.rotation.x = sw0 * amp;
            a.legs[0].knee.rotation.x = Math.max(0, Math.cos(a.phase)) * 0.42;
            a.legs[3].hip.rotation.x = sw0 * amp;
            a.legs[3].knee.rotation.x = -Math.max(0, Math.cos(a.phase)) * 0.36;
            // RF & LH opposite pair
            a.legs[1].hip.rotation.x = sw1 * amp;
            a.legs[1].knee.rotation.x = Math.max(0, Math.cos(a.phase + Math.PI)) * 0.42;
            a.legs[2].hip.rotation.x = sw1 * amp;
            a.legs[2].knee.rotation.x = -Math.max(0, Math.cos(a.phase + Math.PI)) * 0.36;

            // Gentle neck lift while walking (or tilt up when mooing/calling!)
            const targetNeckX = a.callTiltTimer > 0 ? -0.35 : Math.sin(a.phase * 0.5) * 0.08;
            a.neck.rotation.x += (targetNeckX - a.neck.rotation.x) * Math.min(1, dt * 6);
            a.head.rotation.x = a.callTiltTimer > 0 ? -0.22 : Math.cos(a.phase) * 0.06;
            a.body.rotation.x = Math.sin(a.phase * 2) * 0.024;
          } else {
            // Relaxed legs & realistic grass-grazing neck bow while standing
            for (let li = 0; li < a.legs.length; li++) {
              a.legs[li].hip.rotation.x *= 0.85;
              a.legs[li].knee.rotation.x *= 0.85;
            }
            const grazeWave =
              a.callTiltTimer > 0
                ? -0.38
                : Math.sin(elapsed * 0.55 + a.grazePhase) > 0.1
                ? 0.52 + Math.sin(elapsed * 2.4 + a.grazePhase) * 0.08
                : 0.02;
            a.neck.rotation.x += (grazeWave - a.neck.rotation.x) * Math.min(1, dt * 3.2);
            a.head.rotation.y = Math.sin(elapsed * 0.9 + a.grazePhase) * 0.22;
            a.body.rotation.x *= 0.9;
          }
          if (a.tail) a.tail.rotation.z = Math.sin(elapsed * 3.8 + a.phase) * 0.38;

          // Audible Cow, Buffalo & Goat voices when player is close!
          if (a.kind === 'COW' || a.kind === 'BUFFALO' || a.kind === 'GOAT') {
            a.voiceTimer -= dt;
            if (a.voiceTimer <= 0) {
              a.voiceTimer = 8 + rng() * 11;
              const pDist = Math.hypot(playerX - a.x, playerZ - a.z);
              if (pDist < 62) {
                a.callTiltTimer = 1.6;
                const vol = Math.max(0.22, 0.78 * (1 - pDist / 68));
                if (a.kind === 'COW') soundEngine.playCowMoo(vol);
                else if (a.kind === 'BUFFALO') soundEngine.playBuffaloBellow(vol);
                else soundEngine.playGoatBleat(vol);
              }
            }
          }
        }
      }

      // Animate Butterflies only when near Tapovan
      if (!frozen && nearVillage) {
        for (let i = 0; i < butterflies.length; i++) {
          const b = butterflies[i];
          const t = elapsed * b.speed + b.phase;
          b.root.position.set(
            b.cx + Math.cos(t) * b.radius,
            b.cy + Math.sin(t * 2.1) * 0.65,
            b.cz + Math.sin(t * 0.85) * b.radius
          );
          b.root.rotation.y = -t;
          const flap = Math.sin(elapsed * 22 + b.phase) * 0.9;
          b.leftWing.rotation.y = flap;
          b.rightWing.rotation.y = -flap;
        }
      }

      // Auto-advance from GO_TO_VILLAGE to CLEAR_GUARDS on arrival
      if (phase === 'GO_TO_VILLAGE') {
        const dToVillage = Math.hypot(playerX - cx, playerZ - cz);
        if (dToVillage < 85) {
          setPhase('CLEAR_GUARDS');
          callbacks.onNotice('Rishi Village under attack! Defeat Viradha’s 6 guards & confront Viradha!');
        }
      }

      // Update Viradha Bodybuilder Guard Rakshasas with fierce dynamic charge & club-swing animations
      if (!frozen && phase === 'CLEAR_GUARDS') {
        for (let i = 0; i < guards.length; i++) {
          const g = guards[i];
          if (!g.alive) continue;
          const dx = playerX - g.x;
          const dz = playerZ - g.z;
          const d = Math.hypot(dx, dz);
          if (d < 42 && d > 2.6) {
            const step = 4.2 * dt;
            g.x += (dx / d) * step;
            g.z += (dz / d) * step;
            g.y = groundHeightAt(g.x, g.z);
            g.yaw = Math.atan2(dx, dz);
            g.phase += dt * 9.0;
            let guardCycle01 = (g.phase / (Math.PI * 2)) % 1;
            if (guardCycle01 < 0) guardCycle01 += 1;
            if (sampleHeroRunFbxPose(guardCycle01, viradhaRunFbxScratch)) {
              g.leftLeg.rotation.x = viradhaRunFbxScratch.leftLegX;
              g.rightLeg.rotation.x = viradhaRunFbxScratch.rightLegX;
              g.leftArm.rotation.x = viradhaRunFbxScratch.leftArmX;
              g.rightArm.rotation.x = -0.22 + viradhaRunFbxScratch.rightArmX * 0.72;
              g.root.position.set(
                g.x,
                g.y + Math.max(0, viradhaRunFbxScratch.hipOffsetY + 0.06),
                g.z
              );
            } else {
              const sw = Math.sin(g.phase);
              g.leftLeg.rotation.x = sw * 0.62;
              g.rightLeg.rotation.x = -sw * 0.62;
              g.leftArm.rotation.x = -sw * 0.55 - 0.15;
              g.rightArm.rotation.x = -0.65 + sw * 0.45;
              g.root.position.set(g.x, g.y + Math.abs(sw) * 0.08, g.z);
            }
          } else if (d <= 2.6) {
            g.attackCooldown -= dt;
            g.leftLeg.rotation.x *= 0.85;
            g.rightLeg.rotation.x *= 0.85;
            // Dramatic club wind-up before striking
            if (g.attackCooldown < 0.48 && g.attackCooldown > 0) {
              const lift = 1 - g.attackCooldown / 0.48;
              g.rightArm.rotation.x = -0.4 - lift * 1.95;
              g.leftArm.rotation.x = -0.3 - lift * 0.65;
            } else {
              g.rightArm.rotation.x *= 0.82;
              g.leftArm.rotation.x *= 0.82;
            }
            if (g.attackCooldown <= 0) {
              g.attackCooldown = 1.55;
              g.rightArm.rotation.x = 0.35;
              soundEngine.playHeavyPunchImpact(0.75);
              callbacks.onScreenShake(0.32);
              callbacks.onDamagePlayer(6);
              if (i % 3 === 0) {
                soundEngine.playCombatDialogue('GUARD', 'मार दो इन्हें! विराध के सामने कोई नहीं टिकता!');
              }
            }
            g.root.position.set(g.x, g.y, g.z);
          } else {
            g.root.position.set(g.x, g.y, g.z);
          }
          g.root.rotation.y = g.yaw;
        }
      }

      // Decay screen impact flash, Viradha hit flash, fissure glow & seal pulse every real frame
      impactFlashAlpha = Math.max(0, impactFlashAlpha - dt * 3.8);
      if (viradhaHitFlashTimer > 0) {
        viradhaHitFlashTimer = Math.max(0, viradhaHitFlashTimer - dt);
        const flashing = viradhaHitFlashTimer > 0;
        viradhaRig.skinMat.emissive.setHex(flashing ? 0xffd27d : 0x1a0408);
        viradhaRig.skinMat.emissiveIntensity = flashing ? 1.45 : 0.18;
        if (viradhaRig.glbLoaded) {
          for (let mi = 0; mi < viradhaRig.glbMaterials.length; mi++) {
            const ref = viradhaRig.glbMaterials[mi];
            if (flashing) {
              ref.mat.emissive.setHex(0xffc96b);
              ref.mat.emissiveIntensity = 0.95;
            } else {
              ref.mat.emissive.copy(ref.baseEmissive);
              ref.mat.emissiveIntensity = ref.baseEmissiveIntensity;
            }
          }
        }
      }
      if (fissureGlowAlpha > 0) {
        fissureGlowAlpha = Math.max(0, fissureGlowAlpha - dt * 0.42);
        fissureGlowMat.opacity = fissureGlowAlpha;
      }
      if (sealGlowPulse > 0) {
        sealGlowPulse = Math.max(0.28, sealGlowPulse - dt * 0.4);
        sealGlowMat.opacity = sealGlowPulse * (0.55 + Math.sin(elapsed * 2.4) * 0.18);
      }

      // Hit-stop freeze-frame: pauses boss/finisher choreography briefly for colossal impact weight!
      const simDt = hitStopTimer > 0 ? (() => {
        hitStopTimer = Math.max(0, hitStopTimer - dt);
        return dt * 0.08;
      })() : dt;

      // Keep stationary round stone stage anchored at Tapovan arena & animate Viradha looming on top during CLEAR_GUARDS
      if (!frozen && phase === 'CLEAR_GUARDS') {
        viradhaRig.stoneStageRoot.visible = true;
        viradhaRig.auraRing.visible = false;
        viradhaX = VIRADHA_ARENA_X;
        viradhaZ = VIRADHA_ARENA_Z;
        viradhaY = viradhaBaseY + viradhaRig.stageWorldHeight;
        viradhaYaw = Math.atan2(playerX - viradhaX, playerZ - viradhaZ);
        viradhaRig.root.position.set(viradhaX, viradhaY, viradhaZ);
        viradhaRig.root.rotation.set(0, viradhaYaw, 0);
        viradhaRig.modelPivot.position.set(0, Math.sin(elapsed * 2.2) * 0.05, 0);
        viradhaRig.modelPivot.rotation.set(
          Math.sin(elapsed * 2.2) * 0.04,
          Math.sin(elapsed * 1.1) * 0.08,
          Math.sin(elapsed * 1.5) * 0.03
        );
        heroBasePos.set(playerX, playerY, playerZ);
      }

      // Active Boss Combat Special Moves (X / Gada / Gala Pakad) + Dramatic Stage Jump-Down + Stun & Telegraph
      if (phase === 'BOSS_FIGHT') {
        // Dramatic leap/step-down OFF the round stone stage onto the dirt ground!
        if (stageJumpTimer > 0) {
          stageJumpTimer = Math.max(0, stageJumpTimer - simDt);
          const u = 1 - stageJumpTimer / 1.05;
          const easeU = easeInOutQuad(Math.min(1, u));
          const arcY = Math.sin(u * Math.PI) * 1.85;
          viradhaX = THREE.MathUtils.lerp(stageJumpStart.x, stageJumpEnd.x, easeU);
          viradhaZ = THREE.MathUtils.lerp(stageJumpStart.z, stageJumpEnd.z, easeU);
          viradhaY = THREE.MathUtils.lerp(stageJumpStart.y, stageJumpEnd.y, easeU) + arcY;
          viradhaRig.root.position.set(viradhaX, viradhaY, viradhaZ);
          viradhaRig.root.rotation.set(0, viradhaYaw, 0);
          viradhaRig.modelPivot.position.set(0, 0, 0);
          viradhaRig.modelPivot.rotation.set(Math.sin(u * Math.PI) * 0.34, 0, 0);
          viradhaRig.auraRing.visible = false;
          if (stageJumpTimer <= 0 && !stageJumpLanded) {
            stageJumpLanded = true;
            viradhaY = groundHeightAt(viradhaX, viradhaZ);
            viradhaRig.root.position.set(viradhaX, viradhaY, viradhaZ);
            viradhaRig.modelPivot.rotation.set(0, 0, 0);
            viradhaRig.auraRing.visible = true;
            soundEngine.playGadaHeavySlam();
            soundEngine.playViradhaRoar(1.2);
            callbacks.onScreenShake(1.1);
            spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xf43f5e, 0.9, 9.5, 0.65);
            spawnDustPlume(viradhaX, viradhaY, viradhaZ, 16, 1.35);
            spawnDebris(viradhaX, viradhaY, viradhaZ, 10, 0.95);
          }
        }
        // Keep grounded aura ring flat on terrain beneath Viradha (never floating mid-air!)
        viradhaRig.auraRing.position.set(viradhaX, groundHeightAt(viradhaX, viradhaZ) + 0.08, viradhaZ);
        viradhaRig.auraRing.rotation.z += simDt * (viradhaTelegraphTimer > 0 ? 4.8 : 1.4);
        if (stageJumpTimer <= 0 && activeMove !== null) {
          activeMoveTimer += simDt;
          const t = Math.min(1, activeMoveTimer / Math.max(0.01, activeMoveDuration));
          if (activeMove === 'DHAKKA') {
            if (t >= 0.34 && !activeMoveImpactFired) {
              activeMoveImpactFired = true;
              viradhaHp = Math.max(120, viradhaHp - 165);
              hitStopTimer = 0.085;
              impactFlashAlpha = 0.62;
              viradhaHitFlashTimer = 0.18;
              viradhaStunTimer = 2.0;
              soundEngine.playHeavyPunchImpact(1.25);
              soundEngine.playPitSealBoom();
              soundEngine.playViradhaRoar(0.95);
              soundEngine.playCombatDialogue('VIRADHA', 'आह! यह कैसा बल है इस मानव में!');
              callbacks.onScreenShake(1.05);
              spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xfef08a, 0.8, 7.6, 0.52);
              spawnDustPlume(viradhaX, viradhaY, viradhaZ, 10, 1.15);
              spawnDebris(viradhaX, viradhaY, viradhaZ, 8, 0.9);
              callbacks.onSpawnBurst(viradhaX, viradhaY + 2.1, viradhaZ, 'WHITE', 14);
              callbacks.onNotice('Power X Impact! Viradha staggered back!');
            }
            const slide = t < 0.34 ? 0 : easeOutCubic((t - 0.34) / 0.66);
            const recoil = Math.sin(slide * Math.PI);
            viradhaRig.modelPivot.position.set(0, recoil * 0.24, 0);
            viradhaRig.modelPivot.rotation.set(
              -recoil * 0.56,
              Math.sin(slide * Math.PI * 2) * 0.28,
              Math.sin(slide * Math.PI * 3) * 0.08 * recoil
            );
            viradhaRig.body.rotation.x = -recoil * 0.68;
            viradhaRig.body.rotation.y = Math.sin(slide * Math.PI * 2) * 0.22;
            viradhaRig.head.rotation.x = -recoil * 0.42;
            viradhaRig.leftArm.rotation.x = -0.95 * recoil;
            viradhaRig.rightArm.rotation.x = -0.85 * recoil;
            viradhaRig.leftLeg.rotation.x = 0.38 * recoil;
            viradhaRig.rightLeg.rotation.x = -0.42 * recoil;
            viradhaRig.root.position.set(
              viradhaX + knockbackDirX * recoil * 4.2,
              viradhaY + recoil * 0.25,
              viradhaZ + knockbackDirZ * recoil * 4.2
            );
          } else if (activeMove === 'GADA') {
            if (t >= 0.54 && !activeMoveImpactFired) {
              activeMoveImpactFired = true;
              viradhaHp = Math.max(120, viradhaHp - 230);
              hitStopTimer = 0.115;
              impactFlashAlpha = 0.84;
              viradhaHitFlashTimer = 0.24;
              viradhaStunTimer = 2.6;
              soundEngine.playGadaHeavySlam();
              soundEngine.playHeavyPunchImpact(1.3);
              soundEngine.playViradhaRoar(1.15);
              soundEngine.playCombatDialogue('VIRADHA', 'रुक जा! तूझे मैं अपनी गदा से कुचल दूँगा!');
              callbacks.onScreenShake(1.45);
              spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xfbbf24, 1.0, 10.2, 0.64);
              spawnShockwave(viradhaX, viradhaY + 0.08, viradhaZ, 0xd6b07c, 0.8, 7.2, 0.52);
              spawnDustPlume(viradhaX, viradhaY, viradhaZ, 14, 1.35);
              spawnDebris(viradhaX, viradhaY, viradhaZ, 12, 1.15);
              callbacks.onSpawnBurst(viradhaX, viradhaY + 2.6, viradhaZ, 'GOLD', 20);
              callbacks.onNotice('Mighty Gada Strike! VIRADHA STUNNED!');
            }
            const hit = t < 0.54 ? 0 : Math.sin(((t - 0.54) / 0.46) * Math.PI);
            const windup = t < 0.54 ? Math.sin((t / 0.54) * Math.PI) : 0;
            viradhaRig.modelPivot.position.set(0, hit * 0.58 - windup * 0.08, 0);
            viradhaRig.modelPivot.rotation.set(
              -hit * 0.62 + windup * 0.14,
              hit * 0.22,
              hit * 0.34
            );
            viradhaRig.body.rotation.x = -hit * 0.72;
            viradhaRig.body.rotation.z = hit * 0.22;
            viradhaRig.head.rotation.z = hit * 0.58;
            viradhaRig.leftArm.rotation.x = -hit * 1.15;
            viradhaRig.rightArm.rotation.x = -0.35 + hit * 0.85;
            viradhaRig.root.position.set(
              viradhaX + knockbackDirX * hit * 2.25,
              viradhaY + hit * 0.42,
              viradhaZ + knockbackDirZ * hit * 2.25
            );
          } else {
            // NECK_GRAB — frantic struggle -> heavy ground slam!
            if (t >= 0.78 && !activeMoveImpactFired) {
              activeMoveImpactFired = true;
              viradhaHp = Math.max(120, viradhaHp - 200);
              hitStopTimer = 0.11;
              impactFlashAlpha = 0.75;
              viradhaHitFlashTimer = 0.22;
              viradhaStunTimer = 2.8;
              soundEngine.playGroundCrackImpact();
              soundEngine.playViradhaRoar(1.25);
              soundEngine.playCombatDialogue('VIRADHA', 'नहीं! यह कैसे संभव है? मेरा शरीर काँप रहा है!');
              callbacks.onScreenShake(1.4);
              spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xf97316, 1.0, 9.2, 0.6);
              spawnDustPlume(viradhaX, viradhaY, viradhaZ, 14, 1.38);
              spawnDebris(viradhaX, viradhaY, viradhaZ, 12, 1.08);
              callbacks.onSpawnBurst(viradhaX, viradhaY + 1.2, viradhaZ, 'GOLD', 16);
              callbacks.onNotice('Gala Pakad Slam! VIRADHA STUNNED!');
            }
            const slam = t > 0.74 ? easeInCubic((t - 0.74) / 0.26) : 0;
            const thrash = slam < 0.1 ? Math.sin(t * Math.PI * 10) : 0;
            viradhaRig.modelPivot.position.set(thrash * 0.14, slam < 0.1 ? 0.35 + Math.abs(thrash) * 0.18 : 0, 0);
            viradhaRig.modelPivot.rotation.set(
              -slam * 0.92,
              thrash * 0.36,
              thrash * 0.16 * (1 - slam)
            );
            viradhaRig.body.rotation.y = slam < 0.1 ? Math.sin(t * Math.PI * 10) * 0.34 : 0;
            viradhaRig.body.rotation.x = -slam * 0.96;
            viradhaRig.leftArm.rotation.x = -2.0 + Math.sin(t * 26) * 0.42;
            viradhaRig.rightArm.rotation.x = -2.0 - Math.sin(t * 26) * 0.42;
            viradhaRig.leftLeg.rotation.x = Math.sin(t * 28) * 0.55 * (1 - slam);
            viradhaRig.rightLeg.rotation.x = -Math.sin(t * 28) * 0.55 * (1 - slam);
          }

          viradhaRig.dizzyGroup.visible = viradhaStunTimer > 0;
          viradhaRig.dizzyGroup.rotation.y += simDt * 5.8;

          if (activeMoveTimer >= activeMoveDuration) {
            activeMove = null;
            viradhaRig.modelPivot.position.set(0, 0, 0);
            viradhaRig.modelPivot.rotation.set(0, 0, 0);
            viradhaRig.body.rotation.set(0, 0, 0);
            viradhaRig.head.rotation.set(0, 0, 0);
            viradhaRig.leftLeg.rotation.x = 0;
            viradhaRig.rightLeg.rotation.x = 0;
            // After 3 epic moves (or low HP), TIME FREEZES and Lord Brahma appears!
            if (viradhaHitCount >= 3 || viradhaHp <= 560) {
              heroBasePos.set(VIRADHA_ARENA_X, viradhaBaseY, VIRADHA_ARENA_Z + 6.5);
              triggerBrahmaManifestation(activeHeroId);
            }
          }
        } else if (stageJumpTimer <= 0) {
          // Track player hero position cleanly for cinematic framing
          heroBasePos.set(playerX, playerY, playerZ);
          if (viradhaStunTimer > 0) {
            viradhaStunTimer = Math.max(0, viradhaStunTimer - simDt);
            viradhaRig.dizzyGroup.visible = true;
            viradhaRig.dizzyGroup.rotation.y += simDt * 5.6;
            viradhaRig.modelPivot.position.set(
              Math.sin(elapsed * 3.8) * 0.12,
              Math.abs(Math.sin(elapsed * 4.5)) * 0.08,
              0
            );
            viradhaRig.modelPivot.rotation.set(
              0.16 + Math.sin(elapsed * 4.5) * 0.08,
              Math.sin(elapsed * 2.1) * 0.18,
              Math.sin(elapsed * 3.8) * 0.15
            );
            viradhaRig.body.rotation.x = 0.22 + Math.sin(elapsed * 4.5) * 0.08;
            viradhaRig.body.rotation.z = Math.sin(elapsed * 3.8) * 0.14;
            viradhaRig.head.rotation.z = Math.cos(elapsed * 5.0) * 0.18;
            viradhaRig.leftArm.rotation.x = 0.15;
            viradhaRig.rightArm.rotation.x = 0.15;
          } else {
            viradhaRig.dizzyGroup.visible = false;
            viradhaRig.body.rotation.z = 0;
            viradhaRig.head.rotation.z = 0;
            const dx = playerX - viradhaX;
            const dz = playerZ - viradhaZ;
            const d = Math.hypot(dx, dz);
            viradhaYaw = Math.atan2(dx, dz);
            if (d < 46 && d > 3.8) {
              viradhaTelegraphTimer = 0;
              viradhaX += (dx / d) * 3.25 * simDt;
              viradhaZ += (dz / d) * 3.25 * simDt;
              viradhaY = groundHeightAt(viradhaX, viradhaZ);
              const runDur = Math.max(0.55, getHeroRunFbxDuration() * 1.25);
              const viradhaRunCycle = (elapsed / runDur) % 1;
              if (sampleHeroRunFbxPose(viradhaRunCycle, viradhaRunFbxScratch)) {
                // Drive only Viradha's outer modelPivot transform (viradha.glb mesh/textures remain untouched)
                viradhaRig.modelPivot.position.set(
                  0,
                  Math.max(0, viradhaRunFbxScratch.hipOffsetY * 2.8 + 0.14),
                  0
                );
                viradhaRig.modelPivot.rotation.set(
                  viradhaRunFbxScratch.torsoRotX * 0.95,
                  viradhaRunFbxScratch.torsoRotY * 0.95,
                  viradhaRunFbxScratch.torsoRotZ * 0.95
                );
                viradhaRig.leftLeg.rotation.x = viradhaRunFbxScratch.leftLegX;
                viradhaRig.rightLeg.rotation.x = viradhaRunFbxScratch.rightLegX;
                viradhaRig.leftArm.rotation.x = viradhaRunFbxScratch.leftArmX;
                viradhaRig.rightArm.rotation.x = -0.25 + viradhaRunFbxScratch.rightArmX * 0.65;
                viradhaRig.body.rotation.x = viradhaRunFbxScratch.torsoRotX * 0.9;
                viradhaRig.body.rotation.y = viradhaRunFbxScratch.torsoRotY * 0.9;
                viradhaRig.body.rotation.z = viradhaRunFbxScratch.torsoRotZ * 0.85;
              } else {
                const stompPhase = elapsed * 5.4;
                const sw = Math.sin(stompPhase) * 0.44;
                viradhaRig.modelPivot.position.set(
                  0,
                  Math.abs(Math.sin(stompPhase)) * 0.24,
                  0
                );
                viradhaRig.modelPivot.rotation.set(
                  0.14 + Math.abs(Math.sin(stompPhase)) * 0.06,
                  Math.sin(stompPhase) * 0.13,
                  Math.sin(stompPhase) * 0.09
                );
                viradhaRig.leftLeg.rotation.x = sw;
                viradhaRig.rightLeg.rotation.x = -sw;
                viradhaRig.leftArm.rotation.x = -sw * 0.6;
                viradhaRig.rightArm.rotation.x = -0.35 + sw * 0.5;
                viradhaRig.body.rotation.x = 0.12 + Math.abs(Math.sin(stompPhase)) * 0.06;
                viradhaRig.body.rotation.y = Math.sin(stompPhase) * 0.12;
              }
            } else if (d <= 3.8) {
              if (viradhaTelegraphTimer > 0) {
                viradhaTelegraphTimer -= simDt;
                // Dramatic roar & coiled lean-back wind-up with tremor
                const tremor = Math.sin(elapsed * 42) * 0.05;
                viradhaRig.modelPivot.position.set(tremor, 0.26, 0);
                viradhaRig.modelPivot.rotation.set(-0.30, 0.20 + tremor, tremor * 0.6);
                viradhaRig.rightArm.rotation.x = -2.65;
                viradhaRig.leftArm.rotation.x = -0.85;
                viradhaRig.body.rotation.x = -0.24;
                viradhaRig.body.rotation.y = 0.22;
                (viradhaRig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xff1e42);
                if (viradhaTelegraphTimer <= 0) {
                  (viradhaRig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xf43f5e);
                  viradhaRig.modelPivot.position.set(0, -0.05, 0.35);
                  viradhaRig.modelPivot.rotation.set(0.36, -0.20, 0);
                  viradhaRig.rightArm.rotation.x = 0.38;
                  viradhaRig.body.rotation.x = 0.28;
                  viradhaRig.body.rotation.y = -0.22;
                  soundEngine.playGadaHeavySlam();
                  soundEngine.playViradhaRoar(0.85);
                  callbacks.onDamagePlayer(10);
                  callbacks.onScreenShake(0.75);
                  spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xf43f5e, 0.7, 5.8, 0.48);
                  spawnDustPlume(viradhaX, viradhaY, viradhaZ, 9, 1.0);
                }
              } else {
                viradhaAttackCd -= simDt;
                // Smooth return to grounded idle breathing & menacing sway (zero-GC)
                const idleAlpha = Math.min(1, simDt * 6);
                viradhaRig.modelPivot.position.x = THREE.MathUtils.lerp(viradhaRig.modelPivot.position.x, 0, idleAlpha);
                viradhaRig.modelPivot.position.y = THREE.MathUtils.lerp(viradhaRig.modelPivot.position.y, Math.sin(elapsed * 2.2) * 0.06, idleAlpha);
                viradhaRig.modelPivot.position.z = THREE.MathUtils.lerp(viradhaRig.modelPivot.position.z, 0, idleAlpha);
                viradhaRig.modelPivot.rotation.set(
                  THREE.MathUtils.lerp(viradhaRig.modelPivot.rotation.x, Math.sin(elapsed * 2.2) * 0.05, idleAlpha),
                  THREE.MathUtils.lerp(viradhaRig.modelPivot.rotation.y, Math.sin(elapsed * 1.4) * 0.10, idleAlpha),
                  THREE.MathUtils.lerp(viradhaRig.modelPivot.rotation.z, Math.sin(elapsed * 1.1) * 0.03, idleAlpha)
                );
                viradhaRig.body.rotation.x = Math.sin(elapsed * 2.8) * 0.06;
                viradhaRig.body.rotation.y = Math.sin(elapsed * 1.4) * 0.1;
                if (viradhaAttackCd <= 0) {
                  viradhaAttackCd = 2.25;
                  viradhaTelegraphTimer = 0.56;
                  soundEngine.playGadaWhoosh(0.75);
                }
              }
            }
          }
          viradhaRig.root.position.set(viradhaX, viradhaY, viradhaZ);
          viradhaRig.root.rotation.y = viradhaYaw;
        }
      }

      // Act 4: Lord Brahma Divine Appearance (Time Frozen!)
      if (phase === 'BRAHMA_APPEAR') {
        brahmaTimer += dt;
        brahmaRig.lotus.rotation.y += dt * 0.55;
        brahmaRig.halo.rotation.z += dt * 0.4;
        brahmaRig.body.position.y = 0.4 + Math.sin(brahmaTimer * 1.8) * 0.16;
        if (brahmaVoiceDone && brahmaTimer > 3.8) {
          beginBurialFinisher();
        }
      }

      // Act 5: High-Fidelity 4-Stage Iconic Burial Finisher Animation!
      if (phase === 'FINISHER_BURIAL') {
        finisherTimer += simDt;
        if (finisherStage === 'SPLIT_EARTH') {
          const u = Math.min(1, finisherTimer / 2.9);
          finisherProgress = u * 0.25;
          if (u >= 0.49 && !finisherSfxFired['crack']) {
            finisherSfxFired['crack'] = true;
            hitStopTimer = 0.11;
            impactFlashAlpha = 0.92;
            fissureGlowAlpha = 0.95;
            soundEngine.playGroundCrackImpact();
            callbacks.onScreenShake(1.65);
            spawnDebris(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z, 22, 1.35);
            spawnShockwave(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z, 0xff9f1c, 0.9, 13.5, 0.78);
            spawnShockwave(VIRADHA_PIT_X, pitBaseY + 0.1, VIRADHA_PIT_Z, 0xc79e69, 0.6, 9.8, 0.65);
            spawnDustPlume(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z, 16, 1.55);
            callbacks.onSpawnBurst(VIRADHA_PIT_X, pitBaseY + 0.6, VIRADHA_PIT_Z, 'GOLD', 20);
          }
          const openS = u < 0.49 ? 0.05 : easeOutBack(Math.min(1, (u - 0.49) / 0.26));
          pitGroup.scale.set(Math.max(0.05, openS), 1, Math.max(0.05, openS));
          // Radial tectonic fissures tear outward sequentially!
          if (u >= 0.49) {
            for (let fi = 0; fi < fissureCracks.length; fi++) {
              const delay = fi * 0.025;
              const ft = easeOutCubic(Math.min(1, Math.max(0, (u - 0.49 - delay) / 0.28)));
              fissureCracks[fi].scale.set(Math.max(0.01, ft), 1, Math.max(0.01, ft));
            }
            for (let si = 0; si < rimSlabs.length; si++) {
              const st = easeOutBack(Math.min(1, (u - 0.49) / 0.3));
              const sl = rimSlabs[si];
              sl.mesh.rotation.x = sl.baseRotX * st;
              sl.mesh.position.y = 0.06 + sl.baseY * st;
            }
          }
          // Viradha staggers backward from the earth-splitting shockwave!
          const recoil = u < 0.49 ? 0 : Math.sin(Math.min(1, (u - 0.49) / 0.45) * Math.PI);
          viradhaRig.root.position.set(VIRADHA_PIT_X, pitBaseY + recoil * 0.45, VIRADHA_PIT_Z - 4.2 - recoil * 0.85);
          viradhaRig.root.rotation.set(-recoil * 0.25, 0, 0);
          if (u >= 1) {
            finisherStage = 'GADA_KO';
            finisherTimer = 0;
            cinematicCaption = 'गदा प्रहार — विराध बेहोश!';
          }
        } else if (finisherStage === 'GADA_KO') {
          const u = Math.min(1, finisherTimer / 2.8);
          finisherProgress = 0.25 + u * 0.25;
          if (u >= 0.5 && !finisherSfxFired['ko']) {
            finisherSfxFired['ko'] = true;
            hitStopTimer = 0.12;
            impactFlashAlpha = 0.95;
            viradhaHitFlashTimer = 0.28;
            soundEngine.playGadaHeavySlam();
            callbacks.onScreenShake(1.55);
            spawnShockwave(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z - 4.2, 0xfbbf24, 1.0, 10.5, 0.7);
            spawnDustPlume(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z - 4.2, 12, 1.3);
            spawnDebris(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z - 4.2, 14, 1.1);
            callbacks.onSpawnBurst(VIRADHA_PIT_X, pitBaseY + 2.5, VIRADHA_PIT_Z - 4.2, 'GOLD', 22);
          }
          if (u >= 0.78 && !finisherSfxFired['koBounce']) {
            finisherSfxFired['koBounce'] = true;
            spawnDustPlume(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z - 5.2, 10, 1.2);
            callbacks.onScreenShake(0.6);
          }
          const fall = u < 0.5 ? 0 : easeOutCubic(Math.min(1, (u - 0.5) / 0.34));
          const bounce = u > 0.76 && u < 0.92 ? Math.sin(((u - 0.76) / 0.16) * Math.PI) * 0.25 : 0;
          viradhaRig.root.position.set(VIRADHA_PIT_X, pitBaseY + fall * 0.95 + bounce, VIRADHA_PIT_Z - 4.2 - fall * 0.4);
          viradhaRig.root.rotation.x = -fall * Math.PI * 0.49;
          viradhaRig.leftArm.rotation.x = -fall * 0.65;
          viradhaRig.rightArm.rotation.x = -fall * 0.85;
          viradhaRig.dizzyGroup.visible = u >= 0.56;
          viradhaRig.dizzyGroup.rotation.y += simDt * 6.4;
          if (u >= 1) {
            finisherStage = 'LIFT_AND_THROW';
            finisherTimer = 0;
            viradhaRig.dizzyGroup.visible = false;
            cinematicCaption = 'उठाकर गहरे गड्ढे में फेंक दिया!';
          }
        } else if (finisherStage === 'LIFT_AND_THROW') {
          const u = Math.min(1, finisherTimer / 4.2);
          finisherProgress = 0.5 + u * 0.25;
          if (u < 0.24) {
            // Hero squats down beside fallen Viradha
            viradhaRig.root.position.set(VIRADHA_PIT_X, pitBaseY + 0.55, VIRADHA_PIT_Z - 4.6);
            viradhaRig.root.rotation.set(-Math.PI * 0.49, 0, 0);
          } else if (u < 0.44) {
            // Heavy heave lifting colossal Viradha overhead (arms & legs dangle limp!)
            const liftT = easeOutBack((u - 0.24) / 0.2);
            viradhaRig.root.position.set(
              VIRADHA_PIT_X,
              THREE.MathUtils.lerp(pitBaseY + 0.55, pitBaseY + 4.35, liftT),
              THREE.MathUtils.lerp(VIRADHA_PIT_Z - 4.6, VIRADHA_PIT_Z - 3.1, liftT)
            );
            viradhaRig.root.rotation.set(0, 0, Math.PI * 0.5);
            viradhaRig.leftArm.rotation.x = 1.15;
            viradhaRig.rightArm.rotation.x = 1.15;
          } else if (u < 0.72) {
            // Step-by-step heavy carry across fractured rim toward the chasm!
            const carryT = easeInOutQuad((u - 0.44) / 0.28);
            const bob = Math.abs(Math.sin(carryT * Math.PI * 4)) * 0.16;
            viradhaRig.root.position.set(
              VIRADHA_PIT_X,
              pitBaseY + 4.35 + bob,
              THREE.MathUtils.lerp(VIRADHA_PIT_Z - 3.1, VIRADHA_PIT_Z + 1.4, carryT)
            );
            viradhaRig.root.rotation.set(0, 0, Math.PI * 0.5);
          } else {
            // Explosive parabolic toss tumbling head-over-heels into the deep abyss!
            const dropT = (u - 0.72) / 0.28;
            if (!finisherSfxFired['drop']) {
              finisherSfxFired['drop'] = true;
              soundEngine.playPitSealBoom();
              callbacks.onScreenShake(0.95);
              spawnDustPlume(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z, 12, 1.3);
              spawnDebris(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z, 12, 0.9);
            }
            const arcY = Math.sin(dropT * Math.PI) * 2.2 - dropT * dropT * 6.8;
            viradhaRig.root.position.set(
              VIRADHA_PIT_X,
              pitBaseY + 4.35 + arcY,
              THREE.MathUtils.lerp(VIRADHA_PIT_Z + 1.4, VIRADHA_PIT_Z, dropT)
            );
            viradhaRig.root.rotation.set(dropT * Math.PI * 1.45, 0, Math.PI * 0.5);
          }
          if (u >= 1) {
            finisherStage = 'KICK_SEAL';
            finisherTimer = 0;
            viradhaRig.root.visible = false;
            cinematicCaption = 'एक ही लात में गड्ढा बंद — विराध जीवित दफ़न!';
          }
        } else if (finisherStage === 'KICK_SEAL') {
          const u = Math.min(1, finisherTimer / 3.2);
          finisherProgress = 0.75 + u * 0.25;
          if (u >= 0.34 && !finisherSfxFired['seal']) {
            finisherSfxFired['seal'] = true;
            hitStopTimer = 0.11;
            impactFlashAlpha = 0.88;
            sealGlowPulse = 1.0;
            soundEngine.playPitSealBoom();
            callbacks.onScreenShake(1.65);
            spawnShockwave(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z, 0xfbbf24, 1.2, 14.0, 0.82);
            spawnDustPlume(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z, 18, 1.65);
            spawnDebris(VIRADHA_PIT_X, pitBaseY, VIRADHA_PIT_Z, 20, 1.3);
            callbacks.onSpawnBurst(VIRADHA_PIT_X, pitBaseY + 0.8, VIRADHA_PIT_Z, 'GOLD', 24);
          }
          const slide = u < 0.32 ? 0 : easeInCubic(Math.min(1, (u - 0.32) / 0.3));
          moundLeft.position.x = THREE.MathUtils.lerp(-5.2, -0.75, slide);
          moundRight.position.x = THREE.MathUtils.lerp(5.2, 0.75, slide);
          for (let si = 0; si < rimSlabs.length; si++) {
            const sl = rimSlabs[si];
            sl.mesh.rotation.x = THREE.MathUtils.lerp(sl.baseRotX, 0.08, slide);
            sl.mesh.position.y = THREE.MathUtils.lerp(0.06 + sl.baseY, 0.08, slide);
          }
          if (slide > 0.82) {
            sealCover.visible = true;
          }
          if (u >= 1) {
            finisherStage = 'NONE';
            finisherProgress = 1;
            cinematicCaption = null;
            setPhase('COMPLETE');
            callbacks.onReward(500, 350);
            callbacks.onNotice('Viradha Mukti Complete! All 50 Rishis & Wives are freed! (+500 Karma, +350 Mudras)');
            soundEngine.speakDivineHindiVoice(
              'जय श्री राम! विराध मुक्ति पूर्ण हुई! सभी पचास ऋषि और उनकी पत्नियाँ मुक्त होकर आपको आशीर्वाद दे रही हैं!',
              { divineDrone: true, pitch: 0.85, rate: 0.9 }
            );
          }
        }
      }

      // Update tumbling multi-scale rock debris with realistic bounce & damping
      for (let i = 0; i < debrisPool.length; i++) {
        const d = debrisPool[i];
        if (d.life <= 0) continue;
        d.life -= dt;
        d.vy -= 21 * dt;
        d.mesh.position.x += d.vx * dt;
        d.mesh.position.y += d.vy * dt;
        d.mesh.position.z += d.vz * dt;
        d.mesh.rotation.x += d.rx * dt;
        d.mesh.rotation.z += d.rz * dt;
        if (d.mesh.position.y < pitBaseY + 0.14 && d.vy < 0) {
          d.mesh.position.y = pitBaseY + 0.14;
          d.vy *= -0.34;
          d.vx *= 0.62;
          d.vz *= 0.62;
          d.rx *= 0.65;
          d.rz *= 0.65;
        }
        if (d.life <= 0) {
          d.life = 0;
          d.mesh.visible = false;
        }
      }

      // Update expanding shockwave rings
      for (let i = 0; i < shockwaves.length; i++) {
        const sw = shockwaves[i];
        if (sw.life <= 0) continue;
        sw.life -= dt;
        const p = 1 - Math.max(0, sw.life / sw.maxLife);
        const s = THREE.MathUtils.lerp(sw.startScale, sw.endScale, easeOutCubic(p));
        sw.mesh.scale.setScalar(s);
        sw.mat.opacity = (1 - p) * (1 - p) * 0.88;
        if (sw.life <= 0) {
          sw.life = 0;
          sw.mesh.visible = false;
        }
      }

      // Update volumetric earthy dust clouds
      for (let i = 0; i < dustPool.length; i++) {
        const dc = dustPool[i];
        if (dc.life <= 0) continue;
        dc.life -= dt;
        const p = 1 - Math.max(0, dc.life / dc.maxLife);
        dc.mesh.position.x += dc.vx * dt;
        dc.mesh.position.y += dc.vy * dt;
        dc.mesh.position.z += dc.vz * dt;
        dc.vx *= 0.96;
        dc.vz *= 0.96;
        dc.vy *= 0.97;
        dc.mesh.scale.setScalar(THREE.MathUtils.lerp(dc.startScale, dc.endScale, easeOutCubic(p)));
        dc.mat.opacity = (1 - p) * 0.68;
        if (dc.life <= 0) {
          dc.life = 0;
          dc.mesh.visible = false;
        }
      }
    },

    buildHudState(
      playerX: number,
      playerZ: number,
      astrasUnlockedCount: number
    ): ViradhaMuktiHudState {
      const unlocked = astrasUnlockedCount >= 5;
      const inRishiVillage = Math.hypot(playerX - cx, playerZ - cz) <= 135;
      const nearMessenger =
        phase === 'MESSENGER_AYODHYA' &&
        Math.hypot(
          playerX - RISHI_MESSENGER_AYODHYA_POS.x,
          playerZ - RISHI_MESSENGER_AYODHYA_POS.z
        ) < 9.5;
      const nearViradha =
        phase === 'BOSS_FIGHT' && Math.hypot(playerX - viradhaX, playerZ - viradhaZ) < 16;

      return {
        unlocked,
        astrasUnlockedCount,
        phase: unlocked ? phase : 'LOCKED',
        guardsDefeated,
        guardsTotal: GUARD_COUNT,
        viradhaHp: Math.round(viradhaHp),
        viradhaMaxHp: VIRADHA_MAX_HP,
        rishisCount: RISHI_COUNT,
        wivesCount: WIVES_COUNT,
        inRishiVillage,
        nearMessenger,
        nearViradha,
        bossActive: phase === 'BOSS_FIGHT',
        timeFrozen: phase === 'BRAHMA_APPEAR',
        activeMove,
        finisherStage,
        moveCooldownSec: Number(moveCooldown.toFixed(1)),
        immunityNotice,
        brahmaSpeakerLabel: phase === 'BRAHMA_APPEAR' ? 'ब्रह्मदेव (Lord Brahma)' : null,
        brahmaHindiLine: phase === 'BRAHMA_APPEAR' ? brahmaLine : null,
        cinematicCaption,
        viradhaStunned: viradhaStunTimer > 0,
        impactFlashAlpha: Number(impactFlashAlpha.toFixed(2)),
        finisherProgress: Number(finisherProgress.toFixed(2)),
        hitStopActive: hitStopTimer > 0,
      };
    },

    async loadCustomGuardsModel(source: string | File): Promise<number> {
      const loader = new GLTFLoader();
      const objectUrl = typeof source === 'string' ? null : URL.createObjectURL(source);
      const url = objectUrl ?? (source as string);
      try {
        const gltf = await loader.loadAsync(url);
        const template = gltf.scene;
        const box = new THREE.Box3().setFromObject(template);
        const size = new THREE.Vector3();
        box.getSize(size);
        const targetHeight = 2.85;
        const scale = size.y > 0.01 ? targetHeight / size.y : 1.0;

        template.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (!mesh.isMesh) return;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std?.isMeshStandardMaterial) {
              std.envMapIntensity = Math.min(0.28, std.envMapIntensity ?? 0.25);
              std.roughness = Math.max(0.55, std.roughness ?? 0.72);
              std.needsUpdate = true;
            }
          }
        });

        let applied = 0;
        for (const g of guards) {
          const hpBg = g.root.children.find(
            (c) => c !== g.hpBarFill && (c as THREE.Mesh).isMesh && Math.abs(c.position.y - 3.25) < 0.1
          );
          for (let i = g.root.children.length - 1; i >= 0; i--) {
            const child = g.root.children[i];
            if (child === g.hpBarFill || child === hpBg) continue;
            g.root.remove(child);
          }
          const clone = template.clone(true);
          clone.scale.setScalar(scale);
          const cb = new THREE.Box3().setFromObject(clone);
          clone.position.y -= cb.min.y;
          g.root.add(clone);
          applied++;
        }
        return applied;
      } finally {
        if (objectUrl) URL.revokeObjectURL(objectUrl);
      }
    },
  };

  return system;
}
