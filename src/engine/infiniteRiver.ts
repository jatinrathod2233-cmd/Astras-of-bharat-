import * as THREE from 'three';
import {
  groundHeightAt,
  RIVER_SURFACE_Y,
  riverCenterX,
  riverHalfWidth,
} from './worldData';

const HEADWATER_Z = -218;
const CORE_SOUTH_Z = 446; // Overlaps Core terrain (maxZ 460) by 14m for a completely invisible stitch
const MAX_RIVER_SOUTH_Z = 2210; // Ends cleanly in a glacial basin right in front of the 3 km Southern Himalayas
const MIN_WATER_SPAN_Z = MAX_RIVER_SOUTH_Z;

export interface InfiniteRiverSystem {
  group: THREE.Group;
  waterMesh: THREE.Mesh;
  extendedBedMesh: THREE.Mesh;
  update: (focusZ: number) => void;
}

function smoothstep(e0: number, e1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0)));
  return t * t * (3 - 2 * t);
}

/**
 * Single unbroken, frustum-cull-safe Sarayu River spline + sculpted extended
 * sandy riverbank collar spanning continuously from the Himalayan Mountain Fountain
 * plunge pool (-218m) far past the camera far plane (5,400m+ and expanding dynamically).
 */
export function buildInfiniteRiverSystem(
  waterMat: THREE.Material,
  terrainMat: THREE.Material
): InfiniteRiverSystem {
  const group = new THREE.Group();
  group.name = 'InfiniteSarayuRiverSpline';

  const waterMesh = new THREE.Mesh(new THREE.BufferGeometry(), waterMat);
  waterMesh.name = 'SarayuWaterContinuousSpline';
  waterMesh.renderOrder = 2;
  waterMesh.frustumCulled = false; // Unbroken ribbon across the full horizon
  group.add(waterMesh);

  const extendedBedMesh = new THREE.Mesh(new THREE.BufferGeometry(), terrainMat);
  extendedBedMesh.name = 'SarayuExtendedBedAndBanks';
  extendedBedMesh.receiveShadow = true;
  extendedBedMesh.frustumCulled = false;
  extendedBedMesh.renderOrder = 0;
  group.add(extendedBedMesh);

  const cGrass = new THREE.Color(0x62ab46);
  const cSand = new THREE.Color(0xe2ba7a);
  const cStreamBed = new THREE.Color(0x5a91a2);
  const cTmp = new THREE.Color();
  const nTmp = new THREE.Vector3();

  let currentEndZ = 0;

  const rebuildSpline = (endZ: number) => {
    currentEndZ = endZ;

    // 1. Non-uniform Z samples kept tight enough relative to valley meander so water
    // edges NEVER sawtooth or poke through sculpted riverbanks at any distance.
    const zSamples: number[] = [];
    let z = HEADWATER_Z;
    while (z < endZ) {
      zSamples.push(z);
      if (z < 220) {
        z += 4.0;
      } else if (z < 900) {
        z += 8.5;
      } else if (z < 2200) {
        z += 15.0;
      } else {
        z += 28.0;
      }
    }
    zSamples.push(endZ);

    const rows = zSamples.length;
    const cols = 13; // 12 lateral quads across river width + bank tuck
    const vertCount = rows * cols;
    const wPos = new Float32Array(vertCount * 3);
    const wNorm = new Float32Array(vertCount * 3);
    const wUv = new Float32Array(vertCount * 2);
    const wIdx = new Uint32Array((rows - 1) * (cols - 1) * 6);

    for (let r = 0; r < rows; r++) {
      const wz = zSamples[r];
      const rc = riverCenterX(wz);
      const rw = riverHalfWidth(wz);
      // Rounded sacred plunge pool tucked neatly inside the north fountain cliff base,
      // and widened glacial delta basin tapering softly before the Southern Himalayas
      const headTaper = smoothstep(HEADWATER_Z, HEADWATER_Z + 14, wz);
      const southTaper = 1 - smoothstep(MAX_RIVER_SOUTH_Z - 36, MAX_RIVER_SOUTH_Z, wz);
      const southPoolWiden = smoothstep(MAX_RIVER_SOUTH_Z - 140, MAX_RIVER_SOUTH_Z - 36, wz) * 14.0;
      const halfSpan = ((rw + 2.6) + southPoolWiden) * (0.58 + 0.42 * headTaper) * Math.max(0.18, southTaper);
      const vCoord = wz / 28.0;

      for (let c = 0; c < cols; c++) {
        const u = c / (cols - 1); // 0..1 across width
        const lat = (u - 0.5) * 2.0; // -1..+1
        const wx = rc + lat * halfSpan;
        const idx = r * cols + c;
        wPos[idx * 3] = wx;
        wPos[idx * 3 + 1] = RIVER_SURFACE_Y;
        wPos[idx * 3 + 2] = wz;
        wNorm[idx * 3] = 0;
        wNorm[idx * 3 + 1] = 1;
        wNorm[idx * 3 + 2] = 0;
        wUv[idx * 2] = u;
        wUv[idx * 2 + 1] = vCoord;
      }
    }

    let wp = 0;
    for (let r = 0; r < rows - 1; r++) {
      for (let c = 0; c < cols - 1; c++) {
        const a = r * cols + c;
        const b = a + 1;
        const d = a + cols;
        const e = d + 1;
        wIdx[wp++] = a;
        wIdx[wp++] = d;
        wIdx[wp++] = b;
        wIdx[wp++] = b;
        wIdx[wp++] = d;
        wIdx[wp++] = e;
      }
    }

    const wGeo = new THREE.BufferGeometry();
    wGeo.setAttribute('position', new THREE.BufferAttribute(wPos, 3));
    wGeo.setAttribute('normal', new THREE.BufferAttribute(wNorm, 3));
    wGeo.setAttribute('uv', new THREE.BufferAttribute(wUv, 2));
    wGeo.setIndex(new THREE.BufferAttribute(wIdx, 1));
    wGeo.computeBoundingBox();
    wGeo.computeBoundingSphere();

    waterMesh.geometry.dispose();
    waterMesh.geometry = wGeo;

    // 2. Continuous Sculpted Riverbed & Sandy Banks Collar from CORE_SOUTH_Z -> endZ
    const bZs: number[] = [];
    let bz = CORE_SOUTH_Z;
    while (bz < endZ) {
      bZs.push(bz);
      if (bz < 1200) bz += 12.0;
      else if (bz < 2600) bz += 22.0;
      else bz += 40.0;
    }
    bZs.push(endZ);

    const bRows = bZs.length;
    const latFracs = [-3.0, -2.0, -1.4, -1.02, -0.72, -0.32, 0.0, 0.32, 0.72, 1.02, 1.4, 2.0, 3.0];
    const bCols = latFracs.length;
    const bVerts = bRows * bCols;

    const bPos = new Float32Array(bVerts * 3);
    const bNorm = new Float32Array(bVerts * 3);
    const bUv = new Float32Array(bVerts * 2);
    const bCol = new Float32Array(bVerts * 3);
    const bBaked = new Float32Array(bVerts * 2);
    const bIdx = new Uint32Array((bRows - 1) * (bCols - 1) * 6);

    const evalBankY = (wx: number, wz: number, fracAbs: number, rw: number): number => {
      const groundY = groundHeightAt(wx, wz);
      if (fracAbs <= 1.02) {
        const tRim = smoothstep(0.28, 1.02, fracAbs);
        return -6.75 * (1 - tRim) + (RIVER_SURFACE_Y - 0.1) * tRim;
      }
      if (fracAbs <= 1.48) {
        const bankT = smoothstep(1.02, 1.48, fracAbs);
        return (RIVER_SURFACE_Y + 0.16) * (1 - bankT) + Math.max(0.1, groundY) * bankT;
      }
      const edgeTuck = smoothstep(2.2, 3.0, fracAbs) * 0.65;
      void rw;
      return Math.max(-0.08, groundY) - edgeTuck;
    };

    for (let r = 0; r < bRows; r++) {
      const wz = bZs[r];
      const rc = riverCenterX(wz);
      const rw = riverHalfWidth(wz);
      const stitchFade = smoothstep(CORE_SOUTH_Z, CORE_SOUTH_Z + 18, wz);

      for (let c = 0; c < bCols; c++) {
        const f = latFracs[c];
        const fAbs = Math.abs(f);
        const wx = rc + f * rw;
        // Tuck leading edge slightly under Core southern lip for zero seam
        const wy = evalBankY(wx, wz, fAbs, rw) - (1 - stitchFade) * 0.25;
        const idx = r * bCols + c;

        bPos[idx * 3] = wx;
        bPos[idx * 3 + 1] = wy;
        bPos[idx * 3 + 2] = wz;
        bUv[idx * 2] = wx / 240;
        bUv[idx * 2 + 1] = -wz / 240;

        // Smooth analytical normal
        const eps = 2.0;
        const fL = Math.abs((wx - eps - rc) / Math.max(1, rw));
        const fR = Math.abs((wx + eps - rc) / Math.max(1, rw));
        const hL = evalBankY(wx - eps, wz, fL, rw);
        const hR = evalBankY(wx + eps, wz, fR, rw);
        const hD = evalBankY(wx, wz - eps, fAbs, rw);
        const hU = evalBankY(wx, wz + eps, fAbs, rw);
        nTmp.set((hL - hR) / (2 * eps), 1.0, (hD - hU) / (2 * eps)).normalize();
        bNorm[idx * 3] = nTmp.x;
        bNorm[idx * 3 + 1] = nTmp.y;
        bNorm[idx * 3 + 2] = nTmp.z;

        if (fAbs < 0.92) {
          cTmp.copy(cStreamBed).lerp(cSand, smoothstep(0.55, 0.92, fAbs));
        } else if (fAbs < 1.65) {
          cTmp.copy(cSand).lerp(cGrass, smoothstep(1.22, 1.65, fAbs));
        } else {
          cTmp.copy(cGrass);
        }

        bCol[idx * 3] = cTmp.r;
        bCol[idx * 3 + 1] = cTmp.g;
        bCol[idx * 3 + 2] = cTmp.b;

        bBaked[idx * 2] = fAbs < 1.05 ? 0.85 : 0.98;
        bBaked[idx * 2 + 1] = 0.88 + 0.12 * nTmp.y;
      }
    }

    let bp = 0;
    for (let r = 0; r < bRows - 1; r++) {
      for (let c = 0; c < bCols - 1; c++) {
        const a = r * bCols + c;
        const b = a + 1;
        const d = a + bCols;
        const e = d + 1;
        bIdx[bp++] = a;
        bIdx[bp++] = d;
        bIdx[bp++] = b;
        bIdx[bp++] = b;
        bIdx[bp++] = d;
        bIdx[bp++] = e;
      }
    }

    const bGeo = new THREE.BufferGeometry();
    bGeo.setAttribute('position', new THREE.BufferAttribute(bPos, 3));
    bGeo.setAttribute('normal', new THREE.BufferAttribute(bNorm, 3));
    bGeo.setAttribute('uv', new THREE.BufferAttribute(bUv, 2));
    bGeo.setAttribute('color', new THREE.BufferAttribute(bCol, 3));
    bGeo.setAttribute('aBakedLight', new THREE.BufferAttribute(bBaked, 2));
    bGeo.setIndex(new THREE.BufferAttribute(bIdx, 1));
    bGeo.computeBoundingBox();
    bGeo.computeBoundingSphere();

    extendedBedMesh.geometry.dispose();
    extendedBedMesh.geometry = bGeo;
  };

  rebuildSpline(MIN_WATER_SPAN_Z);

  return {
    group,
    waterMesh,
    extendedBedMesh,
    update(focusZ: number) {
      void focusZ;
      if (currentEndZ !== MAX_RIVER_SOUTH_Z) {
        rebuildSpline(MAX_RIVER_SOUTH_Z);
      }
    },
  };
}
