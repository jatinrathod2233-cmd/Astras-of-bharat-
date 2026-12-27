import * as THREE from 'three';
import {
  DEMON_VILLAGE_CENTER_X,
  DEMON_VILLAGE_CENTER_Z,
  groundHeightAt,
} from './worldData';
import type {
  HanumanSiddhiHudState,
  HanumanSizeMode,
} from '../types/world';

const STORAGE_KEY = 'astras_hanuman_siddhi_v1';
export const TOTAL_CAPTIVES = 50;
export const AYODHYA_SAFE_ZONE = { x: 0, z: 12, radius: 9.5 };
export const DEMON_VILLAGE_ENTRY = {
  x: DEMON_VILLAGE_CENTER_X - 75,
  z: DEMON_VILLAGE_CENTER_Z,
};

interface SavedSiddhiData {
  missionStage: 1 | 2 | 3 | 4;
  rescuedCount: number;
  gatesPassed: number;
  bouldersSmashed: number;
  animaUnlocked: boolean;
  mahimaLevel: 0 | 1 | 2;
  masterUnlocked: boolean;
}

interface CaptiveEntity {
  id: number;
  mesh: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  beacon: THREE.Mesh;
  homeX: number;
  homeY: number;
  homeZ: number;
  state: 'CAPTIVE' | 'CARRIED' | 'RESCUED';
  safeSlotIdx: number;
  phase: number;
}

interface AnimaGateEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  passed: boolean;
  group: THREE.Group;
  sealMat: THREE.MeshBasicMaterial;
}

interface MahimaBoulderEntity {
  id: number;
  x: number;
  y: number;
  z: number;
  smashed: boolean;
  mesh: THREE.Mesh;
  ringMesh: THREE.Mesh;
}

function loadSaved(): SavedSiddhiData {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (raw) {
      const p = JSON.parse(raw) as Partial<SavedSiddhiData>;
      return {
        missionStage: (p.missionStage === 2 || p.missionStage === 3 || p.missionStage === 4 ? p.missionStage : 1),
        rescuedCount: Math.max(0, Math.min(TOTAL_CAPTIVES, Number(p.rescuedCount) || 0)),
        gatesPassed: Math.max(0, Math.min(3, Number(p.gatesPassed) || 0)),
        bouldersSmashed: Math.max(0, Math.min(3, Number(p.bouldersSmashed) || 0)),
        animaUnlocked: Boolean(p.animaUnlocked),
        mahimaLevel: p.mahimaLevel === 2 ? 2 : p.mahimaLevel === 1 ? 1 : 0,
        masterUnlocked: Boolean(p.masterUnlocked),
      };
    }
  } catch {
    // Ignore storage restrictions
  }
  return {
    missionStage: 1,
    rescuedCount: 0,
    gatesPassed: 0,
    bouldersSmashed: 0,
    animaUnlocked: false,
    mahimaLevel: 0,
    masterUnlocked: false,
  };
}

function persistSaved(data: SavedSiddhiData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore storage restrictions
  }
}

type CaptiveArchetype = 'MAN' | 'WOMAN' | 'CHILD';

function createCaptiveVillagerMesh(
  robeHex: number,
  archetype: CaptiveArchetype
): { group: THREE.Group; leftArm: THREE.Group; rightArm: THREE.Group } {
  const g = new THREE.Group();
  const isWoman = archetype === 'WOMAN';
  const isChild = archetype === 'CHILD';

  const robeMat = new THREE.MeshStandardMaterial({ color: robeHex, roughness: 0.72 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc98c63, roughness: 0.58 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1b1411, roughness: 0.85 });
  const accentMat = new THREE.MeshStandardMaterial({ color: 0xf1c24b, roughness: 0.45, metalness: 0.5 });

  // Grounded sandals / feet seated flush at y = 0
  [-1, 1].forEach((side) => {
    const foot = new THREE.Mesh(
      new THREE.BoxGeometry(0.085, 0.04, 0.16),
      hairMat
    );
    foot.position.set(side * 0.095, 0.02, 0.03);
    g.add(foot);
  });

  // Lower robe (dhoti / flared saree skirt / child kurta hem)
  const lower = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isWoman ? 0.165 : 0.185,
      isWoman ? 0.285 : 0.225,
      0.72,
      10
    ),
    robeMat
  );
  lower.position.y = 0.40;
  g.add(lower);

  // Upper torso with natural taper & waist sash
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(
      isWoman ? 0.162 : 0.195,
      isWoman ? 0.135 : 0.172,
      0.40,
      10
    ),
    isWoman ? robeMat : skinMat
  );
  torso.position.y = 0.94;
  g.add(torso);

  const sash = new THREE.Mesh(
    new THREE.TorusGeometry(isWoman ? 0.158 : 0.182, 0.02, 6, 14),
    accentMat
  );
  sash.rotation.x = Math.PI / 2;
  sash.position.y = 0.76;
  g.add(sash);

  // Solid neck bridge connecting torso cleanly to sculpted head (no floating gap)
  const neck = new THREE.Mesh(
    new THREE.CylinderGeometry(0.056, 0.07, 0.11, 8),
    skinMat
  );
  neck.position.y = 1.18;
  g.add(neck);

  // Head scaled slightly larger proportionally on CHILD
  const headRadius = isChild ? 0.175 : 0.155;
  const head = new THREE.Mesh(new THREE.SphereGeometry(headRadius, 10, 8), skinMat);
  head.position.y = 1.34;
  g.add(head);

  // Hair cap + distinct silhouette headgear (bun for woman, turban for man, tuft for child)
  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(headRadius + 0.004, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.56),
    hairMat
  );
  hair.position.y = 1.355;
  g.add(hair);

  if (isWoman) {
    const bun = new THREE.Mesh(new THREE.SphereGeometry(0.068, 8, 7), hairMat);
    bun.position.set(0, 1.34, -0.15);
    g.add(bun);
  } else if (isChild) {
    const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.044, 0.09, 6), hairMat);
    tuft.position.set(0, 1.53, -0.04);
    tuft.rotation.x = -0.35;
    g.add(tuft);
  } else {
    const turban = new THREE.Mesh(
      new THREE.TorusGeometry(0.125, 0.042, 7, 14),
      accentMat
    );
    turban.rotation.x = Math.PI / 2;
    turban.position.set(0, 1.44, -0.005);
    g.add(turban);
  }

  // Shoulder-pivoted articulated arms with shoulder balls & hands (no clipping)
  const makePivotArm = (side: -1 | 1): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(side * (isWoman ? 0.215 : 0.245), 1.09, 0);

    const shoulderBall = new THREE.Mesh(
      new THREE.SphereGeometry(0.052, 8, 7),
      isWoman ? robeMat : skinMat
    );
    pivot.add(shoulderBall);

    const limb = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.036, 0.44, 7),
      skinMat
    );
    limb.position.y = -0.22;
    pivot.add(limb);

    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.04, 7, 6), skinMat);
    hand.position.y = -0.45;
    pivot.add(hand);

    pivot.rotation.z = side * 2.55;
    return pivot;
  };

  const leftArm = makePivotArm(-1);
  const rightArm = makePivotArm(1);
  g.add(leftArm, rightArm);

  // Uniform class scaling keeps anatomy undistorted
  const classScale = isChild ? 0.72 : isWoman ? 0.94 : 1.0;
  g.scale.setScalar(classScale);

  return { group: g, leftArm, rightArm };
}

export interface HanumanRescueEvent {
  type: 'LIFTED' | 'DELIVERED' | 'UNLOCK_ANIMA' | 'UNLOCK_MAHIMA_1' | 'UNLOCK_MAHIMA_2' | 'GATE_PASSED' | 'BOULDER_SMASHED' | 'MASTERY_COMPLETE';
  message: string;
}

export interface HanumanRescueSystem {
  group: THREE.Group;
  isActive: () => boolean;
  startMission: () => void;
  resetMissionProgress: () => void;
  setSizeMode: (mode: HanumanSizeMode) => { ok: boolean; notice: string };
  getSizeMode: () => HanumanSizeMode;
  getTargetScaleMultiplier: () => number;
  getCarryCap: () => number;
  liftNearbyCaptives: (px: number, py: number, pz: number) => HanumanRescueEvent | null;
  update: (
    dt: number,
    elapsed: number,
    px: number,
    py: number,
    pz: number,
    isHanuman: boolean
  ) => HanumanRescueEvent[];
  buildHudState: (px: number, pz: number, currentScale: number) => HanumanSiddhiHudState;
  getActiveGuidanceTarget: (
    px: number,
    pz: number
  ) => {
    missionId: string;
    x: number;
    z: number;
    arrivalRadius: number;
    colorHex: number;
    isDeliverMode: boolean;
  } | null;
  focusStage: (stage: 1 | 2 | 3) => void;
}

export function buildHanumanRescueSystem(): HanumanRescueSystem {
  const group = new THREE.Group();
  group.name = 'SundaraKandaHanumanRescue';

  const saved = loadSaved();
  let missionActive = false;
  let sizeMode: HanumanSizeMode = 'NORMAL';
  let carryingList: CaptiveEntity[] = [];

  // 1. Ayodhya Safe Sanctuary Zone Drop-Off Ring at (0, 12)
  const safeY = groundHeightAt(AYODHYA_SAFE_ZONE.x, AYODHYA_SAFE_ZONE.z);
  const safeRingGroup = new THREE.Group();
  safeRingGroup.position.set(AYODHYA_SAFE_ZONE.x, safeY + 0.14, AYODHYA_SAFE_ZONE.z);
  const safeRingMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
  });
  const safeRing = new THREE.Mesh(
    new THREE.RingGeometry(AYODHYA_SAFE_ZONE.radius - 1.1, AYODHYA_SAFE_ZONE.radius, 40),
    safeRingMat
  );
  safeRing.rotation.x = -Math.PI / 2;
  safeRingGroup.add(safeRing);

  const safePillarMat = new THREE.MeshBasicMaterial({
    color: 0x34d399,
    transparent: true,
    opacity: 0.18,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const safePillar = new THREE.Mesh(
    new THREE.CylinderGeometry(AYODHYA_SAFE_ZONE.radius * 0.45, AYODHYA_SAFE_ZONE.radius * 0.72, 110, 20, 1, true),
    safePillarMat
  );
  safePillar.position.y = 55;
  safeRingGroup.add(safePillar);
  safeRingGroup.visible = false;
  group.add(safeRingGroup);

  // 2. Spawn ALL 50 Captive Ayodhya NPCs inside Demon Village in 5 distinct glowing clusters of 10!
  const robePalette = [0xf59e0b, 0x10b981, 0xf8fafc, 0xec4899, 0x38bdf8, 0xf97316];
  const campOffsets: Array<[number, number]> = [
    [-46, -24],
    [-22, 26],
    [14, -26],
    [32, 24],
    [-6, 0],
  ];

  const captives: CaptiveEntity[] = [];
  const beaconGeo = new THREE.CylinderGeometry(0.18, 0.45, 22, 8, 1, true);
  const beaconMat = new THREE.MeshBasicMaterial({
    color: 0xfacc15,
    transparent: true,
    opacity: 0.24,
    side: THREE.DoubleSide,
    depthWrite: false,
  });

  for (let i = 0; i < TOTAL_CAPTIVES; i++) {
    const campIdx = Math.floor(i / 10);
    const localIdx = i % 10;
    const [ox, oz] = campOffsets[campIdx];
    const ang = (localIdx / 10) * Math.PI * 2;
    const rad = localIdx < 3 ? 2.4 : 4.8 + (localIdx % 2) * 1.4;
    const hx = DEMON_VILLAGE_CENTER_X + ox + Math.cos(ang) * rad;
    const hz = DEMON_VILLAGE_CENTER_Z + oz + Math.sin(ang) * rad;
    const hy = groundHeightAt(hx, hz);

    const archetype: CaptiveArchetype =
      i % 5 === 4 ? 'CHILD' : i % 2 === 1 ? 'WOMAN' : 'MAN';
    const built = createCaptiveVillagerMesh(robePalette[i % robePalette.length], archetype);
    const mesh = built.group;
    const beacon = new THREE.Mesh(beaconGeo, beaconMat);
    beacon.position.y = 11;
    // Show one beacon per group lead so visuals stay crisp and bright from afar
    beacon.visible = localIdx === 0;
    mesh.add(beacon);

    const isAlreadyRescued = i < saved.rescuedCount;
    const slotRow = Math.floor(i / 10);
    const slotCol = i % 10;
    if (isAlreadyRescued) {
      const rx = AYODHYA_SAFE_ZONE.x + (slotCol - 4.5) * 1.5;
      const rz = AYODHYA_SAFE_ZONE.z + (slotRow - 2) * 1.8;
      mesh.position.set(rx, groundHeightAt(rx, rz), rz);
      beacon.visible = false;
      built.leftArm.rotation.z = -0.14;
      built.rightArm.rotation.z = 0.14;
    } else {
      mesh.position.set(hx, hy, hz);
    }

    mesh.visible = false;
    group.add(mesh);

    captives.push({
      id: i,
      mesh,
      leftArm: built.leftArm,
      rightArm: built.rightArm,
      beacon,
      homeX: hx,
      homeY: hy,
      homeZ: hz,
      state: isAlreadyRescued ? 'RESCUED' : 'CAPTIVE',
      safeSlotIdx: i,
      phase: i * 0.73,
    });
  }

  // 3. Mission 2 — 3 Narrow Low Anima Siddhi Barrier Gates (slip through in Anima Shrink Form!)
  const gateCoords: Array<[number, number]> = [
    [DEMON_VILLAGE_CENTER_X - 88, -14],
    [DEMON_VILLAGE_CENTER_X - 64, 16],
    [DEMON_VILLAGE_CENTER_X - 42, -6],
  ];
  const animaGates: AnimaGateEntity[] = gateCoords.map(([gx, gz], idx) => {
    const gy = groundHeightAt(gx, gz);
    const gg = new THREE.Group();
    gg.position.set(gx, gy, gz);

    const frameMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.8 });
    [-2.8, 2.8].forEach((px) => {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.9, 5.2, 0.9), frameMat);
      pillar.position.set(px, 2.6, 0);
      gg.add(pillar);
    });
    const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.5, 3.3, 1.0), frameMat);
    lintel.position.set(0, 3.35, 0); // leaves a tight 1.7m low gap ONLY Anima shrunken form passes comfortably!
    gg.add(lintel);

    const sealMat = new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: idx < saved.gatesPassed ? 0.14 : 0.62,
      side: THREE.DoubleSide,
    });
    const seal = new THREE.Mesh(new THREE.PlaneGeometry(4.8, 1.7), sealMat);
    seal.position.set(0, 0.85, 0);
    gg.add(seal);

    gg.visible = false;
    group.add(gg);
    return {
      id: idx,
      x: gx,
      y: gy,
      z: gz,
      passed: idx < saved.gatesPassed,
      group: gg,
      sealMat,
    };
  });

  // 4. Mission 3 — 3 Colossal Mahima Siddhi Obsidian Boulders (shatter in Giant Form!)
  const boulderCoords: Array<[number, number]> = [
    [DEMON_VILLAGE_CENTER_X + 26, -28],
    [DEMON_VILLAGE_CENTER_X + 52, 0],
    [DEMON_VILLAGE_CENTER_X + 28, 30],
  ];
  const boulderMat = new THREE.MeshStandardMaterial({
    color: 0x26202a,
    roughness: 0.85,
    metalness: 0.12,
    flatShading: true,
  });
  const boulders: MahimaBoulderEntity[] = boulderCoords.map(([bx, bz], idx) => {
    const by = groundHeightAt(bx, bz);
    const mesh = new THREE.Mesh(new THREE.DodecahedronGeometry(3.8, 1), boulderMat);
    mesh.position.set(bx, by + 2.6, bz);
    mesh.castShadow = true;
    mesh.visible = false;
    group.add(mesh);

    const ringMesh = new THREE.Mesh(
      new THREE.RingGeometry(4.2, 4.9, 28),
      new THREE.MeshBasicMaterial({
        color: 0xf97316,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
      })
    );
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.set(bx, by + 0.18, bz);
    ringMesh.visible = false;
    group.add(ringMesh);

    return {
      id: idx,
      x: bx,
      y: by,
      z: bz,
      smashed: idx < saved.bouldersSmashed,
      mesh,
      ringMesh,
    };
  });

  const getCarryCap = () =>
    saved.masterUnlocked ? 50 : saved.mahimaLevel >= 1 ? 25 : 10;

  const getTargetScaleMultiplier = () => {
    if (sizeMode === 'ANIMA' && saved.animaUnlocked) return 0.36;
    if (sizeMode === 'MAHIMA' && saved.mahimaLevel >= 1) {
      return saved.mahimaLevel >= 2 ? 2.4 : 1.75;
    }
    return 1.0;
  };

  const syncWorldVisibility = () => {
    safeRingGroup.visible = missionActive;
    for (let i = 0; i < captives.length; i++) {
      captives[i].mesh.visible = missionActive;
    }
    for (let i = 0; i < animaGates.length; i++) {
      animaGates[i].group.visible = missionActive && saved.missionStage >= 2;
    }
    for (let i = 0; i < boulders.length; i++) {
      const b = boulders[i];
      const show = missionActive && saved.missionStage >= 3 && !b.smashed;
      b.mesh.visible = show;
      b.ringMesh.visible = show;
    }
  };

  const countNearbyCaptives = (px: number, pz: number, radius = 12.5) => {
    let n = 0;
    const rSq = radius * radius;
    for (let i = 0; i < captives.length; i++) {
      const c = captives[i];
      if (c.state !== 'CAPTIVE') continue;
      const dx = c.homeX - px;
      const dz = c.homeZ - pz;
      if (dx * dx + dz * dz <= rSq) n++;
    }
    return n;
  };

  return {
    group,
    isActive: () => missionActive,
    startMission() {
      missionActive = true;
      syncWorldVisibility();
    },
    focusStage(stage) {
      missionActive = true;
      // Ensure the requested stage's props (gates/boulders) are visible even if player selects it directly
      if (stage >= 2) {
        saved.animaUnlocked = true;
        saved.missionStage = Math.max(saved.missionStage, stage) as 1 | 2 | 3 | 4;
      }
      if (stage >= 3 && saved.mahimaLevel < 1) {
        saved.mahimaLevel = 1;
      }
      persistSaved(saved);
      syncWorldVisibility();
    },
    resetMissionProgress() {
      saved.missionStage = 1;
      saved.rescuedCount = 0;
      saved.gatesPassed = 0;
      saved.bouldersSmashed = 0;
      saved.animaUnlocked = false;
      saved.mahimaLevel = 0;
      saved.masterUnlocked = false;
      sizeMode = 'NORMAL';
      carryingList = [];
      for (let i = 0; i < captives.length; i++) {
        const c = captives[i];
        c.state = 'CAPTIVE';
        c.mesh.position.set(c.homeX, c.homeY, c.homeZ);
        c.beacon.visible = i % 10 === 0;
      }
      animaGates.forEach((g) => {
        g.passed = false;
        g.sealMat.opacity = 0.62;
        g.sealMat.color.setHex(0x38bdf8);
      });
      boulders.forEach((b) => {
        b.smashed = false;
      });
      persistSaved(saved);
      syncWorldVisibility();
    },
    setSizeMode(mode) {
      if (mode === 'ANIMA' && !saved.animaUnlocked) {
        return {
          ok: false,
          notice: 'Rescue 25/50 captives in Sundara Kanda to unlock Anima Siddhi (Shrink)!',
        };
      }
      if (mode === 'MAHIMA' && saved.mahimaLevel === 0) {
        return {
          ok: false,
          notice: 'Complete the 50/50 Rescue to unlock Mahima Siddhi (Giant Form)!',
        };
      }
      sizeMode = mode;
      return {
        ok: true,
        notice:
          mode === 'ANIMA'
            ? 'Anima Siddhi Active — Miniature Agile Form (0.36×)'
            : mode === 'MAHIMA'
            ? `Mahima Siddhi Active — Colossal Form (${getTargetScaleMultiplier().toFixed(2)}×)`
            : 'Restored Lord Hanuman to Normal Form (1.0×)',
      };
    },
    getSizeMode: () => sizeMode,
    getTargetScaleMultiplier,
    getCarryCap,
    liftNearbyCaptives(px, _py, pz) {
      if (!missionActive) return null;
      const cap = getCarryCap();
      if (carryingList.length >= cap) return null;
      let lifted = 0;
      const rSq = 18 * 18;
      for (let i = 0; i < captives.length && carryingList.length < cap; i++) {
        const c = captives[i];
        if (c.state !== 'CAPTIVE') continue;
        const dx = c.homeX - px;
        const dz = c.homeZ - pz;
        if (dx * dx + dz * dz <= rSq) {
          c.state = 'CARRIED';
          c.beacon.visible = false;
          carryingList.push(c);
          lifted++;
        }
      }
      if (lifted === 0) return null;
      return {
        type: 'LIFTED',
        message: `Lifted ${lifted} captives (${carryingList.length}/${cap} carrying) — Return to Ayodhya Sanctuary!`,
      };
    },
    update(dt, elapsed, px, py, pz, isHanuman) {
      const events: HanumanRescueEvent[] = [];
      if (!missionActive) return events;

      // Pulse Ayodhya safe sanctuary ring
      safeRingMat.opacity = 0.5 + Math.sin(elapsed * 2.8) * 0.22;
      const rs = 1.0 + Math.sin(elapsed * 2.0) * 0.03;
      safeRing.scale.set(rs, rs, 1);

      // Sway unrescued captives & orbit carried captives in golden aura around Hanuman!
      const carryCount = carryingList.length;
      const curScale = getTargetScaleMultiplier();
      for (let i = 0; i < captives.length; i++) {
        const c = captives[i];
        if (c.state === 'CAPTIVE') {
          c.mesh.rotation.y = Math.sin(elapsed * 1.4 + c.phase) * 0.35;
          c.mesh.position.y = c.homeY + Math.abs(Math.sin(elapsed * 3.1 + c.phase)) * 0.14;
          const wave = Math.sin(elapsed * 5.2 + c.phase) * 0.24;
          c.leftArm.rotation.z = -2.55 - wave;
          c.rightArm.rotation.z = 2.55 + wave;
        }
      }
      for (let k = 0; k < carryCount; k++) {
        const c = carryingList[k];
        const ringAng = elapsed * 1.3 + (k / Math.max(1, carryCount)) * Math.PI * 2;
        const orbitR = (1.6 + Math.floor(k / 10) * 0.95) * Math.max(0.85, Math.min(1.6, curScale));
        const orbitH = (1.9 + (k % 3) * 0.55) * Math.max(0.75, Math.min(1.5, curScale));
        const tx = px + Math.cos(ringAng) * orbitR;
        const tz = pz + Math.sin(ringAng) * orbitR;
        const ty = py + orbitH + Math.sin(elapsed * 3.0 + k) * 0.14;
        c.mesh.position.lerp(new THREE.Vector3(tx, ty, tz), Math.min(1, dt * 9));
        c.mesh.rotation.y = -ringAng;
        const cheer = Math.sin(elapsed * 6.0 + k) * 0.18;
        c.leftArm.rotation.z = -2.62 - cheer;
        c.rightArm.rotation.z = 2.62 + cheer;
      }

      // Auto-deliver carried captives when entering Ayodhya Safe Sanctuary Zone!
      if (carryCount > 0) {
        const distSafe = Math.hypot(px - AYODHYA_SAFE_ZONE.x, pz - AYODHYA_SAFE_ZONE.z);
        if (distSafe <= AYODHYA_SAFE_ZONE.radius + 3.0 && py < 28) {
          const deliveredNow = carryingList.length;
          for (let k = 0; k < carryingList.length; k++) {
            const c = carryingList[k];
            c.state = 'RESCUED';
            c.leftArm.rotation.z = -0.14;
            c.rightArm.rotation.z = 0.14;
            const slotRow = Math.floor(c.safeSlotIdx / 10);
            const slotCol = c.safeSlotIdx % 10;
            const rx = AYODHYA_SAFE_ZONE.x + (slotCol - 4.5) * 1.5;
            const rz = AYODHYA_SAFE_ZONE.z + (slotRow - 2) * 1.8;
            c.mesh.position.set(rx, groundHeightAt(rx, rz), rz);
            saved.rescuedCount = Math.min(TOTAL_CAPTIVES, saved.rescuedCount + 1);
          }
          carryingList = [];
          events.push({
            type: 'DELIVERED',
            message: `${deliveredNow} villagers safe in Ayodhya! (${saved.rescuedCount}/${TOTAL_CAPTIVES})`,
          });

          if (saved.rescuedCount >= 25 && !saved.animaUnlocked) {
            saved.animaUnlocked = true;
            events.push({
              type: 'UNLOCK_ANIMA',
              message: 'ANIMA SIDDHI UNLOCKED! Press Z to shrink to 0.36× size!',
            });
          }
          if (saved.rescuedCount >= TOTAL_CAPTIVES && saved.mahimaLevel === 0) {
            saved.mahimaLevel = 1;
            saved.missionStage = Math.max(saved.missionStage, 2) as 1 | 2 | 3 | 4;
            events.push({
              type: 'UNLOCK_MAHIMA_1',
              message: '50/50 RESCUED! Mahima Lv.1 (1.75×) & Mission 2 Anima Gates Unlocked!',
            });
            syncWorldVisibility();
          }
          persistSaved(saved);
        }
      }

      // Mission 2: Pass through the 3 narrow Anima Barrier Gates while shrunk!
      if (isHanuman && saved.missionStage >= 2 && sizeMode === 'ANIMA') {
        for (let i = 0; i < animaGates.length; i++) {
          const g = animaGates[i];
          if (g.passed) continue;
          if (Math.hypot(px - g.x, pz - g.z) < 3.4) {
            g.passed = true;
            g.sealMat.opacity = 0.14;
            g.sealMat.color.setHex(0x34d399);
            saved.gatesPassed = Math.min(3, animaGates.filter((x) => x.passed).length);
            events.push({
              type: 'GATE_PASSED',
              message: `Anima Gate Infiltrated! (${saved.gatesPassed}/3)`,
            });
            if (saved.gatesPassed >= 3 && saved.mahimaLevel < 2) {
              saved.mahimaLevel = 2;
              saved.missionStage = Math.max(saved.missionStage, 3) as 1 | 2 | 3 | 4;
              events.push({
                type: 'UNLOCK_MAHIMA_2',
                message: 'FULL MAHIMA SIDDHI UNLOCKED (2.4× Giant)! Clear 3 Obsidian Boulders!',
              });
              syncWorldVisibility();
            }
            persistSaved(saved);
          }
        }
      }

      // Mission 3: Shatter the 3 colossal Obsidian Boulders while in Giant Mahima Form!
      if (isHanuman && saved.missionStage >= 3 && sizeMode === 'MAHIMA') {
        for (let i = 0; i < boulders.length; i++) {
          const b = boulders[i];
          if (b.smashed) continue;
          if (Math.hypot(px - b.x, pz - b.z) < 6.4) {
            b.smashed = true;
            b.mesh.visible = false;
            b.ringMesh.visible = false;
            saved.bouldersSmashed = Math.min(3, boulders.filter((x) => x.smashed).length);
            events.push({
              type: 'BOULDER_SMASHED',
              message: `Obsidian Boulder Shattered! (${saved.bouldersSmashed}/3)`,
            });
            if (saved.bouldersSmashed >= 3 && !saved.masterUnlocked) {
              saved.masterUnlocked = true;
              saved.missionStage = 4;
              events.push({
                type: 'MASTERY_COMPLETE',
                message: 'SUNDARA KANDA MASTERED! Full Anima & Mahima Siddhi + 50 Carry Cap!',
              });
            }
            persistSaved(saved);
          }
        }
      }

      return events;
    },
    buildHudState(px, pz, currentScale) {
      const distDemon = Math.hypot(
        px - DEMON_VILLAGE_CENTER_X,
        pz - DEMON_VILLAGE_CENTER_Z
      );
      let missionTitle = 'Rescue of the 50 Captives';
      let missionHint =
        carryingList.length > 0
          ? `Carrying ${carryingList.length}/${getCarryCap()} — Fly/run back to Ayodhya green ring!`
          : `Demon Village: Lift captives (E) · ${saved.rescuedCount}/${TOTAL_CAPTIVES} safe`;

      if (saved.missionStage === 2) {
        missionTitle = 'Lanka Gate Infiltration (Anima)';
        missionHint = `Shrink with Anima (Z) & slip under 3 gates (${saved.gatesPassed}/3)`;
      } else if (saved.missionStage === 3) {
        missionTitle = 'Titan of Lanka (Mahima)';
        missionHint = `Grow with Mahima (M) & clear 3 Obsidian Boulders (${saved.bouldersSmashed}/3)`;
      } else if (saved.missionStage === 4) {
        missionTitle = 'Sundara Kanda Mastered';
        missionHint = 'Full Anima (Z) & Mahima (M) Siddhi unlocked for free roam!';
      }

      return {
        missionActive,
        missionStage: saved.missionStage,
        missionTitle,
        missionHint,
        rescuedCount: saved.rescuedCount,
        totalCaptives: TOTAL_CAPTIVES,
        carryingCount: carryingList.length,
        carryCap: getCarryCap(),
        nearCaptivesCount: missionActive ? countNearbyCaptives(px, pz) : 0,
        gatesPassed: saved.gatesPassed,
        totalGates: 3,
        bouldersSmashed: saved.bouldersSmashed,
        totalBoulders: 3,
        animaUnlocked: saved.animaUnlocked,
        mahimaUnlocked: saved.mahimaLevel >= 1,
        mahimaLevel: saved.mahimaLevel,
        masterUnlocked: saved.masterUnlocked,
        sizeMode,
        currentScale: Number(currentScale.toFixed(2)),
        atDemonVillage: distDemon < 140,
      };
    },
    getActiveGuidanceTarget(px, pz) {
      if (!missionActive) return null;
      // Carrying captives always directs Hanuman back to Ayodhya Safe Sanctuary Ring!
      if (carryingList.length > 0) {
        return {
          missionId: 'sundara_rescue_50',
          x: AYODHYA_SAFE_ZONE.x,
          z: AYODHYA_SAFE_ZONE.z,
          arrivalRadius: AYODHYA_SAFE_ZONE.radius,
          colorHex: 0x34d399,
          isDeliverMode: true,
        };
      }
      if (saved.missionStage === 1) {
        let best: CaptiveEntity | null = null;
        let bestDistSq = Infinity;
        for (let i = 0; i < captives.length; i++) {
          const c = captives[i];
          if (c.state !== 'CAPTIVE') continue;
          const dx = c.homeX - px;
          const dz = c.homeZ - pz;
          const dSq = dx * dx + dz * dz;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = c;
          }
        }
        if (best) {
          return {
            missionId: 'sundara_rescue_50',
            x: best.homeX,
            z: best.homeZ,
            arrivalRadius: 12.5,
            colorHex: 0xfbbf24,
            isDeliverMode: false,
          };
        }
      }
      if (saved.missionStage === 2) {
        let best: AnimaGateEntity | null = null;
        let bestDistSq = Infinity;
        for (let i = 0; i < animaGates.length; i++) {
          const g = animaGates[i];
          if (g.passed) continue;
          const dSq = (g.x - px) ** 2 + (g.z - pz) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = g;
          }
        }
        if (best) {
          return {
            missionId: 'sundara_anima_gates',
            x: best.x,
            z: best.z,
            arrivalRadius: 10.0,
            colorHex: 0x38bdf8,
            isDeliverMode: false,
          };
        }
      }
      if (saved.missionStage === 3) {
        let best: MahimaBoulderEntity | null = null;
        let bestDistSq = Infinity;
        for (let i = 0; i < boulders.length; i++) {
          const b = boulders[i];
          if (b.smashed) continue;
          const dSq = (b.x - px) ** 2 + (b.z - pz) ** 2;
          if (dSq < bestDistSq) {
            bestDistSq = dSq;
            best = b;
          }
        }
        if (best) {
          return {
            missionId: 'sundara_mahima_boulders',
            x: best.x,
            z: best.z,
            arrivalRadius: 11.5,
            colorHex: 0xf97316,
            isDeliverMode: false,
          };
        }
      }
      return null;
    },
  };
}
