import * as THREE from 'three';

export interface ProceduralTextures {
  sandstone: THREE.CanvasTexture;
  sandstoneNormal: THREE.CanvasTexture;
  sandstoneRoughness: THREE.CanvasTexture;
  sandstoneAO: THREE.CanvasTexture;
  avenueStone: THREE.CanvasTexture;
  avenueNormal: THREE.CanvasTexture;
  avenueRoughness: THREE.CanvasTexture;
  grassEarth: THREE.CanvasTexture;
  grassNormal: THREE.CanvasTexture;
  grassRoughness: THREE.CanvasTexture;
  water: THREE.CanvasTexture;
  waterNormal: THREE.CanvasTexture;
  waterfallFoam: THREE.CanvasTexture;
  bark: THREE.CanvasTexture;
  barkNormal: THREE.CanvasTexture;
  barkRoughness: THREE.CanvasTexture;
  banyanLeaf: THREE.CanvasTexture;
  banyanLeafNormal: THREE.CanvasTexture;
  banyanLeafRoughness: THREE.CanvasTexture;
  foliage: THREE.CanvasTexture;
  foliageNormal: THREE.CanvasTexture;
  silkGold: THREE.CanvasTexture;
  silkNormal: THREE.CanvasTexture;
  silkRoughness: THREE.CanvasTexture;
  armorMetal: THREE.CanvasTexture;
  armorNormal: THREE.CanvasTexture;
  armorRoughness: THREE.CanvasTexture;
  armorMetalness: THREE.CanvasTexture;
  royalSkin: THREE.CanvasTexture;
  royalSkinNormal: THREE.CanvasTexture;
  humanSkin: THREE.CanvasTexture;
  humanSkinNormal: THREE.CanvasTexture;
  darkBasalt: THREE.CanvasTexture;
  darkBasaltNormal: THREE.CanvasTexture;
  rockCliff: THREE.CanvasTexture;
  rockCliffNormal: THREE.CanvasTexture;
  royalEpigraph: THREE.CanvasTexture;
  royalEpigraphNormal: THREE.CanvasTexture;
  mythologyArt: THREE.CanvasTexture;
  mythologyArtNormal: THREE.CanvasTexture;
  velvetCurtain: THREE.CanvasTexture;
  velvetCurtainNormal: THREE.CanvasTexture;
  redCarpet: THREE.CanvasTexture;
  redCarpetNormal: THREE.CanvasTexture;
  redCarpetRoughness: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  setAnisotropy: (cap: number) => void;
  reuploadAll: () => void;
  getCurrentSize: () => number;
  getEstimatedVramBytes: () => number;
  downscaleStep: (
    targetMaxSize: number,
    dropSecondaryMips: boolean,
    budgetMs?: number
  ) => boolean;
  dispose: () => void;
}

export interface AsyncTextureLoadOptions {
  signal?: AbortSignal;
  onProgress?: (fraction: number, label: string) => void;
  /** Time slice budget in ms before yielding to main thread (default 6ms for 60fps mobile). */
  frameBudgetMs?: number;
  /** Target procedural texture resolution (2048 | 1024 | 512 | 256 | 128). */
  textureSize?: 2048 | 1024 | 512 | 256 | 128;
  /** Maximum anisotropic filtering cap (HIGH: up to 16, MEDIUM: 2, LOW: 1). */
  maxAnisotropy?: number;
  /** Skip mipmap generation on secondary roughness/detail maps to save GPU memory & bandwidth. */
  skipNonEssentialMipmaps?: boolean;
}

export function downscaleCanvasTextureInPlace(
  tex: THREE.CanvasTexture,
  targetMaxSize: number,
  generateMipmaps: boolean
): boolean {
  const oldCanvas = tex.image as HTMLCanvasElement | undefined;
  if (!oldCanvas || typeof oldCanvas.width !== 'number') return false;
  const curW = oldCanvas.width;
  const curH = oldCanvas.height;
  const maxDim = Math.max(curW, curH);
  let changed = false;

  if (maxDim > targetMaxSize && targetMaxSize >= 32) {
    const scale = targetMaxSize / maxDim;
    const nextW = Math.max(32, Math.round(curW * scale));
    const nextH = Math.max(32, Math.round(curH * scale));
    const newCanvas = document.createElement('canvas');
    newCanvas.width = nextW;
    newCanvas.height = nextH;
    const ctx2d = newCanvas.getContext('2d');
    if (ctx2d) {
      ctx2d.imageSmoothingEnabled = true;
      ctx2d.imageSmoothingQuality = 'high';
      ctx2d.drawImage(oldCanvas, 0, 0, nextW, nextH);
      tex.image = newCanvas;
      // Immediately release old oversized 2D backing store memory
      oldCanvas.width = 0;
      oldCanvas.height = 0;
      changed = true;
    }
  }

  if (tex.generateMipmaps !== generateMipmaps) {
    tex.generateMipmaps = generateMipmaps;
    tex.minFilter = generateMipmaps
      ? THREE.LinearMipmapLinearFilter
      : THREE.LinearFilter;
    changed = true;
  }

  if (changed) {
    tex.needsUpdate = true;
  }
  return changed;
}

function configureColorTexture(
  canvas: HTMLCanvasElement,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  clamp = false,
  generateMipmaps = true
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.wrapT = clamp ? THREE.ClampToEdgeWrapping : THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = generateMipmaps;
  tex.minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

const _u32Test = new Uint32Array([0x04030201]);
const IS_LITTLE_ENDIAN = new Uint8Array(_u32Test.buffer)[0] === 0x01;

function packRGBA(r: number, g: number, b: number, a: number): number {
  return IS_LITTLE_ENDIAN
    ? ((a << 24) | (b << 16) | (g << 8) | r) >>> 0
    : ((r << 24) | (g << 16) | (b << 8) | a) >>> 0;
}

function clampByte(v: number): number {
  return v <= 0 ? 0 : v >= 255 ? 255 : v | 0;
}

function buildNormalMapFromHeight(
  heightData: Float32Array,
  size: number,
  strength: number,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  generateMipmaps = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d32 = new Uint32Array(img.data.buffer);
  const mask = size - 1;
  const isPow2 = (size & mask) === 0;

  for (let y = 0; y < size; y++) {
    const yPrev = (isPow2 ? (y - 1) & mask : (y - 1 + size) % size) * size;
    const yCurr = y * size;
    const yNext = (isPow2 ? (y + 1) & mask : (y + 1) % size) * size;

    for (let x = 0; x < size; x++) {
      const xPrev = isPow2 ? (x - 1) & mask : (x - 1 + size) % size;
      const xNext = isPow2 ? (x + 1) & mask : (x + 1) % size;

      const tl = heightData[yPrev + xPrev];
      const t = heightData[yPrev + x];
      const tr = heightData[yPrev + xNext];
      const l = heightData[yCurr + xPrev];
      const r = heightData[yCurr + xNext];
      const bl = heightData[yNext + xPrev];
      const b = heightData[yNext + x];
      const br = heightData[yNext + xNext];

      const dx = tr + 2 * r + br - (tl + 2 * l + bl);
      const dy = bl + 2 * b + br - (tl + 2 * t + tr);

      const nx = -dx * strength;
      const ny = -dy * strength;
      const invLen = 1 / Math.sqrt(nx * nx + ny * ny + 1.0);

      const rb = ((nx * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      const gb = ((ny * invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      const bb = ((invLen * 0.5 + 0.5) * 255 + 0.5) | 0;
      d32[yCurr + x] = packRGBA(
        rb <= 0 ? 0 : rb >= 255 ? 255 : rb,
        gb <= 0 ? 0 : gb >= 255 ? 255 : gb,
        bb <= 0 ? 0 : bb >= 255 ? 255 : bb,
        255
      );
    }
  }
  ctx.putImageData(img, 0, 0);

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = generateMipmaps;
  tex.minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function buildRoughnessMapFromHeight(
  heightData: Float32Array,
  size: number,
  minRough: number,
  maxRough: number,
  invert: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  generateMipmaps = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d32 = new Uint32Array(img.data.buffer);
  const span = maxRough - minRough;
  const total = size * size;
  for (let i = 0; i < total; i++) {
    let h = heightData[i];
    if (h < 0) h = 0;
    else if (h > 1) h = 1;
    const rVal = minRough + (invert ? 1 - h : h) * span;
    const b = clampByte((rVal * 255 + 0.5) | 0);
    d32[i] = packRGBA(b, b, b, 255);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = generateMipmaps;
  tex.minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lossless ORM (Occlusion / Roughness / Metalness) channel-packed texture compressor.
 * Packs R = AO, G = Roughness, B = Metalness into one GPU texture matching Three.js PBR
 * channel bindings (aoMap -> .r, roughnessMap -> .g, metalnessMap -> .b), reducing VRAM
 * footprint by up to 66% and cutting redundant fragment texture fetches with zero visual loss.
 */
function buildPackedOrmMap(
  aoData: Float32Array | Uint8Array | null,
  roughData: Float32Array,
  metalData: Float32Array | null,
  size: number,
  roughMin: number,
  roughMax: number,
  roughInvert: boolean,
  metalMin: number,
  metalMax: number,
  metalInvert: boolean,
  repeatX: number,
  repeatY: number,
  anisotropy: number,
  generateMipmaps = true
): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const d32 = new Uint32Array(img.data.buffer);
  const roughSpan = roughMax - roughMin;
  const metalSpan = metalMax - metalMin;
  const total = size * size;
  for (let i = 0; i < total; i++) {
    let aoByte = 255;
    if (aoData) {
      aoByte =
        aoData instanceof Uint8Array
          ? aoData[i]
          : clampByte((aoData[i] * 255 + 0.5) | 0);
    }

    let rh = roughData[i];
    if (rh < 0) rh = 0;
    else if (rh > 1) rh = 1;
    const roughVal = roughMin + (roughInvert ? 1 - rh : rh) * roughSpan;
    const gByte = clampByte((roughVal * 255 + 0.5) | 0);

    let bByte = 0;
    if (metalData) {
      let mh = metalData[i];
      if (mh < 0) mh = 0;
      else if (mh > 1) mh = 1;
      const metalVal = metalMin + (metalInvert ? 1 - mh : mh) * metalSpan;
      bByte = clampByte((metalVal * 255 + 0.5) | 0);
    }

    d32[i] = packRGBA(aoByte, gByte, bByte, 255);
  }
  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.generateMipmaps = generateMipmaps;
  tex.minFilter = generateMipmaps ? THREE.LinearMipmapLinearFilter : THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.needsUpdate = true;
  return tex;
}

function hash2d(x: number, y: number): number {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177) | 0;
  return ((h ^ (h >>> 16)) >>> 0) * 2.3283064365386963e-10;
}

function smoothNoise(x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = x - ix;
  const fy = y - iy;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  const a = hash2d(ix, iy);
  const b = hash2d(ix + 1, iy);
  const c = hash2d(ix, iy + 1);
  const d = hash2d(ix + 1, iy + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

interface TrackedTexEntry {
  tex: THREE.CanvasTexture;
  isColor: boolean;
  defaultMipmapped: boolean;
}

interface TextureSynthContext {
  S: number;
  K: number;
  invK: number;
  maxAniso: number;
  useSecondaryMips: boolean;
  scratchHeight: Float32Array;
  created: THREE.CanvasTexture[];
  entries: TrackedTexEntry[];
}

function trackTex<T extends THREE.CanvasTexture>(ctx: TextureSynthContext, t: T): T {
  if (!ctx.created.includes(t)) {
    ctx.created.push(t);
    ctx.entries.push({
      tex: t,
      isColor: t.colorSpace === THREE.SRGBColorSpace,
      defaultMipmapped: t.generateMipmaps,
    });
  }
  return t;
}

function synthSandstone(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: sandHeight } = ctx;
  const sandCanvas = document.createElement('canvas');
  sandCanvas.width = S;
  sandCanvas.height = S;
  const sctx = sandCanvas.getContext('2d')!;
  const sandImg = sctx.createImageData(S, S);
  const sandD32 = new Uint32Array(sandImg.data.buffer);
  const aoBytes = new Uint8Array(S * S);

  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const row = (sy * 0.03125) | 0;
    const localY = sy - row * 32;
    const xOffset = (row & 1) * 32;
    const rowOff = y * S;
    const mortarY = localY < 2.4;
    const bevelY = localY < 4.5 || localY > 29.5;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const shiftedX = (sx + xOffset) % 256;
      const col = (shiftedX * 0.015625) | 0;
      const localX = shiftedX - col * 64;
      const mortar = mortarY || localX < 2.4;
      const bevel = !mortar && (bevelY || localX < 4.5 || localX > 61.5);
      const softGrad = smoothNoise(sx * 0.035, sy * 0.035) * 0.08;
      const chiselBand = smoothNoise(sx * 0.14 + 3.1, sy * 0.09 + 7.4) * 0.06;
      const fineGrain = smoothNoise(sx * 0.36 + 11.7, sy * 0.36 + 19.3) * 0.032;
      const blockVar = (hash2d(row, col) - 0.5) * 0.15;
      const h = mortar
        ? 0.16
        : bevel
        ? 0.55
        : 0.71 + softGrad + chiselBand + fineGrain * 0.5 + blockVar * 0.5;
      sandHeight[rowOff + x] = h;
      aoBytes[rowOff + x] = mortar ? 142 : bevel ? 214 : 244;

      const base = mortar ? 158 : 216 + blockVar * 92 + softGrad * 54 + chiselBand * 26;
      sandD32[rowOff + x] = packRGBA(
        clampByte((base * 1.07 + 0.5) | 0),
        clampByte((base * 0.85 + 0.5) | 0),
        clampByte((base * 0.58 + 0.5) | 0),
        255
      );
    }
  }
  sctx.putImageData(sandImg, 0, 0);

  // Shared packed ORM texture: R = Ambient Occlusion, G = Roughness, B = 0 (saves 50% VRAM & 1 lookup)
  const sandstoneORM = trackTex(
    ctx,
    buildPackedOrmMap(
      aoBytes,
      sandHeight,
      null,
      S,
      0.70,
      0.95,
      true,
      0,
      0,
      false,
      2.5,
      2.5,
      maxAniso,
      ctx.useSecondaryMips
    )
  );

  return {
    sandstone: trackTex(ctx, configureColorTexture(sandCanvas, 2.5, 2.5, maxAniso)),
    sandstoneNormal: trackTex(ctx, buildNormalMapFromHeight(sandHeight, S, 0.42, 2.5, 2.5, maxAniso, ctx.useSecondaryMips)),
    sandstoneRoughness: sandstoneORM,
    sandstoneAO: sandstoneORM,
  };
}

function synthAvenueStone(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: aveHeight } = ctx;
  const aveCanvas = document.createElement('canvas');
  aveCanvas.width = S;
  aveCanvas.height = S;
  const actx = aveCanvas.getContext('2d')!;
  const aveImg = actx.createImageData(S, S);
  const aveD32 = new Uint32Array(aveImg.data.buffer);

  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const borderBand = sy < 12 || sy > 244;
    const row = (sy * 0.03125) | 0;
    const localY = sy - row * 32;
    const xOff = (row & 1) * 24;
    const jointY = !borderBand && localY < 1.8;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const sxMod = (sx + xOff) % 256;
      const col = (sxMod * 0.020833) | 0;
      const localX = sxMod - col * 48;
      const joint = jointY || (!borderBand && localX < 1.8);
      const tileTone = (hash2d(row * 7, col * 11) - 0.5) * 0.12;
      const soft = smoothNoise(sx * 0.04, sy * 0.04) * 0.07;
      aveHeight[rowOff + x] = joint ? 0.28 : 0.68 + soft + tileTone;

      if (borderBand) {
        const curbGroove = (sx | 0) % 32 < 2 ? 0.9 : 1.0;
        const bv = (192 + soft * 40) * curbGroove;
        aveD32[rowOff + x] = packRGBA(
          clampByte((bv * 1.1 + 0.5) | 0),
          clampByte((bv * 0.88 + 0.5) | 0),
          clampByte((bv * 0.54 + 0.5) | 0),
          255
        );
      } else {
        const v = joint ? 128 : 168 + tileTone * 85 + soft * 36;
        aveD32[rowOff + x] = packRGBA(
          clampByte((v * 1.11 + 0.5) | 0),
          clampByte((v * 0.97 + 0.5) | 0),
          clampByte((v * 0.78 + 0.5) | 0),
          255
        );
      }
    }
  }
  actx.putImageData(aveImg, 0, 0);
  return {
    avenueStone: trackTex(ctx, configureColorTexture(aveCanvas, 24, 24, maxAniso)),
    avenueNormal: trackTex(ctx, buildNormalMapFromHeight(aveHeight, S, 0.30, 24, 24, maxAniso, ctx.useSecondaryMips)),
    avenueRoughness: trackTex(ctx, buildRoughnessMapFromHeight(aveHeight, S, 0.74, 0.96, true, 24, 24, maxAniso, ctx.useSecondaryMips)),
  };
}

function synthGrassEarth(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: grassHeight } = ctx;
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = S;
  grassCanvas.height = S;
  const gctx = grassCanvas.getContext('2d')!;
  const grassImg = gctx.createImageData(S, S);
  const grassD32 = new Uint32Array(grassImg.data.buffer);

  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      // Clean painterly broad emerald-meadow patches without gritty per-pixel static
      const broad = smoothNoise(sx * 0.035, sy * 0.035);
      const patch = smoothNoise(sx * 0.08 + 11, sy * 0.08 + 5);
      const blend = broad * 0.65 + patch * 0.35;
      grassHeight[rowOff + x] = 0.5 + blend * 0.25;
      grassD32[rowOff + x] = packRGBA(
        clampByte((84 + blend * 36 + 0.5) | 0),
        clampByte((148 + blend * 46 + 0.5) | 0),
        clampByte((58 + blend * 22 + 0.5) | 0),
        255
      );
    }
  }
  gctx.putImageData(grassImg, 0, 0);
  return {
    grassEarth: trackTex(ctx, configureColorTexture(grassCanvas, 72, 72, maxAniso)),
    grassNormal: trackTex(ctx, buildNormalMapFromHeight(grassHeight, S, 0.24, 72, 72, maxAniso, ctx.useSecondaryMips)),
    grassRoughness: trackTex(ctx, buildRoughnessMapFromHeight(grassHeight, S, 0.80, 0.96, true, 72, 72, maxAniso, ctx.useSecondaryMips)),
  };
}

function synthWater(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: waterHeight } = ctx;
  const waterCanvas = document.createElement('canvas');
  waterCanvas.width = S;
  waterCanvas.height = S;
  const wctx = waterCanvas.getContext('2d')!;
  const waterImg = wctx.createImageData(S, S);
  const waterD32 = new Uint32Array(waterImg.data.buffer);

  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const w1 = Math.sin(sx * 0.11 + sy * 0.07) * 0.5 + 0.5;
      const w2 = smoothNoise(sx * 0.07, sy * 0.11);
      const ripple = Math.sin(sx * 0.24 - sy * 0.18 + w2 * 3.1) * 0.5 + 0.5;
      const caustic = Math.pow(Math.max(0, Math.sin(sx * 0.18 + w2 * 2.4) * Math.cos(sy * 0.16 - w2 * 2.0)), 2.0);
      const h = w1 * 0.30 + w2 * 0.34 + ripple * 0.18 + caustic * 0.24;
      waterHeight[rowOff + x] = h;
      waterD32[rowOff + x] = packRGBA(
        clampByte((34 + h * 44 + caustic * 40 + 0.5) | 0),
        clampByte((142 + h * 60 + caustic * 46 + 0.5) | 0),
        clampByte((186 + h * 54 + caustic * 38 + 0.5) | 0),
        255
      );
    }
  }
  wctx.putImageData(waterImg, 0, 0);

  const foamSize = Math.min(128, S);
  const foamCanvas = document.createElement('canvas');
  foamCanvas.width = foamSize;
  foamCanvas.height = foamSize;
  const fCtx = foamCanvas.getContext('2d')!;
  const fImg = fCtx.createImageData(foamSize, foamSize);
  const fD32 = new Uint32Array(fImg.data.buffer);
  const fk = 256 / foamSize;
  for (let y = 0; y < foamSize; y++) {
    const sy = y * fk;
    const rowOff = y * foamSize;
    for (let x = 0; x < foamSize; x++) {
      const sx = x * fk;
      const streak = smoothNoise(sx * 0.16, sy * 0.04);
      const mist = smoothNoise(sx * 0.09 + 17, sy * 0.09 - 9);
      const foam = Math.min(1, Math.max(0, streak * 0.68 + mist * 0.42 - 0.14));
      const a = clampByte((foam * 255) | 0);
      fD32[rowOff + x] = packRGBA(
        clampByte((224 + foam * 31) | 0),
        clampByte((244 + foam * 11) | 0),
        255,
        a
      );
    }
  }
  fCtx.putImageData(fImg, 0, 0);
  const waterfallFoam = trackTex(ctx, configureColorTexture(foamCanvas, 1, 2, maxAniso, false, ctx.useSecondaryMips));

  return {
    water: trackTex(ctx, configureColorTexture(waterCanvas, 4, 18, maxAniso)),
    waterNormal: trackTex(ctx, buildNormalMapFromHeight(waterHeight, S, 0.68, 4, 18, maxAniso)),
    waterfallFoam,
  };
}

function synthBark(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: barkHeight } = ctx;
  const barkCanvas = document.createElement('canvas');
  barkCanvas.width = S;
  barkCanvas.height = S;
  const bctx = barkCanvas.getContext('2d')!;
  const barkImg = bctx.createImageData(S, S);
  const barkD32 = new Uint32Array(barkImg.data.buffer);

  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      // Deep braided vertical fissures typical of ancient Ficus benghalensis trunks
      const warp = smoothNoise(sx * 0.045, sy * 0.022) * 3.8 + smoothNoise(sx * 0.11, sy * 0.05) * 1.1;
      const ridgeMajor = Math.sin(sx * 0.22 + warp) * 0.5 + 0.5;
      const ridgeFine = Math.sin(sx * 0.55 - warp * 0.65) * 0.5 + 0.5;
      const crack = Math.pow(ridgeMajor, 0.72);
      const crossKnot = smoothNoise(sx * 0.065, sy * 0.14);
      const micro = smoothNoise(sx * 0.28, sy * 0.22);
      const h = crack * 0.52 + ridgeFine * 0.18 + crossKnot * 0.18 + micro * 0.12;
      barkHeight[rowOff + x] = h;

      // Subtle cool silvery-ash lichen & olive moss pockets along crevices
      const mossPatch = Math.max(0, (smoothNoise(sx * 0.055 + 17, sy * 0.055 + 9) - 0.58) / 0.42);
      const lichen = Math.max(0, (smoothNoise(sx * 0.09 + 41, sy * 0.07 + 23) - 0.68) / 0.32);

      let r = 74 + h * 74;
      let g = 52 + h * 54;
      let b = 36 + h * 36;
      // Deepen fissure shadow valleys
      if (ridgeMajor < 0.28) {
        const dark = 0.56 + (ridgeMajor / 0.28) * 0.44;
        r *= dark;
        g *= dark;
        b *= dark;
      }
      // Blend moss & silvery banyan bark tint
      r = r * (1 - mossPatch * 0.45) + 74 * mossPatch * 0.45;
      g = g * (1 - mossPatch * 0.45) + 104 * mossPatch * 0.45;
      b = b * (1 - mossPatch * 0.45) + 52 * mossPatch * 0.45;

      r = r * (1 - lichen * 0.38) + 158 * lichen * 0.38;
      g = g * (1 - lichen * 0.38) + 154 * lichen * 0.38;
      b = b * (1 - lichen * 0.38) + 138 * lichen * 0.38;

      barkD32[rowOff + x] = packRGBA(
        clampByte((r + 0.5) | 0),
        clampByte((g + 0.5) | 0),
        clampByte((b + 0.5) | 0),
        255
      );
    }
  }
  bctx.putImageData(barkImg, 0, 0);
  return {
    bark: trackTex(ctx, configureColorTexture(barkCanvas, 2, 3, maxAniso)),
    barkNormal: trackTex(ctx, buildNormalMapFromHeight(barkHeight, S, 0.78, 2, 3, maxAniso)),
    barkRoughness: trackTex(ctx, buildRoughnessMapFromHeight(barkHeight, S, 0.72, 0.96, true, 2, 3, maxAniso)),
  };
}

/**
 * Synthesizes a seamlessly tileable opaque Banyan canopy leaf texture packed with
 * overlapping glossy oval Ficus leaves, crisp midrib veins, dappled shadow pockets,
 * sunlit lime highlights, and tiny ruby-terracotta banyan figs.
 */
function synthBanyanLeafCanopy(ctx: TextureSynthContext) {
  const { S, K, maxAniso, scratchHeight: leafHeight } = ctx;
  const c = document.createElement('canvas');
  c.width = S;
  c.height = S;
  const g = c.getContext('2d')!;

  // Rich shaded interior foliage base (zero transparent holes on 3D canopy lobes)
  g.fillStyle = '#1b471b';
  g.fillRect(0, 0, S, S);

  g.save();
  g.scale(K, K);

  // Subtle dark interior depth clouds
  for (let i = 0; i < 42; i++) {
    const cx = hash2d(i, 4.7) * 256;
    const cy = hash2d(i, 8.9) * 256;
    const rad = 18 + hash2d(i, 15.2) * 24;
    const bg = g.createRadialGradient(cx, cy, 2, cx, cy, rad);
    bg.addColorStop(0, i % 2 === 0 ? 'rgba(18, 48, 18, 0.72)' : 'rgba(42, 92, 36, 0.45)');
    bg.addColorStop(1, 'rgba(18, 48, 18, 0)');
    g.fillStyle = bg;
    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        g.beginPath();
        g.arc(cx + ox, cy + oy, rad, 0, Math.PI * 2);
        g.fill();
      }
    }
  }

  // Layered glossy oval Ficus benghalensis leaves wrapped seamlessly across tile boundaries
  const drawLeaf = (lx: number, ly: number, len: number, wid: number, ang: number, tier: number) => {
    g.save();
    g.translate(lx, ly);
    g.rotate(ang);

    // Tiny soft ambient drop shadow beneath upper-layer leaves
    if (tier > 0.4) {
      g.fillStyle = 'rgba(10, 26, 10, 0.34)';
      g.beginPath();
      g.ellipse(1.5, 2.2, len * 0.92, wid * 0.85, 0, 0, Math.PI * 2);
      g.fill();
    }

    const grad = g.createLinearGradient(-len, 0, len, 0);
    if (tier > 0.72) {
      grad.addColorStop(0, '#3a8828');
      grad.addColorStop(0.55, '#60b83d');
      grad.addColorStop(1, '#9be45c');
    } else if (tier > 0.38) {
      grad.addColorStop(0, '#296b20');
      grad.addColorStop(0.58, '#469930');
      grad.addColorStop(1, '#73c649');
    } else {
      grad.addColorStop(0, '#1c4d19');
      grad.addColorStop(0.65, '#307426');
      grad.addColorStop(1, '#4c9934');
    }

    g.fillStyle = grad;
    g.beginPath();
    g.moveTo(-len * 0.92, 0);
    g.bezierCurveTo(-len * 0.42, -wid, len * 0.45, -wid * 0.95, len * 0.95, 0);
    g.bezierCurveTo(len * 0.45, wid * 0.95, -len * 0.42, wid, -len * 0.92, 0);
    g.fill();

    // Subtle crisp pale midrib vein
    g.strokeStyle = tier > 0.68 ? 'rgba(205, 244, 152, 0.55)' : 'rgba(130, 198, 92, 0.34)';
    g.lineWidth = Math.max(0.6, len * 0.055);
    g.beginPath();
    g.moveTo(-len * 0.72, 0);
    g.lineTo(len * 0.76, 0);
    g.stroke();

    g.restore();
  };

  for (let i = 0; i < 340; i++) {
    const cx = hash2d(i * 1.13, 21.7) * 256;
    const cy = hash2d(i * 1.71, 33.4) * 256;
    const ang = hash2d(i, 44.1) * Math.PI * 2;
    const len = 10 + hash2d(i, 57.3) * 11;
    const wid = len * (0.52 + hash2d(i, 62.9) * 0.16);
    const tier = i / 340;

    for (const ox of [-256, 0, 256]) {
      for (const oy of [-256, 0, 256]) {
        const px = cx + ox;
        const py = cy + oy;
        if (px < -30 || px > 286 || py < -30 || py > 286) continue;
        drawLeaf(px, py, len, wid, ang, tier);
      }
    }
  }

  // Scattered tiny terracotta-ruby Banyan figs tucked between leaves
  for (let f = 0; f < 16; f++) {
    const fx = hash2d(f, 91.3) * 256;
    const fy = hash2d(f, 107.8) * 256;
    const fr = 2.6 + hash2d(f, 121.4) * 1.4;
    const fg = g.createRadialGradient(fx - fr * 0.3, fy - fr * 0.3, 0.4, fx, fy, fr);
    fg.addColorStop(0, '#f59e72');
    fg.addColorStop(0.55, '#c84b31');
    fg.addColorStop(1, '#7a2518');
    g.fillStyle = fg;
    g.beginPath();
    g.arc(fx, fy, fr, 0, Math.PI * 2);
    g.fill();
  }

  g.restore();

  const imgData = g.getImageData(0, 0, S, S).data;
  for (let i = 0; i < S * S; i++) {
    const r = imgData[i * 4];
    const gr = imgData[i * 4 + 1];
    const bl = imgData[i * 4 + 2];
    leafHeight[i] = (r * 0.25 + gr * 0.62 + bl * 0.13) / 255;
  }

  return {
    banyanLeaf: trackTex(ctx, configureColorTexture(c, 3, 2, maxAniso, false)),
    banyanLeafNormal: trackTex(ctx, buildNormalMapFromHeight(leafHeight, S, 0.68, 3, 2, maxAniso)),
    banyanLeafRoughness: trackTex(ctx, buildRoughnessMapFromHeight(leafHeight, S, 0.42, 0.82, true, 3, 2, maxAniso)),
  };
}

function synthFoliage(ctx: TextureSynthContext) {
  const { S, K, maxAniso, scratchHeight: folHeight } = ctx;
  const folCanvas = document.createElement('canvas');
  folCanvas.width = S;
  folCanvas.height = S;
  const fctx = folCanvas.getContext('2d')!;
  fctx.clearRect(0, 0, S, S);
  fctx.save();
  fctx.scale(K, K);

  for (let i = 0; i < 140; i++) {
    const cx = hash2d(i, 3.1) * 256;
    const cy = hash2d(i, 7.7) * 256;
    const distFromCenter = Math.hypot(cx - 128, cy - 128);
    if (distFromCenter > 256 * 0.43) continue;

    const angle = hash2d(i, 12.3) * Math.PI * 2;
    const len = 21 + hash2d(i, 19.1) * 21;
    const wid = len * 0.46;
    const shade = hash2d(i, 23.9);

    fctx.save();
    fctx.translate(cx, cy);
    fctx.rotate(angle);

    // Clean vibrant stylized leaf petals without noisy center vein lines
    const grad = fctx.createLinearGradient(-len, 0, len, 0);
    if (shade > 0.65) {
      grad.addColorStop(0, '#3a862c');
      grad.addColorStop(0.6, '#5fb843');
      grad.addColorStop(1, '#8be05a');
    } else if (shade > 0.3) {
      grad.addColorStop(0, '#2e6f24');
      grad.addColorStop(0.65, '#4c9c35');
      grad.addColorStop(1, '#70c447');
    } else {
      grad.addColorStop(0, '#23581c');
      grad.addColorStop(0.7, '#3c802a');
      grad.addColorStop(1, '#58a83a');
    }

    fctx.fillStyle = grad;
    fctx.beginPath();
    fctx.moveTo(-len * 0.86, 0);
    fctx.quadraticCurveTo(0, -wid, len * 0.86, 0);
    fctx.quadraticCurveTo(0, wid, -len * 0.86, 0);
    fctx.fill();
    fctx.restore();
  }
  fctx.restore();
  const fData = fctx.getImageData(0, 0, S, S).data;
  for (let i = 0; i < S * S; i++) {
    folHeight[i] = fData[i * 4 + 3] > 20 ? fData[i * 4 + 1] / 255 : 0;
  }
  return {
    foliage: trackTex(ctx, configureColorTexture(folCanvas, 1, 1, maxAniso, true)),
    foliageNormal: trackTex(ctx, buildNormalMapFromHeight(folHeight, S, 0.25, 1, 1, maxAniso)),
  };
}

function synthSilkGold(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: silkHeight } = ctx;
  const silkCanvas = document.createElement('canvas');
  silkCanvas.width = S;
  silkCanvas.height = S;
  const slCtx = silkCanvas.getContext('2d')!;
  const silkImg = slCtx.createImageData(S, S);
  const silkD32 = new Uint32Array(silkImg.data.buffer);

  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const border = sy > 256 - 28 || sy < 14;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const fold = Math.sin(sx * 0.10) * 0.5 + 0.5;
      const twill = (Math.sin((sx + sy) * 0.85) * 0.5 + 0.5) * 0.09;
      const motif = border && (((sx + sy) | 0) % 16 < 7 || (((sx - sy + 256) | 0) % 16 < 7));
      silkHeight[rowOff + x] = 0.46 + fold * 0.28 + twill + (motif ? 0.20 : 0);

      if (border) {
        silkD32[rowOff + x] = packRGBA(motif ? 255 : 214, motif ? 224 : 162, motif ? 110 : 52, 255);
      } else {
        const lum = 0.91 + fold * 0.12 + twill * 0.35;
        silkD32[rowOff + x] = packRGBA(
          clampByte((242 * lum + 0.5) | 0),
          clampByte((164 * lum + 0.5) | 0),
          clampByte((38 * lum + 0.5) | 0),
          255
        );
      }
    }
  }
  slCtx.putImageData(silkImg, 0, 0);
  return {
    silkGold: trackTex(ctx, configureColorTexture(silkCanvas, 2, 2, maxAniso)),
    silkNormal: trackTex(ctx, buildNormalMapFromHeight(silkHeight, S, 0.28, 2, 2, maxAniso, ctx.useSecondaryMips)),
    silkRoughness: trackTex(ctx, buildRoughnessMapFromHeight(silkHeight, S, 0.58, 0.88, true, 2, 2, maxAniso, ctx.useSecondaryMips)),
  };
}

function synthArmorMetal(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: armHeight } = ctx;
  const armCanvas = document.createElement('canvas');
  armCanvas.width = S;
  armCanvas.height = S;
  const arCtx = armCanvas.getContext('2d')!;
  const armImg = arCtx.createImageData(S, S);
  const armD32 = new Uint32Array(armImg.data.buffer);

  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const sheen = smoothNoise(sx * 0.05, sy * 0.05) * 0.35 + 0.4;
      const band = Math.sin(sx * 0.12 + sy * 0.06) * 0.12 + 0.5;
      const brush = (Math.sin(sy * 1.45 + smoothNoise(sx * 0.08, sy * 0.08) * 1.8) * 0.5 + 0.5) * 0.12;
      const filigree = Math.max(0, Math.sin(sx * 0.24) * Math.sin(sy * 0.24)) * 0.16;
      const h = sheen * 0.48 + band * 0.34 + brush + filigree;
      armHeight[rowOff + x] = h;
      const v = 172 + h * 64;
      armD32[rowOff + x] = packRGBA(
        clampByte((v * 1.14 + 0.5) | 0),
        clampByte((v * 0.98 + 0.5) | 0),
        clampByte((v * 0.65 + 0.5) | 0),
        255
      );
    }
  }
  arCtx.putImageData(armImg, 0, 0);
  // Shared packed ORM texture: R = 255, G = Roughness, B = Metalness (saves 50% VRAM & 1 lookup on all metallic assets)
  const armorORM = trackTex(
    ctx,
    buildPackedOrmMap(
      null,
      armHeight,
      armHeight,
      S,
      0.36,
      0.64,
      true,
      0.84,
      0.98,
      false,
      2,
      2,
      maxAniso,
      ctx.useSecondaryMips
    )
  );
  return {
    armorMetal: trackTex(ctx, configureColorTexture(armCanvas, 2, 2, maxAniso)),
    armorNormal: trackTex(ctx, buildNormalMapFromHeight(armHeight, S, 0.28, 2, 2, maxAniso, ctx.useSecondaryMips)),
    armorRoughness: armorORM,
    armorMetalness: armorORM,
  };
}

function synthRoyalSkinAndBasalt(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight } = ctx;
  const skinCanvas = document.createElement('canvas');
  skinCanvas.width = S;
  skinCanvas.height = S;
  const skCtx = skinCanvas.getContext('2d')!;
  const skinImg = skCtx.createImageData(S, S);
  const skinD32 = new Uint32Array(skinImg.data.buffer);
  const twoPiOverS = (Math.PI * 2) / S;

  for (let y = 0; y < S; y++) {
    const ny = Math.sin(y * twoPiOverS);
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const nx = Math.sin(x * twoPiOverS);
      const tone = 0.98 + 0.02 * Math.sin(nx * 2.0 + ny * 2.0);
      scratchHeight[rowOff + x] = 0.5;
      skinD32[rowOff + x] = packRGBA(
        clampByte((52 * tone + 0.5) | 0),
        clampByte((92 * tone + 0.5) | 0),
        clampByte((164 * tone + 0.5) | 0),
        255
      );
    }
  }
  skCtx.putImageData(skinImg, 0, 0);
  const royalSkin = trackTex(ctx, configureColorTexture(skinCanvas, 1, 1, maxAniso, false, ctx.useSecondaryMips));
  const royalSkinNormal = trackTex(ctx, buildNormalMapFromHeight(scratchHeight, S, 0.05, 1, 1, maxAniso, ctx.useSecondaryMips));

  // Neutral-warm realistic human epidermis albedo + delicate micro-pore normal map
  // (tints cleanly via material.color into fair-wheatish, olive-bronze, or sun-bronzed human complexions)
  const humanCanvas = document.createElement('canvas');
  humanCanvas.width = S;
  humanCanvas.height = S;
  const huCtx = humanCanvas.getContext('2d')!;
  const humanImg = huCtx.createImageData(S, S);
  const humanD32 = new Uint32Array(humanImg.data.buffer);
  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const macroMottle = smoothNoise(sx * 0.032 + 7.1, sy * 0.032 + 3.7);
      const vascular = smoothNoise(sx * 0.095 + 19.3, sy * 0.095 + 11.9);
      const poreGrain = smoothNoise(sx * 0.42 + 41.0, sy * 0.42 + 27.0);
      const microCrease =
        Math.sin((sx * 0.22 + macroMottle * 2.1) * 1.4) *
        Math.cos((sy * 0.24 + vascular * 1.8) * 1.3) *
        0.5 +
        0.5;
      const lum = 0.945 + macroMottle * 0.038 + poreGrain * 0.022;
      const blush = (vascular - 0.5) * 0.036;
      scratchHeight[rowOff + x] =
        0.5 + (poreGrain - 0.5) * 0.24 + (microCrease - 0.5) * 0.14;
      humanD32[rowOff + x] = packRGBA(
        clampByte((247 * (lum + Math.max(0, blush)) + 0.5) | 0),
        clampByte((236 * (lum - blush * 0.25) + 0.5) | 0),
        clampByte((228 * (lum - blush * 0.45) + 0.5) | 0),
        255
      );
    }
  }
  huCtx.putImageData(humanImg, 0, 0);
  const humanSkin = trackTex(
    ctx,
    configureColorTexture(humanCanvas, 1, 1, maxAniso, false, ctx.useSecondaryMips)
  );
  const humanSkinNormal = trackTex(
    ctx,
    buildNormalMapFromHeight(scratchHeight, S, 0.09, 2, 2, maxAniso, ctx.useSecondaryMips)
  );

  const basCanvas = document.createElement('canvas');
  basCanvas.width = S;
  basCanvas.height = S;
  const baCtx = basCanvas.getContext('2d')!;
  const basImg = baCtx.createImageData(S, S);
  const basD32 = new Uint32Array(basImg.data.buffer);

  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const vein = Math.sin(sx * 0.05 + smoothNoise(sx * 0.03, sy * 0.03) * 3.2) * 0.5 + 0.5;
      const h = 0.35 + vein * 0.45;
      scratchHeight[rowOff + x] = h;
      const v = 38 + h * 34;
      basD32[rowOff + x] = packRGBA(
        (v * 0.95 + 0.5) | 0,
        (v + 0.5) | 0,
        (v * 1.15 + 0.5) | 0,
        255
      );
    }
  }
  baCtx.putImageData(basImg, 0, 0);
  const darkBasalt = trackTex(ctx, configureColorTexture(basCanvas, 2, 2, maxAniso));
  const darkBasaltNormal = trackTex(ctx, buildNormalMapFromHeight(scratchHeight, S, 0.28, 2, 2, maxAniso));

  // Clean stylized cliff rock with smooth broad strata tones
  const cliffCanvas = document.createElement('canvas');
  cliffCanvas.width = S;
  cliffCanvas.height = S;
  const clCtx = cliffCanvas.getContext('2d')!;
  const clImg = clCtx.createImageData(S, S);
  const clD32 = new Uint32Array(clImg.data.buffer);
  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const macro = smoothNoise(sx * 0.04, sy * 0.07);
      const strata = Math.sin(sy * 0.12 + macro * 3.0) * 0.5 + 0.5;
      const h = macro * 0.6 + strata * 0.4;
      scratchHeight[rowOff + x] = h;
      const v = 96 + h * 64;
      clD32[rowOff + x] = packRGBA(
        clampByte((v * 1.04 + 0.5) | 0),
        clampByte((v * 0.99 + 0.5) | 0),
        clampByte((v * 0.94 + 0.5) | 0),
        255
      );
    }
  }
  clCtx.putImageData(clImg, 0, 0);

  return {
    royalSkin,
    royalSkinNormal,
    humanSkin,
    humanSkinNormal,
    darkBasalt,
    darkBasaltNormal,
    rockCliff: trackTex(ctx, configureColorTexture(cliffCanvas, 3, 3, maxAniso)),
    rockCliffNormal: trackTex(ctx, buildNormalMapFromHeight(scratchHeight, S, 0.36, 3, 3, maxAniso, ctx.useSecondaryMips)),
  };
}

function synthEpigraphAndMythArt(ctx: TextureSynthContext) {
  const { S, K, maxAniso, scratchHeight } = ctx;
  const epiCanvas = document.createElement('canvas');
  epiCanvas.width = S;
  epiCanvas.height = S;
  const ectx = epiCanvas.getContext('2d')!;
  ectx.save();
  ectx.scale(K, K);
  ectx.fillStyle = '#c99c68';
  ectx.fillRect(0, 0, 256, 256);
  ectx.strokeStyle = '#754924';
  ectx.lineWidth = 10;
  ectx.strokeRect(8, 8, 256 - 16, 256 - 16);
  ectx.strokeStyle = '#ebc068';
  ectx.lineWidth = 3;
  ectx.strokeRect(18, 18, 256 - 36, 256 - 36);
  ectx.fillStyle = '#e7b249';
  ectx.beginPath();
  ectx.arc(128, 46, 15, 0, Math.PI * 2);
  ectx.fill();
  ectx.strokeStyle = '#5e3415';
  ectx.lineWidth = 2.2;
  for (let r = 0; r < 12; r++) {
    const a = (r / 12) * Math.PI * 2;
    ectx.beginPath();
    ectx.moveTo(128 + Math.cos(a) * 17, 46 + Math.sin(a) * 17);
    ectx.lineTo(128 + Math.cos(a) * 25, 46 + Math.sin(a) * 25);
    ectx.stroke();
  }
  for (let row = 0; row < 6; row++) {
    const ry = 86 + row * 25;
    ectx.strokeStyle = '#4e2c14';
    ectx.lineWidth = 2.4;
    ectx.beginPath();
    ectx.moveTo(32, ry - 7);
    ectx.lineTo(256 - 32, ry - 7);
    ectx.stroke();
    for (let col = 0; col < 11; col++) {
      const gx = 36 + col * 18;
      const glyphSeed = hash2d(row * 13 + col, 4.7);
      ectx.strokeStyle = col % 4 === 0 ? '#9c6821' : '#3d210f';
      ectx.lineWidth = 2.2;
      ectx.beginPath();
      ectx.moveTo(gx, ry - 7);
      ectx.lineTo(gx, ry + 7);
      if (glyphSeed > 0.35) {
        ectx.moveTo(gx - 5, ry - 1);
        ectx.quadraticCurveTo(gx + 3, ry + 8, gx + 7, ry - 2);
      } else {
        ectx.arc(gx + 3, ry + 1, 4.5, 0, Math.PI * 1.5);
      }
      if (glyphSeed > 0.7) {
        ectx.moveTo(gx + 6, ry - 7);
        ectx.lineTo(gx + 6, ry + 8);
      }
      ectx.stroke();
    }
  }
  ectx.restore();
  const epiData = ectx.getImageData(0, 0, S, S).data;
  const inv765 = 1 / 765;
  for (let i = 0; i < S * S; i++) {
    const o = i << 2;
    scratchHeight[i] = (epiData[o] + epiData[o + 1] + epiData[o + 2]) * inv765;
  }
  const royalEpigraph = trackTex(ctx, configureColorTexture(epiCanvas, 1, 1, maxAniso, true, ctx.useSecondaryMips));
  const royalEpigraphNormal = trackTex(ctx, buildNormalMapFromHeight(scratchHeight, S, 0.38, 1, 1, maxAniso, ctx.useSecondaryMips));

  const mythCanvas = document.createElement('canvas');
  mythCanvas.width = S;
  mythCanvas.height = S;
  const mctx = mythCanvas.getContext('2d')!;
  mctx.save();
  mctx.scale(K, K);
  mctx.fillStyle = '#cfa06b';
  mctx.fillRect(0, 0, 256, 256);
  mctx.fillStyle = '#243c64';
  mctx.fillRect(0, 0, 256, 24);
  mctx.fillRect(0, 256 - 24, 256, 24);
  mctx.fillStyle = '#8e2920';
  mctx.fillRect(0, 24, 256, 12);
  mctx.fillRect(0, 256 - 36, 256, 12);
  for (let row = 0; row < 2; row++) {
    const cy = 78 + row * 100;
    for (let col = 0; col < 2; col++) {
      const cx = 64 + col * 128;
      mctx.strokeStyle = '#6c401d';
      mctx.lineWidth = 4;
      mctx.strokeRect(cx - 48, cy - 42, 96, 84);
      mctx.strokeStyle = '#f2c652';
      mctx.lineWidth = 2;
      mctx.strokeRect(cx - 42, cy - 36, 84, 72);
      for (let p = 0; p < 8; p++) {
        const a = (p / 8) * Math.PI * 2;
        mctx.save();
        mctx.translate(cx, cy);
        mctx.rotate(a);
        mctx.fillStyle = p % 2 === 0 ? '#e8b444' : '#b83c24';
        mctx.beginPath();
        mctx.moveTo(0, -8);
        mctx.quadraticCurveTo(10, -20, 0, -32);
        mctx.quadraticCurveTo(-10, -20, 0, -8);
        mctx.fill();
        mctx.restore();
      }
      mctx.fillStyle = '#fbd465';
      mctx.beginPath();
      mctx.arc(cx, cy, 11, 0, Math.PI * 2);
      mctx.fill();
      mctx.strokeStyle = '#733e13';
      mctx.lineWidth = 2;
      mctx.stroke();
    }
  }
  for (let bx = 12; bx < 256; bx += 24) {
    mctx.fillStyle = '#f0be4a';
    mctx.beginPath();
    mctx.arc(bx, 12, 5.5, 0, Math.PI * 2);
    mctx.arc(bx, 256 - 12, 5.5, 0, Math.PI * 2);
    mctx.fill();
  }
  mctx.restore();
  const mythData = mctx.getImageData(0, 0, S, S).data;
  for (let i = 0; i < S * S; i++) {
    const o = i << 2;
    scratchHeight[i] = (mythData[o] + mythData[o + 1] + mythData[o + 2]) * inv765;
  }
  const mythologyArt = trackTex(ctx, configureColorTexture(mythCanvas, 2, 2, maxAniso, false, ctx.useSecondaryMips));
  const mythologyArtNormal = trackTex(ctx, buildNormalMapFromHeight(scratchHeight, S, 0.34, 2, 2, maxAniso, ctx.useSecondaryMips));

  return {
    royalEpigraph,
    royalEpigraphNormal,
    mythologyArt,
    mythologyArtNormal,
  };
}

function synthVelvetCurtain(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: curtHeight } = ctx;
  const curtCanvas = document.createElement('canvas');
  curtCanvas.width = S;
  curtCanvas.height = S;
  const cctx = curtCanvas.getContext('2d')!;
  const curtImg = cctx.createImageData(S, S);
  const curtD32 = new Uint32Array(curtImg.data.buffer);
  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const goldHem = sy > 256 - 34 || sy < 20;
    const cosSy = Math.cos(sy * 0.22);
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const pleat = Math.sin((x / S) * Math.PI * 12) * 0.5 + 0.5;
      const weave = (((sx + sy) | 0) % 8 < 3 ? 0.08 : 0) + (goldHem ? 0.22 : 0);
      curtHeight[rowOff + x] = pleat * 0.72 + weave;
      const shade = 0.68 + pleat * 0.36;
      if (goldHem) {
        const zari = (sx | 0) % 16 < 7 ? 1.05 : 0.72;
        const f = shade * zari;
        curtD32[rowOff + x] = packRGBA(
          clampByte((240 * f + 0.5) | 0),
          clampByte((188 * f + 0.5) | 0),
          clampByte((62 * f + 0.5) | 0),
          255
        );
      } else {
        const motif = Math.sin(sx * 0.22) * cosSy > 0.72;
        curtD32[rowOff + x] = packRGBA(
          clampByte(((motif ? 215 : 158) * shade + 0.5) | 0),
          clampByte(((motif ? 156 : 24) * shade + 0.5) | 0),
          clampByte(((motif ? 42 : 34) * shade + 0.5) | 0),
          255
        );
      }
    }
  }
  cctx.putImageData(curtImg, 0, 0);
  return {
    velvetCurtain: trackTex(ctx, configureColorTexture(curtCanvas, 1, 1, maxAniso)),
    velvetCurtainNormal: trackTex(ctx, buildNormalMapFromHeight(curtHeight, S, 0.28, 1, 1, maxAniso)),
  };
}

function synthRedCarpetAndShadow(ctx: TextureSynthContext) {
  const { S, invK, maxAniso, scratchHeight: carpHeight } = ctx;
  const carpCanvas = document.createElement('canvas');
  carpCanvas.width = S;
  carpCanvas.height = S;
  const rpCtx = carpCanvas.getContext('2d')!;
  const carpImg = rpCtx.createImageData(S, S);
  const carpD32 = new Uint32Array(carpImg.data.buffer);

  const halfS = S * 0.5;
  const invHalfS = 1 / halfS;
  for (let y = 0; y < S; y++) {
    const sy = y * invK;
    const dy = (y - halfS) * invHalfS;
    const dySq = dy * dy;
    const edgeY = sy < 14 || sy > 256 - 15;
    const beadYBand = Math.abs(sy - 20) < 2 || Math.abs(sy - (256 - 21)) < 2;
    const deepY = sy < 5 || sy > 256 - 6;
    const rowOff = y * S;
    for (let x = 0; x < S; x++) {
      const sx = x * invK;
      const dx = (x - halfS) * invHalfS;
      const dist = Math.sqrt(dx * dx + dySq);
      const ang = Math.atan2(dy, dx);

      const edgeBand = edgeY || sx < 14 || sx > 256 - 15;
      const innerBead =
        (beadYBand || Math.abs(sx - 20) < 2 || Math.abs(sx - (256 - 21)) < 2) &&
        (((sx + sy) | 0) % 8 < 4);
      const lotusPetal =
        dist > 0.16 &&
        dist < 0.44 &&
        Math.abs(Math.sin(ang * 8)) > 0.55 &&
        Math.abs(dist - 0.3) < 0.095;
      const centerBoss = dist < 0.12;
      const outerRing =
        Math.abs(dist - 0.56) < 0.025 ||
        (Math.abs(dist - 0.66) < 0.03 && Math.sin(ang * 16) > 0.35);
      const isGoldMotif = edgeBand || innerBead || lotusPetal || centerBoss || outerRing;

      carpHeight[rowOff + x] = 0.52 + (isGoldMotif ? 0.22 : 0);

      if (isGoldMotif) {
        const deepRim = dist < 0.05 || (edgeBand && (deepY || sx < 5 || sx > 256 - 6));
        const gf = deepRim ? 0.86 : 1.04;
        carpD32[rowOff + x] = packRGBA(
          clampByte((242 * gf + 0.5) | 0),
          clampByte((184 * gf + 0.5) | 0),
          clampByte((64 * gf + 0.5) | 0),
          255
        );
      } else {
        const diamond = Math.sin((sx + sy) * 0.19) * Math.cos((sx - sy) * 0.19) > 0.72 ? 1.09 : 1.0;
        carpD32[rowOff + x] = packRGBA(
          clampByte((174 * diamond + 0.5) | 0),
          clampByte(24),
          clampByte(34),
          255
        );
      }
    }
  }
  rpCtx.putImageData(carpImg, 0, 0);
  const redCarpet = trackTex(ctx, configureColorTexture(carpCanvas, 1, 1, maxAniso));
  const redCarpetNormal = trackTex(ctx, buildNormalMapFromHeight(carpHeight, S, 0.26, 1, 1, maxAniso, ctx.useSecondaryMips));
  const redCarpetRoughness = trackTex(ctx, buildRoughnessMapFromHeight(carpHeight, S, 0.68, 0.94, true, 1, 1, maxAniso, ctx.useSecondaryMips));

  const shadCanvas = document.createElement('canvas');
  shadCanvas.width = 256;
  shadCanvas.height = 256;
  const shctx = shadCanvas.getContext('2d')!;
  const grad = shctx.createRadialGradient(128, 128, 16, 128, 128, 120);
  grad.addColorStop(0, 'rgba(0, 0, 0, 0.56)');
  grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.24)');
  grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
  shctx.fillStyle = grad;
  shctx.fillRect(0, 0, 256, 256);
  const contactShadow = trackTex(ctx, configureColorTexture(shadCanvas, 1, 1, 1, true, false));

  return {
    redCarpet,
    redCarpetNormal,
    redCarpetRoughness,
    contactShadow,
  };
}

function createSynthContext(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl = false,
  options: AsyncTextureLoadOptions = {}
): TextureSynthContext {
  const hwMaxAniso = Math.max(1, renderer.capabilities.getMaxAnisotropy());
  const requestedCap = options.maxAnisotropy ?? (isSoftwareGl ? 1 : 16);
  const maxAniso = Math.max(1, Math.min(hwMaxAniso, requestedCap));
  const maxTexSize = renderer.capabilities.maxTextureSize || 2048;
  const isConstrainedMobile =
    typeof navigator !== 'undefined' &&
    (/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent) || maxTexSize < 4096);
  const defaultS = !isSoftwareGl && maxTexSize >= 2048 && !isConstrainedMobile ? 1024 : 512;
  const S = Math.min(maxTexSize, Math.min(2048, options.textureSize ?? defaultS));
  const K = S / 256;
  return {
    S,
    K,
    invK: 1 / K,
    maxAniso,
    useSecondaryMips: !options.skipNonEssentialMipmaps,
    scratchHeight: new Float32Array(S * S),
    created: [],
    entries: [],
  };
}

function buildTextureHandle(
  renderer: THREE.WebGLRenderer,
  ctx: TextureSynthContext
) {
  let downscaleCursor = 0;
  let lastTargetSize = ctx.S;
  let lastDropSecondaryMips = !ctx.useSecondaryMips;

  return {
    setAnisotropy: (cap: number) => {
      const clamped = Math.max(
        1,
        Math.min(renderer.capabilities.getMaxAnisotropy() || 1, cap)
      );
      for (let i = 0; i < ctx.created.length; i++) {
        ctx.created[i].anisotropy = clamped;
        ctx.created[i].needsUpdate = true;
      }
    },
    reuploadAll: () => {
      for (let i = 0; i < ctx.created.length; i++) {
        ctx.created[i].needsUpdate = true;
      }
    },
    getCurrentSize: (): number => {
      let maxDim = 0;
      for (let i = 0; i < ctx.entries.length; i++) {
        const img = ctx.entries[i].tex.image as HTMLCanvasElement | undefined;
        if (img && img.width > maxDim) maxDim = img.width;
      }
      return maxDim || ctx.S;
    },
    getEstimatedVramBytes: (): number => {
      let bytes = 0;
      for (let i = 0; i < ctx.entries.length; i++) {
        const t = ctx.entries[i].tex;
        const img = t.image as HTMLCanvasElement | undefined;
        const w = img?.width || 0;
        const h = img?.height || 0;
        if (w > 0 && h > 0) {
          bytes += w * h * 4 * (t.generateMipmaps ? 1.3333 : 1.0);
        }
      }
      return Math.round(bytes);
    },
    downscaleStep: (
      targetMaxSize: number,
      dropSecondaryMips: boolean,
      budgetMs = 2.0
    ): boolean => {
      if (
        targetMaxSize !== lastTargetSize ||
        dropSecondaryMips !== lastDropSecondaryMips
      ) {
        lastTargetSize = targetMaxSize;
        lastDropSecondaryMips = dropSecondaryMips;
        downscaleCursor = 0;
      }

      if (downscaleCursor >= ctx.entries.length) {
        return true;
      }

      const start = performance.now();
      while (downscaleCursor < ctx.entries.length) {
        const entry = ctx.entries[downscaleCursor++];
        const wantMip =
          entry.defaultMipmapped && (entry.isColor || !dropSecondaryMips);
        downscaleCanvasTextureInPlace(entry.tex, targetMaxSize, wantMip);
        if (performance.now() - start >= budgetMs) {
          return downscaleCursor >= ctx.entries.length;
        }
      }
      return true;
    },
    dispose: () => {
      for (let i = 0; i < ctx.created.length; i++) {
        const img = ctx.created[i].image as HTMLCanvasElement | undefined;
        ctx.created[i].dispose();
        if (img && typeof img.width === 'number') {
          img.width = 0;
          img.height = 0;
        }
      }
    },
  };
}

function yieldFrame(): Promise<void> {
  return new Promise((resolve) => {
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(() => resolve());
    } else {
      setTimeout(resolve, 0);
    }
  });
}

export async function createProceduralTexturesAsync(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl = false,
  options: AsyncTextureLoadOptions = {}
): Promise<ProceduralTextures> {
  const ctx = createSynthContext(renderer, isSoftwareGl, options);
  const { signal, onProgress, frameBudgetMs = 6 } = options;
  let lastYield = performance.now();

  const checkpoint = async (fraction: number, label: string) => {
    if (signal?.aborted) {
      ctx.created.forEach((t) => t.dispose());
      throw new DOMException('Texture loading aborted', 'AbortError');
    }
    onProgress?.(fraction, label);
    if (performance.now() - lastYield >= frameBudgetMs) {
      await yieldFrame();
      lastYield = performance.now();
      if (signal?.aborted) {
        ctx.created.forEach((t) => t.dispose());
        throw new DOMException('Texture loading aborted', 'AbortError');
      }
    }
  };

  await checkpoint(0.05, 'Carving Ayodhya sandstone maps');
  const s1 = synthSandstone(ctx);
  await checkpoint(0.16, 'Dressing avenue & highway stone');
  const s2 = synthAvenueStone(ctx);
  await checkpoint(0.27, 'Synthesizing Sarayu meadow & earth');
  const s3 = synthGrassEarth(ctx);
  await checkpoint(0.37, 'Generating Sarayu ripples & normals');
  const s4 = synthWater(ctx);
  await checkpoint(0.46, 'Weaving banyan bark & foliage');
  const s5 = synthBark(ctx);
  const s5b = synthBanyanLeafCanopy(ctx);
  const s6 = synthFoliage(ctx);
  await checkpoint(0.58, 'Spinning Pitambara silk brocade');
  const s7 = synthSilkGold(ctx);
  await checkpoint(0.68, 'Forging Suryavanshi bronze & armor');
  const s8 = synthArmorMetal(ctx);
  await checkpoint(0.78, 'Finishing basalt & heroic textures');
  const s9 = synthRoyalSkinAndBasalt(ctx);
  await checkpoint(0.86, 'Incising royal epigraphs & reliefs');
  const s10 = synthEpigraphAndMythArt(ctx);
  await checkpoint(0.93, 'Weaving velvet curtains & carpets');
  const s11 = synthVelvetCurtain(ctx);
  const s12 = synthRedCarpetAndShadow(ctx);
  await checkpoint(1.0, 'Textures ready');

  return {
    ...s1,
    ...s2,
    ...s3,
    ...s4,
    ...s5,
    ...s5b,
    ...s6,
    ...s7,
    ...s8,
    ...s9,
    ...s10,
    ...s11,
    ...s12,
    ...buildTextureHandle(renderer, ctx),
  };
}

export function createProceduralTextures(
  renderer: THREE.WebGLRenderer,
  isSoftwareGl = false
): ProceduralTextures {
  const ctx = createSynthContext(renderer, isSoftwareGl);
  const s1 = synthSandstone(ctx);
  const s2 = synthAvenueStone(ctx);
  const s3 = synthGrassEarth(ctx);
  const s4 = synthWater(ctx);
  const s5 = synthBark(ctx);
  const s5b = synthBanyanLeafCanopy(ctx);
  const s6 = synthFoliage(ctx);
  const s7 = synthSilkGold(ctx);
  const s8 = synthArmorMetal(ctx);
  const s9 = synthRoyalSkinAndBasalt(ctx);
  const s10 = synthEpigraphAndMythArt(ctx);
  const s11 = synthVelvetCurtain(ctx);
  const s12 = synthRedCarpetAndShadow(ctx);

  return {
    ...s1,
    ...s2,
    ...s3,
    ...s4,
    ...s5,
    ...s5b,
    ...s6,
    ...s7,
    ...s8,
    ...s9,
    ...s10,
    ...s11,
    ...s12,
    ...buildTextureHandle(renderer, ctx),
  };
}
