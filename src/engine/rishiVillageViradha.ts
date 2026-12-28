import * as THREE from 'three';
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
  'विराध राक्षस को किसी अस्त्र या शस्त्र से नहीं मारा जा सकता!',
  'ब्रह्मदेव की कृपा से ही इस राक्षस से मुक्ति मिलेगी!',
  'जय श्री राम! हमारे बालक नित्य धर्म-ग्रंथों का पाठ करते हैं।',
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

interface ResidentAgent {
  group: THREE.Group;
  leftArm: THREE.Object3D;
  rightArm: THREE.Object3D;
  head: THREE.Object3D;
  homeX: number;
  homeZ: number;
  baseY: number;
  baseYaw: number;
  phase: number;
  isWife: boolean;
  isChild?: boolean;
  partnerIdx?: number;
}

interface AnimalAgent {
  kind: 'COW' | 'BUFFALO' | 'GOAT' | 'DEER' | 'RABBIT';
  root: THREE.Group;
  legs: THREE.Object3D[];
  tail: THREE.Object3D | null;
  head: THREE.Object3D | null;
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
  baseY: number;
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
}

function makeRng(seed: number): () => number {
  let s = Math.max(1, seed | 0);
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function buildHumanResident(
  isWife: boolean,
  isChild: boolean,
  skinMat: THREE.Material,
  robeMat: THREE.Material,
  hairMat: THREE.Material,
  goldMat: THREE.Material,
  bookMat?: THREE.Material
): { group: THREE.Group; leftArm: THREE.Object3D; rightArm: THREE.Object3D; head: THREE.Object3D } {
  const g = new THREE.Group();
  const s = isChild ? 0.56 : isWife ? 0.92 : 1.0;

  // Seated / standing lower drape (saffron dhoti or colorful saree)
  const lower = new THREE.Mesh(
    new THREE.CylinderGeometry(0.18 * s, 0.30 * s, isChild ? 0.36 * s : 0.78 * s, 7),
    robeMat
  );
  lower.position.y = (isChild ? 0.18 : 0.42) * s;
  g.add(lower);

  // Upper torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(0.19 * s, 0.16 * s, 0.48 * s, 7),
    isWife ? robeMat : skinMat
  );
  torso.position.y = (isChild ? 0.50 : 0.98) * s;
  g.add(torso);

  // Sacred saffron shawl / pallu
  const shawl = new THREE.Mesh(
    new THREE.BoxGeometry(0.38 * s, 0.14 * s, 0.24 * s),
    isWife ? goldMat : robeMat
  );
  shawl.position.y = (isChild ? 0.66 : 1.16) * s;
  g.add(shawl);

  // Head
  const head = new THREE.Group();
  head.position.y = (isChild ? 0.86 : 1.38) * s;
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.155 * s, 8, 6), skinMat);
  head.add(skull);

  if (isWife) {
    // Graceful bun & vermilion bindi
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.162 * s, 7, 6), hairMat);
    hair.position.set(0, 0.03 * s, -0.04 * s);
    head.add(hair);
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.085 * s, 6, 5), hairMat);
    bun.position.set(0, 0.02 * s, -0.17 * s);
    head.add(bun);
  } else if (!isChild) {
    // Sage jata topknot & white/dark beard
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 7, 5), hairMat);
    hair.position.set(0, 0.05 * s, -0.03 * s);
    head.add(hair);
    const jata = new THREE.Mesh(new THREE.SphereGeometry(0.08 * s, 6, 5), hairMat);
    jata.position.set(0, 0.2 * s, -0.02 * s);
    head.add(jata);
    const beard = new THREE.Mesh(
      new THREE.ConeGeometry(0.10 * s, 0.24 * s, 6),
      hairMat
    );
    beard.rotation.x = Math.PI;
    beard.position.set(0, -0.14 * s, 0.1 * s);
    head.add(beard);
  } else {
    const hair = new THREE.Mesh(new THREE.SphereGeometry(0.16 * s, 7, 5), hairMat);
    hair.position.set(0, 0.04 * s, -0.02 * s);
    head.add(hair);
  }
  g.add(head);

  // Articulated arms (folded namaste / holding granth for child)
  const leftArm = new THREE.Group();
  leftArm.position.set(-0.22 * s, (isChild ? 0.64 : 1.14) * s, 0);
  const laMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * s, 0.042 * s, 0.42 * s, 6), skinMat);
  laMesh.position.y = -0.18 * s;
  leftArm.add(laMesh);
  leftArm.rotation.set(-0.95, 0, -0.25);
  g.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.22 * s, (isChild ? 0.64 : 1.14) * s, 0);
  const raMesh = new THREE.Mesh(new THREE.CylinderGeometry(0.048 * s, 0.042 * s, 0.42 * s, 6), skinMat);
  raMesh.position.y = -0.18 * s;
  rightArm.add(raMesh);
  rightArm.rotation.set(-0.95, 0, 0.25);
  g.add(rightArm);

  if (isChild && bookMat) {
    // Open sacred palm-leaf Granth in front of the student
    const book = new THREE.Mesh(new THREE.BoxGeometry(0.32 * s, 0.04 * s, 0.22 * s), bookMat);
    book.position.set(0, 0.44 * s, 0.34 * s);
    book.rotation.x = 0.28;
    g.add(book);
  }

  return { group: g, leftArm, rightArm, head };
}

function buildQuadrupedAnimal(
  kind: AnimalAgent['kind'],
  bodyMat: THREE.Material,
  accentMat: THREE.Material,
  hornMat: THREE.Material
): { root: THREE.Group; legs: THREE.Object3D[]; tail: THREE.Object3D | null; head: THREE.Object3D } {
  const root = new THREE.Group();
  const isRabbit = kind === 'RABBIT';
  const isGoat = kind === 'GOAT';
  const isDeer = kind === 'DEER';
  const isBuffalo = kind === 'BUFFALO';
  const bw = isRabbit ? 0.32 : isGoat ? 0.46 : isDeer ? 0.50 : isBuffalo ? 0.96 : 0.82;
  const bh = isRabbit ? 0.28 : isGoat ? 0.44 : isDeer ? 0.48 : isBuffalo ? 0.84 : 0.74;
  const bl = isRabbit ? 0.48 : isGoat ? 0.88 : isDeer ? 1.16 : isBuffalo ? 1.85 : 1.65;
  const legH = isRabbit ? 0.16 : isGoat ? 0.52 : isDeer ? 0.86 : isBuffalo ? 0.76 : 0.82;
  const legR = isRabbit ? 0.05 : isGoat ? 0.055 : isDeer ? 0.05 : isBuffalo ? 0.11 : 0.09;

  const torso = new THREE.Mesh(new THREE.BoxGeometry(bw, bh, bl), bodyMat);
  torso.position.y = legH + bh * 0.45;
  torso.castShadow = true;
  root.add(torso);

  // Indian cow sacred hump
  if (kind === 'COW') {
    const hump = new THREE.Mesh(new THREE.SphereGeometry(0.28, 7, 6), bodyMat);
    hump.scale.set(0.85, 1.1, 1.1);
    hump.position.set(0, legH + bh * 0.95, bl * 0.22);
    root.add(hump);
  }

  // Head + neck
  const head = new THREE.Group();
  head.position.set(0, legH + bh * (isDeer ? 1.18 : 0.72), bl * 0.5 + (isDeer ? 0.2 : 0.14));
  const headBox = new THREE.Mesh(
    new THREE.BoxGeometry(bw * 0.56, bh * 0.48, bl * 0.3),
    bodyMat
  );
  head.add(headBox);

  // Ears / horns / antlers
  if (isRabbit) {
    for (const sx of [-0.07, 0.07]) {
      const ear = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.26, 0.06), accentMat);
      ear.position.set(sx, 0.18, -0.02);
      ear.rotation.x = -0.18;
      head.add(ear);
    }
  } else if (isDeer) {
    for (const sx of [-0.12, 0.12]) {
      const antler = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.028, 0.48, 5), hornMat);
      antler.position.set(sx, 0.28, -0.04);
      antler.rotation.set(-0.2, 0, sx * 2.2);
      head.add(antler);
    }
  } else {
    // Cow, Buffalo, Goat curved horns
    for (const sx of [-1, 1]) {
      const hLen = isBuffalo ? 0.46 : isGoat ? 0.24 : 0.32;
      const horn = new THREE.Mesh(new THREE.ConeGeometry(isBuffalo ? 0.065 : 0.04, hLen, 5), hornMat);
      horn.position.set(sx * bw * 0.26, bh * 0.28, -0.04);
      horn.rotation.set(-0.35, 0, -sx * (isBuffalo ? 0.95 : 0.55));
      head.add(horn);
    }
  }
  root.add(head);

  // Legs
  const legs: THREE.Object3D[] = [];
  const lox = bw * 0.34;
  const loz = bl * 0.36;
  const legCoords = [
    [-lox, loz],
    [lox, loz],
    [-lox, -loz],
    [lox, -loz],
  ];
  for (const [lx, lz] of legCoords) {
    const legPivot = new THREE.Group();
    legPivot.position.set(lx, legH, lz);
    const legMesh = new THREE.Mesh(new THREE.CylinderGeometry(legR, legR * 0.85, legH, 6), bodyMat);
    legMesh.position.y = -legH * 0.5;
    legPivot.add(legMesh);
    root.add(legPivot);
    legs.push(legPivot);
  }

  // Tail
  const tail = new THREE.Mesh(
    new THREE.CylinderGeometry(0.03, 0.05, isRabbit ? 0.14 : 0.52, 5),
    accentMat
  );
  tail.position.set(0, legH + bh * 0.38, -bl * 0.52);
  tail.rotation.x = isRabbit ? 1.2 : 0.4;
  root.add(tail);

  return { root, legs, tail, head };
}

function buildViradhaBossRig(): ViradhaBossRig {
  const root = new THREE.Group();
  root.name = 'VIRADHA_BOSS';

  const skinMat = new THREE.MeshStandardMaterial({
    color: 0x3a141c,
    roughness: 0.72,
    metalness: 0.15,
    emissive: 0x1a0408,
    emissiveIntensity: 0.45,
  });
  const armorMat = new THREE.MeshStandardMaterial({
    color: 0x1f191e,
    roughness: 0.42,
    metalness: 0.72,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd99b26,
    roughness: 0.32,
    metalness: 0.82,
  });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0xffb703 });
  const hornMat = new THREE.MeshStandardMaterial({ color: 0xe6dcc8, roughness: 0.45 });

  const body = new THREE.Group();
  body.position.y = 2.0;
  root.add(body);

  // Colossal muscular chest & shoulders
  const chest = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.55, 1.05), skinMat);
  chest.position.y = 0.72;
  chest.castShadow = true;
  body.add(chest);

  const belt = new THREE.Mesh(new THREE.BoxGeometry(1.52, 0.32, 0.96), armorMat);
  belt.position.y = 0.05;
  body.add(belt);

  const skullBuckle = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 6), goldMat);
  skullBuckle.position.set(0, 0.06, 0.5);
  body.add(skullBuckle);

  // Fierce horned demon head
  const head = new THREE.Group();
  head.position.set(0, 1.88, 0.08);
  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.56, 10, 8), skinMat);
  head.add(skull);

  for (const sx of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.09, 6, 6), eyeMat);
    eye.position.set(sx * 0.2, 0.08, 0.46);
    head.add(eye);

    const horn = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.86, 6), hornMat);
    horn.position.set(sx * 0.42, 0.48, -0.04);
    horn.rotation.set(-0.22, 0, -sx * 0.52);
    head.add(horn);

    const tusk = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.28, 5), hornMat);
    tusk.position.set(sx * 0.18, -0.22, 0.48);
    tusk.rotation.x = Math.PI - 0.35;
    head.add(tusk);
  }
  const crown = new THREE.Mesh(new THREE.CylinderGeometry(0.46, 0.54, 0.26, 8), goldMat);
  crown.position.y = 0.38;
  head.add(crown);
  body.add(head);

  // Massive Arms
  const makeArm = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 1.15, 1.25, 0);
    const pauldron = new THREE.Mesh(new THREE.SphereGeometry(0.36, 7, 6), armorMat);
    pivot.add(pauldron);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 1.05, 7), skinMat);
    upper.position.y = -0.52;
    pivot.add(upper);
    const fore = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.18, 0.96, 7), armorMat);
    fore.position.set(0, -1.35, 0.08);
    pivot.add(fore);
    const fist = new THREE.Mesh(new THREE.SphereGeometry(0.24, 7, 6), skinMat);
    fist.position.set(0, -1.85, 0.1);
    pivot.add(fist);
    return pivot;
  };
  const leftArm = makeArm(-1);
  const rightArm = makeArm(1);
  body.add(leftArm, rightArm);

  // Heavy iron war club
  const club = new THREE.Group();
  club.position.set(0, -1.9, 0.2);
  club.rotation.x = Math.PI * 0.42;
  const handle = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.2, 6), armorMat);
  handle.position.y = 0.8;
  club.add(handle);
  const headClub = new THREE.Mesh(new THREE.DodecahedronGeometry(0.46, 0), armorMat);
  headClub.position.y = 1.9;
  club.add(headClub);
  rightArm.add(club);

  // Legs
  const makeLeg = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.48, 2.0, 0);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.3, 0.25, 1.05, 7), skinMat);
    thigh.position.y = -0.52;
    pivot.add(thigh);
    const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.22, 0.98, 7), armorMat);
    shin.position.y = -1.48;
    pivot.add(shin);
    return pivot;
  };
  const leftLeg = makeLeg(-1);
  const rightLeg = makeLeg(1);
  root.add(leftLeg, rightLeg);

  // Boss menace aura ring
  const auraRing = new THREE.Mesh(
    new THREE.RingGeometry(2.6, 3.25, 28),
    new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.48,
      depthWrite: false,
    })
  );
  auraRing.rotation.x = -Math.PI / 2;
  auraRing.position.y = 0.08;
  root.add(auraRing);

  // Deflection golden shield flash (proves Astra/weapon immunity!)
  const deflectShield = new THREE.Mesh(
    new THREE.SphereGeometry(2.45, 16, 12),
    new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.0,
      wireframe: true,
      depthWrite: false,
    })
  );
  deflectShield.position.y = 2.5;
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

  return {
    root,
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
  };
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

  // Radiant beam of golden light descending from heaven
  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(3.6, 5.4, 48, 18, 1, true),
    new THREE.MeshBasicMaterial({
      color: 0xfde68a,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  beam.position.y = 22;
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

  // 1. Sacred Village Cobblestone Plaza & Arch Entrance
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(28, 30, 0.25, isMobile ? 16 : 24),
    stonePlazaMat
  );
  plaza.position.set(cx, baseGroundY + 0.08, cz);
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

  // 4. Lush Flower Gardens & Blooming Petals around the Ashram
  const flowerColors = [0xf43f5e, 0xfbbf24, 0xfb923c, 0xa855f7, 0xf472b6, 0x38bdf8];
  const flowerStemMat = new THREE.MeshStandardMaterial({ color: 0x15803d, roughness: 0.9 });
  const flowerCount = isMobile ? 60 : 110;
  for (let i = 0; i < flowerCount; i++) {
    const ang = rng() * Math.PI * 2;
    const rad = 16 + rng() * 58;
    const fx = cx + Math.cos(ang) * rad;
    const fz = cz + Math.sin(ang) * rad;
    const fy = groundHeightAt(fx, fz);
    const bush = new THREE.Group();
    bush.position.set(fx, fy, fz);
    const leaf = new THREE.Mesh(new THREE.SphereGeometry(0.42 + rng() * 0.25, 6, 5), flowerStemMat);
    leaf.scale.y = 0.55;
    leaf.position.y = 0.16;
    bush.add(leaf);
    const bloomMat = new THREE.MeshBasicMaterial({
      color: flowerColors[Math.floor(rng() * flowerColors.length)],
    });
    for (let b = 0; b < 3; b++) {
      const bloom = new THREE.Mesh(new THREE.SphereGeometry(0.11, 5, 4), bloomMat);
      bloom.position.set((rng() - 0.5) * 0.52, 0.36 + rng() * 0.16, (rng() - 0.5) * 0.52);
      bush.add(bloom);
    }
    group.add(bush);
  }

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
    group.add(rishiRig.group);
    residents.push({
      group: rishiRig.group,
      leftArm: rishiRig.leftArm,
      rightArm: rishiRig.rightArm,
      head: rishiRig.head,
      homeX: rx,
      homeZ: rz,
      baseY: ry,
      baseYaw: rYaw,
      phase: rng() * Math.PI * 2,
      isWife: false,
      partnerIdx: i,
    });

    // Wife standing/sitting faithfully alongside each Rishi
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
    group.add(wifeRig.group);
    residents.push({
      group: wifeRig.group,
      leftArm: wifeRig.leftArm,
      rightArm: wifeRig.rightArm,
      head: wifeRig.head,
      homeX: wx,
      homeZ: wz,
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
    child.group.position.set(bx, by, bz);
    child.group.rotation.y = 0;
    group.add(child.group);
    residents.push({
      group: child.group,
      leftArm: child.leftArm,
      rightArm: child.rightArm,
      head: child.head,
      homeX: bx,
      homeZ: bz,
      baseY: by,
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
      const built = buildQuadrupedAnimal(kind, mat, accent, hornMat);
      built.root.position.set(ax, ay, az);
      group.add(built.root);
      animals.push({
        kind,
        root: built.root,
        legs: built.legs,
        tail: built.tail,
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
        waitTimer: 1 + rng() * 4,
        voiceTimer: 4 + rng() * 10,
        baseY: ay,
      });
    }
  };
  spawnSpecies('COW', isMobile ? 4 : 6, cowMat, cowAccent, 32, 1.4);
  spawnSpecies('BUFFALO', isMobile ? 3 : 4, bufMat, bufMat, 36, 1.15);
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
    const wingGeo = new THREE.PlaneGeometry(0.28, 0.22);
    const lw = new THREE.Mesh(wingGeo, wMat);
    lw.position.x = -0.14;
    const rw = new THREE.Mesh(wingGeo, wMat);
    rw.position.x = 0.14;
    bf.add(lw, rw);
    const bcx = cx + (rng() - 0.5) * 68;
    const bcz = cz + (rng() - 0.5) * 68;
    const bcy = groundHeightAt(bcx, bcz) + 1.4 + rng() * 2.4;
    bf.position.set(bcx, bcy, bcz);
    group.add(bf);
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

  // 8. Six Viradha Rakshasa Guards patrolling the village edge
  const guards: GuardAgent[] = [];
  const gSkinMat = new THREE.MeshStandardMaterial({ color: 0x5c1a24, roughness: 0.72 });
  const gArmorMat = new THREE.MeshStandardMaterial({ color: 0x1e191e, roughness: 0.45, metalness: 0.6 });
  for (let i = 0; i < GUARD_COUNT; i++) {
    const ang = (i / GUARD_COUNT) * Math.PI * 2;
    const gx = VIRADHA_ARENA_X + Math.cos(ang) * 18;
    const gz = VIRADHA_ARENA_Z + Math.sin(ang) * 16;
    const gy = groundHeightAt(gx, gz);

    const gr = new THREE.Group();
    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.05, 0.55), gSkinMat);
    torso.position.y = 1.5;
    gr.add(torso);
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.32, 7, 6), gSkinMat);
    head.position.y = 2.3;
    gr.add(head);
    const la = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.88, 6), gArmorMat);
    la.position.set(-0.62, 1.45, 0.1);
    gr.add(la);
    const ra = new THREE.Mesh(new THREE.CylinderGeometry(0.13, 0.11, 0.88, 6), gArmorMat);
    ra.position.set(0.62, 1.45, 0.1);
    gr.add(ra);
    const ll = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.92, 6), gArmorMat);
    ll.position.set(-0.26, 0.46, 0);
    gr.add(ll);
    const rl = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.13, 0.92, 6), gArmorMat);
    rl.position.set(0.26, 0.46, 0);
    gr.add(rl);

    const hpBg = new THREE.Mesh(
      new THREE.PlaneGeometry(1.15, 0.16),
      new THREE.MeshBasicMaterial({ color: 0x1a090d, side: THREE.DoubleSide })
    );
    hpBg.position.y = 3.05;
    gr.add(hpBg);
    const hpBarFill = new THREE.Mesh(
      new THREE.PlaneGeometry(1.08, 0.11),
      new THREE.MeshBasicMaterial({ color: 0xf43f5e, side: THREE.DoubleSide })
    );
    hpBarFill.position.set(0, 3.05, 0.02);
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
      viradhaRig.dizzyGroup.visible = false;
    } else if (next === 'BOSS_FIGHT') {
      viradhaRig.root.visible = true;
      viradhaHp = VIRADHA_MAX_HP;
      viradhaHitCount = 0;
      viradhaStunTimer = 0;
      viradhaTelegraphTimer = 0;
      viradhaX = VIRADHA_ARENA_X;
      viradhaZ = VIRADHA_ARENA_Z;
      viradhaY = viradhaBaseY;
      viradhaRig.dizzyGroup.visible = false;
    } else if (next === 'COMPLETE') {
      viradhaRig.root.visible = false;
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
    viradhaStunTimer = 0;
    hitStopTimer = 0;
    const address = HERO_HINDI_ADDRESS[heroId];
    brahmaLine = `${address}, कोई भी अस्त्र या शस्त्र विराध को मार नहीं सकता! इसका अंत करने के लिए तुम्हें इसे जीवित ही धरती में दफ़न करना होगा!`;
    cinematicCaption = null;

    brahmaRig.root.visible = true;
    brahmaRig.root.position.set(viradhaX, viradhaBaseY + 1.8, viradhaZ - 3.6);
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
      if (phase !== 'BOSS_FIGHT' || activeMove !== null || moveCooldown > 0) {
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
      // Delay damage, shake, stun, shockwave & hit-stop until the EXACT visual strike frame in update()!
      if (move === 'GADA') {
        cb.onNotice('Charging Golden Gada Strike!');
      } else if (move === 'NECK_GRAB') {
        cb.onNotice('Gala Pakad — Leaping Grapple!');
      } else {
        cb.onNotice('Power Dhakka Thrust!');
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
              cb.onReward(45, 25);
              cb.onNotice(`Viradha Guard defeated (${guardsDefeated}/${GUARD_COUNT})`);
              if (guardsDefeated >= GUARD_COUNT) {
                setPhase('BOSS_FIGHT');
                cb.onNotice('Viradha Rakshas enters the battle! Use Dhakka, Gada & Gala Pakad!');
              }
            }
            return true;
          }
        }
      }

      // 2. Viradha Boss is IMMUNE to Astras & Weapons — deflects with golden sparks!
      if ((phase === 'BOSS_FIGHT' || phase === 'CLEAR_GUARDS') && viradhaRig.root.visible) {
        const dist = Math.hypot(x - viradhaX, z - viradhaZ);
        if (dist < 3.6 && Math.abs(y - (viradhaY + 2.4)) < 3.8) {
          deflectTimer = 0.65;
          immunityNotice = isAstra
            ? 'विराध पर किसी अस्त्र का प्रभाव नहीं! (Immune to Astras)'
            : 'विराध पर किसी शस्त्र का प्रभाव नहीं! (Use Dhakka / Gada / Gala Pakad)';
          immunityNoticeTimer = 3.2;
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

      // Check any Rishi in the Ashram village
      let bestDist = 8.5;
      let hit = false;
      for (let i = 0; i < residents.length; i++) {
        const r = residents[i];
        const d = Math.hypot(playerX - r.homeX, playerZ - r.homeZ);
        if (d < bestDist) {
          bestDist = d;
          hit = true;
        }
      }
      if (!hit) return null;
      const line =
        phase === 'COMPLETE'
          ? 'जय श्री राम! आपने विराध को जीवित दफ़न कर हमारे तपोवन को मुक्त करा दिया!'
          : RISHI_CONVERSATION_LINES[Math.floor(Math.random() * RISHI_CONVERSATION_LINES.length)];
      soundEngine.speakDivineHindiVoice(line, { pitch: 0.96, rate: 0.95 });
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
          // Wind-up pull back (0..0.32) -> Explosive lunging two-palm thrust (0.32..0.52) -> Recovery
          const lunge = t < 0.3 ? -0.18 * (t / 0.3) : t < 0.55 ? easeOutCubic((t - 0.3) / 0.25) : 1 - (t - 0.55) / 0.45;
          return {
            x: THREE.MathUtils.lerp(heroBasePos.x, viradhaX, Math.max(0, lunge) * 0.52),
            y: viradhaBaseY,
            z: THREE.MathUtils.lerp(heroBasePos.z, viradhaZ + 2.15, Math.max(-0.2, lunge) * 0.92),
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
        return {
          x: viradhaX,
          y: viradhaBaseY + (1 - slamDown) * 1.35 * grabIn,
          z: viradhaZ + 1.65 - slamDown * 0.4,
          yaw: Math.PI,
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
        (viradhaRig.deflectShield.material as THREE.MeshBasicMaterial).opacity =
          Math.min(0.7, deflectTimer * 1.1);
        viradhaRig.deflectShield.rotation.y += dt * 4.5;
      } else {
        (viradhaRig.deflectShield.material as THREE.MeshBasicMaterial).opacity = 0;
      }
      if (immunityNoticeTimer > 0) {
        immunityNoticeTimer -= dt;
        if (immunityNoticeTimer <= 0) immunityNotice = null;
      }

      // Freeze world animations cleanly during Lord Brahma's time-freeze revelation!
      const frozen = phase === 'BRAHMA_APPEAR';

      // Animate Yagya flames
      if (!frozen) {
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

      // Animate 50 Rishis, 50 Wives & 10 Children
      if (!frozen) {
        const captured =
          phase === 'MESSENGER_AYODHYA' ||
          phase === 'GO_TO_VILLAGE' ||
          phase === 'CLEAR_GUARDS' ||
          phase === 'BOSS_FIGHT';
        const cheering = phase === 'COMPLETE';
        for (let i = 0; i < residents.length; i++) {
          const r = residents[i];
          if (r.isChild) {
            r.head.rotation.x = 0.2 + Math.sin(elapsed * 2.6 + r.phase) * 0.14;
          } else if (captured) {
            // Huddled gently trembling while awaiting rescue
            r.head.rotation.y = Math.sin(elapsed * 2.2 + r.phase) * 0.22;
            r.leftArm.rotation.x = -1.6;
            r.rightArm.rotation.x = -1.6;
          } else if (cheering) {
            r.leftArm.rotation.x = -2.6 + Math.sin(elapsed * 6 + r.phase) * 0.25;
            r.rightArm.rotation.x = -2.6 - Math.sin(elapsed * 6 + r.phase) * 0.25;
            r.group.position.y = r.baseY + Math.abs(Math.sin(elapsed * 4.5 + r.phase)) * 0.22;
          } else {
            r.leftArm.rotation.x = -0.95 + Math.sin(elapsed * 1.4 + r.phase) * 0.08;
            r.rightArm.rotation.x = -0.95 + Math.sin(elapsed * 1.4 + r.phase) * 0.08;
          }
        }
      }

      // Animate Farm Animals & Wildlife with Voices when player visits the Rishi Village!
      const nearVillage = Math.hypot(playerX - cx, playerZ - cz) < 165;
      if (!frozen && nearVillage) {
        for (let i = 0; i < animals.length; i++) {
          const a = animals[i];
          a.waitTimer -= dt;
          if (a.waitTimer <= 0) {
            const ang = rng() * Math.PI * 2;
            const dist = 4 + rng() * 14;
            a.targetX = a.homeX + Math.cos(ang) * dist;
            a.targetZ = a.homeZ + Math.sin(ang) * dist;
            a.waitTimer = 3.5 + rng() * 5.0;
          }
          const dx = a.targetX - a.x;
          const dz = a.targetZ - a.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.6) {
            const step = Math.min(d, a.speed * dt);
            a.x += (dx / d) * step;
            a.z += (dz / d) * step;
            a.yaw = Math.atan2(dx, dz);
            a.phase += dt * (a.kind === 'RABBIT' ? 11 : 6);
            a.baseY = groundHeightAt(a.x, a.z);
            const hop = a.kind === 'RABBIT' ? Math.abs(Math.sin(a.phase)) * 0.24 : 0;
            a.root.position.set(a.x, a.baseY + hop, a.z);
            a.root.rotation.y = a.yaw;
            const swing = Math.sin(a.phase) * 0.42;
            a.legs[0].rotation.x = swing;
            a.legs[3].rotation.x = swing;
            a.legs[1].rotation.x = -swing;
            a.legs[2].rotation.x = -swing;
          } else {
            a.legs.forEach((l) => { l.rotation.x *= 0.85; });
          }
          if (a.tail) a.tail.rotation.z = Math.sin(elapsed * 3.5 + a.phase) * 0.35;

          // Audible Cow, Buffalo & Goat voices when player is close!
          if (a.kind === 'COW' || a.kind === 'BUFFALO' || a.kind === 'GOAT') {
            a.voiceTimer -= dt;
            if (a.voiceTimer <= 0) {
              a.voiceTimer = 10 + rng() * 14;
              const pDist = Math.hypot(playerX - a.x, playerZ - a.z);
              if (pDist < 55) {
                const vol = Math.max(0.18, 0.72 * (1 - pDist / 60));
                if (a.kind === 'COW') soundEngine.playCowMoo(vol);
                else if (a.kind === 'BUFFALO') soundEngine.playBuffaloBellow(vol);
                else soundEngine.playGoatBleat(vol);
              }
            }
          }
        }
      }

      // Animate Butterflies
      if (!frozen) {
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

      // Update Viradha Guard Rakshasas
      if (!frozen && phase === 'CLEAR_GUARDS') {
        for (let i = 0; i < guards.length; i++) {
          const g = guards[i];
          if (!g.alive) continue;
          const dx = playerX - g.x;
          const dz = playerZ - g.z;
          const d = Math.hypot(dx, dz);
          if (d < 42 && d > 2.4) {
            const step = 3.8 * dt;
            g.x += (dx / d) * step;
            g.z += (dz / d) * step;
            g.y = groundHeightAt(g.x, g.z);
            g.yaw = Math.atan2(dx, dz);
            g.phase += dt * 7.5;
            g.leftLeg.rotation.x = Math.sin(g.phase) * 0.55;
            g.rightLeg.rotation.x = -Math.sin(g.phase) * 0.55;
          } else if (d <= 2.4) {
            g.attackCooldown -= dt;
            if (g.attackCooldown <= 0) {
              g.attackCooldown = 1.65;
              callbacks.onDamagePlayer(6);
            }
          }
          g.root.position.set(g.x, g.y, g.z);
          g.root.rotation.y = g.yaw;
        }
      }

      // Decay screen impact flash, Viradha hit flash, fissure glow & seal pulse every real frame
      impactFlashAlpha = Math.max(0, impactFlashAlpha - dt * 3.8);
      if (viradhaHitFlashTimer > 0) {
        viradhaHitFlashTimer = Math.max(0, viradhaHitFlashTimer - dt);
        viradhaRig.skinMat.emissive.setHex(viradhaHitFlashTimer > 0 ? 0xffd27d : 0x1a0408);
        viradhaRig.skinMat.emissiveIntensity = viradhaHitFlashTimer > 0 ? 1.85 : 0.45;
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

      // Active Boss Combat Special Moves (Dhakka, Gada, Gala Pakad) + Stun & Club Telegraph
      if (phase === 'BOSS_FIGHT') {
        viradhaRig.auraRing.rotation.z += simDt * (viradhaTelegraphTimer > 0 ? 4.8 : 1.4);
        if (activeMove !== null) {
          activeMoveTimer += simDt;
          const t = Math.min(1, activeMoveTimer / Math.max(0.01, activeMoveDuration));
          if (activeMove === 'DHAKKA') {
            if (t >= 0.34 && !activeMoveImpactFired) {
              activeMoveImpactFired = true;
              viradhaHp = Math.max(120, viradhaHp - 165);
              hitStopTimer = 0.075;
              impactFlashAlpha = 0.55;
              viradhaHitFlashTimer = 0.16;
              viradhaStunTimer = 2.0;
              soundEngine.playPitSealBoom();
              callbacks.onScreenShake(0.95);
              spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xfef08a, 0.8, 7.2, 0.5);
              spawnDustPlume(viradhaX, viradhaY, viradhaZ, 8, 1.0);
              spawnDebris(viradhaX, viradhaY, viradhaZ, 6, 0.8);
              callbacks.onSpawnBurst(viradhaX, viradhaY + 2.1, viradhaZ, 'WHITE', 12);
              callbacks.onNotice('Dhakka Impact! Viradha staggered back!');
            }
            const slide = t < 0.34 ? 0 : easeOutCubic((t - 0.34) / 0.66);
            viradhaRig.body.rotation.x = -Math.sin(slide * Math.PI) * 0.58;
            viradhaRig.leftArm.rotation.x = -0.7 * slide;
            viradhaRig.rightArm.rotation.x = -0.7 * slide;
            viradhaRig.root.position.set(viradhaX, viradhaY, viradhaZ - Math.sin(slide * Math.PI) * 3.8);
          } else if (activeMove === 'GADA') {
            if (t >= 0.54 && !activeMoveImpactFired) {
              activeMoveImpactFired = true;
              viradhaHp = Math.max(120, viradhaHp - 230);
              hitStopTimer = 0.1;
              impactFlashAlpha = 0.78;
              viradhaHitFlashTimer = 0.22;
              viradhaStunTimer = 2.6;
              soundEngine.playGadaHeavySlam();
              callbacks.onScreenShake(1.35);
              spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xfbbf24, 1.0, 9.5, 0.62);
              spawnShockwave(viradhaX, viradhaY + 0.08, viradhaZ, 0xd6b07c, 0.8, 6.8, 0.5);
              spawnDustPlume(viradhaX, viradhaY, viradhaZ, 12, 1.25);
              spawnDebris(viradhaX, viradhaY, viradhaZ, 10, 1.05);
              callbacks.onSpawnBurst(viradhaX, viradhaY + 2.6, viradhaZ, 'GOLD', 18);
              callbacks.onNotice('Mighty Gada Strike! VIRADHA STUNNED!');
            }
            const hit = t < 0.54 ? 0 : Math.sin(((t - 0.54) / 0.46) * Math.PI);
            viradhaRig.body.rotation.x = -hit * 0.64;
            viradhaRig.head.rotation.z = hit * 0.52;
            viradhaRig.root.position.set(viradhaX, viradhaY + hit * 0.35, viradhaZ - hit * 1.9);
          } else {
            // NECK_GRAB — frantic struggle -> heavy ground slam!
            if (t >= 0.78 && !activeMoveImpactFired) {
              activeMoveImpactFired = true;
              viradhaHp = Math.max(120, viradhaHp - 200);
              hitStopTimer = 0.095;
              impactFlashAlpha = 0.68;
              viradhaHitFlashTimer = 0.2;
              viradhaStunTimer = 2.8;
              soundEngine.playGroundCrackImpact();
              callbacks.onScreenShake(1.3);
              spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xf97316, 1.0, 8.6, 0.58);
              spawnDustPlume(viradhaX, viradhaY, viradhaZ, 12, 1.3);
              spawnDebris(viradhaX, viradhaY, viradhaZ, 10, 1.0);
              callbacks.onSpawnBurst(viradhaX, viradhaY + 1.2, viradhaZ, 'GOLD', 14);
              callbacks.onNotice('Gala Pakad Slam! VIRADHA STUNNED!');
            }
            const slam = t > 0.74 ? easeInCubic((t - 0.74) / 0.26) : 0;
            viradhaRig.body.rotation.y = slam < 0.1 ? Math.sin(t * Math.PI * 10) * 0.28 : 0;
            viradhaRig.body.rotation.x = -slam * 0.9;
            viradhaRig.leftArm.rotation.x = -1.9 + Math.sin(t * 24) * 0.35;
            viradhaRig.rightArm.rotation.x = -1.9 - Math.sin(t * 24) * 0.35;
            viradhaRig.leftLeg.rotation.x = Math.sin(t * 26) * 0.48 * (1 - slam);
            viradhaRig.rightLeg.rotation.x = -Math.sin(t * 26) * 0.48 * (1 - slam);
          }

          viradhaRig.dizzyGroup.visible = viradhaStunTimer > 0;
          viradhaRig.dizzyGroup.rotation.y += simDt * 5.8;

          if (activeMoveTimer >= activeMoveDuration) {
            activeMove = null;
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
        } else {
          // Track player hero position cleanly for cinematic framing
          heroBasePos.set(playerX, playerY, playerZ);
          if (viradhaStunTimer > 0) {
            viradhaStunTimer = Math.max(0, viradhaStunTimer - simDt);
            viradhaRig.dizzyGroup.visible = true;
            viradhaRig.dizzyGroup.rotation.y += simDt * 5.6;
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
              const sw = Math.sin(elapsed * 5.4) * 0.44;
              viradhaRig.leftLeg.rotation.x = sw;
              viradhaRig.rightLeg.rotation.x = -sw;
              viradhaRig.leftArm.rotation.x = -sw * 0.6;
              viradhaRig.rightArm.rotation.x = -0.35 + sw * 0.5;
              viradhaRig.body.rotation.x = 0.08;
            } else if (d <= 3.8) {
              if (viradhaTelegraphTimer > 0) {
                viradhaTelegraphTimer -= simDt;
                viradhaRig.rightArm.rotation.x = -2.4;
                viradhaRig.body.rotation.x = -0.18;
                (viradhaRig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xff1e42);
                if (viradhaTelegraphTimer <= 0) {
                  (viradhaRig.auraRing.material as THREE.MeshBasicMaterial).color.setHex(0xf43f5e);
                  viradhaRig.rightArm.rotation.x = -0.25;
                  callbacks.onDamagePlayer(10);
                  callbacks.onScreenShake(0.58);
                  spawnShockwave(viradhaX, viradhaY, viradhaZ, 0xf43f5e, 0.7, 5.2, 0.45);
                  spawnDustPlume(viradhaX, viradhaY, viradhaZ, 6, 0.85);
                }
              } else {
                viradhaAttackCd -= simDt;
                if (viradhaAttackCd <= 0) {
                  viradhaAttackCd = 2.4;
                  viradhaTelegraphTimer = 0.52;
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
          viradhaRig.root.position.set(VIRADHA_PIT_X, pitBaseY + fall * 0.55 + bounce, VIRADHA_PIT_Z - 4.2 - fall * 0.4);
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
  };

  return system;
}
