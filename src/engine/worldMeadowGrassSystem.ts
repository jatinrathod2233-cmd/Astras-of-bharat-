import * as THREE from 'three';
import {
  BRIDGE_HALF_WIDTH,
  BRIDGE_Z_LIST,
  DEMON_VILLAGE_CENTER_X,
  DEMON_VILLAGE_CENTER_Z,
  DEMON_VILLAGE_BLEND_RADIUS,
  groundHeightAt,
  isInsideDemonVillage,
  isInsideStepwellBasin,
  isInRiverWater,
  mountainStreamProximity,
  mountainTrailProximity,
  PALACE_CORE_POS,
  RIVER_SURFACE_Y,
  riverCenterX,
  riverHalfWidth,
} from './worldData';
import {
  attachRealGrassReedsPair,
  createPlaceholderGrassInstancedMesh,
  loadRealGrassReedsGltf,
} from './uploadedGrassCard';

export interface WorldMeadowGrassSystem {
  group: THREE.Group;
  getPatchCount: () => number;
  getSectorCount: () => number;
}

interface GrassPlacement {
  x: number;
  y: number;
  z: number;
  nx: number;
  ny: number;
  nz: number;
  sx: number;
  sy: number;
  reedsYMult?: number;
  yaw: number;
  r: number;
  g: number;
  b: number;
}

const _dummy = new THREE.Object3D();
const _worldUp = new THREE.Vector3(0, 1, 0);
const _norm = new THREE.Vector3();
const _slopeQuat = new THREE.Quaternion();
const _yawQuat = new THREE.Quaternion();
const _col = new THREE.Color();

/**
 * Blankets the ENTIRE game's open fields, plains, riverbanks, valleys,
 * orchards, eastern approaches, and southern Himalayan foothills with the
 * user's real uploaded 3D `grass/scene-1.gltf` + `grass/scene.bin` PBR
 * wildflower & reed carpet.
 *
 * Organized into frustum-culled spatial sectors (`SECTOR_SZ = 260m`) so only
 * patches inside the active camera view are rendered — keeping FPS smooth
 * even across the massive open world!
 */
export function buildWorldMeadowGrassSystem(
  isMobileTier = false,
  isSoftwareGl = false,
  maxAnisotropy = 4
): WorldMeadowGrassSystem {
  const group = new THREE.Group();
  group.name = 'WorldMeadowGrassSystem';

  // Kick off loading immediately
  void loadRealGrassReedsGltf(maxAnisotropy);

  let seed = 42071;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const sampleSlopeNormal = (x: number, z: number): { nx: number; ny: number; nz: number } => {
    const d = 2.4;
    const hL = groundHeightAt(x - d, z);
    const hR = groundHeightAt(x + d, z);
    const hD = groundHeightAt(x, z - d);
    const hU = groundHeightAt(x, z + d);
    const dhdx = (hR - hL) / (2 * d);
    const dhdz = (hU - hD) / (2 * d);
    const invLen = 1 / Math.hypot(-dhdx, 1, -dhdz);
    return { nx: -dhdx * invLen, ny: invLen, nz: -dhdz * invLen };
  };

  const isExcludedZone = (x: number, z: number): boolean => {
    if (isInRiverWater(x, z)) return true;
    if (isInsideStepwellBasin(x, z)) return true;

    // Exclude Demon Village volcanic/ash core
    if (isInsideDemonVillage(x, z)) return true;
    if (
      Math.hypot(x - DEMON_VILLAGE_CENTER_X, z - DEMON_VILLAGE_CENTER_Z) <
      DEMON_VILLAGE_BLEND_RADIUS + 20
    ) {
      return true;
    }

    // Keep Ram's 7-story palace courtyard & central stone plaza clear
    if (Math.hypot(x - PALACE_CORE_POS.x, z - PALACE_CORE_POS.z) < 42) return true;
    if (Math.hypot(x, z) < 20) return true;

    // Keep bridge decks and immediate stone bridgeheads clear
    for (let i = 0; i < BRIDGE_Z_LIST.length; i++) {
      const bz = BRIDGE_Z_LIST[i];
      if (Math.abs(z - bz) < 9.5 && Math.abs(x - riverCenterX(bz)) < riverHalfWidth(bz) + 14) {
        return true;
      }
    }

    // Respect northern mountain trails/streams when overlapping foothills
    if (z < -150) {
      if (mountainStreamProximity(x, z).dist < 4.5) return true;
      const tr = mountainTrailProximity(x, z);
      if (tr.dist < tr.halfWidth * 0.72) return true;
    }

    return false;
  };

  const SECTOR_SZ = 260;
  const sectors = new Map<string, GrassPlacement[]>();
  let totalPatches = 0;

  const pushPlacement = (p: GrassPlacement) => {
    const key = `${Math.floor(p.x / SECTOR_SZ)}:${Math.floor(p.z / SECTOR_SZ)}`;
    let list = sectors.get(key);
    if (!list) {
      list = [];
      sectors.set(key, list);
    }
    list.push(p);
    totalPatches++;
  };

  const addGridZone = (opts: {
    xMin: number;
    xMax: number;
    zMin: number;
    zMax: number;
    step: number;
    scaleMin: number;
    scaleMax: number;
    maxY: number;
    minY: number;
    skipFn?: (x: number, z: number) => boolean;
    jitter?: number;
  }) => {
    const j = opts.jitter ?? 0.85;
    for (let gx = opts.xMin; gx <= opts.xMax; gx += opts.step) {
      for (let gz = opts.zMin; gz <= opts.zMax; gz += opts.step) {
        const x = gx + (rand() - 0.5) * opts.step * j;
        const z = gz + (rand() - 0.5) * opts.step * j;
        if (opts.skipFn && opts.skipFn(x, z)) continue;
        if (isExcludedZone(x, z)) continue;

        const y = groundHeightAt(x, z);
        if (y < opts.minY || y > opts.maxY) continue;

        const sn = sampleSlopeNormal(x, z);
        if (sn.ny < 0.42) continue;

        const s = opts.scaleMin + rand() * (opts.scaleMax - opts.scaleMin);
        const sy = s * (0.9 + rand() * 0.36);
        // Sample rim hover so patches on rolling hills/foothills never leave an edge floating
        const r = 3.8 * s;
        const safeNy = Math.max(0.42, sn.ny);
        let maxHover = 0;
        for (let k = 0; k < 4; k++) {
          const dx = k === 0 ? r : k === 1 ? -r : 0;
          const dz = k === 2 ? r : k === 3 ? -r : 0;
          const hover = y - (sn.nx * dx + sn.nz * dz) / safeNy - groundHeightAt(x + dx, z + dz);
          if (hover > maxHover) maxHover = hover;
        }
        if (maxHover > 1.35) continue;

        // Subtle near-white sunlit tint multipliers keep the real green grass &
        // yellow/lavender/blue/orange wildflowers vibrant and natural
        const rRand = rand();
        if (rRand < 0.18) {
          _col.setRGB(0.98, 0.96, 0.86); // gentle warm golden meadow patch
        } else if (rRand < 0.35) {
          _col.setRGB(0.84, 0.94, 0.80); // cool lush shade green
        } else {
          const v = 0.86 + rand() * 0.14;
          _col.setRGB(v, Math.min(1, v * 1.02), v * 0.96);
        }

        pushPlacement({
          x,
          y: y - Math.max(0.12, maxHover + 0.08),
          z,
          nx: sn.nx,
          ny: sn.ny,
          nz: sn.nz,
          sx: s,
          sy,
          yaw: rand() * Math.PI * 2,
          r: _col.r,
          g: _col.g,
          b: _col.b,
        });
      }
    }
  };

  const denseBoost = isSoftwareGl ? 1.45 : isMobileTier ? 1.28 : 1.0;

  // ZONE A: Central Ayodhya Plains, Riverbanks, Gardens & Hero Spawn Medan (dense lush carpet!)
  addGridZone({
    xMin: -440,
    xMax: 440,
    zMin: -165,
    zMax: 520,
    step: 28 * denseBoost,
    scaleMin: 1.05 * Math.min(1.25, denseBoost),
    scaleMax: 1.55 * Math.min(1.25, denseBoost),
    minY: -0.25,
    maxY: 48,
  });

  // Extra near-spawn lush meadow framing around Ayodhya (so close-up view looks overflowing!)
  addGridZone({
    xMin: -180,
    xMax: 180,
    zMin: -155,
    zMax: 180,
    step: 19 * denseBoost,
    scaleMin: 0.72,
    scaleMax: 1.12,
    minY: -0.25,
    maxY: 28,
  });

  // ZONE B: Western Orchards, Groves & Rolling Valleys
  addGridZone({
    xMin: -1350,
    xMax: -440,
    zMin: -540,
    zMax: 580,
    step: 62 * denseBoost,
    scaleMin: 1.55,
    scaleMax: 2.35,
    minY: -0.2,
    maxY: 95,
  });

  // ZONE C: Eastern Plains leading toward Demon Village (stops cleanly before ash/lava!)
  addGridZone({
    xMin: 440,
    xMax: 2210,
    zMin: -560,
    zMax: 560,
    step: 64 * denseBoost,
    scaleMin: 1.55,
    scaleMax: 2.35,
    minY: -0.2,
    maxY: 95,
  });

  // ZONE D: Southern Plains & Lower South Himalayan Foothills (below snow line y < 145)
  addGridZone({
    xMin: -1020,
    xMax: 1020,
    zMin: 520,
    zMax: 2680,
    step: 76 * denseBoost,
    scaleMin: 1.65,
    scaleMax: 2.65,
    minY: -0.2,
    maxY: 145,
  });

  // ZONE D2: Lush matching meadow grass carpet across the sealed corridor beneath the 2 km floating island & Z=460 seam
  addGridZone({
    xMin: 240,
    xMax: 2280,
    zMin: -160,
    zMax: 620,
    step: 38 * denseBoost,
    scaleMin: 1.18,
    scaleMax: 1.68,
    minY: -0.2,
    maxY: 42,
  });

  // ZONE E: ENTIRE SARAYU RIVERBANKS (BOTH West & East banks, z = -218 .. +2192, ~4.8 km!)
  // Natural 3-row shoreline ecology: wet-edge tall swaying reeds -> mid-bank wildflower berm -> upper meadow blend
  const riverStepZ = isSoftwareGl ? 17.5 : isMobileTier ? 14.0 : 10.5;
  const tryPushRiverbankGrass = (
    x: number,
    z: number,
    sinkY: number,
    sx: number,
    sy: number,
    reedsYMult: number,
    r: number,
    g: number,
    b: number
  ) => {
    if (isInRiverWater(x, z)) return;
    if (isInsideStepwellBasin(x, z)) return;
    if (Math.hypot(x - PALACE_CORE_POS.x, z - PALACE_CORE_POS.z) < 40) return;

    const y = groundHeightAt(x, z);
    if (y < RIVER_SURFACE_Y + 0.06 || y > 95) return;

    const sn = sampleSlopeNormal(x, z);
    if (sn.ny < 0.25) return;

    pushPlacement({
      x,
      y: y - sinkY,
      z,
      nx: sn.nx,
      ny: sn.ny,
      nz: sn.nz,
      sx,
      sy,
      reedsYMult,
      yaw: rand() * Math.PI * 2,
      r,
      g,
      b,
    });
  };

  for (let z = -218; z <= 2192; z += riverStepZ) {
    // Leave stone bridge decks and immediate bridgeheads cleanly unobstructed
    let nearBridge = false;
    for (let i = 0; i < BRIDGE_Z_LIST.length; i++) {
      if (Math.abs(z - BRIDGE_Z_LIST[i]) < BRIDGE_HALF_WIDTH + 3.4) {
        nearBridge = true;
        break;
      }
    }
    if (nearBridge) continue;

    const rc = riverCenterX(z);
    const rw = riverHalfWidth(z);

    for (let sideIdx = 0; sideIdx < 2; sideIdx++) {
      const side = sideIdx === 0 ? -1 : 1;
      // Organic wave rhythm creates thick reed beds mixed with small natural sandy coves
      const clumpWave =
        Math.sin(z * 0.048 + side * 1.45) * 0.5 +
        Math.cos(z * 0.115 - side * 0.8) * 0.5;

      // 1) Waterline swaying tall reeds & moist lush emerald edge
      if (clumpWave > -0.68) {
        const zOff = (rand() - 0.5) * riverStepZ * 0.72;
        const rz = z + zOff;
        const rrc = riverCenterX(rz);
        const rrw = riverHalfWidth(rz);
        const edgeDist = 0.75 + rand() * 2.15;
        const rx = rrc + side * (rrw + edgeDist);
        const s = (0.64 + rand() * 0.42) * Math.min(1.2, denseBoost);
        const sy = s * (0.95 + rand() * 0.35);
        tryPushRiverbankGrass(
          rx,
          rz,
          0.14,
          s,
          sy,
          1.38 + rand() * 0.25,
          0.80 + rand() * 0.10,
          0.95 + rand() * 0.05,
          0.79 + rand() * 0.09
        );
      }

      // 2) Mid-bank natural wildflower grass berm (continuous lush carpet hugging the curve)
      if (clumpWave > -0.85) {
        const zOff = (rand() - 0.5) * riverStepZ * 0.82;
        const mz = z + zOff;
        const mrc = riverCenterX(mz);
        const mrw = riverHalfWidth(mz);
        const midDist = 2.8 + rand() * 4.4;
        const mx = mrc + side * (mrw + midDist);
        const s = (0.78 + rand() * 0.52) * Math.min(1.25, denseBoost);
        const sy = s * (0.92 + rand() * 0.32);
        const tintV = 0.86 + rand() * 0.13;
        const isWarm = rand() < 0.22;
        tryPushRiverbankGrass(
          mx,
          mz,
          0.10,
          s,
          sy,
          1.15 + rand() * 0.2,
          isWarm ? 0.98 : tintV * 0.96,
          isWarm ? 0.96 : Math.min(1, tintV * 1.03),
          isWarm ? 0.84 : tintV * 0.92
        );
      }

      // 3) Upper bank feathering smoothly into surrounding Ayodhya plains & valley meadow
      if (rand() < 0.68) {
        const zOff = (rand() - 0.5) * riverStepZ * 0.9;
        const uz = z + zOff;
        const urc = riverCenterX(uz);
        const urw = riverHalfWidth(uz);
        const upperDist = 7.2 + rand() * 5.8;
        const ux = urc + side * (urw + upperDist);
        const s = (0.94 + rand() * 0.58) * Math.min(1.28, denseBoost);
        const sy = s * (0.90 + rand() * 0.30);
        const tintV = 0.88 + rand() * 0.12;
        tryPushRiverbankGrass(
          ux,
          uz,
          0.08,
          s,
          sy,
          1.0,
          tintV,
          Math.min(1, tintV * 1.01),
          tintV * 0.93
        );
      }
    }

    // Also add subtle natural wet-edge tufts flanking the rounded head plunge pool rim
    if (z <= -178 && z >= -214 && rand() < 0.8) {
      const side = rand() < 0.5 ? -1 : 1;
      const hx = rc + side * (rw + 1.2 + rand() * 3.0);
      tryPushRiverbankGrass(
        hx,
        z + (rand() - 0.5) * 4.5,
        0.13,
        0.72 + rand() * 0.38,
        0.95 + rand() * 0.35,
        1.32,
        0.82,
        0.96,
        0.82
      );
    }
  }

  // Build frustum-culled sector pairs (GrassBase + Grass_Reeds real GLTF meshes!)
  sectors.forEach((items, key) => {
    const baseInst = createPlaceholderGrassInstancedMesh(items.length);
    const reedsInst = createPlaceholderGrassInstancedMesh(items.length);
    baseInst.name = `MeadowGrassBase_${key}`;
    reedsInst.name = `MeadowGrassReeds_${key}`;
    baseInst.frustumCulled = true;
    reedsInst.frustumCulled = true;

    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      _norm.set(it.nx, it.ny, it.nz).normalize();
      _slopeQuat.setFromUnitVectors(_worldUp, _norm);
      _yawQuat.setFromAxisAngle(_worldUp, it.yaw);

      _dummy.position.set(it.x, it.y, it.z);
      _dummy.quaternion.copy(_slopeQuat).multiply(_yawQuat);
      _dummy.scale.set(it.sx, it.sy, it.sx);
      _dummy.updateMatrix();
      baseInst.setMatrixAt(i, _dummy.matrix);

      if (it.reedsYMult && it.reedsYMult !== 1) {
        _dummy.scale.set(it.sx, it.sy * it.reedsYMult, it.sx);
        _dummy.updateMatrix();
      }
      reedsInst.setMatrixAt(i, _dummy.matrix);

      _col.setRGB(it.r, it.g, it.b);
      baseInst.setColorAt(i, _col);
      reedsInst.setColorAt(i, _col);
    }

    baseInst.instanceMatrix.needsUpdate = true;
    reedsInst.instanceMatrix.needsUpdate = true;
    if (baseInst.instanceColor) baseInst.instanceColor.needsUpdate = true;
    if (reedsInst.instanceColor) reedsInst.instanceColor.needsUpdate = true;

    attachRealGrassReedsPair(baseInst, reedsInst, maxAnisotropy);
    group.add(baseInst, reedsInst);
  });

  return {
    group,
    getPatchCount: () => totalPatches,
    getSectorCount: () => sectors.size,
  };
}
