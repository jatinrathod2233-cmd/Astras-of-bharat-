import * as THREE from 'three';
import { createDetailedHand } from './models';
import { groundHeightAt, MOUNTAIN_GARDENS } from './worldData';

export type BazaarShopId = 'JALEBI' | 'MITHAI' | 'FRUITS';

export interface BazaarItemDef {
  id: string;
  shopId: BazaarShopId;
  name: string;
  gujaratiNote: string;
  buyPrice: number;
  sellPrice: number;
  hpRestore: number;
  energyRestore: number;
  staminaBoostSec: number;
  colorHex: string;
}

export interface BazaarShopDef {
  id: BazaarShopId;
  title: string;
  vendorName: string;
  x: number;
  z: number;
  rotY: number;
  awningHex: number;
  stripeHex: number;
}

export const BAZAAR_SHOPS: BazaarShopDef[] = [
  {
    id: 'JALEBI',
    title: 'Jalebi Wala',
    vendorName: 'Keshav Halwai',
    x: -10.8,
    z: 27.0,
    rotY: Math.PI / 2,
    awningHex: 0xea580c,
    stripeHex: 0xfef08a,
  },
  {
    id: 'MITHAI',
    title: 'Mithai Wala',
    vendorName: 'Madhav Seth',
    x: 10.8,
    z: 27.0,
    rotY: -Math.PI / 2,
    awningHex: 0xbe123c,
    stripeHex: 0xfde68a,
  },
  {
    id: 'FRUITS',
    title: 'Fruits Wala',
    vendorName: 'Raghav Phal-Wala',
    x: -10.8,
    z: 40.0,
    rotY: Math.PI / 2,
    awningHex: 0x15803d,
    stripeHex: 0xfef3c7,
  },
];

export const BAZAAR_ITEMS: BazaarItemDef[] = [
  // Jalebi Wala
  {
    id: 'kesar_jalebi',
    shopId: 'JALEBI',
    name: 'Kesar Jalebi',
    gujaratiNote: 'Garam kesariya jalebi',
    buyPrice: 12,
    sellPrice: 7,
    hpRestore: 22,
    energyRestore: 38,
    staminaBoostSec: 10,
    colorHex: '#F97316',
  },
  {
    id: 'imarti',
    shopId: 'JALEBI',
    name: 'Shahi Imarti',
    gujaratiNote: 'Ghee ma taleli imarti',
    buyPrice: 16,
    sellPrice: 9,
    hpRestore: 28,
    energyRestore: 44,
    staminaBoostSec: 14,
    colorHex: '#EA580C',
  },
  {
    id: 'badam_dudh',
    shopId: 'JALEBI',
    name: 'Badam Kulhad',
    gujaratiNote: 'Kesar badam dudh',
    buyPrice: 14,
    sellPrice: 8,
    hpRestore: 16,
    energyRestore: 56,
    staminaBoostSec: 20,
    colorHex: '#FACC15',
  },
  // Mithai Wala
  {
    id: 'motichoor_laddu',
    shopId: 'MITHAI',
    name: 'Motichoor Laddu',
    gujaratiNote: 'Shuddh ghee laddu',
    buyPrice: 15,
    sellPrice: 9,
    hpRestore: 26,
    energyRestore: 40,
    staminaBoostSec: 10,
    colorHex: '#F59E0B',
  },
  {
    id: 'kaju_barfi',
    shopId: 'MITHAI',
    name: 'Kaju Barfi',
    gujaratiNote: 'Chandi varakh barfi',
    buyPrice: 24,
    sellPrice: 14,
    hpRestore: 46,
    energyRestore: 52,
    staminaBoostSec: 18,
    colorHex: '#E2E8F0',
  },
  {
    id: 'mathura_peda',
    shopId: 'MITHAI',
    name: 'Mathura Peda',
    gujaratiNote: 'Elaichi peda prasad',
    buyPrice: 18,
    sellPrice: 11,
    hpRestore: 34,
    energyRestore: 42,
    staminaBoostSec: 12,
    colorHex: '#D97706',
  },
  // Fruits Wala
  {
    id: 'kesar_mango',
    shopId: 'FRUITS',
    name: 'Kesar Mango',
    gujaratiNote: 'Mitho pako keri',
    buyPrice: 8,
    sellPrice: 5,
    hpRestore: 16,
    energyRestore: 28,
    staminaBoostSec: 6,
    colorHex: '#EAB308',
  },
  {
    id: 'banana_bunch',
    shopId: 'FRUITS',
    name: 'Sweet Bananas',
    gujaratiNote: 'Taja kela no guchchho',
    buyPrice: 6,
    sellPrice: 4,
    hpRestore: 10,
    energyRestore: 34,
    staminaBoostSec: 8,
    colorHex: '#FDE047',
  },
  {
    id: 'sacred_coconut',
    shopId: 'FRUITS',
    name: 'Sacred Coconut',
    gujaratiNote: 'Thandak aaptu nariyel',
    buyPrice: 10,
    sellPrice: 6,
    hpRestore: 20,
    energyRestore: 36,
    staminaBoostSec: 10,
    colorHex: '#A16207',
  },
  {
    id: 'himalayan_apple',
    shopId: 'FRUITS',
    name: 'Himalayan Apple',
    gujaratiNote: 'Barfilu lal safarjan',
    buyPrice: 12,
    sellPrice: 7,
    hpRestore: 26,
    energyRestore: 36,
    staminaBoostSec: 10,
    colorHex: '#EF4444',
  },
];

export interface BazaarShopsAndSagesSystem {
  group: THREE.Group;
  circleColliders: Array<{ x: number; z: number; radius: number; height: number }>;
  update: (
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number
  ) => { nearShop: BazaarShopDef | null; mantraIntensity: number };
}

interface VendorAnim {
  rightArm: THREE.Group;
  leftArm: THREE.Group;
  phase: number;
}

interface SageAnim {
  x: number;
  y: number;
  z: number;
  torso: THREE.Group;
  aura: THREE.Mesh;
  flame: THREE.Mesh;
  phase: number;
}

function createVendorNpc(clothHex: number, turbanHex: number): {
  group: THREE.Group;
  rightArm: THREE.Group;
  leftArm: THREE.Group;
} {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc28a5f, roughness: 0.65 });
  const clothMat = new THREE.MeshStandardMaterial({ color: clothHex, roughness: 0.82 });
  const turbanMat = new THREE.MeshStandardMaterial({ color: turbanHex, roughness: 0.72 });
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 0.7 });

  const baseDhoti = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.3, 0.78, 10), clothMat);
  baseDhoti.position.y = 0.39;
  g.add(baseDhoti);

  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.21, 0.24, 0.56, 10), clothMat);
  torso.position.y = 1.02;
  torso.castShadow = true;
  g.add(torso);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 12, 10), skinMat);
  head.position.y = 1.48;
  g.add(head);

  const hairBack = new THREE.Mesh(new THREE.SphereGeometry(0.166, 10, 8), hairMat);
  hairBack.position.set(0, 1.5, -0.04);
  g.add(hairBack);

  const turban = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.068, 8, 14), turbanMat);
  turban.rotation.x = Math.PI / 2 - 0.14;
  turban.position.set(0, 1.58, 0);
  g.add(turban);

  const mustache = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.025, 0.03), hairMat);
  mustache.position.set(0, 1.43, 0.145);
  g.add(mustache);

  const makeArm = (isLeft: boolean) => {
    const pivot = new THREE.Group();
    pivot.position.set(isLeft ? -0.26 : 0.26, 1.24, 0.04);
    const upper = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.048, 0.36, 8), skinMat);
    upper.position.y = -0.18;
    pivot.add(upper);

    const hand = createDetailedHand(isLeft, skinMat);
    hand.scale.setScalar(0.95);
    hand.position.y = -0.35;
    pivot.add(hand);
    g.add(pivot);
    return pivot;
  };

  return { group: g, leftArm: makeArm(true), rightArm: makeArm(false) };
}

function buildShopStall(spec: BazaarShopDef): {
  group: THREE.Group;
  vendor: VendorAnim;
} {
  const g = new THREE.Group();
  const y = groundHeightAt(spec.x, spec.z);
  g.position.set(spec.x, y, spec.z);
  g.rotation.y = spec.rotY;

  const woodMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.85 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0x9c6b3b, roughness: 0.78 });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0xc2b294, roughness: 0.9 });
  const goldMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.72, roughness: 0.28 });
  const awningMat = new THREE.MeshStandardMaterial({ color: spec.awningHex, roughness: 0.82, side: THREE.DoubleSide });
  const stripeMat = new THREE.MeshStandardMaterial({ color: spec.stripeHex, roughness: 0.82, side: THREE.DoubleSide });

  // Ground plinth buried -0.35m deep so zero float
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(5.2, 0.65, 3.4), stoneMat);
  plinth.position.y = -0.025;
  plinth.receiveShadow = true;
  g.add(plinth);

  // Front wooden counter
  const counter = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.05, 1.1), counterMat);
  counter.position.set(0, 0.82, 0.85);
  counter.castShadow = true;
  counter.receiveShadow = true;
  g.add(counter);

  // 4 Timber corner pillars
  for (const [px, pz, h] of [
    [-2.25, 1.25, 3.0],
    [2.25, 1.25, 3.0],
    [-2.25, -1.25, 3.45],
    [2.25, -1.25, 3.45],
  ]) {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.11, h, 8), woodMat);
    post.position.set(px, 0.3 + h * 0.5, pz);
    g.add(post);
  }

  // Striped sloped awning roof
  for (let i = 0; i < 6; i++) {
    const slat = new THREE.Mesh(
      new THREE.BoxGeometry(0.84, 0.08, 3.35),
      i % 2 === 0 ? awningMat : stripeMat
    );
    slat.position.set(-2.1 + i * 0.84, 3.42, 0.05);
    slat.rotation.x = 0.16;
    g.add(slat);
  }

  // Decorative shop signboard
  const board = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.44, 0.1), woodMat);
  board.position.set(0, 3.12, 1.44);
  g.add(board);

  // Glowing hanging lantern
  const lantern = new THREE.Mesh(
    new THREE.SphereGeometry(0.18, 10, 8),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  lantern.position.set(0, 2.75, 1.32);
  g.add(lantern);

  // Hanging marigold garland dots across front beam
  const marigoldMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
  for (let i = -8; i <= 8; i++) {
    const f = new THREE.Mesh(new THREE.SphereGeometry(0.07, 6, 6), marigoldMat);
    const sag = Math.cos((i / 8) * Math.PI * 0.5) * 0.16;
    f.position.set(i * 0.27, 2.98 - (0.16 - sag), 1.34);
    g.add(f);
  }

  // Shop-specific delicious goods on the counter
  if (spec.id === 'JALEBI') {
    // Clay bhatti + dark iron kadai brimming with spiral golden jalebis
    const bhatti = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.64, 0.34, 12), stoneMat);
    bhatti.position.set(-1.15, 1.48, 0.86);
    g.add(bhatti);

    const kadai = new THREE.Mesh(
      new THREE.CylinderGeometry(0.58, 0.36, 0.22, 12),
      new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.72 })
    );
    kadai.position.set(-1.15, 1.66, 0.86);
    g.add(kadai);

    const jalebiMat = new THREE.MeshStandardMaterial({
      color: 0xf97316,
      emissive: 0xea580c,
      emissiveIntensity: 0.28,
      roughness: 0.3,
    });
    for (let j = 0; j < 7; j++) {
      const ang = (j / 7) * Math.PI * 2;
      const coil = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.032, 6, 12), jalebiMat);
      coil.rotation.x = Math.PI / 2;
      coil.position.set(-1.15 + Math.cos(ang) * 0.24, 1.79, 0.86 + Math.sin(ang) * 0.24);
      g.add(coil);
    }

    // Brass thali stacked with glowing hot jalebis
    const thali = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.46, 0.06, 14), goldMat);
    thali.position.set(0.45, 1.38, 0.88);
    g.add(thali);
    for (let j = 0; j < 9; j++) {
      const r = j === 0 ? 0 : 0.22;
      const a = (j / 8) * Math.PI * 2;
      const spiral = new THREE.Mesh(new THREE.TorusGeometry(0.095, 0.028, 6, 12), jalebiMat);
      spiral.rotation.x = Math.PI / 2;
      spiral.position.set(0.45 + Math.cos(a) * r, 1.44 + (j % 2) * 0.04, 0.88 + Math.sin(a) * r);
      g.add(spiral);
    }

    // Badam kulhad pots
    const potMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.88 });
    for (let k = 0; k < 3; k++) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.22, 8), potMat);
      pot.position.set(1.45 + (k - 1) * 0.3, 1.46, 0.85);
      g.add(pot);
    }
  } else if (spec.id === 'MITHAI') {
    const ladduMat = new THREE.MeshStandardMaterial({ color: 0xf59e0b, roughness: 0.65 });
    const barfiMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.55, roughness: 0.22 });
    const pedaMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.55 });

    // Tray 1: Motichoor Laddu pyramid
    const t1 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.72), goldMat);
    t1.position.set(-1.35, 1.38, 0.86);
    g.add(t1);
    for (const [ox, oy, oz] of [
      [-0.25, 0.14, -0.14], [0, 0.14, -0.14], [0.25, 0.14, -0.14],
      [-0.25, 0.14, 0.14], [0, 0.14, 0.14], [0.25, 0.14, 0.14],
      [-0.12, 0.3, 0], [0.12, 0.3, 0],
    ]) {
      const laddu = new THREE.Mesh(new THREE.SphereGeometry(0.1, 8, 8), ladduMat);
      laddu.position.set(-1.35 + ox, 1.36 + oy, 0.86 + oz);
      g.add(laddu);
    }

    // Tray 2: Silver Kaju Barfi diamonds
    const t2 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.72), goldMat);
    t2.position.set(0.0, 1.38, 0.86);
    g.add(t2);
    for (let r = -1; r <= 1; r++) {
      for (let c = -1; c <= 1; c++) {
        const barfi = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 0.18), barfiMat);
        barfi.rotation.y = Math.PI / 4;
        barfi.position.set(c * 0.28, 1.46, 0.86 + r * 0.2);
        g.add(barfi);
      }
    }

    // Tray 3: Mathura Peda stacks
    const t3 = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.72), goldMat);
    t3.position.set(1.35, 1.38, 0.86);
    g.add(t3);
    for (let p = -1; p <= 1; p++) {
      const peda = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.13, 0.16, 10), pedaMat);
      peda.position.set(1.35 + p * 0.28, 1.49, 0.86);
      g.add(peda);
    }
  } else {
    // FRUITS baskets brimming with mangoes, bananas, coconuts, apples
    const basketMat = new THREE.MeshStandardMaterial({ color: 0xa16207, roughness: 0.92 });
    const basketColors = [0xeab308, 0xfde047, 0x78350f, 0xef4444];
    for (let b = 0; b < 4; b++) {
      const bx = -1.6 + b * 1.06;
      const basket = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.28, 0.28, 10), basketMat);
      basket.position.set(bx, 1.46, 0.86);
      g.add(basket);
      const fMat = new THREE.MeshStandardMaterial({ color: basketColors[b], roughness: 0.55 });
      for (let f = 0; f < 6; f++) {
        const a = (f / 6) * Math.PI * 2;
        const r = f === 0 ? 0 : 0.18;
        const fruit = new THREE.Mesh(
          new THREE.SphereGeometry(b === 2 ? 0.14 : 0.11, 8, 8),
          fMat
        );
        if (b === 1) fruit.scale.set(0.65, 1.6, 0.65);
        fruit.position.set(bx + Math.cos(a) * r, 1.62 + (f === 0 ? 0.1 : 0), 0.86 + Math.sin(a) * r);
        g.add(fruit);
      }
    }
  }

  // Friendly vendor NPC behind the counter
  const v = createVendorNpc(
    spec.id === 'JALEBI' ? 0xf97316 : spec.id === 'MITHAI' ? 0xfef3c7 : 0x16a34a,
    spec.id === 'JALEBI' ? 0xfacc15 : spec.id === 'MITHAI' ? 0xe11d48 : 0xf59e0b
  );
  v.group.position.set(0, 0.3, -0.35);
  g.add(v.group);

  return { group: g, vendor: { rightArm: v.rightArm, leftArm: v.leftArm, phase: spec.x * 0.3 } };
}

/** Builds a divine meditating Rishimuni sage seated in Padmasana beside a glowing Dhuni fire pit. */
function buildRishimuniSage(x: number, z: number, rotY: number, phase: number): {
  group: THREE.Group;
  anim: SageAnim;
} {
  const y = groundHeightAt(x, z);
  const g = new THREE.Group();
  g.position.set(x, y, z);
  g.rotation.y = rotY;

  const skinMat = new THREE.MeshStandardMaterial({ color: 0xc89268, roughness: 0.62 });
  const saffronMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.78 });
  const whiteHairMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.82 });
  const rudrakshaMat = new THREE.MeshStandardMaterial({ color: 0x5c3317, roughness: 0.9 });
  const matMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.92 });

  // Meditation mat seated flush & slightly anchored into snow/slope
  const mat = new THREE.Mesh(new THREE.CylinderGeometry(1.15, 1.25, 0.28, 12), matMat);
  mat.position.y = 0.04;
  g.add(mat);

  // Cross-legged Padmasana base
  const lap = new THREE.Mesh(new THREE.CylinderGeometry(0.48, 0.56, 0.28, 10), saffronMat);
  lap.position.y = 0.3;
  g.add(lap);

  const torso = new THREE.Group();
  torso.position.y = 0.44;
  g.add(torso);

  const chest = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.25, 0.62, 10), skinMat);
  chest.position.y = 0.31;
  torso.add(chest);

  // Saffron angavastra shoulder drape
  const drape = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.24, 0.28), saffronMat);
  drape.position.set(0, 0.48, 0.04);
  drape.rotation.z = -0.35;
  torso.add(drape);

  // Rudraksha mala necklace
  const mala = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.022, 6, 14), rudrakshaMat);
  mala.rotation.x = Math.PI / 2 - 0.35;
  mala.position.set(0, 0.5, 0.06);
  torso.add(mala);

  // Serene bearded head + tall sacred Jata bun
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 12, 10), skinMat);
  head.position.y = 0.78;
  torso.add(head);

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.125, 0.34, 8), whiteHairMat);
  beard.rotation.x = Math.PI + 0.12;
  beard.position.set(0, 0.57, 0.11);
  torso.add(beard);

  const jataBase = new THREE.Mesh(new THREE.SphereGeometry(0.172, 10, 8), whiteHairMat);
  jataBase.position.set(0, 0.84, -0.02);
  torso.add(jataBase);

  const jataBun = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 8), whiteHairMat);
  jataBun.position.set(0, 1.0, -0.03);
  torso.add(jataBun);

  // Arms resting calmly on knees with real detailed hands (panja) in Jnana mudra
  [-1, 1].forEach((side) => {
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.046, 0.52, 8), skinMat);
    arm.position.set(side * 0.28, 0.3, 0.12);
    arm.rotation.z = side * 0.45;
    arm.rotation.x = -0.65;
    torso.add(arm);

    const hand = createDetailedHand(side < 0, skinMat);
    hand.scale.setScalar(0.95);
    hand.position.set(side * 0.42, 0.08, 0.28);
    hand.rotation.x = -Math.PI * 0.42;
    torso.add(hand);
  });

  // Keep aura mesh handle for animation compatibility without drawing a floating ring layer
  const aura = new THREE.Mesh(
    new THREE.RingGeometry(0.28, 0.52, 24),
    new THREE.MeshBasicMaterial({
      color: 0xfde047,
      transparent: true,
      opacity: 0.0,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    })
  );
  aura.visible = false;
  aura.position.set(0, 0.84, -0.22);
  torso.add(aura);

  // Sacred glowing Havan / Dhuni fire pit right in front of the sage
  const pit = new THREE.Mesh(
    new THREE.CylinderGeometry(0.42, 0.54, 0.24, 8),
    new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 })
  );
  pit.position.set(0, 0.08, 1.25);
  g.add(pit);

  const flame = new THREE.Mesh(
    new THREE.ConeGeometry(0.22, 0.56, 7),
    new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
    })
  );
  flame.position.set(0, 0.44, 1.25);
  g.add(flame);

  return {
    group: g,
    anim: { x, y, z, torso, aura, flame, phase },
  };
}

/**
 * Builds Ayodhya's Jalebi Wala, Mithai Wala, and Fruits Wala stalls +
 * 10 divine meditating Rishimuni sages chanting Om mantras across the Himalayas.
 */
export function buildBazaarShopsAndSagesSystem(): BazaarShopsAndSagesSystem {
  const group = new THREE.Group();
  group.name = 'BazaarShopsAndHimalayanSages';
  const circleColliders: Array<{ x: number; z: number; radius: number; height: number }> = [];
  const vendors: VendorAnim[] = [];
  const sages: SageAnim[] = [];

  for (const spec of BAZAAR_SHOPS) {
    const built = buildShopStall(spec);
    group.add(built.group);
    vendors.push(built.vendor);
    circleColliders.push({ x: spec.x, z: spec.z, radius: 2.35, height: 3.4 });
  }

  // 6 Divine Meditating Rishimuni on the Southern Himalayas (on climbable slopes & summits)
  const southSageCoords: Array<[number, number, number]> = [
    [-22, 2320, Math.PI],
    [-280, 2680, Math.PI * 0.8],
    [-555, 3008, Math.PI], // near Dakshin Kailash 1 km summit!
    [320, 2720, -Math.PI * 0.78],
    [590, 3080, Math.PI * 0.9],
    [654, 3145, Math.PI], // near Maha-Himavan 2.3 km summit!
  ];
  southSageCoords.forEach(([sx, sz, ry], idx) => {
    const s = buildRishimuniSage(sx, sz, ry, idx * 1.4);
    group.add(s.group);
    sages.push(s.anim);
  });

  // 4 Divine Meditating Rishimuni in Northern Himalayan sacred mountain gardens
  MOUNTAIN_GARDENS.slice(0, 4).forEach((mg, idx) => {
    const s = buildRishimuniSage(mg.x + 3.2, mg.z - 2.0, 0, 5.0 + idx * 1.7);
    group.add(s.group);
    sages.push(s.anim);
  });

  return {
    group,
    circleColliders,
    update(elapsed, playerX, playerY, playerZ) {
      // Check closest Bazaar stall within 7.2m for shop interaction prompt & animate only nearby vendors
      let nearShop: BazaarShopDef | null = null;
      let bestShopDist = 7.2;
      for (let i = 0; i < BAZAAR_SHOPS.length; i++) {
        const spec = BAZAAR_SHOPS[i];
        const d = Math.hypot(playerX - spec.x, playerZ - spec.z);
        if (d < bestShopDist) {
          bestShopDist = d;
          nearShop = spec;
        }
        if (d < 130 && i < vendors.length) {
          const v = vendors[i];
          v.rightArm.rotation.x = -0.35 + Math.sin(elapsed * 2.1 + v.phase) * 0.25;
          v.leftArm.rotation.x = -0.18 + Math.cos(elapsed * 1.7 + v.phase) * 0.14;
        }
      }

      // Animate meditating Rishimuni sages & compute proximity Vedic mantra chanting volume
      let minSageDist = Infinity;
      for (let i = 0; i < sages.length; i++) {
        const s = sages[i];
        const dist = Math.hypot(playerX - s.x, playerY - s.y, playerZ - s.z);
        if (dist < minSageDist) minSageDist = dist;
        if (dist < 160) {
          s.torso.rotation.x = Math.sin(elapsed * 1.15 + s.phase) * 0.045;
          const pulse = 0.88 + Math.sin(elapsed * 2.6 + s.phase) * 0.14;
          s.aura.scale.setScalar(pulse);
          (s.aura.material as THREE.MeshBasicMaterial).opacity = 0.34 + 0.16 * Math.sin(elapsed * 2.1 + s.phase);
          s.flame.scale.set(
            0.9 + Math.sin(elapsed * 9.5 + s.phase) * 0.14,
            0.86 + Math.sin(elapsed * 12.2 + s.phase) * 0.22,
            0.9 + Math.cos(elapsed * 8.4 + s.phase) * 0.14
          );
        }
      }

      const mantraIntensity =
        minSageDist < 68 ? Math.max(0, Math.min(1, 1 - (minSageDist - 8) / 60)) : 0;

      return { nearShop, mantraIntensity };
    },
  };
}
