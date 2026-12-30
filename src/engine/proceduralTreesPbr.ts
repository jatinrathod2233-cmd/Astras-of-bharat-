import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { getProceduralPbrBank } from './proceduralPbr';

/**
 * Realistic 3D PBR Tree Builder, Botanical Alpha-Cutout Foliage Library,
 * Shared GPU Dynamic Wind System (via onBeforeCompile), and Atmospheric
 * Drifting Wind Leaves / Pollen Motes.
 *
 * Replaces all toy sphere/cone/dodecahedron trees across the game with
 * multi-branch organic trunks, flared root buttresses, tiered pine needle
 * boughs, crossed botanical leaf-cluster cards, and V-folded banana fronds —
 * driven by traveling GPU wind gusts at zero CPU per-tree matrix cost!
 */

export const WIND_UNIFORMS = {
  uWindTime: { value: 0 },
  uWindStrength: { value: 1.0 },
  uWindDir: { value: new THREE.Vector2(0.86, 0.51).normalize() },
};

/**
 * Advances global traveling wind gusts once per frame (zero GC, zero CPU traversal).
 */
export function updateGlobalWind(elapsedSec: number): void {
  WIND_UNIFORMS.uWindTime.value = elapsedSec;
  // Natural undulating monsoon/mountain breeze gusts
  const gust =
    0.72 +
    Math.sin(elapsedSec * 0.34) * 0.28 +
    Math.sin(elapsedSec * 0.79 + 1.4) * 0.16 +
    Math.sin(elapsedSec * 0.14 + 0.5) * 0.12;
  WIND_UNIFORMS.uWindStrength.value = Math.max(0.32, Math.min(1.45, gust));
  const ang = 0.54 + Math.sin(elapsedSec * 0.08) * 0.22;
  WIND_UNIFORMS.uWindDir.value.set(Math.cos(ang), Math.sin(ang));
}

export interface DynamicWindOptions {
  /** 'TRUNK' (heavy lower-locked bend), 'CANOPY' (gust sway + leaf flutter), 'GRASS' (agile ground wave) */
  mode: 'TRUNK' | 'CANOPY' | 'GRASS';
  /** Local Y below which vertices stay 100% locked to the ground */
  baseY: number;
  /** Height span over which sway ramps from 0 -> 1 */
  heightSpan: number;
  /** Peak horizontal sway amplitude in local meters */
  swayAmp: number;
  /** High-frequency outer leaf flutter amplitude */
  flutterAmp?: number;
  /** Wave frequency multiplier */
  speed?: number;
}

/**
 * Attaches GPU vertex-shader wind displacement directly onto any PBR MeshStandardMaterial
 * via onBeforeCompile while preserving shadows, PBR lighting, normal maps & fog.
 * Works seamlessly on both regular Mesh and InstancedMesh!
 */
export function attachDynamicWindShader(
  mat: THREE.MeshStandardMaterial,
  opts: DynamicWindOptions
): THREE.MeshStandardMaterial {
  const flutter = opts.flutterAmp ?? (opts.mode === 'CANOPY' ? 0.085 : opts.mode === 'GRASS' ? 0.04 : 0.0);
  const speed = opts.speed ?? (opts.mode === 'GRASS' ? 2.6 : 1.55);
  const cacheKey = `wind_${opts.mode}_${opts.baseY.toFixed(2)}_${opts.heightSpan.toFixed(2)}_${opts.swayAmp.toFixed(3)}_${flutter.toFixed(3)}_${speed.toFixed(2)}`;

  mat.customProgramCacheKey = () => cacheKey;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uWindTime = WIND_UNIFORMS.uWindTime;
    shader.uniforms.uWindStrength = WIND_UNIFORMS.uWindStrength;
    shader.uniforms.uWindDir = WIND_UNIFORMS.uWindDir;

    shader.vertexShader =
      `uniform float uWindTime;\nuniform float uWindStrength;\nuniform vec2 uWindDir;\n` +
      shader.vertexShader;

    const windSnippet = `
      #include <begin_vertex>
      {
        vec3 _windOrigin = vec3(modelMatrix[3].xyz);
        #ifdef USE_INSTANCING
          _windOrigin = (modelMatrix * vec4(instanceMatrix[3].xyz, 1.0)).xyz;
        #endif
        float _hNorm = clamp((position.y - (${opts.baseY.toFixed(3)})) / (${Math.max(0.25, opts.heightSpan).toFixed(3)}), 0.0, 1.0);
        float _bendWeight = _hNorm * _hNorm;
        float _phase = dot(_windOrigin.xz, vec2(0.11, 0.09)) + uWindTime * (${speed.toFixed(3)});
        float _gustWave = sin(_phase) + 0.45 * sin(_phase * 1.83 + 1.3 + _windOrigin.x * 0.04);
        float _sway = _gustWave * (${opts.swayAmp.toFixed(4)}) * uWindStrength * _bendWeight;
        transformed.x += uWindDir.x * _sway;
        transformed.z += uWindDir.y * _sway;
        transformed.y -= abs(_sway) * 0.08;
        ${
          flutter > 0.001
            ? `
        float _edgeDist = length(position.xz);
        float _fPhase = uWindTime * (${(speed * 2.4).toFixed(3)}) + dot(position, vec3(2.3, 1.7, 2.1)) + _windOrigin.z * 0.27;
        float _fl = sin(_fPhase) * cos(_fPhase * 0.67 + 0.8) * (${flutter.toFixed(4)}) * uWindStrength * clamp(_edgeDist * 0.45, 0.15, 1.0) * _hNorm;
        transformed.x += _fl;
        transformed.y += _fl * 0.55;
        transformed.z += _fl * 0.72;
        `
            : ''
        }
      }
    `;

    shader.vertexShader = shader.vertexShader.replace('#include <begin_vertex>', windSnippet);
  };

  mat.userData.__skipUniversalPbr = true;
  mat.needsUpdate = true;
  return mat;
}

function makeRng(seed: number): () => number {
  let s = Math.max(1, seed | 0);
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function normalizeGeoForMerge(geo: THREE.BufferGeometry): THREE.BufferGeometry {
  const g = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!g.attributes.normal) g.computeVertexNormals();
  if (!g.attributes.uv) {
    const count = g.attributes.position.count;
    g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(count * 2), 2));
  }
  // Keep strictly position, normal, uv so mergeGeometries never fails on mismatched attributes
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  return g;
}

function safeMerge(parts: THREE.BufferGeometry[]): THREE.BufferGeometry {
  const clean = parts.map(normalizeGeoForMerge);
  const merged = mergeGeometries(clean, false);
  for (const c of clean) c.dispose();
  if (!merged) {
    throw new Error('Failed to merge procedural 3D tree geometry parts.');
  }
  // Guard against any non-finite float entering GPU buffers or bounding spheres
  for (const attrName of ['position', 'normal', 'uv'] as const) {
    const attr = merged.attributes[attrName] as THREE.BufferAttribute | undefined;
    if (!attr) continue;
    const arr = attr.array as Float32Array;
    for (let i = 0; i < arr.length; i++) {
      if (!Number.isFinite(arr[i])) arr[i] = 0;
    }
    attr.needsUpdate = true;
  }
  merged.computeVertexNormals();
  merged.computeBoundingSphere();
  return merged;
}

/* ============================================================================
 *  BOTANICAL ALPHA-CUTOUT PBR TEXTURES (Broadleaf, Pine Bough, Banana Frond)
 * ============================================================================ */

export interface BotanicalFoliageTextures {
  broadleafMap: THREE.CanvasTexture;
  broadleafNormal: THREE.CanvasTexture;
  pineBoughMap: THREE.CanvasTexture;
  pineBoughNormal: THREE.CanvasTexture;
  bananaLeafMap: THREE.CanvasTexture;
  bananaLeafNormal: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  dispose: () => void;
}

function buildNormalFromCanvasAlpha(
  canvas: HTMLCanvasElement,
  strength = 1.6
): THREE.CanvasTexture {
  const size = canvas.width;
  const ctx = canvas.getContext('2d')!;
  const src = ctx.getImageData(0, 0, size, size).data;
  const outC = document.createElement('canvas');
  outC.width = size;
  outC.height = size;
  const octx = outC.getContext('2d')!;
  const img = octx.createImageData(size, size);
  const dst = img.data;

  const sampleH = (x: number, y: number) => {
    const cx = Math.max(0, Math.min(size - 1, x));
    const cy = Math.max(0, Math.min(size - 1, y));
    const o = (cy * size + cx) * 4;
    if (src[o + 3] < 20) return 0;
    return (src[o] * 0.25 + src[o + 1] * 0.6 + src[o + 2] * 0.15) / 255;
  };

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const dx = sampleH(x + 1, y) - sampleH(x - 1, y);
      const dy = sampleH(x, y + 1) - sampleH(x, y - 1);
      const nx = -dx * strength;
      const ny = -dy * strength;
      const inv = 1 / Math.sqrt(nx * nx + ny * ny + 1);
      const o = (y * size + x) * 4;
      dst[o] = Math.round((nx * inv * 0.5 + 0.5) * 255);
      dst[o + 1] = Math.round((ny * inv * 0.5 + 0.5) * 255);
      dst[o + 2] = Math.round((inv * 0.5 + 0.5) * 255);
      dst[o + 3] = 255;
    }
  }
  octx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(outC);
  tex.colorSpace = THREE.NoColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

let _cachedBotanical: BotanicalFoliageTextures | null = null;

export function getBotanicalFoliageTextures(): BotanicalFoliageTextures {
  if (_cachedBotanical) return _cachedBotanical;
  const rng = makeRng(77129);
  const size = 256;

  // 1. BROADLEAF BOTANICAL BRANCH CLUSTER (rich layered leaves + central dark woody twig)
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bctx = bCanvas.getContext('2d')!;
  bctx.clearRect(0, 0, size, size);

  // Branch twig skeleton
  bctx.strokeStyle = '#3e2918';
  bctx.lineCap = 'round';
  bctx.lineWidth = 7;
  bctx.beginPath();
  bctx.moveTo(size * 0.5, size * 0.96);
  bctx.quadraticCurveTo(size * 0.48, size * 0.55, size * 0.51, size * 0.22);
  bctx.stroke();
  const twigs = [
    [0.5, 0.78, 0.22, 0.58],
    [0.5, 0.75, 0.78, 0.56],
    [0.49, 0.56, 0.18, 0.34],
    [0.5, 0.52, 0.82, 0.32],
  ];
  bctx.lineWidth = 4;
  for (const [x0, y0, x1, y1] of twigs) {
    bctx.beginPath();
    bctx.moveTo(size * x0, size * y0);
    bctx.lineTo(size * x1, size * y1);
    bctx.stroke();
  }

  const drawOvalLeaf = (
    ctx: CanvasRenderingContext2D,
    cx: number,
    cy: number,
    len: number,
    wid: number,
    ang: number,
    shade: number
  ) => {
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(ang);
    // Warm-cool botanical gradient (deep shaded interior -> sunlit lime tip!)
    const g = ctx.createLinearGradient(-len * 0.5, 0, len, 0);
    if (shade > 0.68) {
      g.addColorStop(0, '#2c6b22');
      g.addColorStop(0.5, '#4d9c34');
      g.addColorStop(1, '#85d14f');
    } else if (shade > 0.34) {
      g.addColorStop(0, '#21541b');
      g.addColorStop(0.55, '#3b7f29');
      g.addColorStop(1, '#64b23c');
    } else {
      g.addColorStop(0, '#163a14');
      g.addColorStop(0.65, '#275d1f');
      g.addColorStop(1, '#3e842c');
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.moveTo(-len * 0.15, 0);
    ctx.bezierCurveTo(len * 0.18, -wid, len * 0.72, -wid * 0.85, len, 0);
    ctx.bezierCurveTo(len * 0.72, wid * 0.85, len * 0.18, wid, -len * 0.15, 0);
    ctx.fill();

    // Central crisp midrib vein + tiny lateral veins
    ctx.strokeStyle = shade > 0.6 ? 'rgba(210, 245, 148, 0.55)' : 'rgba(130, 195, 92, 0.35)';
    ctx.lineWidth = Math.max(0.9, len * 0.045);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(len * 0.84, 0);
    ctx.stroke();
    ctx.restore();
  };

  for (let i = 0; i < 64; i++) {
    const t = i / 64;
    const rad = (0.1 + rng() * 0.35) * size;
    const a = rng() * Math.PI * 2;
    const lx = size * 0.5 + Math.cos(a) * rad;
    const ly = size * 0.46 + Math.sin(a) * rad * 0.92;
    const dist = Math.hypot(lx - size * 0.5, ly - size * 0.46) / (size * 0.48);
    if (dist > 0.94) continue;
    const len = 32 + rng() * 24;
    const wid = len * (0.34 + rng() * 0.12);
    const leafAng = Math.atan2(ly - size * 0.62, lx - size * 0.5) + (rng() - 0.5) * 0.9;
    drawOvalLeaf(bctx, lx, ly, len, wid, leafAng, t);
  }

  const broadleafMap = new THREE.CanvasTexture(bCanvas);
  broadleafMap.colorSpace = THREE.SRGBColorSpace;
  broadleafMap.generateMipmaps = true;
  broadleafMap.minFilter = THREE.LinearMipmapLinearFilter;
  broadleafMap.magFilter = THREE.LinearFilter;
  const broadleafNormal = buildNormalFromCanvasAlpha(bCanvas, 2.2);

  // 2. PINE NEEDLE BOUGH CLUSTER (Himalayan Deodar / Cedar evergreen needle sprays!)
  const pCanvas = document.createElement('canvas');
  pCanvas.width = size;
  pCanvas.height = size;
  const pctx = pCanvas.getContext('2d')!;
  pctx.clearRect(0, 0, size, size);

  pctx.strokeStyle = '#3b281a';
  pctx.lineWidth = 7;
  pctx.lineCap = 'round';
  pctx.beginPath();
  pctx.moveTo(size * 0.5, size * 0.98);
  pctx.lineTo(size * 0.5, size * 0.08);
  pctx.stroke();

  const drawNeedleFan = (cx: number, cy: number, spreadAng: number, scale: number, shade: number) => {
    const needles = 22;
    for (let k = 0; k < needles; k++) {
      const f = (k / (needles - 1)) * 2 - 1;
      const a = spreadAng + f * 1.15;
      const len = (28 + (1 - Math.abs(f)) * 26) * scale;
      pctx.strokeStyle =
        shade > 0.6
          ? `rgba(${42 + Math.round(shade * 32)}, ${104 + Math.round(shade * 48)}, ${42 + Math.round(shade * 18)}, 0.95)`
          : `rgba(${22 + Math.round(shade * 26)}, ${64 + Math.round(shade * 42)}, ${30 + Math.round(shade * 16)}, 0.96)`;
      pctx.lineWidth = 2.6 + (1 - Math.abs(f)) * 1.4;
      pctx.beginPath();
      pctx.moveTo(cx, cy);
      pctx.lineTo(cx + Math.cos(a) * len, cy + Math.sin(a) * len);
      pctx.stroke();
    }
  };

  for (let row = 0; row < 6; row++) {
    const y = size * (0.86 - row * 0.13);
    const sc = 1.05 - row * 0.11;
    const shade = 0.25 + (row / 5) * 0.72;
    drawNeedleFan(size * 0.5, y, -Math.PI * 0.85, sc, shade);
    drawNeedleFan(size * 0.5, y, -Math.PI * 0.15, sc, shade);
    drawNeedleFan(size * 0.5, y - 6, -Math.PI * 0.5, sc * 0.9, shade + 0.1);
  }

  const pineBoughMap = new THREE.CanvasTexture(pCanvas);
  pineBoughMap.colorSpace = THREE.SRGBColorSpace;
  pineBoughMap.generateMipmaps = true;
  pineBoughMap.minFilter = THREE.LinearMipmapLinearFilter;
  pineBoughMap.magFilter = THREE.LinearFilter;
  const pineBoughNormal = buildNormalFromCanvasAlpha(pCanvas, 2.0);

  // 3. TROPICAL BANANA FROND TEXTURE (midrib + crisp parallel transverse veins + subtle wind tears)
  const blCanvas = document.createElement('canvas');
  blCanvas.width = 128;
  blCanvas.height = 256;
  const blCtx = blCanvas.getContext('2d')!;
  const grad = blCtx.createLinearGradient(0, 0, 128, 0);
  grad.addColorStop(0, '#2a6f20');
  grad.addColorStop(0.46, '#4ca334');
  grad.addColorStop(0.5, '#8cd656'); // bright midrib highlight
  grad.addColorStop(0.54, '#4ca334');
  grad.addColorStop(1, '#2a6f20');
  blCtx.fillStyle = grad;
  blCtx.fillRect(0, 0, 128, 256);

  // Parallel botanical leaf veins
  blCtx.strokeStyle = 'rgba(22, 68, 18, 0.34)';
  blCtx.lineWidth = 1.4;
  for (let y = 0; y < 256; y += 6) {
    blCtx.beginPath();
    blCtx.moveTo(64, y);
    blCtx.lineTo(0, y - 10);
    blCtx.moveTo(64, y);
    blCtx.lineTo(128, y - 10);
    blCtx.stroke();
  }
  const bananaLeafMap = new THREE.CanvasTexture(blCanvas);
  bananaLeafMap.colorSpace = THREE.SRGBColorSpace;
  bananaLeafMap.generateMipmaps = true;
  const bananaLeafNormal = buildNormalFromCanvasAlpha(blCanvas, 1.5);

  const pbrBank = getProceduralPbrBank(4);
  const roughnessMap = pbrBank.packs.FOLIAGE.roughnessMap;

  const dispose = () => {
    broadleafMap.dispose();
    broadleafNormal.dispose();
    pineBoughMap.dispose();
    pineBoughNormal.dispose();
    bananaLeafMap.dispose();
    bananaLeafNormal.dispose();
    _cachedBotanical = null;
  };

  _cachedBotanical = {
    broadleafMap,
    broadleafNormal,
    pineBoughMap,
    pineBoughNormal,
    bananaLeafMap,
    bananaLeafNormal,
    roughnessMap,
    dispose,
  };
  return _cachedBotanical;
}

/* ============================================================================
 *  REALISTIC 3D PROCEDURAL TREE GEOMETRIES (Branching Trunks + Layered Boughs)
 * ============================================================================ */

function buildTaperedBranchTube(
  points: THREE.Vector3[],
  rStart: number,
  rEnd: number,
  tubularSegs: number,
  radialSegs: number
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(points);
  const frames = curve.computeFrenetFrames(tubularSegs, false);
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const pt = new THREE.Vector3();
  const n = new THREE.Vector3();
  for (let i = 0; i <= tubularSegs; i++) {
    const t = i / tubularSegs;
    curve.getPointAt(t, pt);
    // Natural organic flare at root collar + smooth taper to branch tip
    const r = rStart + (rEnd - rStart) * Math.pow(t, 0.85);
    const N = frames.normals[i];
    const B = frames.binormals[i];
    for (let j = 0; j <= radialSegs; j++) {
      const v = (j / radialSegs) * Math.PI * 2;
      const sin = Math.sin(v);
      const cos = -Math.cos(v);
      n.set(
        cos * N.x + sin * B.x,
        cos * N.y + sin * B.y,
        cos * N.z + sin * B.z
      ).normalize();
      positions.push(pt.x + r * n.x, pt.y + r * n.y, pt.z + r * n.z);
      normals.push(n.x, n.y, n.z);
      uvs.push(j / radialSegs, t * 2.5);
    }
  }

  const row = radialSegs + 1;
  for (let i = 0; i < tubularSegs; i++) {
    for (let j = 0; j < radialSegs; j++) {
      const a = i * row + j;
      const b = (i + 1) * row + j;
      const c = (i + 1) * row + (j + 1);
      const d = i * row + (j + 1);
      indices.push(a, b, d, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  return geo;
}

function createCuppedLeafCardGeo(w: number, h: number): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(w, h, 2, 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    // Gentle organic cup & arch so cards look full and 3D from EVERY angle!
    const zCurve = -(x * x) * 0.08 - (y * y) * 0.06;
    pos.setZ(i, zCurve);
  }
  geo.computeVertexNormals();
  return geo;
}

export interface BroadleafTreeSpec {
  height: number;
  baseRadius: number;
  crownSpread: number;
  branchCount: number;
  rootButtresses?: number;
  seed: number;
  cardScale?: number;
  cardsPerBranch?: number;
  /** Optional deep ground anchor below y=0 for steep mountain slopes */
  rootSink?: number;
}

/**
 * Generates a realistic multi-branch 3D PBR Broadleaf Tree (trunk + root buttresses + curved primary limbs)
 * AND a matching layered botanical alpha-cutout leaf-cluster crown centered on the actual branch tips!
 */
export function buildRealisticBroadleafTreeGeos(spec: BroadleafTreeSpec): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
  branchTips: THREE.Vector3[];
} {
  const rng = makeRng(spec.seed);
  const sink = spec.rootSink ?? 0.45;
  const h = spec.height;
  const trunkParts: THREE.BufferGeometry[] = [];
  const crownParts: THREE.BufferGeometry[] = [];
  const branchTips: THREE.Vector3[] = [];

  // Gently curving primary trunk from flared root base to crown fork
  const bendX = (rng() - 0.5) * spec.crownSpread * 0.16;
  const bendZ = (rng() - 0.5) * spec.crownSpread * 0.16;
  const forkY = h * 0.46;
  trunkParts.push(
    buildTaperedBranchTube(
      [
        new THREE.Vector3(0, -sink, 0),
        new THREE.Vector3(bendX * 0.3, h * 0.18, bendZ * 0.3),
        new THREE.Vector3(bendX, forkY, bendZ),
        new THREE.Vector3(bendX * 1.15, h * 0.7, bendZ * 1.15),
      ],
      spec.baseRadius,
      spec.baseRadius * 0.34,
      6,
      7
    )
  );

  // Flared organic root buttresses anchoring firmly into terrain
  const roots = spec.rootButtresses ?? 4;
  for (let r = 0; r < roots; r++) {
    const a = (r / roots) * Math.PI * 2 + (rng() - 0.5) * 0.4;
    trunkParts.push(
      buildTaperedBranchTube(
        [
          new THREE.Vector3(Math.cos(a) * spec.baseRadius * 0.35, h * 0.15, Math.sin(a) * spec.baseRadius * 0.35),
          new THREE.Vector3(Math.cos(a) * spec.baseRadius * 1.25, h * 0.02, Math.sin(a) * spec.baseRadius * 1.25),
          new THREE.Vector3(Math.cos(a) * spec.baseRadius * 1.85, -sink, Math.sin(a) * spec.baseRadius * 1.85),
        ],
        spec.baseRadius * 0.36,
        spec.baseRadius * 0.14,
        3,
        5
      )
    );
  }

  // Diverging curved primary branches radiating organically into the crown
  const cardSz = spec.cardScale ?? spec.crownSpread * 0.85;
  const perBranch = spec.cardsPerBranch ?? 4;
  const baseCard = createCuppedLeafCardGeo(cardSz, cardSz * 0.92);

  const addLeafClusterAt = (center: THREE.Vector3, scaleMul: number) => {
    for (let c = 0; c < perBranch; c++) {
      const card = baseCard.clone();
      const s = scaleMul * (0.8 + rng() * 0.4);
      card.scale(s, s, s);
      card.rotateX(-0.5 + (rng() - 0.5) * 1.3);
      card.rotateZ((rng() - 0.5) * 0.85);
      card.rotateY((c / perBranch) * Math.PI * 2 + rng() * 0.7);
      card.translate(
        center.x + (rng() - 0.5) * cardSz * 0.42,
        center.y + (rng() - 0.5) * cardSz * 0.28,
        center.z + (rng() - 0.5) * cardSz * 0.42
      );
      crownParts.push(card);
    }
  };

  for (let b = 0; b < spec.branchCount; b++) {
    const a = (b / spec.branchCount) * Math.PI * 2 + (rng() - 0.5) * 0.35;
    const startY = h * (0.34 + rng() * 0.22);
    const out = spec.crownSpread * (0.58 + rng() * 0.36);
    const tipY = h * (0.64 + rng() * 0.28);
    const start = new THREE.Vector3(bendX * 0.85, startY, bendZ * 0.85);
    const mid = new THREE.Vector3(
      start.x + Math.cos(a) * out * 0.54,
      (startY + tipY) * 0.52 + 0.15,
      start.z + Math.sin(a) * out * 0.54
    );
    const tip = new THREE.Vector3(
      start.x + Math.cos(a) * out,
      tipY,
      start.z + Math.sin(a) * out
    );
    trunkParts.push(
      buildTaperedBranchTube([start, mid, tip], spec.baseRadius * 0.34, spec.baseRadius * 0.08, 4, 5)
    );
    branchTips.push(tip);
    addLeafClusterAt(tip, 1.0);
  }

  // Upper crown apex cluster
  const apex = new THREE.Vector3(bendX * 1.1, h * 0.92, bendZ * 1.1);
  branchTips.push(apex);
  addLeafClusterAt(apex, 1.18);
  baseCard.dispose();

  return {
    trunkGeo: safeMerge(trunkParts),
    crownGeo: safeMerge(crownParts),
    branchTips,
  };
}

/**
 * Generates a realistic Himalayan Deodar / Cedar Pine Conifer:
 *  - Tapered rough trunk anchored deep for mountain slopes + subtle bend
 *  - 5 tiered whorls of drooping, arched, outward-radiating alpha-cutout pine needle boughs!
 *  (Completely replaces the toy 3-stacked-cone pine trees!)
 */
export function buildRealisticPineConiferGeos(seed = 505): {
  trunkGeo: THREE.BufferGeometry;
  crownGeo: THREE.BufferGeometry;
} {
  const rng = makeRng(seed);
  const trunkParts: THREE.BufferGeometry[] = [];
  const crownParts: THREE.BufferGeometry[] = [];

  const h = 9.8;
  trunkParts.push(
    buildTaperedBranchTube(
      [
        new THREE.Vector3(0, -0.75, 0),
        new THREE.Vector3((rng() - 0.5) * 0.18, h * 0.35, (rng() - 0.5) * 0.18),
        new THREE.Vector3((rng() - 0.5) * 0.12, h * 0.72, (rng() - 0.5) * 0.12),
        new THREE.Vector3(0, h, 0),
      ],
      0.42,
      0.06,
      6,
      7
    )
  );

  // Subtle curved drooping bough frond card (origin at stem attachment)
  const makeBoughCard = (len: number, wid: number) => {
    const geo = new THREE.PlaneGeometry(wid, len, 2, 3);
    geo.translate(0, len * 0.5, 0);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const y = pos.getY(i);
      const t = Math.max(0, Math.min(1, y / len));
      const droop = Math.pow(t, 1.55) * len * 0.34;
      const cup = Math.abs(pos.getX(i)) * 0.18;
      pos.setXYZ(i, pos.getX(i), Math.max(0, pos.getY(i)), -droop - cup);
    }
    geo.computeVertexNormals();
    return geo;
  };

  // 5 graceful drooping whorls tapering upward into a sunlit conifer spire
  const tiers = [
    { y: 3.1, count: 6, len: 3.25, wid: 2.25, tilt: 1.32 },
    { y: 4.7, count: 6, len: 2.75, wid: 1.95, tilt: 1.24 },
    { y: 6.2, count: 5, len: 2.25, wid: 1.65, tilt: 1.12 },
    { y: 7.55, count: 5, len: 1.72, wid: 1.32, tilt: 0.96 },
    { y: 8.75, count: 4, len: 1.22, wid: 0.96, tilt: 0.74 },
  ];

  for (let ti = 0; ti < tiers.length; ti++) {
    const tier = tiers[ti];
    for (let k = 0; k < tier.count; k++) {
      const ang = (k / tier.count) * Math.PI * 2 + ti * 0.55 + (rng() - 0.5) * 0.25;
      const bough = makeBoughCard(tier.len, tier.wid);
      bough.rotateX(tier.tilt + (rng() - 0.5) * 0.1);
      bough.rotateY(ang);
      bough.translate(0, tier.y + (rng() - 0.5) * 0.22, 0);
      crownParts.push(bough);
    }
  }

  // Crossed top spire needle tufts
  for (let s = 0; s < 2; s++) {
    const top = makeBoughCard(1.6, 1.0);
    top.rotateY(s * Math.PI * 0.5);
    top.translate(0, 8.9, 0);
    crownParts.push(top);
  }

  return {
    trunkGeo: safeMerge(trunkParts),
    crownGeo: safeMerge(crownParts),
  };
}

/**
 * Generates an arched tropical Banana frond with realistic V-folded central midrib and drooping tip.
 */
export function buildRealisticBananaLeafGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.84, 3.6, 2, 7);
  geo.translate(0, 1.8, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / 3.6));
    const widthTaper = Math.sin(Math.pow(t, 0.72) * Math.PI * 0.94 + 0.12);
    const zArch = Math.pow(t, 1.65) * 1.48;
    const vFold = Math.abs(x) * 0.26;
    const yDroop = y * (1 - t * 0.24) - Math.pow(t, 3.0) * 0.42;
    pos.setXYZ(i, x * widthTaper, yDroop, zArch - vFold);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a realistic botanical multi-card shrub (replaces dodecahedron rock shrubs).
 */
export function buildBotanicalShrubGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const base = createCuppedLeafCardGeo(1.45, 1.25);
  for (let i = 0; i < 6; i++) {
    const c = base.clone();
    c.rotateX(-0.35 + (i % 2) * 0.4);
    c.rotateY((i / 6) * Math.PI * 2);
    c.translate(Math.cos(i * 1.1) * 0.25, 0.56 + (i % 2) * 0.12, Math.sin(i * 1.1) * 0.25);
    parts.push(c);
  }
  base.dispose();
  return safeMerge(parts);
}

/**
 * Generates arched outward-curving fern/grass blades (replaces pyramid cone tufts).
 */
export function buildBotanicalFernClumpGeo(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 5; i++) {
    const ang = (i / 5) * Math.PI * 2;
    const len = 1.05 + (i % 2) * 0.24;
    const geo = new THREE.PlaneGeometry(0.32, len, 1, 4);
    geo.translate(0, len * 0.5, 0);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let k = 0; k < pos.count; k++) {
      const y = pos.getY(k);
      const t = Math.max(0, Math.min(1, y / len));
      pos.setX(k, pos.getX(k) * (1 - t * 0.85));
      pos.setZ(k, Math.pow(t, 1.6) * 0.46);
    }
    geo.rotateY(ang);
    geo.computeVertexNormals();
    parts.push(geo);
  }
  return safeMerge(parts);
}

/* ============================================================================
 *  ATMOSPHERIC DRIFTING WIND LEAVES & POLLEN MOTES (1 Draw Call!)
 * ============================================================================ */

export interface WindLeavesAtmosphere {
  group: THREE.Group;
  update: (dt: number, elapsed: number, playerX: number, playerY: number, playerZ: number) => void;
  dispose: () => void;
}

const _leafDummy = new THREE.Object3D();

export function buildWindLeavesAtmosphere(isMobile = false): WindLeavesAtmosphere {
  const group = new THREE.Group();
  group.name = 'WIND_DRIFTING_LEAVES_ATMOSPHERE';

  const count = isMobile ? 48 : 96;
  const shape = new THREE.Shape();
  shape.moveTo(0, -0.14);
  shape.quadraticCurveTo(0.11, 0, 0, 0.16);
  shape.quadraticCurveTo(-0.11, 0, 0, -0.14);
  const geo = new THREE.ShapeGeometry(shape, 3);
  const mat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.0,
    side: THREE.DoubleSide,
  });
  mat.userData.__skipUniversalPbr = true;

  const inst = new THREE.InstancedMesh(geo, mat, count);
  inst.frustumCulled = false;
  inst.castShadow = false;
  inst.receiveShadow = false;

  const rng = makeRng(33991);
  const ox = new Float32Array(count);
  const oy = new Float32Array(count);
  const oz = new Float32Array(count);
  const phase = new Float32Array(count);
  const speed = new Float32Array(count);
  const scale = new Float32Array(count);

  const palette = [
    new THREE.Color(0x6ab04c),
    new THREE.Color(0x9bc53d),
    new THREE.Color(0xf59e0b),
    new THREE.Color(0xfcd34d),
    new THREE.Color(0x4a7c2c),
  ];

  const RADIUS = isMobile ? 34 : 46;
  for (let i = 0; i < count; i++) {
    ox[i] = (rng() - 0.5) * RADIUS * 2;
    oy[i] = 1.2 + rng() * 14;
    oz[i] = (rng() - 0.5) * RADIUS * 2;
    phase[i] = rng() * Math.PI * 2;
    speed[i] = 0.75 + rng() * 1.1;
    scale[i] = 0.7 + rng() * 0.9;
    inst.setColorAt(i, palette[i % palette.length]);
  }
  if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
  group.add(inst);

  return {
    group,
    update(dt: number, elapsed: number, playerX: number, playerY: number, playerZ: number): void {
      const safeDt = Math.min(0.05, Math.max(0.001, dt));
      const wDirX = WIND_UNIFORMS.uWindDir.value.x;
      const wDirZ = WIND_UNIFORMS.uWindDir.value.y;
      const wStr = WIND_UNIFORMS.uWindStrength.value;

      for (let i = 0; i < count; i++) {
        const sp = speed[i] * (2.6 + wStr * 2.8);
        ox[i] += wDirX * sp * safeDt + Math.sin(elapsed * 1.8 + phase[i]) * 0.45 * safeDt;
        oz[i] += wDirZ * sp * safeDt + Math.cos(elapsed * 1.4 + phase[i]) * 0.45 * safeDt;
        oy[i] -= (0.45 + 0.25 * Math.sin(elapsed * 2.2 + phase[i])) * safeDt;

        // Wrap smoothly around player bubble
        if (ox[i] - playerX > RADIUS) ox[i] -= RADIUS * 2;
        else if (ox[i] - playerX < -RADIUS) ox[i] += RADIUS * 2;
        if (oz[i] - playerZ > RADIUS) oz[i] -= RADIUS * 2;
        else if (oz[i] - playerZ < -RADIUS) oz[i] += RADIUS * 2;
        if (oy[i] < playerY + 0.3 || oy[i] > playerY + 18) {
          oy[i] = playerY + 10 + (i % 7) * 0.9;
        }

        const p = elapsed * (2.4 + speed[i]) + phase[i];
        _leafDummy.position.set(ox[i], oy[i], oz[i]);
        _leafDummy.rotation.set(Math.sin(p) * 1.3, p * 0.9, Math.cos(p * 1.2) * 1.1);
        _leafDummy.scale.setScalar(scale[i]);
        _leafDummy.updateMatrix();
        inst.setMatrixAt(i, _leafDummy.matrix);
      }
      inst.instanceMatrix.needsUpdate = true;
    },
    dispose(): void {
      geo.dispose();
      mat.dispose();
    },
  };
}
