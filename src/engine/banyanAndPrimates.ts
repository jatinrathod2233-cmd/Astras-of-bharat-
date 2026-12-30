import * as THREE from 'three';
import {
  BANYAN_CHABUTRA_HEIGHT,
  BANYAN_CHABUTRA_INTERVAL,
  BANYAN_CHABUTRA_RADIUS_MULT,
  BANYAN_CHABUTRA_RAMP_WIDTH,
  CircleCollider,
  getBanyanChabutraTopAt,
  GIANT_BANYAN_TREES,
  GiantBanyanSpec,
  groundHeightAt,
} from './worldData';
import type { ProceduralTextures } from './textures';
import { attachDynamicWindShader } from './proceduralTreesPbr';

function sampleBanyanGroundY(x: number, z: number): number {
  const g = groundHeightAt(x, z);
  const chab = getBanyanChabutraTopAt(x, z);
  return chab !== null && chab > g ? chab : g;
}

interface SwayTendril {
  mesh: THREE.Mesh;
  baseRotZ: number;
  baseRotX: number;
  phase: number;
  worldX: number;
  worldZ: number;
}

interface DiyaFlame {
  mesh: THREE.Mesh;
  baseScaleY: number;
  phase: number;
  worldX: number;
  worldZ: number;
}

interface PrimateEntity {
  kind: 'MONKEY' | 'CHIMP';
  root: THREE.Group;
  body: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  tail?: THREE.Group;
  homeX: number;
  homeZ: number;
  homeColliders: CircleCollider[];
  x: number;
  z: number;
  y: number;
  yaw: number;
  targetX: number;
  targetZ: number;
  orbitAngle: number;
  orbitRadius: number;
  phase: number;
  state: 'FORAGE' | 'IDLE' | 'PLAY_HOP';
  stateTimer: number;
  baseSpeed: number;
  scale: number;
}

export interface BanyanAndPrimatesSystem {
  group: THREE.Group;
  circleColliders: CircleCollider[];
  treeCount: number;
  monkeyCount: number;
  chimpCount: number;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number
  ) => void;
}

function makeRng(seed: number): () => number {
  let s = Math.max(1, seed | 0);
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

/**
 * Generates a reusable smooth, organically billowy foliage lobe geometry
 * so Banyan crowns read as lush layered leaf masses rather than faceted blobs.
 */
function createOrganicCanopyGeo(seed: number, detail = 2): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, detail);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const p = seed * 1.731;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const wave =
      1.0 +
      Math.sin(x * 3.1 + p) * Math.cos(z * 2.7 - p * 0.6) * 0.13 +
      Math.sin(y * 3.8 + x * 1.9 + p * 0.4) * 0.08 +
      Math.cos(z * 4.2 - y * 2.1 + p) * 0.06;
    // Gently flatten underside for classic wide umbrella Vat Vriksha silhouette
    const yMod = y < 0 ? y * 0.72 : y * 1.04;
    pos.setXYZ(i, x * wave, yMod * wave, z * wave);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a sculpted, deeply fluted Banyan main trunk geometry with dual-harmonic ridges and flared base.
 */
function createFlutedTrunkGeo(
  rTop: number,
  rBot: number,
  height: number,
  seed: number
): THREE.BufferGeometry {
  const geo = new THREE.CylinderGeometry(rTop, rBot, height, 24, 5);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const t = (y + height * 0.5) / height; // 0 bottom .. 1 top
    const ang = Math.atan2(z, x);
    const flute =
      1.0 +
      Math.sin(ang * 7 + seed * 0.37) * (0.145 * (1 - t * 0.42)) +
      Math.cos(ang * 14 - seed * 0.51) * (0.045 * (1 - t * 0.3));
    const flare = 1.0 + Math.pow(Math.max(0, 1 - t * 2.15), 2.0) * 0.28;
    const twist = 0.1 * Math.sin(t * Math.PI * 1.7 + seed);
    const rScale = flute * flare;
    const nx = x * rScale * Math.cos(twist) - z * rScale * Math.sin(twist);
    const nz = x * rScale * Math.sin(twist) + z * rScale * Math.cos(twist);
    pos.setXYZ(i, nx, y, nz);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Generates a smooth organic mossy boulder geometry for grove perimeter grounding.
 */
function createMossBoulderGeo(seed: number): THREE.BufferGeometry {
  const geo = new THREE.IcosahedronGeometry(1, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    const n =
      1.0 +
      Math.sin(x * 2.7 + seed) * 0.18 +
      Math.cos(z * 2.3 - seed * 0.8) * 0.16 +
      Math.sin(y * 3.1 + x * 1.5) * 0.1;
    pos.setXYZ(i, x * n * 1.22, (y < 0 ? y * 0.58 : y * 0.82) * n, z * n * 1.05);
  }
  geo.computeVertexNormals();
  return geo;
}

/**
 * Builds a lush low forest fern rosette cluster using arched tapered frond blades.
 */
function createFernCluster(
  fernMat: THREE.MeshStandardMaterial,
  bladeGeo: THREE.BufferGeometry,
  scale: number,
  seed: number
): THREE.Group {
  const fg = new THREE.Group();
  const count = 6;
  for (let i = 0; i < count; i++) {
    const ang = (i / count) * Math.PI * 2 + seed * 0.4;
    const blade = new THREE.Mesh(bladeGeo, fernMat);
    const bScale = scale * (0.85 + ((i * 37) % 10) * 0.032);
    blade.scale.set(0.28 * bScale, 1.05 * bScale, 0.05 * bScale);
    blade.position.set(Math.cos(ang) * 0.34 * bScale, 0.22 * bScale, Math.sin(ang) * 0.34 * bScale);
    blade.rotation.y = -ang + Math.PI * 0.5;
    blade.rotation.x = 0.78;
    fg.add(blade);
  }
  return fg;
}

/**
 * Builds one monumental sacred Banyan tree (Vat Vriksha) with flush level ground skirt,
 * exact-height walkable carved sandstone chabutra (matching getBanyanChabutraTopAt),
 * fluted trunk, sinuous exposed surface roots, forked primary & secondary boughs,
 * cathedral underside foliage layers, grounded thick aerial prop roots with full
 * circle collision, live swaying tendrils, sacred diyas/marigolds/mauli prayer ribbon,
 * fig clusters, mossy boulders, and forest fern tufts.
 */
function buildGiantBanyanTree(
  spec: GiantBanyanSpec,
  treeIndex: number,
  barkMat: THREE.MeshStandardMaterial,
  rootMat: THREE.MeshStandardMaterial,
  canopyDarkMat: THREE.MeshStandardMaterial,
  canopyMidMat: THREE.MeshStandardMaterial,
  canopyLightMat: THREE.MeshStandardMaterial,
  mossPadMat: THREE.MeshStandardMaterial,
  figMat: THREE.MeshStandardMaterial,
  stoneMat: THREE.MeshStandardMaterial,
  goldTrimMat: THREE.MeshStandardMaterial,
  ribbonMat: THREE.MeshStandardMaterial,
  petalMat: THREE.MeshStandardMaterial,
  brassMat: THREE.MeshStandardMaterial,
  flameMat: THREE.MeshBasicMaterial,
  rockMat: THREE.MeshStandardMaterial,
  fernMat: THREE.MeshStandardMaterial,
  canopyPool: THREE.BufferGeometry[],
  boulderPool: THREE.BufferGeometry[],
  figGeo: THREE.BufferGeometry,
  tendrilGeo: THREE.BufferGeometry,
  bladeGeo: THREE.BufferGeometry,
  petalGeo: THREE.BufferGeometry,
  swayTendrils: SwayTendril[],
  diyaFlames: DiyaFlame[],
  isMobile: boolean
): { group: THREE.Group; circleColliders: CircleCollider[] } {
  const rng = makeRng(spec.seed);
  const s = spec.scale;
  const g = new THREE.Group();
  const baseY = groundHeightAt(spec.x, spec.z);
  g.position.set(spec.x, baseY, spec.z);
  const treeColliders: CircleCollider[] = [];
  const hasChabutra = treeIndex % BANYAN_CHABUTRA_INTERVAL === 0;
  const plinthR = BANYAN_CHABUTRA_RADIUS_MULT * s;
  const plinthTopY = BANYAN_CHABUTRA_HEIGHT;

  // Paper-thin flush mossy sanctuary carpet tapering gently into the flat meadow (zero sinking!)
  const mossPad = new THREE.Mesh(
    new THREE.CylinderGeometry(11.4 * s, 13.4 * s, 0.08, 28),
    mossPadMat
  );
  mossPad.position.y = -0.025; // Top face sits only +0.015m above terrain so no character ever sinks
  mossPad.receiveShadow = true;
  g.add(mossPad);

  // Carved two-tier walkable sandstone chabutra matching getBanyanChabutraTopAt EXACTLY
  if (hasChabutra) {
    // Beveled sloping outer apron ring connecting meadow flush to the top stone platform
    const rampH = plinthTopY + 0.06;
    const apron = new THREE.Mesh(
      new THREE.CylinderGeometry(
        plinthR,
        plinthR + BANYAN_CHABUTRA_RAMP_WIDTH,
        rampH,
        32
      ),
      stoneMat
    );
    apron.position.y = plinthTopY - rampH * 0.5;
    apron.receiveShadow = true;
    apron.castShadow = true;
    g.add(apron);

    // Ornate carved stone rim molding around the platform edge
    const lip = new THREE.Mesh(
      new THREE.TorusGeometry(plinthR - 0.08, 0.09, 8, 32),
      goldTrimMat
    );
    lip.rotation.x = Math.PI * 0.5;
    lip.position.y = plinthTopY - 0.02;
    lip.receiveShadow = true;
    g.add(lip);

    // Subtle concentric decorative inlay ring on the walkable sandstone floor
    const inlay = new THREE.Mesh(
      new THREE.RingGeometry(plinthR * 0.72, plinthR * 0.76, 32),
      goldTrimMat
    );
    inlay.rotation.x = -Math.PI * 0.5;
    inlay.position.y = plinthTopY + 0.008;
    inlay.receiveShadow = true;
    g.add(inlay);

    // 4 cardinal ceremonial stone entry step-landings
    for (let st = 0; st < 4; st++) {
      const ang = st * Math.PI * 0.5;
      const stepDist = plinthR + BANYAN_CHABUTRA_RAMP_WIDTH * 0.42;
      const step = new THREE.Mesh(
        new THREE.BoxGeometry(2.15, plinthTopY * 0.52, 1.05),
        stoneMat
      );
      step.position.set(
        Math.cos(ang) * stepDist,
        plinthTopY * 0.24,
        Math.sin(ang) * stepDist
      );
      step.rotation.y = -ang + Math.PI * 0.5;
      step.receiveShadow = true;
      g.add(step);
    }

    // 4 sacred brass diyas with warm flickering flames on diagonal rim corners
    for (let d = 0; d < 4; d++) {
      const ang = d * Math.PI * 0.5 + Math.PI * 0.25;
      const dr = plinthR - 0.48;
      const dx = Math.cos(ang) * dr;
      const dz = Math.sin(ang) * dr;
      const bowl = new THREE.Mesh(
        new THREE.CylinderGeometry(0.16, 0.09, 0.1, 10),
        brassMat
      );
      bowl.position.set(dx, plinthTopY + 0.05, dz);
      g.add(bowl);

      const flame = new THREE.Mesh(
        new THREE.ConeGeometry(0.06, 0.22, 6),
        flameMat
      );
      flame.position.set(dx, plinthTopY + 0.19, dz);
      g.add(flame);
      diyaFlames.push({
        mesh: flame,
        baseScaleY: 1,
        phase: spec.seed * 0.3 + d * 1.7,
        worldX: spec.x + dx,
        worldZ: spec.z + dz,
      });
    }

    // Sacred crimson-saffron mauli prayer ribbon tied around the ancient trunk
    const ribbonRing = new THREE.Mesh(
      new THREE.TorusGeometry(2.58 * s, 0.085 * s, 7, 24),
      ribbonMat
    );
    ribbonRing.rotation.x = Math.PI * 0.5 + 0.08;
    ribbonRing.position.y = plinthTopY + 1.65 * s;
    g.add(ribbonRing);

    const ribbonRing2 = new THREE.Mesh(
      new THREE.TorusGeometry(2.52 * s, 0.06 * s, 7, 24),
      goldTrimMat
    );
    ribbonRing2.rotation.x = Math.PI * 0.5 - 0.06;
    ribbonRing2.position.y = plinthTopY + 1.88 * s;
    g.add(ribbonRing2);

    // Scattered marigold offering petals atop the stone chabutra
    for (let pt = 0; pt < 14; pt++) {
      const pAng = rng() * Math.PI * 2;
      const pRad = (3.4 + rng() * 2.4) * s;
      const petal = new THREE.Mesh(petalGeo, petalMat);
      petal.scale.setScalar(0.11 + rng() * 0.07);
      petal.position.set(
        Math.cos(pAng) * pRad,
        plinthTopY + 0.015,
        Math.sin(pAng) * pRad
      );
      g.add(petal);
    }
  }

  // Colossal fluted main trunk with wide flared root collar
  const trunkH = 9.4 * s;
  const trunkRBot = 2.8 * s;
  const trunkRTop = 1.98 * s;
  const trunk = new THREE.Mesh(
    createFlutedTrunkGeo(trunkRTop, trunkRBot, trunkH, spec.seed),
    barkMat
  );
  trunk.position.y = trunkH * 0.5 - 0.45;
  trunk.castShadow = true;
  trunk.receiveShadow = true;
  g.add(trunk);

  // Main trunk circle collider (smooth circular sliding for player, NPCs, arrows & camera)
  treeColliders.push({
    x: spec.x,
    z: spec.z,
    radius: 3.05 * s,
    height: 9.4 * s,
    baseY: baseY - 0.4,
  });

  // 7 deeply fluted buttress root ribs + exposed sinuous surface roots gripping the ground
  for (let i = 0; i < 7; i++) {
    const ang = (i / 7) * Math.PI * 2 + (rng() - 0.5) * 0.24;
    const bxLocal = Math.cos(ang) * 2.55 * s;
    const bzLocal = Math.sin(ang) * 2.55 * s;
    const worldBx = spec.x + bxLocal;
    const worldBz = spec.z + bzLocal;
    const buttressGroundY = sampleBanyanGroundY(worldBx, worldBz);
    const localButtressY = buttressGroundY - baseY;

    const buttress = new THREE.Mesh(
      new THREE.CylinderGeometry(0.42 * s, 1.2 * s, 6.4 * s, 10),
      barkMat
    );
    buttress.position.set(bxLocal, localButtressY + 2.0 * s, bzLocal);
    buttress.rotation.z = Math.cos(ang) * 0.44;
    buttress.rotation.x = -Math.sin(ang) * 0.44;
    buttress.castShadow = false;
    buttress.receiveShadow = true;
    g.add(buttress);

    // Sinuous gnarly surface root snaking outward over ground or gracefully across stone lip
    const srStartY = hasChabutra ? plinthTopY + 0.08 : 0.35;
    const srMidR = hasChabutra ? plinthR * 0.72 : 5.4 * s;
    const srEndR = hasChabutra ? plinthR * 0.96 : 9.4 * s;
    const srWiggle = (i % 2 === 0 ? 1 : -1) * 0.22;
    const sRootCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 2.4 * s, srStartY + 0.42 * s, Math.sin(ang) * 2.4 * s),
      new THREE.Vector3(
        Math.cos(ang + srWiggle * 0.6) * srMidR,
        srStartY + 0.16 * s,
        Math.sin(ang + srWiggle * 0.6) * srMidR
      ),
      new THREE.Vector3(
        Math.cos(ang - srWiggle * 0.4) * srEndR,
        srStartY - 0.14,
        Math.sin(ang - srWiggle * 0.4) * srEndR
      ),
    ]);
    const sRoot = new THREE.Mesh(
      new THREE.TubeGeometry(sRootCurve, 9, 0.22 * s, 6, false),
      rootMat
    );
    sRoot.castShadow = !isMobile;
    sRoot.receiveShadow = true;
    g.add(sRoot);

    // Physical circle collider around each broad outer buttress rib
    treeColliders.push({
      x: worldBx,
      z: worldBz,
      radius: 0.76 * s,
      height: 4.5 * s,
      baseY: buttressGroundY - 0.35,
    });
  }

  const pickCanopyGeo = (idx: number) => canopyPool[idx % canopyPool.length];

  // 7 massive sprawling primary boughs + forked secondary branches + aerial prop roots
  const boughCount = 7;
  for (let i = 0; i < boughCount; i++) {
    const ang = (i / boughCount) * Math.PI * 2 + (rng() - 0.5) * 0.26;
    const reach = (11.6 + rng() * 3.8) * s;
    const startY = (6.3 + rng() * 1.5) * s;
    const midY = startY + (2.7 + rng() * 1.15) * s;
    const endY = startY + (1.3 + rng() * 1.35) * s;

    const curve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(Math.cos(ang) * 0.85 * s, startY, Math.sin(ang) * 0.85 * s),
      new THREE.Vector3(Math.cos(ang) * reach * 0.52, midY, Math.sin(ang) * reach * 0.52),
      new THREE.Vector3(Math.cos(ang) * reach, endY, Math.sin(ang) * reach),
    ]);
    const boughGeo = new THREE.TubeGeometry(
      curve,
      isMobile ? 9 : 12,
      (0.8 - rng() * 0.14) * s,
      8,
      false
    );
    const bough = new THREE.Mesh(boughGeo, barkMat);
    bough.castShadow = true;
    bough.receiveShadow = true;
    g.add(bough);

    // Forked secondary branch angling laterally for natural asymmetrical silhouette
    const forkSign = i % 2 === 0 ? 1 : -1;
    const forkAng = ang + forkSign * (0.42 + rng() * 0.18);
    const forkOrigin = curve.getPoint(0.54);
    const forkReach = reach * (0.48 + rng() * 0.16);
    const forkEnd = new THREE.Vector3(
      forkOrigin.x + Math.cos(forkAng) * forkReach,
      forkOrigin.y + (1.0 + rng() * 0.9) * s,
      forkOrigin.z + Math.sin(forkAng) * forkReach
    );
    const forkCurve = new THREE.CatmullRomCurve3([
      forkOrigin,
      new THREE.Vector3(
        (forkOrigin.x + forkEnd.x) * 0.5,
        (forkOrigin.y + forkEnd.y) * 0.5 + 0.85 * s,
        (forkOrigin.z + forkEnd.z) * 0.5
      ),
      forkEnd,
    ]);
    const forkMesh = new THREE.Mesh(
      new THREE.TubeGeometry(forkCurve, 7, 0.36 * s, 7, false),
      barkMat
    );
    forkMesh.castShadow = false;
    g.add(forkMesh);

    // 2–3 thick grounded structural aerial prop roots anchored flush into terrain
    const propCount = 2 + (i % 2);
    for (let p = 0; p < propCount; p++) {
      const t = 0.4 + (p / propCount) * 0.48;
      const pt = curve.getPoint(t);
      const offX = (rng() - 0.5) * 0.38 * s;
      const offZ = (rng() - 0.5) * 0.38 * s;
      const worldX = spec.x + pt.x + offX;
      const worldZ = spec.z + pt.z + offZ;
      const groundWorldY = sampleBanyanGroundY(worldX, worldZ);
      const localGroundY = groundWorldY - baseY;
      const rootLen = Math.max(2.2, pt.y - localGroundY + 0.72);
      const radiusTop = (0.18 + rng() * 0.14) * s;
      const radiusBot = radiusTop * (1.28 + rng() * 0.42);
      const propRoot = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusTop, radiusBot, rootLen, 8),
        rootMat
      );
      propRoot.position.set(
        pt.x + offX,
        localGroundY + rootLen * 0.5 - 0.36,
        pt.z + offZ
      );
      propRoot.rotation.z = (rng() - 0.5) * 0.055;
      propRoot.rotation.x = (rng() - 0.5) * 0.055;
      propRoot.castShadow = false;
      propRoot.receiveShadow = true;
      g.add(propRoot);

      // Flared root collar gripping the earth or chabutra cleanly
      const collar = new THREE.Mesh(
        new THREE.CylinderGeometry(radiusBot * 0.92, radiusBot * 1.48, 0.72 * s, 8),
        rootMat
      );
      collar.position.set(pt.x + offX, localGroundY + 0.16 * s, pt.z + offZ);
      collar.receiveShadow = true;
      g.add(collar);

      // Solid circle collider for every grounded thick aerial prop root pillar
      treeColliders.push({
        x: worldX,
        z: worldZ,
        radius: Math.max(0.36, radiusBot * 1.2),
        height: rootLen,
        baseY: groundWorldY - 0.25,
      });
    }

    // Delicate wispy hanging aerial tendrils swaying gently in the breeze
    const tendrilCount = isMobile ? 2 : 4;
    for (let td = 0; td < tendrilCount; td++) {
      const tPt = curve.getPoint(0.58 + (td / tendrilCount) * 0.38);
      const tLen = (2.4 + rng() * 3.4) * s;
      const tendril = new THREE.Mesh(tendrilGeo, rootMat);
      tendril.scale.set(0.052 * s, tLen, 0.052 * s);
      const tx = tPt.x + (rng() - 0.5) * 0.95 * s;
      const tz = tPt.z + (rng() - 0.5) * 0.95 * s;
      tendril.position.set(tx, tPt.y - tLen * 0.48, tz);
      const rz = (rng() - 0.5) * 0.07;
      const rx = (rng() - 0.5) * 0.06;
      tendril.rotation.z = rz;
      tendril.rotation.x = rx;
      g.add(tendril);
      if (!isMobile || td === 0) {
        swayTendrils.push({
          mesh: tendril,
          baseRotZ: rz,
          baseRotX: rx,
          phase: spec.seed * 0.4 + i * 1.3 + td * 0.9,
          worldX: spec.x + tx,
          worldZ: spec.z + tz,
        });
      }
    }

    // Deep cathedral underside foliage skirt directly beneath outer boughs (no hollow sky look)
    const domeR = (5.6 + rng() * 2.1) * s;
    const underSkirt = new THREE.Mesh(
      pickCanopyGeo(spec.seed + i * 2 + 4),
      canopyDarkMat
    );
    underSkirt.scale.set(domeR * 1.15, domeR * 0.34, domeR * 1.12);
    underSkirt.position.set(
      Math.cos(ang) * reach * 0.72,
      endY - domeR * 0.08,
      Math.sin(ang) * reach * 0.72
    );
    underSkirt.receiveShadow = true;
    g.add(underSkirt);

    // Lush smooth textured foliage dome sitting atop each outer primary bough
    const dome = new THREE.Mesh(
      pickCanopyGeo(spec.seed + i * 3),
      i % 2 === 0 ? canopyMidMat : canopyDarkMat
    );
    dome.scale.set(domeR * 1.34, domeR * (0.58 + rng() * 0.12), domeR * 1.3);
    dome.rotation.y = rng() * Math.PI * 2;
    dome.position.set(
      Math.cos(ang) * reach * 0.88,
      endY + domeR * 0.44,
      Math.sin(ang) * reach * 0.88
    );
    dome.castShadow = true;
    dome.receiveShadow = true;
    g.add(dome);

    // Secondary lobe crowning the forked side branch
    const subR = domeR * 0.66;
    const subDome = new THREE.Mesh(pickCanopyGeo(spec.seed + i * 5 + 1), canopyMidMat);
    subDome.scale.set(subR * 1.28, subR * 0.56, subR * 1.24);
    subDome.rotation.y = rng() * Math.PI * 2;
    subDome.position.set(forkEnd.x, forkEnd.y + subR * 0.36, forkEnd.z);
    subDome.castShadow = !isMobile;
    subDome.receiveShadow = true;
    g.add(subDome);

    // Sunlit inner-top highlight leaf cluster
    const crownCap = new THREE.Mesh(
      pickCanopyGeo(spec.seed + i * 7 + 2),
      canopyLightMat
    );
    const capR = domeR * 0.74;
    crownCap.scale.set(capR * 1.24, capR * 0.5, capR * 1.2);
    crownCap.rotation.y = rng() * Math.PI * 2;
    crownCap.position.set(
      Math.cos(ang) * reach * 0.72,
      endY + domeR * 0.82,
      Math.sin(ang) * reach * 0.72
    );
    crownCap.receiveShadow = true;
    g.add(crownCap);

    // Double-berry clusters of ripe terracotta-ruby Banyan figs beneath outer canopy edges
    const figCount = isMobile ? 2 : 3;
    for (let f = 0; f < figCount; f++) {
      const fAng = ang + (rng() - 0.5) * 0.75;
      const fx = Math.cos(fAng) * reach * (0.76 + rng() * 0.24);
      const fy = endY + 0.1 * s + rng() * 0.82 * s;
      const fz = Math.sin(fAng) * reach * (0.76 + rng() * 0.24);
      const fScale = (0.2 + rng() * 0.1) * s;
      const fig = new THREE.Mesh(figGeo, figMat);
      fig.scale.setScalar(fScale);
      fig.position.set(fx, fy, fz);
      g.add(fig);
      if (!isMobile) {
        const fig2 = new THREE.Mesh(figGeo, figMat);
        fig2.scale.setScalar(fScale * 0.78);
        fig2.position.set(fx + fScale * 1.15, fy - fScale * 0.45, fz + fScale * 0.8);
        g.add(fig2);
      }
    }
  }

  // Towering central cathedral crown domes anchoring the sacred umbrella silhouette
  const centralBase = new THREE.Mesh(pickCanopyGeo(spec.seed + 11), canopyDarkMat);
  centralBase.scale.set(9.1 * s * 1.35, 9.1 * s * 0.62, 9.1 * s * 1.32);
  centralBase.rotation.y = spec.seed * 0.9;
  centralBase.position.set(0, 12.6 * s, 0);
  centralBase.castShadow = true;
  centralBase.receiveShadow = true;
  g.add(centralBase);

  const centralMid = new THREE.Mesh(pickCanopyGeo(spec.seed + 19), canopyMidMat);
  centralMid.scale.set(7.4 * s * 1.24, 7.4 * s * 0.64, 7.4 * s * 1.22);
  centralMid.rotation.y = spec.seed * 1.7;
  centralMid.position.set(0, 15.2 * s, 0);
  centralMid.castShadow = true;
  centralMid.receiveShadow = true;
  g.add(centralMid);

  const centralPeak = new THREE.Mesh(pickCanopyGeo(spec.seed + 23), canopyLightMat);
  centralPeak.scale.set(5.4 * s * 1.2, 5.4 * s * 0.56, 5.4 * s * 1.16);
  centralPeak.rotation.y = spec.seed * 2.3;
  centralPeak.position.set(0, 17.6 * s, 0);
  centralPeak.receiveShadow = true;
  g.add(centralPeak);

  // Lush forest-floor details: mossy boulders & arching fern rosettes outside the walkable plinth
  const boulderCount = isMobile ? 2 : 4;
  for (let b = 0; b < boulderCount; b++) {
    const bAng = (b / boulderCount) * Math.PI * 2 + rng() * 0.9;
    const bDist = (hasChabutra ? plinthR + 3.2 : 8.4 * s) + rng() * 3.8 * s;
    const bScale = (0.55 + rng() * 0.55) * s;
    const boulder = new THREE.Mesh(
      boulderPool[(spec.seed + b) % boulderPool.length],
      rockMat
    );
    boulder.scale.set(bScale * 1.25, bScale * 0.62, bScale * 1.05);
    boulder.rotation.y = rng() * Math.PI * 2;
    boulder.position.set(Math.cos(bAng) * bDist, bScale * 0.14, Math.sin(bAng) * bDist);
    boulder.castShadow = !isMobile;
    boulder.receiveShadow = true;
    g.add(boulder);

    // Lush fern cluster nestled right beside each mossy boulder
    const fern = createFernCluster(fernMat, bladeGeo, (0.75 + rng() * 0.35) * s, spec.seed + b);
    fern.position.set(
      Math.cos(bAng + 0.12) * (bDist - bScale * 0.55),
      0.01,
      Math.sin(bAng + 0.12) * (bDist - bScale * 0.55)
    );
    g.add(fern);
  }

  return { group: g, circleColliders: treeColliders };
}

/**
 * Builds an articulated Monkey (Langur / Macaque) with slender golden-tawny body,
 * cream face mask, agile limbs, and long gracefully curling tail.
 */
function createMonkeyMesh(
  furMat: THREE.MeshStandardMaterial,
  faceMat: THREE.MeshStandardMaterial,
  eyeMat: THREE.MeshBasicMaterial
): Omit<
  PrimateEntity,
  | 'kind'
  | 'homeX'
  | 'homeZ'
  | 'homeColliders'
  | 'x'
  | 'z'
  | 'y'
  | 'yaw'
  | 'targetX'
  | 'targetZ'
  | 'orbitAngle'
  | 'orbitRadius'
  | 'phase'
  | 'state'
  | 'stateTimer'
  | 'baseSpeed'
  | 'scale'
> {
  const root = new THREE.Group();

  const body = new THREE.Group();
  body.position.y = 0.44;
  root.add(body);

  // Agile torso pitched forward naturally
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(0.145, 0.34, 6, 10), furMat);
  torso.rotation.x = Math.PI * 0.34;
  torso.castShadow = true;
  body.add(torso);

  const belly = new THREE.Mesh(new THREE.SphereGeometry(0.125, 8, 8), faceMat);
  belly.scale.set(0.85, 1.15, 0.72);
  belly.position.set(0, -0.02, 0.08);
  body.add(belly);

  // Neck + rounded monkey head + pale face mask + ears
  const head = new THREE.Group();
  head.position.set(0, 0.25, 0.21);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.135, 10, 8), furMat);
  skull.castShadow = false;
  head.add(skull);

  const faceMask = new THREE.Mesh(new THREE.SphereGeometry(0.102, 8, 8), faceMat);
  faceMask.scale.set(0.92, 0.88, 0.65);
  faceMask.position.set(0, -0.015, 0.088);
  head.add(faceMask);

  const muzzle = new THREE.Mesh(new THREE.SphereGeometry(0.056, 8, 6), faceMat);
  muzzle.position.set(0, -0.048, 0.132);
  head.add(muzzle);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.017, 6, 5), eyeMat);
  nose.scale.set(1.25, 0.78, 0.9);
  nose.position.set(0, -0.032, 0.184);
  head.add(nose);

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.SphereGeometry(0.042, 7, 6), faceMat);
    ear.position.set(side * 0.128, 0.02, -0.01);
    head.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.019, 6, 6), eyeMat);
    eye.position.set(side * 0.044, 0.022, 0.14);
    head.add(eye);
  });

  // Articulated legs & arms (grounded cleanly at y = 0)
  const makeLimb = (x: number, y: number, z: number, r: number, len: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, y, z);
    const ball = new THREE.Mesh(new THREE.SphereGeometry(r * 1.05, 7, 6), furMat);
    pivot.add(ball);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 0.8, len, 7), furMat);
    seg.position.y = -len * 0.5;
    seg.castShadow = false;
    pivot.add(seg);
    const paw = new THREE.Mesh(new THREE.SphereGeometry(r * 0.92, 7, 6), faceMat);
    paw.position.set(0, -len, 0.025);
    pivot.add(paw);
    return pivot;
  };

  const armL = makeLimb(-0.14, 0.12, 0.14, 0.04, 0.36);
  const armR = makeLimb(0.14, 0.12, 0.14, 0.04, 0.36);
  const legL = makeLimb(-0.13, -0.06, -0.14, 0.046, 0.36);
  const legR = makeLimb(0.13, -0.06, -0.14, 0.046, 0.36);
  body.add(armL, armR, legL, legR);

  // Iconic gracefully curved long tail
  const tail = new THREE.Group();
  tail.position.set(0, -0.04, -0.22);
  const tailCurve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.24, -0.22),
    new THREE.Vector3(0, 0.52, -0.26),
    new THREE.Vector3(0, 0.66, -0.12),
    new THREE.Vector3(0, 0.58, -0.02),
  ]);
  const tailMesh = new THREE.Mesh(
    new THREE.TubeGeometry(tailCurve, 14, 0.028, 6, false),
    furMat
  );
  tail.add(tailMesh);
  body.add(tail);

  return { root, body, head, armL, armR, legL, legR, tail };
}

/**
 * Builds an articulated Chimpanzee with stockier broad-shouldered charcoal-umber body,
 * bare tan face/ears, prominent brow ridge, longer knuckle-walking forearms, and no tail.
 */
function createChimpMesh(
  furMat: THREE.MeshStandardMaterial,
  skinMat: THREE.MeshStandardMaterial,
  eyeMat: THREE.MeshBasicMaterial
): Omit<
  PrimateEntity,
  | 'kind'
  | 'homeX'
  | 'homeZ'
  | 'homeColliders'
  | 'x'
  | 'z'
  | 'y'
  | 'yaw'
  | 'targetX'
  | 'targetZ'
  | 'orbitAngle'
  | 'orbitRadius'
  | 'phase'
  | 'state'
  | 'stateTimer'
  | 'baseSpeed'
  | 'scale'
> {
  const root = new THREE.Group();

  const body = new THREE.Group();
  body.position.y = 0.56;
  root.add(body);

  // Broad muscular chest hunched forward into classic chimpanzee silhouette
  const chest = new THREE.Mesh(new THREE.CapsuleGeometry(0.24, 0.34, 7, 10), furMat);
  chest.scale.set(1.06, 1.0, 0.94);
  chest.rotation.x = Math.PI * 0.24;
  chest.castShadow = true;
  body.add(chest);

  const head = new THREE.Group();
  head.position.set(0, 0.34, 0.22);
  body.add(head);

  const skull = new THREE.Mesh(new THREE.SphereGeometry(0.185, 10, 8), furMat);
  skull.scale.set(0.96, 1.02, 1.06);
  skull.castShadow = false;
  head.add(skull);

  const face = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), skinMat);
  face.scale.set(0.94, 0.9, 0.68);
  face.position.set(0, -0.02, 0.115);
  head.add(face);

  const browRidge = new THREE.Mesh(new THREE.BoxGeometry(0.21, 0.042, 0.075), furMat);
  browRidge.position.set(0, 0.068, 0.16);
  head.add(browRidge);

  const jaw = new THREE.Mesh(new THREE.SphereGeometry(0.088, 8, 6), skinMat);
  jaw.scale.set(1.0, 0.78, 0.9);
  jaw.position.set(0, -0.085, 0.145);
  head.add(jaw);

  const chimpNose = new THREE.Mesh(new THREE.SphereGeometry(0.024, 6, 5), eyeMat);
  chimpNose.scale.set(1.4, 0.72, 0.85);
  chimpNose.position.set(0, -0.042, 0.214);
  head.add(chimpNose);

  [-1, 1].forEach((side) => {
    const ear = new THREE.Mesh(new THREE.CylinderGeometry(0.062, 0.056, 0.024, 8), skinMat);
    ear.rotation.z = Math.PI / 2;
    ear.position.set(side * 0.19, 0.015, 0.0);
    head.add(ear);

    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 6), eyeMat);
    eye.position.set(side * 0.055, 0.024, 0.18);
    head.add(eye);
  });

  // Longer powerful knuckle-walking forearms + shorter strong hind legs
  const makeArm = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.18, 0.12);
    const shBall = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 7), furMat);
    pivot.add(shBall);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.072, 0.058, 0.64, 8), furMat);
    seg.position.y = -0.32;
    seg.castShadow = false;
    pivot.add(seg);
    const hand = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.075, 0.12), skinMat);
    hand.position.set(0, -0.66, 0.02);
    pivot.add(hand);
    return pivot;
  };

  const makeLeg = (x: number) => {
    const pivot = new THREE.Group();
    pivot.position.set(x, -0.08, -0.14);
    const hipBall = new THREE.Mesh(new THREE.SphereGeometry(0.082, 8, 7), furMat);
    pivot.add(hipBall);
    const seg = new THREE.Mesh(new THREE.CylinderGeometry(0.076, 0.06, 0.44, 8), furMat);
    seg.position.y = -0.22;
    seg.castShadow = false;
    pivot.add(seg);
    const foot = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.06, 0.15), skinMat);
    foot.position.set(0, -0.46, 0.04);
    pivot.add(foot);
    return pivot;
  };

  const armL = makeArm(-0.25);
  const armR = makeArm(0.25);
  const legL = makeLeg(-0.18);
  const legR = makeLeg(0.18);
  body.add(armL, armR, legL, legR);

  return { root, body, head, armL, armR, legL, legR };
}

/**
 * Builds all 20 giant sacred Banyan trees across normal Kosala lands
 * along with animated Monkey and Chimpanzee troops sheltering beneath them.
 */
export function buildBanyanAndPrimatesSystem(
  textures: ProceduralTextures,
  isMobile: boolean
): BanyanAndPrimatesSystem {
  const group = new THREE.Group();
  group.name = 'GiantBanyanAndPrimates';

  // Upgraded PBR Bark & Prop Root materials with deep fissure normal & roughness maps
  const barkMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(1.25, 1.25),
    roughnessMap: textures.barkRoughness,
    color: 0xa8957c,
    roughness: 0.94,
  });
  const rootMat = new THREE.MeshStandardMaterial({
    map: textures.bark,
    normalMap: textures.barkNormal,
    normalScale: new THREE.Vector2(1.1, 1.1),
    roughnessMap: textures.barkRoughness,
    color: 0x8f785c,
    roughness: 0.96,
  });

  // Seamless opaque Ficus canopy PBR materials with waxy sheen, veins & dynamic GPU wind
  const canopyDarkMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      map: textures.banyanLeaf,
      normalMap: textures.banyanLeafNormal,
      normalScale: new THREE.Vector2(1.05, 1.05),
      roughnessMap: textures.banyanLeafRoughness,
      color: 0x629150,
      roughness: 0.74,
    }),
    { mode: 'CANOPY', baseY: 4, heightSpan: 12, swayAmp: 0.34, flutterAmp: 0.085, speed: 1.45 }
  );
  const canopyMidMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      map: textures.banyanLeaf,
      normalMap: textures.banyanLeafNormal,
      normalScale: new THREE.Vector2(1.0, 1.0),
      roughnessMap: textures.banyanLeafRoughness,
      color: 0x8aba65,
      roughness: 0.72,
    }),
    { mode: 'CANOPY', baseY: 4, heightSpan: 12, swayAmp: 0.36, flutterAmp: 0.09, speed: 1.52 }
  );
  const canopyLightMat = attachDynamicWindShader(
    new THREE.MeshStandardMaterial({
      map: textures.banyanLeaf,
      normalMap: textures.banyanLeafNormal,
      normalScale: new THREE.Vector2(0.95, 0.95),
      roughnessMap: textures.banyanLeafRoughness,
      color: 0xb8de7a,
      roughness: 0.68,
    }),
    { mode: 'CANOPY', baseY: 4, heightSpan: 12, swayAmp: 0.38, flutterAmp: 0.095, speed: 1.6 }
  );
  const mossPadMat = new THREE.MeshStandardMaterial({
    map: textures.grassEarth,
    normalMap: textures.grassNormal,
    color: 0x628c45,
    roughness: 0.96,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const figMat = new THREE.MeshStandardMaterial({
    color: 0xc2402b,
    roughness: 0.5,
  });
  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.sandstone,
    normalMap: textures.sandstoneNormal,
    color: 0xe3ce9f,
    roughness: 0.84,
  });
  const goldTrimMat = new THREE.MeshStandardMaterial({
    color: 0xd4a44a,
    roughness: 0.42,
    metalness: 0.58,
  });
  const ribbonMat = new THREE.MeshStandardMaterial({
    color: 0xc73628,
    roughness: 0.72,
  });
  const petalMat = new THREE.MeshStandardMaterial({
    color: 0xf49d1a,
    roughness: 0.65,
  });
  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xc49539,
    roughness: 0.34,
    metalness: 0.78,
  });
  const flameMat = new THREE.MeshBasicMaterial({ color: 0xffc857 });
  const rockMat = new THREE.MeshStandardMaterial({
    map: textures.rockCliff,
    normalMap: textures.rockCliffNormal,
    color: 0x8e9183,
    roughness: 0.92,
  });
  const fernMat = new THREE.MeshStandardMaterial({
    color: 0x4f8c38,
    roughness: 0.78,
    side: THREE.DoubleSide,
  });

  // Shared organic geometry pools across all 20 colossal Banyans (light memory, smooth curves)
  const canopyPool = [0, 1, 2, 3, 4, 5].map((k) =>
    createOrganicCanopyGeo(k * 7 + 3, isMobile ? 1 : 2)
  );
  const boulderPool = [0, 1, 2, 3].map((k) => createMossBoulderGeo(k * 5 + 1.3));
  const figGeo = new THREE.SphereGeometry(1, 7, 6);
  const tendrilGeo = new THREE.CylinderGeometry(0.65, 0.25, 1, 5);
  const bladeGeo = new THREE.PlaneGeometry(1, 1);
  const petalGeo = new THREE.CircleGeometry(1, 6);
  petalGeo.rotateX(-Math.PI * 0.5);

  // Shared primate materials (softer natural fur/skin shading, low draw-call overhead)
  const monkeyFurMat = new THREE.MeshStandardMaterial({ color: 0xb98d55, roughness: 0.78 });
  const monkeyFaceMat = new THREE.MeshStandardMaterial({ color: 0xe2c7a2, roughness: 0.62 });
  const chimpFurMat = new THREE.MeshStandardMaterial({ color: 0x2b2421, roughness: 0.8 });
  const chimpSkinMat = new THREE.MeshStandardMaterial({ color: 0xa2765c, roughness: 0.64 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x110e0c });

  const circleColliders: CircleCollider[] = [];
  const swayTendrils: SwayTendril[] = [];
  const diyaFlames: DiyaFlame[] = [];
  const primates: PrimateEntity[] = [];
  let monkeyCount = 0;
  let chimpCount = 0;

  for (let i = 0; i < GIANT_BANYAN_TREES.length; i++) {
    const spec = GIANT_BANYAN_TREES[i];
    const built = buildGiantBanyanTree(
      spec,
      i,
      barkMat,
      rootMat,
      canopyDarkMat,
      canopyMidMat,
      canopyLightMat,
      mossPadMat,
      figMat,
      stoneMat,
      goldTrimMat,
      ribbonMat,
      petalMat,
      brassMat,
      flameMat,
      rockMat,
      fernMat,
      canopyPool,
      boulderPool,
      figGeo,
      tendrilGeo,
      bladeGeo,
      petalGeo,
      swayTendrils,
      diyaFlames,
      isMobile
    );
    group.add(built.group);
    for (let k = 0; k < built.circleColliders.length; k++) {
      circleColliders.push(built.circleColliders[k]);
    }

    const pushOutOfTreeColliders = (x: number, z: number, pad: number): [number, number] => {
      let rx = x;
      let rz = z;
      for (let k = 0; k < built.circleColliders.length; k++) {
        const cc = built.circleColliders[k];
        const dx = rx - cc.x;
        const dz = rz - cc.z;
        const lim = cc.radius + pad;
        const dSq = dx * dx + dz * dz;
        if (dSq < lim * lim) {
          if (dSq > 1e-6) {
            const d = Math.sqrt(dSq);
            rx = cc.x + (dx / d) * lim;
            rz = cc.z + (dz / d) * lim;
          } else {
            rx = cc.x + lim;
          }
        }
      }
      return [rx, rz];
    };

    const rng = makeRng(spec.seed * 17 + 13);
    const mCount = isMobile ? Math.max(1, Math.floor(spec.monkeyCount * 0.65)) : spec.monkeyCount;
    const cCount = isMobile ? Math.max(1, Math.min(1, spec.chimpCount)) : spec.chimpCount;

    for (let m = 0; m < mCount; m++) {
      const mesh = createMonkeyMesh(monkeyFurMat, monkeyFaceMat, eyeMat);
      const scale = 0.88 + rng() * 0.28;
      mesh.root.scale.setScalar(scale);
      const ang = (m / Math.max(1, mCount)) * Math.PI * 2 + rng() * 0.8;
      const rad = 7.4 + rng() * 9.5;
      const [px, pz] = pushOutOfTreeColliders(
        spec.x + Math.cos(ang) * rad,
        spec.z + Math.sin(ang) * rad,
        0.55
      );
      const py = sampleBanyanGroundY(px, pz);
      mesh.root.position.set(px, py, pz);
      group.add(mesh.root);
      primates.push({
        kind: 'MONKEY',
        ...mesh,
        homeX: spec.x,
        homeZ: spec.z,
        homeColliders: built.circleColliders,
        x: px,
        z: pz,
        y: py,
        yaw: rng() * Math.PI * 2,
        targetX: px,
        targetZ: pz,
        orbitAngle: ang,
        orbitRadius: rad,
        phase: rng() * Math.PI * 2,
        state: 'FORAGE',
        stateTimer: 1.5 + rng() * 4.5,
        baseSpeed: 2.3 + rng() * 1.2,
        scale,
      });
      monkeyCount++;
    }

    for (let c = 0; c < cCount; c++) {
      const mesh = createChimpMesh(chimpFurMat, chimpSkinMat, eyeMat);
      const scale = 0.94 + rng() * 0.26;
      mesh.root.scale.setScalar(scale);
      const ang = (c / Math.max(1, cCount)) * Math.PI * 2 + 1.2 + rng() * 0.9;
      const rad = 8.4 + rng() * 10.5;
      const [px, pz] = pushOutOfTreeColliders(
        spec.x + Math.cos(ang) * rad,
        spec.z + Math.sin(ang) * rad,
        0.72
      );
      const py = sampleBanyanGroundY(px, pz);
      mesh.root.position.set(px, py, pz);
      group.add(mesh.root);
      primates.push({
        kind: 'CHIMP',
        ...mesh,
        homeX: spec.x,
        homeZ: spec.z,
        homeColliders: built.circleColliders,
        x: px,
        z: pz,
        y: py,
        yaw: rng() * Math.PI * 2,
        targetX: px,
        targetZ: pz,
        orbitAngle: ang,
        orbitRadius: rad,
        phase: rng() * Math.PI * 2,
        state: c % 2 === 0 ? 'IDLE' : 'FORAGE',
        stateTimer: 2.0 + rng() * 5.0,
        baseSpeed: 1.85 + rng() * 0.85,
        scale,
      });
      chimpCount++;
    }
  }

  return {
    group,
    circleColliders,
    treeCount: GIANT_BANYAN_TREES.length,
    monkeyCount,
    chimpCount,
    update(dt, elapsed, playerX, _playerY, playerZ) {
      // Gentle living wind sway on nearby Banyan aerial root tendrils
      for (let t = 0; t < swayTendrils.length; t++) {
        const st = swayTendrils[t];
        const dx = playerX - st.worldX;
        const dz = playerZ - st.worldZ;
        if (dx * dx + dz * dz > 28900) continue; // > 170m
        st.mesh.rotation.z = st.baseRotZ + Math.sin(elapsed * 1.15 + st.phase) * 0.055;
        st.mesh.rotation.x = st.baseRotX + Math.cos(elapsed * 0.85 + st.phase * 1.3) * 0.04;
      }

      // Warm organic flicker on sacred chabutra brass diyas
      for (let f = 0; f < diyaFlames.length; f++) {
        const df = diyaFlames[f];
        const dx = playerX - df.worldX;
        const dz = playerZ - df.worldZ;
        if (dx * dx + dz * dz > 22500) continue;
        df.mesh.scale.y = df.baseScaleY * (0.86 + Math.sin(elapsed * 11.0 + df.phase) * 0.16);
      }

      for (let i = 0; i < primates.length; i++) {
        const p = primates[i];
        const dxP = playerX - p.x;
        const dzP = playerZ - p.z;
        const distSq = dxP * dxP + dzP * dzP;
        if (distSq > 22500) continue; // > 150m skip per-frame rig animation for 60 FPS

        p.stateTimer -= dt;
        if (p.stateTimer <= 0) {
          const r = Math.random();
          if (r < 0.45) {
            p.state = 'FORAGE';
            p.orbitAngle += (Math.random() - 0.5) * 2.2;
            p.orbitRadius = 6.8 + Math.random() * 11.5;
            p.targetX = p.homeX + Math.cos(p.orbitAngle) * p.orbitRadius;
            p.targetZ = p.homeZ + Math.sin(p.orbitAngle) * p.orbitRadius;
            p.stateTimer = 3.0 + Math.random() * 4.0;
          } else if (r < 0.78) {
            p.state = 'IDLE';
            p.stateTimer = 2.0 + Math.random() * 3.5;
          } else {
            p.state = 'PLAY_HOP';
            p.stateTimer = 1.6 + Math.random() * 2.2;
          }
        }

        let hopY = 0;
        if (p.state === 'FORAGE') {
          const tx = p.targetX - p.x;
          const tz = p.targetZ - p.z;
          const d = Math.hypot(tx, tz);
          if (d > 0.6) {
            const step = Math.min(d, p.baseSpeed * dt);
            p.x += (tx / d) * step;
            p.z += (tz / d) * step;
            const desiredYaw = Math.atan2(tx / d, tz / d);
            let diff = desiredYaw - p.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            p.yaw += diff * Math.min(1, dt * 8.0);
            p.phase += dt * (p.kind === 'MONKEY' ? 11.5 : 8.2);
          } else {
            p.state = 'IDLE';
            p.stateTimer = 1.8;
          }

          const swing = Math.sin(p.phase) * (p.kind === 'MONKEY' ? 0.65 : 0.52);
          p.armL.rotation.x = swing;
          p.armR.rotation.x = -swing;
          p.legL.rotation.x = -swing * 0.85;
          p.legR.rotation.x = swing * 0.85;
          p.body.position.y = (p.kind === 'MONKEY' ? 0.44 : 0.56) + Math.abs(Math.sin(p.phase)) * 0.04;
          p.head.rotation.set(0, 0, 0);
        } else if (p.state === 'PLAY_HOP') {
          if (distSq < 400) {
            const faceYaw = Math.atan2(dxP, dzP);
            let diff = faceYaw - p.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            p.yaw += diff * Math.min(1, dt * 9.0);
          }
          p.phase += dt * 9.5;
          hopY = Math.max(0, Math.sin(p.phase)) * (p.kind === 'MONKEY' ? 0.42 : 0.28);
          const wave = Math.sin(elapsed * 9 + i) * 0.45;
          p.armL.rotation.x = -2.1 + wave;
          p.armR.rotation.x = -2.1 - wave;
          p.legL.rotation.x = -0.35 * Math.sin(p.phase);
          p.legR.rotation.x = -0.35 * Math.sin(p.phase);
          p.body.position.y = p.kind === 'MONKEY' ? 0.46 : 0.58;
        } else {
          if (distSq < 256) {
            const faceYaw = Math.atan2(dxP, dzP);
            let diff = faceYaw - p.yaw;
            while (diff > Math.PI) diff -= Math.PI * 2;
            while (diff < -Math.PI) diff += Math.PI * 2;
            p.yaw += diff * Math.min(1, dt * 4.5);
          }
          p.armL.rotation.x = THREE.MathUtils.lerp(p.armL.rotation.x, -0.18, dt * 8);
          p.armR.rotation.x = THREE.MathUtils.lerp(p.armR.rotation.x, -0.18 + Math.sin(elapsed * 3.5 + i) * 0.14, dt * 8);
          p.legL.rotation.x = THREE.MathUtils.lerp(p.legL.rotation.x, 0.08, dt * 8);
          p.legR.rotation.x = THREE.MathUtils.lerp(p.legR.rotation.x, 0.08, dt * 8);
          p.head.rotation.y = Math.sin(elapsed * 1.4 + i) * 0.28;
          p.body.position.y = (p.kind === 'MONKEY' ? 0.42 : 0.54) + Math.sin(elapsed * 2.5 + i) * 0.015;
        }

        // Prevent monkeys & chimps from ever walking through trunk, buttresses, or prop roots
        const pad = p.kind === 'MONKEY' ? 0.48 * p.scale : 0.64 * p.scale;
        for (let k = 0; k < p.homeColliders.length; k++) {
          const cc = p.homeColliders[k];
          const dx = p.x - cc.x;
          const dz = p.z - cc.z;
          const lim = cc.radius + pad;
          const dSq = dx * dx + dz * dz;
          if (dSq < lim * lim) {
            if (dSq > 1e-6) {
              const d = Math.sqrt(dSq);
              p.x = cc.x + (dx / d) * lim;
              p.z = cc.z + (dz / d) * lim;
            } else {
              p.x = cc.x + lim;
            }
          }
        }

        if (p.tail) {
          p.tail.rotation.z = Math.sin(elapsed * 3.8 + i) * 0.28;
          p.tail.rotation.x = Math.cos(elapsed * 2.3 + i) * 0.12;
        }

        // Stand accurately on BOTH the level terrain AND raised stone chabutra plinth
        p.y = sampleBanyanGroundY(p.x, p.z) + hopY;
        p.root.position.set(p.x, p.y, p.z);
        p.root.rotation.y = p.yaw;
      }
    },
  };
}
