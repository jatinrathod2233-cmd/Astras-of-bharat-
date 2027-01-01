import * as THREE from 'three';
import {
  getDemonZoneBlend,
  groundHeightAt,
  RISHI_VILLAGE_CENTER_X,
  RISHI_VILLAGE_CENTER_Z,
  riverCenterX,
  riverHalfWidth,
} from './worldData';

/**
 * Exact bounding rectangle covered by the high-detail static Core terrain zones
 * in RamayanaWorldEngine.ts. Infinite streaming tiles tuck cleanly underneath
 * this box (zero Z-fighting) and rise flush to exact groundHeightAt outside it.
 */
export const CORE_TERRAIN_RECT = {
  minX: -600,
  maxX: 3080,
  minZ: -1040,
  maxZ: 460,
};

const CORE_TUCK_DEPTH = 5.2;

/**
 * Builds a vertical downward skirt around all 4 border loops of a displaced
 * PlaneGeometry so adjacent chunks of differing resolutions NEVER show sky
 * cracks or T-junction gaps.
 */
export function appendTerrainEdgeSkirts(
  geo: THREE.BufferGeometry,
  segW: number,
  segD: number,
  skirtDepth: number
): THREE.BufferGeometry {
  const posAttr = geo.attributes.position as THREE.BufferAttribute;
  const normAttr = geo.attributes.normal as THREE.BufferAttribute;
  const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
  const colAttr = geo.attributes.color as THREE.BufferAttribute;
  const bakedAttr = geo.attributes.aBakedLight as THREE.BufferAttribute;
  const idxAttr = geo.getIndex();
  if (!idxAttr) return geo;

  const cols = segW + 1;
  const rows = segD + 1;
  const baseCount = posAttr.count;
  const baseIdxCount = idxAttr.count;

  const borderOrder: number[] = [];
  // Top edge (row 0, left->right)
  for (let x = 0; x < cols; x++) borderOrder.push(x);
  // Right edge (col segW, top->bottom)
  for (let z = 1; z < rows; z++) borderOrder.push(z * cols + segW);
  // Bottom edge (row segD, right->left)
  for (let x = segW - 1; x >= 0; x--) borderOrder.push(segD * cols + x);
  // Left edge (col 0, bottom->top)
  for (let z = segD - 1; z >= 1; z--) borderOrder.push(z * cols);

  const bLen = borderOrder.length;
  const newVertCount = baseCount + bLen;
  const newIdxCount = baseIdxCount + bLen * 6;

  const newPos = new Float32Array(newVertCount * 3);
  const newNorm = new Float32Array(newVertCount * 3);
  const newUv = new Float32Array(newVertCount * 2);
  const newCol = new Float32Array(newVertCount * 3);
  const newBaked = new Float32Array(newVertCount * 2);

  newPos.set(posAttr.array as Float32Array, 0);
  newNorm.set(normAttr.array as Float32Array, 0);
  newUv.set(uvAttr.array as Float32Array, 0);
  newCol.set(colAttr.array as Float32Array, 0);
  newBaked.set(bakedAttr.array as Float32Array, 0);

  for (let k = 0; k < bLen; k++) {
    const src = borderOrder[k];
    const dst = baseCount + k;
    newPos[dst * 3] = posAttr.getX(src);
    newPos[dst * 3 + 1] = posAttr.getY(src) - skirtDepth;
    newPos[dst * 3 + 2] = posAttr.getZ(src);
    newNorm[dst * 3] = normAttr.getX(src);
    newNorm[dst * 3 + 1] = Math.max(0.25, normAttr.getY(src));
    newNorm[dst * 3 + 2] = normAttr.getZ(src);
    newUv[dst * 2] = uvAttr.getX(src);
    newUv[dst * 2 + 1] = uvAttr.getY(src);
    newCol[dst * 3] = colAttr.getX(src) * 0.9;
    newCol[dst * 3 + 1] = colAttr.getY(src) * 0.9;
    newCol[dst * 3 + 2] = colAttr.getZ(src) * 0.9;
    newBaked[dst * 2] = bakedAttr.getX(src);
    newBaked[dst * 2 + 1] = bakedAttr.getY(src);
  }

  const oldIndices = idxAttr.array;
  const newIndices = new Uint32Array(newIdxCount);
  newIndices.set(oldIndices, 0);

  let ptr = baseIdxCount;
  for (let k = 0; k < bLen; k++) {
    const nextK = (k + 1) % bLen;
    const t0 = borderOrder[k];
    const t1 = borderOrder[nextK];
    const b0 = baseCount + k;
    const b1 = baseCount + nextK;
    newIndices[ptr++] = t0;
    newIndices[ptr++] = b0;
    newIndices[ptr++] = t1;
    newIndices[ptr++] = t1;
    newIndices[ptr++] = b0;
    newIndices[ptr++] = b1;
  }

  geo.setAttribute('position', new THREE.BufferAttribute(newPos, 3));
  geo.setAttribute('normal', new THREE.BufferAttribute(newNorm, 3));
  geo.setAttribute('uv', new THREE.BufferAttribute(newUv, 2));
  geo.setAttribute('color', new THREE.BufferAttribute(newCol, 3));
  geo.setAttribute('aBakedLight', new THREE.BufferAttribute(newBaked, 2));
  geo.setIndex(new THREE.BufferAttribute(newIndices, 1));
  return geo;
}

interface StreamTile {
  mesh: THREE.Mesh;
  gridX: number;
  gridZ: number;
  dirty: boolean;
}

export interface InfiniteTerrainStreamer {
  group: THREE.Group;
  update: (focusX: number, focusZ: number) => void;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Signed distance outside CORE_TERRAIN_RECT: negative inside, positive outside.
 */
function distOutsideCore(wx: number, wz: number): number {
  const dx = Math.max(CORE_TERRAIN_RECT.minX - wx, 0, wx - CORE_TERRAIN_RECT.maxX);
  const dz = Math.max(CORE_TERRAIN_RECT.minZ - wz, 0, wz - CORE_TERRAIN_RECT.maxZ);
  if (dx > 0 || dz > 0) return Math.hypot(dx, dz);
  const insideX = Math.min(wx - CORE_TERRAIN_RECT.minX, CORE_TERRAIN_RECT.maxX - wx);
  const insideZ = Math.min(wz - CORE_TERRAIN_RECT.minZ, CORE_TERRAIN_RECT.maxZ - wz);
  return -Math.min(insideX, insideZ);
}

/**
 * Continuous heightfield seamlessly extending groundHeightAt across infinite world
 * space with gentle rolling foothills past the core, clean river channel clearance,
 * and automatic tuck strictly underneath the high-detail Core terrain rectangle.
 */
function sampleInfiniteHeight(wx: number, wz: number, isOuterRing: boolean): number {
  let y = groundHeightAt(wx, wz);

  // Smooth mask where the dedicated high-detail Southern Himalayan range mesh lives (x in [-1950..2050], z in [2200..4150])
  const shInX = smoothstep(-2080, -1860, wx) * (1 - smoothstep(1960, 2180, wx));
  const shInZ = smoothstep(2080, 2240, wz) * (1 - smoothstep(4060, 4280, wz));
  const shMask = shInX * shInZ;

  // Subtle expansive hills ONLY on the distant outer horizon well beyond every playable village
  // (never add rolling offsets over Tapovan, its Ayodhya trail, Banyans, or plains the hero walks on!)
  const outsideDist = distOutsideCore(wx, wz);
  if (outsideDist > 40) {
    const farBlend = smoothstep(40, 420, outsideDist);
    // Zero rolling hills across the entire playable valley (Ayodhya, Demon Village, Tapovan & trail to Himalayas)
    const playableDist = Math.hypot(wx - 600, wz - 600);
    const farHorizonMask = smoothstep(2350, 2950, playableDist);
    const rishiDist = Math.hypot(wx - RISHI_VILLAGE_CENTER_X, wz - RISHI_VILLAGE_CENTER_Z);
    const rishiClearMask = smoothstep(185, 360, rishiDist);
    const trailZIn = smoothstep(380, 440, wz) * (1 - smoothstep(RISHI_VILLAGE_CENTER_Z, RISHI_VILLAGE_CENTER_Z + 120, wz));
    const trailClearMask = 1 - (1 - smoothstep(65, 165, Math.abs(wx - RISHI_VILLAGE_CENTER_X))) * trailZIn;

    // Keep the river corridor flat along its outer valley floor
    const rDist = wz >= -220 && wz <= 2230 ? Math.abs(wx - riverCenterX(wz)) : 9999;
    const riverValleyMask = smoothstep(riverHalfWidth(wz) + 28, riverHalfWidth(wz) + 180, rDist);
    const rolling =
      (Math.sin(wx * 0.0048) * Math.cos(wz * 0.0044) * 14.0 +
        Math.sin(wx * 0.0023 - wz * 0.0027) * 18.0 +
        Math.cos(wx * 0.009 + wz * 0.007) * 5.0) *
      farBlend *
      farHorizonMask *
      rishiClearMask *
      trailClearMask *
      riverValleyMask *
      (1 - shMask);
    // Northern Himalayan continuation strictly beyond z = -1040 (never raises Core border!)
    const northRidge =
      wz < -1060
        ? smoothstep(-1060, -1520, wz) *
          (1 - smoothstep(1400, 3200, Math.abs(wx))) *
          (42 + Math.abs(Math.sin(wx * 0.0065 + wz * 0.0052)) * 88)
        : 0;
    y += Math.max(-0.4, rolling) + northRidge;
  }

  // Lower coarse tiles strictly inside the carved river corridor south of the Core (stops before Southern Himalayas)
  // so the high-resolution InfiniteRiverSystem bed & water ribbon NEVER get buried.
  if (wz > 420 && wz < 2225) {
    const rc = riverCenterX(wz);
    const rw = riverHalfWidth(wz);
    const rDist = Math.abs(wx - rc);
    const clearHalfW = rw + (isOuterRing ? 82 : 44);
    const southEndFade = 1 - smoothstep(2140, 2220, wz);
    if (rDist < clearHalfW && southEndFade > 0.01) {
      const riverDip = (1 - smoothstep(rw + 10, clearHalfW, rDist)) * southEndFade;
      const safeFloorY = -6.85;
      y = y * (1 - riverDip) + safeFloorY * riverDip;
    }
  }

  // Overlap seamlessly and flush underneath all 4 edges of the high-detail static Core terrain rectangle
  // (eliminates the long rectangular seam trench/hole along Z = 460 beside/beneath the 2 km floating island!)
  if (outsideDist < 18) {
    if (isOuterRing) {
      const tuckAmt = 1 - smoothstep(-60, 18, outsideDist);
      y -= (CORE_TUCK_DEPTH + 10.0) * tuckAmt;
      if (outsideDist < -55) y -= 14.0;
    } else if (outsideDist >= -78) {
      // Flush overlap just 0.16m beneath Core -> zero Z-fighting AND zero sky-through seam cracks/trenches
      y -= 0.16;
    } else {
      // Only tuck deeper well inside Core interior where high-detail terrain fully covers
      const innerTuck = smoothstep(-78, -110, outsideDist);
      y -= 0.16 + innerTuck * 5.2;
    }
  } else if (shMask > 0.01) {
    // Tuck streaming tiles cleanly beneath the dedicated high-resolution Southern Himalaya mesh
    y -= (isOuterRing ? 14.0 : 8.5) * shMask;
  } else if (isOuterRing) {
    // Tuck outer continental ring well beneath the inner 5x5 mid-ring so coarse 240m chords never poke through hills or Tapovan
    y -= 24.0;
  }

  return y;
}

/**
 * Dual-ring continuous infinite terrain streamer:
 * - Inner mid-ring: 5×5 pooled 1200m × 1200m tiles (6 km × 6 km active detailed horizon)
 * - Outer continental ring: 3×3 pooled 4800m × 4800m tiles (14.4 km × 14.4 km unbroken world)
 * Every tile carries vertical downward seam skirts so ZERO mesh gaps or floating land
 * fragments ever appear anywhere as the player walks, rides, or flies.
 */
export function buildInfiniteTerrainStreamer(
  terrainMat: THREE.Material
): InfiniteTerrainStreamer {
  const group = new THREE.Group();
  group.name = 'InfiniteTerrainStreamer';

  const cGrass = new THREE.Color(0x62ab46);
  const cSand = new THREE.Color(0xdba96b);
  const cDrySteppe = new THREE.Color(0xa29c54);
  const cVulcanAsh = new THREE.Color(0x26212e);
  const cVulcanChar = new THREE.Color(0x191520);
  const cAlpine = new THREE.Color(0x3a7a38);
  const cSnow = new THREE.Color(0xeef6fc);
  const cTmp = new THREE.Color();
  const nTmp = new THREE.Vector3();
  let activeMidBounds: { minX: number; maxX: number; minZ: number; maxZ: number } | null = null;

  const populateTile = (
    tile: StreamTile,
    tileSize: number,
    seg: number,
    skirtDepth: number,
    isOuterRing: boolean
  ) => {
    const centerX = (tile.gridX + 0.5) * tileSize;
    const centerZ = (tile.gridZ + 0.5) * tileSize;
    const step = tileSize / seg;

    const geo = new THREE.PlaneGeometry(tileSize, tileSize, seg, seg);
    geo.rotateX(-Math.PI / 2);

    const pos = geo.attributes.position as THREE.BufferAttribute;
    const uv = geo.attributes.uv as THREE.BufferAttribute;
    const norm = geo.attributes.normal as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);
    const bakedLight = new Float32Array(pos.count * 2);

    for (let i = 0; i < pos.count; i++) {
      const wx = centerX + pos.getX(i);
      const wz = centerZ + pos.getZ(i);
      const wy = sampleInfiniteHeight(wx, wz, isOuterRing);
      pos.setY(i, wy);

      // Seamless world-space UV tiling
      uv.setXY(i, wx / 240, -wz / 240);

      // Analytical central-difference normals (no seams across adjacent tiles)
      const hL = sampleInfiniteHeight(wx - step, wz, isOuterRing);
      const hR = sampleInfiniteHeight(wx + step, wz, isOuterRing);
      const hD = sampleInfiniteHeight(wx, wz - step, isOuterRing);
      const hU = sampleInfiniteHeight(wx, wz + step, isOuterRing);
      nTmp.set((hL - hR) / (2 * step), 1.0, (hD - hU) / (2 * step)).normalize();
      norm.setXYZ(i, nTmp.x, nTmp.y, nTmp.z);

      // Biome color blending matching Core terrain: ONLY the fixed Demon Village is volcanic
      const rDist = wz >= -208 && wz <= 2215 ? Math.abs(wx - riverCenterX(wz)) : 9999;
      const demonBlend = getDemonZoneBlend(wx, wz);
      if (rDist < riverHalfWidth(wz) + 22) {
        cTmp.copy(cSand);
      } else if (demonBlend > 0.01) {
        const charPattern = Math.sin(wx * 0.04) * Math.cos(wz * 0.04);
        const ashCol = charPattern > 0.2 ? cVulcanChar : cVulcanAsh;
        cTmp.copy(cGrass).lerp(ashCol, demonBlend);
      } else if (wz < -180 && Math.abs(wx) < 1600) {
        const mBlend = smoothstep(-180, -340, wz) * (1 - smoothstep(1000, 1600, Math.abs(wx)));
        cTmp.copy(cGrass).lerp(cAlpine, mBlend);
        if (wy > 105) {
          cTmp.lerp(cSnow, smoothstep(105, 165, wy) * smoothstep(0.55, 0.85, nTmp.y));
        }
      } else if (wz > 2080 && wx > -2100 && wx < 2200 && wy > 14) {
        const snowBlend = smoothstep(14, 72, wy) * smoothstep(2080, 2280, wz);
        cTmp.copy(cGrass).lerp(cSnow, snowBlend);
      } else {
        // Subtle sunlit meadow variation across all normal lands (including east beyond Demon Village)
        const meadowShift = (Math.sin(wx * 0.008) * Math.cos(wz * 0.009) * 0.5 + 0.5) * 0.26;
        cTmp.copy(cGrass).lerp(cDrySteppe, meadowShift);
      }

      colors[i * 3] = cTmp.r;
      colors[i * 3 + 1] = cTmp.g;
      colors[i * 3 + 2] = cTmp.b;

      const skyAo = wy < -1.0 ? 0.84 : 0.98;
      const sunVis = 0.85 + 0.15 * THREE.MathUtils.clamp(nTmp.y, 0, 1);
      bakedLight[i * 2] = skyAo;
      bakedLight[i * 2 + 1] = sunVis;
    }

    // Remove coarse streaming triangles inside CORE_TERRAIN_RECT (and for outerRing, also inside the active midRing box)
    // BEFORE adding tile skirts so ZERO duplicate/low-resolution terrain mesh slab ever cuts across villages or Tapovan.
    const rawIdx = geo.getIndex();
    if (rawIdx) {
      const kept: number[] = [];
      // Keep midRing triangles overlapping 95m underneath ALL 4 Core edges to guarantee zero border gaps/holes
      const pad = isOuterRing ? 40 : 95;
      const inCoreInterior = (vi: number) => {
        const vx = centerX + pos.getX(vi);
        const vz = centerZ + pos.getZ(vi);
        return (
          vx > CORE_TERRAIN_RECT.minX + pad &&
          vx < CORE_TERRAIN_RECT.maxX - pad &&
          vz > CORE_TERRAIN_RECT.minZ + pad &&
          vz < CORE_TERRAIN_RECT.maxZ - pad
        );
      };
      const inMidCoverage = (vi: number) => {
        if (!isOuterRing || !activeMidBounds) return false;
        const vx = centerX + pos.getX(vi);
        const vz = centerZ + pos.getZ(vi);
        return (
          vx > activeMidBounds.minX + 60 &&
          vx < activeMidBounds.maxX - 60 &&
          vz > activeMidBounds.minZ + 60 &&
          vz < activeMidBounds.maxZ - 60
        );
      };
      for (let ti = 0; ti < rawIdx.count; ti += 3) {
        const a = rawIdx.getX(ti);
        const b = rawIdx.getX(ti + 1);
        const c = rawIdx.getX(ti + 2);
        const aIn = inCoreInterior(a) || inMidCoverage(a);
        const bIn = inCoreInterior(b) || inMidCoverage(b);
        const cIn = inCoreInterior(c) || inMidCoverage(c);
        // Outer ring (240m step) drops ANY triangle touching Core or inner midRing interior.
        // Mid ring (50m step) drops every triangle completely inside Core interior.
        if (isOuterRing ? (aIn || bIn || cIn) : (aIn && bIn && cIn)) {
          continue;
        }
        kept.push(a, b, c);
      }
      geo.setIndex(kept);
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.setAttribute('aBakedLight', new THREE.BufferAttribute(bakedLight, 2));
    appendTerrainEdgeSkirts(geo, seg, seg, skirtDepth);
    geo.computeBoundingBox();
    geo.computeBoundingSphere();

    tile.mesh.geometry.dispose();
    tile.mesh.geometry = geo;
    tile.mesh.position.set(centerX, 0, centerZ);
    tile.dirty = false;
  };

  const makeRing = (
    tileSize: number,
    seg: number,
    halfCount: number,
    skirtDepth: number,
    isOuterRing: boolean
  ) => {
    const tiles: StreamTile[] = [];
    for (let dz = -halfCount; dz <= halfCount; dz++) {
      for (let dx = -halfCount; dx <= halfCount; dx++) {
        const mesh = new THREE.Mesh(new THREE.BufferGeometry(), terrainMat);
        mesh.receiveShadow = !isOuterRing;
        mesh.frustumCulled = true; // Bounding sphere covers chunk + skirt; cull chunks behind camera for 60 FPS
        mesh.renderOrder = isOuterRing ? -2 : -1;
        group.add(mesh);
        tiles.push({ mesh, gridX: dx, gridZ: dz, dirty: true });
      }
    }

    let lastGx = Number.NaN;
    let lastGz = Number.NaN;

    const refresh = (fx: number, fz: number, forceRebuild = false) => {
      const gx = Math.floor(fx / tileSize);
      const gz = Math.floor(fz / tileSize);
      if (!forceRebuild && gx === lastGx && gz === lastGz) return;
      lastGx = gx;
      lastGz = gz;

      const want = new Set<string>();
      for (let dz = -halfCount; dz <= halfCount; dz++) {
        for (let dx = -halfCount; dx <= halfCount; dx++) {
          want.add(`${gx + dx},${gz + dz}`);
        }
      }

      // Reuse already-built tiles whose grid cell is still inside the window
      const freeTiles: StreamTile[] = [];
      for (let i = 0; i < tiles.length; i++) {
        const t = tiles[i];
        const key = `${t.gridX},${t.gridZ}`;
        if (!forceRebuild && !t.dirty && want.has(key)) {
          want.delete(key);
        } else {
          freeTiles.push(t);
        }
      }

      let ptr = 0;
      want.forEach((key) => {
        if (ptr >= freeTiles.length) return;
        const [txStr, tzStr] = key.split(',');
        const t = freeTiles[ptr++];
        t.gridX = Number(txStr);
        t.gridZ = Number(tzStr);
        populateTile(t, tileSize, seg, skirtDepth, isOuterRing);
      });
    };

    return { refresh };
  };

  const midTileSize = 1200;
  const midHalfCount = 2;
  let lastOuterMidGx = Number.NaN;
  let lastOuterMidGz = Number.NaN;
  const syncOuterWithMid = (fx: number, fz: number) => {
    const gx = Math.floor(fx / midTileSize);
    const gz = Math.floor(fz / midTileSize);
    activeMidBounds = {
      minX: (gx - midHalfCount) * midTileSize,
      maxX: (gx + midHalfCount + 1) * midTileSize,
      minZ: (gz - midHalfCount) * midTileSize,
      maxZ: (gz + midHalfCount + 1) * midTileSize,
    };
    const changed = gx !== lastOuterMidGx || gz !== lastOuterMidGz;
    lastOuterMidGx = gx;
    lastOuterMidGz = gz;
    outerRing.refresh(fx, fz, changed);
  };

  // Inner mid-ring: 5×5 × 1200m = 6 km × 6 km (step 50m, tight skirts)
  const midRing = makeRing(midTileSize, 24, midHalfCount, 18, false);
  // Outer continental ring: 3×3 × 4800m = 14.4 km × 14.4 km (step 240m, strictly outside midRing)
  const outerRing = makeRing(4800, 20, 1, 48, true);

  // Build initial rings centered around Ayodhya (0, 0) immediately so first frame is 100% seamless
  midRing.refresh(0, 0);
  syncOuterWithMid(0, 0);

  return {
    group,
    update(focusX: number, focusZ: number) {
      midRing.refresh(focusX, focusZ);
      syncOuterWithMid(focusX, focusZ);
    },
  };
}
