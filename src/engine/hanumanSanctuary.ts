import * as THREE from 'three';
import type { ProceduralTextures } from './textures';
import type { BoxCollider } from './worldData';
import {
  attachDynamicWindShader,
  buildRealisticBroadleafTreeGeos,
  getBotanicalFoliageTextures,
} from './proceduralTreesPbr';

export const HANUMAN_ISLAND_SPEC = {
  centerX: 1260,
  centerZ: 40,
  halfLenX: 1000, // Exact 2,000 m (2.0 km) long floating island!
  halfWidZ: 160,  // 320 m wide plateau
  deckY: 175,     // High above the Sarayu Highway & plains, clearly visible from Ayodhya
  bottomDepth: 112,
};

export const GROUND_ASCENSION_PAD = { x: 78, z: 16 };
export const ISLAND_RETURN_PAD = { x: 356, z: 40 };

export const MEDITATING_HANUMAN_POS = { x: 1315, z: 40 };

export const CASTLE_SPEC = {
  centerX: 1660,
  centerZ: 40,
  westWallX: 1592,
  eastWallX: 1728,
  northWallZ: -20,
  southWallZ: 100,
  hallEastX: 1648,
  wallHeight: 24,
  bedroomCenterX: 1688,
  bedroomCenterZ: 40,
  bedCenterX: 1696,
  bedCenterZ: 40,
};

export interface HanumanSanctuaryResult {
  group: THREE.Group;
  groundPadGroup: THREE.Group;
  colliders: BoxCollider[];
  update: (elapsed: number) => void;
}

/**
 * Exact rounded-rectangle / stadium-like organic shape test for the 2 km island plateau.
 */
export function getHanumanIslandHalfWidthAtX(x: number): number {
  const dx = Math.abs(x - HANUMAN_ISLAND_SPEC.centerX);
  if (dx > HANUMAN_ISLAND_SPEC.halfLenX) return -1;
  // Slightly wider at the central meditation & castle precinct, gracefully tapered at the 2 km prow/stern
  const u = dx / HANUMAN_ISLAND_SPEC.halfLenX;
  const taper = Math.sqrt(Math.max(0, 1 - Math.pow(u, 2.35)));
  return HANUMAN_ISLAND_SPEC.halfWidZ * (0.28 + 0.72 * taper);
}

export function isInsideHanumanIslandDeck(x: number, z: number): boolean {
  const hw = getHanumanIslandHalfWidthAtX(x);
  if (hw <= 0) return false;
  return Math.abs(z - HANUMAN_ISLAND_SPEC.centerZ) <= hw;
}

/**
 * Returns the highest walkable surface Y on the 2 km floating island
 * (deck, meditation pedestal base steps, castle marble floor, royal bedroom dais, king-size bed mattress top).
 */
export function hanumanIslandSupportHeightAt(
  x: number,
  z: number,
  refY: number
): number | null {
  const hw = getHanumanIslandHalfWidthAtX(x);
  if (hw <= 0) return null;
  const dz = Math.abs(z - HANUMAN_ISLAND_SPEC.centerZ);
  if (dz > hw) return null;

  const baseY = HANUMAN_ISLAND_SPEC.deckY;
  if (refY + 2.2 < baseY) return null;

  let best = baseY;

  // Slightly raised marble Rajpath promenade (+0.28m)
  if (Math.abs(z - HANUMAN_ISLAND_SPEC.centerZ) <= 13 && x >= 310 && x <= 1600) {
    best = Math.max(best, baseY + 0.28);
  }

  // Meditation Hanuman outer stepped terrace (radius 34m -> +1.1m)
  const hDist = Math.hypot(x - MEDITATING_HANUMAN_POS.x, z - MEDITATING_HANUMAN_POS.z);
  if (hDist <= 38) {
    if (baseY + 0.55 <= refY + 1.8) best = Math.max(best, baseY + 0.55);
  }
  if (hDist <= 33) {
    if (baseY + 1.1 <= refY + 1.8) best = Math.max(best, baseY + 1.1);
  }

  // Castle interior marble floor (slightly elevated grand plinth +0.8m)
  if (
    x >= CASTLE_SPEC.westWallX - 6 &&
    x <= CASTLE_SPEC.eastWallX + 4 &&
    z >= CASTLE_SPEC.northWallZ - 4 &&
    z <= CASTLE_SPEC.southWallZ + 4
  ) {
    const floorY = baseY + 0.8;
    if (floorY <= refY + 1.8) best = Math.max(best, floorY);
  }

  // Huge Royal Bedroom King-Size Bed stepped dais & mattress surface
  const bedDx = Math.abs(x - CASTLE_SPEC.bedCenterX);
  const bedDz = Math.abs(z - CASTLE_SPEC.bedCenterZ);
  const castleFloorY = baseY + 0.8;
  // Outer carved dais step (26m x 22m -> +0.5m)
  if (bedDx <= 13 && bedDz <= 11) {
    const step1 = castleFloorY + 0.5;
    if (step1 <= refY + 1.6) best = Math.max(best, step1);
  }
  // Upper dais (22m x 18m -> +1.0m)
  if (bedDx <= 11 && bedDz <= 9) {
    const step2 = castleFloorY + 1.0;
    if (step2 <= refY + 1.6) best = Math.max(best, step2);
  }
  // Plush king-size mattress top (18m x 14m -> +2.45m above castle floor, climbable with a jump!)
  if (bedDx <= 9.0 && bedDz <= 7.0) {
    const mattY = castleFloorY + 2.45;
    if (mattY <= refY + 1.55) best = Math.max(best, mattY);
  }

  // East Sky Terrace Overlook dais
  if (x >= 1735 && x <= 1815 && dz <= 42) {
    const tY = baseY + 0.6;
    if (tY <= refY + 1.6) best = Math.max(best, tY);
  }

  return best;
}

/**
 * Prevents flying players from clipping upward into the rocky underside of the 2 km island.
 */
export function hanumanIslandCeilingLimitAt(
  px: number,
  py: number,
  pz: number
): number | null {
  const hw = getHanumanIslandHalfWidthAtX(px);
  if (hw <= 0) return null;
  const dz = Math.abs(pz - HANUMAN_ISLAND_SPEC.centerZ);
  if (dz > hw) return null;
  const deckY = HANUMAN_ISLAND_SPEC.deckY;
  if (py >= deckY - 0.5) return null;
  const latNorm = dz / Math.max(1, hw);
  const longNorm = Math.abs(px - HANUMAN_ISLAND_SPEC.centerX) / HANUMAN_ISLAND_SPEC.halfLenX;
  const depthFactor = Math.max(0.08, (1 - latNorm * latNorm) * (1 - Math.pow(longNorm, 2.2) * 0.65));
  const hullY = deckY - 6 - depthFactor * HANUMAN_ISLAND_SPEC.bottomDepth;
  if (py <= hullY + 2.0) return hullY;
  return null;
}

function makeRoyalCarpetTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  // Deep crimson base
  ctx.fillStyle = '#6c1018';
  ctx.fillRect(0, 0, 512, 512);
  // Gold ornamental borders
  ctx.strokeStyle = '#e8b948';
  ctx.lineWidth = 18;
  ctx.strokeRect(18, 18, 476, 476);
  ctx.strokeStyle = '#f5d477';
  ctx.lineWidth = 5;
  ctx.strokeRect(42, 42, 428, 428);
  // Corner floral diamonds
  ctx.fillStyle = '#b91f2a';
  ctx.fillRect(58, 58, 396, 396);
  ctx.strokeStyle = '#e8b948';
  ctx.lineWidth = 4;
  for (let i = 0; i < 4; i++) {
    const cx = i % 2 === 0 ? 112 : 400;
    const cy = i < 2 ? 112 : 400;
    ctx.beginPath();
    ctx.arc(cx, cy, 28, 0, Math.PI * 2);
    ctx.stroke();
  }
  // Central golden lotus mandala
  ctx.save();
  ctx.translate(256, 256);
  for (let p = 0; p < 16; p++) {
    ctx.save();
    ctx.rotate((p / 16) * Math.PI * 2);
    ctx.fillStyle = p % 2 === 0 ? '#e8b948' : '#d68a24';
    ctx.beginPath();
    ctx.ellipse(0, -86, 20, 44, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }
  ctx.fillStyle = '#5a0c12';
  ctx.beginPath();
  ctx.arc(0, 0, 54, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#f8df8c';
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fillStyle = '#f2c44c';
  ctx.beginPath();
  ctx.arc(0, 0, 26, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

function makeHaloTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 512, 512);
  ctx.translate(256, 256);

  const grad = ctx.createRadialGradient(0, 0, 30, 0, 0, 250);
  grad.addColorStop(0.0, 'rgba(255, 244, 190, 0.92)');
  grad.addColorStop(0.32, 'rgba(255, 194, 62, 0.68)');
  grad.addColorStop(0.58, 'rgba(255, 140, 24, 0.34)');
  grad.addColorStop(0.84, 'rgba(255, 175, 50, 0.14)');
  grad.addColorStop(1.0, 'rgba(255, 160, 20, 0.0)');
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(0, 0, 250, 0, Math.PI * 2);
  ctx.fill();

  // Crisp radiant sun-rays (Prabhamandala)
  for (let i = 0; i < 36; i++) {
    ctx.save();
    ctx.rotate((i / 36) * Math.PI * 2);
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255, 232, 140, 0.72)' : 'rgba(255, 180, 56, 0.45)';
    ctx.beginPath();
    ctx.moveTo(-7, -110);
    ctx.lineTo(0, -238);
    ctx.lineTo(7, -110);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
  // Ornate inner ring
  ctx.strokeStyle = 'rgba(255, 240, 175, 0.9)';
  ctx.lineWidth = 8;
  ctx.beginPath();
  ctx.arc(0, 0, 132, 0, Math.PI * 2);
  ctx.stroke();

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLotusPadGroup(labelColor = 0xffcf52): {
  group: THREE.Group;
  ringMesh: THREE.Mesh;
  beamMesh: THREE.Mesh;
} {
  const group = new THREE.Group();
  const baseMat = new THREE.MeshStandardMaterial({
    color: 0xe6dfd2,
    roughness: 0.48,
    metalness: 0.1,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: labelColor,
    emissive: 0xffa61a,
    emissiveIntensity: 0.45,
    roughness: 0.25,
    metalness: 0.85,
  });

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(4.6, 5.2, 0.45, 16), baseMat);
  plinth.position.y = 0.22;
  plinth.receiveShadow = true;
  group.add(plinth);

  const ringMesh = new THREE.Mesh(new THREE.TorusGeometry(3.8, 0.22, 10, 32), goldMat);
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 0.56;
  group.add(ringMesh);

  // Carved lotus petals ringing the pad
  const petalGeo = new THREE.ConeGeometry(0.9, 1.9, 5);
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xff8095,
    emissive: 0xd93855,
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });
  for (let i = 0; i < 12; i++) {
    const ang = (i / 12) * Math.PI * 2;
    const p = new THREE.Mesh(petalGeo, petalMat);
    p.position.set(Math.cos(ang) * 4.2, 0.5, Math.sin(ang) * 4.2);
    p.rotation.z = Math.cos(ang) * -1.15;
    p.rotation.x = Math.sin(ang) * 1.15;
    group.add(p);
  }

  // Translucent upward golden sky beam
  const beamMat = new THREE.MeshBasicMaterial({
    color: 0xffd268,
    transparent: true,
    opacity: 0.22,
    side: THREE.DoubleSide,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const beamMesh = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 3.6, 34, 16, 1, true), beamMat);
  beamMesh.position.y = 17.4;
  group.add(beamMesh);

  return { group, ringMesh, beamMesh };
}

/**
 * Builds the 2 km long Floating Island, Colossal Meditating Lord Hanuman,
 * Grand Hanuman Garh Castle, Huge Royal Bedroom, Massive King-Size Bed,
 * and glowing Lotus Ascension Pads.
 */
export function createHanumanSkySanctuary(
  textures: ProceduralTextures,
  groundPadY: number
): HanumanSanctuaryResult {
  const group = new THREE.Group();
  group.name = 'HanumanSkySanctuary2km';
  const colliders: BoxCollider[] = [];

  const { centerX, centerZ, halfLenX, halfWidZ, deckY, bottomDepth } = HANUMAN_ISLAND_SPEC;

  // Shared PBR Materials
  const grassTex = textures.grassEarth.clone();
  grassTex.wrapS = THREE.RepeatWrapping;
  grassTex.wrapT = THREE.RepeatWrapping;
  grassTex.repeat.set(36, 8);
  grassTex.needsUpdate = true;

  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.avenueStone,
    normalMap: textures.avenueNormal,
    color: 0xf6efe2,
    roughness: 0.42,
    metalness: 0.06,
  });
  const sandstoneMat = new THREE.MeshStandardMaterial({
    map: textures.sandstone,
    normalMap: textures.sandstoneNormal,
    color: 0xd9a173,
    roughness: 0.72,
    metalness: 0.04,
  });
  const redSandstoneMat = new THREE.MeshStandardMaterial({
    map: textures.sandstone,
    normalMap: textures.sandstoneNormal,
    color: 0xb65d3f,
    roughness: 0.68,
    metalness: 0.06,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    map: textures.armorMetal,
    normalMap: textures.armorNormal,
    color: 0xf4c54e,
    roughness: 0.22,
    metalness: 0.92,
    envMapIntensity: 1.35,
  });
  const darkTeakMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    normalMap: textures.barkNormal,
    color: 0x4c2414,
    roughness: 0.48,
    metalness: 0.14,
  });
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockCliff,
    normalMap: textures.rockCliffNormal,
    color: 0x625a52,
    roughness: 0.92,
    metalness: 0.03,
    flatShading: true,
  });
  const saffronSilkMat = new THREE.MeshStandardMaterial({
    map: textures.silkGold,
    normalMap: textures.silkNormal,
    color: 0xea580c,
    roughness: 0.56,
    metalness: 0.1,
  });
  const crimsonVelvetMat = new THREE.MeshStandardMaterial({
    map: textures.velvetCurtain,
    normalMap: textures.velvetCurtainNormal,
    color: 0x8b111d,
    roughness: 0.62,
    metalness: 0.08,
    side: THREE.DoubleSide,
  });
  const glowLampMat = new THREE.MeshStandardMaterial({
    color: 0xffdf8e,
    emissive: 0xff9a1f,
    emissiveIntensity: 2.6,
    roughness: 0.2,
  });

  // =========================================================================
  // 1. MASSIVE 2,000 m × 320 m FLOATING ISLAND PLATEAU & CRAGGY UNDERSIDE
  // =========================================================================
  const shape = new THREE.Shape();
  const segCount = 64;
  for (let i = 0; i <= segCount; i++) {
    const t = i / segCount;
    const x = -halfLenX + t * (halfLenX * 2);
    const hw = Math.max(2, getHanumanIslandHalfWidthAtX(centerX + x));
    if (i === 0) shape.moveTo(x, -hw);
    else shape.lineTo(x, -hw);
  }
  for (let i = segCount; i >= 0; i--) {
    const t = i / segCount;
    const x = -halfLenX + t * (halfLenX * 2);
    const hw = Math.max(2, getHanumanIslandHalfWidthAtX(centerX + x));
    shape.lineTo(x, hw);
  }
  shape.closePath();

  // Top verdant grass plateau flush at deckY
  const topGeo = new THREE.ExtrudeGeometry(shape, { depth: 8, bevelEnabled: true, bevelThickness: 1.8, bevelSize: 2.2, bevelSegments: 2 });
  topGeo.rotateX(Math.PI / 2);
  // After rotateX(PI/2), Y spans from -9.8 to +1.8 — shift so top sits exactly at y = deckY
  const topMesh = new THREE.Mesh(
    topGeo,
    new THREE.MeshStandardMaterial({
      map: grassTex,
      normalMap: textures.grassNormal,
      color: 0x6ba655,
      roughness: 0.9,
      metalness: 0.02,
    })
  );
  topMesh.position.set(centerX, deckY - 1.8, centerZ);
  topMesh.receiveShadow = true;
  group.add(topMesh);

  // Carved rocky underside hull spanning 2 km length with jagged floating crags
  const underGeo = new THREE.PlaneGeometry(halfLenX * 2, halfWidZ * 2, 42, 14);
  underGeo.rotateX(Math.PI / 2);
  const uPos = underGeo.attributes.position;
  for (let i = 0; i < uPos.count; i++) {
    const lx = uPos.getX(i);
    const lz = uPos.getZ(i);
    const hw = Math.max(1, getHanumanIslandHalfWidthAtX(centerX + lx));
    const zClamped = Math.sign(lz) * Math.min(Math.abs(lz), hw);
    const latNorm = Math.abs(zClamped) / hw;
    const longNorm = Math.abs(lx) / halfLenX;
    const crag =
      Math.sin(lx * 0.021 + lz * 0.032) * 14 +
      Math.cos(lx * 0.047 - lz * 0.061) * 8 +
      Math.sin(lx * 0.09 + lz * 0.05) * 4.5;
    const depthFactor = Math.max(0.0, (1 - latNorm * latNorm) * (1 - Math.pow(longNorm, 2.1) * 0.72));
    const ly = -7.5 - depthFactor * (bottomDepth + crag);
    uPos.setXYZ(i, lx, ly, zClamped);
  }
  underGeo.computeVertexNormals();
  const underMesh = new THREE.Mesh(underGeo, rockMat);
  underMesh.position.set(centerX, deckY, centerZ);
  underMesh.castShadow = false;
  underMesh.receiveShadow = true;
  group.add(underMesh);

  // Rim stone cliff collar & satellite floating boulders around the 2 km landmass
  const satRockGeo = new THREE.DodecahedronGeometry(1, 0);
  const satMat = rockMat;
  const satCount = 26;
  const satInst = new THREE.InstancedMesh(satRockGeo, satMat, satCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < satCount; i++) {
    const sx = centerX - halfLenX * 0.92 + (i / (satCount - 1)) * halfLenX * 1.84;
    const side = i % 2 === 0 ? 1 : -1;
    const hw = Math.max(40, getHanumanIslandHalfWidthAtX(sx));
    const sz = centerZ + side * (hw + 24 + (i % 5) * 16);
    const sy = deckY - 18 - (i % 4) * 19;
    const rScale = 7 + (i % 5) * 4.5;
    dummy.position.set(sx, sy, sz);
    dummy.rotation.set(i * 0.7, i * 1.3, i * 0.4);
    dummy.scale.set(rScale * 1.25, rScale * 0.85, rScale);
    dummy.updateMatrix();
    satInst.setMatrixAt(i, dummy.matrix);
  }
  satInst.instanceMatrix.needsUpdate = true;
  group.add(satInst);

  // Golden sky-waterfalls cascading off both flanks of the floating island
  const wfMat = new THREE.MeshBasicMaterial({
    map: textures.waterfallFoam,
    color: 0xc2eeff,
    transparent: true,
    opacity: 0.72,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  [
    [820, -1],
    [1140, 1],
    [1510, -1],
    [1860, 1],
  ].forEach(([wx, side]) => {
    const hw = getHanumanIslandHalfWidthAtX(wx);
    const wf = new THREE.Mesh(new THREE.PlaneGeometry(18, 130), wfMat);
    wf.position.set(wx, deckY - 64, centerZ + side * (hw + 2));
    group.add(wf);
  });

  // 2 km Grand Marble Rajpath Promenade down the center leading to Lord Hanuman & the Castle
  const rajpath = new THREE.Mesh(new THREE.BoxGeometry(1290, 0.34, 26), marbleMat);
  rajpath.position.set(955, deckY + 0.12, centerZ);
  rajpath.receiveShadow = true;
  group.add(rajpath);

  const goldBorderGeo = new THREE.BoxGeometry(1290, 0.38, 1.4);
  [-12.6, 12.6].forEach((oz) => {
    const edge = new THREE.Mesh(goldBorderGeo, goldMat);
    edge.position.set(955, deckY + 0.15, centerZ + oz);
    group.add(edge);
  });

  // Twin serene lotus reflection pools flanking the promenade before meditating Hanuman
  const waterMat = new THREE.MeshStandardMaterial({
    map: textures.water,
    normalMap: textures.waterNormal,
    color: 0x1a9ac7,
    roughness: 0.1,
    metalness: 0.35,
  });
  [
    [1040, -48],
    [1040, 48],
    [760, -46],
    [760, 46],
  ].forEach(([px, oz]) => {
    const rim = new THREE.Mesh(new THREE.BoxGeometry(92, 0.9, 34), marbleMat);
    rim.position.set(px, deckY + 0.25, centerZ + oz);
    group.add(rim);
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(86, 28), waterMat);
    pool.rotation.x = -Math.PI / 2;
    pool.position.set(px, deckY + 0.72, centerZ + oz);
    group.add(pool);
  });

  // Instanced realistic 3D PBR branching sacred trees flanking the 2 km island plateau
  const bot = getBotanicalFoliageTextures();
  const sacredTree = buildRealisticBroadleafTreeGeos({
    height: 12.2,
    baseRadius: 0.92,
    crownSpread: 5.4,
    branchCount: 6,
    rootButtresses: 4,
    seed: 777,
    cardScale: 4.5,
    cardsPerBranch: 4,
    rootSink: 0.5,
  });
  const treePositions: Array<[number, number, number]> = [];
  for (let tx = 410; tx <= 2120; tx += 52) {
    if (Math.abs(tx - MEDITATING_HANUMAN_POS.x) < 58) continue;
    if (tx >= 1560 && tx <= 1765) continue;
    const hw = getHanumanIslandHalfWidthAtX(tx);
    if (hw < 44) continue;
    treePositions.push([tx, centerZ - Math.min(hw - 20, 74 + (tx % 28)), 0.9 + ((tx * 17) % 5) * 0.14]);
    treePositions.push([tx + 18, centerZ + Math.min(hw - 20, 74 + ((tx * 7) % 28)), 0.9 + ((tx * 13) % 5) * 0.14]);
  }
  const treeTrunkMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      map: textures.bark,
      normalMap: textures.barkNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: textures.barkRoughness,
      color: 0x6b4a2e,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.4,
    }),
    { mode: 'TRUNK', baseY: 0, heightSpan: 12.2, swayAmp: 0.16, speed: 1.35 }
  );
  const treeCanopyMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      map: bot.broadleafMap,
      normalMap: bot.broadleafNormal,
      normalScale: new THREE.Vector2(0.9, 0.9),
      roughnessMap: bot.roughnessMap,
      color: 0xd0f0be,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.48,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    }),
    { mode: 'CANOPY', baseY: 2.2, heightSpan: 11.5, swayAmp: 0.34, flutterAmp: 0.095, speed: 1.55 }
  );
  const trunks = new THREE.InstancedMesh(sacredTree.trunkGeo, treeTrunkMat, treePositions.length);
  const canopies = new THREE.InstancedMesh(sacredTree.crownGeo, treeCanopyMat, treePositions.length);
  treePositions.forEach(([tx, tz, sc], idx) => {
    dummy.position.set(tx, deckY - 0.15, tz);
    dummy.rotation.set(0, idx * 1.1, 0);
    dummy.scale.set(sc, sc, sc);
    dummy.updateMatrix();
    trunks.setMatrixAt(idx, dummy.matrix);
    canopies.setMatrixAt(idx, dummy.matrix);
  });
  trunks.instanceMatrix.needsUpdate = true;
  canopies.instanceMatrix.needsUpdate = true;
  trunks.computeBoundingSphere();
  canopies.computeBoundingSphere();
  group.add(trunks, canopies);

  // Instanced Rajpath lamp pillars with glowing golden braziers
  const pillarPositions: Array<[number, number]> = [];
  for (let lx = 390; lx <= 1565; lx += 38) {
    if (Math.abs(lx - MEDITATING_HANUMAN_POS.x) < 42) continue;
    pillarPositions.push([lx, centerZ - 14.2]);
    pillarPositions.push([lx, centerZ + 14.2]);
  }
  const lampPostInst = new THREE.InstancedMesh(
    new THREE.CylinderGeometry(0.42, 0.58, 5.2, 8),
    redSandstoneMat,
    pillarPositions.length
  );
  const lampFlameInst = new THREE.InstancedMesh(
    new THREE.OctahedronGeometry(0.68, 0),
    glowLampMat,
    pillarPositions.length
  );
  pillarPositions.forEach(([lx, lz], i) => {
    dummy.position.set(lx, deckY + 2.6, lz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    lampPostInst.setMatrixAt(i, dummy.matrix);
    dummy.position.set(lx, deckY + 5.7, lz);
    dummy.updateMatrix();
    lampFlameInst.setMatrixAt(i, dummy.matrix);
  });
  lampPostInst.instanceMatrix.needsUpdate = true;
  lampFlameInst.instanceMatrix.needsUpdate = true;
  group.add(lampPostInst, lampFlameInst);

  // Grand Western Arrival Torana Gateway (x = 420)
  const gateGroup = new THREE.Group();
  gateGroup.position.set(420, deckY, centerZ);
  [-15, 15].forEach((oz) => {
    const col = new THREE.Mesh(new THREE.BoxGeometry(5.5, 24, 5.5), redSandstoneMat);
    col.position.set(0, 12, oz);
    gateGroup.add(col);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(4.4, 5.5, 8), goldMat);
    cap.position.set(0, 26.5, oz);
    gateGroup.add(cap);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(6.5, 5.2, 39), sandstoneMat);
  lintel.position.set(0, 22, 0);
  gateGroup.add(lintel);
  const archGold = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.2, 32), goldMat);
  archGold.position.set(0, 25.5, 0);
  gateGroup.add(archGold);
  const toranaFinial = new THREE.Mesh(new THREE.ConeGeometry(2.6, 7.5, 8), goldMat);
  toranaFinial.position.set(0, 30.2, 0);
  gateGroup.add(toranaFinial);
  group.add(gateGroup);

  // =========================================================================
  // 2. COLOSSAL MEDITATING LORD HANUMAN STATUE (~62 m TALL, PADMASANA POSE)
  // =========================================================================
  const hGroup = new THREE.Group();
  hGroup.position.set(MEDITATING_HANUMAN_POS.x, deckY, MEDITATING_HANUMAN_POS.z);
  // Rotate so the seated statue faces West (-X) toward arriving visitors on the promenade!
  hGroup.rotation.y = -Math.PI / 2;

  const skinBronzeMat = new THREE.MeshStandardMaterial({
    map: textures.humanSkin,
    normalMap: textures.humanSkinNormal,
    color: 0xe2975c,
    roughness: 0.42,
    metalness: 0.08,
    emissive: 0x3b1804,
    emissiveIntensity: 0.14,
  });
  const sindoorMat = new THREE.MeshStandardMaterial({
    color: 0xf43f14,
    emissive: 0xa61e04,
    emissiveIntensity: 0.65,
    roughness: 0.35,
  });
  const janeuMat = new THREE.MeshStandardMaterial({
    color: 0xfdf8ec,
    emissive: 0xffe4a0,
    emissiveIntensity: 0.35,
    roughness: 0.45,
  });

  // Two-tier carved marble & golden lotus meditation pedestal
  const step1 = new THREE.Mesh(new THREE.CylinderGeometry(36, 38, 0.55, 24), marbleMat);
  step1.position.y = 0.275;
  step1.receiveShadow = true;
  hGroup.add(step1);
  const step2 = new THREE.Mesh(new THREE.CylinderGeometry(31, 33, 0.55, 24), marbleMat);
  step2.position.y = 0.825;
  step2.receiveShadow = true;
  hGroup.add(step2);

  const lotusDrum = new THREE.Mesh(new THREE.CylinderGeometry(19, 22, 6.2, 24), redSandstoneMat);
  lotusDrum.position.y = 4.2;
  hGroup.add(lotusDrum);

  const lotusRim = new THREE.Mesh(new THREE.TorusGeometry(20, 1.4, 10, 32), goldMat);
  lotusRim.rotation.x = Math.PI / 2;
  lotusRim.position.y = 7.2;
  hGroup.add(lotusRim);

  // Sculpted giant golden-rose lotus petals cradling Lord Hanuman
  const lpGeo = new THREE.ConeGeometry(4.2, 8.2, 6);
  const lpMat = new THREE.MeshStandardMaterial({
    color: 0xf7b24b,
    emissive: 0x6b2f04,
    emissiveIntensity: 0.22,
    roughness: 0.38,
    metalness: 0.55,
  });
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const petal = new THREE.Mesh(lpGeo, lpMat);
    petal.position.set(Math.cos(a) * 19.2, 7.6, Math.sin(a) * 19.2);
    petal.rotation.order = 'YXZ';
    petal.rotation.y = -a + Math.PI / 2;
    petal.rotation.x = 0.92;
    hGroup.add(petal);
  }

  // Seated body anchor at top of lotus pedestal (y = 8.4)
  const stat = new THREE.Group();
  stat.position.y = 8.4;

  // Crossed legs in authentic Padmasana (lotus pose) draped in saffron silk dhoti
  const thighGeo = new THREE.CapsuleGeometry(4.9, 12.5, 10, 16);
  [-1, 1].forEach((side) => {
    const thigh = new THREE.Mesh(thighGeo, saffronSilkMat);
    thigh.rotation.z = side * 1.44;
    thigh.rotation.y = side * -0.26;
    thigh.position.set(side * 8.6, 3.2, 4.2);
    stat.add(thigh);

    // Lower tucked calf crossing gently forward
    const shin = new THREE.Mesh(new THREE.CapsuleGeometry(3.4, 10.5, 8, 12), saffronSilkMat);
    shin.rotation.z = side * -1.48;
    shin.rotation.y = side * 0.2;
    shin.position.set(side * 3.8, 3.8, 8.2);
    stat.add(shin);

    // Bare meditative foot resting palm-up on opposite thigh
    const foot = new THREE.Mesh(new THREE.SphereGeometry(2.8, 12, 10), skinBronzeMat);
    foot.scale.set(1.3, 0.72, 1.55);
    foot.position.set(side * -3.5, 5.2, 7.2);
    stat.add(foot);
  });

  // Golden waist belt (Kamarbandh) & silk lap drape
  const waistCloth = new THREE.Mesh(new THREE.CylinderGeometry(8.6, 11.4, 7.2, 18), saffronSilkMat);
  waistCloth.position.set(0, 6.2, 0.4);
  stat.add(waistCloth);
  const belt = new THREE.Mesh(new THREE.TorusGeometry(8.9, 0.95, 10, 24), goldMat);
  belt.rotation.x = Math.PI / 2;
  belt.position.set(0, 9.6, 0.4);
  stat.add(belt);

  // Broad majestic square-chested heroic torso (strictly flat front face, crisp square corners, zero bumps)
  const torsoFrontZ = 5.4;
  const torso = new THREE.Mesh(
    new THREE.BoxGeometry(22.8, 19.2, 10.4),
    skinBronzeMat
  );
  torso.position.set(0, 19.0, torsoFrontZ - 5.2);
  stat.add(torso);

  // Subtle recessed architectural waist taper on the sides so torso stays 100% flat-fronted and squarely broad
  const lowerWaist = new THREE.Mesh(
    new THREE.BoxGeometry(19.2, 5.2, 9.6),
    skinBronzeMat
  );
  lowerWaist.position.set(0, 10.2, torsoFrontZ - 5.0);
  stat.add(lowerWaist);

  // Broad deltoids & arms seated cleanly at the outer side edges (tucked slightly back so front chest plane stays pure flat square)
  [-1, 1].forEach((side) => {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(5.6, 5.8, 8.6), skinBronzeMat);
    shoulder.position.set(side * 13.4, 25.4, torsoFrontZ - 5.2);
    stat.add(shoulder);

    // Golden armlet (Bajubandh)
    const upperArm = new THREE.Mesh(new THREE.CapsuleGeometry(3.4, 11.2, 8, 12), skinBronzeMat);
    upperArm.rotation.z = side * 0.2;
    upperArm.rotation.x = -0.22;
    upperArm.position.set(side * 14.0, 17.6, 1.6);
    stat.add(upperArm);

    const armlet = new THREE.Mesh(new THREE.TorusGeometry(3.55, 0.58, 8, 16), goldMat);
    armlet.rotation.x = Math.PI / 2;
    armlet.position.set(side * 14.0, 18.8, 1.6);
    stat.add(armlet);

    // Forearms sloping calmly inward toward knees / Dhyana Mudra in center lap
    const forearm = new THREE.Mesh(new THREE.CapsuleGeometry(2.8, 10.6, 8, 12), skinBronzeMat);
    forearm.rotation.z = side * -1.16;
    forearm.rotation.x = 0.22;
    forearm.position.set(side * 8.2, 10.4, 7.6);
    stat.add(forearm);

    const bangle = new THREE.Mesh(new THREE.TorusGeometry(2.85, 0.55, 8, 16), goldMat);
    bangle.rotation.y = Math.PI / 2;
    bangle.position.set(side * 4.6, 9.6, 8.8);
    stat.add(bangle);
  });

  // Hands resting calmly palms-up in Dhyana Mudra
  const handL = new THREE.Mesh(new THREE.SphereGeometry(2.8, 10, 10), skinBronzeMat);
  handL.scale.set(1.4, 0.58, 1.15);
  handL.position.set(-1.6, 9.4, 9.4);
  stat.add(handL);
  const handR = new THREE.Mesh(new THREE.SphereGeometry(2.8, 10, 10), skinBronzeMat);
  handR.scale.set(1.4, 0.58, 1.15);
  handR.position.set(1.6, 10.1, 9.8);
  stat.add(handR);

  // Sacred glowing meditation orb gently hovering above cupped palms
  const mudraOrb = new THREE.Mesh(
    new THREE.SphereGeometry(1.75, 16, 14),
    new THREE.MeshBasicMaterial({ color: 0xffe488 })
  );
  mudraOrb.position.set(0, 12.6, 9.8);
  stat.add(mudraOrb);

  // Sacred Janeu (holy thread) & royal golden garland seated flat across the crisp square chest front
  const janeu = new THREE.Mesh(new THREE.TorusGeometry(11.4, 0.44, 8, 28), janeuMat);
  janeu.rotation.z = 0.68;
  janeu.position.set(0.4, 19.8, torsoFrontZ + 0.14);
  janeu.scale.set(1.0, 1.0, 0.25);
  stat.add(janeu);

  const garland = new THREE.Mesh(new THREE.TorusGeometry(8.1, 0.85, 10, 24), goldMat);
  garland.position.set(0, 25.4, torsoFrontZ + 0.16);
  garland.scale.set(1.08, 0.92, 0.3);
  stat.add(garland);

  // Regal Neck & Serene Meditating Head
  const neck = new THREE.Mesh(new THREE.CylinderGeometry(3.8, 4.8, 4.6, 14), skinBronzeMat);
  neck.position.set(0, 29.8, 0.4);
  stat.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(6.4, 20, 16), skinBronzeMat);
  head.scale.set(0.95, 1.12, 1.02);
  head.position.set(0, 35.8, 1.2);
  stat.add(head);

  // Gentle strong jawline / muzzle contour evoking iconic Lord Hanuman sculpture
  const jaw = new THREE.Mesh(new THREE.SphereGeometry(4.1, 14, 12), skinBronzeMat);
  jaw.scale.set(1.06, 0.72, 1.12);
  jaw.position.set(0, 33.4, 4.6);
  stat.add(jaw);

  // Calm closed meditative eyes & serene smile
  const closedEyeMat = new THREE.MeshStandardMaterial({ color: 0x24130a, roughness: 0.5 });
  [-2.35, 2.35].forEach((ex) => {
    const eyeLine = new THREE.Mesh(new THREE.BoxGeometry(2.1, 0.36, 0.55), closedEyeMat);
    eyeLine.position.set(ex, 36.2, 7.1);
    eyeLine.rotation.z = ex < 0 ? -0.14 : 0.14;
    stat.add(eyeLine);
  });

  // Glowing sacred vermilion Tilak on forehead
  const tilak = new THREE.Mesh(new THREE.ConeGeometry(0.85, 2.9, 6), sindoorMat);
  tilak.position.set(0, 38.6, 7.05);
  stat.add(tilak);

  // Ears & Giant Golden Kundal Earrings
  [-6.2, 6.2].forEach((ex) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(2.1, 10, 10), skinBronzeMat);
    ear.scale.set(0.45, 1.18, 0.85);
    ear.position.set(ex, 35.4, 0.8);
    stat.add(ear);
    const kundal = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.42, 8, 16), goldMat);
    kundal.rotation.y = Math.PI / 2;
    kundal.position.set(ex + Math.sign(ex) * 0.4, 32.8, 1.0);
    stat.add(kundal);
  });

  // Towering Tiered Golden Mukut (Royal Crown)
  const crownBase = new THREE.Mesh(new THREE.CylinderGeometry(6.2, 6.6, 3.6, 16), goldMat);
  crownBase.position.set(0, 41.2, 0.9);
  stat.add(crownBase);
  const crownMid = new THREE.Mesh(new THREE.CylinderGeometry(4.4, 6.0, 5.8, 16), goldMat);
  crownMid.position.set(0, 45.8, 0.8);
  stat.add(crownMid);
  const crownTop = new THREE.Mesh(new THREE.ConeGeometry(4.2, 7.2, 16), goldMat);
  crownTop.position.set(0, 52.0, 0.8);
  stat.add(crownTop);
  const crownGem = new THREE.Mesh(
    new THREE.OctahedronGeometry(1.65, 0),
    new THREE.MeshStandardMaterial({ color: 0xff2845, emissive: 0xa6001f, emissiveIntensity: 1.0, roughness: 0.1 })
  );
  crownGem.position.set(0, 42.4, 7.1);
  stat.add(crownGem);

  // Gracefully curled divine Tail arching behind & beside the pedestal
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 4.2, -7.8),
    new THREE.Vector3(7.5, 4.8, -14.2),
    new THREE.Vector3(16.8, 14.2, -13.0),
    new THREE.Vector3(18.5, 29.0, -7.5),
    new THREE.Vector3(14.0, 40.5, -2.5),
    new THREE.Vector3(18.2, 46.2, -1.8),
  ]);
  const tailMesh = new THREE.Mesh(new THREE.TubeGeometry(tailCurve, 28, 1.45, 8, false), skinBronzeMat);
  stat.add(tailMesh);

  // Iconic Colossal Golden Gada (Mace) resting upright beside Lord Hanuman
  const gadaGroup = new THREE.Group();
  gadaGroup.position.set(-19.5, 0.5, 6.8);
  gadaGroup.rotation.z = 0.14;
  const gadaShaft = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.2, 34, 10), goldMat);
  gadaShaft.position.y = 17;
  gadaGroup.add(gadaShaft);
  const gadaHead = new THREE.Mesh(new THREE.SphereGeometry(5.6, 14, 12), goldMat);
  gadaHead.scale.set(1.0, 1.22, 1.0);
  gadaHead.position.y = 33.5;
  gadaGroup.add(gadaHead);
  const gadaTip = new THREE.Mesh(new THREE.ConeGeometry(2.8, 6.5, 10), goldMat);
  gadaTip.position.y = 41.2;
  gadaGroup.add(gadaTip);
  stat.add(gadaGroup);

  hGroup.add(stat);

  // Radiant Giant Golden Prabhamandala Halo behind Lord Hanuman's head
  const haloTex = makeHaloTexture();
  const haloRing = new THREE.Mesh(
    new THREE.PlaneGeometry(52, 52),
    new THREE.MeshBasicMaterial({
      map: haloTex,
      transparent: true,
      opacity: 0.94,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    })
  );
  haloRing.position.set(0, 44.5, -8.8);
  hGroup.add(haloRing);

  // Pulsing concentric golden meditation aura rings rising around pedestal
  const auraRings: THREE.Mesh[] = [];
  for (let i = 0; i < 3; i++) {
    const ar = new THREE.Mesh(
      new THREE.TorusGeometry(24 + i * 6.5, 0.42, 8, 48),
      new THREE.MeshBasicMaterial({
        color: 0xffcf5a,
        transparent: true,
        opacity: 0.45 - i * 0.1,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      })
    );
    ar.rotation.x = Math.PI / 2;
    ar.position.y = 2.5 + i * 5.0;
    hGroup.add(ar);
    auraRings.push(ar);
  }

  // Drifting sacred marigold & rose petals orbiting the meditating Lord Hanuman
  const petalCount = 120;
  const petalPos = new Float32Array(petalCount * 3);
  const petalBase = new Float32Array(petalCount * 3);
  for (let i = 0; i < petalCount; i++) {
    const ang = (i / petalCount) * Math.PI * 2 * 5;
    const rad = 16 + (i % 19) * 1.65;
    const py = 6 + (i % 24) * 2.4;
    petalBase[i * 3] = Math.cos(ang) * rad;
    petalBase[i * 3 + 1] = py;
    petalBase[i * 3 + 2] = Math.sin(ang) * rad;
    petalPos[i * 3] = petalBase[i * 3];
    petalPos[i * 3 + 1] = petalBase[i * 3 + 1];
    petalPos[i * 3 + 2] = petalBase[i * 3 + 2];
  }
  const petalGeo = new THREE.BufferGeometry();
  petalGeo.setAttribute('position', new THREE.BufferAttribute(petalPos, 3));
  const petalPoints = new THREE.Points(
    petalGeo,
    new THREE.PointsMaterial({ color: 0xffb347, size: 1.5, transparent: true, opacity: 0.85, depthWrite: false })
  );
  hGroup.add(petalPoints);

  group.add(hGroup);

  // Pedestal collider so players can walk right up to the lotus base without walking inside the statue
  colliders.push({
    x: MEDITATING_HANUMAN_POS.x,
    z: MEDITATING_HANUMAN_POS.z,
    halfW: 20,
    halfD: 20,
    height: 60,
    baseY: deckY,
  });

  // =========================================================================
  // 3. GRAND LORD HANUMAN CASTLE — HANUMAN GARH (136 m × 120 m × 76 m)
  // =========================================================================
  const castle = new THREE.Group();
  const cX = CASTLE_SPEC.centerX;
  const cZ = CASTLE_SPEC.centerZ;
  const cFloorY = deckY + 0.8;
  const cH = CASTLE_SPEC.wallHeight; // Huge 24 m tall interior ceilings!

  // Polished Marble Castle Foundation Plinth
  const plinthMesh = new THREE.Mesh(new THREE.BoxGeometry(144, 0.9, 128), marbleMat);
  plinthMesh.position.set(cX, deckY + 0.35, cZ);
  plinthMesh.receiveShadow = true;
  castle.add(plinthMesh);

  // Helper to build a solid wall with matching collider
  const addWall = (wx: number, wz: number, wLenX: number, wLenZ: number, h: number, mat: THREE.Material, addCol = true) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(wLenX, h, wLenZ), mat);
    m.position.set(wx, cFloorY + h / 2, wz);
    m.castShadow = false;
    m.receiveShadow = true;
    castle.add(m);
    if (addCol) {
      colliders.push({
        x: wx,
        z: wz,
        halfW: wLenX / 2,
        halfD: wLenZ / 2,
        height: h + 1,
        baseY: cFloorY,
      });
    }
    return m;
  };

  // Western Front Wall (flanking wide 20m arched entrance opening centered at z=40)
  addWall(CASTLE_SPEC.westWallX, cZ - 35, 4.5, 50, cH, sandstoneMat);
  addWall(CASTLE_SPEC.westWallX, cZ + 35, 4.5, 50, cH, sandstoneMat);
  // Gate arch lintel overhead (leaving 20m wide x 18m tall grand doorway!)
  addWall(CASTLE_SPEC.westWallX, cZ, 5.2, 22, 6, redSandstoneMat, false);
  // Gilded royal twin doors swung wide open inside the gateway
  [-11.2, 11.2].forEach((oz) => {
    const door = new THREE.Mesh(new THREE.BoxGeometry(1.1, 17.5, 9.5), darkTeakMat);
    door.position.set(CASTLE_SPEC.westWallX + 4.8, cFloorY + 8.75, cZ + oz);
    door.rotation.y = oz < 0 ? 0.95 : -0.95;
    castle.add(door);
    const doorBoss = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.8, 7.6), goldMat);
    doorBoss.position.set(CASTLE_SPEC.westWallX + 4.8, cFloorY + 8.8, cZ + oz);
    doorBoss.rotation.y = oz < 0 ? 0.95 : -0.95;
    castle.add(doorBoss);
  });

  // Grand Western Entrance Chhatri Arch Overhead
  const gateCrest = new THREE.Mesh(new THREE.ConeGeometry(8.2, 13, 8), goldMat);
  gateCrest.position.set(CASTLE_SPEC.westWallX, cFloorY + cH + 6.5, cZ);
  castle.add(gateCrest);

  // North, South, and East perimeter walls (with tall panoramic colonnade openings!)
  const addWindowedWallX = (wz: number) => {
    // Low parapet wall below windows + heavy end piers + upper entablature beam
    addWall(cX - 44, wz, 48, 4.2, cH, sandstoneMat);
    addWall(cX + 44, wz, 48, 4.2, cH, sandstoneMat);
    // Low scenic balustrade across center (so player enjoys cloud views from the Royal Bedroom!)
    addWall(cX, wz, 40, 2.8, 3.0, marbleMat);
    addWall(cX, wz, 44, 4.6, 4.5, redSandstoneMat, false).position.y = cFloorY + cH - 2.25;
    // Tall carved balcony columns inside the panoramic window span
    [-12, 0, 12].forEach((ox) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.8, cH - 4, 12), marbleMat);
      col.position.set(cX + ox, cFloorY + cH / 2 - 0.5, wz);
      castle.add(col);
    });
  };
  addWindowedWallX(CASTLE_SPEC.northWallZ);
  addWindowedWallX(CASTLE_SPEC.southWallZ);

  // East Back Wall behind the King-Size Bed (solid piers framing giant central golden arched sky window!)
  addWall(CASTLE_SPEC.eastWallX, cZ - 38, 4.6, 44, cH, sandstoneMat);
  addWall(CASTLE_SPEC.eastWallX, cZ + 38, 4.6, 44, cH, sandstoneMat);
  addWall(CASTLE_SPEC.eastWallX, cZ, 3.2, 32, 3.2, marbleMat);
  addWall(CASTLE_SPEC.eastWallX, cZ, 5.0, 34, 4.5, redSandstoneMat, false).position.y = cFloorY + cH - 2.25;

  // Interior partition wall separating Grand Hall from the HUGE Royal Bedroom (huge 22m wide archway!)
  addWall(CASTLE_SPEC.hallEastX, cZ - 36, 3.2, 48, cH, marbleMat);
  addWall(CASTLE_SPEC.hallEastX, cZ + 36, 3.2, 48, cH, marbleMat);
  const innerArchBeam = new THREE.Mesh(new THREE.BoxGeometry(3.8, 5.2, 26), goldMat);
  innerArchBeam.position.set(CASTLE_SPEC.hallEastX, cFloorY + cH - 2.6, cZ);
  castle.add(innerArchBeam);

  // Roof deck covering the castle + Battlement Crenellations + Grand Central Golden Dome
  const roofSlab = new THREE.Mesh(new THREE.BoxGeometry(142, 2.2, 126), redSandstoneMat);
  roofSlab.position.set(cX, cFloorY + cH + 1.1, cZ);
  castle.add(roofSlab);

  // Four Towering Octagonal Corner Bastion Towers with Golden Domes & Kalash Spires
  const corners: Array<[number, number]> = [
    [CASTLE_SPEC.westWallX, CASTLE_SPEC.northWallZ],
    [CASTLE_SPEC.westWallX, CASTLE_SPEC.southWallZ],
    [CASTLE_SPEC.eastWallX, CASTLE_SPEC.northWallZ],
    [CASTLE_SPEC.eastWallX, CASTLE_SPEC.southWallZ],
  ];
  corners.forEach(([tx, tz]) => {
    const tower = new THREE.Mesh(new THREE.CylinderGeometry(11.5, 13.5, 42, 8), sandstoneMat);
    tower.position.set(tx, cFloorY + 21, tz);
    castle.add(tower);
    const band = new THREE.Mesh(new THREE.CylinderGeometry(12.8, 12.8, 3.2, 8), redSandstoneMat);
    band.position.set(tx, cFloorY + 41, tz);
    castle.add(band);
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(10.6, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.6),
      goldMat
    );
    dome.position.set(tx, cFloorY + 42.5, tz);
    castle.add(dome);
    const spire = new THREE.Mesh(new THREE.ConeGeometry(1.8, 11.5, 8), goldMat);
    spire.position.set(tx, cFloorY + 56.5, tz);
    castle.add(spire);
    // Saffron royal banner pole atop bastion
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(9, 4.2), saffronSilkMat);
    banner.position.set(tx - 4.5, cFloorY + 59.5, tz);
    castle.add(banner);
    colliders.push({ x: tx, z: tz, halfW: 11, halfD: 11, height: 42, baseY: cFloorY });
  });

  // Soaring Central Golden Shikhara & Main Palace Dome directly over the HUGE Royal Bedroom!
  const drumBase = new THREE.Mesh(new THREE.CylinderGeometry(28, 31, 10, 16), redSandstoneMat);
  drumBase.position.set(CASTLE_SPEC.bedroomCenterX, cFloorY + cH + 7, cZ);
  castle.add(drumBase);
  const mainDome = new THREE.Mesh(
    new THREE.SphereGeometry(25, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.62),
    goldMat
  );
  mainDome.position.set(CASTLE_SPEC.bedroomCenterX, cFloorY + cH + 11.5, cZ);
  castle.add(mainDome);
  const kalash = new THREE.Mesh(new THREE.ConeGeometry(3.8, 17, 10), goldMat);
  kalash.position.set(CASTLE_SPEC.bedroomCenterX, cFloorY + cH + 41, cZ);
  castle.add(kalash);

  // Grand Hall Colonnade Pillars & Royal Red Runner Carpet
  for (let hx = 1606; hx <= 1638; hx += 16) {
    [-18, 18].forEach((oz) => {
      const col = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.9, cH, 12), marbleMat);
      col.position.set(hx, cFloorY + cH / 2, cZ + oz);
      castle.add(col);
      const colCap = new THREE.Mesh(new THREE.CylinderGeometry(2.6, 1.7, 2.0, 12), goldMat);
      colCap.position.set(hx, cFloorY + cH - 1.0, cZ + oz);
      castle.add(colCap);
    });
  }
  const hallRunner = new THREE.Mesh(new THREE.BoxGeometry(62, 0.08, 14), crimsonVelvetMat);
  hallRunner.position.set(1622, cFloorY + 0.04, cZ);
  castle.add(hallRunner);

  // =========================================================================
  // 4. HUGE ROYAL BEDROOM (80 m × 120 m × 24 m) & MASSIVE KING-SIZE BED
  // =========================================================================
  const bedRoomTex = makeRoyalCarpetTexture();
  const royalRug = new THREE.Mesh(
    new THREE.BoxGeometry(56, 0.1, 46),
    new THREE.MeshStandardMaterial({ map: bedRoomTex, roughness: 0.85, metalness: 0.04 })
  );
  royalRug.position.set(CASTLE_SPEC.bedCenterX - 4, cFloorY + 0.05, cZ);
  royalRug.receiveShadow = true;
  castle.add(royalRug);

  // Warm Interior Bedroom Lighting (two high-efficiency warm point lights illuminating the royal chamber day & night!)
  const bedLight1 = new THREE.PointLight(0xffcb78, 320, 95, 1.5);
  bedLight1.position.set(CASTLE_SPEC.bedroomCenterX - 8, cFloorY + 18, cZ);
  castle.add(bedLight1);
  const hallLight = new THREE.PointLight(0xffbe68, 220, 72, 1.5);
  hallLight.position.set(1620, cFloorY + 17, cZ);
  castle.add(hallLight);

  // Grand Hanging Golden Chandelier over the King-Size Bed
  const chandGroup = new THREE.Group();
  chandGroup.position.set(CASTLE_SPEC.bedCenterX - 2, cFloorY + 21.5, cZ);
  const chain = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 5, 8), goldMat);
  chandGroup.add(chain);
  const ring1 = new THREE.Mesh(new THREE.TorusGeometry(6.2, 0.45, 8, 24), goldMat);
  ring1.rotation.x = Math.PI / 2;
  ring1.position.y = -2.8;
  chandGroup.add(ring1);
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const globe = new THREE.Mesh(new THREE.SphereGeometry(0.65, 8, 8), glowLampMat);
    globe.position.set(Math.cos(a) * 6.2, -2.0, Math.sin(a) * 6.2);
    chandGroup.add(globe);
  }
  castle.add(chandGroup);

  // ---- MASSIVE ORNATE KING-SIZE FOUR-POSTER CANOPY BED (18 m × 14 m!) ----
  const bed = new THREE.Group();
  bed.position.set(CASTLE_SPEC.bedCenterX, cFloorY, cZ);

  // Two stepped carved dais tiers leading up to the king-size bed
  const dais1 = new THREE.Mesh(new THREE.BoxGeometry(26, 0.5, 22), marbleMat);
  dais1.position.y = 0.25;
  dais1.receiveShadow = true;
  bed.add(dais1);
  const dais2 = new THREE.Mesh(new THREE.BoxGeometry(22, 0.5, 18), darkTeakMat);
  dais2.position.y = 0.75;
  dais2.receiveShadow = true;
  bed.add(dais2);

  // Carved golden-teak bed frame base
  const bedFrame = new THREE.Mesh(new THREE.BoxGeometry(18.8, 1.05, 14.8), darkTeakMat);
  bedFrame.position.y = 1.5;
  bed.add(bedFrame);
  const bedGoldTrim = new THREE.Mesh(new THREE.BoxGeometry(19.2, 0.35, 15.2), goldMat);
  bedGoldTrim.position.y = 1.98;
  bed.add(bedGoldTrim);

  // Thick plush quilted ivory mattress (top at y = 2.45m above castle floor!)
  const mattressMat = new THREE.MeshStandardMaterial({
    color: 0xfbf4e4,
    roughness: 0.78,
    metalness: 0.02,
  });
  const mattress = new THREE.Mesh(new THREE.BoxGeometry(17.8, 1.05, 13.8), mattressMat);
  mattress.position.y = 2.15;
  mattress.receiveShadow = true;
  bed.add(mattress);

  // Rich folded embroidered crimson-gold duvet covering the front 2/3 of the bed
  const duvet = new THREE.Mesh(new THREE.BoxGeometry(12.0, 0.42, 14.0), crimsonVelvetMat);
  duvet.position.set(-2.9, 2.74, 0);
  bed.add(duvet);
  const duvetFold = new THREE.Mesh(new THREE.BoxGeometry(2.6, 0.52, 14.15), goldMat);
  duvetFold.position.set(2.4, 2.8, 0);
  bed.add(duvetFold);

  // 4 Giant Plush Royal Silk Pillows + 2 Long Cylindrical Velvet Bolsters (Masand)
  const pillowMat = new THREE.MeshStandardMaterial({
    color: 0xfff8eb,
    roughness: 0.62,
  });
  [-4.4, -1.5, 1.5, 4.4].forEach((pz, i) => {
    const pil = new THREE.Mesh(new THREE.BoxGeometry(2.9, 0.95, 2.6), i % 2 === 0 ? pillowMat : goldMat);
    pil.position.set(5.6, 3.12, pz);
    pil.rotation.z = -0.18;
    bed.add(pil);
  });
  [-5.2, 5.2].forEach((bz) => {
    const bolster = new THREE.Mesh(new THREE.CylinderGeometry(0.95, 0.95, 5.2, 12), crimsonVelvetMat);
    bolster.rotation.z = Math.PI / 2;
    bolster.position.set(1.2, 3.35, bz);
    bed.add(bolster);
  });

  // Grand Tufted Carved Headboard (east edge of the bed) + Golden Sun-Lotus Crest
  const headboard = new THREE.Mesh(new THREE.BoxGeometry(1.4, 8.6, 15.2), darkTeakMat);
  headboard.position.set(9.1, 5.6, 0);
  bed.add(headboard);
  const headTuft = new THREE.Mesh(new THREE.BoxGeometry(1.1, 6.2, 12.8), crimsonVelvetMat);
  headTuft.position.set(8.55, 5.4, 0);
  bed.add(headTuft);
  const headSun = new THREE.Mesh(new THREE.TorusGeometry(3.1, 0.55, 10, 24), goldMat);
  headSun.rotation.y = Math.PI / 2;
  headSun.position.set(8.2, 9.6, 0);
  bed.add(headSun);

  // 4 Towering Carved Golden-Teak Canopy Corner Posts (13m high!) + Draped Silk Curtains
  [
    [-9.0, -7.0],
    [-9.0, 7.0],
    [9.0, -7.0],
    [9.0, 7.0],
  ].forEach(([px, pz]) => {
    const post = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.72, 13.0, 12), darkTeakMat);
    post.position.set(px, 7.5, pz);
    bed.add(post);
    const goldCollar = new THREE.Mesh(new THREE.SphereGeometry(0.92, 10, 10), goldMat);
    goldCollar.position.set(px, 4.2, pz);
    bed.add(goldCollar);
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.95, 2.4, 8), goldMat);
    finial.position.set(px, 15.1, pz);
    bed.add(finial);
    // Billowing tied-back crimson silk corner curtain
    const drape = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 1.85, 11.2, 10), crimsonVelvetMat);
    drape.position.set(px * 0.94, 7.8, pz * 0.92);
    bed.add(drape);
  });

  // Ornate Canopy Roof Frame & Gold Cornice Overhead
  const canopyRoof = new THREE.Mesh(new THREE.BoxGeometry(19.6, 1.2, 15.6), crimsonVelvetMat);
  canopyRoof.position.set(0, 14.0, 0);
  bed.add(canopyRoof);
  const canopyTrim = new THREE.Mesh(new THREE.BoxGeometry(20.2, 0.65, 16.2), goldMat);
  canopyTrim.position.set(0, 13.5, 0);
  bed.add(canopyTrim);

  // Carved Footboard Royal Seating Bench
  const bench = new THREE.Mesh(new THREE.BoxGeometry(2.6, 1.25, 11.5), darkTeakMat);
  bench.position.set(-11.4, 1.12, 0);
  bed.add(bench);
  const benchCushion = new THREE.Mesh(new THREE.BoxGeometry(2.3, 0.45, 11.0), goldMat);
  benchCushion.position.set(-11.4, 1.88, 0);
  bed.add(benchCushion);

  // Flanking Giant Marble Bedside Nightstands + Glowing Brass Lotus Lamps
  [-10.8, 10.8].forEach((nz) => {
    const stand = new THREE.Mesh(new THREE.BoxGeometry(4.4, 3.2, 4.4), marbleMat);
    stand.position.set(5.4, 2.0, nz);
    bed.add(stand);
    const standTop = new THREE.Mesh(new THREE.BoxGeometry(4.8, 0.35, 4.8), goldMat);
    standTop.position.set(5.4, 3.7, nz);
    bed.add(standTop);
    const lampStem = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.55, 2.4, 8), goldMat);
    lampStem.position.set(5.4, 5.0, nz);
    bed.add(lampStem);
    const lampShade = new THREE.Mesh(new THREE.SphereGeometry(1.15, 12, 10), glowLampMat);
    lampShade.position.set(5.4, 6.4, nz);
    bed.add(lampShade);
  });

  // Royal Bedroom Decor: Golden Treasure Chests, Floor Braziers & Tall Potted Lotus Urns
  [
    [1668, cZ - 34],
    [1668, cZ + 34],
    [1712, cZ - 34],
    [1712, cZ + 34],
  ].forEach(([bx, bz]) => {
    const urn = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.1, 3.4, 12), goldMat);
    urn.position.set(bx, cFloorY + 1.7, bz);
    castle.add(urn);
    const flame = new THREE.Mesh(new THREE.OctahedronGeometry(1.1, 0), glowLampMat);
    flame.position.set(bx, cFloorY + 4.3, bz);
    castle.add(flame);
  });

  [-28, 28].forEach((cz) => {
    const chest = new THREE.Mesh(new THREE.BoxGeometry(4.8, 2.8, 3.0), darkTeakMat);
    chest.position.set(CASTLE_SPEC.bedCenterX - 18, cFloorY + 1.4, cZ + cz);
    castle.add(chest);
    const clasp = new THREE.Mesh(new THREE.BoxGeometry(5.0, 0.5, 3.2), goldMat);
    clasp.position.set(CASTLE_SPEC.bedCenterX - 18, cFloorY + 2.4, cZ + cz);
    castle.add(clasp);
  });

  group.add(castle);

  // =========================================================================
  // 5. MATCHING GLOWING LOTUS ASCENSION PADS (Ayodhya <-> 2 km Sky Island)
  // =========================================================================
  const groundPadBuilt = makeLotusPadGroup(0xffcf52);
  groundPadBuilt.group.position.set(GROUND_ASCENSION_PAD.x, groundPadY, GROUND_ASCENSION_PAD.z);

  const islandPadBuilt = makeLotusPadGroup(0x7be8ff);
  islandPadBuilt.group.position.set(ISLAND_RETURN_PAD.x, deckY, ISLAND_RETURN_PAD.z);
  group.add(islandPadBuilt.group);

  const update = (elapsed: number): void => {
    haloRing.rotation.z = elapsed * 0.14;
    mudraOrb.scale.setScalar(1.0 + Math.sin(elapsed * 2.8) * 0.08);
    for (let i = 0; i < auraRings.length; i++) {
      const ar = auraRings[i];
      const p = ((elapsed * 0.22 + i * 0.33) % 1);
      ar.position.y = 2.0 + p * 46;
      ar.scale.setScalar(0.85 + p * 0.55);
      (ar.material as THREE.MeshBasicMaterial).opacity = (1 - p) * 0.42;
    }
    const pArr = petalGeo.attributes.position.array as Float32Array;
    for (let i = 0; i < petalCount; i++) {
      const bx = petalBase[i * 3];
      const by = petalBase[i * 3 + 1];
      const bz = petalBase[i * 3 + 2];
      const ang = elapsed * 0.28 + i * 0.09;
      const cosA = Math.cos(ang);
      const sinA = Math.sin(ang);
      pArr[i * 3] = bx * cosA - bz * sinA;
      pArr[i * 3 + 1] = ((by + elapsed * 1.4) % 58) + 4;
      pArr[i * 3 + 2] = bx * sinA + bz * cosA;
    }
    petalGeo.attributes.position.needsUpdate = true;

    groundPadBuilt.ringMesh.rotation.z = elapsed * 0.85;
    islandPadBuilt.ringMesh.rotation.z = -elapsed * 0.85;
    const beamPulse = 0.18 + Math.sin(elapsed * 2.2) * 0.06;
    (groundPadBuilt.beamMesh.material as THREE.MeshBasicMaterial).opacity = beamPulse;
    (islandPadBuilt.beamMesh.material as THREE.MeshBasicMaterial).opacity = beamPulse;
  };

  return {
    group,
    groundPadGroup: groundPadBuilt.group,
    colliders,
    update,
  };
}
