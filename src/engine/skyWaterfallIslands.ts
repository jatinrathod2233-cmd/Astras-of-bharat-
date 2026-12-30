import * as THREE from 'three';
import {
  groundHeightAt,
  RIVER_SURFACE_Y,
  WATERFALL_SKY_ISLANDS,
  WaterfallSkyIslandSpec,
} from './worldData';
import type { ProceduralTextures } from './textures';
import {
  attachDynamicWindShader,
  buildRealisticBroadleafTreeGeos,
  getBotanicalFoliageTextures,
} from './proceduralTreesPbr';

export interface SkyWaterfallIslandsSystem {
  group: THREE.Group;
  islandCount: number;
  getIslandCurrentY: (index: number) => number;
  update: (elapsed: number, playerX: number, playerZ: number) => void;
}

export function getWaterfallSkyIslandBobY(
  spec: WaterfallSkyIslandSpec,
  elapsed: number
): number {
  return spec.y + Math.sin(elapsed * 0.55 + spec.seed * 0.61) * 1.15;
}

interface IslandAnimEntry {
  islandGroup: THREE.Group;
  baseY: number;
  phase: number;
  splashRings: THREE.Mesh[];
  mistPuffs: THREE.Mesh[];
  worldX: number;
  worldZ: number;
}

function makeRng(seed: number): () => number {
  let s = Math.max(1, seed | 0);
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function createSculptedRockCone(
  radius: number,
  height: number,
  radialSeg: number,
  seed: number
): THREE.BufferGeometry {
  const geo = new THREE.ConeGeometry(radius, height, radialSeg, 4);
  geo.rotateX(Math.PI);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const ang = Math.atan2(z, x);
    const rWarp =
      1.0 +
      Math.sin(ang * 3 + seed) * 0.14 +
      Math.cos(y * 0.16 + ang * 2 - seed) * 0.12;
    pos.setXYZ(i, x * rWarp, y, z * rWarp);
  }
  geo.computeVertexNormals();
  return geo;
}

function buildOneWaterfallIsland(
  spec: WaterfallSkyIslandSpec,
  cliffMat: THREE.MeshStandardMaterial,
  mossMat: THREE.MeshStandardMaterial,
  stoneMat: THREE.MeshStandardMaterial,
  goldMat: THREE.MeshStandardMaterial,
  barkMat: THREE.MeshStandardMaterial,
  leafMat: THREE.MeshStandardMaterial,
  waterPoolMat: THREE.MeshStandardMaterial,
  wfMat: THREE.ShaderMaterial,
  splashMat: THREE.MeshBasicMaterial,
  mistMat: THREE.MeshBasicMaterial,
  splashGeo: THREE.BufferGeometry,
  mistGeo: THREE.BufferGeometry,
  skyTreeTrunkGeo: THREE.BufferGeometry,
  skyTreeCrownGeo: THREE.BufferGeometry,
  isMobile: boolean
): IslandAnimEntry {
  const rng = makeRng(spec.seed * 31 + 7);
  const s = spec.scale;
  const g = new THREE.Group();
  g.name = spec.id;
  g.position.set(spec.x, spec.y, spec.z);

  // Main tapering floating granite rock underside + clustered hanging spires
  const mainCone = new THREE.Mesh(
    createSculptedRockCone(15.5 * s, 26 * s, isMobile ? 7 : 10, spec.seed),
    cliffMat
  );
  mainCone.position.y = -13 * s;
  g.add(mainCone);

  const subSpireOffsets = [
    [8.2, -9.5, -3.8, 6.8, 17.0],
    [-7.6, -8.5, 4.4, 5.8, 14.5],
    [1.8, -11.5, 6.8, 4.8, 13.0],
  ];
  for (let i = 0; i < subSpireOffsets.length; i++) {
    const [ox, oy, oz, r, h] = subSpireOffsets[i];
    const sp = new THREE.Mesh(
      createSculptedRockCone(r * s, h * s, 6, spec.seed + i * 13),
      cliffMat
    );
    sp.position.set(ox * s, oy * s, oz * s);
    g.add(sp);
  }

  // Lush verdant meadow crown disc
  const meadowDisc = new THREE.Mesh(
    new THREE.CylinderGeometry(16.2 * s, 14.4 * s, 2.8 * s, isMobile ? 9 : 14),
    mossMat
  );
  meadowDisc.position.y = 0.2 * s;
  meadowDisc.receiveShadow = true;
  g.add(meadowDisc);

  // Elevated sky spring pool basin feeding the cascading waterfalls
  const pool = new THREE.Mesh(
    new THREE.CylinderGeometry(5.6 * s, 5.2 * s, 0.55 * s, 12),
    waterPoolMat
  );
  pool.position.set(0, 1.52 * s, 1.8 * s);
  g.add(pool);

  // Small gilded sky pavilion shrine anchoring the floating sanctuary silhouette
  const shrineBase = new THREE.Mesh(
    new THREE.CylinderGeometry(3.8 * s, 4.4 * s, 1.4 * s, 8),
    stoneMat
  );
  shrineBase.position.set(0, 2.2 * s, -4.6 * s);
  g.add(shrineBase);

  const shrineCore = new THREE.Mesh(
    new THREE.CylinderGeometry(2.3 * s, 2.6 * s, 4.2 * s, 8),
    stoneMat
  );
  shrineCore.position.set(0, 4.8 * s, -4.6 * s);
  g.add(shrineCore);

  const shikhara = new THREE.Mesh(
    new THREE.ConeGeometry(3.1 * s, 6.2 * s, 8),
    goldMat
  );
  shikhara.position.set(0, 9.8 * s, -4.6 * s);
  g.add(shikhara);

  // Realistic 3D PBR branching emerald trees on the floating island crown
  const treeCount = isMobile ? 3 : 5;
  for (let t = 0; t < treeCount; t++) {
    const tAng = (t / treeCount) * Math.PI * 1.4 + Math.PI * 0.8 + (rng() - 0.5) * 0.35;
    const tRad = (8.8 + rng() * 3.8) * s;
    const tx = Math.cos(tAng) * tRad;
    const tz = Math.sin(tAng) * tRad;
    const tScale = (0.78 + rng() * 0.42) * s;
    const tYaw = rng() * Math.PI * 2;

    const trunk = new THREE.Mesh(skyTreeTrunkGeo, barkMat);
    trunk.position.set(tx, 1.5 * s, tz);
    trunk.rotation.y = tYaw;
    trunk.scale.setScalar(tScale);
    g.add(trunk);

    const crown = new THREE.Mesh(skyTreeCrownGeo, leafMat);
    crown.position.set(tx, 1.5 * s, tz);
    crown.rotation.y = tYaw;
    crown.scale.setScalar(tScale);
    g.add(crown);
  }

  // Carved stone cliff spout rims & full-height cascading waterfalls reaching ground/river below
  const splashRings: THREE.Mesh[] = [];
  const mistPuffs: THREE.Mesh[] = [];
  const spoutAngles =
    spec.fallCount === 2 ? [Math.PI * 0.42, Math.PI * 0.62] : [Math.PI * 0.5];

  for (let f = 0; f < spoutAngles.length; f++) {
    const ang = spoutAngles[f];
    const spoutDist = 14.4 * s;
    const sx = Math.cos(ang) * spoutDist;
    const sz = Math.sin(ang) * spoutDist;
    const worldSpoutX = spec.x + sx;
    const worldSpoutZ = spec.z + sz;
    const hitY = Math.max(RIVER_SURFACE_Y + 0.15, groundHeightAt(worldSpoutX, worldSpoutZ));
    const dropHeight = Math.max(24, spec.y + 1.45 * s - hitY);

    // Carved sandstone waterfall spout channel lip
    const spoutLip = new THREE.Mesh(
      new THREE.BoxGeometry(4.4 * s, 1.2 * s, 3.8 * s),
      stoneMat
    );
    spoutLip.position.set(sx * 0.94, 1.2 * s, sz * 0.94);
    spoutLip.rotation.y = -ang + Math.PI * 0.5;
    g.add(spoutLip);

    // Volumetric twin crossed cascading waterfall curtain plunging cleanly to hitY
    const wfW = (f === 0 ? 4.4 : 3.4) * s;
    const fallGeo = new THREE.PlaneGeometry(wfW, dropHeight, 1, 6);
    const fallA = new THREE.Mesh(fallGeo, wfMat);
    fallA.position.set(sx, 1.45 * s - dropHeight * 0.5, sz);
    fallA.rotation.y = -ang + Math.PI * 0.5;
    g.add(fallA);

    const fallB = new THREE.Mesh(fallGeo, wfMat);
    fallB.position.set(sx, 1.45 * s - dropHeight * 0.5, sz);
    fallB.rotation.y = -ang;
    g.add(fallB);

    // Expanding white foam splash ring where the sky waterfall crashes onto terrain/water
    const localHitY = hitY - spec.y + 0.25;
    const ring = new THREE.Mesh(splashGeo, splashMat);
    ring.scale.setScalar(2.8 * s);
    ring.position.set(sx, localHitY, sz);
    g.add(ring);
    splashRings.push(ring);

    // Rising billowing spray mist puff
    const mist = new THREE.Mesh(mistGeo, mistMat);
    mist.scale.set(4.2 * s, 2.2 * s, 4.2 * s);
    mist.position.set(sx, localHitY + 1.8 * s, sz);
    g.add(mist);
    mistPuffs.push(mist);
  }

  return {
    islandGroup: g,
    baseY: spec.y,
    phase: spec.seed * 0.61,
    splashRings,
    mistPuffs,
    worldX: spec.x,
    worldZ: spec.z,
  };
}

/**
 * Builds 11 floating sky sanctuary islands distributed across the realm,
 * each pouring tall shimmering waterfalls down onto the valley below with
 * animated splash rings and rising mist plumes.
 */
export function buildSkyWaterfallIslandsSystem(
  textures: ProceduralTextures,
  isMobile: boolean
): SkyWaterfallIslandsSystem {
  const group = new THREE.Group();
  group.name = 'SkyWaterfallIslands11';

  const cliffMat = new THREE.MeshStandardMaterial({
    map: textures.rockCliff,
    normalMap: textures.rockCliffNormal,
    color: 0x767c74,
    roughness: 0.88,
  });
  const mossMat = new THREE.MeshStandardMaterial({
    map: textures.grassEarth,
    normalMap: textures.grassNormal,
    color: 0x4b8f42,
    roughness: 0.82,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.sandstone,
    normalMap: textures.sandstoneNormal,
    color: 0xe6c894,
    roughness: 0.78,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    map: textures.armorMetal,
    color: 0xf4c54e,
    roughness: 0.28,
    metalness: 0.82,
  });
  const bot = getBotanicalFoliageTextures();
  const skyTree = buildRealisticBroadleafTreeGeos({
    height: 6.2,
    baseRadius: 0.42,
    crownSpread: 2.75,
    branchCount: 5,
    rootButtresses: 3,
    seed: 919,
    cardScale: 2.6,
    cardsPerBranch: isMobile ? 2 : 3,
    rootSink: 0.4,
  });
  const barkMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      map: textures.bark,
      normalMap: textures.barkNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: textures.barkRoughness,
      color: 0x7d6247,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.4,
    }),
    { mode: 'TRUNK', baseY: 0, heightSpan: 6.2, swayAmp: 0.14, speed: 1.4 }
  );
  const leafMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      map: bot.broadleafMap,
      normalMap: bot.broadleafNormal,
      normalScale: new THREE.Vector2(0.85, 0.85),
      roughnessMap: bot.roughnessMap,
      color: 0xd8f3c6,
      roughness: 0.78,
      metalness: 0.0,
      envMapIntensity: 0.48,
      alphaTest: 0.45,
      side: THREE.DoubleSide,
    }),
    { mode: 'CANOPY', baseY: 1.5, heightSpan: 6.2, swayAmp: 0.28, flutterAmp: 0.085, speed: 1.55 }
  );
  const waterPoolMat = new THREE.MeshStandardMaterial({
    color: 0x38b6d9,
    emissive: 0x0d5c75,
    emissiveIntensity: 0.35,
    roughness: 0.14,
    metalness: 0.15,
  });

  const wfUniforms = {
    uTime: { value: 0 },
    tFoam: { value: textures.waterfallFoam },
  };
  const wfMat = new THREE.ShaderMaterial({
    uniforms: wfUniforms,
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform sampler2D tFoam;
      varying vec2 vUv;
      void main() {
        float s1 = texture2D(tFoam, vec2(vUv.x * 2.0, vUv.y * 5.2 + uTime * 1.65)).r;
        float s2 = texture2D(tFoam, vec2(vUv.x * 3.1 + 0.37, vUv.y * 3.4 + uTime * 1.15)).r;
        float streak = mix(s1, s2, 0.45);
        float edge = smoothstep(0.0, 0.18, vUv.x) * (1.0 - smoothstep(0.82, 1.0, vUv.x));
        float topCrest = smoothstep(0.84, 1.0, vUv.y) * 0.35;
        float botMist = smoothstep(0.0, 0.16, vUv.y);
        vec3 col = mix(vec3(0.32, 0.78, 0.96), vec3(0.95, 0.99, 1.0), clamp(streak * 0.9 + topCrest, 0.0, 1.0));
        float alpha = edge * botMist * (0.48 + 0.44 * streak + topCrest * 0.4);
        gl_FragColor = vec4(col, alpha);
      }
    `,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const splashGeo = new THREE.RingGeometry(0.65, 1.35, 18);
  splashGeo.rotateX(-Math.PI * 0.5);
  const splashMat = new THREE.MeshBasicMaterial({
    color: 0xe8f9ff,
    transparent: true,
    opacity: 0.52,
    depthWrite: false,
    side: THREE.DoubleSide,
  });

  const mistGeo = new THREE.SphereGeometry(1, 8, 6);
  const mistMat = new THREE.MeshBasicMaterial({
    color: 0xe6f6ff,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });

  const entries: IslandAnimEntry[] = [];
  for (let i = 0; i < WATERFALL_SKY_ISLANDS.length; i++) {
    const entry = buildOneWaterfallIsland(
      WATERFALL_SKY_ISLANDS[i],
      cliffMat,
      mossMat,
      stoneMat,
      goldMat,
      barkMat,
      leafMat,
      waterPoolMat,
      wfMat,
      splashMat,
      mistMat,
      splashGeo,
      mistGeo,
      skyTree.trunkGeo,
      skyTree.crownGeo,
      isMobile
    );
    group.add(entry.islandGroup);
    entries.push(entry);
  }

  return {
    group,
    islandCount: entries.length,
    getIslandCurrentY(index: number) {
      const e = entries[index];
      return e ? e.islandGroup.position.y : 0;
    },
    update(elapsed, playerX, playerZ) {
      wfUniforms.uTime.value = elapsed;
      for (let i = 0; i < entries.length; i++) {
        const e = entries[i];
        // Gentle majestic vertical floating bob synced with collision height queries
        const bob = Math.sin(elapsed * 0.55 + e.phase) * 1.15;
        e.islandGroup.position.y = e.baseY + bob;

        const dx = playerX - e.worldX;
        const dz = playerZ - e.worldZ;
        if (dx * dx + dz * dz > 1600000) continue; // > 1.26 km skip minor pulse math

        for (let r = 0; r < e.splashRings.length; r++) {
          const pulse = (elapsed * 0.72 + e.phase + r * 0.5) % 1;
          e.splashRings[r].scale.setScalar(2.0 + pulse * 3.8);
          e.mistPuffs[r].position.y += 0; // base anchored on group; gently breathe size
          const mp = 0.85 + Math.sin(elapsed * 1.6 + e.phase + r) * 0.2;
          e.mistPuffs[r].scale.set(4.1 * mp, 2.1 * mp, 4.1 * mp);
        }
      }
    },
  };
}
