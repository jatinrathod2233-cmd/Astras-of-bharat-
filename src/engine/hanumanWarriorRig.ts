import * as THREE from 'three';
import type { ProceduralTextures } from './textures';
import type { CharacterRig } from './models';

const ATLAS_DIR = '/textures/hanuman_warrior';
const ATLAS_BASE_URL = `${ATLAS_DIR}/material_0_baseColor.png`;
const ATLAS_NORMAL_URL = `${ATLAS_DIR}/material_0_normal.png`;
const ATLAS_MR_URL = `${ATLAS_DIR}/material_0_metallicRoughness.png`;

// Exact proportions extracted from heros.glb/scene-2.gltf (Hanuman the Monk Warrior):
// height = 1.899m, shoulder span = 1.180m (broad muscular monk-warrior silhouette)
const HANUMAN_WARRIOR_SCALE = 1.16;

interface ExtractedWarriorMaps {
  saffronMap: THREE.CanvasTexture;
  saffronNormal: THREE.CanvasTexture;
  saffronRough: THREE.CanvasTexture;
  skinMap: THREE.CanvasTexture;
  skinNormal: THREE.CanvasTexture;
  hairMap: THREE.CanvasTexture;
  hairNormal: THREE.CanvasTexture;
  rudrakshaMap: THREE.CanvasTexture;
  rudrakshaNormal: THREE.CanvasTexture;
}

interface PendingWarriorMats {
  saffron: THREE.MeshStandardMaterial;
  skin: THREE.MeshStandardMaterial;
  hair: THREE.MeshStandardMaterial;
  rudraksha: THREE.MeshStandardMaterial;
}

let cachedMaps: ExtractedWarriorMaps | null = null;
let extractPromise: Promise<ExtractedWarriorMaps | null> | null = null;
const pendingMats = new Set<PendingWarriorMats>();
let cachedShadowTex: THREE.CanvasTexture | null = null;

function getContactShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const s = 128;
  const c = document.createElement('canvas');
  c.width = s;
  c.height = s;
  const ctx = c.getContext('2d');
  if (ctx) {
    const g = ctx.createRadialGradient(s / 2, s / 2, s * 0.08, s / 2, s / 2, s * 0.48);
    g.addColorStop(0, 'rgba(14, 9, 5, 0.58)');
    g.addColorStop(0.55, 'rgba(14, 9, 5, 0.25)');
    g.addColorStop(1, 'rgba(14, 9, 5, 0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, s, s);
  }
  const t = new THREE.CanvasTexture(c);
  t.needsUpdate = true;
  cachedShadowTex = t;
  return t;
}

function loadImage(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = url;
  });
}

function makeSeamlessTileTexture(
  srcCanvas: HTMLCanvasElement,
  srcNormal: HTMLCanvasElement | null,
  srcMR: HTMLCanvasElement | null,
  patches: Array<{ x: number; y: number }>,
  patchSize: number,
  isColor: boolean,
  maxAnisotropy: number,
  repeat = 2
): {
  map: THREE.CanvasTexture;
  normal: THREE.CanvasTexture;
  rough?: THREE.CanvasTexture;
} {
  const outSize = 256;
  const colC = document.createElement('canvas');
  colC.width = outSize;
  colC.height = outSize;
  const colCtx = colC.getContext('2d')!;

  const norC = document.createElement('canvas');
  norC.width = outSize;
  norC.height = outSize;
  const norCtx = norC.getContext('2d')!;
  norCtx.fillStyle = 'rgb(128,128,255)';
  norCtx.fillRect(0, 0, outSize, outSize);

  const roughC = srcMR ? document.createElement('canvas') : null;
  let roughCtx: CanvasRenderingContext2D | null = null;
  if (roughC) {
    roughC.width = outSize;
    roughC.height = outSize;
    roughCtx = roughC.getContext('2d')!;
    roughCtx.fillStyle = 'rgb(190,190,190)';
    roughCtx.fillRect(0, 0, outSize, outSize);
  }

  // Stamp real extracted atlas patches with soft radial blending for zero visible seams
  const half = patchSize / 2;
  const tileStep = 64;
  let idx = 0;

  // Fill background first with first patch average color
  if (patches.length > 0) {
    colCtx.drawImage(
      srcCanvas,
      patches[0].x,
      patches[0].y,
      patchSize,
      patchSize,
      0,
      0,
      outSize,
      outSize
    );
  }

  const stampCanvas = document.createElement('canvas');
  stampCanvas.width = patchSize;
  stampCanvas.height = patchSize;
  const sCtx = stampCanvas.getContext('2d')!;

  const stampN = document.createElement('canvas');
  stampN.width = patchSize;
  stampN.height = patchSize;
  const snCtx = stampN.getContext('2d')!;

  const maskGrad = (ctx: CanvasRenderingContext2D) => {
    ctx.globalCompositeOperation = 'destination-in';
    const g = ctx.createRadialGradient(half, half, half * 0.25, half, half, half);
    g.addColorStop(0, 'rgba(255,255,255,1)');
    g.addColorStop(0.7, 'rgba(255,255,255,0.88)');
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, patchSize, patchSize);
    ctx.globalCompositeOperation = 'source-over';
  };

  for (let gy = -half; gy < outSize + half; gy += tileStep) {
    for (let gx = -half; gx < outSize + half; gx += tileStep) {
      if (patches.length === 0) break;
      const p = patches[idx % patches.length];
      idx++;

      sCtx.clearRect(0, 0, patchSize, patchSize);
      sCtx.drawImage(srcCanvas, p.x, p.y, patchSize, patchSize, 0, 0, patchSize, patchSize);
      maskGrad(sCtx);
      // Wrap across edges for seamless tiling
      for (const ox of [-outSize, 0, outSize]) {
        for (const oy of [-outSize, 0, outSize]) {
          if (gx + ox + patchSize < 0 || gx + ox > outSize) continue;
          if (gy + oy + patchSize < 0 || gy + oy > outSize) continue;
          colCtx.drawImage(stampCanvas, gx + ox, gy + oy);
        }
      }

      if (srcNormal) {
        snCtx.clearRect(0, 0, patchSize, patchSize);
        snCtx.drawImage(srcNormal, p.x, p.y, patchSize, patchSize, 0, 0, patchSize, patchSize);
        maskGrad(snCtx);
        for (const ox of [-outSize, 0, outSize]) {
          for (const oy of [-outSize, 0, outSize]) {
            if (gx + ox + patchSize < 0 || gx + ox > outSize) continue;
            if (gy + oy + patchSize < 0 || gy + oy > outSize) continue;
            norCtx.drawImage(stampN, gx + ox, gy + oy);
          }
        }
      }

      if (srcMR && roughCtx) {
        snCtx.clearRect(0, 0, patchSize, patchSize);
        snCtx.drawImage(srcMR, p.x, p.y, patchSize, patchSize, 0, 0, patchSize, patchSize);
        maskGrad(snCtx);
        for (const ox of [-outSize, 0, outSize]) {
          for (const oy of [-outSize, 0, outSize]) {
            if (gx + ox + patchSize < 0 || gx + ox > outSize) continue;
            if (gy + oy + patchSize < 0 || gy + oy > outSize) continue;
            roughCtx.drawImage(stampN, gx + ox, gy + oy);
          }
        }
      }
    }
  }

  // Convert glTF metallicRoughness green channel into Three.js grayscale roughnessMap
  let roughTex: THREE.CanvasTexture | undefined;
  if (roughC && roughCtx) {
    const imgD = roughCtx.getImageData(0, 0, outSize, outSize);
    const d = imgD.data;
    for (let i = 0; i < d.length; i += 4) {
      // Keep natural matte range [120..225] => roughness [0.47..0.88]
      const g = Math.max(120, Math.min(225, d[i + 1]));
      d[i] = g;
      d[i + 1] = g;
      d[i + 2] = g;
      d[i + 3] = 255;
    }
    roughCtx.putImageData(imgD, 0, 0);
    roughTex = new THREE.CanvasTexture(roughC);
    roughTex.wrapS = THREE.RepeatWrapping;
    roughTex.wrapT = THREE.RepeatWrapping;
    roughTex.repeat.set(repeat, repeat);
    roughTex.anisotropy = Math.max(1, maxAnisotropy);
    roughTex.needsUpdate = true;
  }

  const map = new THREE.CanvasTexture(colC);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = THREE.RepeatWrapping;
  map.repeat.set(repeat, repeat);
  map.anisotropy = Math.max(1, maxAnisotropy);
  if (isColor) map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;

  const normal = new THREE.CanvasTexture(norC);
  normal.wrapS = THREE.RepeatWrapping;
  normal.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(repeat, repeat);
  normal.anisotropy = Math.max(1, maxAnisotropy);
  normal.needsUpdate = true;

  return { map, normal, rough: roughTex };
}

function applyMapsToMaterials(bundle: PendingWarriorMats, maps: ExtractedWarriorMaps): void {
  bundle.saffron.map = maps.saffronMap;
  bundle.saffron.normalMap = maps.saffronNormal;
  bundle.saffron.roughnessMap = maps.saffronRough;
  bundle.saffron.color.setHex(0xffffff);
  bundle.saffron.roughness = 0.84;
  bundle.saffron.needsUpdate = true;

  bundle.skin.map = maps.skinMap;
  bundle.skin.normalMap = maps.skinNormal;
  bundle.skin.color.setHex(0xffffff);
  bundle.skin.roughness = 0.56;
  bundle.skin.needsUpdate = true;

  bundle.hair.map = maps.hairMap;
  bundle.hair.normalMap = maps.hairNormal;
  bundle.hair.color.setHex(0xffffff);
  bundle.hair.roughness = 0.72;
  bundle.hair.needsUpdate = true;

  bundle.rudraksha.map = maps.rudrakshaMap;
  bundle.rudraksha.normalMap = maps.rudrakshaNormal;
  bundle.rudraksha.color.setHex(0xffffff);
  bundle.rudraksha.roughness = 0.68;
  bundle.rudraksha.needsUpdate = true;
}

/**
 * Reads the real uploaded heros.glb/textures/material_0_*.png atlases once,
 * extracts seamless PBR patches for saffron cloth, weathered bronze Vanara skin,
 * slate-charcoal flowing hair/beard, and rudraksha beads, applies them to all
 * active Hanuman Warrior rigs, and frees the temporary 15 MB source canvases.
 */
export function preloadHanumanWarriorTextures(
  maxAnisotropy = 4
): Promise<ExtractedWarriorMaps | null> {
  if (cachedMaps) {
    pendingMats.forEach((b) => applyMapsToMaterials(b, cachedMaps!));
    pendingMats.clear();
    return Promise.resolve(cachedMaps);
  }
  if (extractPromise) return extractPromise;

  extractPromise = (async () => {
    const [baseImg, norImg, mrImg] = await Promise.all([
      loadImage(ATLAS_BASE_URL),
      loadImage(ATLAS_NORMAL_URL),
      loadImage(ATLAS_MR_URL),
    ]);
    if (!baseImg) return null;

    // Downsample atlas to 512×512 for fast mobile patch classification & low RAM
    const S = 512;
    const baseC = document.createElement('canvas');
    baseC.width = S;
    baseC.height = S;
    const bCtx = baseC.getContext('2d')!;
    bCtx.drawImage(baseImg, 0, 0, S, S);

    let norC: HTMLCanvasElement | null = null;
    if (norImg) {
      norC = document.createElement('canvas');
      norC.width = S;
      norC.height = S;
      norC.getContext('2d')!.drawImage(norImg, 0, 0, S, S);
    }

    let mrC: HTMLCanvasElement | null = null;
    if (mrImg) {
      mrC = document.createElement('canvas');
      mrC.width = S;
      mrC.height = S;
      mrC.getContext('2d')!.drawImage(mrImg, 0, 0, S, S);
    }

    const pixels = bCtx.getImageData(0, 0, S, S).data;
    const patchSize = 48;
    const stride = 24;

    const saffronPatches: Array<{ x: number; y: number }> = [];
    const skinPatches: Array<{ x: number; y: number }> = [];
    const hairPatches: Array<{ x: number; y: number }> = [];
    const rudraPatches: Array<{ x: number; y: number }> = [];

    for (let y = 0; y <= S - patchSize; y += stride) {
      for (let x = 0; x <= S - patchSize; x += stride) {
        let rSum = 0;
        let gSum = 0;
        let bSum = 0;
        let n = 0;
        let varSum = 0;
        const vals: number[] = [];

        for (let py = 4; py < patchSize - 4; py += 6) {
          for (let px = 4; px < patchSize - 4; px += 6) {
            const idx = ((y + py) * S + (x + px)) * 4;
            const r = pixels[idx];
            const g = pixels[idx + 1];
            const b = pixels[idx + 2];
            rSum += r;
            gSum += g;
            bSum += b;
            const lum = r * 0.3 + g * 0.59 + b * 0.11;
            vals.push(lum);
            n++;
          }
        }
        if (n === 0) continue;
        const rAvg = rSum / n;
        const gAvg = gSum / n;
        const bAvg = bSum / n;
        const lAvg = rAvg * 0.3 + gAvg * 0.59 + bAvg * 0.11;
        for (let i = 0; i < vals.length; i++) {
          const d = vals[i] - lAvg;
          varSum += d * d;
        }
        const stdDev = Math.sqrt(varSum / n);
        // Reject sharp multi-island seams
        if (stdDev > 34) continue;

        // 1. Vibrant saffron / bhagwa silk dhoti cloth
        if (rAvg > 185 && gAvg > 72 && gAvg < 168 && bAvg < 48 && saffronPatches.length < 18) {
          saffronPatches.push({ x, y });
        }
        // 2. Warm weathered sun-bronzed Vanara skin
        else if (
          rAvg > 125 &&
          rAvg < 208 &&
          gAvg > 98 &&
          gAvg < 172 &&
          bAvg > 84 &&
          bAvg < 152 &&
          rAvg - bAvg > 10 &&
          rAvg - bAvg < 54 &&
          skinPatches.length < 18
        ) {
          skinPatches.push({ x, y });
        }
        // 3. Slate-charcoal / cool grey monk warrior hair & beard
        else if (
          rAvg > 28 &&
          rAvg < 118 &&
          gAvg > 38 &&
          gAvg < 128 &&
          bAvg >= rAvg - 4 &&
          bAvg < 138 &&
          hairPatches.length < 18
        ) {
          hairPatches.push({ x, y });
        }
        // 4. Deep dark walnut rudraksha beads
        else if (
          rAvg > 36 &&
          rAvg < 105 &&
          gAvg > 16 &&
          gAvg < 64 &&
          bAvg < 44 &&
          rAvg > gAvg + 10 &&
          rudraPatches.length < 18
        ) {
          rudraPatches.push({ x, y });
        }
      }
    }

    const saffronT = makeSeamlessTileTexture(
      baseC,
      norC,
      mrC,
      saffronPatches,
      patchSize,
      true,
      maxAnisotropy,
      2
    );
    const skinT = makeSeamlessTileTexture(
      baseC,
      norC,
      null,
      skinPatches,
      patchSize,
      true,
      maxAnisotropy,
      2
    );
    const hairT = makeSeamlessTileTexture(
      baseC,
      norC,
      null,
      hairPatches,
      patchSize,
      true,
      maxAnisotropy,
      2
    );
    const rudraT = makeSeamlessTileTexture(
      baseC,
      norC,
      null,
      rudraPatches,
      patchSize,
      true,
      maxAnisotropy,
      1
    );

    // Immediately free temporary 512×512 source canvases from memory
    baseC.width = 0;
    if (norC) norC.width = 0;
    if (mrC) mrC.width = 0;

    cachedMaps = {
      saffronMap: saffronT.map,
      saffronNormal: saffronT.normal,
      saffronRough: saffronT.rough ?? saffronT.normal,
      skinMap: skinT.map,
      skinNormal: skinT.normal,
      hairMap: hairT.map,
      hairNormal: hairT.normal,
      rudrakshaMap: rudraT.map,
      rudrakshaNormal: rudraT.normal,
    };

    pendingMats.forEach((b) => applyMapsToMaterials(b, cachedMaps!));
    pendingMats.clear();
    return cachedMaps;
  })();

  return extractPromise;
}

function createAnatomicalLoft(
  length: number,
  rings: Array<[number, number, number, number, number]>,
  radialSegs = 14
): THREE.BufferGeometry {
  const rows = rings.length;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  for (let i = 0; i < rows; i++) {
    const [t, rx, rz, ox, oz] = rings[i];
    const y = -t * length;
    for (let j = 0; j <= radialSegs; j++) {
      const u = j / radialSegs;
      const a = u * Math.PI * 2;
      positions.push(Math.sin(a) * rx + ox, y, Math.cos(a) * rz + oz);
      uvs.push(u, t);
    }
  }

  const stride = radialSegs + 1;
  for (let i = 0; i < rows - 1; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * stride + j;
      const b = a + stride;
      const c = b + 1;
      const d = a + 1;
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

function createMonkWarriorGada(
  brassMat: THREE.MeshStandardMaterial,
  darkIronMat: THREE.MeshStandardMaterial,
  saffronMat: THREE.MeshStandardMaterial,
  rudraMat: THREE.MeshStandardMaterial
): THREE.Group {
  const gada = new THREE.Group();
  gada.name = 'HanumanMonkWarriorGada';

  // Wrapped grip shaft
  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.06, 12), darkIronMat);
  shaft.position.y = 0.28;
  shaft.castShadow = true;
  gada.add(shaft);

  // Rudraksha/fiber grip bands
  for (let i = 0; i < 6; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0055, 6, 12), rudraMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.18 + i * 0.07;
    gada.add(band);
  }

  // Pommel cap + dangling saffron silk tassel
  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), brassMat);
  pommel.position.y = -0.25;
  gada.add(pommel);

  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 8), saffronMat);
  tassel.rotation.x = Math.PI;
  tassel.position.y = -0.34;
  gada.add(tassel);

  // Lotus collar below mace head
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.032, 0.09, 12), brassMat);
  collar.position.y = 0.72;
  gada.add(collar);

  // Heavy battle-worn fluted spherical mace head
  const maceHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), brassMat);
  maceHead.scale.set(1.0, 1.12, 1.0);
  maceHead.position.y = 0.89;
  maceHead.castShadow = true;
  gada.add(maceHead);

  // 8 iron-rimmed forged ribs & studs around the mace head
  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.24, 0.04), darkIronMat);
    rib.position.set(Math.sin(ang) * 0.132, 0.89, Math.cos(ang) * 0.132);
    rib.rotation.y = ang;
    gada.add(rib);

    const stud = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 6), brassMat);
    stud.position.set(Math.sin(ang) * 0.158, 0.89, Math.cos(ang) * 0.158);
    stud.rotation.z = -Math.PI / 2;
    stud.rotation.y = -ang;
    gada.add(stud);
  }

  // Top finial spire
  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.16, 10), brassMat);
  spire.position.y = 1.09;
  gada.add(spire);

  return gada;
}

/**
 * Builds our fully rigged, articulated skeleton/bones "Hanuman the Monk Warrior"
 * CharacterRig powered by the real uploaded heros.glb/textures/material_0_*.png
 * PBR atlas maps and exact scene-2.gltf silhouette proportions.
 * Works natively with hero_run_forward.fbx, Swimming.fbx, flying, sitting, combat,
 * Anima/Mahima scaling, and multiplayer!
 */
export function createHanumanWarriorRig(
  textures: ProceduralTextures,
  maxAnisotropy = 4
): CharacterRig {
  const root = new THREE.Group();
  root.name = 'HanumanMonkWarriorRig';

  // Exact initial fallback colors extracted directly from heros.glb/textures/material_0_baseColor.png
  // Upgraded automatically with real seamless atlas patches as soon as PNGs decode.
  const skinMat = new THREE.MeshStandardMaterial({
    color: 0xa98574,
    normalMap: textures.silkNormal,
    normalScale: new THREE.Vector2(0.28, 0.28),
    roughness: 0.56,
    metalness: 0.0,
    envMapIntensity: 0.36,
  });

  const saffronMat = new THREE.MeshStandardMaterial({
    color: 0xe6710f,
    normalMap: textures.silkNormal,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughness: 0.82,
    metalness: 0.04,
    envMapIntensity: 0.3,
    side: THREE.DoubleSide,
  });

  const hairMat = new THREE.MeshStandardMaterial({
    color: 0x3a4852, // Authentic slate-charcoal warrior hair & beard from material_0_baseColor.png
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughness: 0.72,
    metalness: 0.03,
    envMapIntensity: 0.28,
  });

  const rudrakshaMat = new THREE.MeshStandardMaterial({
    color: 0x4b2416,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(0.75, 0.75),
    roughness: 0.68,
    metalness: 0.02,
    envMapIntensity: 0.26,
  });

  const bundle: PendingWarriorMats = {
    saffron: saffronMat,
    skin: skinMat,
    hair: hairMat,
    rudraksha: rudrakshaMat,
  };
  if (cachedMaps) {
    applyMapsToMaterials(bundle, cachedMaps);
  } else {
    pendingMats.add(bundle);
    void preloadHanumanWarriorTextures(maxAnisotropy);
  }

  const goldBorderMat = new THREE.MeshStandardMaterial({
    color: 0xd49c2b,
    normalMap: textures.silkNormal,
    roughness: 0.46,
    metalness: 0.56,
    envMapIntensity: 0.48,
  });

  const antiqueBrassMat = new THREE.MeshStandardMaterial({
    color: 0xc29336,
    normalMap: textures.armorNormal,
    roughness: 0.36,
    metalness: 0.78,
    envMapIntensity: 0.62,
  });

  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x332d2b,
    normalMap: textures.armorNormal,
    roughness: 0.52,
    metalness: 0.68,
    envMapIntensity: 0.48,
  });

  const sindoorMat = new THREE.MeshStandardMaterial({
    color: 0xe33a10,
    emissive: 0x6b1502,
    emissiveIntensity: 0.25,
    roughness: 0.56,
  });

  const lipMat = new THREE.MeshStandardMaterial({
    color: 0xa45c50,
    roughness: 0.48,
    metalness: 0.0,
  });

  const eyeWhiteMat = new THREE.MeshStandardMaterial({
    color: 0xf4eee5,
    roughness: 0.16,
  });

  const irisMat = new THREE.MeshStandardMaterial({
    color: 0x8f4f1c,
    roughness: 0.14,
  });

  const pupilMat = new THREE.MeshStandardMaterial({
    color: 0x0a0706,
    roughness: 0.06,
  });

  const catchlightMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    emissive: 0xffffff,
    emissiveIntensity: 0.65,
    roughness: 0.05,
  });

  const emberRimMat = new THREE.MeshStandardMaterial({
    color: 0xffa42c,
    emissive: 0xea6a0c,
    emissiveIntensity: 0.75,
    roughness: 0.35,
    transparent: true,
    opacity: 0.58,
  });

  // Grounded soft contact shadow
  const shadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: getContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  // ── 1. MUSCULAR RIGGED LEGS + SAFFRON KACHCHHA DHOTI ──
  const buildLeg = (xOff: number, isLeft: boolean) => {
    const legPivot = new THREE.Group();
    legPivot.position.set(xOff, 0.93, 0);
    const side = isLeft ? -1 : 1;

    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.112, 12, 10), saffronMat);
    legPivot.add(hipBall);

    // Draped saffron thigh wrap with wide monk-warrior folds
    const upperWrap = new THREE.Mesh(
      createAnatomicalLoft(0.34, [
        [0.0, 0.122, 0.128, 0, 0],
        [0.42, 0.126, 0.132, side * 0.004, 0.004],
        [0.86, 0.106, 0.112, side * 0.002, 0.003],
        [1.0, 0.098, 0.104, 0, 0],
      ]),
      saffronMat
    );
    upperWrap.castShadow = true;
    upperWrap.receiveShadow = true;
    legPivot.add(upperWrap);

    const thighTrim = new THREE.Mesh(new THREE.TorusGeometry(0.102, 0.012, 7, 18), goldBorderMat);
    thighTrim.rotation.x = Math.PI / 2 + 0.07;
    thighTrim.position.set(0, -0.33, 0.002);
    legPivot.add(thighTrim);

    // Muscular exposed lower thigh
    const lowerThigh = new THREE.Mesh(
      createAnatomicalLoft(0.18, [
        [0.0, 0.082, 0.088, 0, 0],
        [0.45, 0.086, 0.092, 0, 0.005],
        [1.0, 0.064, 0.068, 0, 0],
      ]),
      skinMat
    );
    lowerThigh.position.y = -0.27;
    lowerThigh.castShadow = true;
    lowerThigh.receiveShadow = true;
    legPivot.add(lowerThigh);

    const kneePivot = new THREE.Group();
    kneePivot.position.set(0, -0.445, 0);
    legPivot.add(kneePivot);

    const kneeCap = new THREE.Mesh(new THREE.SphereGeometry(0.064, 12, 10), skinMat);
    kneeCap.scale.set(0.98, 1.0, 1.05);
    kneePivot.add(kneeCap);

    // Thick muscular calf
    const shin = new THREE.Mesh(
      createAnatomicalLoft(0.415, [
        [0.0, 0.062, 0.066, 0, 0],
        [0.3, 0.078, 0.088, 0, -0.012],
        [0.72, 0.052, 0.06, 0, -0.005],
        [1.0, 0.042, 0.046, 0, 0],
      ]),
      skinMat
    );
    shin.castShadow = true;
    shin.receiveShadow = true;
    kneePivot.add(shin);

    // Saffron ankle cloth wrap + rudraksha anklet beads
    const ankleWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.05, 0.054, 0.07, 14),
      saffronMat
    );
    ankleWrap.position.y = -0.35;
    kneePivot.add(ankleWrap);

    for (let b = 0; b < 8; b++) {
      const a = (b / 8) * Math.PI * 2;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.01, 6, 6), rudrakshaMat);
      bead.position.set(Math.sin(a) * 0.052, -0.39, Math.cos(a) * 0.052);
      kneePivot.add(bead);
    }

    const anklePivot = new THREE.Group();
    anklePivot.position.set(0, -0.405, 0);
    kneePivot.add(anklePivot);

    const footGroup = new THREE.Group();
    const sole = new THREE.Mesh(new THREE.BoxGeometry(0.115, 0.052, 0.245), skinMat);
    sole.position.set(0, -0.048, 0.058);
    sole.castShadow = true;
    sole.receiveShadow = true;
    footGroup.add(sole);

    // Sculpted toes
    for (let t = 0; t < 4; t++) {
      const toe = new THREE.Mesh(new THREE.SphereGeometry(0.016, 7, 6), skinMat);
      toe.scale.set(0.9, 0.72, 1.3);
      toe.position.set(-0.036 + t * 0.024, -0.06, 0.184);
      footGroup.add(toe);
    }
    anklePivot.add(footGroup);

    return { legPivot, kneePivot, anklePivot };
  };

  const leftLegRig = buildLeg(-0.132, true);
  const rightLegRig = buildLeg(0.132, false);
  root.add(leftLegRig.legPivot, rightLegRig.legPivot);

  // ── 2. BROAD HEROIC MONK-WARRIOR TORSO (scene-2.gltf ratios) ──
  const torso = new THREE.Group();
  torso.position.set(0, 0.93, 0);
  root.add(torso);

  // Draped saffron pelvis wrap
  const waistWrap = new THREE.Mesh(
    new THREE.CylinderGeometry(0.182, 0.214, 0.3, 22),
    saffronMat
  );
  waistWrap.scale.set(1.22, 1.0, 0.9);
  waistWrap.position.y = -0.02;
  waistWrap.castShadow = true;
  waistWrap.receiveShadow = true;
  torso.add(waistWrap);

  const lowerRim = new THREE.Mesh(new THREE.TorusGeometry(0.21, 0.013, 8, 24), goldBorderMat);
  lowerRim.rotation.x = Math.PI / 2;
  lowerRim.scale.set(1.22, 0.9, 1.0);
  lowerRim.position.y = -0.165;
  torso.add(lowerRim);

  // Heavy knotted saffron monk waistband (Kamarbandh)
  const sashBand = new THREE.Mesh(new THREE.TorusGeometry(0.186, 0.036, 10, 24), saffronMat);
  sashBand.rotation.x = Math.PI / 2;
  sashBand.scale.set(1.2, 0.92, 1.0);
  sashBand.position.y = 0.11;
  torso.add(sashBand);

  const sashKnot = new THREE.Mesh(new THREE.SphereGeometry(0.052, 10, 8), goldBorderMat);
  sashKnot.scale.set(1.15, 0.85, 0.72);
  sashKnot.position.set(0, 0.11, 0.182);
  torso.add(sashKnot);

  // Animated front saffron dhoti pleat fan
  const pleatShape = new THREE.Shape();
  pleatShape.moveTo(-0.072, 0.02);
  pleatShape.lineTo(0.072, 0.02);
  pleatShape.quadraticCurveTo(0.106, -0.22, 0.095, -0.45);
  pleatShape.lineTo(0, -0.48);
  pleatShape.lineTo(-0.095, -0.45);
  pleatShape.quadraticCurveTo(-0.106, -0.22, -0.072, 0.02);
  const pleatGeo = new THREE.ExtrudeGeometry(pleatShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.006,
    bevelSize: 0.006,
    bevelSegments: 2,
  });
  const centerPleat = new THREE.Mesh(pleatGeo, saffronMat);
  centerPleat.position.set(0, 0.06, 0.18);
  centerPleat.rotation.x = -0.08;
  centerPleat.userData.customPleatScale = true;
  const pleatGold = new THREE.Mesh(new THREE.BoxGeometry(0.182, 0.026, 0.028), goldBorderMat);
  pleatGold.position.set(0, -0.44, 0.012);
  centerPleat.add(pleatGold);
  torso.add(centerPleat);

  // Muscular V-tapered upper body (upright from waist y=0.10 to neck base y=0.72, outward normals)
  const chestLoft = (() => {
    const height = 0.62;
    const rings: Array<[number, number, number, number, number]> = [
      [0.0, 0.168, 0.132, 0, 0], // waist
      [0.24, 0.196, 0.148, 0, 0.012], // lower abs / obliques
      [0.54, 0.262, 0.186, 0, 0.018], // broad heroic chest
      [0.78, 0.28, 0.175, 0, 0.005], // broad lats / clavicle
      [0.92, 0.148, 0.12, 0, -0.004], // trapezius slope
      [1.0, 0.09, 0.088, 0, 0.0], // neck base
    ];
    const radialSegs = 20;
    const positions: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    for (let i = 0; i < rings.length; i++) {
      const [t, rx, rz, ox, oz] = rings[i];
      const y = 0.1 + t * height;
      for (let j = 0; j <= radialSegs; j++) {
        const u = j / radialSegs;
        const a = u * Math.PI * 2;
        positions.push(Math.sin(a) * rx + ox, y, Math.cos(a) * rz + oz);
        uvs.push(u, t);
      }
    }
    const stride = radialSegs + 1;
    for (let i = 0; i < rings.length - 1; i++) {
      for (let j = 0; j < radialSegs; j++) {
        const a = i * stride + j;
        const b = a + stride;
        const c = b + 1;
        const d = a + 1;
        // Outward CCW winding when ascending +Y around (sin a, cos a)
        indices.push(a, d, b, b, d, c);
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geo.setIndex(indices);
    geo.computeVertexNormals();
    return geo;
  })();
  const torsoMesh = new THREE.Mesh(chestLoft, skinMat);
  torsoMesh.castShadow = true;
  torsoMesh.receiveShadow = true;
  torso.add(torsoMesh);

  // Sculpted pectoral muscle plates & subtle dark chest hair tuff
  [-1, 1].forEach((side) => {
    const pec = new THREE.Mesh(new THREE.SphereGeometry(0.112, 14, 10), skinMat);
    pec.scale.set(1.08, 0.74, 0.62);
    pec.position.set(side * 0.105, 0.455, 0.126);
    torso.add(pec);
  });

  // Draped saffron Uttariya (diagonal monk-warrior sash from left shoulder across chest)
  const uttariyaCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0.21, 0.64, -0.04),
    new THREE.Vector3(0.14, 0.56, 0.165),
    new THREE.Vector3(0.0, 0.39, 0.198),
    new THREE.Vector3(-0.15, 0.22, 0.158),
    new THREE.Vector3(-0.22, 0.14, -0.06),
    new THREE.Vector3(-0.08, 0.38, -0.178),
    new THREE.Vector3(0.18, 0.62, -0.115),
  ]);
  const uttariyaMesh = new THREE.Mesh(
    new THREE.TubeGeometry(uttariyaCurve, 26, 0.042, 8, false),
    saffronMat
  );
  uttariyaMesh.scale.set(1.0, 1.0, 0.88);
  uttariyaMesh.castShadow = true;
  torso.add(uttariyaMesh);

  // Flowing rear saffron monk mantle (`capePivot` moves smoothly with wind & speed)
  const capePivot = new THREE.Group();
  capePivot.position.set(0, 0.642, -0.16);
  capePivot.userData.backMantle = true;
  const drapeShape = new THREE.Shape();
  drapeShape.moveTo(-0.17, 0.02);
  drapeShape.lineTo(0.17, 0.02);
  drapeShape.quadraticCurveTo(0.23, -0.28, 0.18, -0.58);
  drapeShape.quadraticCurveTo(0, -0.64, -0.18, -0.58);
  drapeShape.quadraticCurveTo(-0.23, -0.28, -0.17, 0.02);
  const drapeGeo = new THREE.ExtrudeGeometry(drapeShape, {
    depth: 0.015,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  drapeGeo.translate(0, 0, -0.015);
  const cape = new THREE.Mesh(drapeGeo, saffronMat);
  cape.rotation.x = 0.16;
  cape.castShadow = true;
  const capeHem = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.022, 0.02), goldBorderMat);
  capeHem.position.set(0, -0.57, -0.007);
  cape.add(capeHem);
  capePivot.add(cape);
  torso.add(capePivot);

  // 3-Strand Sacred Rudraksha Mala draped prominently across chest
  for (let loop = 0; loop < 3; loop++) {
    const drop = 0.09 + loop * 0.065;
    const zPush = 0.185 + loop * 0.014;
    const malaCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.115, 0.66, 0.015),
      new THREE.Vector3(-0.105, 0.56 - drop * 0.45, zPush - 0.015),
      new THREE.Vector3(0, 0.47 - drop, zPush),
      new THREE.Vector3(0.105, 0.56 - drop * 0.45, zPush - 0.015),
      new THREE.Vector3(0.115, 0.66, 0.015),
    ]);
    const beadCount = 15 + loop * 4;
    for (let b = 0; b < beadCount; b++) {
      const pt = malaCurve.getPoint(b / (beadCount - 1));
      const isCenter = b === Math.floor(beadCount / 2);
      const bead = new THREE.Mesh(
        new THREE.SphereGeometry(isCenter ? 0.02 : 0.014, 8, 7),
        isCenter && loop === 2 ? antiqueBrassMat : rudrakshaMat
      );
      bead.position.copy(pt);
      torso.add(bead);
    }
  }

  // Articulated 6-segment muscular Vanara Tail (slate-charcoal fur + golden saffron tuft)
  const tailSegments: THREE.Group[] = [];
  let tailParent: THREE.Object3D = torso;
  const tailLengths = [0.24, 0.24, 0.23, 0.22, 0.2, 0.18];
  const tailPitches = [-1.15, -0.25, 0.42, 0.48, 0.4, 0.34];
  tailLengths.forEach((len, idx) => {
    const tp = new THREE.Group();
    if (idx === 0) tp.position.set(0, 0.05, -0.175);
    else tp.position.set(0, tailLengths[idx - 1], 0);
    tp.rotation.x = tailPitches[idx];

    const r0 = 0.03 * (1 - idx * 0.1);
    const r1 = 0.024 * (1 - idx * 0.1);
    const segGeo = new THREE.CylinderGeometry(r1, r0, len, 10);
    segGeo.translate(0, len * 0.5, 0);
    tp.add(new THREE.Mesh(segGeo, hairMat));

    if (idx === tailLengths.length - 1) {
      const tuft = new THREE.Mesh(new THREE.SphereGeometry(0.044, 10, 8), hairMat);
      tuft.scale.set(0.95, 1.45, 0.95);
      tuft.position.y = len + 0.025;
      tp.add(tuft);
    }
    tailParent.add(tp);
    tailSegments.push(tp);
    tailParent = tp;
  });

  // Subtle warm saffron spiritual halo behind shoulders (matte-warm, no harsh bloom)
  const heroAuraMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.011, 6, 22),
    emberRimMat
  );
  heroAuraMesh.position.set(0, 0.58, -0.195);
  torso.add(heroAuraMesh);

  // ── 3. SCULPTED MONK-WARRIOR HEAD (Vanara cheek ruff, slate-grey Jata topknot, beard, amber eyes) ──
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.785, 0.012);
  torso.add(headGroup);

  const cranium = new THREE.Mesh(new THREE.SphereGeometry(0.112, 20, 18), skinMat);
  cranium.scale.set(1.0, 1.12, 1.04);
  cranium.castShadow = true;
  cranium.receiveShadow = true;
  headGroup.add(cranium);

  // Prominent gentle Vanara lower jaw / muzzle contour matching material_0_baseColor.png
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.072, 14, 12), skinMat);
  jaw.scale.set(1.08, 0.78, 0.95);
  jaw.position.set(0, -0.056, 0.058);
  headGroup.add(jaw);

  // Expressive sculpted eyes (warm amber-gold iris from atlas!) + arched slate brows
  [-1, 1].forEach((side) => {
    const eyeG = new THREE.Group();
    eyeG.position.set(side * 0.038, 0.016, 0.095);
    eyeG.rotation.y = side * 0.16;

    const sclera = new THREE.Mesh(new THREE.SphereGeometry(0.017, 12, 10), eyeWhiteMat);
    sclera.scale.set(1.16, 0.76, 0.7);
    eyeG.add(sclera);

    const iris = new THREE.Mesh(new THREE.SphereGeometry(0.009, 10, 8), irisMat);
    iris.scale.set(1.0, 1.0, 0.45);
    iris.position.set(0, 0, 0.01);
    eyeG.add(iris);

    const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.0048, 8, 6), pupilMat);
    pupil.scale.set(1.0, 1.0, 0.45);
    pupil.position.set(0, 0, 0.012);
    eyeG.add(pupil);

    const catchl = new THREE.Mesh(new THREE.SphereGeometry(0.0018, 6, 6), catchlightMat);
    catchl.position.set(0.0024, 0.0024, 0.0138);
    eyeG.add(catchl);

    headGroup.add(eyeG);

    // Bold slate-charcoal warrior eyebrows
    const browCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(side * 0.014, 0.04, 0.106),
      new THREE.Vector3(side * 0.038, 0.048, 0.102),
      new THREE.Vector3(side * 0.064, 0.038, 0.088),
    ]);
    headGroup.add(
      new THREE.Mesh(new THREE.TubeGeometry(browCurve, 10, 0.0052, 6, false), hairMat)
    );

    // Ears + Antique Brass Kundala earrings
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.028, 10, 8), skinMat);
    ear.scale.set(0.55, 1.15, 0.82);
    ear.position.set(side * 0.108, -0.005, -0.006);
    headGroup.add(ear);

    const kundala = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.007, 7, 14), antiqueBrassMat);
    kundala.rotation.y = Math.PI / 2;
    kundala.position.set(side * 0.118, -0.044, -0.006);
    headGroup.add(kundala);

    // Thick flowing slate-charcoal Vanara cheek ruff & side warrior hair locks
    const cheekRuff = new THREE.Mesh(new THREE.SphereGeometry(0.056, 12, 10), hairMat);
    cheekRuff.scale.set(0.75, 1.32, 0.92);
    cheekRuff.position.set(side * 0.095, -0.022, 0.01);
    headGroup.add(cheekRuff);

    const lock = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.012, 0.24, 8), hairMat);
    lock.position.set(side * 0.098, -0.1, -0.045);
    lock.rotation.z = side * 0.18;
    lock.rotation.x = 0.16;
    headGroup.add(lock);
  });

  // Sculpted nose & serene rose lips
  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.02, 10, 8), skinMat);
  nose.scale.set(1.15, 0.88, 1.28);
  nose.position.set(0, -0.018, 0.118);
  headGroup.add(nose);

  const upperLip = new THREE.Mesh(new THREE.TorusGeometry(0.024, 0.006, 6, 12, Math.PI), lipMat);
  upperLip.rotation.z = Math.PI;
  upperLip.position.set(0, -0.049, 0.112);
  headGroup.add(upperLip);

  const lowerLip = new THREE.Mesh(new THREE.SphereGeometry(0.022, 10, 8), lipMat);
  lowerLip.scale.set(1.18, 0.36, 0.55);
  lowerLip.position.set(0, -0.06, 0.112);
  headGroup.add(lowerLip);

  // Full flowing slate-charcoal Monk Warrior beard framing chin
  const beardCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.088, -0.024, 0.022),
    new THREE.Vector3(-0.056, -0.084, 0.072),
    new THREE.Vector3(0, -0.106, 0.096),
    new THREE.Vector3(0.056, -0.084, 0.072),
    new THREE.Vector3(0.088, -0.024, 0.022),
  ]);
  headGroup.add(
    new THREE.Mesh(new THREE.TubeGeometry(beardCurve, 18, 0.018, 7, false), hairMat)
  );

  // Bold sacred saffron-vermilion Sindoor Tilak
  const tilak = new THREE.Mesh(new THREE.BoxGeometry(0.013, 0.042, 0.01), sindoorMat);
  tilak.position.set(0, 0.062, 0.108);
  headGroup.add(tilak);

  // Thick cranial hair cap + flowing back monk-warrior mane + authentic tied Jata Topknot!
  const hairCap = new THREE.Mesh(
    new THREE.SphereGeometry(0.118, 18, 14, 0, Math.PI * 2, 0, Math.PI * 0.58),
    hairMat
  );
  hairCap.scale.set(1.02, 1.08, 1.04);
  hairCap.position.set(0, 0.026, -0.022);
  headGroup.add(hairCap);

  const backMane = new THREE.Mesh(new THREE.SphereGeometry(0.11, 14, 12), hairMat);
  backMane.scale.set(1.02, 1.24, 0.92);
  backMane.position.set(0, -0.02, -0.06);
  headGroup.add(backMane);

  // Authentic tied Monk-Warrior Jata topknot wrapped with saffron ribbon & rudraksha ring
  const jataRing = new THREE.Mesh(new THREE.TorusGeometry(0.052, 0.014, 7, 16), saffronMat);
  jataRing.rotation.x = Math.PI / 2;
  jataRing.position.set(0, 0.145, -0.025);
  headGroup.add(jataRing);

  const jataBun = new THREE.Mesh(new THREE.SphereGeometry(0.062, 14, 12), hairMat);
  jataBun.scale.set(0.96, 1.18, 0.96);
  jataBun.position.set(0, 0.185, -0.032);
  headGroup.add(jataBun);

  for (let r = 0; r < 10; r++) {
    const a = (r / 10) * Math.PI * 2;
    const bead = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), rudrakshaMat);
    bead.position.set(Math.sin(a) * 0.054, 0.148, -0.025 + Math.cos(a) * 0.054);
    headGroup.add(bead);
  }

  // ── 4. HEAVY MUSCULAR RIGGED ARMS + RUDRAKSHA WRISTLETS & MONK WRAPS ──
  const buildArm = (xOff: number, isLeft: boolean) => {
    const armPivot = new THREE.Group();
    armPivot.position.set(xOff, 0.56, 0);
    const side = isLeft ? -1 : 1;

    // Massive deltoid shoulder cap
    const deltoid = new THREE.Mesh(new THREE.SphereGeometry(0.082, 14, 12), skinMat);
    deltoid.position.set(side * 0.008, -0.005, 0);
    deltoid.castShadow = true;
    armPivot.add(deltoid);

    const upperArm = new THREE.Mesh(
      createAnatomicalLoft(0.3, [
        [0.0, 0.068, 0.074, 0, 0],
        [0.24, 0.076, 0.082, side * 0.005, 0.002],
        [0.6, 0.072, 0.08, 0, 0.006],
        [1.0, 0.048, 0.052, 0, 0],
      ]),
      skinMat
    );
    upperArm.castShadow = true;
    upperArm.receiveShadow = true;
    armPivot.add(upperArm);

    // Rudraksha Bajubandh upper-arm band
    for (let b = 0; b < 10; b++) {
      const a = (b / 10) * Math.PI * 2;
      const bead = new THREE.Mesh(new THREE.SphereGeometry(0.011, 6, 6), rudrakshaMat);
      bead.position.set(Math.sin(a) * 0.075, -0.125, Math.cos(a) * 0.08);
      armPivot.add(bead);
    }

    const elbowPivot = new THREE.Group();
    elbowPivot.position.set(0, -0.295, 0);
    armPivot.add(elbowPivot);

    elbowPivot.add(new THREE.Mesh(new THREE.SphereGeometry(0.05, 12, 10), skinMat));

    const forearm = new THREE.Mesh(
      createAnatomicalLoft(0.28, [
        [0.0, 0.048, 0.052, 0, 0],
        [0.28, 0.062, 0.068, 0, 0.004],
        [0.86, 0.038, 0.042, 0, 0],
        [1.0, 0.036, 0.038, 0, 0],
      ]),
      skinMat
    );
    forearm.castShadow = true;
    forearm.receiveShadow = true;
    elbowPivot.add(forearm);

    // Wrapped saffron monk wrist guard + rudraksha bracelet
    const wristWrap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.046, 0.042, 0.09, 12),
      saffronMat
    );
    wristWrap.position.y = -0.21;
    elbowPivot.add(wristWrap);

    const wristRing = new THREE.Mesh(
      new THREE.TorusGeometry(0.045, 0.01, 6, 12),
      antiqueBrassMat
    );
    wristRing.rotation.x = Math.PI / 2;
    wristRing.position.y = -0.165;
    elbowPivot.add(wristRing);

    // Strong muscular fist/hand
    const palm = new THREE.Mesh(new THREE.BoxGeometry(0.072, 0.092, 0.052), skinMat);
    palm.position.set(0, -0.29, 0.006);
    elbowPivot.add(palm);

    const handAnchor = new THREE.Object3D();
    handAnchor.position.set(isLeft ? 0.01 : -0.01, -0.295, 0.035);
    elbowPivot.add(handAnchor);

    return { armPivot, elbowPivot, handAnchor };
  };

  const leftArmRig = buildArm(-0.285, true);
  const rightArmRig = buildArm(0.285, false);
  torso.add(leftArmRig.armPivot, rightArmRig.armPivot);

  // Heavy forged antique-brass Monk-Warrior Gada in right hand
  const meleeWeaponGroup = createMonkWarriorGada(
    antiqueBrassMat,
    darkIronMat,
    saffronMat,
    rudrakshaMat
  );
  meleeWeaponGroup.position.set(-0.012, -0.29, 0.045);
  meleeWeaponGroup.rotation.x = Math.PI * 0.44;
  rightArmRig.elbowPivot.add(meleeWeaponGroup);

  // Imposing heroic monk-warrior stature (~2.02m matching scene-2.gltf ratios)
  root.scale.setScalar(HANUMAN_WARRIOR_SCALE);

  return {
    root,
    leftLeg: leftLegRig.legPivot,
    rightLeg: rightLegRig.legPivot,
    leftKnee: leftLegRig.kneePivot,
    rightKnee: rightLegRig.kneePivot,
    leftAnkle: leftLegRig.anklePivot,
    rightAnkle: rightLegRig.anklePivot,
    leftArm: leftArmRig.armPivot,
    rightArm: rightArmRig.armPivot,
    leftElbow: leftArmRig.elbowPivot,
    rightElbow: rightArmRig.elbowPivot,
    torso,
    headGroup,
    leftHandAnchor: leftArmRig.handAnchor,
    rightHandAnchor: rightArmRig.handAnchor,
    centerPleat,
    waistWrap,
    capePivot,
    tailSegments,
    meleeWeaponGroup,
    heroAuraMesh,
    contactShadow,
  };
}
