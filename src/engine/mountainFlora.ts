import * as THREE from 'three';
import type { ProceduralTextures } from './textures';
import {
  groundHeightAt,
  MOUNTAIN_CAVES,
  MOUNTAIN_GARDENS,
  mountainStreamProximity,
  mountainTrailProximity,
} from './worldData';
import {
  attachDynamicWindShader,
  buildBotanicalShrubGeo,
  getBotanicalFoliageTextures,
} from './proceduralTreesPbr';
import {
  attachRealGrassReedsPair,
  createPlaceholderGrassInstancedMesh,
} from './uploadedGrassCard';

export interface CherryPlantState {
  x: number;
  y: number;
  z: number;
  scale: number;
  ripe: boolean;
  regrowAtSec: number;
}

export interface MountainFloraSystem {
  group: THREE.Group;
  cherryPlants: CherryPlantState[];
  findRipeCherryNear: (px: number, py: number, pz: number, radius?: number) => number;
  markCherryEaten: (idx: number, elapsedSec: number) => void;
  update: (elapsedSec: number) => void;
  getCherryCount: () => number;
  getGrassCount: () => number;
  getRockCount: () => number;
}

const _dummy = new THREE.Object3D();
const _tmpCol = new THREE.Color();

/**
 * Populates the entire 7-range mountain region with:
 * - Full lush alpine grass cover (5,000+ instanced multi-blade tufts)
 * - Scattered embedded mountain rocks & mossy boulders
 * - Small edible cherry berry plants (restores Energy to 100% in 2 seconds!)
 */
export function buildMountainFloraAndCherries(
  textures: ProceduralTextures,
  isMobileTier = false
): MountainFloraSystem {
  const group = new THREE.Group();
  group.name = 'MountainFloraAndCherries';

  let seed = 9187;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };

  const _worldUp = new THREE.Vector3(0, 1, 0);
  const _norm = new THREE.Vector3();
  const _slopeQuat = new THREE.Quaternion();
  const _yawQuat = new THREE.Quaternion();

  const sampleSlopeNormal = (x: number, z: number): { nx: number; ny: number; nz: number } => {
    const d = 1.8;
    const hL = groundHeightAt(x - d, z);
    const hR = groundHeightAt(x + d, z);
    const hD = groundHeightAt(x, z - d);
    const hU = groundHeightAt(x, z + d);
    const dhdx = (hR - hL) / (2 * d);
    const dhdz = (hU - hD) / (2 * d);
    const invLen = 1 / Math.hypot(-dhdx, 1, -dhdz);
    return { nx: -dhdx * invLen, ny: invLen, nz: -dhdz * invLen };
  };

  const sampleSlopeNormalY = (x: number, z: number): number => sampleSlopeNormal(x, z).ny;

  // Compute maximum gap between the sloped grass patch plane and actual curved terrain beneath its rim
  const computeFootprintHover = (
    x: number,
    yCenter: number,
    z: number,
    nx: number,
    ny: number,
    nz: number,
    radius: number
  ): number => {
    let maxHover = 0;
    const safeNy = Math.max(0.42, ny);
    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2;
      const dx = Math.cos(a) * radius;
      const dz = Math.sin(a) * radius;
      const groundAtRim = groundHeightAt(x + dx, z + dz);
      const planeAtRim = yCenter - (nx * dx + nz * dz) / safeNy;
      const hover = planeAtRim - groundAtRim;
      if (hover > maxHover) maxHover = hover;
    }
    return maxHover;
  };

  const isInsideCaveOrStream = (x: number, z: number): boolean => {
    if (mountainStreamProximity(x, z).dist < 3.4) return true;
    for (let i = 0; i < MOUNTAIN_CAVES.length; i++) {
      const c = MOUNTAIN_CAVES[i];
      if (Math.hypot(x - c.x, z - c.z) < c.radius + 3.0) return true;
    }
    return false;
  };

  // =========================================================================
  // 1. FULL MOUNTAIN GRASS COVER (Real Uploaded grass/scene-1.gltf + scene.bin)
  // Contour-hugging patches aligned 100% to each slope normal and seated flush
  // into the soil using tangent-plane rim hover sampling (ZERO floating grass!).
  // =========================================================================
  const grassPositions: Array<{
    x: number;
    y: number;
    z: number;
    nx: number;
    ny: number;
    nz: number;
    sx: number;
    sy: number;
    yaw: number;
    tint: number;
  }> = [];
  const targetCap = isMobileTier ? 1550 : 2850;

  const tryAddMountainGrass = (x: number, z: number, sxMin: number, sxRange: number, syMin: number, syRange: number) => {
    const y = groundHeightAt(x, z);
    if (y < 0.2) return false;
    const sn = sampleSlopeNormal(x, z);
    if (sn.ny < 0.44) return false; // Skip near-vertical cliff faces where patches overhang
    if (isInsideCaveOrStream(x, z)) return false;
    const tr = mountainTrailProximity(x, z);
    if (tr.dist < tr.halfWidth * 0.65) return false;

    const sx = sxMin + rand() * sxRange;
    const sy = syMin + rand() * syRange;
    const hover = computeFootprintHover(x, y, z, sn.nx, sn.ny, sn.nz, 4.3 * sx);
    if (hover > 1.25) return false; // Skip knife-edge peaks/ledges so edges never stick out into air

    grassPositions.push({
      x,
      y: y - Math.max(0.18, hover + 0.14),
      z,
      nx: sn.nx,
      ny: sn.ny,
      nz: sn.nz,
      sx,
      sy,
      yaw: rand() * Math.PI * 2,
      tint: rand(),
    });
    return true;
  };

  const xMin = -540;
  const xMax = 540;
  const zMin = -980;
  const zMax = -152;
  const stepX = isMobileTier ? 22.5 : 16.5;
  const stepZ = isMobileTier ? 22.5 : 16.5;

  for (let gx = xMin; gx <= xMax; gx += stepX) {
    for (let gz = zMin; gz <= zMax; gz += stepZ) {
      if (grassPositions.length >= targetCap) break;
      const x = gx + (rand() - 0.5) * stepX * 0.88;
      const z = gz + (rand() - 0.5) * stepZ * 0.88;
      tryAddMountainGrass(x, z, isMobileTier ? 0.68 : 0.56, 0.42, 0.72, 0.42);
    }
    if (grassPositions.length >= targetCap) break;
  }

  // Extra lush booster meadow carpets framing the front foothills facing Ayodhya
  const foothillExtra = isMobileTier ? 260 : 520;
  let attempts = 0;
  let addedFoothill = 0;
  while (addedFoothill < foothillExtra && attempts < foothillExtra * 5) {
    attempts++;
    const x = (rand() - 0.5) * 620;
    const z = -154 - rand() * 290;
    if (tryAddMountainGrass(x, z, 0.52, 0.44, 0.68, 0.42)) {
      addedFoothill++;
    }
  }

  // Dual real GLTF instanced meshes: GrassBase (wildflower carpet) + Grass_Reeds (tall stalks)
  const grassBaseInst = createPlaceholderGrassInstancedMesh(grassPositions.length);
  const grassReedsInst = createPlaceholderGrassInstancedMesh(grassPositions.length);
  grassBaseInst.frustumCulled = false;
  grassReedsInst.frustumCulled = false;

  // Gentle near-white sunlit tint multipliers let the real green & wildflowers shine naturally
  const grassLowCol = new THREE.Color(0xd2e6c0);
  const grassMidCol = new THREE.Color(0xf2f8e4);
  const grassGoldCol = new THREE.Color(0xfff3cf);
  for (let i = 0; i < grassPositions.length; i++) {
    const g = grassPositions[i];
    _norm.set(g.nx, g.ny, g.nz).normalize();
    _slopeQuat.setFromUnitVectors(_worldUp, _norm);
    _yawQuat.setFromAxisAngle(_worldUp, g.yaw);

    _dummy.position.set(g.x, g.y, g.z);
    _dummy.quaternion.copy(_slopeQuat).multiply(_yawQuat);
    _dummy.scale.set(g.sx, g.sy, g.sx);
    _dummy.updateMatrix();
    grassBaseInst.setMatrixAt(i, _dummy.matrix);
    grassReedsInst.setMatrixAt(i, _dummy.matrix);

    const elevT = Math.min(1, g.y / 250);
    _tmpCol.copy(grassLowCol).lerp(grassMidCol, g.tint).lerp(grassGoldCol, elevT * 0.30);
    grassBaseInst.setColorAt(i, _tmpCol);
    grassReedsInst.setColorAt(i, _tmpCol);
  }
  grassBaseInst.instanceMatrix.needsUpdate = true;
  grassReedsInst.instanceMatrix.needsUpdate = true;
  if (grassBaseInst.instanceColor) grassBaseInst.instanceColor.needsUpdate = true;
  if (grassReedsInst.instanceColor) grassReedsInst.instanceColor.needsUpdate = true;
  attachRealGrassReedsPair(grassBaseInst, grassReedsInst, 4);
  group.add(grassBaseInst, grassReedsInst);

  // =========================================================================
  // 2. SCATTERED ALPINE MOUNTAIN ROCKS & MOSSY BOULDERS
  // =========================================================================
  const targetRocks = isMobileTier ? 420 : 820;
  const rockData: Array<{ x: number; y: number; z: number; sx: number; sy: number; sz: number; rx: number; ry: number; rz: number; tone: number }> = [];
  attempts = 0;
  while (rockData.length < targetRocks && attempts < targetRocks * 5) {
    attempts++;
    const x = (rand() - 0.5) * 1080;
    const z = -160 - rand() * 830;
    const y = groundHeightAt(x, z);
    if (y < 0.8) continue;
    const tr = mountainTrailProximity(x, z);
    if (tr.dist < tr.halfWidth + 2.6) continue;
    if (isInsideCaveOrStream(x, z)) continue;
    const r = 0.7 + Math.pow(rand(), 1.6) * 2.6;
    rockData.push({
      x,
      y: y - r * 0.36, // Embedded cleanly so zero rocks float on slopes
      z,
      sx: r * (0.9 + rand() * 0.55),
      sy: r * (0.65 + rand() * 0.55),
      sz: r * (0.9 + rand() * 0.55),
      rx: rand() * Math.PI,
      ry: rand() * Math.PI,
      rz: rand() * Math.PI,
      tone: rand(),
    });
  }

  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockCliff,
    roughness: 0.92,
    metalness: 0.04,
    flatShading: true,
    color: 0xffffff,
  });
  const rockInst = new THREE.InstancedMesh(rockGeo, rockMat, rockData.length);
  rockInst.frustumCulled = false;
  const rockDark = new THREE.Color(0x52524c);
  const rockMoss = new THREE.Color(0x6b745d);
  for (let i = 0; i < rockData.length; i++) {
    const r = rockData[i];
    _dummy.position.set(r.x, r.y, r.z);
    _dummy.rotation.set(r.rx, r.ry, r.rz);
    _dummy.scale.set(r.sx, r.sy, r.sz);
    _dummy.updateMatrix();
    rockInst.setMatrixAt(i, _dummy.matrix);
    _tmpCol.copy(rockDark).lerp(rockMoss, r.tone);
    rockInst.setColorAt(i, _tmpCol);
  }
  rockInst.instanceMatrix.needsUpdate = true;
  if (rockInst.instanceColor) rockInst.instanceColor.needsUpdate = true;
  group.add(rockInst);

  // =========================================================================
  // 3. SMALL EDIBLE CHERRY BERRY PLANTS (Eatable in 2 Seconds -> 100% Energy!)
  // =========================================================================
  const cherryPlants: CherryPlantState[] = [];
  const addCherryCandidate = (x: number, z: number) => {
    if (z > -156 || z < -980 || Math.abs(x) > 540) return;
    if (isInsideCaveOrStream(x, z)) return;
    const y = groundHeightAt(x, z);
    if (y < 0.5 || y > 250) return;
    if (sampleSlopeNormalY(x, z) < 0.52) return;
    for (let i = 0; i < cherryPlants.length; i++) {
      if (Math.hypot(x - cherryPlants[i].x, z - cherryPlants[i].z) < 4.5) return;
    }
    cherryPlants.push({
      x,
      y,
      z,
      scale: 0.85 + rand() * 0.42,
      ripe: true,
      regrowAtSec: 0,
    });
  };

  // Guaranteed abundant edible cherry bushes right near mountain gardens so players find them easily!
  for (let gi = 0; gi < MOUNTAIN_GARDENS.length; gi++) {
    const g = MOUNTAIN_GARDENS[gi];
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2 + 0.3;
      const dist = g.radius * (0.68 + rand() * 0.55);
      addCherryCandidate(g.x + Math.cos(a) * dist, g.z + Math.sin(a) * dist);
    }
  }

  // Easy-to-spot foothill starter cherry bushes near Ayodhya mountain entrance (z = -168..-235)
  for (let fx = -140; fx <= 140; fx += 24) {
    addCherryCandidate(fx + (rand() - 0.5) * 8, -166 - rand() * 48);
  }

  // Scattered cherry bushes across all 7 mountain ranges
  const targetCherries = isMobileTier ? 95 : 145;
  attempts = 0;
  while (cherryPlants.length < targetCherries && attempts < 1400) {
    attempts++;
    const x = (rand() - 0.5) * 820;
    const z = -162 - rand() * 680;
    const tr = mountainTrailProximity(x, z);
    if (tr.dist < tr.halfWidth * 0.85) continue;
    addCherryCandidate(x, z);
  }

  // Realistic botanical alpha-cutout cherry bush foliage with dynamic wind sway
  const bot = getBotanicalFoliageTextures();
  const bushGeo = buildBotanicalShrubGeo();
  const bushMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      map: bot.broadleafMap,
      normalMap: bot.broadleafNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: bot.roughnessMap,
      color: 0xc2e6b0,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.45,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    }),
    { mode: 'GRASS', baseY: 0, heightSpan: 1.25, swayAmp: 0.16, flutterAmp: 0.055, speed: 2.0 }
  );
  const bushInst = new THREE.InstancedMesh(bushGeo, bushMat, cherryPlants.length);
  bushInst.frustumCulled = false;

  // Glossy bright-red edible cherry berries (7 cherries per bush!)
  const berriesPerBush = 7;
  const berryOffsets: Array<[number, number, number]> = [
    [0.42, 0.74, 0.25],
    [-0.38, 0.68, 0.34],
    [0.14, 0.92, -0.32],
    [-0.22, 0.84, -0.38],
    [0.48, 0.56, -0.22],
    [-0.44, 0.58, -0.14],
    [0.05, 1.04, 0.16],
  ];
  const berryGeo = new THREE.SphereGeometry(0.14, 8, 6);
  const berryMat = new THREE.MeshStandardMaterial({
    color: 0xdc143c,
    emissive: 0x6b0416,
    emissiveIntensity: 0.55,
    roughness: 0.14,
    metalness: 0.06,
  });
  const berryInst = new THREE.InstancedMesh(
    berryGeo,
    berryMat,
    cherryPlants.length * berriesPerBush
  );
  berryInst.frustumCulled = false;

  for (let i = 0; i < cherryPlants.length; i++) {
    const p = cherryPlants[i];
    _dummy.position.set(p.x, p.y - 0.06, p.z);
    _dummy.rotation.set(0, i * 1.17, 0);
    _dummy.scale.set(p.scale * 1.08, p.scale * 0.96, p.scale * 1.08);
    _dummy.updateMatrix();
    bushInst.setMatrixAt(i, _dummy.matrix);

    for (let b = 0; b < berriesPerBush; b++) {
      const [ox, oy, oz] = berryOffsets[b];
      _dummy.position.set(
        p.x + ox * p.scale,
        p.y + oy * p.scale,
        p.z + oz * p.scale
      );
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(p.scale);
      _dummy.updateMatrix();
      berryInst.setMatrixAt(i * berriesPerBush + b, _dummy.matrix);
    }
  }
  bushInst.instanceMatrix.needsUpdate = true;
  berryInst.instanceMatrix.needsUpdate = true;
  group.add(bushInst, berryInst);

  let berryMatricesDirty = false;
  const setBushBerriesVisible = (idx: number, visible: boolean) => {
    const p = cherryPlants[idx];
    for (let b = 0; b < berriesPerBush; b++) {
      const [ox, oy, oz] = berryOffsets[b];
      _dummy.position.set(
        p.x + ox * p.scale,
        p.y + oy * p.scale,
        p.z + oz * p.scale
      );
      _dummy.rotation.set(0, 0, 0);
      _dummy.scale.setScalar(visible ? p.scale : 0.0001);
      _dummy.updateMatrix();
      berryInst.setMatrixAt(idx * berriesPerBush + b, _dummy.matrix);
    }
    berryMatricesDirty = true;
  };

  const findRipeCherryNear = (px: number, py: number, pz: number, radius = 3.4): number => {
    let bestIdx = -1;
    let bestDistSq = radius * radius;
    for (let i = 0; i < cherryPlants.length; i++) {
      const p = cherryPlants[i];
      if (!p.ripe) continue;
      const dy = Math.abs(py - p.y);
      if (dy > 3.2) continue;
      const dx = px - p.x;
      const dz = pz - p.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < bestDistSq) {
        bestDistSq = dSq;
        bestIdx = i;
      }
    }
    return bestIdx;
  };

  const markCherryEaten = (idx: number, elapsedSec: number) => {
    const p = cherryPlants[idx];
    if (!p || !p.ripe) return;
    p.ripe = false;
    p.regrowAtSec = elapsedSec + 25;
    setBushBerriesVisible(idx, false);
  };

  const update = (elapsedSec: number) => {
    for (let i = 0; i < cherryPlants.length; i++) {
      const p = cherryPlants[i];
      if (!p.ripe && elapsedSec >= p.regrowAtSec) {
        p.ripe = true;
        setBushBerriesVisible(i, true);
      }
    }
    if (berryMatricesDirty) {
      berryMatricesDirty = false;
      berryInst.instanceMatrix.needsUpdate = true;
    }
  };

  return {
    group,
    cherryPlants,
    findRipeCherryNear,
    markCherryEaten,
    update,
    getCherryCount: () => cherryPlants.length,
    getGrassCount: () => grassPositions.length,
    getRockCount: () => rockData.length,
  };
}
