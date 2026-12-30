import * as THREE from 'three';
import {
  getSouthHimalayaStormFactor,
  groundHeightAt,
  SOUTH_HIMALAYA_PEAKS,
} from './worldData';
import { appendTerrainEdgeSkirts } from './infiniteTerrain';
import { getProceduralPbrBank } from './proceduralPbr';
import {
  attachDynamicWindShader,
  buildBotanicalShrubGeo,
  buildRealisticPineConiferGeos,
  getBotanicalFoliageTextures,
} from './proceduralTreesPbr';

export interface SouthHimalayaSystem {
  group: THREE.Group;
  terrainMesh: THREE.Mesh;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    camera: THREE.Camera,
    onThunderStrike: (volume: number, flashIntensity: number) => void
  ) => { stormFactor: number; lightningFlash: number };
}

type SnowAnimalSpecies = 'YAK' | 'SNOW_LEOPARD' | 'SNOW_WOLF' | 'MOUNTAIN_GOAT';

interface SnowAnimalAgent {
  species: SnowAnimalSpecies;
  root: THREE.Group;
  legs: THREE.Object3D[];
  tail: THREE.Object3D | null;
  x: number;
  z: number;
  yaw: number;
  homeX: number;
  homeZ: number;
  targetX: number;
  targetZ: number;
  speed: number;
  waitTimer: number;
  phase: number;
  scale: number;
}

interface LightningBolt {
  group: THREE.Group;
  coreMat: THREE.MeshBasicMaterial;
  haloMat: THREE.LineBasicMaterial;
  life: number;
  maxLife: number;
  flickerSeed: number;
}

const RANGE_MIN_X = -1960;
const RANGE_MAX_X = 2060;
const RANGE_MIN_Z = 2200;
const RANGE_MAX_Z = 4160;
const RANGE_SEG_X = 136;
const RANGE_SEG_Z = 92;

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/** Deterministic PRNG so every tree, boulder, and animal spawns cleanly every load. */
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/** Crisp tileable snow & granite micro-grain canvas texture for rich mountain closeups. */
function createSnowRockBumpTexture(): THREE.CanvasTexture {
  const size = 256;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d = img.data;
  const rng = makeRng(918273);
  for (let i = 0; i < size * size; i++) {
    const x = i % size;
    const y = Math.floor(i / size);
    const strata = Math.sin(y * 0.14 + Math.sin(x * 0.08) * 1.4) * 24;
    const sparkle = (rng() - 0.5) * 44;
    const v = Math.max(0, Math.min(255, Math.round(148 + strata + sparkle)));
    const p = i * 4;
    d[p] = v;
    d[p + 1] = v;
    d[p + 2] = v;
    d[p + 3] = 255;
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(42, 32);
  return tex;
}

/** Soft circular radial sprite texture for crisp drifting blizzard snowflakes. */
function createSnowflakeTexture(): THREE.CanvasTexture {
  const s = 64;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d')!;
  const grad = ctx.createRadialGradient(s / 2, s / 2, 1, s / 2, s / 2, s / 2);
  grad.addColorStop(0, 'rgba(255, 255, 255, 1.0)');
  grad.addColorStop(0.45, 'rgba(235, 246, 255, 0.85)');
  grad.addColorStop(1, 'rgba(210, 232, 255, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, s, s);
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Builds a multi-part articulated Himalayan snow animal rig. */
function createSnowAnimalRig(species: SnowAnimalSpecies): {
  root: THREE.Group;
  legs: THREE.Object3D[];
  tail: THREE.Object3D | null;
} {
  const root = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  let tail: THREE.Object3D | null = null;

  if (species === 'YAK') {
    const furMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.92, metalness: 0.0 });
    const skirtMat = new THREE.MeshStandardMaterial({ color: 0xdbe4ee, roughness: 0.95 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x3b3532, roughness: 0.55 });
    const noseMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.72 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(1.18, 1.05, 2.05), furMat);
    body.position.set(0, 1.15, 0);
    body.castShadow = true;
    root.add(body);

    // Shaggy snow skirt hanging low
    const skirt = new THREE.Mesh(new THREE.BoxGeometry(1.26, 0.52, 1.85), skirtMat);
    skirt.position.set(0, 0.68, -0.02);
    root.add(skirt);

    // Shoulder hump
    const hump = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.42, 0.85), furMat);
    hump.position.set(0, 1.72, 0.38);
    root.add(hump);

    // Broad horned head
    const head = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.64, 0.78), furMat);
    head.position.set(0, 1.24, 1.26);
    root.add(head);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.34, 0.34), noseMat);
    snout.position.set(0, 1.08, 1.7);
    root.add(snout);

    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.08, 0.68, 6), hornMat);
      horn.position.set(sx * 0.48, 1.62, 1.22);
      horn.rotation.z = sx * -0.95;
      horn.rotation.x = 0.25;
      root.add(horn);
    }

    const legGeo = new THREE.BoxGeometry(0.24, 0.84, 0.26);
    legGeo.translate(0, -0.42, 0);
    for (const [lx, lz] of [
      [-0.4, 0.68],
      [0.4, 0.68],
      [-0.4, -0.68],
      [0.4, -0.68],
    ]) {
      const leg = new THREE.Mesh(legGeo, skirtMat);
      leg.position.set(lx, 0.76, lz);
      root.add(leg);
      legs.push(leg);
    }

    tail = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.9, 6), furMat);
    tail.position.set(0, 0.92, -1.16);
    tail.rotation.x = 0.35;
    root.add(tail);
  } else if (species === 'SNOW_LEOPARD') {
    const coatMat = new THREE.MeshStandardMaterial({ color: 0xdce3e8, roughness: 0.78 });
    const spotMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.85 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 1.28), coatMat);
    body.position.set(0, 0.62, 0);
    root.add(body);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.32, 0.4), coatMat);
    head.position.set(0, 0.78, 0.76);
    root.add(head);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.14, 5), coatMat);
      ear.position.set(sx * 0.13, 0.98, 0.68);
      root.add(ear);
      const spot = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.14, 0.2), spotMat);
      spot.position.set(sx * 0.23, 0.66, -0.18 + sx * 0.12);
      root.add(spot);
      const spot2 = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.12, 0.16), spotMat);
      spot2.position.set(sx * 0.23, 0.62, 0.26 - sx * 0.08);
      root.add(spot2);
    }

    const legGeo = new THREE.BoxGeometry(0.13, 0.56, 0.15);
    legGeo.translate(0, -0.28, 0);
    for (const [lx, lz] of [
      [-0.17, 0.46],
      [0.17, 0.46],
      [-0.17, -0.46],
      [0.17, -0.46],
    ]) {
      const leg = new THREE.Mesh(legGeo, coatMat);
      leg.position.set(lx, 0.54, lz);
      root.add(leg);
      legs.push(leg);
    }

    tail = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 1.05, 6), coatMat);
    tail.rotation.x = Math.PI * 0.42;
    tail.position.set(0, 0.64, -1.04);
    root.add(tail);
  } else if (species === 'SNOW_WOLF') {
    const wolfMat = new THREE.MeshStandardMaterial({ color: 0xeef2f7, roughness: 0.86 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x64748b, roughness: 0.88 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 1.08), wolfMat);
    body.position.set(0, 0.68, 0);
    root.add(body);

    const ruff = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.48, 0.38), wolfMat);
    ruff.position.set(0, 0.72, 0.38);
    root.add(ruff);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.28, 0.46), wolfMat);
    head.position.set(0, 0.88, 0.72);
    root.add(head);

    const snout = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, 0.26), darkMat);
    snout.position.set(0, 0.82, 1.0);
    root.add(snout);

    for (const sx of [-1, 1]) {
      const ear = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 4), wolfMat);
      ear.position.set(sx * 0.1, 1.08, 0.62);
      root.add(ear);
    }

    const legGeo = new THREE.BoxGeometry(0.11, 0.58, 0.12);
    legGeo.translate(0, -0.29, 0);
    for (const [lx, lz] of [
      [-0.15, 0.38],
      [0.15, 0.38],
      [-0.15, -0.38],
      [0.15, -0.38],
    ]) {
      const leg = new THREE.Mesh(legGeo, wolfMat);
      leg.position.set(lx, 0.56, lz);
      root.add(leg);
      legs.push(leg);
    }

    tail = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.62, 6), wolfMat);
    tail.rotation.x = Math.PI * 0.68;
    tail.position.set(0, 0.64, -0.78);
    root.add(tail);
  } else {
    // MOUNTAIN_GOAT
    const goatMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.9 });
    const hornMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });

    const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.96), goatMat);
    body.position.set(0, 0.72, 0);
    root.add(body);

    const head = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.32, 0.38), goatMat);
    head.position.set(0, 1.04, 0.54);
    root.add(head);

    for (const sx of [-1, 1]) {
      const horn = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.44, 5), hornMat);
      horn.position.set(sx * 0.1, 1.3, 0.42);
      horn.rotation.x = -0.68;
      root.add(horn);
    }

    const legGeo = new THREE.BoxGeometry(0.11, 0.6, 0.12);
    legGeo.translate(0, -0.3, 0);
    for (const [lx, lz] of [
      [-0.16, 0.34],
      [0.16, 0.34],
      [-0.16, -0.34],
      [0.16, -0.34],
    ]) {
      const leg = new THREE.Mesh(legGeo, hornMat);
      leg.position.set(lx, 0.56, lz);
      root.add(leg);
      legs.push(leg);
    }

    tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.16, 0.18), goatMat);
    tail.position.set(0, 0.84, -0.52);
    root.add(tail);
  }

  return { root, legs, tail };
}

/** Generates a branching jagged 3D lightning bolt from storm clouds down onto a Himalayan ridge. */
function buildLightningBolt(
  strikeX: number,
  strikeY: number,
  strikeZ: number,
  topY: number,
  rng: () => number
): LightningBolt {
  const group = new THREE.Group();
  const coreMat = new THREE.MeshBasicMaterial({
    color: 0xe6f6ff,
    transparent: true,
    opacity: 1.0,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  const haloMat = new THREE.LineBasicMaterial({
    color: 0x7dd3fc,
    transparent: true,
    opacity: 0.9,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  const segments = 14;
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= segments; i++) {
    const t = i / segments;
    const y = topY + (strikeY - topY) * t;
    const jitter = Math.sin(t * Math.PI) * 95;
    const px = strikeX + (i === 0 || i === segments ? 0 : (rng() - 0.5) * jitter * 2);
    const pz = strikeZ + (i === 0 || i === segments ? 0 : (rng() - 0.5) * jitter * 1.4);
    pts.push(new THREE.Vector3(px, y, pz));
  }

  // Thick luminous bolt ribbon segments along main path so bolts read clearly even 3 km away
  const branchVerts: number[] = [];
  const up = new THREE.Vector3(0, 1, 0);
  const segDir = new THREE.Vector3();

  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i];
    const b = pts[i + 1];
    segDir.subVectors(b, a);
    const len = segDir.length();
    if (len < 1) continue;

    const r = Math.max(1.8, (1 - i / pts.length) * 6.2);
    const cylGeo = new THREE.CylinderGeometry(r * 0.72, r, len, 4, 1, true);
    const segMesh = new THREE.Mesh(cylGeo, coreMat);
    segMesh.position.lerpVectors(a, b, 0.5);
    segMesh.quaternion.setFromUnitVectors(up, segDir.clone().normalize());
    group.add(segMesh);

    branchVerts.push(a.x, a.y, a.z, b.x, b.y, b.z);

    // Side forks branching off main trunk
    if (i > 1 && i < pts.length - 2 && rng() < 0.55) {
      let fx = b.x;
      let fy = b.y;
      let fz = b.z;
      const forkDx = (rng() - 0.5) * 140;
      const forkDz = (rng() - 0.5) * 95;
      for (let f = 0; f < 4; f++) {
        const nx = fx + forkDx * (0.28 + rng() * 0.25);
        const ny = fy - (topY - strikeY) * (0.04 + rng() * 0.05);
        const nz = fz + forkDz * (0.28 + rng() * 0.25);
        branchVerts.push(fx, fy, fz, nx, ny, nz);
        fx = nx;
        fy = ny;
        fz = nz;
      }
    }
  }

  const lineGeo = new THREE.BufferGeometry();
  lineGeo.setAttribute('position', new THREE.Float32BufferAttribute(branchVerts, 3));
  const haloLines = new THREE.LineSegments(lineGeo, haloMat);
  group.add(haloLines);

  return {
    group,
    coreMat,
    haloMat,
    life: 0,
    maxLife: 0.36 + rng() * 0.22,
    flickerSeed: rng() * 20,
  };
}

/**
 * Builds the colossal Southern Himalayan Range (~3 km South of Ayodhya):
 * - Dedicated high-detail terrain mesh matching groundHeightAt(x, z) exactly
 *   (Dakshin Kailash 1.0 km + Maha-Himavan 2.3 km + 5 flanking snow peaks)
 * - 460+ snow-laden pine trees, 160 frosty shrubs, 140 snow-dusted granite boulders
 * - 48 animated Himalayan snow animals (Yaks, Snow Leopards, Snow Wolves, Mountain Goats)
 * - Swirling storm cloud deck, 2,200 instanced blizzard snowflakes, and jagged 3D lightning + thunder
 */
export function buildSouthHimalayaSystem(isLowSpec: boolean): SouthHimalayaSystem {
  const group = new THREE.Group();
  group.name = 'SouthernHimalayasSystem';
  const rng = makeRng(20261227);

  // ── 1. High-Detail Climbable Southern Himalayan Range Terrain Mesh ──────────
  const sizeX = RANGE_MAX_X - RANGE_MIN_X;
  const sizeZ = RANGE_MAX_Z - RANGE_MIN_Z;
  const centerX = (RANGE_MIN_X + RANGE_MAX_X) * 0.5;
  const centerZ = (RANGE_MIN_Z + RANGE_MAX_Z) * 0.5;
  const stepX = sizeX / RANGE_SEG_X;
  const stepZ = sizeZ / RANGE_SEG_Z;

  const tGeo = new THREE.PlaneGeometry(sizeX, sizeZ, RANGE_SEG_X, RANGE_SEG_Z);
  tGeo.rotateX(-Math.PI / 2);

  const pos = tGeo.attributes.position as THREE.BufferAttribute;
  const norm = tGeo.attributes.normal as THREE.BufferAttribute;
  const uv = tGeo.attributes.uv as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const baked = new Float32Array(pos.count * 2);

  const cMeadow = new THREE.Color(0x5d8d4a);
  const cTundra = new THREE.Color(0x7c8b8f);
  const cSlate = new THREE.Color(0x4a5568);
  const cIce = new THREE.Color(0xcce7ff);
  const cSnow = new THREE.Color(0xf4f9ff);
  const cPeakGlow = new THREE.Color(0xeef6ff);
  const cTmp = new THREE.Color();
  const nTmp = new THREE.Vector3();

  for (let i = 0; i < pos.count; i++) {
    const wx = centerX + pos.getX(i);
    const wz = centerZ + pos.getZ(i);
    const wy = groundHeightAt(wx, wz);
    pos.setY(i, wy);
    uv.setXY(i, wx / 180, wz / 180);

    const hL = groundHeightAt(wx - stepX, wz);
    const hR = groundHeightAt(wx + stepX, wz);
    const hD = groundHeightAt(wx, wz - stepZ);
    const hU = groundHeightAt(wx, wz + stepZ);
    nTmp.set((hL - hR) / (2 * stepX), 1.0, (hD - hU) / (2 * stepZ)).normalize();
    norm.setXYZ(i, nTmp.x, nTmp.y, nTmp.z);

    // Rich elevation + slope-based snow/granite/glacier coloring
    const snowElev = smoothstep(24, 155, wy);
    const highGlacier = smoothstep(680, 1450, wy);
    const cliffRock = 1 - smoothstep(0.46, 0.78, nTmp.y);
    const strataMod = 0.5 + 0.5 * Math.sin(wy * 0.055 + wx * 0.009);

    cTmp.copy(cMeadow).lerp(cTundra, smoothstep(8, 52, wy));
    cTmp.lerp(cSnow, snowElev * (1 - cliffRock * 0.45));
    cTmp.lerp(cSlate, cliffRock * smoothstep(25, 110, wy) * (0.55 + strataMod * 0.25));
    cTmp.lerp(cIce, highGlacier * (0.28 + 0.18 * strataMod));
    if (wy > 1650) {
      cTmp.lerp(cPeakGlow, smoothstep(1650, 2260, wy) * 0.55);
    }

    colors[i * 3] = cTmp.r;
    colors[i * 3 + 1] = cTmp.g;
    colors[i * 3 + 2] = cTmp.b;

    baked[i * 2] = 0.94;
    baked[i * 2 + 1] = 0.8 + 0.2 * nTmp.y;
  }

  tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  tGeo.setAttribute('aBakedLight', new THREE.BufferAttribute(baked, 2));
  appendTerrainEdgeSkirts(tGeo, RANGE_SEG_X, RANGE_SEG_Z, 28);
  tGeo.computeBoundingBox();
  tGeo.computeBoundingSphere();

  const bumpTex = createSnowRockBumpTexture();
  const terrainMat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    bumpMap: bumpTex,
    bumpScale: 1.6,
    roughness: 0.78,
    metalness: 0.06,
  });

  const terrainMesh = new THREE.Mesh(tGeo, terrainMat);
  terrainMesh.name = 'SouthernHimalayasTerrainMesh';
  terrainMesh.position.set(centerX, 0, centerZ);
  terrainMesh.receiveShadow = true;
  terrainMesh.castShadow = false;
  terrainMesh.frustumCulled = false; // Always visible from 3 km away in Ayodhya
  group.add(terrainMesh);

  // ── 2. Subtle Summit Golden-Crystal Shrine Beacons on the 2 Main Peaks ──────
  for (const pk of SOUTH_HIMALAYA_PEAKS) {
    if (!pk.isMain) continue;
    const py = groundHeightAt(pk.x, pk.z);
    const beacon = new THREE.Group();
    beacon.position.set(pk.x, py, pk.z);

    // Sacred stone plinth + waving saffron flag so climbers spot the 1 km & 2.3 km summits
    const plinth = new THREE.Mesh(
      new THREE.CylinderGeometry(4.2, 6.2, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.72 })
    );
    plinth.position.y = 0.8; // buried -0.8m into summit
    beacon.add(plinth);

    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.28, 0.42, 26, 6),
      new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.65, roughness: 0.28 })
    );
    pole.position.y = 14;
    beacon.add(pole);

    const flag = new THREE.Mesh(
      new THREE.PlaneGeometry(14, 7.5),
      new THREE.MeshStandardMaterial({
        color: pk.height > 1500 ? 0xf97316 : 0x38bdf8,
        emissive: pk.height > 1500 ? 0xea580c : 0x0284c7,
        emissiveIntensity: 0.55,
        side: THREE.DoubleSide,
      })
    );
    flag.position.set(7.2, 23, 0);
    beacon.add(flag);

    const orb = new THREE.Mesh(
      new THREE.OctahedronGeometry(3.2, 1),
      new THREE.MeshBasicMaterial({ color: pk.height > 1500 ? 0xfef08a : 0xbae6fd })
    );
    orb.position.y = 28.5;
    beacon.add(orb);

    group.add(beacon);
  }

  // ── 3. Realistic 3D PBR Snow-Dusted Himalayan Conifer Forests (2 draw calls!) ─
  const treeCount = isLowSpec ? 240 : 460;
  const pbr = getProceduralPbrBank(isLowSpec ? 2 : 4);
  const bot = getBotanicalFoliageTextures();
  const barkPack = pbr.packs.WOOD_BARK;
  const snowPine = buildRealisticPineConiferGeos(808);
  // Scale up to majestic Himalayan conifer height while keeping deep root anchor
  snowPine.trunkGeo.scale(1.55, 1.55, 1.55);
  snowPine.crownGeo.scale(1.55, 1.55, 1.55);

  const trunkMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0x5c422f,
      normalMap: barkPack.normalMap,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: barkPack.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.36,
    }),
    { mode: 'TRUNK', baseY: 0, heightSpan: 15.2, swayAmp: 0.24, speed: 1.7 }
  );
  const pineBoughSnowMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0xdff1ea, // frosty snow-dusted alpine spruce tint
      map: bot.pineBoughMap,
      normalMap: bot.pineBoughNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: bot.roughnessMap,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.54,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    }),
    { mode: 'CANOPY', baseY: 3.0, heightSpan: 14.5, swayAmp: 0.48, flutterAmp: 0.13, speed: 1.95 }
  );

  const treeTransforms: Array<{ x: number; y: number; z: number; s: number; ry: number }> = [];
  let attempts = 0;
  while (treeTransforms.length < treeCount && attempts < treeCount * 10) {
    attempts++;
    const x = RANGE_MIN_X + 160 + rng() * (sizeX - 320);
    const z = RANGE_MIN_Z + 60 + rng() * (sizeZ - 260);
    const y = groundHeightAt(x, z);
    if (y < 14 || y > 720) continue; // alpine tree line below permanent high glacier
    const slopeCheck = Math.max(
      Math.abs(groundHeightAt(x + 4, z) - y),
      Math.abs(groundHeightAt(x, z + 4) - y)
    );
    if (slopeCheck > 5.2) continue;
    treeTransforms.push({ x, y, z, s: 0.9 + rng() * 1.15, ry: rng() * Math.PI * 2 });
  }

  const instTrunks = new THREE.InstancedMesh(snowPine.trunkGeo, trunkMat, treeTransforms.length);
  const instCrowns = new THREE.InstancedMesh(snowPine.crownGeo, pineBoughSnowMat, treeTransforms.length);

  const dummy = new THREE.Object3D();
  const frostTint = new THREE.Color();
  for (let i = 0; i < treeTransforms.length; i++) {
    const tr = treeTransforms[i];
    dummy.position.set(tr.x, tr.y - 0.3, tr.z);
    dummy.rotation.set(0, tr.ry, 0);
    dummy.scale.setScalar(tr.s);
    dummy.updateMatrix();
    instTrunks.setMatrixAt(i, dummy.matrix);
    instCrowns.setMatrixAt(i, dummy.matrix);
    const snowAmt = Math.min(1, Math.max(0, (tr.y - 120) / 380));
    frostTint.setRGB(
      0.72 + snowAmt * 0.28,
      0.86 + snowAmt * 0.14,
      0.78 + snowAmt * 0.22
    );
    instCrowns.setColorAt(i, frostTint);
  }
  instTrunks.instanceMatrix.needsUpdate = true;
  instCrowns.instanceMatrix.needsUpdate = true;
  if (instCrowns.instanceColor) instCrowns.instanceColor.needsUpdate = true;
  instTrunks.frustumCulled = false;
  instCrowns.frustumCulled = false;
  instTrunks.computeBoundingSphere();
  instCrowns.computeBoundingSphere();
  group.add(instTrunks, instCrowns);

  // ── 4. Frosty Botanical Shrubs (160) & Snow-Dusted Granite Boulders (140) ─
  const shrubCount = isLowSpec ? 80 : 160;
  const shrubGeo = buildBotanicalShrubGeo();
  shrubGeo.scale(1.6, 1.35, 1.6);
  const shrubMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0xdff0e8,
      map: bot.broadleafMap,
      normalMap: bot.broadleafNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: bot.roughnessMap,
      roughness: 0.82,
      metalness: 0.0,
      envMapIntensity: 0.48,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    }),
    { mode: 'GRASS', baseY: 0, heightSpan: 1.8, swayAmp: 0.28, flutterAmp: 0.075, speed: 2.3 }
  );
  const instShrubs = new THREE.InstancedMesh(shrubGeo, shrubMat, shrubCount);
  let placed = 0;
  attempts = 0;
  while (placed < shrubCount && attempts < shrubCount * 10) {
    attempts++;
    const x = RANGE_MIN_X + 180 + rng() * (sizeX - 360);
    const z = RANGE_MIN_Z + 80 + rng() * (sizeZ - 320);
    const y = groundHeightAt(x, z);
    if (y < 10 || y > 920) continue;
    dummy.position.set(x, y - 0.15, z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(0.9 + rng() * 1.1, 0.72 + rng() * 0.55, 0.9 + rng() * 1.1);
    dummy.updateMatrix();
    instShrubs.setMatrixAt(placed++, dummy.matrix);
  }
  instShrubs.count = placed;
  instShrubs.instanceMatrix.needsUpdate = true;
  instShrubs.frustumCulled = false;
  instShrubs.computeBoundingSphere();
  group.add(instShrubs);

  const rockCount = isLowSpec ? 70 : 140;
  const rockGeo = new THREE.DodecahedronGeometry(3.2, 0);
  rockGeo.translate(0, 0.9, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0x8b98a8, roughness: 0.88 });
  const instRocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  placed = 0;
  attempts = 0;
  while (placed < rockCount && attempts < rockCount * 10) {
    attempts++;
    const x = RANGE_MIN_X + 180 + rng() * (sizeX - 360);
    const z = RANGE_MIN_Z + 80 + rng() * (sizeZ - 320);
    const y = groundHeightAt(x, z);
    if (y < 16 || y > 1800) continue;
    dummy.position.set(x, y - 0.65, z);
    dummy.rotation.set(rng() * 0.5, rng() * Math.PI * 2, rng() * 0.5);
    dummy.scale.set(0.8 + rng() * 1.8, 0.55 + rng() * 1.1, 0.8 + rng() * 1.8);
    dummy.updateMatrix();
    instRocks.setMatrixAt(placed++, dummy.matrix);
  }
  instRocks.count = placed;
  instRocks.instanceMatrix.needsUpdate = true;
  instRocks.frustumCulled = false;
  group.add(instRocks);

  // ── 5. Animated Himalayan Snow Animals (48 grounded wildlife agents) ────────
  const animals: SnowAnimalAgent[] = [];
  const speciesList: SnowAnimalSpecies[] = ['YAK', 'SNOW_LEOPARD', 'SNOW_WOLF', 'MOUNTAIN_GOAT'];
  const animalCount = isLowSpec ? 28 : 48;
  attempts = 0;
  while (animals.length < animalCount && attempts < 600) {
    attempts++;
    const x = -1480 + rng() * 3060;
    const z = 2320 + rng() * 1380;
    const y = groundHeightAt(x, z);
    if (y < 16 || y > 620) continue;

    const species = speciesList[animals.length % speciesList.length];
    const rig = createSnowAnimalRig(species);
    const scale =
      species === 'YAK'
        ? 1.15 + rng() * 0.35
        : species === 'SNOW_LEOPARD'
        ? 1.0 + rng() * 0.28
        : 0.95 + rng() * 0.26;
    rig.root.scale.setScalar(scale);
    rig.root.position.set(x, y, z);
    const yaw = rng() * Math.PI * 2;
    rig.root.rotation.y = yaw;
    group.add(rig.root);

    animals.push({
      species,
      root: rig.root,
      legs: rig.legs,
      tail: rig.tail,
      x,
      z,
      yaw,
      homeX: x,
      homeZ: z,
      targetX: x + (rng() - 0.5) * 90,
      targetZ: z + (rng() - 0.5) * 90,
      speed: species === 'YAK' ? 2.1 : species === 'SNOW_LEOPARD' ? 4.4 : 3.4,
      waitTimer: rng() * 3.0,
      phase: rng() * Math.PI * 2,
      scale,
    });
  }

  // ── 6. High-Altitude Storm Cloud Deck over the Southern Peaks ───────────────
  const cloudGroup = new THREE.Group();
  cloudGroup.name = 'SouthHimalayaStormClouds';
  const cloudMat = new THREE.MeshBasicMaterial({
    color: 0x3f4c5e,
    transparent: true,
    opacity: 0.42,
    depthWrite: false,
  });
  const cloudCount = isLowSpec ? 14 : 26;
  const mainPeaks = SOUTH_HIMALAYA_PEAKS.filter((p) => p.isMain);
  for (let i = 0; i < cloudCount; i++) {
    const pk = mainPeaks[i % mainPeaks.length];
    const ang = rng() * Math.PI * 2;
    const rad = 120 + rng() * (pk.rx * 0.56);
    const cx = pk.x + Math.cos(ang) * rad;
    const cz = pk.z + Math.sin(ang) * rad * 0.85;
    // Hug the upper mountain crowns closely instead of floating isolated far away
    const cy = Math.min(pk.height + 160, pk.height * (0.72 + rng() * 0.34));
    const puff = new THREE.Mesh(
      new THREE.IcosahedronGeometry(120 + rng() * 170, 1),
      cloudMat
    );
    puff.scale.set(1.85, 0.3, 1.3);
    puff.position.set(cx, cy, cz);
    puff.rotation.y = rng() * Math.PI * 2;
    cloudGroup.add(puff);
  }
  group.add(cloudGroup);

  // ── 7. Swirling Blizzard Snowfall Particles (tightly wrapped around camera & slopes) ─
  const snowCount = isLowSpec ? 1100 : 2800;
  const snowPositions = new Float32Array(snowCount * 3);
  const snowSeeds = new Float32Array(snowCount * 3);
  const BOX_W = 112;
  const BOX_H = 70;
  for (let i = 0; i < snowCount; i++) {
    snowPositions[i * 3] = (rng() - 0.5) * BOX_W;
    snowPositions[i * 3 + 1] = (rng() - 0.5) * BOX_H;
    snowPositions[i * 3 + 2] = (rng() - 0.5) * BOX_W;
    snowSeeds[i * 3] = 0.65 + rng() * 1.1; // fall speed mult
    snowSeeds[i * 3 + 1] = rng() * Math.PI * 2; // swirl phase
    snowSeeds[i * 3 + 2] = (rng() - 0.5) * 16; // wind drift offset
  }
  const snowGeo = new THREE.BufferGeometry();
  snowGeo.setAttribute('position', new THREE.BufferAttribute(snowPositions, 3));
  const snowMat = new THREE.PointsMaterial({
    map: createSnowflakeTexture(),
    color: 0xffffff,
    size: 2.05,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    sizeAttenuation: true,
  });
  const snowPoints = new THREE.Points(snowGeo, snowMat);
  snowPoints.frustumCulled = false;
  snowPoints.visible = false;
  group.add(snowPoints);

  // ── 8. Periodic Jagged 3D Lightning Bolts & Booming Thunder ─────────────────
  const activeBolts: LightningBolt[] = [];
  let nextBoltTimer = 2.6;
  let flashIntensity = 0;
  const upVec = new THREE.Vector3(0, 1, 0);
  const slopeNormal = new THREE.Vector3();
  const slopeQuat = new THREE.Quaternion();
  const yawQuat = new THREE.Quaternion();

  return {
    group,
    terrainMesh,
    update(dt, elapsed, playerX, playerY, playerZ, camera, onThunderStrike) {
      const stormFactor = getSouthHimalayaStormFactor(playerX, playerZ);

      // Gentle storm cloud drift
      cloudGroup.rotation.y = Math.sin(elapsed * 0.025) * 0.02;
      cloudMat.opacity = 0.34 + stormFactor * 0.44;

      // Update swirling blizzard snowflakes tightly around camera/player when on or approaching snowy peaks
      const onSnowSlope = playerZ > 2120 && groundHeightAt(playerX, playerZ) > 12;
      if (stormFactor > 0.01 || onSnowSlope) {
        snowPoints.visible = true;
        snowMat.opacity = Math.min(0.95, Math.max(onSnowSlope ? 0.55 : 0, stormFactor * 1.15));
        const cx = camera.position.x;
        const cy = camera.position.y;
        const cz = camera.position.z;
        snowPoints.position.set(cx, cy, cz);

        const posArr = snowGeo.attributes.position.array as Float32Array;
        const fallBase = 24 + stormFactor * 20;
        const windX = 18 + Math.sin(elapsed * 0.7) * 14;
        const windZ = -14 + Math.cos(elapsed * 0.55) * 10;

        for (let i = 0; i < snowCount; i++) {
          const i3 = i * 3;
          const spd = snowSeeds[i3];
          const ph = snowSeeds[i3 + 1];
          let x = posArr[i3] + (windX + Math.sin(elapsed * 2.1 + ph) * 8) * dt * (0.65 + stormFactor * 0.65);
          let y = posArr[i3 + 1] - fallBase * spd * dt;
          let z = posArr[i3 + 2] + (windZ + Math.cos(elapsed * 1.8 + ph) * 6) * dt * (0.65 + stormFactor * 0.65);

          if (y < -BOX_H * 0.5) y += BOX_H;
          if (x > BOX_W * 0.5) x -= BOX_W;
          else if (x < -BOX_W * 0.5) x += BOX_W;
          if (z > BOX_W * 0.5) z -= BOX_W;
          else if (z < -BOX_W * 0.5) z += BOX_W;

          posArr[i3] = x;
          posArr[i3 + 1] = y;
          posArr[i3 + 2] = z;
        }
        snowGeo.attributes.position.needsUpdate = true;
      } else {
        snowPoints.visible = false;
      }

      // Update active jagged 3D lightning bolts
      flashIntensity = Math.max(0, flashIntensity - dt * 3.8);
      for (let i = activeBolts.length - 1; i >= 0; i--) {
        const b = activeBolts[i];
        b.life += dt;
        const remain = 1 - b.life / b.maxLife;
        if (remain <= 0) {
          group.remove(b.group);
          b.group.traverse((child) => {
            if ((child as THREE.Mesh).geometry) (child as THREE.Mesh).geometry.dispose();
          });
          b.coreMat.dispose();
          b.haloMat.dispose();
          activeBolts.splice(i, 1);
          continue;
        }
        const flicker = Math.abs(Math.sin(b.life * 48 + b.flickerSeed));
        b.coreMat.opacity = remain * (0.55 + flicker * 0.45);
        b.haloMat.opacity = remain * 0.85;
      }

      // Trigger thunder & lightning frequently inside the storm, and occasional distant bolts on approach
      const approaching = smoothstep(1450, 2250, playerZ);
      if (stormFactor > 0.04 || approaching > 0.25) {
        nextBoltTimer -= dt;
        if (nextBoltTimer <= 0) {
          nextBoltTimer =
            stormFactor > 0.5
              ? 1.9 + rng() * 3.4 // dramatic frequent lightning deep in storm
              : 4.5 + rng() * 5.2;

          // Strike either one of the 2 giant main peaks or near the player inside the storm
          const nearPlayer = stormFactor > 0.45 && rng() < 0.55;
          let sx: number;
          let sz: number;
          if (nearPlayer) {
            const ang = rng() * Math.PI * 2;
            const dist = 110 + rng() * 340;
            sx = playerX + Math.cos(ang) * dist;
            sz = Math.max(RANGE_MIN_Z + 120, Math.min(RANGE_MAX_Z - 120, playerZ + Math.sin(ang) * dist));
          } else {
            const pk = SOUTH_HIMALAYA_PEAKS[rng() < 0.6 ? 1 : 0];
            sx = pk.x + (rng() - 0.5) * 420;
            sz = pk.z + (rng() - 0.5) * 380;
          }
          const sy = groundHeightAt(sx, sz);
          const bolt = buildLightningBolt(sx, sy, sz, Math.max(sy + 520, 1450 + rng() * 980), rng);
          group.add(bolt.group);
          activeBolts.push(bolt);

          const distToPlayer = Math.hypot(playerX - sx, playerZ - sz);
          const loudVol = Math.max(0.18, Math.min(1.0, 1.0 - distToPlayer / 2400)) * (0.45 + stormFactor * 0.55);
          flashIntensity = Math.max(flashIntensity, 0.4 + loudVol * 0.6);
          onThunderStrike(loudVol, flashIntensity);
        }
      }

      // Animate snow wildlife when hero is reasonably close (saves CPU in Ayodhya)
      if (playerZ > 1550 || approaching > 0.1) {
        for (let i = 0; i < animals.length; i++) {
          const a = animals[i];
          const dSq = (a.x - playerX) * (a.x - playerX) + (a.z - playerZ) * (a.z - playerZ);
          if (dSq > 1400 * 1400) continue;

          if (a.waitTimer > 0) {
            a.waitTimer -= dt;
            for (const leg of a.legs) leg.rotation.x *= 0.85;
          } else {
            const dx = a.targetX - a.x;
            const dz = a.targetZ - a.z;
            const dist = Math.hypot(dx, dz);
            if (dist < 4) {
              a.waitTimer = 1.6 + rng() * 3.2;
              a.targetX = a.homeX + (rng() - 0.5) * 140;
              a.targetZ = Math.max(2260, Math.min(3920, a.homeZ + (rng() - 0.5) * 140));
            } else {
              const targetYaw = Math.atan2(dx, dz);
              let dyaw = targetYaw - a.yaw;
              while (dyaw > Math.PI) dyaw -= Math.PI * 2;
              while (dyaw < -Math.PI) dyaw += Math.PI * 2;
              a.yaw += dyaw * Math.min(1, dt * 2.5);

              const nx = a.x + Math.sin(a.yaw) * a.speed * dt;
              const nz = a.z + Math.cos(a.yaw) * a.speed * dt;
              const ny = groundHeightAt(nx, nz);
              // Keep snow animals comfortably below vertical sheer cliffs
              if (ny >= 10 && ny <= 720) {
                a.x = nx;
                a.z = nz;
              } else {
                a.targetX = a.homeX;
                a.targetZ = a.homeZ;
              }

              const stride = Math.sin(elapsed * (a.species === 'YAK' ? 4.2 : 7.5) + a.phase) * 0.42;
              for (let li = 0; li < a.legs.length; li++) {
                a.legs[li].rotation.x = li % 2 === 0 ? stride : -stride;
              }
            }
          }

          if (a.tail) {
            a.tail.rotation.y = Math.sin(elapsed * 2.4 + a.phase) * 0.25;
          }

          // Strict single-source-of-truth grounding & terrain normal tilt
          const y = groundHeightAt(a.x, a.z);
          const eps = 1.8;
          const hL = groundHeightAt(a.x - eps, a.z);
          const hR = groundHeightAt(a.x + eps, a.z);
          const hD = groundHeightAt(a.x, a.z - eps);
          const hU = groundHeightAt(a.x, a.z + eps);
          slopeNormal.set((hL - hR) / (2 * eps), 1.0, (hD - hU) / (2 * eps)).normalize();
          slopeQuat.setFromUnitVectors(upVec, slopeNormal);
          yawQuat.setFromAxisAngle(upVec, a.yaw);
          a.root.position.set(a.x, y, a.z);
          a.root.quaternion.copy(slopeQuat).multiply(yawQuat);
        }
      }

      void playerY;
      return { stormFactor, lightningFlash: flashIntensity };
    },
  };
}
