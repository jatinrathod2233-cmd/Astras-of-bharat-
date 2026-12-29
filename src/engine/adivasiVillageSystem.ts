import * as THREE from 'three';
import {
  ADIVASI_VILLAGE_CENTER_X,
  ADIVASI_VILLAGE_CENTER_Z,
  groundHeightAt,
} from './worldData';
import { soundEngine } from '../utils/audio';

export interface AdivasiVillageSystem {
  group: THREE.Group;
  circleColliders: Array<{ x: number; z: number; r: number }>;
  update: (dt: number, elapsed: number, playerX: number, playerZ: number) => void;
  talkToNearestAdivasi: (playerX: number, playerZ: number) => string | null;
  dispose: () => void;
}

const ADIVASI_DIALOGUE_LINES: readonly string[] = [
  'जोहार प्रभु! हमारे बीस घरों के आदिवासी ग्राम में आपका हार्दिक स्वागत है।',
  'हम वन, धरती और नदियों की पूजा करते हैं — प्रकृति ही हमारा ईश्वर है।',
  'शाम को आँगन में मांदल और ढोल के साथ हमारा नृत्य उत्सव होता है।',
  'ताज़े आम, केले, अमरूद और सेब हमारे चारों ओर 30 कोस तक फैले हैं!',
  'प्रभु श्री राम की जय! हमारे वनवासी समाज का प्रणाम स्वीकार कीजिए।',
];

function makeRng(seed: number): () => number {
  let s = Math.max(1, seed | 0);
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates High-Graphic Tertiary PBR Skin Texture Set (512x512):
 *  - Albedo (SRGBColorSpace): warm sun-bronzed skin tone with subtle vascular/blush variation & pores
 *  - Bump / Micro-relief (NoColorSpace): skin pores, fine wrinkles, muscle striation micro-grain
 *  - Roughness (NoColorSpace): realistic oil sheen variation across brow/cheeks/shoulders
 */
function createSculptedSkinPbrTextures(baseRgb: [number, number, number]): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rng = makeRng(44112);

  const albedoCanvas = document.createElement('canvas');
  albedoCanvas.width = size;
  albedoCanvas.height = size;
  const actx = albedoCanvas.getContext('2d')!;
  actx.fillStyle = `rgb(${baseRgb[0]}, ${baseRgb[1]}, ${baseRgb[2]})`;
  actx.fillRect(0, 0, size, size);

  const bumpCanvas = document.createElement('canvas');
  bumpCanvas.width = size;
  bumpCanvas.height = size;
  const bctx = bumpCanvas.getContext('2d')!;
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, size, size);

  const roughCanvas = document.createElement('canvas');
  roughCanvas.width = size;
  roughCanvas.height = size;
  const rctx = roughCanvas.getContext('2d')!;
  rctx.fillStyle = 'rgb(142,142,142)';
  rctx.fillRect(0, 0, size, size);

  // Subtle muscle-fiber contour striations + fine skin wrinkles
  for (let y = 0; y < size; y += 6) {
    const shade = Math.sin(y * 0.14) * 10;
    bctx.strokeStyle = `rgba(${128 + shade}, ${128 + shade}, ${128 + shade}, 0.25)`;
    bctx.lineWidth = 1.6;
    bctx.beginPath();
    bctx.moveTo(0, y);
    bctx.bezierCurveTo(size * 0.3, y + Math.sin(y) * 3, size * 0.7, y - Math.cos(y) * 3, size, y);
    bctx.stroke();
  }

  // Tertiary micro skin pores & slight melanin freckle variance
  for (let i = 0; i < 4200; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 0.6 + rng() * 1.4;
    const delta = (rng() - 0.5) * 18;
    actx.fillStyle = `rgba(${Math.max(0, Math.min(255, baseRgb[0] + delta))}, ${Math.max(
      0,
      Math.min(255, baseRgb[1] + delta * 0.85)
    )}, ${Math.max(0, Math.min(255, baseRgb[2] + delta * 0.7))}, 0.26)`;
    actx.beginPath();
    actx.arc(x, y, r, 0, Math.PI * 2);
    actx.fill();

    const bv = rng() > 0.45 ? 102 : 148;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.35)`;
    bctx.fillRect(x, y, 1.4, 1.4);

    const rv = 112 + Math.floor(rng() * 58);
    rctx.fillStyle = `rgba(${rv},${rv},${rv},0.28)`;
    rctx.fillRect(x, y, 2.2, 2.2);
  }

  const map = new THREE.CanvasTexture(albedoCanvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bumpCanvas);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughCanvas);
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap, roughnessMap };
}

/**
 * Generates High-Graphic Tertiary PBR Handloom Tribal Fabric Weave Texture Set:
 *  - Crisp warp & weft cross-threads
 *  - Traditional Warli / Adivasi triangular geometric woven border
 */
function createTribalFabricPbrTextures(
  primaryHex: string,
  accentHex: string
): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  const bump = document.createElement('canvas');
  bump.width = size;
  bump.height = size;
  const bctx = bump.getContext('2d')!;
  bctx.fillStyle = 'rgb(120,120,120)';
  bctx.fillRect(0, 0, size, size);

  // Handloom warp & weft thread grid
  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.09)';
    ctx.fillRect(i, 0, 2, size);
    ctx.fillRect(0, i, size, 2);

    bctx.fillStyle = i % 8 === 0 ? 'rgb(168,168,168)' : 'rgb(96,96,96)';
    bctx.fillRect(i, 0, 2, size);
    bctx.fillStyle = i % 8 === 0 ? 'rgba(182,182,182,0.55)' : 'rgba(84,84,84,0.55)';
    bctx.fillRect(0, i, size, 2);
  }

  // Traditional Warli geometric woven border bands
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, size - 48, size, 6);
  ctx.fillRect(0, size - 16, size, 6);
  ctx.fillRect(0, 20, size, 5);
  for (let x = 0; x < size; x += 24) {
    ctx.beginPath();
    ctx.moveTo(x + 2, size - 20);
    ctx.lineTo(x + 12, size - 40);
    ctx.lineTo(x + 22, size - 20);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + 12, 26);
    ctx.lineTo(x + 19, 36);
    ctx.lineTo(x + 12, 46);
    ctx.lineTo(x + 5, 36);
    ctx.closePath();
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const bumpMap = new THREE.CanvasTexture(bump);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;

  return { map, bumpMap };
}

/**
 * Generates Warli-art hand-painted terracotta mud wall PBR textures for all 20 tribal houses
 */
function createWarliMudWallTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 512;
  const rng = makeRng(88421);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#9c5634';
  ctx.fillRect(0, 0, size, size);

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = 'rgb(128,128,128)';
  bctx.fillRect(0, 0, size, size);

  // Hand-plastered clay stipple texture
  for (let i = 0; i < 6500; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const r = 1 + rng() * 2.5;
    const v = Math.floor((rng() - 0.5) * 24);
    ctx.fillStyle = `rgba(${156 + v}, ${86 + v * 0.7}, ${52 + v * 0.5}, 0.25)`;
    ctx.fillRect(x, y, r, r);
    const bv = 128 + v * 1.4;
    bctx.fillStyle = `rgba(${bv},${bv},${bv},0.3)`;
    bctx.fillRect(x, y, r, r);
  }

  // Crisp traditional white rice-paste Warli folk art motifs
  ctx.strokeStyle = '#f8f2e2';
  ctx.fillStyle = '#f8f2e2';
  ctx.lineWidth = 3;

  // Geometric upper & lower borders
  for (let x = 0; x < size; x += 28) {
    ctx.beginPath();
    ctx.moveTo(x, 66);
    ctx.lineTo(x + 14, 42);
    ctx.lineTo(x + 28, 66);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x, size - 44);
    ctx.lineTo(x + 14, size - 68);
    ctx.lineTo(x + 28, size - 44);
    ctx.closePath();
    ctx.fill();
  }

  // Iconic dancing Warli human stick-triangle figures
  for (let i = 0; i < 6; i++) {
    const fx = 52 + i * 78;
    const fy = 265 + (i % 2 === 0 ? 0 : 12);
    ctx.beginPath();
    ctx.arc(fx, fy - 42, 9, 0, Math.PI * 2);
    ctx.fill();
    // Upper torso triangle
    ctx.beginPath();
    ctx.moveTo(fx - 16, fy - 28);
    ctx.lineTo(fx + 16, fy - 28);
    ctx.lineTo(fx, fy - 6);
    ctx.closePath();
    ctx.fill();
    // Lower skirt/waist triangle
    ctx.beginPath();
    ctx.moveTo(fx, fy - 6);
    ctx.lineTo(fx - 15, fy + 20);
    ctx.lineTo(fx + 15, fy + 20);
    ctx.closePath();
    ctx.fill();
    // Linked arms & dancing legs
    ctx.beginPath();
    ctx.moveTo(fx - 30, fy - 12);
    ctx.lineTo(fx - 14, fy - 24);
    ctx.moveTo(fx + 14, fy - 24);
    ctx.lineTo(fx + 30, fy - 12);
    ctx.moveTo(fx - 8, fy + 20);
    ctx.lineTo(fx - 14, fy + 44);
    ctx.moveTo(fx + 8, fy + 20);
    ctx.lineTo(fx + 16, fy + 42);
    ctx.stroke();
  }

  // Sacred Sun motif
  ctx.beginPath();
  ctx.arc(size * 0.5, 132, 22, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + Math.cos(a) * 26, 132 + Math.sin(a) * 26);
    ctx.lineTo(size * 0.5 + Math.cos(a) * 40, 132 + Math.sin(a) * 40);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  return { map, bumpMap };
}

/**
 * Generates layered dried palm-thatch roof PBR texture
 */
function createThatchRoofTextures(): {
  map: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
} {
  const size = 256;
  const rng = makeRng(11923);
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#8b6a35';
  ctx.fillRect(0, 0, size, size);

  const b = document.createElement('canvas');
  b.width = size;
  b.height = size;
  const bctx = b.getContext('2d')!;
  bctx.fillStyle = 'rgb(110,110,110)';
  bctx.fillRect(0, 0, size, size);

  for (let i = 0; i < 1400; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 18 + rng() * 28;
    const shade = Math.floor((rng() - 0.5) * 44);
    ctx.strokeStyle = `rgb(${145 + shade}, ${112 + shade * 0.8}, ${56 + shade * 0.5})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (rng() - 0.5) * 4, y + len);
    ctx.stroke();

    const bv = 128 + shade * 1.4;
    bctx.strokeStyle = `rgb(${bv},${bv},${bv})`;
    bctx.lineWidth = 1.6;
    bctx.beginPath();
    bctx.moveTo(x, y);
    bctx.lineTo(x, y + len);
    bctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const bumpMap = new THREE.CanvasTexture(b);
  bumpMap.wrapS = bumpMap.wrapT = THREE.RepeatWrapping;
  bumpMap.repeat.set(2, 2);
  return { map, bumpMap };
}

/**
 * Shared Sculpted Muscle-Group LatheGeometry profiles (Primary ZBrush-style silhouette!)
 * Every limb/torso curves anatomically with tapered waist, deltoid fullness, calf contour & thigh taper.
 */
function createSculptedTorsoGeo(isFemale: boolean): THREE.LatheGeometry {
  const pts = isFemale
    ? [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.145, 0.02),
        new THREE.Vector2(0.17, 0.1), // sculpted hips
        new THREE.Vector2(0.122, 0.25), // slender waist
        new THREE.Vector2(0.148, 0.38), // ribcage
        new THREE.Vector2(0.165, 0.48), // upper chest
        new THREE.Vector2(0.178, 0.56), // broad shoulders
        new THREE.Vector2(0.095, 0.62), // trapezius taper
        new THREE.Vector2(0.0, 0.63),
      ]
    : [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.135, 0.02),
        new THREE.Vector2(0.155, 0.1), // athletic pelvis
        new THREE.Vector2(0.138, 0.24), // tapered abs/obliques
        new THREE.Vector2(0.185, 0.4), // serratus / lower pec
        new THREE.Vector2(0.218, 0.5), // sculpted pectorals
        new THREE.Vector2(0.228, 0.57), // broad warrior deltoid shelf
        new THREE.Vector2(0.11, 0.64), // trapezius slope
        new THREE.Vector2(0.0, 0.65),
      ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedLimbGeo(topR: number, midR: number, botR: number, len: number): THREE.LatheGeometry {
  // Inverted so origin is at top socket (y=0) extending downward to y=-len
  const pts = [
    new THREE.Vector2(0.004, -len),
    new THREE.Vector2(botR, -len * 0.94),
    new THREE.Vector2(botR * 1.06, -len * 0.72),
    new THREE.Vector2(midR, -len * 0.44), // sculpted quad / calf / bicep bulge!
    new THREE.Vector2(topR * 1.04, -len * 0.16),
    new THREE.Vector2(topR, 0),
    new THREE.Vector2(0.004, 0),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHeadGeo(): THREE.LatheGeometry {
  // Anatomical cranium -> jaw taper -> chin (secondary facial sculpting base)
  const pts = [
    new THREE.Vector2(0.0, -0.145), // chin
    new THREE.Vector2(0.068, -0.12), // jawline
    new THREE.Vector2(0.108, -0.055), // cheekbone lower
    new THREE.Vector2(0.126, 0.01), // zygomatic fullness
    new THREE.Vector2(0.132, 0.075), // temple / brow
    new THREE.Vector2(0.118, 0.132), // upper cranium
    new THREE.Vector2(0.065, 0.165),
    new THREE.Vector2(0.0, 0.172),
  ];
  const geo = new THREE.LatheGeometry(pts, 16);
  geo.scale(0.96, 1.0, 1.05);
  geo.computeVertexNormals();
  return geo;
}

interface AdivasiAgent {
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  waitTimer: number;
  walkSpeed: number;
  phase: number;
  baseY: number;
  isDancer: boolean;
  isDrummer: boolean;
  isFemale: boolean;
  hipY: number;
}

export function buildAdivasiVillageSystem(isMobile = false): AdivasiVillageSystem {
  const group = new THREE.Group();
  group.name = 'ADIVASI_GRAM_20_HOUSES';
  const detailGroup = new THREE.Group();
  detailGroup.name = 'ADIVASI_SCULPTED_RESIDENTS';
  group.add(detailGroup);

  const circleColliders: Array<{ x: number; z: number; r: number }> = [];
  const rng = makeRng(993377);

  const cx = ADIVASI_VILLAGE_CENTER_X;
  const cz = ADIVASI_VILLAGE_CENTER_Z;
  const baseY = groundHeightAt(cx, cz);

  // High-Graphic Procedural PBR Texture Sets
  const warliTex = createWarliMudWallTextures();
  const thatchTex = createThatchRoofTextures();
  const skinDarkTex = createSculptedSkinPbrTextures([148, 92, 58]);
  const skinWarmTex = createSculptedSkinPbrTextures([172, 112, 74]);
  const fabricSets = [
    createTribalFabricPbrTextures('#9e2a2b', '#f4ede2'),
    createTribalFabricPbrTextures('#1e3a5f', '#f3c65f'),
    createTribalFabricPbrTextures('#c86d25', '#f8f0dc'),
    createTribalFabricPbrTextures('#1c5e54', '#f7d08a'),
  ];

  // Shared PBR Materials
  const mudWallMat = new THREE.MeshStandardMaterial({
    map: warliTex.map,
    bumpMap: warliTex.bumpMap,
    bumpScale: 0.08,
    roughness: 0.92,
  });
  const thatchMat = new THREE.MeshStandardMaterial({
    map: thatchTex.map,
    bumpMap: thatchTex.bumpMap,
    bumpScale: 0.14,
    roughness: 0.95,
  });
  const stoneMat = new THREE.MeshStandardMaterial({ color: 0x6f685f, roughness: 0.88 });
  const bambooMat = new THREE.MeshStandardMaterial({ color: 0x7a5733, roughness: 0.8 });
  const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x3b2517, roughness: 0.84 });
  const clayPotMat = new THREE.MeshStandardMaterial({ color: 0xb34b2a, roughness: 0.72 });
  const boneBeadMat = new THREE.MeshStandardMaterial({ color: 0xefe6d5, roughness: 0.42 });
  const featherMats = [
    new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.65 }),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.65 }),
  ];
  const skinDarkMat = new THREE.MeshStandardMaterial({
    map: skinDarkTex.map,
    bumpMap: skinDarkTex.bumpMap,
    bumpScale: 0.032,
    roughnessMap: skinDarkTex.roughnessMap,
    roughness: 0.58,
    metalness: 0.04,
  });
  const skinWarmMat = new THREE.MeshStandardMaterial({
    map: skinWarmTex.map,
    bumpMap: skinWarmTex.bumpMap,
    bumpScale: 0.03,
    roughnessMap: skinWarmTex.roughnessMap,
    roughness: 0.56,
    metalness: 0.04,
  });
  const fabricMats = fabricSets.map(
    (fs) =>
      new THREE.MeshStandardMaterial({
        map: fs.map,
        bumpMap: fs.bumpMap,
        bumpScale: 0.06,
        roughness: 0.86,
        side: THREE.DoubleSide,
      })
  );
  const hairMat = new THREE.MeshStandardMaterial({ color: 0x161211, roughness: 0.8 });
  const eyeWhiteMat = new THREE.MeshBasicMaterial({ color: 0xf8fafc });
  const pupilMat = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const lipMat = new THREE.MeshStandardMaterial({ color: 0x7a3a30, roughness: 0.62 });
  const courtyardMat = new THREE.MeshStandardMaterial({ color: 0x8e6b47, roughness: 0.94 });

  // 1. Packed Red-Earth Tribal Village Courtyard flush with terrain
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(36, 39, 0.28, 28),
    courtyardMat
  );
  plaza.position.set(cx, baseY - 0.08, cz);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Central Community Hearth Bonfire (warm glow & crackling flames)
  const hearthRing = new THREE.Mesh(new THREE.TorusGeometry(2.1, 0.42, 7, 16), stoneMat);
  hearthRing.rotation.x = Math.PI / 2;
  hearthRing.position.set(cx, baseY + 0.16, cz);
  group.add(hearthRing);

  const fireLogs = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.18, 2.2, 6),
    darkWoodMat
  );
  fireLogs.rotation.z = Math.PI / 2;
  fireLogs.position.set(cx, baseY + 0.28, cz);
  group.add(fireLogs);

  const flameOuter = new THREE.Mesh(
    new THREE.ConeGeometry(0.95, 2.35, 8),
    new THREE.MeshBasicMaterial({ color: 0xff7b00 })
  );
  flameOuter.position.set(cx, baseY + 1.25, cz);
  group.add(flameOuter);

  const flameInner = new THREE.Mesh(
    new THREE.ConeGeometry(0.5, 1.55, 7),
    new THREE.MeshBasicMaterial({ color: 0xfde047 })
  );
  flameInner.position.set(cx, baseY + 0.95, cz);
  group.add(flameInner);

  const fireLight = new THREE.PointLight(0xff8c2b, 2.6, 34, 1.5);
  fireLight.position.set(cx, baseY + 2.4, cz);
  group.add(fireLight);

  circleColliders.push({ x: cx, z: cz, r: 2.6 });

  // 2. Shared Procedural Geometries for ALL 20 Curved Warli Mud & Thatch Adivasi Houses
  const hutSeg = isMobile ? 10 : 14;
  const hutPlinthGeo = new THREE.CylinderGeometry(4.2, 4.6, 0.48, isMobile ? 8 : 12);
  const hutWallGeo = new THREE.CylinderGeometry(3.45, 3.65, 3.1, hutSeg);
  const hutRoofGeo = new THREE.ConeGeometry(4.95, 3.45, hutSeg);
  const hutRoofCapGeo = new THREE.SphereGeometry(0.32, 7, 5);
  const doorFrameGeo = new THREE.BoxGeometry(1.42, 2.25, 0.28);
  const doorOpenGeo = new THREE.BoxGeometry(1.08, 2.02, 0.34);
  const potGeo = new THREE.SphereGeometry(0.34, 8, 6);
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.2, 6);
  const gourdGeo = new THREE.SphereGeometry(0.18, 6, 5);

  // Build EXACTLY 20 Adivasi Houses in two organic crescent rings around the hearth!
  const TOTAL_HOUSES = 20;
  for (let i = 0; i < TOTAL_HOUSES; i++) {
    const isInner = i < 8;
    const countInRing = isInner ? 8 : 12;
    const idxInRing = isInner ? i : i - 8;
    const ang = (idxInRing / countInRing) * Math.PI * 2 + (isInner ? 0.18 : 0.42);
    const rad = isInner ? 28.5 : 51 + (idxInRing % 2) * 8.5;
    const hx = cx + Math.cos(ang) * rad;
    const hz = cz + Math.sin(ang) * rad;
    const hy = groundHeightAt(hx, hz);

    const hut = new THREE.Group();
    hut.position.set(hx, hy, hz);
    hut.rotation.y = Math.atan2(cx - hx, cz - hz);

    const plinth = new THREE.Mesh(hutPlinthGeo, stoneMat);
    plinth.position.y = 0.2;
    plinth.receiveShadow = true;
    hut.add(plinth);

    const wall = new THREE.Mesh(hutWallGeo, mudWallMat);
    wall.position.y = 1.92;
    wall.castShadow = !isMobile && i < 8;
    wall.receiveShadow = true;
    hut.add(wall);

    const roof = new THREE.Mesh(hutRoofGeo, thatchMat);
    roof.position.y = 4.9;
    roof.castShadow = !isMobile && i < 8;
    hut.add(roof);

    const cap = new THREE.Mesh(hutRoofCapGeo, clayPotMat);
    cap.position.y = 6.65;
    hut.add(cap);

    // Carved wooden doorway facing courtyard
    const dFrame = new THREE.Mesh(doorFrameGeo, bambooMat);
    dFrame.position.set(0, 1.48, 3.42);
    hut.add(dFrame);
    const dVoid = new THREE.Mesh(doorOpenGeo, darkWoodMat);
    dVoid.position.set(0, 1.4, 3.44);
    hut.add(dVoid);

    // Porch bamboo posts + clay water pots + hanging gourds
    for (const sx of [-1.4, 1.4]) {
      const p = new THREE.Mesh(poleGeo, bambooMat);
      p.position.set(sx, 1.65, 4.1);
      hut.add(p);
    }
    const pot1 = new THREE.Mesh(potGeo, clayPotMat);
    pot1.scale.set(1.0, 0.88, 1.0);
    pot1.position.set(1.75, 0.62, 3.6);
    hut.add(pot1);
    const gourd = new THREE.Mesh(gourdGeo, featherMats[1]);
    gourd.scale.set(0.85, 1.25, 0.85);
    gourd.position.set(-1.38, 2.75, 4.15);
    hut.add(gourd);

    // Warm glowing doorway earthen diya lamp
    if (i % 2 === 0) {
      const diya = new THREE.Mesh(
        gourdGeo,
        new THREE.MeshBasicMaterial({ color: 0xffd166 })
      );
      diya.scale.setScalar(0.55);
      diya.position.set(0.95, 0.72, 3.85);
      hut.add(diya);
    }

    group.add(hut);
    circleColliders.push({ x: hx, z: hz, r: 4.2 });
  }

  // Carved Wooden Tribal Entry Totem Arch facing Tapovan trail
  const archGroup = new THREE.Group();
  const toTapovanAng = Math.atan2(1650 - cx, 1150 - cz);
  const archDist = 66;
  const ax = cx + Math.sin(toTapovanAng) * archDist;
  const az = cz + Math.cos(toTapovanAng) * archDist;
  archGroup.position.set(ax, groundHeightAt(ax, az), az);
  archGroup.rotation.y = toTapovanAng;
  for (const sx of [-3.6, 3.6]) {
    const tPost = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.42, 6.2, 8), darkWoodMat);
    tPost.position.set(sx, 3.1, 0);
    archGroup.add(tPost);
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.45, 0.08, 6, 12), boneBeadMat);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(sx, 4.8, 0);
    archGroup.add(ring);
  }
  const cross = new THREE.Mesh(new THREE.BoxGeometry(8.6, 0.65, 0.55), bambooMat);
  cross.position.set(0, 5.8, 0);
  archGroup.add(cross);
  group.add(archGroup);

  // 3. Shared High-Poly Sculpted Anatomical Geometries (Primary ZBrush-style Muscle Groups!)
  const maleTorsoGeo = createSculptedTorsoGeo(false);
  const femaleTorsoGeo = createSculptedTorsoGeo(true);
  const headGeo = createSculptedHeadGeo();
  const thighGeo = createSculptedLimbGeo(0.078, 0.068, 0.052, 0.42);
  const shinGeo = createSculptedLimbGeo(0.052, 0.054, 0.036, 0.39);
  const upperArmGeo = createSculptedLimbGeo(0.054, 0.056, 0.04, 0.28);
  const foreArmGeo = createSculptedLimbGeo(0.042, 0.044, 0.03, 0.25);
  const jointBallGeo = new THREE.SphereGeometry(1.0, 9, 7);
  const footGeo = new THREE.BoxGeometry(0.08, 0.055, 0.2);
  const browRidgeGeo = new THREE.BoxGeometry(0.16, 0.022, 0.042);
  const noseBridgeGeo = new THREE.ConeGeometry(0.024, 0.068, 6);
  const earGeo = new THREE.SphereGeometry(0.028, 6, 5);
  const eyeWhiteGeo = new THREE.SphereGeometry(0.02, 7, 5);
  const pupilGeo = new THREE.SphereGeometry(0.011, 6, 5);
  const lipGeo = new THREE.BoxGeometry(0.058, 0.018, 0.028);
  const wrapGeo = new THREE.CylinderGeometry(0.168, 0.255, 0.48, 12, 1, true);
  const necklaceGeo = new THREE.TorusGeometry(0.125, 0.016, 6, 14);
  const armletGeo = new THREE.TorusGeometry(0.054, 0.011, 5, 10);
  const featherGeo = new THREE.ConeGeometry(0.032, 0.28, 5);
  const drumGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.56, 12);

  const buildSculptedAdivasi = (
    isFemale: boolean,
    isDrummer: boolean,
    variantIdx: number
  ): {
    root: THREE.Group;
    body: THREE.Group;
    head: THREE.Group;
    leftArm: THREE.Group;
    rightArm: THREE.Group;
    leftElbow: THREE.Group;
    rightElbow: THREE.Group;
    leftLeg: THREE.Group;
    rightLeg: THREE.Group;
    leftKnee: THREE.Group;
    rightKnee: THREE.Group;
    hipY: number;
  } => {
    const s = isFemale ? 0.94 : 1.03;
    const skinMat = variantIdx % 2 === 0 ? skinDarkMat : skinWarmMat;
    const fabricMat = fabricMats[variantIdx % fabricMats.length];

    const thighLen = 0.42 * s;
    const shinLen = 0.39 * s;
    const footH = 0.055 * s;
    const hipY = thighLen + shinLen + footH;
    const hipHalfW = (isFemale ? 0.095 : 0.102) * s;
    const shoulderHalfW = (isFemale ? 0.168 : 0.208) * s;

    const root = new THREE.Group();

    const makeLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * hipHalfW, hipY, 0);
      const hipSocket = new THREE.Mesh(jointBallGeo, fabricMat);
      hipSocket.scale.setScalar(0.072 * s);
      hip.add(hipSocket);

      const thigh = new THREE.Mesh(thighGeo, isFemale ? fabricMat : skinMat);
      thigh.scale.setScalar(s);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -thighLen, 0);
      const kneeCap = new THREE.Mesh(jointBallGeo, skinMat);
      kneeCap.scale.setScalar(0.05 * s);
      knee.add(kneeCap);

      const shin = new THREE.Mesh(shinGeo, skinMat);
      shin.scale.setScalar(s);
      knee.add(shin);

      // Ankle bead band
      const anklet = new THREE.Mesh(armletGeo, boneBeadMat);
      anklet.scale.setScalar(0.76 * s);
      anklet.rotation.x = Math.PI / 2;
      anklet.position.y = -shinLen + 0.03 * s;
      knee.add(anklet);

      const foot = new THREE.Mesh(footGeo, skinMat);
      foot.scale.setScalar(s);
      foot.position.set(0, -shinLen - footH * 0.5, 0.055 * s);
      knee.add(foot);

      hip.add(knee);
      root.add(hip);
      return { hip, knee };
    };

    const lLeg = makeLeg(-1);
    const rLeg = makeLeg(1);

    // Sculpted Primary Muscle-Group Torso
    const body = new THREE.Group();
    body.position.y = hipY;
    root.add(body);

    const torso = new THREE.Mesh(
      isFemale ? femaleTorsoGeo : maleTorsoGeo,
      isFemale ? fabricMat : skinMat
    );
    torso.scale.setScalar(s);
    torso.position.y = -0.06 * s;
    body.add(torso);

    // Handloom woven tribal waist wrap (dhoti / saree drape with Warli border)
    const wrap = new THREE.Mesh(wrapGeo, fabricMat);
    wrap.scale.set(s, (isFemale ? 1.0 : 0.72) * s, 0.84 * s);
    wrap.position.y = (isFemale ? -0.25 : -0.18) * s;
    body.add(wrap);

    // Carved Bone & Seed Tribal Necklace
    const necklace = new THREE.Mesh(necklaceGeo, boneBeadMat);
    necklace.scale.setScalar(s);
    necklace.rotation.x = Math.PI * 0.44;
    necklace.position.set(0, 0.5 * s, 0.04 * s);
    body.add(necklace);

    // Neck connecting chest cleanly into sculpted cranium
    const neck = new THREE.Mesh(upperArmGeo, skinMat);
    neck.scale.set(1.15 * s, 0.48 * s, 1.1 * s);
    neck.position.set(0, 0.7 * s, 0);
    body.add(neck);

    // Secondary Sculpted Facial Features (Brow Ridge, Recessed Eyes, Nose Bridge, Cheekbones, Ears, Lips, Chin)
    const head = new THREE.Group();
    head.position.set(0, 0.76 * s, 0);
    const skull = new THREE.Mesh(headGeo, skinMat);
    skull.scale.setScalar(s);
    head.add(skull);

    const brow = new THREE.Mesh(browRidgeGeo, skinMat);
    brow.scale.setScalar(s);
    brow.position.set(0, 0.048 * s, 0.118 * s);
    head.add(brow);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.65 * s, 1.25 * s, 0.85 * s);
      ear.position.set(sx * 0.128 * s, 0.005 * s, -0.01 * s);
      head.add(ear);

      const eyeW = new THREE.Mesh(eyeWhiteGeo, eyeWhiteMat);
      eyeW.scale.setScalar(s);
      eyeW.position.set(sx * 0.044 * s, 0.02 * s, 0.116 * s);
      head.add(eyeW);

      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.setScalar(s);
      pupil.position.set(sx * 0.044 * s, 0.02 * s, 0.132 * s);
      head.add(pupil);
    }

    const nose = new THREE.Mesh(noseBridgeGeo, skinMat);
    nose.scale.setScalar(s);
    nose.rotation.x = Math.PI * 0.5;
    nose.position.set(0, -0.01 * s, 0.145 * s);
    head.add(nose);

    const lips = new THREE.Mesh(lipGeo, lipMat);
    lips.scale.setScalar(s);
    lips.position.set(0, -0.058 * s, 0.122 * s);
    head.add(lips);

    // Traditional Tribal Hair Crown + Beaded Headband + Feathered Crest
    const hair = new THREE.Mesh(
      jointBallGeo,
      hairMat
    );
    hair.scale.set(0.134 * s, 0.115 * s, 0.142 * s);
    hair.position.set(0, 0.088 * s, -0.015 * s);
    head.add(hair);

    const headband = new THREE.Mesh(necklaceGeo, boneBeadMat);
    headband.scale.set(1.06 * s, 1.06 * s, 0.8 * s);
    headband.rotation.x = Math.PI / 2;
    headband.position.set(0, 0.082 * s, -0.005 * s);
    head.add(headband);

    for (let f = -1; f <= 1; f++) {
      const feather = new THREE.Mesh(featherGeo, featherMats[(variantIdx + f + 3) % featherMats.length]);
      feather.scale.setScalar(s * (f === 0 ? 1.15 : 0.92));
      feather.position.set(f * 0.058 * s, 0.22 * s, -0.065 * s);
      feather.rotation.set(-0.26, 0, -f * 0.34);
      head.add(feather);
    }
    body.add(head);

    // Articulated Sculpted Arms (deltoid shoulder cap embedded flush into chest flank!)
    const makeArm = (side: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(side * shoulderHalfW, 0.51 * s, 0);

      const deltoid = new THREE.Mesh(jointBallGeo, isFemale ? fabricMat : skinMat);
      deltoid.scale.set(0.064 * s, 0.066 * s, 0.062 * s);
      arm.add(deltoid);

      const upper = new THREE.Mesh(upperArmGeo, skinMat);
      upper.scale.setScalar(s);
      arm.add(upper);

      const armlet = new THREE.Mesh(armletGeo, boneBeadMat);
      armlet.scale.setScalar(s);
      armlet.rotation.x = Math.PI / 2;
      armlet.position.y = -0.14 * s;
      arm.add(armlet);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.28 * s, 0);
      const eBall = new THREE.Mesh(jointBallGeo, skinMat);
      eBall.scale.setScalar(0.04 * s);
      elbow.add(eBall);

      const fore = new THREE.Mesh(foreArmGeo, skinMat);
      fore.scale.setScalar(s);
      elbow.add(fore);

      const hand = new THREE.Mesh(jointBallGeo, skinMat);
      hand.scale.set(0.03 * s, 0.045 * s, 0.022 * s);
      hand.position.y = -0.275 * s;
      elbow.add(hand);

      arm.add(elbow);
      body.add(arm);
      return { arm, elbow };
    };

    const lArm = makeArm(-1);
    const rArm = makeArm(1);

    if (isDrummer) {
      // Slung traditional Mandal / Dhol drum across chest
      const drum = new THREE.Mesh(drumGeo, darkWoodMat);
      drum.rotation.z = Math.PI / 2;
      drum.scale.setScalar(s);
      drum.position.set(0, 0.14 * s, 0.25 * s);
      body.add(drum);
      const drumFaceL = new THREE.Mesh(
        new THREE.CircleGeometry(0.18 * s, 10),
        boneBeadMat
      );
      drumFaceL.rotation.y = -Math.PI / 2;
      drumFaceL.position.set(-0.29 * s, 0.14 * s, 0.25 * s);
      body.add(drumFaceL);
      const drumFaceR = new THREE.Mesh(
        new THREE.CircleGeometry(0.21 * s, 10),
        boneBeadMat
      );
      drumFaceR.rotation.y = Math.PI / 2;
      drumFaceR.position.set(0.29 * s, 0.14 * s, 0.25 * s);
      body.add(drumFaceR);
    }

    return {
      root,
      body,
      head,
      leftArm: lArm.arm,
      rightArm: rArm.arm,
      leftElbow: lArm.elbow,
      rightElbow: rArm.elbow,
      leftLeg: lLeg.hip,
      rightLeg: rLeg.hip,
      leftKnee: lLeg.knee,
      rightKnee: rLeg.knee,
      hipY,
    };
  };

  // Spawn 28 High-Graphic Sculpted Adivasi Residents (dancers around hearth, drummers & strolling villagers)
  const agents: AdivasiAgent[] = [];
  const totalNpcs = isMobile ? 18 : 28;
  for (let i = 0; i < totalNpcs; i++) {
    const isDancer = i < (isMobile ? 8 : 12);
    const isDrummer = !isDancer && i < (isMobile ? 10 : 15);
    const isFemale = isDancer ? i % 2 === 1 : !isDrummer && i % 2 === 0;

    const rig = buildSculptedAdivasi(isFemale, isDrummer, i);
    const ang = isDancer
      ? (i / (isMobile ? 8 : 12)) * Math.PI * 2
      : rng() * Math.PI * 2;
    const rad = isDancer ? 7.2 : isDrummer ? 5.2 : 16 + rng() * 24;
    const nx = cx + Math.cos(ang) * rad;
    const nz = cz + Math.sin(ang) * rad;
    const ny = groundHeightAt(nx, nz);
    const yaw = isDancer ? -ang : Math.atan2(cx - nx, cz - nz);

    rig.root.position.set(nx, ny, nz);
    rig.root.rotation.y = yaw;
    detailGroup.add(rig.root);

    agents.push({
      root: rig.root,
      body: rig.body,
      head: rig.head,
      leftArm: rig.leftArm,
      rightArm: rig.rightArm,
      leftElbow: rig.leftElbow,
      rightElbow: rig.rightElbow,
      leftLeg: rig.leftLeg,
      rightLeg: rig.rightLeg,
      leftKnee: rig.leftKnee,
      rightKnee: rig.rightKnee,
      homeX: nx,
      homeZ: nz,
      x: nx,
      z: nz,
      yaw,
      targetX: nx,
      targetZ: nz,
      waitTimer: 1.5 + rng() * 4.5,
      walkSpeed: 0.95 + rng() * 0.45,
      phase: rng() * Math.PI * 2,
      baseY: ny,
      isDancer,
      isDrummer,
      isFemale,
      hipY: rig.hipY,
    });
  }

  return {
    group,
    circleColliders,
    update(dt: number, elapsed: number, playerX: number, playerZ: number): void {
      const dist = Math.hypot(playerX - cx, playerZ - cz);
      const visible = dist < 380;
      detailGroup.visible = visible;
      if (!visible) {
        fireLight.intensity = 0;
        return;
      }

      // Animate central community hearth flames
      const flick = 0.88 + Math.sin(elapsed * 12) * 0.14;
      flameOuter.scale.set(flick, 0.92 + Math.cos(elapsed * 9) * 0.2, flick);
      flameInner.scale.set(flick * 0.92, 0.9 + Math.sin(elapsed * 15) * 0.24, flick * 0.92);
      fireLight.intensity = 2.4 + Math.sin(elapsed * 11) * 0.45;

      // Animate sculpted villagers only when within 170m
      if (dist > 170) return;

      const dancerCount = isMobile ? 8 : 12;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        if (a.isDancer) {
          // Graceful circular Warli folk dance holding hands rhythmically around the hearth!
          const orbitAng = (i / dancerCount) * Math.PI * 2 + elapsed * 0.28;
          const ox = cx + Math.cos(orbitAng) * 7.2;
          const oz = cz + Math.sin(orbitAng) * 7.2;
          a.x = ox;
          a.z = oz;
          a.baseY = groundHeightAt(ox, oz);
          a.yaw = -orbitAng;
          const beat = elapsed * 5.2 + a.phase;
          a.root.position.set(ox, a.baseY, oz);
          a.root.rotation.y = a.yaw;
          a.body.position.y = a.hipY + Math.abs(Math.sin(beat)) * 0.04;
          a.leftLeg.rotation.x = Math.sin(beat) * 0.32;
          a.rightLeg.rotation.x = -Math.sin(beat) * 0.32;
          a.leftKnee.rotation.x = Math.max(0, -Math.cos(beat)) * 0.42;
          a.rightKnee.rotation.x = Math.max(0, Math.cos(beat)) * 0.42;
          a.leftArm.rotation.set(-0.65, 0, -0.58);
          a.rightArm.rotation.set(-0.65, 0, 0.58);
          a.leftElbow.rotation.x = -0.5;
          a.rightElbow.rotation.x = -0.5;
          a.head.rotation.y = Math.sin(beat * 0.5) * 0.14;
        } else if (a.isDrummer) {
          const beat = elapsed * 6.4 + a.phase;
          a.leftArm.rotation.x = -0.78 + Math.sin(beat) * 0.28;
          a.rightArm.rotation.x = -0.78 - Math.sin(beat) * 0.28;
          a.leftElbow.rotation.x = -0.82;
          a.rightElbow.rotation.x = -0.82;
          a.body.position.y = a.hipY + Math.abs(Math.sin(beat * 0.5)) * 0.025;
          a.head.rotation.x = Math.sin(beat * 0.5) * 0.12;
        } else {
          // Natural strolling village life across the 20 houses
          a.waitTimer -= dt;
          if (a.waitTimer <= 0) {
            const ang = rng() * Math.PI * 2;
            const d = 4 + rng() * 14;
            a.targetX = a.homeX + Math.cos(ang) * d;
            a.targetZ = a.homeZ + Math.sin(ang) * d;
            a.waitTimer = 4.5 + rng() * 6;
          }
          const dx = a.targetX - a.x;
          const dz = a.targetZ - a.z;
          const d = Math.hypot(dx, dz);
          if (d > 0.45) {
            const step = Math.min(d, a.walkSpeed * dt);
            a.x += (dx / d) * step;
            a.z += (dz / d) * step;
            a.baseY = groundHeightAt(a.x, a.z);
            const targetYaw = Math.atan2(dx, dz);
            let diff = targetYaw - a.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            a.yaw += diff * Math.min(1, dt * 5);
            a.phase += dt * 4.8;
            const sw = Math.sin(a.phase);
            a.leftLeg.rotation.x = sw * 0.36;
            a.rightLeg.rotation.x = -sw * 0.36;
            a.leftKnee.rotation.x = Math.max(0, -Math.cos(a.phase)) * 0.45;
            a.rightKnee.rotation.x = Math.max(0, Math.cos(a.phase)) * 0.45;
            a.leftArm.rotation.x = -sw * 0.3;
            a.rightArm.rotation.x = sw * 0.3;
            a.leftElbow.rotation.x = -0.22;
            a.rightElbow.rotation.x = -0.22;
            a.body.position.y = a.hipY + Math.abs(Math.cos(a.phase)) * 0.028;
            a.root.position.set(a.x, a.baseY, a.z);
            a.root.rotation.y = a.yaw;
          } else {
            a.leftLeg.rotation.x *= 0.85;
            a.rightLeg.rotation.x *= 0.85;
            a.leftKnee.rotation.x *= 0.85;
            a.rightKnee.rotation.x *= 0.85;
            a.leftArm.rotation.x *= 0.85;
            a.rightArm.rotation.x *= 0.85;
            a.body.position.y = a.hipY + Math.sin(elapsed * 2 + a.phase) * 0.012;
          }
        }
      }
    },
    talkToNearestAdivasi(playerX: number, playerZ: number): string | null {
      let bestD = 9.0;
      let chosen: AdivasiAgent | null = null;
      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];
        const d = Math.hypot(playerX - a.x, playerZ - a.z);
        if (d < bestD) {
          bestD = d;
          chosen = a;
        }
      }
      if (!chosen) return null;
      chosen.yaw = Math.atan2(playerX - chosen.x, playerZ - chosen.z);
      const line =
        ADIVASI_DIALOGUE_LINES[Math.floor(Math.random() * ADIVASI_DIALOGUE_LINES.length)];
      soundEngine.speakDivineHindiVoice(line, {
        pitch: chosen.isFemale ? 1.16 : 0.9,
        rate: 0.94,
      });
      return line;
    },
    dispose(): void {
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      });
    },
  };
}
