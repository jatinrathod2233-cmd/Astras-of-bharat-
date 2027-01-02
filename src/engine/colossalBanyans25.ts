import * as THREE from 'three';
import {
  type CircleCollider,
  groundHeightAt,
  RIVER_SURFACE_Y,
  riverCenterX,
  riverHalfWidth,
} from './worldData';
import type { ProceduralTextures } from './textures';

export interface ColossalBanyanSpec {
  id: string;
  label: string;
  x: number;
  z: number;
  /** ~3x the scale of existing GIANT_BANYAN_TREES (avg ~1.36 * 3 = 4.08) */
  scale: number;
  seed: number;
}

/**
 * 25 colossal Maha-Vat (3× giant Banyan) trees spread across all scenic open
 * valleys and plains of the map — strictly clear of Ayodhya palace/bazaar,
 * the 2.5 km highway, Sarayu River, Viradha's Rishi Village arena, Demon core,
 * and existing 20 smaller Banyans.
 *
 * Existing Banyans: avg scale ~1.36 → ~28 m tall, ~40 m canopy diameter.
 * These 25 Maha-Vats: avg scale ~4.08 → ~84 m tall, ~120 m canopy diameter (3×!).
 */
export const COLOSSAL_BANYAN_SPECS: ColossalBanyanSpec[] = [
  // Western Plains & Outer Ayodhya Meadows
  { id: 'MAHAVAT_01', label: 'West Horizon Maha-Vat', x: -420, z: -180, scale: 4.18, seed: 3101 },
  { id: 'MAHAVAT_02', label: 'Sunset Meadow Maha-Vat', x: -340, z: 165, scale: 3.96, seed: 3102 },
  { id: 'MAHAVAT_03', label: 'North-West Grove Maha-Vat', x: -245, z: -250, scale: 4.08, seed: 3103 },
  { id: 'MAHAVAT_04', label: 'South-West Plains Maha-Vat', x: -265, z: 365, scale: 4.24, seed: 3104 },
  { id: 'MAHAVAT_05', label: 'Deep South Meadow Maha-Vat', x: -380, z: 640, scale: 4.12, seed: 3105 },

  // East of Sarayu — Kosala Meadows & Highway Flanks (well clear of z = [-42..42] road)
  { id: 'MAHAVAT_06', label: 'Kosala Dawn Maha-Vat', x: 350, z: -240, scale: 4.05, seed: 3106 },
  { id: 'MAHAVAT_07', label: 'Sarayu Ridge Maha-Vat', x: 390, z: 255, scale: 4.16, seed: 3107 },
  { id: 'MAHAVAT_08', label: 'North Highway Maha-Vat', x: 645, z: -255, scale: 4.22, seed: 3108 },
  { id: 'MAHAVAT_09', label: 'South Highway Maha-Vat', x: 615, z: 310, scale: 3.95, seed: 3109 },
  { id: 'MAHAVAT_10', label: 'Central North Maha-Vat', x: 965, z: -265, scale: 4.30, seed: 3110 },
  { id: 'MAHAVAT_11', label: 'Central South Maha-Vat', x: 950, z: 280, scale: 4.02, seed: 3111 },
  { id: 'MAHAVAT_12', label: 'Eastern Meadow Maha-Vat', x: 1295, z: -260, scale: 4.14, seed: 3112 },
  { id: 'MAHAVAT_13', label: 'River Bend Plains Maha-Vat', x: 1320, z: 325, scale: 4.00, seed: 3113 },
  { id: 'MAHAVAT_14', label: 'Frontier North Maha-Vat', x: 1640, z: -265, scale: 4.26, seed: 3114 },
  { id: 'MAHAVAT_15', label: 'Frontier South Maha-Vat', x: 1665, z: 270, scale: 3.98, seed: 3115 },
  { id: 'MAHAVAT_16', label: 'Approach North Maha-Vat', x: 1965, z: -280, scale: 4.15, seed: 3116 },
  { id: 'MAHAVAT_17', label: 'Approach South Maha-Vat', x: 1995, z: 325, scale: 4.08, seed: 3117 },

  // Far South Open Valley & Tapovan Outskirts (clear of Viradha at 1650,1150)
  { id: 'MAHAVAT_18', label: 'South Valley West Maha-Vat', x: 460, z: 760, scale: 4.20, seed: 3118 },
  { id: 'MAHAVAT_19', label: 'South Valley Mid Maha-Vat', x: 980, z: 780, scale: 4.12, seed: 3119 },
  { id: 'MAHAVAT_20', label: 'Tapovan West Maha-Vat', x: 1220, z: 1120, scale: 4.28, seed: 3120 },
  { id: 'MAHAVAT_21', label: 'Tapovan South Maha-Vat', x: 1640, z: 1580, scale: 4.18, seed: 3121 },
  { id: 'MAHAVAT_22', label: 'Tapovan East Maha-Vat', x: 2090, z: 1160, scale: 4.06, seed: 3122 },

  // Far Eastern Sanctuary Outskirts (well outside Demon core at 2500,0)
  { id: 'MAHAVAT_23', label: 'East North Sanctuary Maha-Vat', x: 2780, z: -420, scale: 4.25, seed: 3123 },
  { id: 'MAHAVAT_24', label: 'East South Sanctuary Maha-Vat', x: 2820, z: 460, scale: 4.14, seed: 3124 },
  { id: 'MAHAVAT_25', label: 'Far East Dawn Maha-Vat', x: 2980, z: 240, scale: 4.32, seed: 3125 },
];

export interface ColossalBanyans25System {
  group: THREE.Group;
  circleColliders: CircleCollider[];
  treeCount: number;
  dispose: () => void;
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (Math.imul(1664525, s) + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

/**
 * Ensures any white-background export is cleanly converted to alpha=0 while
 * preserving native alpha transparency on RGBA ficus branch cutouts.
 * Also softly removes any bright edge spill so leaves have zero white halos.
 */
function prepareBranchCutoutTexture(
  rawTex: THREE.Texture,
  maxDim: number,
  maxAniso: number
): THREE.Texture {
  const img = rawTex.image as HTMLImageElement | undefined;
  let finalTex: THREE.Texture = rawTex;

  if (img && img.width > 0 && img.height > 0) {
    // Fast 4-corner probe on a tiny 16x16 canvas to avoid blocking the main thread
    // when uploaded RGBA branch PNGs already have native transparent backgrounds.
    let needsWhiteKey = false;
    const probeCanvas = document.createElement('canvas');
    probeCanvas.width = 16;
    probeCanvas.height = 16;
    const probeCtx = probeCanvas.getContext('2d');
    if (probeCtx) {
      probeCtx.drawImage(img, 0, 0, 16, 16);
      const pd = probeCtx.getImageData(0, 0, 16, 16).data;
      const pCorners = [0, 15 * 4, 15 * 16 * 4, (15 * 16 + 15) * 4];
      let opaqueWhite = 0;
      for (const off of pCorners) {
        if (pd[off + 3] > 200 && pd[off] > 235 && pd[off + 1] > 235 && pd[off + 2] > 235) {
          opaqueWhite++;
        }
      }
      needsWhiteKey = opaqueWhite >= 3;
    }

    if (needsWhiteKey || Math.max(img.width, img.height) > maxDim) {
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const cw = Math.max(128, Math.round(img.width * scale));
      const ch = Math.max(128, Math.round(img.height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = cw;
      canvas.height = ch;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(img, 0, 0, cw, ch);

        if (needsWhiteKey) {
          const imageData = ctx.getImageData(0, 0, cw, ch);
          const data = imageData.data;
          // Key out white background smoothly with anti-aliased edge
          for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            const maxC = Math.max(r, g, b);
            const minC = Math.min(r, g, b);
            const sat = maxC > 0 ? (maxC - minC) / maxC : 0;
            if (minC > 224 && sat < 0.14) {
              const fade = Math.max(0, Math.min(1, (246 - minC) / 22));
              data[i + 3] = Math.round(data[i + 3] * fade * fade);
            } else if (minC > 195 && sat < 0.22 && g <= r + 14) {
              data[i] = Math.round(r * 0.72);
              data[i + 1] = Math.round(g * 0.78);
              data[i + 2] = Math.round(b * 0.68);
            }
          }
          ctx.putImageData(imageData, 0, 0);
        }

        rawTex.dispose();
        finalTex = new THREE.CanvasTexture(canvas);
      }
    }
  }

  finalTex.colorSpace = THREE.SRGBColorSpace;
  finalTex.wrapS = THREE.ClampToEdgeWrapping;
  finalTex.wrapT = THREE.ClampToEdgeWrapping;
  finalTex.generateMipmaps = true;
  finalTex.minFilter = THREE.LinearMipmapLinearFilter;
  finalTex.magFilter = THREE.LinearFilter;
  finalTex.anisotropy = maxAniso;
  finalTex.needsUpdate = true;
  return finalTex;
}

/**
 * Prepares uploaded 4K bark normal/roughness/metalness textures with mobile-safe
 * downscaling and proper linear color space.
 */
function prepareBarkPbrTexture(
  rawTex: THREE.Texture,
  maxDim: number,
  maxAniso: number
): THREE.Texture {
  const img = rawTex.image as HTMLImageElement | undefined;
  let finalTex: THREE.Texture = rawTex;

  if (img && img.width > 0 && img.height > 0 && Math.max(img.width, img.height) > maxDim) {
    const scale = maxDim / Math.max(img.width, img.height);
    const cw = Math.max(256, Math.round(img.width * scale));
    const ch = Math.max(256, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, cw, ch);
      rawTex.dispose();
      finalTex = new THREE.CanvasTexture(canvas);
    }
  }

  finalTex.colorSpace = THREE.NoColorSpace;
  finalTex.wrapS = THREE.RepeatWrapping;
  finalTex.wrapT = THREE.RepeatWrapping;
  finalTex.repeat.set(3, 5);
  finalTex.generateMipmaps = true;
  finalTex.minFilter = THREE.LinearMipmapLinearFilter;
  finalTex.magFilter = THREE.LinearFilter;
  finalTex.anisotropy = maxAniso;
  finalTex.needsUpdate = true;
  return finalTex;
}

/** Creates a deeply fluted ancient Banyan trunk normalized to unit height = 1. */
function createFlutedColossalTrunkGeo(seed: number): THREE.BufferGeometry {
  const segR = 20;
  const segH = 12;
  const geo = new THREE.CylinderGeometry(0.68, 1.0, 1.0, segR, segH, false);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i); // -0.5 .. +0.5
    const z = pos.getZ(i);
    const r = Math.hypot(x, z);
    if (r < 0.001) continue;
    const t = y + 0.5; // 0 bottom .. 1 top
    const ang = Math.atan2(z, x);
    const flute =
      1.0 +
      0.16 * Math.sin(ang * 7 + seed * 0.7) * (1.0 - t * 0.45) +
      0.08 * Math.cos(ang * 11 - t * 3.0 + seed * 1.1);
    const baseFlare = 1.0 + Math.pow(Math.max(0, 1.0 - t * 2.1), 2.2) * 0.52;
    const crownFlare = 1.0 + Math.pow(Math.max(0, (t - 0.65) * 2.8), 2.0) * 0.24;
    const mult = flute * baseFlare * crownFlare;
    pos.setX(i, x * mult);
    pos.setZ(i, z * mult);
  }
  geo.translate(0, 0.5, 0);
  geo.computeVertexNormals();
  return geo;
}

/**
 * Gently arched organic card geometry for photorealistic ficus branch cutouts
 * so foliage canopies look lush and volumetric from every angle (underneath, side, aerial).
 */
function createArchedBranchCardGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(1.0, 0.75, 4, 3);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i); // -0.5..0.5
    const y = pos.getY(i); // -0.375..0.375
    // Gentle umbrella droop toward outer edge + slight cup curve
    const droopZ = -0.14 * (x * x * 4.0) - 0.09 * (y * y * 5.0);
    pos.setZ(i, droopZ);
  }
  geo.computeVertexNormals();
  return geo;
}

function getSafeLandY(x: number, z: number): number {
  const h = groundHeightAt(x, z);
  const rc = riverCenterX(z);
  const rw = riverHalfWidth(z);
  if (Math.abs(x - rc) < rw + 14 && h < RIVER_SURFACE_Y) {
    return RIVER_SURFACE_Y + 0.1;
  }
  return h;
}

export function buildColossalBanyans25System(
  textures: ProceduralTextures,
  isMobile: boolean,
  isSoftwareGl: boolean,
  maxAnisotropy: number
): ColossalBanyans25System {
  const group = new THREE.Group();
  group.name = 'ColossalMahaVatBanyans25';
  const circleColliders: CircleCollider[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];
  let disposed = false;

  // Shared bark material upgraded asynchronously with user's uploaded 4K normal/roughness maps
  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    color: 0xbcae98,
    roughness: 0.90,
    metalness: 0.02,
    envMapIntensity: 0.24,
  });
  disposableMats.push(barkMat);

  // Shared aerial prop-root material (slightly warmer mossy-grey tone)
  const rootMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    color: 0x9b8c76,
    roughness: 0.92,
    metalness: 0.02,
    envMapIntensity: 0.22,
  });
  disposableMats.push(rootMat);

  // 3 double-sided foliage materials: start immediately with bundled lush leaf map
  // so all 25 Banyans have full canopies on frame 1, then upgrade seamlessly to alpha-tested PNG cutouts.
  const leafMats: THREE.MeshStandardMaterial[] = [0, 1, 2].map((idx) => {
    const mat = new THREE.MeshStandardMaterial({
      map: textures.banyanLeaf,
      color: idx === 0 ? 0xffffff : idx === 1 ? 0xf2faea : 0xeaf6df,
      alphaTest: 0.0,
      side: THREE.DoubleSide,
      roughness: 0.80,
      metalness: 0.0,
      envMapIntensity: 0.22,
    });
    disposableMats.push(mat);
    return mat;
  });

  // Shared unit geometries (instanced across all 25 colossal trees for crisp FPS!)
  const trunkGeo = createFlutedColossalTrunkGeo(17);
  const buttressGeo = new THREE.CylinderGeometry(0.45, 1.15, 1.0, 9);
  buttressGeo.translate(0, 0.5, 0);
  const propRootGeo = new THREE.CylinderGeometry(0.75, 1.15, 1.0, 7);
  propRootGeo.translate(0, 0.5, 0);
  const tendrilGeo = new THREE.CylinderGeometry(0.05, 0.02, 1.0, 4);
  tendrilGeo.translate(0, -0.5, 0);
  const cardGeo = createArchedBranchCardGeo();
  disposableGeos.push(trunkGeo, buttressGeo, propRootGeo, tendrilGeo, cardGeo);

  // Instance transform buckets
  const trunkMatrices: THREE.Matrix4[] = [];
  const buttressMatrices: THREE.Matrix4[] = [];
  const propRootMatrices: THREE.Matrix4[] = [];
  const tendrilMatrices: THREE.Matrix4[] = [];
  const cardBuckets: Array<Array<{ mat: THREE.Matrix4; color: THREE.Color }>> = [[], [], []];

  const dummy = new THREE.Object3D();
  const cTmp = new THREE.Color();

  // Quality scaling keeps FPS locked high on phones while staying massive & lush
  const boughsPerTree = isMobile ? 6 : 8;
  const propsPerBough = isMobile ? 1 : 2;
  const tendrilsPerBough = isMobile ? 2 : 3;
  const cardsPerBough = isMobile ? 6 : 10;
  const crownCardsPerTree = isMobile ? 12 : 24;

  for (let ti = 0; ti < COLOSSAL_BANYAN_SPECS.length; ti++) {
    const spec = COLOSSAL_BANYAN_SPECS[ti];
    const rng = makeRng(spec.seed);
    const s = spec.scale; // ~4.08 (3× the old ~1.36 banyans!)
    const baseY = getSafeLandY(spec.x, spec.z);

    // 1. Colossal fluted central trunk (~38 m tall, ~11 m base radius)
    const trunkH = 9.4 * s;
    const trunkR = 2.85 * s;
    dummy.position.set(spec.x, baseY - 1.4, spec.z);
    dummy.rotation.set(0, rng() * Math.PI * 2, 0);
    dummy.scale.set(trunkR, trunkH + 1.4, trunkR);
    dummy.updateMatrix();
    trunkMatrices.push(dummy.matrix.clone());

    circleColliders.push({
      x: spec.x,
      z: spec.z,
      radius: trunkR * 0.96,
      height: trunkH,
      baseY: baseY - 0.5,
    });

    // 2. Sculpted buttress root ribs gripping the earth around the trunk
    const buttressCount = 7;
    for (let bi = 0; bi < buttressCount; bi++) {
      const ang = (bi / buttressCount) * Math.PI * 2 + (rng() - 0.5) * 0.25;
      const dist = 2.4 * s;
      const bx = spec.x + Math.cos(ang) * dist;
      const bz = spec.z + Math.sin(ang) * dist;
      const by = getSafeLandY(bx, bz);
      dummy.position.set(bx, by - 1.2, bz);
      dummy.rotation.set(-Math.sin(ang) * 0.44, 0, Math.cos(ang) * 0.44);
      dummy.scale.set(0.95 * s, 6.2 * s, 0.95 * s);
      dummy.updateMatrix();
      buttressMatrices.push(dummy.matrix.clone());
    }

    // 3. Sweeping primary boughs + forked limbs + grounded aerial prop roots + lush branch cards
    const treeGroup = new THREE.Group();
    treeGroup.name = spec.id;
    treeGroup.position.set(spec.x, baseY, spec.z);

    for (let i = 0; i < boughsPerTree; i++) {
      const ang = (i / boughsPerTree) * Math.PI * 2 + (rng() - 0.5) * 0.28;
      const reach = (11.8 + rng() * 3.2) * s; // ~48–61 m spread radius → ~100–122 m wide canopy!
      const startY = (6.4 + rng() * 1.3) * s;
      const midY = startY + (2.7 + rng() * 1.0) * s;
      const endY = startY + (1.2 + rng() * 1.4) * s;

      const curve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(Math.cos(ang) * 0.9 * s, startY, Math.sin(ang) * 0.9 * s),
        new THREE.Vector3(Math.cos(ang) * reach * 0.52, midY, Math.sin(ang) * reach * 0.52),
        new THREE.Vector3(Math.cos(ang) * reach, endY, Math.sin(ang) * reach),
      ]);
      const boughGeo = new THREE.TubeGeometry(
        curve,
        isMobile ? 7 : 10,
        (0.76 - rng() * 0.14) * s,
        7,
        false
      );
      disposableGeos.push(boughGeo);
      const boughMesh = new THREE.Mesh(boughGeo, barkMat);
      boughMesh.castShadow = !isMobile;
      boughMesh.receiveShadow = true;
      treeGroup.add(boughMesh);

      // Forked secondary branch for natural ancient umbrella silhouette
      const forkOrigin = curve.getPoint(0.55);
      const forkSign = i % 2 === 0 ? 1 : -1;
      const forkAng = ang + forkSign * (0.44 + rng() * 0.18);
      const forkLen = reach * (0.46 + rng() * 0.16);
      const forkEnd = new THREE.Vector3(
        forkOrigin.x + Math.cos(forkAng) * forkLen,
        forkOrigin.y + (0.9 + rng() * 1.0) * s,
        forkOrigin.z + Math.sin(forkAng) * forkLen
      );
      const forkCurve = new THREE.CatmullRomCurve3([
        forkOrigin,
        new THREE.Vector3(
          (forkOrigin.x + forkEnd.x) * 0.5,
          (forkOrigin.y + forkEnd.y) * 0.5 + 0.8 * s,
          (forkOrigin.z + forkEnd.z) * 0.5
        ),
        forkEnd,
      ]);
      const forkGeo = new THREE.TubeGeometry(forkCurve, 6, 0.36 * s, 6, false);
      disposableGeos.push(forkGeo);
      const forkMesh = new THREE.Mesh(forkGeo, barkMat);
      forkMesh.receiveShadow = true;
      treeGroup.add(forkMesh);

      // Grounded structural aerial prop roots anchored flush into terrain
      for (let p = 0; p < propsPerBough; p++) {
        const pt = curve.getPoint(0.45 + p * 0.36);
        const wx = spec.x + pt.x;
        const wz = spec.z + pt.z;
        const gy = getSafeLandY(wx, wz);
        const rootLen = Math.max(4.0, baseY + pt.y - gy + 1.4);
        const rBot = (0.24 + rng() * 0.14) * s;
        dummy.position.set(wx, gy - 0.8, wz);
        dummy.rotation.set((rng() - 0.5) * 0.05, rng() * Math.PI * 2, (rng() - 0.5) * 0.05);
        dummy.scale.set(rBot, rootLen, rBot);
        dummy.updateMatrix();
        propRootMatrices.push(dummy.matrix.clone());

        circleColliders.push({
          x: wx,
          z: wz,
          radius: Math.max(0.75, rBot * 1.05),
          height: rootLen,
          baseY: gy - 0.3,
        });
      }

      // Hanging wispy aerial root tendrils
      for (let td = 0; td < tendrilsPerBough; td++) {
        const tPt = curve.getPoint(0.55 + (td / tendrilsPerBough) * 0.4);
        const wx = spec.x + tPt.x + (rng() - 0.5) * 1.4 * s;
        const wz = spec.z + tPt.z + (rng() - 0.5) * 1.4 * s;
        const len = (2.8 + rng() * 3.8) * s;
        dummy.position.set(wx, baseY + tPt.y, wz);
        dummy.rotation.set((rng() - 0.5) * 0.08, rng() * Math.PI * 2, (rng() - 0.5) * 0.08);
        dummy.scale.set(0.32 * s, len, 0.32 * s);
        dummy.updateMatrix();
        tendrilMatrices.push(dummy.matrix.clone());
      }

      // Layered photorealistic ficus branch cutout cards radiating along boughs & forks
      for (let lc = 0; lc < cardsPerBough; lc++) {
        const onFork = lc % 3 === 2;
        const tCurve = onFork ? 0.45 + rng() * 0.55 : 0.42 + rng() * 0.58;
        const pt = (onFork ? forkCurve : curve).getPoint(tCurve);
        const jitterR = (1.6 + rng() * 3.8) * s;
        const jAng = rng() * Math.PI * 2;
        const wx = spec.x + pt.x + Math.cos(jAng) * jitterR;
        const wz = spec.z + pt.z + Math.sin(jAng) * jitterR;
        const wy = baseY + pt.y + (0.6 + rng() * 4.4) * s;

        const cardScale = (7.2 + rng() * 4.4) * s;
        const outAng = Math.atan2(wz - spec.z, wx - spec.x);
        const pitch = -0.35 + (rng() - 0.5) * 0.65;
        const roll = (rng() - 0.5) * 0.45;
        dummy.position.set(wx, wy, wz);
        dummy.rotation.order = 'YXZ';
        dummy.rotation.set(pitch, -outAng + Math.PI * 0.5 + (rng() - 0.5) * 0.9, roll);
        dummy.scale.set(cardScale, cardScale * (0.9 + rng() * 0.2), cardScale);
        dummy.updateMatrix();

        // Rich natural vertical shading: deeper emerald underside, sunlit lime crown tops
        const hNorm = Math.min(1, Math.max(0, (wy - (baseY + trunkH * 0.6)) / (trunkH * 1.1)));
        const shade = 0.72 + hNorm * 0.34 + (rng() - 0.5) * 0.1;
        cTmp.setRGB(shade * 0.94, Math.min(1.08, shade * 1.04), shade * 0.86);

        const bucket = (spec.seed + i + lc) % 3;
        cardBuckets[bucket].push({ mat: dummy.matrix.clone(), color: cTmp.clone() });
      }
    }

    // 4. Towering central cathedral crown cards (~72–90 m peak height = exact 3× height!)
    for (let cc = 0; cc < crownCardsPerTree; cc++) {
      const layer = cc / Math.max(1, crownCardsPerTree - 1); // 0 lower -> 1 apex
      const ang = cc * 2.39996 + rng() * 0.4; // golden-angle spiral
      const rad = (1.5 + (1 - layer) * 8.2 + rng() * 2.4) * s;
      const wx = spec.x + Math.cos(ang) * rad;
      const wz = spec.z + Math.sin(ang) * rad;
      const wy = baseY + (11.2 + layer * 7.4 + (rng() - 0.5) * 1.4) * s;

      const cardScale = (7.8 + (1 - layer * 0.25) * 3.8 + rng() * 1.8) * s;
      dummy.position.set(wx, wy, wz);
      dummy.rotation.order = 'YXZ';
      dummy.rotation.set(
        -0.55 + layer * 0.35 + (rng() - 0.5) * 0.5,
        ang + Math.PI * 0.5 + (rng() - 0.5) * 0.8,
        (rng() - 0.5) * 0.5
      );
      dummy.scale.set(cardScale, cardScale, cardScale);
      dummy.updateMatrix();

      const shade = 0.82 + layer * 0.26 + (rng() - 0.5) * 0.08;
      cTmp.setRGB(shade * 0.95, Math.min(1.08, shade * 1.05), shade * 0.84);
      const bucket = (spec.seed + cc) % 3;
      cardBuckets[bucket].push({ mat: dummy.matrix.clone(), color: cTmp.clone() });
    }

    group.add(treeGroup);
  }

  // Create instanced bark meshes (4 draw calls total across all 25 colossal trees!)
  const makeInstanced = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    castShadow: boolean,
    name: string
  ) => {
    if (matrices.length === 0) return;
    const im = new THREE.InstancedMesh(geo, mat, matrices.length);
    im.name = name;
    im.castShadow = castShadow;
    im.receiveShadow = true;
    for (let i = 0; i < matrices.length; i++) {
      im.setMatrixAt(i, matrices[i]);
    }
    im.instanceMatrix.needsUpdate = true;
    im.computeBoundingSphere();
    group.add(im);
  };

  makeInstanced(trunkGeo, barkMat, trunkMatrices, !isMobile, 'MahaVatTrunks25');
  makeInstanced(buttressGeo, barkMat, buttressMatrices, false, 'MahaVatButtresses25');
  makeInstanced(propRootGeo, rootMat, propRootMatrices, false, 'MahaVatPropRoots25');
  makeInstanced(tendrilGeo, rootMat, tendrilMatrices, false, 'MahaVatTendrils25');

  // Create 3 instanced foliage branch cutout layers (visible immediately using bundled leaf fallback)
  const leafInstancedMeshes: THREE.InstancedMesh[] = [];
  for (let b = 0; b < 3; b++) {
    const list = cardBuckets[b];
    const im = new THREE.InstancedMesh(cardGeo, leafMats[b], list.length);
    im.name = `MahaVatFoliageLayer_${b}`;
    im.castShadow = !isMobile;
    im.receiveShadow = true;
    im.visible = true;
    for (let i = 0; i < list.length; i++) {
      im.setMatrixAt(i, list[i].mat);
      im.setColorAt(i, list[i].color);
    }
    im.instanceMatrix.needsUpdate = true;
    if (im.instanceColor) im.instanceColor.needsUpdate = true;
    im.computeBoundingSphere();
    leafInstancedMeshes.push(im);
    group.add(im);
  }

  // Asynchronously upgrade the 3 canopies to photorealistic ficus branch cutout PNGs + bark PBR maps
  const loader = new THREE.TextureLoader();
  const cutoutMaxDim = isSoftwareGl ? 512 : isMobile ? 512 : 1024;
  const aniso = Math.min(maxAnisotropy, isMobile ? 4 : 8);

  const branchUrls = [
    '/textures/banyan/branch_0.png',
    '/textures/banyan/branch_1.png',
    '/textures/banyan/branch_2.png',
  ];
  for (let b = 0; b < 3; b++) {
    void loader
      .loadAsync(branchUrls[b])
      .then((raw) => {
        if (disposed) {
          raw.dispose();
          return;
        }
        const tex = prepareBranchCutoutTexture(raw, cutoutMaxDim, aniso);
        disposableTexs.push(tex);
        leafMats[b].map = tex;
        leafMats[b].alphaTest = 0.36;
        leafMats[b].needsUpdate = true;
        leafInstancedMeshes[b].visible = true;
      })
      .catch(() => {
        // Keep bundled banyan leaf texture visible on any transient network failure
        if (disposed) return;
        leafMats[b].map = textures.banyanLeaf;
        leafMats[b].alphaTest = 0.0;
        leafMats[b].needsUpdate = true;
        leafInstancedMeshes[b].visible = true;
      });
  }

  // Load 4K uploaded bark normal & roughness maps onto trunk/branch/root materials on hardware GPUs
  if (!isSoftwareGl) {
    const barkMaxDim = isMobile ? 1024 : 2048;
    void Promise.all([
      loader.loadAsync('/textures/banyan/bark_normal_4k.jpg'),
      loader.loadAsync('/textures/banyan/bark_roughness_4k.jpg'),
    ])
      .then(([rawNorm, rawRough]) => {
        if (disposed) {
          rawNorm.dispose();
          rawRough.dispose();
          return;
        }
        const normTex = prepareBarkPbrTexture(rawNorm, barkMaxDim, aniso);
        const roughTex = prepareBarkPbrTexture(rawRough, barkMaxDim, aniso);
        disposableTexs.push(normTex, roughTex);

        for (const m of [barkMat, rootMat]) {
          m.normalMap = normTex;
          m.normalScale.set(0.95, 0.95);
          m.roughnessMap = roughTex;
          m.roughness = 1.0;
          m.metalness = 0.03;
          m.needsUpdate = true;
        }
      })
      .catch(() => {
        // Keep base procedural bark smoothly if PBR maps fail
      });
  }

  return {
    group,
    circleColliders,
    treeCount: COLOSSAL_BANYAN_SPECS.length,
    dispose: () => {
      disposed = true;
      for (const tex of disposableTexs) tex.dispose();
      for (const geo of disposableGeos) geo.dispose();
      for (const mat of disposableMats) mat.dispose();
    },
  };
}
