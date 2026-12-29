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

/**
 * Streaming 30 km circular GPU-instanced orchard & sacred Banyan ecosystem
 * covering the realm in a 360° circle around Tapovan & the whole world:
 *   1. Vad (Banyan) with aerial prop roots & red/orange Teta figs
 *   2. Safarjan (Apple) with crimson apples
 *   3. Keri (Mango) with golden-amber mangoes
 *   4. Kela (Banana) with broad curved leaves & yellow banana bunches
 *   5. Jamrukh (Guava) with pale yellow-green guavas
 *
 * Uses deterministic world-grid hashing and ONLY updates instance matrices when
 * the player moves across a 96m cell boundary — keeping runtime overhead near zero
 * with ~16 GPU draw calls across the entire 30 km radius!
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

function createLeafCanopyGeo(radius: number, heightScale: number): THREE.BufferGeometry {
  const geo = new THREE.SphereGeometry(radius, 10, 8);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const vx = pos.getX(i);
    const vy = pos.getY(i);
    const vz = pos.getZ(i);
    const bump =
      1 +
      0.11 * Math.sin(vx * 1.4 + vz * 1.1) +
      0.08 * Math.cos(vy * 2.1 - vx * 0.9);
    pos.setXYZ(i, vx * bump, vy * heightScale * bump, vz * bump);
  }
  geo.computeVertexNormals();
  return geo;
}

function createCurvedBananaLeafGeo(): THREE.BufferGeometry {
  const geo = new THREE.PlaneGeometry(0.68, 3.2, 2, 6);
  geo.translate(0, 1.55, 0);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const t = Math.max(0, Math.min(1, y / 3.2));
    // Arch gracefully outward and downward like a lush banana frond
    const widthTaper = Math.sin(t * Math.PI * 0.92 + 0.14);
    const zArch = Math.pow(t, 1.7) * 1.25;
    const vCup = Math.abs(x) * 0.22;
    pos.setXYZ(i, x * widthTaper, y * (1 - t * 0.18), zArch - vCup);
  }
  geo.computeVertexNormals();
  return geo;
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

  // Shared Geometries
  const vadTrunkGeo = new THREE.CylinderGeometry(0.85, 1.55, 5.8, 8);
  vadTrunkGeo.translate(0, 2.75, 0);
  const vadRootGeo = new THREE.CylinderGeometry(0.11, 0.18, 5.2, 5);
  vadRootGeo.translate(0, 2.45, 0);
  const vadCrownGeo = createLeafCanopyGeo(5.6, 0.62);
  vadCrownGeo.translate(0, 6.2, 0);

  const treeTrunkGeo = new THREE.CylinderGeometry(0.28, 0.48, 3.6, 7);
  treeTrunkGeo.translate(0, 1.7, 0);
  const appleCrownGeo = createLeafCanopyGeo(2.85, 0.86);
  appleCrownGeo.translate(0, 4.4, 0);
  const mangoCrownGeo = createLeafCanopyGeo(3.35, 0.78);
  mangoCrownGeo.translate(0, 4.7, 0);
  const guavaCrownGeo = createLeafCanopyGeo(2.45, 0.82);
  guavaCrownGeo.translate(0, 3.8, 0);

  const bananaStemGeo = new THREE.CylinderGeometry(0.18, 0.28, 3.1, 7);
  bananaStemGeo.translate(0, 1.48, 0);
  const bananaLeafGeo = createCurvedBananaLeafGeo();
  const bananaBunchGeo = new THREE.CylinderGeometry(0.2, 0.13, 0.95, 6);

  const fruitGeo = new THREE.SphereGeometry(0.22, 6, 5);

  // Shared PBR Materials with tactile normal & roughness maps (zero extra draw calls!)
  const pbr = getProceduralPbrBank(isMobile ? 2 : 4);
  const barkPack = pbr.packs.WOOD_BARK;
  const leafPack = pbr.packs.FOLIAGE;
  const fruitPack = pbr.packs.FRUIT_CERAMIC;

  const vadBarkMat = new THREE.MeshStandardMaterial({
    color: 0x5c4632,
    normalMap: barkPack.normalMap,
    normalScale: new THREE.Vector2(0.65, 0.65),
    roughnessMap: barkPack.roughnessMap,
    roughness: 1.0,
  });
  const warmBarkMat = new THREE.MeshStandardMaterial({
    color: 0x6b472a,
    normalMap: barkPack.normalMap,
    normalScale: new THREE.Vector2(0.6, 0.6),
    roughnessMap: barkPack.roughnessMap,
    roughness: 1.0,
  });
  const lightBarkMat = new THREE.MeshStandardMaterial({
    color: 0x876a4b,
    normalMap: barkPack.normalMap,
    normalScale: new THREE.Vector2(0.52, 0.52),
    roughnessMap: barkPack.roughnessMap,
    roughness: 1.0,
  });
  const vadLeafMat = new THREE.MeshStandardMaterial({
    color: 0x1c5e2c,
    normalMap: leafPack.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: leafPack.roughnessMap,
    roughness: 1.0,
  });
  const appleLeafMat = new THREE.MeshStandardMaterial({
    color: 0x2f7d32,
    normalMap: leafPack.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: leafPack.roughnessMap,
    roughness: 1.0,
  });
  const mangoLeafMat = new THREE.MeshStandardMaterial({
    color: 0x1b6e2f,
    normalMap: leafPack.normalMap,
    normalScale: new THREE.Vector2(0.45, 0.45),
    roughnessMap: leafPack.roughnessMap,
    roughness: 1.0,
  });
  const guavaLeafMat = new THREE.MeshStandardMaterial({
    color: 0x4b8f3a,
    normalMap: leafPack.normalMap,
    normalScale: new THREE.Vector2(0.42, 0.42),
    roughnessMap: leafPack.roughnessMap,
    roughness: 1.0,
  });
  const bananaStemMat = new THREE.MeshStandardMaterial({
    color: 0x5b8a36,
    normalMap: leafPack.normalMap,
    normalScale: new THREE.Vector2(0.35, 0.35),
    roughnessMap: leafPack.roughnessMap,
    roughness: 0.96,
  });
  const bananaLeafMat = new THREE.MeshStandardMaterial({
    color: 0x3f912e,
    normalMap: leafPack.normalMap,
    normalScale: new THREE.Vector2(0.5, 0.5),
    roughnessMap: leafPack.roughnessMap,
    roughness: 0.88,
    side: THREE.DoubleSide,
  });

  // Bright glossy PBR fruits (Teta figs, Safarjan apples, Keri mangoes, Kela bunches, Jamrukh guavas)
  const tetaMat = new THREE.MeshStandardMaterial({
    color: 0xe34a27,
    normalMap: fruitPack.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: fruitPack.roughnessMap,
    roughness: 0.95,
  });
  const appleMat = new THREE.MeshStandardMaterial({
    color: 0xd91f2b,
    normalMap: fruitPack.normalMap,
    normalScale: new THREE.Vector2(0.2, 0.2),
    roughnessMap: fruitPack.roughnessMap,
    roughness: 0.78,
  });
  const mangoMat = new THREE.MeshStandardMaterial({
    color: 0xf59e0b,
    normalMap: fruitPack.normalMap,
    normalScale: new THREE.Vector2(0.22, 0.22),
    roughnessMap: fruitPack.roughnessMap,
    roughness: 0.82,
  });
  const bananaBunchMat = new THREE.MeshStandardMaterial({
    color: 0xeab308,
    normalMap: fruitPack.normalMap,
    normalScale: new THREE.Vector2(0.26, 0.26),
    roughnessMap: fruitPack.roughnessMap,
    roughness: 0.92,
  });
  const guavaMat = new THREE.MeshStandardMaterial({
    color: 0x84cc16,
    normalMap: fruitPack.normalMap,
    normalScale: new THREE.Vector2(0.24, 0.24),
    roughnessMap: fruitPack.roughnessMap,
    roughness: 0.88,
  });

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

  // Vad (Banyan) + aerial prop roots + Teta figs (3 draw calls)
  const vadTrunks = makeInst(vadTrunkGeo, vadBarkMat, maxVad);
  const vadRoots = makeInst(vadRootGeo, vadBarkMat, maxVad * 4);
  const vadCrowns = makeInst(vadCrownGeo, vadLeafMat, maxVad);
  const vadTetas = makeInst(fruitGeo, tetaMat, maxVad * 5);

  // Safarjan (Apple) (3 draw calls)
  const appleTrunks = makeInst(treeTrunkGeo, warmBarkMat, maxApple);
  const appleCrowns = makeInst(appleCrownGeo, appleLeafMat, maxApple);
  const appleFruits = makeInst(fruitGeo, appleMat, maxApple * 4);

  // Keri (Mango) (3 draw calls)
  const mangoTrunks = makeInst(treeTrunkGeo, warmBarkMat, maxMango);
  const mangoCrowns = makeInst(mangoCrownGeo, mangoLeafMat, maxMango);
  const mangoFruits = makeInst(fruitGeo, mangoMat, maxMango * 4);

  // Kela (Banana) (3 draw calls)
  const bananaStems = makeInst(bananaStemGeo, bananaStemMat, maxBanana);
  const bananaLeaves = makeInst(bananaLeafGeo, bananaLeafMat, maxBanana * 5);
  const bananaBunches = makeInst(bananaBunchGeo, bananaBunchMat, maxBanana);

  // Jamrukh (Guava) (3 draw calls)
  const guavaTrunks = makeInst(treeTrunkGeo, lightBarkMat, maxGuava);
  const guavaCrowns = makeInst(guavaCrownGeo, guavaLeafMat, maxGuava);
  const guavaFruits = makeInst(fruitGeo, guavaMat, maxGuava * 4);

  const _m = new THREE.Matrix4();
  const _pos = new THREE.Vector3();
  const _quat = new THREE.Quaternion();
  const _euler = new THREE.Euler();
  const _scale = new THREE.Vector3();
  const _col = new THREE.Color();

  let lastRebuildX = Number.NaN;
  let lastRebuildZ = Number.NaN;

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
        // Lush density without choking sightlines or FPS (~66% cells populated)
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
        const sc = 0.85 + hash2D(ix, iz, 6) * 0.36;
        const tintShift = 0.9 + hash2D(ix, iz, 7) * 0.2;

        if (species === 'VAD' && cVad < maxVad) {
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _pos.set(wx, wy - 0.15, wz);
          _scale.set(sc, sc, sc);
          _m.compose(_pos, _quat, _scale);
          vadTrunks.setMatrixAt(cVad, _m);
          vadCrowns.setMatrixAt(cVad, _m);
          _col.setRGB(0.11 * tintShift, 0.37 * tintShift, 0.17 * tintShift);
          vadCrowns.setColorAt(cVad, _col);

          // 4 aerial prop roots anchoring the Banyan canopy down into the soil
          for (let r = 0; r < 4 && cVadRoot < maxVad * 4; r++) {
            const ra = yaw + (r / 4) * Math.PI * 2 + hash2D(ix, iz, 10 + r) * 0.5;
            const rd = (2.6 + hash2D(ix, iz, 20 + r) * 1.4) * sc;
            _pos.set(wx + Math.cos(ra) * rd, wy - 0.1, wz + Math.sin(ra) * rd);
            _scale.set(sc * 0.9, sc * 0.92, sc * 0.9);
            _m.compose(_pos, _quat, _scale);
            vadRoots.setMatrixAt(cVadRoot++, _m);
          }

          // 5 bright red-orange Teta figs dotting the Banyan canopy
          for (let f = 0; f < 5 && cVadTeta < maxVad * 5; f++) {
            const fa = yaw + (f / 5) * Math.PI * 2 + 0.3;
            const fr = (3.4 + hash2D(ix, iz, 30 + f) * 1.8) * sc;
            const fy = (4.9 + hash2D(ix, iz, 40 + f) * 1.9) * sc;
            _pos.set(wx + Math.cos(fa) * fr, wy + fy, wz + Math.sin(fa) * fr);
            _scale.setScalar(1.05 * sc);
            _m.compose(_pos, _quat, _scale);
            vadTetas.setMatrixAt(cVadTeta++, _m);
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
          _col.setRGB(0.19 * tintShift, 0.49 * tintShift, 0.2 * tintShift);
          appleCrowns.setColorAt(cApple, _col);

          for (let f = 0; f < 4 && cAppleF < maxApple * 4; f++) {
            const fa = yaw + (f / 4) * Math.PI * 2;
            const fr = (1.85 + hash2D(ix, iz, 50 + f) * 0.9) * sc;
            const fy = (3.4 + hash2D(ix, iz, 60 + f) * 1.8) * sc;
            _pos.set(wx + Math.cos(fa) * fr, wy + fy, wz + Math.sin(fa) * fr);
            _scale.setScalar(1.18 * sc);
            _m.compose(_pos, _quat, _scale);
            appleFruits.setMatrixAt(cAppleF++, _m);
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
          _col.setRGB(0.11 * tintShift, 0.44 * tintShift, 0.18 * tintShift);
          mangoCrowns.setColorAt(cMango, _col);

          for (let f = 0; f < 4 && cMangoF < maxMango * 4; f++) {
            const fa = yaw + (f / 4) * Math.PI * 2 + 0.2;
            const fr = (2.15 + hash2D(ix, iz, 70 + f) * 1.05) * sc;
            const fy = (3.5 + hash2D(ix, iz, 80 + f) * 1.9) * sc;
            _pos.set(wx + Math.cos(fa) * fr, wy + fy, wz + Math.sin(fa) * fr);
            _scale.set(0.95 * sc, 1.38 * sc, 0.95 * sc);
            _m.compose(_pos, _quat, _scale);
            mangoFruits.setMatrixAt(cMangoF++, _m);
          }
          cMango++;
        } else if (species === 'BANANA' && cBanana < maxBanana) {
          _euler.set(0, yaw, 0);
          _quat.setFromEuler(_euler);
          _pos.set(wx, wy - 0.08, wz);
          _scale.set(sc, sc, sc);
          _m.compose(_pos, _quat, _scale);
          bananaStems.setMatrixAt(cBanana, _m);

          // 5 fanned arching broad banana fronds
          for (let l = 0; l < 5 && cBananaL < maxBanana * 5; l++) {
            const la = yaw + (l / 5) * Math.PI * 2 + hash2D(ix, iz, 90 + l) * 0.25;
            _euler.set(0.92 + hash2D(ix, iz, 100 + l) * 0.26, la, 0);
            _quat.setFromEuler(_euler);
            _pos.set(wx, wy + 2.85 * sc, wz);
            _scale.set(sc, sc, sc);
            _m.compose(_pos, _quat, _scale);
            bananaLeaves.setMatrixAt(cBananaL++, _m);
          }

          // Hanging golden-yellow Kela bunch
          const ba = yaw + 0.6;
          _euler.set(0.18, ba, 0);
          _quat.setFromEuler(_euler);
          _pos.set(
            wx + Math.sin(ba) * 0.42 * sc,
            wy + 2.25 * sc,
            wz + Math.cos(ba) * 0.42 * sc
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
          _col.setRGB(0.3 * tintShift, 0.56 * tintShift, 0.22 * tintShift);
          guavaCrowns.setColorAt(cGuava, _col);

          for (let f = 0; f < 4 && cGuavaF < maxGuava * 4; f++) {
            const fa = yaw + (f / 4) * Math.PI * 2 + 0.4;
            const fr = (1.6 + hash2D(ix, iz, 110 + f) * 0.8) * sc;
            const fy = (2.9 + hash2D(ix, iz, 120 + f) * 1.45) * sc;
            _pos.set(wx + Math.cos(fa) * fr, wy + fy, wz + Math.sin(fa) * fr);
            _scale.setScalar(1.08 * sc);
            _m.compose(_pos, _quat, _scale);
            guavaFruits.setMatrixAt(cGuavaF++, _m);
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
