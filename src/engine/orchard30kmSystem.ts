import * as THREE from 'three';
import {
  ADIVASI_VILLAGE_CENTER_X,
  ADIVASI_VILLAGE_CENTER_Z,
  AYODHYA_CENTER_X,
  AYODHYA_CENTER_Z,
  DEMON_VILLAGE_CENTER_X,
  DEMON_VILLAGE_CENTER_Z,
  DEMON_VILLAGE_RADIUS,
  groundHeightAt,
  ORCHARD_30KM_RADIUS,
  RISHI_VILLAGE_CENTER_X,
  RISHI_VILLAGE_CENTER_Z,
  riverCenterX,
  riverHalfWidth,
} from './worldData';
import { getProceduralPbrBank } from './proceduralPbr';
import {
  attachDynamicWindShader,
  buildRealisticBananaLeafGeo,
  buildRealisticBroadleafTreeGeos,
  getBotanicalFoliageTextures,
} from './proceduralTreesPbr';

/**
 * Streaming 30 km circular GPU-instanced realistic 3D PBR orchard & sacred Banyan ecosystem
 * covering the realm in a 360° circle around Tapovan & the whole world:
 *   1. Vad (Banyan) with multi-branch canopy, flared roots, aerial prop roots & Teta figs
 *   2. Safarjan (Apple) with branching limbs & crimson apples
 *   3. Keri (Mango) with lush branching canopy & golden-amber mangoes
 *   4. Kela (Banana) with arched V-folded alpha-cutout fronds & golden banana bunches
 *   5. Jamrukh (Guava) with branching canopy & pale yellow-green guavas
 *
 * Uses deterministic world-grid hashing, GPU vertex-shader dynamic wind gusts, and
 * ONLY updates instance matrices when the player moves across a cell boundary — zero CPU
 * wind overhead across the entire 30 km radius!
 */
export interface Orchard30kmSystem {
  group: THREE.Group;
  update: (playerX: number, playerZ: number) => void;
  dispose: () => void;
}

type OrchardSpecies = 'VAD' | 'APPLE' | 'MANGO' | 'BANANA' | 'GUAVA';

const CELL_SIZE = 54;
const ACTIVE_RADIUS_DESKTOP = 620;
const ACTIVE_RADIUS_MOBILE = 360;
const REBUILD_MOVE_DIST = 115;

function hash2D(ix: number, iz: number, salt: number): number {
  let h = (ix * 374761393 + iz * 668265263 + salt * 1442695041) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = h ^ (h >>> 16);
  return (h >>> 0) / 4294967296;
}

function isExcludedFromOrchard(x: number, z: number): boolean {
  // Clamp strictly inside the 30 km circular belt centered around Tapovan / world
  const distFromTapovan = Math.hypot(
    x - RISHI_VILLAGE_CENTER_X,
    z - RISHI_VILLAGE_CENTER_Z
  );
  if (distFromTapovan > ORCHARD_30KM_RADIUS) return true;
  // Keep Tapovan inner plaza, kutiyas & Viradha arena completely clear
  if (distFromTapovan < 82) return true;

  // Keep Adivasi Village courtyard & 20 huts clear
  if (
    Math.hypot(x - ADIVASI_VILLAGE_CENTER_X, z - ADIVASI_VILLAGE_CENTER_Z) < 92
  ) {
    return true;
  }

  // Keep Ayodhya Palace core, shrines & city streets clear
  if (Math.hypot(x - AYODHYA_CENTER_X, z - AYODHYA_CENTER_Z) < 155) return true;
  if (Math.abs(x + 12) < 105 && Math.abs(z + 58) < 165) return true;

  // Keep East-West Royal Highway corridor open
  if (x > -240 && x < 2480 && Math.abs(z) < 22) return true;
  if (z > -220 && z < 240 && Math.abs(x) < 20) return true;

  // Keep Tapovan North approach trail clear
  if (
    z > -20 &&
    z < RISHI_VILLAGE_CENTER_Z &&
    Math.abs(x - RISHI_VILLAGE_CENTER_X) < 24
  ) {
    return true;
  }

  // Keep Volcanic Demon Village core barren
  if (
    Math.hypot(x - DEMON_VILLAGE_CENTER_X, z - DEMON_VILLAGE_CENTER_Z) <
    DEMON_VILLAGE_RADIUS + 42
  ) {
    return true;
  }

  // Keep Sarayu River channel & banks clear
  if (z > -240 && z < 2210) {
    const rcx = riverCenterX(z);
    const rhw = riverHalfWidth(z);
    if (Math.abs(x - rcx) < rhw + 9) return true;
  }

  // Keep high steep snowy Southern Himalayas clear of tropical fruit orchards
  if (z > 2240 && x > -2000 && x < 2100) return true;
  // Keep Northern steep palace mountain cliffs clear
  if (z < -200 && Math.abs(x) < 620) return true;

  return false;
}

export function buildOrchard30kmSystem(isMobile = false): Orchard30kmSystem {
  const group = new THREE.Group();
  group.name = 'ORCHARD_30KM_ECOSYSTEM';

  const activeRadius = isMobile ? ACTIVE_RADIUS_MOBILE : ACTIVE_RADIUS_DESKTOP;
  const maxVad = isMobile ? 64 : 112;
  const maxApple = isMobile ? 76 : 132;
  const maxMango = isMobile ? 84 : 148;
  const maxBanana = isMobile ? 80 : 140;
  const maxGuava = isMobile ? 72 : 128;

  // Realistic 3D branching PBR tree geometries (root buttresses + curved limbs + alpha-cutout botanical leaf cards)
  const vadTree = buildRealisticBroadleafTreeGeos({
    height: 9.2,
    baseRadius: 1.05,
    crownSpread: 5.8,
    branchCount: 6,
    rootButtresses: 5,
    seed: 101,
    cardScale: 5.1,
    cardsPerBranch: isMobile ? 3 : 4,
    rootSink: 0.45,
  });
  const vadRootGeo = new THREE.CylinderGeometry(0.1, 0.17, 5.2, 5);
  vadRootGeo.translate(0, 2.5, 0);

  const appleTree = buildRealisticBroadleafTreeGeos({
    height: 6.4,
    baseRadius: 0.44,
    crownSpread: 2.85,
    branchCount: 5,
    rootButtresses: 3,
    seed: 202,
    cardScale: 2.65,
    cardsPerBranch: isMobile ? 2 : 3,
    rootSink: 0.4,
  });
  const mangoTree = buildRealisticBroadleafTreeGeos({
    height: 7.0,
    baseRadius: 0.52,
    crownSpread: 3.35,
    branchCount: 6,
    rootButtresses: 4,
    seed: 303,
    cardScale: 3.05,
    cardsPerBranch: isMobile ? 2 : 3,
    rootSink: 0.42,
  });
  const guavaTree = buildRealisticBroadleafTreeGeos({
    height: 5.6,
    baseRadius: 0.36,
    crownSpread: 2.5,
    branchCount: 5,
    rootButtresses: 3,
    seed: 404,
    cardScale: 2.4,
    cardsPerBranch: isMobile ? 2 : 3,
    rootSink: 0.38,
  });

  const bananaStemGeo = new THREE.CylinderGeometry(0.17, 0.28, 3.2, 7);
  bananaStemGeo.translate(0, 1.52, 0);
  const bananaLeafGeo = buildRealisticBananaLeafGeo();
  const bananaBunchGeo = new THREE.CylinderGeometry(0.2, 0.13, 0.95, 6);

  const fruitGeo = new THREE.SphereGeometry(0.22, 6, 5);

  // Shared PBR Materials + Botanical Alpha-Cutout Textures + GPU Dynamic Wind Movement
  const pbr = getProceduralPbrBank(isMobile ? 2 : 4);
  const bot = getBotanicalFoliageTextures();
  const barkPack = pbr.packs.WOOD_BARK;
  const fruitPack = pbr.packs.FRUIT_CERAMIC;

  const vadBarkMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0x624a34,
      normalMap: barkPack.normalMap,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: barkPack.roughnessMap,
      roughness: 0.95,
      metalness: 0.0,
      envMapIntensity: 0.38,
    }),
    { mode: 'TRUNK', baseY: 0, heightSpan: 9.2, swayAmp: 0.13, speed: 1.3 }
  );
  const warmBarkMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0x6f4a2d,
      normalMap: barkPack.normalMap,
      normalScale: new THREE.Vector2(0.8, 0.8),
      roughnessMap: barkPack.roughnessMap,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.38,
    }),
    { mode: 'TRUNK', baseY: 0, heightSpan: 6.8, swayAmp: 0.15, speed: 1.4 }
  );
  const lightBarkMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0x8d7050,
      normalMap: barkPack.normalMap,
      normalScale: new THREE.Vector2(0.7, 0.7),
      roughnessMap: barkPack.roughnessMap,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.4,
    }),
    { mode: 'TRUNK', baseY: 0, heightSpan: 5.6, swayAmp: 0.14, speed: 1.45 }
  );

  const makeLeafCardMat = (color: number, heightSpan: number, swayAmp: number, flutterAmp: number) =>
    attachDynamicWindShader(
      new THREE.MeshStandardMaterial({
        color,
        map: bot.broadleafMap,
        normalMap: bot.broadleafNormal,
        normalScale: new THREE.Vector2(0.9, 0.9),
        roughnessMap: bot.roughnessMap,
        roughness: 0.82,
        metalness: 0.0,
        envMapIntensity: 0.48,
        alphaTest: 0.45,
        side: THREE.DoubleSide,
      }),
      { mode: 'CANOPY', baseY: 1.8, heightSpan, swayAmp, flutterAmp, speed: 1.5 }
    );

  const vadLeafMat = makeLeafCardMat(0xd4f0c4, 9.2, 0.28, 0.09);
  const appleLeafMat = makeLeafCardMat(0xdaf0c0, 6.4, 0.24, 0.085);
  const mangoLeafMat = makeLeafCardMat(0xcdeab8, 7.0, 0.26, 0.09);
  const guavaLeafMat = makeLeafCardMat(0xe1f2c8, 5.6, 0.23, 0.08);

  const bananaStemMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0x5c8b37,
      normalMap: barkPack.normalMap,
      normalScale: new THREE.Vector2(0.32, 0.32),
      roughnessMap: bot.roughnessMap,
      roughness: 0.86,
      metalness: 0.0,
      envMapIntensity: 0.42,
    }),
    { mode: 'TRUNK', baseY: 0, heightSpan: 3.2, swayAmp: 0.16, speed: 1.65 }
  );
  const bananaLeafMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: bot.bananaLeafMap,
      normalMap: bot.bananaLeafNormal,
      normalScale: new THREE.Vector2(0.75, 0.75),
      roughnessMap: bot.roughnessMap,
      roughness: 0.68,
      metalness: 0.0,
      envMapIntensity: 0.52,
      alphaTest: 0.38,
      side: THREE.DoubleSide,
    }),
    { mode: 'CANOPY', baseY: 0, heightSpan: 3.6, swayAmp: 0.34, flutterAmp: 0.09, speed: 1.85 }
  );

  // Glossy PBR fruits anchored near branch tips with gentle matching wind sway
  const makeFruitMat = (color: number, roughness: number, heightSpan: number) =>
    attachDynamicWindShader(
      new THREE.MeshStandardMaterial({
        color,
        normalMap: fruitPack.normalMap,
        normalScale: new THREE.Vector2(0.22, 0.22),
        roughnessMap: fruitPack.roughnessMap,
        roughness,
        metalness: 0.0,
        envMapIntensity: 0.65,
      }),
      { mode: 'TRUNK', baseY: 0, heightSpan, swayAmp: 0.14, speed: 1.4 }
    );

  const tetaMat = makeFruitMat(0xe34a27, 0.88, 9.2);
  const appleMat = makeFruitMat(0xd91f2b, 0.62, 6.4);
  const mangoMat = makeFruitMat(0xf59e0b, 0.68, 7.0);
  const bananaBunchMat = makeFruitMat(0xeab308, 0.78, 3.2);
  const guavaMat = makeFruitMat(0x84cc16, 0.76, 5.6);

  const makeInst = (
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    count: number
  ): THREE.InstancedMesh => {
    const inst = new THREE.InstancedMesh(geo, mat, count);
    inst.frustumCulled = false;
    inst.castShadow = false; // Zero shadow-pass bloat across 30 km ring!
    inst.receiveShadow = false;
    inst.count = 0;
    group.add(inst);
    return inst;
  };

  // Vad (Banyan) + aerial prop roots + Teta figs (4 draw calls)
  const vadTrunks = makeInst(vadTree.trunkGeo, vadBarkMat, maxVad);
  const vadRoots = makeInst(vadRootGeo, vadBarkMat, maxVad * 4);
  const vadCrowns = makeInst(vadTree.crownGeo, vadLeafMat, maxVad);
  const vadTetas = makeInst(fruitGeo, tetaMat, maxVad * 5);

  // Safarjan (Apple) (3 draw calls)
  const appleTrunks = makeInst(appleTree.trunkGeo, warmBarkMat, maxApple);
  const appleCrowns = makeInst(appleTree.crownGeo, appleLeafMat, maxApple);
  const appleFruits = makeInst(fruitGeo, appleMat, maxApple * 4);

  // Keri (Mango) (3 draw calls)
  const mangoTrunks = makeInst(mangoTree.trunkGeo, warmBarkMat, maxMango);
  const mangoCrowns = makeInst(mangoTree.crownGeo, mangoLeafMat, maxMango);
  const mangoFruits = makeInst(fruitGeo, mangoMat, maxMango * 4);

  // Kela (Banana) (3 draw calls)
  const bananaStems = makeInst(bananaStemGeo, bananaStemMat, maxBanana);
  const bananaLeaves = makeInst(bananaLeafGeo, bananaLeafMat, maxBanana * 5);
  const bananaBunches = makeInst(bananaBunchGeo, bananaBunchMat, maxBanana);

  // Jamrukh (Guava) (3 draw calls)
  const guavaTrunks = makeInst(guavaTree.trunkGeo, lightBarkMat, maxGuava);
  const guavaCrowns = makeInst(guavaTree.crownGeo, guavaLeafMat, maxGuava);
  const guavaFruits = makeInst(fruitGeo, guavaMat, maxGuava * 4);

  const _m = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _scale = new THREE.Vector3();
  const _col = new THREE.Color();
  const _tipLocal = new THREE.Vector3();

  let lastRebuildX = Number.NaN;
  let lastRebuildZ = Number.NaN;

  const placeFruitAtTip = (
    inst: THREE.InstancedMesh,
    idx: number,
    wx: number,
    wy: number,
    wz: number,
    yaw: number,
    sc: number,
    tip: THREE.Vector3,
    sx: number,
    sy: number,
    sz: number,
    dropY: number
  ) => {
    _tipLocal.set(tip.x, tip.y - dropY, tip.z).multiplyScalar(sc).applyAxisAngle(_upAxis, yaw);
    _pos.set(wx + _tipLocal.x, wy + _tipLocal.y, wz + _tipLocal.z);
    _scale.set(sx * sc, sy * sc, sz * sc);
    _euler.set(0, yaw, 0);
    _quat.setFromEuler(_euler);
    _m.compose(_pos, _quat, _scale);
    inst.setMatrixAt(idx, _m);
  };
  const _upAxis = new THREE.Vector3(0, 1, 0);

  const rebuildAround = (focusX: number, focusZ: number) => {
    lastRebuildX = focusX;
    lastRebuildZ = focusZ;

    let cVad = 0;
    let cVadRoot = 0;
    let cVadTeta = 0;
    let cApple = 0;
    let cAppleF = 0;
    let cMango = 0;
    let cMangoF = 0;
    let cBanana = 0;
    let cBananaL = 0;
    let cGuava = 0;
    let cGuavaF = 0;

    const minCx = Math.floor((focusX - activeRadius) / CELL_SIZE);
    const maxCx = Math.ceil((focusX + activeRadius) / CELL_SIZE);
    const minCz = Math.floor((focusZ - activeRadius) / CELL_SIZE);
    const maxCz = Math.ceil((focusZ + activeRadius) / CELL_SIZE);
    const activeR2 = activeRadius * activeRadius;

    for (let ix = minCx; ix <= maxCx; ix++) {
      for (let iz = minCz; iz <= maxCz; iz++) {
        const spawnRoll = hash2D(ix, iz, 1);
        if (spawnRoll < 0.34) continue;

        const jx = (hash2D(ix, iz, 2) - 0.5) * CELL_SIZE * 0.78;
        const jz = (hash2D(ix, iz, 3) - 0.5) * CELL_SIZE * 0.78;
        const wx = ix * CELL_SIZE + jx;
        const wz = iz * CELL_SIZE + jz;

        const dpx = wx - focusX;
        const dpz = wz - focusZ;
        if (dpx * dpx + dpz * dpz > activeR2) continue;
        if (isExcludedFromOrchard(wx, wz)) continue;

        const wy = groundHeightAt(wx, wz);
        if (wy < -0.25 || wy > 95) continue;

        const sPick = hash2D(ix, iz, 4);
        const species: OrchardSpecies =
          sPick < 0.2
            ? 'VAD'
            : sPick < 0.4
            ? 'APPLE'
            : sPick < 0.62
            ? 'MANGO'
            : sPick < 0.82
            ? 'BANANA'
            : 'GUAVA';

        const yaw = hash2D(ix, iz, 5) * Math.PI * 2;
        const sc = 0.86 + hash2D(ix, iz, 6) * 0.36;
        const tintShift = 0.86 + hash2D(ix, iz, 7) * 0.24;

        if (species === 'VAD' && cVad < maxVad) {
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _pos.set(wx, wy - 0.14, wz);
          _scale.set(sc, sc, sc);
          _m.compose(_pos, _quat, _scale);
          vadTrunks.setMatrixAt(cVad, _m);
          vadCrowns.setMatrixAt(cVad, _m);
          _col.setRGB(0.84 * tintShift, 0.96 * tintShift, 0.76 * tintShift);
          vadCrowns.setColorAt(cVad, _col);

          // 4 aerial prop roots anchoring the Banyan branches into the earth
          for (let r = 0; r < 4 && cVadRoot < maxVad * 4; r++) {
            const ra = yaw + (r / 4) * Math.PI * 2 + hash2D(ix, iz, 10 + r) * 0.45;
            const rd = (2.4 + hash2D(ix, iz, 20 + r) * 1.45) * sc;
            _pos.set(wx + Math.cos(ra) * rd, wy - 0.1, wz + Math.sin(ra) * rd);
            _scale.set(sc * 0.88, sc * 0.96, sc * 0.88);
            _m.compose(_pos, _quat, _scale);
            vadRoots.setMatrixAt(cVadRoot++, _m);
          }

          // 5 bright red-orange Teta figs hanging under actual branch tips
          const tips = vadTree.branchTips;
          for (let f = 0; f < 5 && cVadTeta < maxVad * 5; f++) {
            placeFruitAtTip(
              vadTetas,
              cVadTeta++,
              wx,
              wy - 0.14,
              wz,
              yaw,
              sc,
              tips[f % tips.length],
              1.08,
              1.08,
              1.08,
              0.7 + hash2D(ix, iz, 30 + f) * 0.65
            );
          }
          cVad++;
        } else if (species === 'APPLE' && cApple < maxApple) {
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _pos.set(wx, wy - 0.12, wz);
          _scale.set(sc, sc, sc);
          _m.compose(_pos, _quat, _scale);
          appleTrunks.setMatrixAt(cApple, _m);
          appleCrowns.setMatrixAt(cApple, _m);
          _col.setRGB(0.88 * tintShift, 0.98 * tintShift, 0.78 * tintShift);
          appleCrowns.setColorAt(cApple, _col);

          const tips = appleTree.branchTips;
          for (let f = 0; f < 4 && cAppleF < maxApple * 4; f++) {
            placeFruitAtTip(
              appleFruits,
              cAppleF++,
              wx,
              wy - 0.12,
              wz,
              yaw,
              sc,
              tips[f % tips.length],
              1.18,
              1.18,
              1.18,
              0.42 + hash2D(ix, iz, 50 + f) * 0.45
            );
          }
          cApple++;
        } else if (species === 'MANGO' && cMango < maxMango) {
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _pos.set(wx, wy - 0.12, wz);
          _scale.set(sc, sc, sc);
          _m.compose(_pos, _quat, _scale);
          mangoTrunks.setMatrixAt(cMango, _m);
          mangoCrowns.setMatrixAt(cMango, _m);
          _col.setRGB(0.8 * tintShift, 0.95 * tintShift, 0.72 * tintShift);
          mangoCrowns.setColorAt(cMango, _col);

          const tips = mangoTree.branchTips;
          for (let f = 0; f < 4 && cMangoF < maxMango * 4; f++) {
            placeFruitAtTip(
              mangoFruits,
              cMangoF++,
              wx,
              wy - 0.12,
              wz,
              yaw,
              sc,
              tips[f % tips.length],
              0.96,
              1.38,
              0.96,
              0.55 + hash2D(ix, iz, 70 + f) * 0.55
            );
          }
          cMango++;
        } else if (species === 'BANANA' && cBanana < maxBanana) {
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _pos.set(wx, wy - 0.08, wz);
          _scale.set(sc, sc, sc);
          _m.compose(_pos, _quat, _scale);
          bananaStems.setMatrixAt(cBanana, _m);

          // 5 fanned arched V-folded botanical banana fronds swaying in wind
          for (let l = 0; l < 5 && cBananaL < maxBanana * 5; l++) {
            const la = yaw + (l / 5) * Math.PI * 2 + hash2D(ix, iz, 90 + l) * 0.25;
            _euler.set(0.88 + hash2D(ix, iz, 100 + l) * 0.28, la, 0);
            _quat.setFromEuler(_euler);
            _pos.set(wx, wy + 2.95 * sc, wz);
            _scale.set(sc, sc, sc);
            _m.compose(_pos, _quat, _scale);
            bananaLeaves.setMatrixAt(cBananaL++, _m);
          }

          // Hanging golden-yellow Kela bunch
          const ba = yaw + 0.6;
          _euler.set(0.18, ba, 0);
          _quat.setFromEuler(_euler);
          _pos.set(
            wx + Math.sin(ba) * 0.44 * sc,
            wy + 2.3 * sc,
            wz + Math.cos(ba) * 0.44 * sc
          );
          _scale.set(sc, sc, sc);
          _m.compose(_pos, _quat, _scale);
          bananaBunches.setMatrixAt(cBanana, _m);
          cBanana++;
        } else if (species === 'GUAVA' && cGuava < maxGuava) {
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _pos.set(wx, wy - 0.12, wz);
          _scale.set(sc, sc, sc);
          _m.compose(_pos, _quat, _scale);
          guavaTrunks.setMatrixAt(cGuava, _m);
          guavaCrowns.setMatrixAt(cGuava, _m);
          _col.setRGB(0.9 * tintShift, 1.0 * tintShift, 0.8 * tintShift);
          guavaCrowns.setColorAt(cGuava, _col);

          const tips = guavaTree.branchTips;
          for (let f = 0; f < 4 && cGuavaF < maxGuava * 4; f++) {
            placeFruitAtTip(
              guavaFruits,
              cGuavaF++,
              wx,
              wy - 0.12,
              wz,
              yaw,
              sc,
              tips[f % tips.length],
              1.08,
              1.08,
              1.08,
              0.38 + hash2D(ix, iz, 110 + f) * 0.4
            );
          }
          cGuava++;
        }
      }
    }

    const flush = (mesh: THREE.InstancedMesh, count: number) => {
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      mesh.computeBoundingSphere();
    };

    flush(vadTrunks, cVad);
    flush(vadRoots, cVadRoot);
    flush(vadCrowns, cVad);
    flush(vadTetas, cVadTeta);
    flush(appleTrunks, cApple);
    flush(appleCrowns, cApple);
    flush(appleFruits, cAppleF);
    flush(mangoTrunks, cMango);
    flush(mangoCrowns, cMango);
    flush(mangoFruits, cMangoF);
    flush(bananaStems, cBanana);
    flush(bananaLeaves, cBananaL);
    flush(bananaBunches, cBanana);
    flush(guavaTrunks, cGuava);
    flush(guavaCrowns, cGuava);
    flush(guavaFruits, cGuavaF);
  };

  // Seed initial orchard ring right away around Tapovan
  rebuildAround(RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z);

  return {
    group,
    update(playerX: number, playerZ: number): void {
      if (
        Number.isNaN(lastRebuildX) ||
        Math.hypot(playerX - lastRebuildX, playerZ - lastRebuildZ) > REBUILD_MOVE_DIST
      ) {
        rebuildAround(playerX, playerZ);
      }
    },
    dispose(): void {
      const disposeMesh = (obj: THREE.Object3D) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) obj.material.forEach((m) => m.dispose());
          else obj.material.dispose();
        }
      };
      group.traverse(disposeMesh);
    },
  };
}
