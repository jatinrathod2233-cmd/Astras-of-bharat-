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

function createGrassClumpGeometry(): THREE.BufferGeometry {
  // 5-blade crossed/fanned tapered grass tuft in a single non-indexed BufferGeometry
  const positions: number[] = [];
  const uvs: number[] = [];
  const normals: number[] = [];
  const blades = [
    { ang: 0.0, tilt: 0.22, h: 1.05, w: 0.16, ox: 0.0, oz: 0.0 },
    { ang: 1.26, tilt: 0.34, h: 0.88, w: 0.14, ox: 0.18, oz: 0.08 },
    { ang: 2.52, tilt: 0.28, h: 0.96, w: 0.15, ox: -0.16, oz: 0.12 },
    { ang: 3.78, tilt: 0.36, h: 0.82, w: 0.14, ox: -0.1, oz: -0.18 },
    { ang: 5.04, tilt: 0.26, h: 0.92, w: 0.15, ox: 0.14, oz: -0.14 },
  ];

  for (let i = 0; i < blades.length; i++) {
    const b = blades[i];
    const cosA = Math.cos(b.ang);
    const sinA = Math.sin(b.ang);
    const bx = b.ox;
    const bz = b.oz;
    const hw = b.w * 0.5;
    // Left and right base vertices
    const lx = bx - cosA * hw;
    const lz = bz - sinA * hw;
    const rx = bx + cosA * hw;
    const rz = bz + sinA * hw;
    // Mid-height slightly fanned out
    const outMid = b.tilt * b.h * 0.32;
    const mlx = bx - cosA * (hw * 0.62) - sinA * outMid;
    const mlz = bz - sinA * (hw * 0.62) + cosA * outMid;
    const mrx = bx + cosA * (hw * 0.62) - sinA * outMid;
    const mrz = bz + sinA * (hw * 0.62) + cosA * outMid;
    const my = b.h * 0.54;
    // Tip bent naturally outward
    const outTip = b.tilt * b.h * 0.85;
    const tx = bx - sinA * outTip;
    const tz = bz + cosA * outTip;
    const ty = b.h;

    // Quad lower segment (2 tris)
    positions.push(lx, 0, lz, rx, 0, rz, mrx, my, mrz);
    positions.push(lx, 0, lz, mrx, my, mrz, mlx, my, mlz);
    uvs.push(0, 0, 1, 0, 1, 0.55, 0, 0, 1, 0.55, 0, 0.55);
    // Upper tapered tip tri
    positions.push(mlx, my, mlz, mrx, my, mrz, tx, ty, tz);
    uvs.push(0, 0.55, 1, 0.55, 0.5, 1.0);

    for (let k = 0; k < 9; k++) {
      normals.push(0, 1, 0);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geo.computeBoundingSphere();
  return geo;
}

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

  const sampleSlopeNormalY = (x: number, z: number): number => {
    const d = 2.0;
    const hL = groundHeightAt(x - d, z);
    const hR = groundHeightAt(x + d, z);
    const hD = groundHeightAt(x, z - d);
    const hU = groundHeightAt(x, z + d);
    const nx = (hL - hR) / (2 * d);
    const nz = (hD - hU) / (2 * d);
    return 1 / Math.sqrt(nx * nx + 1 + nz * nz);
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
  // 1. FULL MOUNTAIN GRASS COVER (Dense Stratified Blanket Across ALL Slopes)
  // =========================================================================
  const grassPositions: Array<{ x: number; y: number; z: number; sx: number; sy: number; yaw: number; tint: number }> = [];
  const targetCap = isMobileTier ? 7200 : 13800;

  // Stratified uniform grid + organic jitter guarantees zero bare patches on ANY mountain face
  const xMin = -540;
  const xMax = 540;
  const zMin = -980;
  const zMax = -152;
  const stepX = isMobileTier ? 11.2 : 8.1;
  const stepZ = isMobileTier ? 11.2 : 8.1;

  for (let gx = xMin; gx <= xMax; gx += stepX) {
    for (let gz = zMin; gz <= zMax; gz += stepZ) {
      if (grassPositions.length >= targetCap) break;
      const x = gx + (rand() - 0.5) * stepX * 0.92;
      const z = gz + (rand() - 0.5) * stepZ * 0.92;
      const y = groundHeightAt(x, z);
      if (y < 0.2) continue;
      const ny = sampleSlopeNormalY(x, z);
      if (ny < 0.14) continue;
      if (isInsideCaveOrStream(x, z)) continue;
      const tr = mountainTrailProximity(x, z);
      if (tr.dist < tr.halfWidth * 0.56) continue;

      grassPositions.push({
        x,
        y: y - 0.16,
        z,
        sx: 1.9 + rand() * 2.7,
        sy: 1.3 + rand() * 1.9,
        yaw: rand() * Math.PI * 2,
        tint: rand(),
      });
    }
    if (grassPositions.length >= targetCap) break;
  }

  // Extra lush booster tufts framing the visible foothill mountains facing Ayodhya
  const foothillExtra = isMobileTier ? 900 : 1800;
  let attempts = 0;
  let addedFoothill = 0;
  while (addedFoothill < foothillExtra && attempts < foothillExtra * 4) {
    attempts++;
    const x = (rand() - 0.5) * 620;
    const z = -154 - rand() * 290;
    const y = groundHeightAt(x, z);
    if (y < 0.2) continue;
    const ny = sampleSlopeNormalY(x, z);
    if (ny < 0.14) continue;
    if (isInsideCaveOrStream(x, z)) continue;
    const tr = mountainTrailProximity(x, z);
    if (tr.dist < tr.halfWidth * 0.58) continue;

    grassPositions.push({
      x,
      y: y - 0.14,
      z,
      sx: 2.1 + rand() * 2.6,
      sy: 1.5 + rand() * 1.9,
      yaw: rand() * Math.PI * 2,
      tint: rand(),
    });
    addedFoothill++;
  }

  const grassGeo = createGrassClumpGeometry();
  const grassMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.84,
      metalness: 0.0,
      envMapIntensity: 0.45,
      side: THREE.DoubleSide,
    }),
    { mode: 'GRASS', baseY: 0, heightSpan: 1.15, swayAmp: 0.24, flutterAmp: 0.055, speed: 2.5 }
  );
  const grassInst = new THREE.InstancedMesh(grassGeo, grassMat, grassPositions.length);
  grassInst.frustumCulled = false;

  const grassLowCol = new THREE.Color(0x286e22);
  const grassMidCol = new THREE.Color(0x41942d);
  const grassGoldCol = new THREE.Color(0x70a636);
  for (let i = 0; i < grassPositions.length; i++) {
    const g = grassPositions[i];
    _dummy.position.set(g.x, g.y, g.z);
    _dummy.rotation.set(0, g.yaw, 0);
    _dummy.scale.set(g.sx, g.sy, g.sx);
    _dummy.updateMatrix();
    grassInst.setMatrixAt(i, _dummy.matrix);

    const elevT = Math.min(1, g.y / 250);
    _tmpCol.copy(grassLowCol).lerp(grassMidCol, g.tint).lerp(grassGoldCol, elevT * 0.32);
    grassInst.setColorAt(i, _tmpCol);
  }
  grassInst.instanceMatrix.needsUpdate = true;
  if (grassInst.instanceColor) grassInst.instanceColor.needsUpdate = true;
  group.add(grassInst);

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
