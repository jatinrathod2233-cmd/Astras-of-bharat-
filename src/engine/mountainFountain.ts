import * as THREE from 'three';
import {
  groundHeightAt,
  RIVER_SURFACE_Y,
  riverCenterX,
  riverHalfWidth,
} from './worldData';
import type { ProceduralTextures } from './textures';

export interface MountainFountainSystem {
  group: THREE.Group;
  x: number;
  z: number;
  update: (elapsed: number) => void;
}

/**
 * Builds the monumental Sacred Himalayan Mountain Fountain (Sarayu Udgam) at the
 * northern headwaters of the Sarayu River (z = -212):
 * - Tiered granite & moss amphitheatre cliff rising cleanly out of the mountains
 * - Carved stone archway & lotus spring spout perched high at y = 26m
 * - Parabolic high fountain jets pouring into a sunlit turquoise mid-terrace catch basin
 * - Wide twin-curtain roaring waterfall cascading into the rounded Sarayu plunge pool
 * - Animated expanding splash foam rings & rising translucent mist plumes
 */
export function buildMountainFountain(
  textures: ProceduralTextures,
  waterMat: THREE.Material,
  waterfallMat: THREE.Material
): MountainFountainSystem {
  const sourceZ = -212;
  const sourceX = riverCenterX(sourceZ);
  const poolRadius = riverHalfWidth(sourceZ) + 2.5;
  const poolY = RIVER_SURFACE_Y;
  const terrainBaseY = Math.min(poolY - 0.5, groundHeightAt(sourceX, sourceZ));

  const group = new THREE.Group();
  group.name = 'SarayuMountainFountain';
  group.position.set(sourceX, 0, sourceZ);

  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockCliff,
    color: 0x6f7378,
    roughness: 0.9,
    flatShading: true,
  });
  const mossRockMat = new THREE.MeshStandardMaterial({
    map: textures.rockCliff,
    color: 0x4f6d4a,
    roughness: 0.92,
    flatShading: true,
  });
  const carvedStoneMat = new THREE.MeshStandardMaterial({
    map: textures.sandstone,
    normalMap: textures.sandstoneNormal,
    color: 0xdfbe84,
    roughness: 0.72,
  });
  const foamMat = new THREE.MeshStandardMaterial({
    map: textures.waterfallFoam,
    color: 0xeaf8ff,
    transparent: true,
    opacity: 0.78,
    roughness: 0.35,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xdff6ff,
    transparent: true,
    opacity: 0.16,
    depthWrite: false,
  });

  // 1. Sculpted Himalayan Granite Cliff Amphitheatre behind the plunge pool
  const cliffLayers: Array<[number, number, number, number, number, number, boolean]> = [
    // [x, y, z, sx, sy, sz, mossy]
    [0, 18, -22, 26, 26, 15, false],
    [-19, 13, -15, 13, 18, 12, true],
    [19, 13, -15, 13, 18, 12, true],
    [-26, 6.5, -3, 10, 11, 10, true],
    [26, 6.5, -3, 10, 11, 10, true],
    [0, 31, -28, 22, 16, 14, false],
    [-13, 27, -25, 11, 14, 10, false],
    [13, 27, -25, 11, 14, 10, false],
    // Mid-terrace catch-basin ledge shelf tucked cleanly beneath the turquoise basin
    [0, 7.2, -10.8, 15.2, 4.6, 6.8, true],
    [-11, 5.8, -8.5, 6.5, 5.2, 6.5, false],
    [11, 5.8, -8.5, 6.5, 5.2, 6.5, false],
    // Flanking boulders framing the rounded plunge pool
    [-18, terrainBaseY + 2.2, 6, 5.5, 3.8, 5.2, true],
    [18, terrainBaseY + 2.2, 6, 5.5, 3.8, 5.2, true],
    [-14, terrainBaseY + 1.4, 13, 4.2, 2.8, 4.0, false],
    [14, terrainBaseY + 1.4, 13, 4.2, 2.8, 4.0, false],
  ];
  for (const [cx, cy, cz, sx, sy, sz, mossy] of cliffLayers) {
    const boulder = new THREE.Mesh(
      new THREE.DodecahedronGeometry(1, 1),
      mossy ? mossRockMat : rockMat
    );
    boulder.scale.set(sx, sy, sz);
    boulder.position.set(cx, cy, cz);
    boulder.castShadow = true;
    boulder.receiveShadow = true;
    group.add(boulder);
  }

  // 2. Elevated Carved Stone Sacred Mountain Fountain Arch & Lotus Spout (y = 26m)
  const archBaseY = 23.0;
  const archZ = -15.2;
  [-5.2, 5.2].forEach((px) => {
    const pillar = new THREE.Mesh(
      new THREE.CylinderGeometry(1.05, 1.35, 9.5, 10),
      carvedStoneMat
    );
    pillar.position.set(px, archBaseY + 4.75, archZ);
    pillar.castShadow = true;
    group.add(pillar);
  });
  const lintel = new THREE.Mesh(new THREE.BoxGeometry(14.0, 2.2, 3.4), carvedStoneMat);
  lintel.position.set(0, archBaseY + 9.4, archZ);
  lintel.castShadow = true;
  group.add(lintel);

  const archCrown = new THREE.Mesh(
    new THREE.ConeGeometry(4.2, 4.4, 8),
    carvedStoneMat
  );
  archCrown.position.set(0, archBaseY + 12.6, archZ);
  group.add(archCrown);

  // Carved stone spout projecting forward to launch the primary fountain arc
  const spout = new THREE.Mesh(
    new THREE.CylinderGeometry(1.4, 2.1, 6.2, 10),
    carvedStoneMat
  );
  spout.rotation.x = Math.PI * 0.44;
  spout.position.set(0, 25.0, -12.6);
  group.add(spout);

  // 3. Elevated Mid-Terrace Turquoise Catch Basin (y = 12.9m — cleanly above supporting rock ledge)
  const midBasinY = 12.9;
  const midBasin = new THREE.Mesh(
    new THREE.CylinderGeometry(10.8, 10.2, 0.9, 20),
    waterMat
  );
  midBasin.position.set(0, midBasinY, -8.4);
  group.add(midBasin);

  // Rounded Sarayu Headwater Plunge Pool seamlessly matching river water level
  const sourcePool = new THREE.Mesh(
    new THREE.CircleGeometry(poolRadius, 32),
    waterMat
  );
  sourcePool.rotation.x = -Math.PI / 2;
  sourcePool.position.set(0, poolY + 0.015, 2.5);
  group.add(sourcePool);

  // Helper to build smoothly curved parabolic waterfall / fountain jet sheets
  const buildJetSheet = (
    width: number,
    yTop: number,
    yBot: number,
    zTop: number,
    zArcOut: number
  ) => {
    const h = yTop - yBot;
    const geo = new THREE.PlaneGeometry(width, h, 8, 14);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const x = pos.getX(i);
      const y = pos.getY(i); // -h/2..+h/2
      const vTopToBot = 1 - (y + h * 0.5) / h; // 0 at top -> 1 at bottom
      // Realistic parabolic gravity drop curve protruding forward from cliff
      const zOut = Math.sin(vTopToBot * Math.PI * 0.5) * zArcOut;
      const ripple = Math.sin(x * 0.8 + vTopToBot * 6.0) * 0.16;
      pos.setZ(i, zOut + ripple);
    }
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, waterfallMat);
    mesh.position.set(0, yBot + h * 0.5, zTop);
    group.add(mesh);
    return mesh;
  };

  // Primary High Sacred Fountain Jet from Carved Stone Spout -> Mid-Terrace Catch Basin
  buildJetSheet(3.6, 25.4, midBasinY - 0.2, -10.2, 4.2);
  // Twin flanking mountain spring vents pouring into the mid-terrace basin
  const leftJet = buildJetSheet(2.2, 21.8, midBasinY - 0.2, -12.6, 3.8);
  leftJet.position.x = -7.8;
  const rightJet = buildJetSheet(2.2, 21.8, midBasinY - 0.2, -12.6, 3.8);
  rightJet.position.x = 7.8;

  // Grand Main Twin-Curtain Roaring Waterfall plunging clearly in front of Mid-Terrace -> Sarayu Plunge Pool
  buildJetSheet(13.8, midBasinY + 0.15, poolY - 0.3, -2.8, 5.2);
  const sideFallL = buildJetSheet(5.4, midBasinY - 0.5, poolY - 0.3, -2.0, 4.4);
  sideFallL.position.x = -9.4;
  sideFallL.rotation.y = 0.22;
  const sideFallR = buildJetSheet(5.4, midBasinY - 0.5, poolY - 0.3, -2.0, 4.4);
  sideFallR.position.x = 9.4;
  sideFallR.rotation.y = -0.22;

  // 4. Animated Expanding Splash Foam Rings in Mid-Basin & Main Plunge Pool
  const splashRings: Array<{ mesh: THREE.Mesh; baseScale: number; phase: number; speed: number }> = [];
  const addSplashRing = (x: number, y: number, z: number, innerR: number, outerR: number, speed: number, phase: number) => {
    const geo = new THREE.RingGeometry(innerR, outerR, 28);
    geo.rotateX(-Math.PI / 2);
    const mesh = new THREE.Mesh(geo, foamMat);
    mesh.position.set(x, y, z);
    group.add(mesh);
    splashRings.push({ mesh, baseScale: 1.0, phase, speed });
  };
  addSplashRing(0, midBasinY + 0.55, -6.4, 1.4, 3.8, 0.85, 0);
  addSplashRing(0, midBasinY + 0.55, -6.4, 1.0, 3.2, 0.85, 0.5);
  addSplashRing(0, poolY + 0.12, 0.6, 3.2, 7.6, 0.65, 0);
  addSplashRing(0, poolY + 0.12, 0.6, 2.2, 6.2, 0.65, 0.5);
  addSplashRing(-9.4, poolY + 0.12, 0.8, 1.2, 3.4, 0.72, 0.2);
  addSplashRing(9.4, poolY + 0.12, 0.8, 1.2, 3.4, 0.72, 0.7);

  // 5. Soft Rising Spray Mist Plumes hovering over the Plunge Pool
  const mistPuffs: Array<{ mesh: THREE.Mesh; baseX: number; baseY: number; baseZ: number; phase: number }> = [];
  for (let i = 0; i < 10; i++) {
    const puff = new THREE.Mesh(new THREE.SphereGeometry(2.8 + (i % 3) * 0.9, 8, 6), mistMat);
    const bx = ((i - 4.5) / 4.5) * 11.5;
    const by = poolY + 1.4 + (i % 3) * 1.1;
    const bz = 1.0 + (i % 2) * 2.8;
    puff.position.set(bx, by, bz);
    group.add(puff);
    mistPuffs.push({ mesh: puff, baseX: bx, baseY: by, baseZ: bz, phase: i * 0.63 });
  }

  return {
    group,
    x: sourceX,
    z: sourceZ,
    update(elapsed: number) {
      for (let i = 0; i < splashRings.length; i++) {
        const sr = splashRings[i];
        const t = (elapsed * sr.speed + sr.phase) % 1;
        const sc = sr.baseScale * (0.72 + t * 0.62);
        sr.mesh.scale.set(sc, 1, sc);
      }
      for (let i = 0; i < mistPuffs.length; i++) {
        const mp = mistPuffs[i];
        const t = (elapsed * 0.35 + mp.phase) % 1;
        mp.mesh.position.set(
          mp.baseX + Math.sin(elapsed * 0.45 + mp.phase) * 1.6,
          mp.baseY + t * 4.2,
          mp.baseZ + t * 3.8
        );
        const sc = 0.85 + Math.sin(t * Math.PI) * 0.55;
        mp.mesh.scale.set(sc, sc * 0.72, sc);
      }
    },
  };
}
