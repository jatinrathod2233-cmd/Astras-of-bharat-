import * as THREE from 'three';
import {
  ADIVASI_VILLAGE_CENTER_X,
  ADIVASI_VILLAGE_CENTER_Z,
  groundHeightAt,
} from './worldData';
import { soundEngine } from '../utils/audio';
import { getProceduralPbrBank } from './proceduralPbr';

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

const _dummy = new THREE.Object3D();

const _u32Test = new Uint32Array([0x04030201]);
const IS_LE = new Uint8Array(_u32Test.buffer)[0] === 0x01;

function packRGBA(r: number, g: number, b: number, a = 255): number {
  return IS_LE
    ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
    : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

function clampB(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}

function makeRng(seed: number): () => number {
  let s = Math.max(1, seed | 0);
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function hash2(x: number, y: number, seed: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263) + Math.imul(seed | 0, 1442695041)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function dampAngle(cur: number, target: number, lambda: number, dt: number): number {
  let diff = target - cur;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return cur + diff * (1 - Math.exp(-lambda * dt));
}

function dampValue(cur: number, target: number, lambda: number, dt: number): number {
  return cur + (target - cur) * (1 - Math.exp(-lambda * dt));
}

function buildNormalFromHeight(h: Float32Array, size: number, strength: number): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = new Uint32Array(img.data.buffer);
  const mask = size - 1;
  for (let y = 0; y < size; y++) {
    const yp = ((y - 1) & mask) * size;
    const yc = y * size;
    const yn = ((y + 1) & mask) * size;
    for (let x = 0; x < size; x++) {
      const xp = (x - 1) & mask;
      const xn = (x + 1) & mask;
      const dx = h[yp + xn] + 2 * h[yc + xn] + h[yn + xn] - (h[yp + xp] + 2 * h[yc + xp] + h[yn + xp]);
      const dy = h[yn + xp] + 2 * h[yn + x] + h[yn + xn] - (h[yp + xp] + 2 * h[yp + x] + h[yp + xn]);
      const nx = -dx * strength;
      const ny = -dy * strength;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      d[yc + x] = packRGBA(
        clampB((nx * inv * 0.5 + 0.5) * 255),
        clampB((ny * inv * 0.5 + 0.5) * 255),
        clampB((inv * 0.5 + 0.5) * 255)
      );
    }
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.NoColorSpace;
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Fast Uint32Array PBR Skin texture set (< 2ms startup vs slow canvas arcs!).
 * Produces warm sun-bronzed epidermis albedo, micro-pore normal map, and oil-sheen roughness.
 */
function createFastSkinPbrTextures(baseRgb: [number, number, number], seed: number): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  const size = 128;
  const albedoC = document.createElement('canvas');
  albedoC.width = size;
  albedoC.height = size;
  const actx = albedoC.getContext('2d')!;
  const aImg = actx.createImageData(size, size);
  const ad = new Uint32Array(aImg.data.buffer);

  const roughC = document.createElement('canvas');
  roughC.width = size;
  roughC.height = size;
  const rctx = roughC.getContext('2d')!;
  const rImg = rctx.createImageData(size, size);
  const rd = new Uint32Array(rImg.data.buffer);

  const h = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const pore = hash2(x, y, seed);
      const striation = Math.sin(y * 0.28 + Math.sin(x * 0.14) * 1.1) * 0.5 + 0.5;
      const vascular = hash2(x >> 2, y >> 2, seed + 19);
      const tone = 0.94 + vascular * 0.08 + (pore - 0.5) * 0.04;
      ad[idx] = packRGBA(
        clampB(baseRgb[0] * (tone + (vascular - 0.5) * 0.04)),
        clampB(baseRgb[1] * (tone - (vascular - 0.5) * 0.02)),
        clampB(baseRgb[2] * (tone - (vascular - 0.5) * 0.04))
      );
      h[idx] = 0.5 + (pore - 0.5) * 0.36 + (striation - 0.5) * 0.18;
      const rv = clampB((0.46 + (1 - striation) * 0.12 + pore * 0.1) * 255);
      rd[idx] = packRGBA(rv, rv, rv);
    }
  }
  actx.putImageData(aImg, 0, 0);
  rctx.putImageData(rImg, 0, 0);

  const map = new THREE.CanvasTexture(albedoC);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const roughnessMap = new THREE.CanvasTexture(roughC);
  roughnessMap.colorSpace = THREE.NoColorSpace;
  roughnessMap.wrapS = roughnessMap.wrapT = THREE.RepeatWrapping;

  const normalMap = buildNormalFromHeight(h, size, 0.72);
  return { map, normalMap, roughnessMap };
}

/**
 * Handloom Tribal Fabric PBR Texture Set with crisp Warli border bands & thread normal map.
 */
function createTribalFabricPbrTextures(
  primaryHex: string,
  accentHex: string
): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 128;
  const albedo = document.createElement('canvas');
  albedo.width = size;
  albedo.height = size;
  const ctx = albedo.getContext('2d')!;
  ctx.fillStyle = primaryHex;
  ctx.fillRect(0, 0, size, size);

  const h = new Float32Array(size * size);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const warp = Math.sin((y / size) * Math.PI * 32) * 0.5 + 0.5;
      const weft = Math.sin((x / size) * Math.PI * 32) * 0.5 + 0.5;
      const alt = ((x >> 1) + (y >> 1)) & 1;
      h[y * size + x] = alt ? warp : weft;
    }
  }

  // Subtle loom striping
  for (let i = 0; i < size; i += 4) {
    ctx.fillStyle = i % 8 === 0 ? 'rgba(255,255,255,0.07)' : 'rgba(0,0,0,0.08)';
    ctx.fillRect(i, 0, 1, size);
    ctx.fillRect(0, i, size, 1);
  }

  // Traditional Warli woven geometric border bands
  ctx.fillStyle = accentHex;
  ctx.fillRect(0, size - 24, size, 3);
  ctx.fillRect(0, size - 8, size, 3);
  ctx.fillRect(0, 10, size, 2.5);
  for (let x = 0; x < size; x += 12) {
    ctx.beginPath();
    ctx.moveTo(x + 1, size - 10);
    ctx.lineTo(x + 6, size - 20);
    ctx.lineTo(x + 11, size - 10);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x + 6, 13);
    ctx.lineTo(x + 9.5, 18);
    ctx.lineTo(x + 6, 23);
    ctx.lineTo(x + 2.5, 18);
    ctx.closePath();
    ctx.fill();
  }

  const map = new THREE.CanvasTexture(albedo);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;

  const normalMap = buildNormalFromHeight(h, size, 0.9);
  return { map, normalMap };
}

/**
 * Hand-painted Warli terracotta mud wall PBR textures for all 20 tribal houses.
 */
function createWarliMudWallTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = new Uint32Array(img.data.buffer);
  const h = new Float32Array(size * size);

  // Fast plastered terracotta clay base
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const macro = hash2(x >> 3, y >> 3, 881);
      const stip = hash2(x, y, 887);
      const v = (macro - 0.5) * 18 + (stip - 0.5) * 14;
      d[idx] = packRGBA(clampB(156 + v), clampB(86 + v * 0.7), clampB(52 + v * 0.5));
      h[idx] = 0.5 + (macro - 0.5) * 0.35 + (stip - 0.5) * 0.25;
    }
  }
  ctx.putImageData(img, 0, 0);

  // Crisp traditional white rice-paste Warli folk art motifs
  ctx.strokeStyle = '#f8f2e2';
  ctx.fillStyle = '#f8f2e2';
  ctx.lineWidth = 1.6;

  for (let x = 0; x < size; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x, 34);
    ctx.lineTo(x + 8, 21);
    ctx.lineTo(x + 16, 34);
    ctx.closePath();
    ctx.fill();

    ctx.beginPath();
    ctx.moveTo(x, size - 22);
    ctx.lineTo(x + 8, size - 35);
    ctx.lineTo(x + 16, size - 22);
    ctx.closePath();
    ctx.fill();
  }

  for (let i = 0; i < 6; i++) {
    const fx = 26 + i * 39;
    const fy = 132 + (i % 2 === 0 ? 0 : 6);
    ctx.beginPath();
    ctx.arc(fx, fy - 21, 4.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fx - 8, fy - 14);
    ctx.lineTo(fx + 8, fy - 14);
    ctx.lineTo(fx, fy - 3);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fx, fy - 3);
    ctx.lineTo(fx - 7.5, fy + 10);
    ctx.lineTo(fx + 7.5, fy + 10);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(fx - 15, fy - 6);
    ctx.lineTo(fx - 7, fy - 12);
    ctx.moveTo(fx + 7, fy - 12);
    ctx.lineTo(fx + 15, fy - 6);
    ctx.moveTo(fx - 4, fy + 10);
    ctx.lineTo(fx - 7, fy + 22);
    ctx.moveTo(fx + 4, fy + 10);
    ctx.lineTo(fx + 8, fy + 21);
    ctx.stroke();
  }

  // Sacred Sun motif
  ctx.beginPath();
  ctx.arc(size * 0.5, 66, 11, 0, Math.PI * 2);
  ctx.fill();
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    ctx.beginPath();
    ctx.moveTo(size * 0.5 + Math.cos(a) * 13, 66 + Math.sin(a) * 13);
    ctx.lineTo(size * 0.5 + Math.cos(a) * 20, 66 + Math.sin(a) * 20);
    ctx.stroke();
  }

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  const normalMap = buildNormalFromHeight(h, size, 1.3);
  return { map, normalMap };
}

/**
 * Layered dried palm-thatch roof PBR texture set.
 */
function createThatchRoofTextures(): {
  map: THREE.CanvasTexture;
  normalMap: THREE.CanvasTexture;
} {
  const size = 128;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = new Uint32Array(img.data.buffer);
  const h = new Float32Array(size * size);

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = y * size + x;
      const stalk = Math.sin(x * 1.15 + hash2(x, y >> 4, 211) * 2.2) * 0.5 + 0.5;
      const tier = Math.sin(y * 0.35) * 0.25 + 0.75;
      const grain = hash2(x, y, 223);
      const val = stalk * 0.55 + tier * 0.25 + grain * 0.2;
      h[idx] = val;
      d[idx] = packRGBA(
        clampB(108 + val * 68),
        clampB(82 + val * 54),
        clampB(38 + val * 32)
      );
    }
  }
  ctx.putImageData(img, 0, 0);

  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.wrapS = map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(2, 2);

  const normalMap = buildNormalFromHeight(h, size, 1.8);
  normalMap.repeat.set(2, 2);
  return { map, normalMap };
}

/* ============================================================================
 *  PROCEDURAL SCULPTED ANATOMY (LatheGeometry / ExtrudeGeometry / TubeGeometry)
 * ============================================================================ */

function createSculptedTorsoGeo(isFemale: boolean): THREE.LatheGeometry {
  const pts = isFemale
    ? [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.14, 0.015),
        new THREE.Vector2(0.172, 0.09), // iliac / hips
        new THREE.Vector2(0.122, 0.24), // slender waist
        new THREE.Vector2(0.15, 0.37), // ribcage
        new THREE.Vector2(0.168, 0.46), // upper chest
        new THREE.Vector2(0.176, 0.55), // shoulder line
        new THREE.Vector2(0.092, 0.61), // trapezius slope
        new THREE.Vector2(0.056, 0.635), // collar base
      ]
    : [
        new THREE.Vector2(0.0, 0.0),
        new THREE.Vector2(0.132, 0.015),
        new THREE.Vector2(0.155, 0.095), // pelvis
        new THREE.Vector2(0.138, 0.24), // obliques / waist
        new THREE.Vector2(0.184, 0.39), // lower pectorals / lats
        new THREE.Vector2(0.214, 0.49), // chest fullness
        new THREE.Vector2(0.222, 0.56), // broad deltoid shelf
        new THREE.Vector2(0.105, 0.625), // trapezius taper
        new THREE.Vector2(0.062, 0.65), // neck base
      ];
  const geo = new THREE.LatheGeometry(pts, 14);
  geo.scale(1.0, 1.0, 0.78); // natural elliptical human ribcage depth
  geo.computeVertexNormals();
  return geo;
}

function createSculptedPelvisGeo(isFemale: boolean): THREE.LatheGeometry {
  const w = isFemale ? 0.168 : 0.156;
  const pts = [
    new THREE.Vector2(0.0, -0.095),
    new THREE.Vector2(w * 0.72, -0.075),
    new THREE.Vector2(w * 0.98, -0.01),
    new THREE.Vector2(w * 0.95, 0.065),
    new THREE.Vector2(w * 0.82, 0.11),
    new THREE.Vector2(0.0, 0.115),
  ];
  const geo = new THREE.LatheGeometry(pts, 12);
  geo.scale(1.0, 1.0, 0.78);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedNeckGeo(): THREE.LatheGeometry {
  // Anatomical tapered neck cylinder with gentle sternocleidomastoid base flare
  const pts = [
    new THREE.Vector2(0.068, 0.0),
    new THREE.Vector2(0.056, 0.035),
    new THREE.Vector2(0.052, 0.095),
    new THREE.Vector2(0.058, 0.14),
    new THREE.Vector2(0.0, 0.145),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedLimbGeo(
  topR: number,
  midR: number,
  botR: number,
  len: number
): THREE.LatheGeometry {
  // Origin at top socket (y=0), extending smoothly downward to y=-len
  const pts = [
    new THREE.Vector2(0.004, -len),
    new THREE.Vector2(botR, -len * 0.94),
    new THREE.Vector2(botR * 1.08, -len * 0.74),
    new THREE.Vector2(midR, -len * 0.42), // quad / calf / bicep muscle belly
    new THREE.Vector2(topR * 1.05, -len * 0.14),
    new THREE.Vector2(topR, 0),
    new THREE.Vector2(0.004, 0),
  ];
  const geo = new THREE.LatheGeometry(pts, 10);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHeadGeo(): THREE.BufferGeometry {
  // Anatomical cranium -> brow -> cheekbones -> tapered jawline -> rounded chin
  // with subtle recessed eye orbital sockets so eyes sit naturally inside the skull!
  const pts = [
    new THREE.Vector2(0.0, -0.142), // chin tip
    new THREE.Vector2(0.054, -0.125), // chin pad
    new THREE.Vector2(0.088, -0.084), // lower jaw
    new THREE.Vector2(0.112, -0.034), // cheeks / zygomatic
    new THREE.Vector2(0.122, 0.018), // eye line
    new THREE.Vector2(0.128, 0.072), // supraorbital brow / temple
    new THREE.Vector2(0.118, 0.124), // forehead crown
    new THREE.Vector2(0.076, 0.158),
    new THREE.Vector2(0.0, 0.168),
  ];
  const geo = new THREE.LatheGeometry(pts, 18);
  geo.scale(0.95, 1.0, 1.04);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    let z = pos.getZ(i);
    if (z > 0.02) {
      // Gently recess bilateral orbital sockets around (±0.042, 0.018)
      const dxL = x + 0.042;
      const dxR = x - 0.042;
      const dy = y - 0.018;
      const dL = (dxL * dxL) / 0.0012 + (dy * dy) / 0.00075;
      const dR = (dxR * dxR) / 0.0012 + (dy * dy) / 0.00075;
      const recess = Math.exp(-dL) + Math.exp(-dR);
      z -= 0.0125 * recess;

      // Subtle brow ridge projection above sockets
      const browY = (y - 0.052) / 0.018;
      const browX = x / 0.072;
      z += 0.0045 * Math.exp(-browY * browY - browX * browX * 0.5);

      // Slight nasal bridge center ridge
      const nx = x / 0.018;
      const ny = (y - 0.012) / 0.028;
      z += 0.004 * Math.exp(-nx * nx - ny * ny);
      pos.setZ(i, z);
    }
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedNoseGeo(): THREE.BufferGeometry {
  // Anatomical nose bridge tapering cleanly from radix to rounded tip (not a carrot cone!)
  const pts = [
    new THREE.Vector2(0.0, 0.0),
    new THREE.Vector2(0.016, 0.006), // soft nostrils / alae width
    new THREE.Vector2(0.015, 0.018), // nose tip roundness
    new THREE.Vector2(0.011, 0.036), // bridge mid
    new THREE.Vector2(0.009, 0.054), // radix bridge root
    new THREE.Vector2(0.0, 0.058),
  ];
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.scale(0.95, 1.0, 0.72);
  geo.rotateX(0.32); // angle forward cleanly down the face
  geo.computeVertexNormals();
  return geo;
}

function createSculptedLipGeo(): THREE.BufferGeometry {
  // Arched Cupid's-bow lips following mouth curve across the maxilla
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.028, 0.003, -0.008),
    new THREE.Vector3(-0.013, 0.0045, 0.002),
    new THREE.Vector3(0.0, 0.002, 0.004),
    new THREE.Vector3(0.013, 0.0045, 0.002),
    new THREE.Vector3(0.028, 0.003, -0.008),
  ]);
  const geo = new THREE.TubeGeometry(curve, 10, 0.0072, 6, false);
  geo.scale(1.0, 0.85, 0.85);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedFootGeo(): THREE.BufferGeometry {
  // Anatomical foot: rounded heel -> subtle medial arch -> wider forefoot & tapered toes
  const shape = new THREE.Shape();
  shape.moveTo(-0.028, -0.055); // heel back left
  shape.quadraticCurveTo(0.0, -0.068, 0.028, -0.055); // rounded heel
  shape.quadraticCurveTo(0.036, 0.01, 0.042, 0.075); // outer lateral blade
  shape.quadraticCurveTo(0.044, 0.135, 0.015, 0.146); // forefoot outer toes
  shape.quadraticCurveTo(-0.016, 0.152, -0.034, 0.132); // big toe curve
  shape.quadraticCurveTo(-0.032, 0.06, -0.024, 0.0); // inner arch
  shape.closePath();
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: 0.038,
    bevelEnabled: true,
    bevelThickness: 0.01,
    bevelSize: 0.008,
    bevelSegments: 2,
  });
  geo.rotateX(Math.PI / 2); // lie flat along Y, toes pointing +Z
  geo.translate(0, 0.046, 0.01); // sole flush at y = 0
  geo.computeVertexNormals();
  return geo;
}

function createSculptedHandGeo(): THREE.BufferGeometry {
  // Sculpted tapered palm + curled fingers silhouette (origin at wrist)
  const pts = [
    new THREE.Vector2(0.0, -0.095),
    new THREE.Vector2(0.02, -0.082),
    new THREE.Vector2(0.028, -0.052),
    new THREE.Vector2(0.03, -0.022),
    new THREE.Vector2(0.022, 0.0),
    new THREE.Vector2(0.0, 0.004),
  ];
  const geo = new THREE.LatheGeometry(pts, 8);
  geo.scale(1.05, 1.0, 0.56);
  geo.computeVertexNormals();
  return geo;
}

function createSculptedFeatherGeo(): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.quadraticCurveTo(0.028, 0.09, 0.024, 0.2);
  shape.quadraticCurveTo(0.012, 0.27, 0, 0.3);
  shape.quadraticCurveTo(-0.012, 0.27, -0.024, 0.2);
  shape.quadraticCurveTo(-0.028, 0.09, 0, 0);
  const geo = new THREE.ShapeGeometry(shape, 5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const y = pos.getY(i);
    pos.setZ(i, -Math.pow(y / 0.3, 1.8) * 0.05); // gentle organic backward feather arch
  }
  geo.computeVertexNormals();
  return geo;
}

function createSculptedBrowGeo(side: -1 | 1): THREE.TubeGeometry {
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(side * 0.018, 0.044, 0.123),
    new THREE.Vector3(side * 0.042, 0.053, 0.121),
    new THREE.Vector3(side * 0.064, 0.046, 0.106),
  ]);
  return new THREE.TubeGeometry(curve, 8, 0.0048, 5, false);
}

function createSculptedEyelidArcGeo(isUpper: boolean): THREE.TubeGeometry {
  const yEnd = isUpper ? 0.0 : -0.001;
  const yMid = isUpper ? 0.014 : -0.011;
  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.017, yEnd, 0.002),
    new THREE.Vector3(0.0, yMid, 0.015),
    new THREE.Vector3(0.017, yEnd, 0.002),
  ]);
  return new THREE.TubeGeometry(curve, 8, isUpper ? 0.0038 : 0.0024, 5, false);
}

interface AdivasiAgent {
  root: THREE.Group;
  body: THREE.Group; // pelvis root (contains torso, head, arms AND legs so nothing detaches!)
  torsoGroup: THREE.Group; // upper spine pivot for realistic counter-twist & lean
  head: THREE.Group;
  leftLid: THREE.Mesh;
  rightLid: THREE.Mesh;
  lips: THREE.Mesh;
  leftArm: THREE.Group;
  rightArm: THREE.Group;
  leftElbow: THREE.Group;
  rightElbow: THREE.Group;
  leftLeg: THREE.Group;
  rightLeg: THREE.Group;
  leftKnee: THREE.Group;
  rightKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightAnkle: THREE.Group;
  homeX: number;
  homeZ: number;
  x: number;
  z: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  waitTimer: number;
  walkSpeed: number;
  walkBlend: number;
  phase: number;
  blinkTimer: number;
  blinkProgress: number;
  talkTimer: number;
  talkTargetX: number;
  talkTargetZ: number;
  baseY: number;
  isDancer: boolean;
  isDrummer: boolean;
  isFemale: boolean;
  hipY: number;
  thighLen: number;
  shinLen: number;
  legLen: number;
}

export function buildAdivasiVillageSystem(isMobile = false): AdivasiVillageSystem {
  const group = new THREE.Group();
  group.name = 'ADIVASI_GRAM_20_HOUSES';
  const detailGroup = new THREE.Group();
  detailGroup.name = 'ADIVASI_SCULPTED_RESIDENTS';
  group.add(detailGroup);

  const circleColliders: Array<{ x: number; z: number; r: number }> = [];
  const rng = makeRng(993377);
  const pbrBank = getProceduralPbrBank(isMobile ? 2 : 4);

  const cx = ADIVASI_VILLAGE_CENTER_X;
  const cz = ADIVASI_VILLAGE_CENTER_Z;
  const baseY = groundHeightAt(cx, cz);

  // Fast Procedural PBR Texture Sets
  const warliTex = createWarliMudWallTextures();
  const thatchTex = createThatchRoofTextures();
  const skinDarkTex = createFastSkinPbrTextures([152, 95, 60], 4411);
  const skinWarmTex = createFastSkinPbrTextures([178, 118, 78], 4493);
  const fabricSets = [
    createTribalFabricPbrTextures('#9e2a2b', '#f4ede2'),
    createTribalFabricPbrTextures('#1e3a5f', '#f3c65f'),
    createTribalFabricPbrTextures('#c86d25', '#f8f0dc'),
    createTribalFabricPbrTextures('#1c5e54', '#f7d08a'),
  ];
  const localTextures: THREE.Texture[] = [
    warliTex.map,
    warliTex.normalMap,
    thatchTex.map,
    thatchTex.normalMap,
    skinDarkTex.map,
    skinDarkTex.normalMap,
    skinDarkTex.roughnessMap,
    skinWarmTex.map,
    skinWarmTex.normalMap,
    skinWarmTex.roughnessMap,
    ...fabricSets.flatMap((fs) => [fs.map, fs.normalMap]),
  ];

  // Shared PBR Materials
  const stonePack = pbrBank.packs.STONE_MUD;
  const woodPack = pbrBank.packs.WOOD_BARK;
  const clayPack = pbrBank.packs.FRUIT_CERAMIC;
  const fabricPack = pbrBank.packs.FABRIC;

  const mudWallMat = new THREE.MeshStandardMaterial({
    map: warliTex.map,
    normalMap: warliTex.normalMap,
    normalScale: new THREE.Vector2(0.62, 0.62),
    roughnessMap: stonePack.roughnessMap,
    roughness: 0.98,
    metalness: 0.0,
  });
  const thatchMat = new THREE.MeshStandardMaterial({
    map: thatchTex.map,
    normalMap: thatchTex.normalMap,
    normalScale: new THREE.Vector2(0.85, 0.85),
    roughnessMap: woodPack.roughnessMap,
    roughness: 1.0,
    metalness: 0.0,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    color: 0x6f685f,
    normalMap: stonePack.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: stonePack.roughnessMap,
    roughness: 1.0,
  });
  const bambooMat = new THREE.MeshStandardMaterial({
    color: 0x8a6539,
    normalMap: woodPack.normalMap,
    normalScale: new THREE.Vector2(0.55, 0.55),
    roughnessMap: woodPack.roughnessMap,
    roughness: 0.95,
  });
  const darkWoodMat = new THREE.MeshStandardMaterial({
    color: 0x3b2517,
    normalMap: woodPack.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: woodPack.roughnessMap,
    roughness: 0.98,
  });
  const clayPotMat = new THREE.MeshStandardMaterial({
    color: 0xb84f2c,
    normalMap: clayPack.normalMap,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughnessMap: clayPack.roughnessMap,
    roughness: 0.88,
  });
  const boneBeadMat = new THREE.MeshStandardMaterial({
    color: 0xf1e8d6,
    normalMap: clayPack.normalMap,
    normalScale: new THREE.Vector2(0.18, 0.18),
    roughness: 0.42,
    metalness: 0.05,
  });
  const featherMats = [
    new THREE.MeshStandardMaterial({ color: 0xe63946, roughness: 0.62, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.62, side: THREE.DoubleSide }),
    new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.62, side: THREE.DoubleSide }),
  ];
  const skinDarkMat = new THREE.MeshStandardMaterial({
    map: skinDarkTex.map,
    normalMap: skinDarkTex.normalMap,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: skinDarkTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    envMapIntensity: 0.82,
  });
  const skinWarmMat = new THREE.MeshStandardMaterial({
    map: skinWarmTex.map,
    normalMap: skinWarmTex.normalMap,
    normalScale: new THREE.Vector2(0.3, 0.3),
    roughnessMap: skinWarmTex.roughnessMap,
    roughness: 1.0,
    metalness: 0.02,
    envMapIntensity: 0.82,
  });
  const fabricMats = fabricSets.map(
    (fs) =>
      new THREE.MeshStandardMaterial({
        map: fs.map,
        normalMap: fs.normalMap,
        normalScale: new THREE.Vector2(0.45, 0.45),
        roughnessMap: fabricPack.roughnessMap,
        roughness: 1.0,
        side: THREE.DoubleSide,
      })
  );
  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x171210,
    normalMap: woodPack.normalMap,
    normalScale: new THREE.Vector2(0.4, 0.4),
    roughness: 0.68,
    metalness: 0.06,
  });
  const lipMat = new THREE.MeshStandardMaterial({
    color: 0x823b32,
    roughness: 0.46,
    metalness: 0.02,
  });
  lipMat.userData.__skipUniversalPbr = true;
  const scleraMat = new THREE.MeshStandardMaterial({
    color: 0xf4f1eb,
    roughness: 0.18,
    metalness: 0.0,
  });
  scleraMat.userData.__skipUniversalPbr = true;
  const irisMat = new THREE.MeshStandardMaterial({
    map: pbrBank.irisMap,
    roughness: 0.16,
    metalness: 0.05,
  });
  irisMat.userData.__skipUniversalPbr = true;
  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x050507,
    roughness: 0.08,
    metalness: 0.1,
  });
  pupilMat.userData.__skipUniversalPbr = true;
  const catchlightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  const lashMat = new THREE.MeshStandardMaterial({ color: 0x120d0a, roughness: 0.72 });
  lashMat.userData.__skipUniversalPbr = true;
  const courtyardMat = new THREE.MeshStandardMaterial({
    color: 0x8e6b47,
    normalMap: stonePack.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: stonePack.roughnessMap,
    roughness: 1.0,
  });
  const diyaGlowMat = new THREE.MeshBasicMaterial({ color: 0xffd166 });
  const flameOuterMat = new THREE.MeshBasicMaterial({ color: 0xff7b00 });
  const flameInnerMat = new THREE.MeshBasicMaterial({ color: 0xfde047 });

  // 1. Packed Red-Earth Tribal Village Courtyard flush with terrain
  const plaza = new THREE.Mesh(
    new THREE.CylinderGeometry(36, 39, 0.28, 28),
    courtyardMat
  );
  plaza.position.set(cx, baseY - 0.08, cz);
  plaza.receiveShadow = true;
  group.add(plaza);

  // Central Community Hearth Bonfire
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

  const flameOuter = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.35, 8), flameOuterMat);
  flameOuter.position.set(cx, baseY + 1.25, cz);
  group.add(flameOuter);

  const flameInner = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.55, 7), flameInnerMat);
  flameInner.position.set(cx, baseY + 0.95, cz);
  group.add(flameInner);

  const fireLight = new THREE.PointLight(0xff8c2b, 2.6, 34, 1.5);
  fireLight.position.set(cx, baseY + 2.4, cz);
  group.add(fireLight);

  circleColliders.push({ x: cx, z: cz, r: 2.8 });

  // 2. INSTANCED 20 Curved Warli Mud & Thatch Adivasi Houses (~10 draw calls total instead of ~180!)
  const TOTAL_HOUSES = 20;
  const hutSeg = isMobile ? 12 : 16;
  const hutPlinthGeo = new THREE.CylinderGeometry(4.2, 4.6, 0.48, isMobile ? 10 : 12);
  const hutWallGeo = new THREE.CylinderGeometry(3.45, 3.65, 3.1, hutSeg);
  const hutRoofGeo = new THREE.ConeGeometry(4.95, 3.45, hutSeg);
  const hutRoofCapGeo = new THREE.SphereGeometry(0.32, 7, 5);
  const doorFrameGeo = new THREE.BoxGeometry(1.42, 2.25, 0.28);
  const doorOpenGeo = new THREE.BoxGeometry(1.08, 2.02, 0.34);
  const potGeo = new THREE.SphereGeometry(0.34, 8, 6);
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.14, 3.2, 6);
  const gourdGeo = new THREE.SphereGeometry(0.18, 6, 5);

  const makeInst = (geo: THREE.BufferGeometry, mat: THREE.Material, count: number) => {
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.frustumCulled = true;
    inst.castShadow = false;
    inst.receiveShadow = true;
    group.add(inst);
    return inst;
  };

  const plinthInst = makeInst(hutPlinthGeo, stoneMat, TOTAL_HOUSES);
  const wallInst = makeInst(hutWallGeo, mudWallMat, TOTAL_HOUSES);
  const roofInst = makeInst(hutRoofGeo, thatchMat, TOTAL_HOUSES);
  const capInst = makeInst(hutRoofCapGeo, clayPotMat, TOTAL_HOUSES);
  const dFrameInst = makeInst(doorFrameGeo, bambooMat, TOTAL_HOUSES);
  const dVoidInst = makeInst(doorOpenGeo, darkWoodMat, TOTAL_HOUSES);
  const poleInst = makeInst(poleGeo, bambooMat, TOTAL_HOUSES * 2);
  const potInst = makeInst(potGeo, clayPotMat, TOTAL_HOUSES);
  const gourdInst = makeInst(gourdGeo, featherMats[1], TOTAL_HOUSES);
  const diyaInst = makeInst(gourdGeo, diyaGlowMat, Math.ceil(TOTAL_HOUSES / 2));

  const placeRelative = (
    inst: THREE.InstancedMesh,
    idx: number,
    hx: number,
    hy: number,
    hz: number,
    rotY: number,
    lx: number,
    ly: number,
    lz: number,
    sx = 1,
    sy = 1,
    sz = 1
  ) => {
    const sinY = Math.sin(rotY);
    const cosY = Math.cos(rotY);
    _dummy.position.set(hx + lx * cosY + lz * sinY, hy + ly, hz - lx * sinY + lz * cosY);
    _dummy.rotation.set(0, rotY, 0);
    _dummy.scale.set(sx, sy, sz);
    _dummy.updateMatrix();
    inst.setMatrixAt(idx, _dummy.matrix);
  };

  let diyaIdx = 0;
  for (let i = 0; i < TOTAL_HOUSES; i++) {
    const isInner = i < 8;
    const countInRing = isInner ? 8 : 12;
    const idxInRing = isInner ? i : i - 8;
    const ang = (idxInRing / countInRing) * Math.PI * 2 + (isInner ? 0.18 : 0.42);
    const rad = isInner ? 28.5 : 51 + (idxInRing % 2) * 8.5;
    const hx = cx + Math.cos(ang) * rad;
    const hz = cz + Math.sin(ang) * rad;
    const hy = groundHeightAt(hx, hz);
    const rotY = Math.atan2(cx - hx, cz - hz);

    placeRelative(plinthInst, i, hx, hy, hz, rotY, 0, 0.2, 0);
    placeRelative(wallInst, i, hx, hy, hz, rotY, 0, 1.92, 0);
    placeRelative(roofInst, i, hx, hy, hz, rotY, 0, 4.9, 0);
    placeRelative(capInst, i, hx, hy, hz, rotY, 0, 6.65, 0);
    placeRelative(dFrameInst, i, hx, hy, hz, rotY, 0, 1.48, 3.42);
    placeRelative(dVoidInst, i, hx, hy, hz, rotY, 0, 1.4, 3.44);
    placeRelative(poleInst, i * 2, hx, hy, hz, rotY, -1.4, 1.65, 4.1);
    placeRelative(poleInst, i * 2 + 1, hx, hy, hz, rotY, 1.4, 1.65, 4.1);
    placeRelative(potInst, i, hx, hy, hz, rotY, 1.75, 0.62, 3.6, 1.0, 0.88, 1.0);
    placeRelative(gourdInst, i, hx, hy, hz, rotY, -1.38, 2.75, 4.15, 0.85, 1.25, 0.85);
    if (i % 2 === 0 && diyaIdx < diyaInst.count) {
      placeRelative(diyaInst, diyaIdx++, hx, hy, hz, rotY, 0.95, 0.72, 3.85, 0.55, 0.55, 0.55);
    }

    circleColliders.push({ x: hx, z: hz, r: 4.5 });
  }
  [plinthInst, wallInst, roofInst, capInst, dFrameInst, dVoidInst, poleInst, potInst, gourdInst, diyaInst].forEach(
    (inst) => {
      inst.instanceMatrix.needsUpdate = true;
      inst.computeBoundingSphere();
    }
  );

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

  // 3. Shared Sculpted Anatomical Geometries
  const maleTorsoGeo = createSculptedTorsoGeo(false);
  const femaleTorsoGeo = createSculptedTorsoGeo(true);
  const malePelvisGeo = createSculptedPelvisGeo(false);
  const femalePelvisGeo = createSculptedPelvisGeo(true);
  const neckGeo = createSculptedNeckGeo();
  const headGeo = createSculptedHeadGeo();
  const noseGeo = createSculptedNoseGeo();
  const lipGeo = createSculptedLipGeo();
  const footGeo = createSculptedFootGeo();
  const handGeo = createSculptedHandGeo();
  const earGeo = new THREE.SphereGeometry(0.025, 7, 6);
  const socketRimGeo = new THREE.SphereGeometry(0.023, 8, 6);
  const scleraGeo = new THREE.SphereGeometry(0.019, 10, 8);
  const irisGeo = new THREE.CircleGeometry(0.0112, 12);
  const pupilGeo = new THREE.CircleGeometry(0.0056, 10);
  const catchlightGeo = new THREE.CircleGeometry(0.0024, 6);
  const upperLidGeo = new THREE.SphereGeometry(0.0215, 10, 6, 0, Math.PI * 2, 0, Math.PI * 0.52);
  const upperLashGeo = createSculptedEyelidArcGeo(true);
  const lowerLidGeo = createSculptedEyelidArcGeo(false);
  const leftBrowGeo = createSculptedBrowGeo(-1);
  const rightBrowGeo = createSculptedBrowGeo(1);

  const thighGeo = createSculptedLimbGeo(0.078, 0.07, 0.052, 0.42);
  const shinGeo = createSculptedLimbGeo(0.053, 0.056, 0.036, 0.39);
  const upperArmGeo = createSculptedLimbGeo(0.054, 0.055, 0.039, 0.28);
  const foreArmGeo = createSculptedLimbGeo(0.041, 0.043, 0.029, 0.25);
  const jointBallGeo = new THREE.SphereGeometry(1.0, 9, 7);
  const hairCapGeo = new THREE.SphereGeometry(0.132, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.62);
  const wrapGeo = new THREE.CylinderGeometry(0.172, 0.268, 0.46, 14, 1, true);
  const necklaceGeo = new THREE.TorusGeometry(0.118, 0.014, 6, 14);
  const armletGeo = new THREE.TorusGeometry(0.05, 0.01, 5, 10);
  const featherGeo = createSculptedFeatherGeo();
  const drumGeo = new THREE.CylinderGeometry(0.22, 0.16, 0.56, 12);
  const drumFaceLGeo = new THREE.CircleGeometry(0.18, 10);
  const drumFaceRGeo = new THREE.CircleGeometry(0.21, 10);

  const buildSculptedAdivasi = (
    isFemale: boolean,
    isDrummer: boolean,
    variantIdx: number
  ) => {
    const s = isFemale ? 0.94 : 1.03;
    const skinMat = variantIdx % 2 === 0 ? skinDarkMat : skinWarmMat;
    const fabricMat = fabricMats[variantIdx % fabricMats.length];

    const thighLen = 0.42 * s;
    const shinLen = 0.39 * s;
    const footH = 0.046 * s;
    const hipY = thighLen + shinLen + footH;
    const hipHalfW = (isFemale ? 0.094 : 0.1) * s;
    const shoulderHalfW = (isFemale ? 0.164 : 0.204) * s;

    const root = new THREE.Group();

    // PELVIS ROOT: Legs, Torso, Arms & Head are ALL attached inside `body`
    // so the skeleton NEVER detaches at the waist or hips during ANY animation!
    const body = new THREE.Group();
    body.position.y = hipY;
    root.add(body);

    const pelvis = new THREE.Mesh(
      isFemale ? femalePelvisGeo : malePelvisGeo,
      fabricMat
    );
    pelvis.scale.setScalar(s);
    pelvis.position.y = -0.02 * s;
    body.add(pelvis);

    const makeLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.rotation.order = 'YXZ';
      hip.position.set(side * hipHalfW, 0, 0);

      // Embedded spherical hip joint sealing pelvis cleanly
      const hipSocket = new THREE.Mesh(jointBallGeo, fabricMat);
      hipSocket.scale.setScalar(0.074 * s);
      hip.add(hipSocket);

      const thigh = new THREE.Mesh(thighGeo, isFemale ? fabricMat : skinMat);
      thigh.scale.setScalar(s);
      hip.add(thigh);

      const knee = new THREE.Group();
      knee.position.set(0, -thighLen, 0);

      const kneeCap = new THREE.Mesh(jointBallGeo, skinMat);
      kneeCap.scale.setScalar(0.052 * s);
      knee.add(kneeCap);

      const shin = new THREE.Mesh(shinGeo, skinMat);
      shin.scale.setScalar(s);
      knee.add(shin);

      const anklet = new THREE.Mesh(armletGeo, boneBeadMat);
      anklet.scale.setScalar(0.76 * s);
      anklet.rotation.x = Math.PI / 2;
      anklet.position.y = -shinLen + 0.032 * s;
      knee.add(anklet);

      // Articulated Ankle Joint + Sculpted Anatomical Foot
      const ankle = new THREE.Group();
      ankle.position.set(0, -shinLen, 0);

      const ankleBall = new THREE.Mesh(jointBallGeo, skinMat);
      ankleBall.scale.setScalar(0.035 * s);
      ankle.add(ankleBall);

      const foot = new THREE.Mesh(footGeo, skinMat);
      foot.scale.setScalar(s);
      foot.position.set(0, -footH, 0.02 * s);
      ankle.add(foot);

      knee.add(ankle);
      hip.add(knee);
      body.add(hip);
      return { hip, knee, ankle };
    };

    const lLeg = makeLeg(-1);
    const rLeg = makeLeg(1);

    // Flared Handloom Dhoti / Saree wrap anchored cleanly to pelvis
    const wrap = new THREE.Mesh(wrapGeo, fabricMat);
    wrap.scale.set(s, (isFemale ? 0.96 : 0.68) * s, 0.88 * s);
    wrap.position.y = (isFemale ? -0.22 : -0.15) * s;
    body.add(wrap);

    // UPPER TORSO (Spine pivot for natural walk counter-twist & lean)
    const torsoGroup = new THREE.Group();
    torsoGroup.position.y = 0.02 * s;
    body.add(torsoGroup);

    const torso = new THREE.Mesh(
      isFemale ? femaleTorsoGeo : maleTorsoGeo,
      isFemale ? fabricMat : skinMat
    );
    torso.scale.setScalar(s);
    torso.position.y = -0.05 * s;
    torsoGroup.add(torso);

    // Carved Bone & Seed Tribal Necklace resting flush on clavicles
    const necklace = new THREE.Mesh(necklaceGeo, boneBeadMat);
    necklace.scale.set(s, s * 0.88, s);
    necklace.rotation.x = Math.PI * 0.44;
    necklace.position.set(0, 0.49 * s, 0.036 * s);
    torsoGroup.add(necklace);

    // Proper anatomical tapered neck connecting chest flush into skull base
    const neck = new THREE.Mesh(neckGeo, skinMat);
    neck.scale.setScalar(s);
    neck.position.set(0, 0.56 * s, 0);
    torsoGroup.add(neck);

    // HERO-GRADE HEAD, FACE, EYES, IRIS, PUPILS (kiki), EYELIDS & EYEBROWS
    const head = new THREE.Group();
    head.position.set(0, 0.74 * s, 0.005 * s);

    const skull = new THREE.Mesh(headGeo, skinMat);
    skull.scale.setScalar(s);
    head.add(skull);

    // Ears embedded cleanly at jaw/temple sides
    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(earGeo, skinMat);
      ear.scale.set(0.58 * s, 1.32 * s, 0.82 * s);
      ear.position.set(sx * 0.116 * s, 0.008 * s, -0.008 * s);
      head.add(ear);
    }

    const createEye = (side: -1 | 1) => {
      const eyeGroup = new THREE.Group();
      eyeGroup.position.set(side * 0.041 * s, 0.018 * s, 0.106 * s);
      eyeGroup.rotation.y = side * 0.16;

      // Subtle dark crease framing orbital depth
      const rim = new THREE.Mesh(socketRimGeo, lipMat);
      rim.scale.set(1.06 * s, 0.86 * s, 0.4 * s);
      rim.position.z = -0.004 * s;
      eyeGroup.add(rim);

      // Glossy off-white sclera seated inside socket
      const sclera = new THREE.Mesh(scleraGeo, scleraMat);
      sclera.scale.set(1.02 * s, 0.86 * s, 0.72 * s);
      eyeGroup.add(sclera);

      // Textured warm-brown radial iris + dark limbal ring
      const iris = new THREE.Mesh(irisGeo, irisMat);
      iris.scale.setScalar(s);
      iris.position.set(0, 0, 0.0138 * s);
      eyeGroup.add(iris);

      // Crisp glossy black pupil (kiki)
      const pupil = new THREE.Mesh(pupilGeo, pupilMat);
      pupil.scale.setScalar(s);
      pupil.position.set(0, 0, 0.0144 * s);
      eyeGroup.add(pupil);

      // Tiny corneal specular catchlight (brings face to life!)
      const catchlight = new THREE.Mesh(catchlightGeo, catchlightMat);
      catchlight.scale.setScalar(s);
      catchlight.position.set(0.0038 * s, 0.0042 * s, 0.015 * s);
      eyeGroup.add(catchlight);

      // Animated blinking upper eyelid skin cap
      const upperLid = new THREE.Mesh(upperLidGeo, skinMat);
      upperLid.scale.set(1.02 * s, 0.36 * s, 0.78 * s);
      upperLid.rotation.x = -0.25;
      upperLid.position.set(0, 0.004 * s, 0.002 * s);
      eyeGroup.add(upperLid);

      // Dark lash line & soft lower lid rim
      const uLash = new THREE.Mesh(upperLashGeo, lashMat);
      uLash.scale.setScalar(s);
      uLash.position.set(0, 0.002 * s, 0.004 * s);
      eyeGroup.add(uLash);

      const lLid = new THREE.Mesh(lowerLidGeo, skinMat);
      lLid.scale.setScalar(s);
      lLid.position.set(0, -0.001 * s, 0.003 * s);
      eyeGroup.add(lLid);

      head.add(eyeGroup);
      return upperLid;
    };

    const leftLid = createEye(-1);
    const rightLid = createEye(1);

    // Arched tapered eyebrows following supraorbital bone
    const lBrow = new THREE.Mesh(leftBrowGeo, hairMat);
    lBrow.scale.setScalar(s);
    head.add(lBrow);
    const rBrow = new THREE.Mesh(rightBrowGeo, hairMat);
    rBrow.scale.setScalar(s);
    head.add(rBrow);

    // Anatomical sculpted nose bridge (NO carrot cone!)
    const nose = new THREE.Mesh(noseGeo, skinMat);
    nose.scale.setScalar(s);
    nose.position.set(0, -0.025 * s, 0.125 * s);
    head.add(nose);

    // Sculpted Cupid's-bow lips (animates when talking!)
    const lips = new THREE.Mesh(lipGeo, lipMat);
    lips.scale.setScalar(s);
    lips.position.set(0, -0.064 * s, 0.111 * s);
    head.add(lips);

    // Natural sculpted hair crown + temples + bun/topknot + headband + curved feathers
    const hair = new THREE.Mesh(hairCapGeo, hairMat);
    hair.scale.set(1.0 * s, 1.12 * s, 1.08 * s);
    hair.position.set(0, 0.048 * s, -0.018 * s);
    head.add(hair);

    if (isFemale) {
      const bun = new THREE.Mesh(jointBallGeo, hairMat);
      bun.scale.set(0.068 * s, 0.064 * s, 0.064 * s);
      bun.position.set(0, 0.01 * s, -0.145 * s);
      head.add(bun);
      const gajra = new THREE.Mesh(armletGeo, boneBeadMat);
      gajra.scale.setScalar(1.22 * s);
      gajra.position.set(0, 0.01 * s, -0.132 * s);
      head.add(gajra);
    } else {
      const topknot = new THREE.Mesh(jointBallGeo, hairMat);
      topknot.scale.set(0.056 * s, 0.068 * s, 0.056 * s);
      topknot.position.set(0, 0.175 * s, -0.045 * s);
      head.add(topknot);
    }

    const headband = new THREE.Mesh(necklaceGeo, boneBeadMat);
    headband.scale.set(1.08 * s, 1.12 * s, 0.8 * s);
    headband.rotation.x = Math.PI / 2;
    headband.position.set(0, 0.088 * s, -0.008 * s);
    head.add(headband);

    for (let f = -1; f <= 1; f++) {
      const feather = new THREE.Mesh(
        featherGeo,
        featherMats[(variantIdx + f + 3) % featherMats.length]
      );
      feather.scale.setScalar(s * (f === 0 ? 1.05 : 0.86));
      feather.position.set(f * 0.048 * s, 0.115 * s, -0.125 * s);
      feather.rotation.set(-0.22, 0, -f * 0.34);
      head.add(feather);
    }

    torsoGroup.add(head);

    // ARTICULATED ARMS (Shoulder deltoid -> Upper Arm -> Elbow ball -> Forearm -> Wrist ball -> Sculpted Hand)
    const makeArm = (side: -1 | 1) => {
      const arm = new THREE.Group();
      arm.position.set(side * shoulderHalfW, 0.49 * s, 0);

      const deltoid = new THREE.Mesh(jointBallGeo, isFemale ? fabricMat : skinMat);
      deltoid.scale.set(0.062 * s, 0.064 * s, 0.058 * s);
      arm.add(deltoid);

      const upper = new THREE.Mesh(upperArmGeo, isFemale ? fabricMat : skinMat);
      upper.scale.setScalar(s);
      arm.add(upper);

      const armlet = new THREE.Mesh(armletGeo, boneBeadMat);
      armlet.scale.setScalar(0.95 * s);
      armlet.rotation.x = Math.PI / 2;
      armlet.position.y = -0.135 * s;
      arm.add(armlet);

      const elbow = new THREE.Group();
      elbow.position.set(0, -0.28 * s, 0);

      const eBall = new THREE.Mesh(jointBallGeo, skinMat);
      eBall.scale.setScalar(0.04 * s);
      elbow.add(eBall);

      const fore = new THREE.Mesh(foreArmGeo, skinMat);
      fore.scale.setScalar(s);
      elbow.add(fore);

      // Wrist joint ball + sculpted palm hand
      const wristBall = new THREE.Mesh(jointBallGeo, skinMat);
      wristBall.scale.setScalar(0.026 * s);
      wristBall.position.y = -0.25 * s;
      elbow.add(wristBall);

      const hand = new THREE.Mesh(handGeo, skinMat);
      hand.scale.setScalar(s);
      hand.position.y = -0.245 * s;
      elbow.add(hand);

      arm.add(elbow);
      torsoGroup.add(arm);
      return { arm, elbow };
    };

    const lArm = makeArm(-1);
    const rArm = makeArm(1);

    if (isDrummer) {
      const drum = new THREE.Mesh(drumGeo, darkWoodMat);
      drum.rotation.z = Math.PI / 2;
      drum.scale.setScalar(s);
      drum.position.set(0, 0.16 * s, 0.25 * s);
      torsoGroup.add(drum);
      const drumFaceL = new THREE.Mesh(drumFaceLGeo, boneBeadMat);
      drumFaceL.rotation.y = -Math.PI / 2;
      drumFaceL.scale.setScalar(s);
      drumFaceL.position.set(-0.29 * s, 0.16 * s, 0.25 * s);
      torsoGroup.add(drumFaceL);
      const drumFaceR = new THREE.Mesh(drumFaceRGeo, boneBeadMat);
      drumFaceR.rotation.y = Math.PI / 2;
      drumFaceR.scale.setScalar(s);
      drumFaceR.position.set(0.29 * s, 0.16 * s, 0.25 * s);
      torsoGroup.add(drumFaceR);
    }

    return {
      root,
      body,
      torsoGroup,
      head,
      leftLid,
      rightLid,
      lips,
      leftArm: lArm.arm,
      rightArm: rArm.arm,
      leftElbow: lArm.elbow,
      rightElbow: rArm.elbow,
      leftLeg: lLeg.hip,
      rightLeg: rLeg.hip,
      leftKnee: lLeg.knee,
      rightKnee: rLeg.knee,
      leftAnkle: lLeg.ankle,
      rightAnkle: rLeg.ankle,
      hipY,
      thighLen,
      shinLen,
      legLen: thighLen + shinLen,
    };
  };

  // Helper to verify a wandering target avoids the central bonfire & all 20 huts
  const isWalkTargetClear = (tx: number, tz: number): boolean => {
    const dCenter = Math.hypot(tx - cx, tz - cz);
    if (dCenter < 10.5 || dCenter > 62) return false;
    for (let i = 0; i < circleColliders.length; i++) {
      const c = circleColliders[i];
      if (Math.hypot(tx - c.x, tz - c.z) < c.r + 1.8) return false;
    }
    return true;
  };

  // Spawn Sculpted Adivasi Residents (dancers, drummers & strolling villagers)
  const agents: AdivasiAgent[] = [];
  const totalNpcs = isMobile ? 16 : 26;
  const dancerCount = isMobile ? 8 : 12;

  for (let i = 0; i < totalNpcs; i++) {
    const isDancer = i < dancerCount;
    const isDrummer = !isDancer && i < dancerCount + (isMobile ? 2 : 3);
    const isFemale = isDancer ? i % 2 === 1 : !isDrummer && i % 2 === 0;

    const rig = buildSculptedAdivasi(isFemale, isDrummer, i);
    const ang = isDancer ? (i / dancerCount) * Math.PI * 2 : rng() * Math.PI * 2;
    const rad = isDancer ? 7.2 : isDrummer ? 4.8 : 15 + rng() * 22;
    let nx = cx + Math.cos(ang) * rad;
    let nz = cz + Math.sin(ang) * rad;
    if (!isDancer && !isDrummer && !isWalkTargetClear(nx, nz)) {
      nx = cx + Math.cos(ang + 0.5) * 18;
      nz = cz + Math.sin(ang + 0.5) * 18;
    }
    const ny = groundHeightAt(nx, nz);
    const yaw = isDancer ? -ang : Math.atan2(cx - nx, cz - nz);

    rig.root.position.set(nx, ny, nz);
    rig.root.rotation.y = yaw;
    detailGroup.add(rig.root);

    agents.push({
      root: rig.root,
      body: rig.body,
      torsoGroup: rig.torsoGroup,
      head: rig.head,
      leftLid: rig.leftLid,
      rightLid: rig.rightLid,
      lips: rig.lips,
      leftArm: rig.leftArm,
      rightArm: rig.rightArm,
      leftElbow: rig.leftElbow,
      rightElbow: rig.rightElbow,
      leftLeg: rig.leftLeg,
      rightLeg: rig.rightLeg,
      leftKnee: rig.leftKnee,
      rightKnee: rig.rightKnee,
      leftAnkle: rig.leftAnkle,
      rightAnkle: rig.rightAnkle,
      homeX: nx,
      homeZ: nz,
      x: nx,
      z: nz,
      yaw,
      targetX: nx,
      targetZ: nz,
      waitTimer: 1.5 + rng() * 4.5,
      walkSpeed: 1.05 + rng() * 0.4,
      walkBlend: 0,
      phase: rng() * Math.PI * 2,
      blinkTimer: 1.2 + rng() * 4.2,
      blinkProgress: 0,
      talkTimer: 0,
      talkTargetX: nx,
      talkTargetZ: nz,
      baseY: ny,
      isDancer,
      isDrummer,
      isFemale,
      hipY: rig.hipY,
      thighLen: rig.thighLen,
      shinLen: rig.shinLen,
      legLen: rig.legLen,
    });
  }

  return {
    group,
    circleColliders,
    update(dt: number, elapsed: number, playerX: number, playerZ: number): void {
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      const dist = Math.hypot(playerX - cx, playerZ - cz);
      const visible = dist < 360;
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

      // Distance LOD: skip full skeleton IK beyond 175m
      if (dist > 175) return;
      const nearDetail = dist < 85;

      for (let i = 0; i < agents.length; i++) {
        const a = agents[i];

        // Natural randomized eye blinking (only within close camera distance)
        if (nearDetail) {
          a.blinkTimer -= safeDt;
          if (a.blinkTimer <= 0) {
            a.blinkProgress += safeDt * 7.5;
            const lidScale =
              a.blinkProgress < 1
                ? 0.36 + a.blinkProgress * 0.95
                : Math.max(0.36, 1.31 - (a.blinkProgress - 1) * 0.95);
            a.leftLid.scale.y = lidScale;
            a.rightLid.scale.y = lidScale;
            if (a.blinkProgress >= 2) {
              a.blinkProgress = 0;
              a.blinkTimer = 2.4 + rng() * 3.8;
              a.leftLid.scale.y = 0.36;
              a.rightLid.scale.y = 0.36;
            }
          }
        }

        // Talking turn-to-player + lip & nod motion
        if (a.talkTimer > 0) {
          a.talkTimer = Math.max(0, a.talkTimer - safeDt);
          const faceYaw = Math.atan2(a.talkTargetX - a.x, a.talkTargetZ - a.z);
          a.yaw = dampAngle(a.yaw, faceYaw, 8, safeDt);
          a.root.rotation.y = a.yaw;
          a.lips.scale.y = 0.9 + Math.abs(Math.sin(elapsed * 14 + a.phase)) * 1.15;
          a.head.rotation.x = Math.sin(elapsed * 5.5 + a.phase) * 0.08;
          a.rightArm.rotation.x = dampValue(a.rightArm.rotation.x, -0.52 + Math.sin(elapsed * 4.5) * 0.12, 8, safeDt);
          a.rightElbow.rotation.x = dampValue(a.rightElbow.rotation.x, -0.78, 8, safeDt);
          a.leftArm.rotation.x = dampValue(a.leftArm.rotation.x, -0.18, 8, safeDt);
          a.leftElbow.rotation.x = dampValue(a.leftElbow.rotation.x, -0.35, 8, safeDt);
          a.leftLeg.rotation.x = dampValue(a.leftLeg.rotation.x, 0, 8, safeDt);
          a.rightLeg.rotation.x = dampValue(a.rightLeg.rotation.x, 0, 8, safeDt);
          a.leftKnee.rotation.x = dampValue(a.leftKnee.rotation.x, 0, 8, safeDt);
          a.rightKnee.rotation.x = dampValue(a.rightKnee.rotation.x, 0, 8, safeDt);
          a.leftAnkle.rotation.x = dampValue(a.leftAnkle.rotation.x, 0, 8, safeDt);
          a.rightAnkle.rotation.x = dampValue(a.rightAnkle.rotation.x, 0, 8, safeDt);
          a.body.position.y = dampValue(a.body.position.y, a.hipY, 10, safeDt);
          continue;
        } else {
          a.lips.scale.y = 0.85;
        }

        if (a.isDancer) {
          // Graceful circular Warli folk dance around the hearth with grounded stance drop!
          const orbitAng = (i / dancerCount) * Math.PI * 2 + elapsed * 0.28;
          const ox = cx + Math.cos(orbitAng) * 7.2;
          const oz = cz + Math.sin(orbitAng) * 7.2;
          a.x = ox;
          a.z = oz;
          a.baseY = groundHeightAt(ox, oz);
          a.yaw = -orbitAng;

          const beat = elapsed * 5.0 + a.phase;
          const lHip = Math.sin(beat) * 0.34;
          const rHip = -lHip;
          const lKnee = Math.max(0, Math.sin(beat + 0.9)) * 0.46;
          const rKnee = Math.max(0, Math.sin(beat + Math.PI + 0.9)) * 0.46;
          // Drop pelvis to follow stance leg so feet stay firmly planted on the earth
          const stanceDrop = a.legLen * (1 - Math.cos(Math.abs(lHip) * 0.72));
          const bounce = Math.abs(Math.sin(beat)) * 0.022;

          a.root.position.set(ox, a.baseY, oz);
          a.root.rotation.y = a.yaw;
          a.body.position.y = a.hipY - stanceDrop + bounce;
          a.body.rotation.z = Math.sin(beat) * 0.045;
          a.torsoGroup.rotation.y = Math.sin(beat) * 0.1;
          a.torsoGroup.rotation.x = 0.05;

          a.leftLeg.rotation.x = lHip;
          a.rightLeg.rotation.x = rHip;
          a.leftKnee.rotation.x = lKnee;
          a.rightKnee.rotation.x = rKnee;
          a.leftAnkle.rotation.x = -lHip * 0.45 - lKnee * 0.25;
          a.rightAnkle.rotation.x = -rHip * 0.45 - rKnee * 0.25;

          a.leftArm.rotation.set(-0.62 + Math.sin(beat) * 0.08, 0, -0.58);
          a.rightArm.rotation.set(-0.62 - Math.sin(beat) * 0.08, 0, 0.58);
          a.leftElbow.rotation.x = -0.46;
          a.rightElbow.rotation.x = -0.46;
          a.head.rotation.y = Math.sin(beat * 0.5) * 0.14;
          a.head.rotation.x = Math.sin(beat) * 0.04;
        } else if (a.isDrummer) {
          const beat = elapsed * 6.4 + a.phase;
          a.leftArm.rotation.x = -0.78 + Math.sin(beat) * 0.28;
          a.rightArm.rotation.x = -0.78 - Math.sin(beat) * 0.28;
          a.leftArm.rotation.z = -0.14;
          a.rightArm.rotation.z = 0.14;
          a.leftElbow.rotation.x = -0.82 - Math.max(0, Math.sin(beat)) * 0.25;
          a.rightElbow.rotation.x = -0.82 - Math.max(0, -Math.sin(beat)) * 0.25;
          a.torsoGroup.rotation.x = 0.08 + Math.abs(Math.sin(beat * 0.5)) * 0.04;
          a.torsoGroup.rotation.y = Math.sin(beat * 0.5) * 0.08;
          a.body.position.y = a.hipY - Math.abs(Math.sin(beat * 0.5)) * 0.018;
          a.head.rotation.x = Math.sin(beat * 0.5) * 0.11;
          a.leftKnee.rotation.x = 0.08 + Math.max(0, Math.sin(beat)) * 0.08;
          a.rightKnee.rotation.x = 0.08 + Math.max(0, -Math.sin(beat)) * 0.08;
        } else {
          // Natural strolling village life with obstacle avoidance & true IK-inspired walk cycle
          a.waitTimer -= safeDt;
          if (a.waitTimer <= 0) {
            for (let attempt = 0; attempt < 6; attempt++) {
              const ang = rng() * Math.PI * 2;
              const d = 5 + rng() * 15;
              const tx = a.homeX + Math.cos(ang) * d;
              const tz = a.homeZ + Math.sin(ang) * d;
              if (isWalkTargetClear(tx, tz)) {
                a.targetX = tx;
                a.targetZ = tz;
                break;
              }
            }
            a.waitTimer = 4.5 + rng() * 6.5;
          }

          const dx = a.targetX - a.x;
          const dz = a.targetZ - a.z;
          const d = Math.hypot(dx, dz);
          const isMoving = d > 0.45;

          a.walkBlend = dampValue(a.walkBlend, isMoving ? 1 : 0, 7, safeDt);

          if (isMoving) {
            const step = Math.min(d, a.walkSpeed * safeDt);
            const nx = a.x + (dx / d) * step;
            const nz = a.z + (dz / d) * step;
            // Gentle bonfire/hut collision guard
            let blocked = Math.hypot(nx - cx, nz - cz) < 9.5;
            if (!blocked) {
              for (let ci = 1; ci < circleColliders.length; ci++) {
                const c = circleColliders[ci];
                if (Math.hypot(nx - c.x, nz - c.z) < c.r + 1.2) {
                  blocked = true;
                  break;
                }
              }
            }
            if (!blocked) {
              a.x = nx;
              a.z = nz;
              a.baseY = groundHeightAt(a.x, a.z);
              a.yaw = dampAngle(a.yaw, Math.atan2(dx, dz), 6.2, safeDt);
              a.phase += safeDt * 4.9 * (a.walkSpeed / 1.1);
            } else {
              a.waitTimer = 0; // pick a new clear target next frame
            }
          }

          const w = a.walkBlend;
          const p = a.phase;
          const sw = Math.sin(p);
          const hipAmp = a.isFemale ? 0.31 : 0.42;

          const lHip = sw * hipAmp * w;
          const rHip = -sw * hipAmp * w;
          // Knee bends naturally during swing phase (forward pass)
          const lKnee = Math.max(0, Math.sin(p + 1.15)) * (a.isFemale ? 0.42 : 0.56) * w;
          const rKnee = Math.max(0, Math.sin(p + Math.PI + 1.15)) * (a.isFemale ? 0.42 : 0.56) * w;
          // Heel-strike -> flat -> toe-off ankle roll
          const lAnkle = (-lHip * 0.55 - lKnee * 0.3) * w;
          const rAnkle = (-rHip * 0.55 - rKnee * 0.3) * w;

          // True stance-leg pelvis height compensation (feet stay glued to terrain!)
          const maxHipAngle = Math.max(Math.abs(lHip), Math.abs(rHip));
          const strideDrop = a.legLen * (1 - Math.cos(maxHipAngle * 0.78)) * w;
          const breath = Math.sin(elapsed * 2.1 + a.phase) * 0.008;

          a.root.position.set(a.x, a.baseY, a.z);
          a.root.rotation.y = a.yaw;
          a.body.position.y = a.hipY - strideDrop + breath;
          a.body.rotation.z = sw * 0.036 * w; // natural pelvic sway
          a.torsoGroup.rotation.y = -sw * 0.1 * w; // contralateral shoulder twist
          a.torsoGroup.rotation.x = 0.045 * w + Math.sin(elapsed * 2.1 + a.phase) * 0.012;

          a.leftLeg.rotation.x = lHip;
          a.rightLeg.rotation.x = rHip;
          a.leftKnee.rotation.x = lKnee;
          a.rightKnee.rotation.x = rKnee;
          a.leftAnkle.rotation.x = lAnkle;
          a.rightAnkle.rotation.x = rAnkle;

          // Contralateral arm swing + natural elbow flexion on forward swing
          a.leftArm.rotation.x = -sw * 0.34 * w;
          a.rightArm.rotation.x = sw * 0.34 * w;
          a.leftArm.rotation.z = -0.065;
          a.rightArm.rotation.z = 0.065;
          a.leftElbow.rotation.x = (-0.18 - Math.max(0, -sw) * 0.38) * w - 0.12 * (1 - w);
          a.rightElbow.rotation.x = (-0.18 - Math.max(0, sw) * 0.38) * w - 0.12 * (1 - w);

          // Head counter-stabilization & gentle gaze towards nearby player
          let headYaw = sw * 0.06 * w + Math.sin(elapsed * 0.7 + a.phase) * 0.08 * (1 - w);
          if (nearDetail && Math.hypot(playerX - a.x, playerZ - a.z) < 10) {
            const toPlayer = Math.atan2(playerX - a.x, playerZ - a.z);
            let rel = toPlayer - a.yaw;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            headYaw = Math.max(-0.55, Math.min(0.55, rel));
          }
          a.head.rotation.y = dampValue(a.head.rotation.y, headYaw, 5, safeDt);
          a.head.rotation.x = dampValue(a.head.rotation.x, -0.02 * w, 5, safeDt);
        }
      }
    },
    talkToNearestAdivasi(playerX: number, playerZ: number): string | null {
      let bestD = 9.5;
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
      chosen.talkTimer = 4.6;
      chosen.talkTargetX = playerX;
      chosen.talkTargetZ = playerZ;
      const line =
        ADIVASI_DIALOGUE_LINES[Math.floor(Math.random() * ADIVASI_DIALOGUE_LINES.length)];
      soundEngine.speakDivineHindiVoice(line, {
        pitch: chosen.isFemale ? 1.16 : 0.9,
        rate: 0.94,
      });
      return line;
    },
    dispose(): void {
      const disposedGeo = new Set<THREE.BufferGeometry>();
      const disposedMat = new Set<THREE.Material>();
      group.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          if (!disposedGeo.has(obj.geometry)) {
            disposedGeo.add(obj.geometry);
            obj.geometry.dispose();
          }
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const m of mats) {
            if (!disposedMat.has(m)) {
              disposedMat.add(m);
              m.dispose();
            }
          }
        }
      });
      for (const t of localTextures) t.dispose();
    },
  };
}
