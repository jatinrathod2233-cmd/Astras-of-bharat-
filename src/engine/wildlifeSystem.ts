import * as THREE from 'three';
import {
  groundHeightAt,
  RIVER_SURFACE_Y,
  riverCenterX,
  riverHalfWidth,
} from './worldData';
import {
  HANUMAN_ISLAND_SPEC,
  getHanumanIslandHalfWidthAtX,
} from './hanumanSanctuary';

export type BirdSpecies =
  | 'PEACOCK'
  | 'SWAN'
  | 'CRANE'
  | 'EAGLE'
  | 'PARROT'
  | 'DOVE'
  | 'SPARROW';

export interface WildlifeSystem {
  group: THREE.Group;
  birdCount: number;
  rabbitCount: number;
  countsBySpecies: Record<BirdSpecies, number>;
  update: (
    dt: number,
    elapsed: number,
    playerX: number,
    playerY: number,
    playerZ: number,
    isDaylight: number,
    onBirdCall?: (kind: 'CHIRP' | 'DOVE' | 'PEACOCK' | 'EAGLE', volume: number) => void
  ) => void;
}

interface FlyingBirdEntity {
  species: 'EAGLE' | 'PARROT' | 'DOVE' | 'SPARROW';
  root: THREE.Group;
  leftWing: THREE.Group;
  rightWing: THREE.Group;
  centerX: number;
  centerZ: number;
  baseY: number;
  radiusX: number;
  radiusZ: number;
  angle: number;
  angSpeed: number;
  flapSpeed: number;
  flapAmp: number;
  bobAmp: number;
  phase: number;
  glideFreq: number;
  prevX: number;
  prevZ: number;
}

interface GroundBirdEntity {
  species: 'PEACOCK' | 'CRANE' | 'DOVE';
  root: THREE.Group;
  headGroup: THREE.Group;
  tailFan?: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  homeRadius: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  walkPhase: number;
  pauseTimer: number;
  speed: number;
  onSkyIsland: boolean;
}

interface SwanEntity {
  root: THREE.Group;
  neckGroup: THREE.Group;
  z: number;
  xOffset: number;
  dir: number;
  speed: number;
  phase: number;
  zMin: number;
  zMax: number;
  surfaceY: number;
  fixedX?: number;
}

interface RabbitEntity {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftEar: THREE.Mesh;
  rightEar: THREE.Mesh;
  x: number;
  y: number;
  z: number;
  homeX: number;
  homeZ: number;
  homeRadius: number;
  targetX: number;
  targetZ: number;
  yaw: number;
  hopPhase: number;
  pauseTimer: number;
  isHopping: boolean;
  scaredTimer: number;
  speed: number;
  scale: number;
  onSkyIsland: boolean;
  phase: number;
}

function makeSeededRand(seedInit: number): () => number {
  let s = seedInit % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

function makePeacockFanTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 320;
  c.height = 200;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.clearRect(0, 0, c.width, c.height);
    const cx = c.width / 2;
    const cy = c.height - 10;

    // Soft shimmering emerald backdrop fan aura
    const grad = ctx.createRadialGradient(cx, cy, 12, cx, cy, 178);
    grad.addColorStop(0, 'rgba(13, 148, 136, 0.85)');
    grad.addColorStop(0.55, 'rgba(16, 185, 129, 0.42)');
    grad.addColorStop(1, 'rgba(20, 184, 166, 0.0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, 178, Math.PI, 0, false);
    ctx.closePath();
    ctx.fill();

    // Two concentric tiers of iridescent feathers for lush full plumage
    const tiers = [
      { count: 17, baseLen: 146, bonusLen: 42, width: 15, eyeR: 11.5 },
      { count: 11, baseLen: 96, bonusLen: 26, width: 13, eyeR: 8.8 },
    ];
    for (let tierIdx = 0; tierIdx < tiers.length; tierIdx++) {
      const tier = tiers[tierIdx];
      for (let i = 0; i < tier.count; i++) {
        const t = (i / (tier.count - 1)) * 2 - 1;
        const ang = t * (tierIdx === 0 ? 1.32 : 1.08) - Math.PI / 2;
        const len = tier.baseLen + (1 - Math.abs(t)) * tier.bonusLen;
        const ex = cx + Math.cos(ang) * len;
        const ey = cy + Math.sin(ang) * len;

        // Lush emerald/teal plume barbule
        ctx.strokeStyle =
          (i + tierIdx) % 3 === 0
            ? '#10b981'
            : (i + tierIdx) % 2 === 0
            ? '#0d9488'
            : '#0f766e';
        ctx.lineWidth = tier.width;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Fine golden feather shaft
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 1.9;
        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        // Shimmering iridescent peacock eye spot (gold -> copper -> turquoise -> deep sapphire)
        const ox = cx + Math.cos(ang) * (len - tier.eyeR * 0.9);
        const oy = cy + Math.sin(ang) * (len - tier.eyeR * 0.9);
        ctx.fillStyle = '#fde047';
        ctx.beginPath();
        ctx.arc(ox, oy, tier.eyeR, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#d97706';
        ctx.beginPath();
        ctx.arc(ox, oy, tier.eyeR * 0.78, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#06b6d4';
        ctx.beginPath();
        ctx.arc(ox, oy, tier.eyeR * 0.62, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = '#1e3a8a';
        ctx.beginPath();
        ctx.arc(ox, oy, tier.eyeR * 0.36, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createFlyingBirdMesh(
  species: 'EAGLE' | 'PARROT' | 'DOVE' | 'SPARROW',
  mats: {
    eagleBody: THREE.Material;
    eagleTip: THREE.Material;
    parrotBody: THREE.Material;
    parrotWing: THREE.Material;
    doveBody: THREE.Material;
    sparrowBody: THREE.Material;
    beakGold: THREE.Material;
    beakRed: THREE.Material;
    eyeDark: THREE.Material;
  }
): { root: THREE.Group; leftWing: THREE.Group; rightWing: THREE.Group } {
  const root = new THREE.Group();
  const isEagle = species === 'EAGLE';
  const isParrot = species === 'PARROT';
  const isDove = species === 'DOVE';

  const bodyMat = isEagle
    ? mats.eagleBody
    : isParrot
    ? mats.parrotBody
    : isDove
    ? mats.doveBody
    : mats.sparrowBody;
  const wingMat = isEagle
    ? mats.eagleTip
    : isParrot
    ? mats.parrotWing
    : bodyMat;
  const beakMat = isParrot ? mats.beakRed : mats.beakGold;

  const s = isEagle ? 1.45 : isParrot ? 0.56 : isDove ? 0.58 : 0.36;

  // Streamlined body pointing along +Z
  const body = new THREE.Mesh(
    new THREE.SphereGeometry(0.28 * s, 8, 7),
    bodyMat
  );
  body.scale.set(0.76, 0.72, 1.85);
  root.add(body);

  // Head & crisp beak
  const head = new THREE.Mesh(
    new THREE.SphereGeometry(0.18 * s, 8, 7),
    isEagle ? mats.doveBody : bodyMat
  );
  head.position.set(0, 0.08 * s, 0.44 * s);
  root.add(head);

  const beak = new THREE.Mesh(
    new THREE.ConeGeometry(0.065 * s, 0.22 * s, 5),
    beakMat
  );
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.06 * s, 0.65 * s);
  root.add(beak);

  // Tail feathers (parrots have long graceful tail streamer)
  const tailLen = isParrot ? 1.05 * s : isEagle ? 0.72 * s : 0.48 * s;
  const tail = new THREE.Mesh(
    new THREE.BoxGeometry(isEagle ? 0.46 * s : 0.22 * s, 0.04 * s, tailLen),
    wingMat
  );
  tail.position.set(0, 0.02 * s, -(0.45 * s + tailLen * 0.42));
  root.add(tail);

  // Articulated flapping wings
  const wingSpan = isEagle ? 1.45 * s : isParrot ? 0.85 * s : isDove ? 0.88 * s : 0.68 * s;
  const wingChord = isEagle ? 0.52 * s : 0.34 * s;
  const makeWing = (side: -1 | 1) => {
    const pivot = new THREE.Group();
    pivot.position.set(side * 0.14 * s, 0.06 * s, 0.06 * s);

    const inner = new THREE.Mesh(
      new THREE.BoxGeometry(wingSpan * 0.58, 0.045 * s, wingChord),
      bodyMat
    );
    inner.position.set(side * wingSpan * 0.29, 0, -0.02 * s);
    pivot.add(inner);

    const outer = new THREE.Mesh(
      new THREE.BoxGeometry(wingSpan * 0.48, 0.032 * s, wingChord * 0.76),
      wingMat
    );
    outer.position.set(side * wingSpan * 0.76, -0.02 * s, -0.08 * s);
    outer.rotation.y = side * -0.18;
    pivot.add(outer);

    return pivot;
  };

  const leftWing = makeWing(-1);
  const rightWing = makeWing(1);
  root.add(leftWing, rightWing);

  return { root, leftWing, rightWing };
}

function createPeacockMesh(
  fanTex: THREE.CanvasTexture
): {
  root: THREE.Group;
  headGroup: THREE.Group;
  tailFan: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const root = new THREE.Group();
  const neckBlueMat = new THREE.MeshStandardMaterial({
    color: 0x0a4ea8,
    roughness: 0.32,
    metalness: 0.35,
  });
  const bodyTealMat = new THREE.MeshStandardMaterial({
    color: 0x0e7490,
    roughness: 0.42,
    metalness: 0.22,
  });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xb08a56, roughness: 0.75 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.48 });
  const fanMat = new THREE.MeshBasicMaterial({
    map: fanTex,
    transparent: true,
    alphaTest: 0.12,
    side: THREE.DoubleSide,
  });

  // Plump teardrop torso
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.32, 10, 8), bodyTealMat);
  body.scale.set(0.86, 0.85, 1.38);
  body.position.set(0, 0.56, 0);
  body.castShadow = true;
  root.add(body);

  // Legs
  const legGeo = new THREE.CylinderGeometry(0.028, 0.024, 0.42, 6);
  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.set(-0.11, 0.22, 0.04);
  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.set(0.11, 0.22, 0.04);
  root.add(leftLeg, rightLeg);

  // Slender royal blue neck & crested head
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.72, 0.34);
  root.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.125, 0.46, 8), neckBlueMat);
  neck.position.set(0, 0.2, 0.04);
  neck.rotation.x = 0.16;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 7), neckBlueMat);
  head.position.set(0, 0.45, 0.09);
  headGroup.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.032, 0.12, 5), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.43, 0.2);
  headGroup.add(beak);

  // Iconic three-plume royal crest
  for (let c = -1; c <= 1; c++) {
    const plume = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.006, 0.16, 4), beakMat);
    plume.position.set(c * 0.028, 0.58, 0.06);
    plume.rotation.z = c * -0.22;
    headGroup.add(plume);
    const tip = new THREE.Mesh(new THREE.SphereGeometry(0.018, 5, 5), bodyTealMat);
    tip.position.set(c * 0.045, 0.66, 0.06);
    headGroup.add(tip);
  }

  // Royal majestic fanned iridescent tail train (double-layered so full splendor gleams from every angle)
  const tailFan = new THREE.Group();
  tailFan.position.set(0, 0.68, -0.34);
  const fanPlaneMain = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 1.48), fanMat);
  fanPlaneMain.position.set(0, 0.56, -0.06);
  fanPlaneMain.rotation.x = -0.18;
  tailFan.add(fanPlaneMain);

  const fanPlaneInner = new THREE.Mesh(new THREE.PlaneGeometry(1.55, 1.12), fanMat);
  fanPlaneInner.position.set(0, 0.44, 0.04);
  fanPlaneInner.rotation.x = -0.28;
  tailFan.add(fanPlaneInner);
  root.add(tailFan);

  // Grander regal silhouette so royal peacocks stand out effortlessly around mahals & riverbanks
  root.scale.setScalar(1.28);

  return { root, headGroup, tailFan, leftLeg, rightLeg };
}

function createCraneMesh(): {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const root = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf6f6f2, roughness: 0.55 });
  const tipMat = new THREE.MeshStandardMaterial({ color: 0x2a2f36, roughness: 0.6 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xc26d48, roughness: 0.65 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xe68a2e, roughness: 0.48 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.24, 9, 7), whiteMat);
  body.scale.set(0.8, 0.78, 1.5);
  body.position.set(0, 0.78, 0);
  body.castShadow = true;
  root.add(body);

  const tailTip = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 6), tipMat);
  tailTip.rotation.x = -Math.PI / 2 - 0.28;
  tailTip.position.set(0, 0.75, -0.36);
  root.add(tailTip);

  const legGeo = new THREE.CylinderGeometry(0.022, 0.018, 0.72, 6);
  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.set(-0.08, 0.36, 0.02);
  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.set(0.08, 0.36, 0.02);
  root.add(leftLeg, rightLeg);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.9, 0.26);
  root.add(headGroup);

  const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.068, 0.62, 7), whiteMat);
  neck.position.set(0, 0.26, 0.08);
  neck.rotation.x = 0.22;
  headGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.085, 8, 7), whiteMat);
  head.position.set(0, 0.56, 0.16);
  headGroup.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.28, 5), beakMat);
  beak.rotation.x = Math.PI / 2 + 0.08;
  beak.position.set(0, 0.54, 0.34);
  headGroup.add(beak);

  return { root, headGroup, leftLeg, rightLeg };
}

function createStandingDoveMesh(): {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftLeg: THREE.Mesh;
  rightLeg: THREE.Mesh;
} {
  const root = new THREE.Group();
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf4f2ee, roughness: 0.58 });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xd9a13b, roughness: 0.5 });
  const legMat = new THREE.MeshStandardMaterial({ color: 0xc26d62, roughness: 0.6 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 7), whiteMat);
  body.scale.set(0.84, 0.85, 1.38);
  body.position.set(0, 0.18, 0);
  body.castShadow = true;
  root.add(body);

  const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.026, 0.22), whiteMat);
  tail.position.set(0, 0.17, -0.2);
  tail.rotation.x = 0.2;
  root.add(tail);

  const legGeo = new THREE.CylinderGeometry(0.012, 0.01, 0.12, 5);
  const leftLeg = new THREE.Mesh(legGeo, legMat);
  leftLeg.position.set(-0.045, 0.06, 0.02);
  const rightLeg = new THREE.Mesh(legGeo, legMat);
  rightLeg.position.set(0.045, 0.06, 0.02);
  root.add(leftLeg, rightLeg);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.26, 0.14);
  root.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.072, 8, 6), whiteMat);
  head.position.set(0, 0.04, 0.02);
  headGroup.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.02, 0.065, 5), beakMat);
  beak.rotation.x = Math.PI / 2;
  beak.position.set(0, 0.03, 0.1);
  headGroup.add(beak);

  return { root, headGroup, leftLeg, rightLeg };
}

function createSwanMesh(isGolden = false): {
  root: THREE.Group;
  neckGroup: THREE.Group;
} {
  const root = new THREE.Group();
  const bodyMat = new THREE.MeshStandardMaterial({
    color: isGolden ? 0xf7e4a8 : 0xfbfaf6,
    roughness: isGolden ? 0.35 : 0.48,
    metalness: isGolden ? 0.25 : 0.04,
  });
  const beakMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.45 });

  const body = new THREE.Mesh(new THREE.SphereGeometry(0.42, 10, 8), bodyMat);
  body.scale.set(0.92, 0.62, 1.48);
  body.position.set(0, 0.14, 0);
  root.add(body);

  // Gracefully raised folded wings
  [-1, 1].forEach((side) => {
    const wing = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 7), bodyMat);
    wing.scale.set(0.36, 0.85, 1.38);
    wing.position.set(side * 0.26, 0.36, -0.08);
    wing.rotation.z = side * -0.26;
    root.add(wing);
  });

  // Curved swan S-neck
  const neckGroup = new THREE.Group();
  neckGroup.position.set(0, 0.26, 0.48);
  root.add(neckGroup);

  const curve = new THREE.CatmullRomCurve3([
    new THREE.Vector3(0, 0, 0),
    new THREE.Vector3(0, 0.28, 0.12),
    new THREE.Vector3(0, 0.62, -0.02),
    new THREE.Vector3(0, 0.84, 0.14),
  ]);
  const neck = new THREE.Mesh(new THREE.TubeGeometry(curve, 12, 0.075, 7, false), bodyMat);
  neckGroup.add(neck);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.105, 8, 7), bodyMat);
  head.position.set(0, 0.84, 0.18);
  neckGroup.add(head);

  const beak = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.15, 5), beakMat);
  beak.rotation.x = Math.PI / 2 + 0.12;
  beak.position.set(0, 0.81, 0.31);
  neckGroup.add(beak);

  return { root, neckGroup };
}

function createRabbitMesh(furColor: number): {
  root: THREE.Group;
  headGroup: THREE.Group;
  leftEar: THREE.Mesh;
  rightEar: THREE.Mesh;
} {
  const root = new THREE.Group();
  const furMat = new THREE.MeshStandardMaterial({
    color: furColor,
    roughness: 0.88,
    metalness: 0.0,
  });
  const pinkMat = new THREE.MeshStandardMaterial({ color: 0xf4a5b8, roughness: 0.65 });
  const tailMat = new THREE.MeshStandardMaterial({ color: 0xfbf8f2, roughness: 0.92 });
  const eyeMat = new THREE.MeshBasicMaterial({ color: 0x1a1412 });

  // Plump rounded rabbit body & strong hind haunches
  const body = new THREE.Mesh(new THREE.SphereGeometry(0.21, 9, 8), furMat);
  body.scale.set(0.9, 0.82, 1.32);
  body.position.set(0, 0.21, 0);
  body.castShadow = true;
  root.add(body);

  [-1, 1].forEach((side) => {
    const haunch = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 7), furMat);
    haunch.scale.set(0.75, 0.92, 1.15);
    haunch.position.set(side * 0.13, 0.16, -0.14);
    root.add(haunch);

    const hindFoot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.21), furMat);
    hindFoot.position.set(side * 0.14, 0.03, -0.08);
    root.add(hindFoot);

    const frontPaw = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.035, 0.16, 6), furMat);
    frontPaw.position.set(side * 0.09, 0.08, 0.18);
    root.add(frontPaw);
  });

  // Fluffy cotton-ball tail
  const tail = new THREE.Mesh(new THREE.SphereGeometry(0.085, 7, 6), tailMat);
  tail.position.set(0, 0.21, -0.3);
  root.add(tail);

  // Cute articulated head with pink nose, dark bright eyes & long twitchy ears
  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.34, 0.22);
  root.add(headGroup);

  const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 9, 8), furMat);
  head.scale.set(0.96, 0.88, 1.08);
  head.castShadow = true;
  headGroup.add(head);

  const nose = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 5), pinkMat);
  nose.position.set(0, -0.01, 0.155);
  headGroup.add(nose);

  [-1, 1].forEach((side) => {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.02, 6, 6), eyeMat);
    eye.position.set(side * 0.078, 0.036, 0.11);
    headGroup.add(eye);
  });

  const makeEar = (side: -1 | 1) => {
    const ear = new THREE.Mesh(new THREE.CapsuleGeometry(0.038, 0.21, 5, 8), furMat);
    ear.scale.set(0.75, 1.0, 0.45);
    ear.position.set(side * 0.068, 0.22, -0.02);
    ear.rotation.z = side * -0.14;
    ear.rotation.x = -0.18;
    const inner = new THREE.Mesh(new THREE.PlaneGeometry(0.04, 0.17), pinkMat);
    inner.position.set(0, 0.01, 0.022);
    ear.add(inner);
    return ear;
  };

  const leftEar = makeEar(-1);
  const rightEar = makeEar(1);
  headGroup.add(leftEar, rightEar);

  return { root, headGroup, leftEar, rightEar };
}

export function buildWildlifeSystem(isMobile: boolean): WildlifeSystem {
  const group = new THREE.Group();
  group.name = 'AyodhyaWildlifeSystem';
  const rand = makeSeededRand(90210);

  const countsBySpecies: Record<BirdSpecies, number> = {
    PEACOCK: 0,
    SWAN: 0,
    CRANE: 0,
    EAGLE: 0,
    PARROT: 0,
    DOVE: 0,
    SPARROW: 0,
  };

  const sharedMats = {
    eagleBody: new THREE.MeshStandardMaterial({ color: 0x5b3b24, roughness: 0.72 }),
    eagleTip: new THREE.MeshStandardMaterial({ color: 0x2f1e12, roughness: 0.78 }),
    parrotBody: new THREE.MeshStandardMaterial({ color: 0x16a34a, roughness: 0.48 }),
    parrotWing: new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.45 }),
    doveBody: new THREE.MeshStandardMaterial({ color: 0xf7f5f0, roughness: 0.56 }),
    sparrowBody: new THREE.MeshStandardMaterial({ color: 0x8b6745, roughness: 0.7 }),
    beakGold: new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.46 }),
    beakRed: new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.45 }),
    eyeDark: new THREE.MeshBasicMaterial({ color: 0x17120e }),
  };

  const fanTex = makePeacockFanTexture();

  const flyingBirds: FlyingBirdEntity[] = [];
  const groundBirds: GroundBirdEntity[] = [];
  const swans: SwanEntity[] = [];
  const rabbits: RabbitEntity[] = [];

  const spawnFlying = (
    species: 'EAGLE' | 'PARROT' | 'DOVE' | 'SPARROW',
    cx: number,
    cz: number,
    baseY: number,
    radiusX: number,
    radiusZ: number,
    angSpeed: number
  ) => {
    const mesh = createFlyingBirdMesh(species, sharedMats);
    const angle = rand() * Math.PI * 2;
    const x = cx + Math.cos(angle) * radiusX;
    const z = cz + Math.sin(angle) * radiusZ;
    mesh.root.position.set(x, baseY, z);
    group.add(mesh.root);
    flyingBirds.push({
      species,
      root: mesh.root,
      leftWing: mesh.leftWing,
      rightWing: mesh.rightWing,
      centerX: cx,
      centerZ: cz,
      baseY,
      radiusX,
      radiusZ,
      angle,
      angSpeed,
      flapSpeed: species === 'EAGLE' ? 3.2 : species === 'PARROT' ? 11.5 : species === 'DOVE' ? 9.5 : 14.5,
      flapAmp: species === 'EAGLE' ? 0.42 : 0.78,
      bobAmp: species === 'EAGLE' ? 1.8 : 0.9,
      phase: rand() * Math.PI * 2,
      glideFreq: species === 'EAGLE' ? 0.45 : 0.85,
      prevX: x,
      prevZ: z,
    });
    countsBySpecies[species]++;
  };

  // 1. Soaring Eagles / Hawks above Ayodhya, lush mountains & the 2 km sky sanctuary
  const eagleCount = isMobile ? 6 : 10;
  for (let i = 0; i < eagleCount; i++) {
    if (i < 3) {
      spawnFlying('EAGLE', 0, -10 + i * 24, 34 + rand() * 18, 42 + rand() * 34, 36 + rand() * 28, (rand() > 0.5 ? 1 : -1) * (0.22 + rand() * 0.14));
    } else if (i < 6) {
      const side = i % 2 === 0 ? -1 : 1;
      spawnFlying('EAGLE', side * 260, -180 + rand() * 260, 72 + rand() * 34, 65 + rand() * 40, 55 + rand() * 35, 0.2 + rand() * 0.12);
    } else {
      spawnFlying('EAGLE', HANUMAN_ISLAND_SPEC.centerX - 180 + rand() * 380, HANUMAN_ISLAND_SPEC.centerZ + (rand() - 0.5) * 90, HANUMAN_ISLAND_SPEC.deckY + 46 + rand() * 32, 68 + rand() * 45, 42 + rand() * 25, (rand() > 0.5 ? 1 : -1) * 0.22);
    }
  }

  // 2. Emerald Green Parrots darting in cheerful flocks around Ayodhya trees & courtyard
  const parrotCount = isMobile ? 10 : 18;
  for (let i = 0; i < parrotCount; i++) {
    const sky = i >= parrotCount - 4;
    const cx = sky ? HANUMAN_ISLAND_SPEC.centerX - 240 + (i % 4) * 140 : (rand() - 0.5) * 85;
    const cz = sky ? HANUMAN_ISLAND_SPEC.centerZ + (rand() - 0.5) * 60 : -20 + rand() * 90;
    const by = sky ? HANUMAN_ISLAND_SPEC.deckY + 11 + rand() * 12 : 9.5 + rand() * 9.5;
    spawnFlying('PARROT', cx, cz, by, 14 + rand() * 16, 12 + rand() * 14, (i % 2 === 0 ? 1 : -1) * (0.55 + rand() * 0.35));
  }

  // 3. White Doves soaring peacefully around temple spires & courtyard roofs
  const skyDoveCount = isMobile ? 8 : 14;
  for (let i = 0; i < skyDoveCount; i++) {
    const sky = i >= skyDoveCount - 4;
    const cx = sky ? 1315 : (i % 2 === 0 ? -12 : 12);
    const cz = sky ? 40 : -34 + (i % 4) * 18;
    const by = sky ? HANUMAN_ISLAND_SPEC.deckY + 22 + rand() * 14 : 11 + rand() * 10;
    spawnFlying('DOVE', cx, cz, by, 16 + rand() * 18, 14 + rand() * 15, (rand() > 0.5 ? 1 : -1) * (0.38 + rand() * 0.22));
  }

  // 4. Lively Sparrows / Songbirds flitting near village gardens & mountain cherry bushes
  const sparrowCount = isMobile ? 10 : 18;
  for (let i = 0; i < sparrowCount; i++) {
    const inMtn = i % 3 === 0;
    const cx = inMtn ? (rand() > 0.5 ? 1 : -1) * (150 + rand() * 180) : (rand() - 0.5) * 64;
    const cz = inMtn ? -210 + rand() * 240 : 4 + rand() * 56;
    const groundY = Math.max(RIVER_SURFACE_Y + 1, groundHeightAt(cx, cz));
    spawnFlying('SPARROW', cx, cz, groundY + 4.5 + rand() * 4.5, 9 + rand() * 9, 8 + rand() * 8, (rand() > 0.5 ? 1 : -1) * (0.72 + rand() * 0.35));
  }

  // 5. Royal Peacocks strutting near ALL Mahals (Royal Palace, Sabha, Temples, Hanuman Garh) & along Sarayu Nadi
  const peacockSpots: Array<[number, number, boolean]> = [
    // Ayodhya Courtyard & Central Plaza
    [-12, 14, false], [12, 16, false], [-9, 32, false], [13, 38, false],
    // Sabha Hall Forecourt & Flanking Royal Palace (Mahal) Lawns
    [-14, -64, false], [14, -64, false], [-18, -78, false], [18, -78, false],
    [-21, -96, false], [21, -96, false], [-22, -112, false], [22, -112, false],
    [-14, -124, false], [14, -124, false],
    // Ram / East Temple Plaza & West Temple Grounds
    [18, -16, false], [24, -24, false], [20, -34, false],
    [-58, -42, false], [-68, -48, false],
    // Hanuman Garh Castle & Sky Sanctuary Gardens (2 km floating island)
    [1246, 12, true], [1262, 68, true], [1292, 14, true], [1295, 64, true],
    [1342, 12, true], [1365, 66, true], [1386, 14, true], [1394, 60, true],
  ];
  // Guaranteed peacock pairs right along BOTH banks & ghats of Sarayu Nadi (z = -84 .. +104)
  const sarayuPeacockZs = [-84, -56, -32, -8, 16, 42, 68, 96];
  for (let i = 0; i < sarayuPeacockZs.length; i++) {
    const rz = sarayuPeacockZs[i];
    const side = i % 2 === 0 ? -1 : 1;
    const rx = riverCenterX(rz) + side * (riverHalfWidth(rz) + 3.4);
    peacockSpots.push([rx, rz, false]);
    // Opposite bank companion on key scenic ghats
    if (i % 2 === 1) {
      const oppX = riverCenterX(rz) - side * (riverHalfWidth(rz) + 3.6);
      peacockSpots.push([oppX, rz + 2.5, false]);
    }
  }

  const peacockIndices = isMobile
    ? peacockSpots.filter((_, idx) => idx % 2 === 0 || idx >= peacockSpots.length - 8)
    : peacockSpots;
  for (let i = 0; i < peacockIndices.length; i++) {
    const [px, pz, onSky] = peacockIndices[i];
    const pMesh = createPeacockMesh(fanTex);
    const y = onSky ? HANUMAN_ISLAND_SPEC.deckY : Math.max(RIVER_SURFACE_Y + 0.18, groundHeightAt(px, pz));
    pMesh.root.position.set(px, y, pz);
    group.add(pMesh.root);
    groundBirds.push({
      species: 'PEACOCK',
      root: pMesh.root,
      headGroup: pMesh.headGroup,
      tailFan: pMesh.tailFan,
      leftLeg: pMesh.leftLeg,
      rightLeg: pMesh.rightLeg,
      x: px,
      y,
      z: pz,
      homeX: px,
      homeZ: pz,
      homeRadius: 5.5,
      targetX: px + (rand() - 0.5) * 5,
      targetZ: pz + (rand() - 0.5) * 5,
      yaw: rand() * Math.PI * 2,
      walkPhase: rand() * 6,
      pauseTimer: rand() * 2.5,
      speed: 1.0,
      onSkyIsland: onSky,
    });
    countsBySpecies.PEACOCK++;
  }

  // 6. Standing Courtyard Doves gently pecking around Ayodhya plaza
  const groundDoveSpots: Array<[number, number]> = [
    [-5.5, 12], [5.8, 10], [-7.2, 22], [7.5, 25], [-4.5, -18], [5.2, -20],
  ];
  for (let i = 0; i < (isMobile ? 4 : groundDoveSpots.length); i++) {
    const [dx, dz] = groundDoveSpots[i];
    const dMesh = createStandingDoveMesh();
    const y = groundHeightAt(dx, dz);
    dMesh.root.position.set(dx, y, dz);
    group.add(dMesh.root);
    groundBirds.push({
      species: 'DOVE',
      root: dMesh.root,
      headGroup: dMesh.headGroup,
      leftLeg: dMesh.leftLeg,
      rightLeg: dMesh.rightLeg,
      x: dx,
      y,
      z: dz,
      homeX: dx,
      homeZ: dz,
      homeRadius: 4.0,
      targetX: dx + (rand() - 0.5) * 3,
      targetZ: dz + (rand() - 0.5) * 3,
      yaw: rand() * Math.PI * 2,
      walkPhase: rand() * 6,
      pauseTimer: rand() * 2.0,
      speed: 0.72,
      onSkyIsland: false,
    });
    countsBySpecies.DOVE++;
  }

  // 7. Elegant White Cranes wading along shallow Sarayu riverbanks
  const craneZList = isMobile ? [-32, -6, 18, 42] : [-58, -32, -10, 12, 34, 58, 84];
  for (let i = 0; i < craneZList.length; i++) {
    const cz = craneZList[i];
    const side = i % 2 === 0 ? -1 : 1;
    const cx = riverCenterX(cz) + side * (riverHalfWidth(cz) - 1.1);
    const y = Math.max(RIVER_SURFACE_Y - 0.14, groundHeightAt(cx, cz));
    const cMesh = createCraneMesh();
    cMesh.root.position.set(cx, y, cz);
    group.add(cMesh.root);
    groundBirds.push({
      species: 'CRANE',
      root: cMesh.root,
      headGroup: cMesh.headGroup,
      leftLeg: cMesh.leftLeg,
      rightLeg: cMesh.rightLeg,
      x: cx,
      y,
      z: cz,
      homeX: cx,
      homeZ: cz,
      homeRadius: 4.5,
      targetX: cx,
      targetZ: cz + (rand() - 0.5) * 5,
      yaw: rand() * Math.PI * 2,
      walkPhase: rand() * 6,
      pauseTimer: 1.5 + rand() * 2.5,
      speed: 0.65,
      onSkyIsland: false,
    });
    countsBySpecies.CRANE++;
  }

  // 8. Graceful White & Golden Swans gliding on the Sarayu River & Sky Island Lotus Pools
  const riverSwanCount = isMobile ? 6 : 10;
  for (let i = 0; i < riverSwanCount; i++) {
    const sMesh = createSwanMesh(i % 4 === 0);
    const z = -90 + i * 22;
    const xOff = (rand() - 0.5) * 8.5;
    sMesh.root.position.set(riverCenterX(z) + xOff, RIVER_SURFACE_Y + 0.04, z);
    group.add(sMesh.root);
    swans.push({
      root: sMesh.root,
      neckGroup: sMesh.neckGroup,
      z,
      xOffset: xOff,
      dir: i % 2 === 0 ? 1 : -1,
      speed: 1.05 + rand() * 0.45,
      phase: rand() * Math.PI * 2,
      zMin: -115,
      zMax: 120,
      surfaceY: RIVER_SURFACE_Y + 0.04,
    });
    countsBySpecies.SWAN++;
  }
  // Twin lotus pool swans on the 2 km sky sanctuary
  const poolSwans: Array<[number, number, boolean]> = [
    [1315 - 32, 40 - 38, false],
    [1315 + 32, 40 + 38, true],
  ];
  poolSwans.forEach(([sx, sz, gold], idx) => {
    const sMesh = createSwanMesh(gold);
    sMesh.root.position.set(sx, HANUMAN_ISLAND_SPEC.deckY + 0.14, sz);
    group.add(sMesh.root);
    swans.push({
      root: sMesh.root,
      neckGroup: sMesh.neckGroup,
      z: sz,
      xOffset: 0,
      dir: idx === 0 ? 1 : -1,
      speed: 0.72,
      phase: idx * 2.1,
      zMin: sz - 6,
      zMax: sz + 6,
      surfaceY: HANUMAN_ISLAND_SPEC.deckY + 0.14,
      fixedX: sx,
    });
    countsBySpecies.SWAN++;
  });

  // 9. Adorable Hopping Rabbits (4 natural fur coats!) in Ayodhya gardens, lush mountains & sky island
  const rabbitCoats = [0xf7f5f0, 0x9b6b43, 0xd8b888, 0xb8b2a8];
  const rabbitSeeds: Array<[number, number, boolean]> = [
    // Ayodhya Village & Courtyard grassy edges
    [-16, 12, false], [-18, 22, false], [16, 18, false], [15, 32, false],
    [-14, 38, false], [11, 48, false], [-17, -14, false], [15, -18, false],
    [-12, -32, false], [13, -38, false], [-22, 28, false], [19, 36, false],
    // Lush Mountain Meadows near grass & cherry plants
    [-145, -180, false], [-160, -210, false], [-132, -165, false],
    [165, -220, false], [182, -195, false], [-220, -140, false],
    [225, -155, false], [-195, -90, false], [210, -85, false],
    [-250, -60, false], [248, -42, false], [-180, 65, false],
    // 2 km Hanuman Sky Sanctuary meadows
    [920, 12, true], [965, 68, true], [1140, 22, true],
    [1185, 62, true], [1425, 18, true], [1460, 64, true],
  ];
  const rabbitLimit = isMobile ? 18 : rabbitSeeds.length;
  for (let i = 0; i < rabbitLimit; i++) {
    const [rx, rz, onSky] = rabbitSeeds[i];
    if (onSky) {
      const hw = getHanumanIslandHalfWidthAtX(rx);
      if (Math.abs(rz - HANUMAN_ISLAND_SPEC.centerZ) > hw - 8) continue;
    }
    const coat = rabbitCoats[i % rabbitCoats.length];
    const rMesh = createRabbitMesh(coat);
    const scale = 0.88 + rand() * 0.28;
    rMesh.root.scale.setScalar(scale);
    const y = onSky ? HANUMAN_ISLAND_SPEC.deckY : Math.max(RIVER_SURFACE_Y + 0.15, groundHeightAt(rx, rz));
    rMesh.root.position.set(rx, y, rz);
    group.add(rMesh.root);

    rabbits.push({
      root: rMesh.root,
      headGroup: rMesh.headGroup,
      leftEar: rMesh.leftEar,
      rightEar: rMesh.rightEar,
      x: rx,
      y,
      z: rz,
      homeX: rx,
      homeZ: rz,
      homeRadius: onSky ? 16 : 9.5,
      targetX: rx + (rand() - 0.5) * 6,
      targetZ: rz + (rand() - 0.5) * 6,
      yaw: rand() * Math.PI * 2,
      hopPhase: rand() * 6,
      pauseTimer: rand() * 2.2,
      isHopping: rand() > 0.4,
      scaredTimer: 0,
      speed: 2.1 + rand() * 0.65,
      scale,
      onSkyIsland: onSky,
      phase: rand() * Math.PI * 2,
    });
  }

  let nextCallSec = 6.0;

  return {
    group,
    birdCount: flyingBirds.length + groundBirds.length + swans.length,
    rabbitCount: rabbits.length,
    countsBySpecies,
    update(dt, elapsed, playerX, playerY, playerZ, isDaylight, onBirdCall) {
      // Periodic gentle ambient bird calls near the player
      if (onBirdCall && elapsed >= nextCallSec) {
        const dayFactor = isDaylight > 0.25 ? 1.0 : 0.3;
        nextCallSec = elapsed + (isDaylight > 0.25 ? 7.5 + Math.random() * 8.5 : 18 + Math.random() * 14);
        const r = Math.random();
        if (playerY > HANUMAN_ISLAND_SPEC.deckY - 12 || r < 0.2) {
          onBirdCall('EAGLE', 0.45 * dayFactor);
        } else if (r < 0.45 && Math.hypot(playerX, playerZ) < 120) {
          onBirdCall('PEACOCK', 0.58 * dayFactor);
        } else if (r < 0.72 && Math.hypot(playerX, playerZ) < 100) {
          onBirdCall('DOVE', 0.52 * dayFactor);
        } else {
          onBirdCall('CHIRP', 0.62 * dayFactor);
        }
      }

      // 1. Update soaring & flocking birds
      for (let i = 0; i < flyingBirds.length; i++) {
        const b = flyingBirds[i];
        b.angle += b.angSpeed * dt;
        const x = b.centerX + Math.cos(b.angle) * b.radiusX;
        const z = b.centerZ + Math.sin(b.angle) * b.radiusZ;
        const y = b.baseY + Math.sin(elapsed * 0.9 + b.phase) * b.bobAmp;
        const dx = x - b.prevX;
        const dz = z - b.prevZ;
        b.prevX = x;
        b.prevZ = z;
        b.root.position.set(x, y, z);
        if (dx * dx + dz * dz > 1e-6) {
          b.root.rotation.y = Math.atan2(dx, dz);
        }
        // Subtle wing banking on curves
        b.root.rotation.z = (b.angSpeed > 0 ? 1 : -1) * (b.species === 'EAGLE' ? 0.24 : 0.14);

        const glideFactor =
          b.species === 'EAGLE'
            ? Math.sin(elapsed * b.glideFreq + b.phase) > -0.15
              ? 0.08
              : 1.0
            : 0.35 + 0.65 * (Math.sin(elapsed * b.glideFreq + b.phase) > -0.35 ? 1 : 0);
        const flap = Math.sin(elapsed * b.flapSpeed + b.phase) * b.flapAmp * glideFactor;
        b.leftWing.rotation.z = flap;
        b.rightWing.rotation.z = -flap;
      }

      // 2. Update ground birds (Peacocks, Cranes, Courtyard Doves)
      for (let i = 0; i < groundBirds.length; i++) {
        const b = groundBirds[i];
        const dSq = (b.x - playerX) * (b.x - playerX) + (b.z - playerZ) * (b.z - playerZ);
        if (dSq > 19600) continue; // > 140 m skip animation for speed

        if (b.pauseTimer > 0) {
          b.pauseTimer -= dt;
          b.headGroup.rotation.x =
            b.species === 'DOVE'
              ? Math.max(0, Math.sin(elapsed * 7.5 + i)) * 0.45
              : Math.sin(elapsed * 1.4 + i) * 0.12;
          b.headGroup.rotation.y = Math.sin(elapsed * 1.1 + i * 1.7) * 0.38;
          b.leftLeg.rotation.x = 0;
          b.rightLeg.rotation.x = 0;
          if (b.tailFan) {
            b.tailFan.rotation.x = -0.1 + Math.sin(elapsed * 1.6 + i) * 0.06;
            b.tailFan.rotation.z = Math.sin(elapsed * 2.1 + i) * 0.04;
          }
          if (b.pauseTimer <= 0) {
            const ang = Math.random() * Math.PI * 2;
            const r = Math.random() * b.homeRadius;
            b.targetX = b.homeX + Math.cos(ang) * r;
            b.targetZ = b.homeZ + Math.sin(ang) * r;
          }
          continue;
        }

        const dx = b.targetX - b.x;
        const dz = b.targetZ - b.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.45) {
          b.pauseTimer = 1.8 + Math.random() * 3.0;
          continue;
        }
        const dirX = dx / dist;
        const dirZ = dz / dist;
        b.x += dirX * b.speed * dt;
        b.z += dirZ * b.speed * dt;
        b.yaw = Math.atan2(dirX, dirZ);
        const surfY = b.onSkyIsland
          ? HANUMAN_ISLAND_SPEC.deckY
          : b.species === 'CRANE'
          ? Math.max(RIVER_SURFACE_Y - 0.14, groundHeightAt(b.x, b.z))
          : groundHeightAt(b.x, b.z);
        b.y = surfY;
        b.walkPhase += dt * (b.species === 'DOVE' ? 11 : 6.5);
        b.root.position.set(b.x, b.y, b.z);
        b.root.rotation.y = b.yaw;
        b.leftLeg.rotation.x = Math.sin(b.walkPhase) * 0.42;
        b.rightLeg.rotation.x = -Math.sin(b.walkPhase) * 0.42;
        b.headGroup.rotation.x = Math.sin(b.walkPhase * 2) * 0.09;
        if (b.tailFan) {
          b.tailFan.rotation.x = -0.18 + Math.sin(b.walkPhase) * 0.04;
        }
      }

      // 3. Update gliding Swans on Sarayu River & Sky Island lotus pools
      for (let i = 0; i < swans.length; i++) {
        const s = swans[i];
        s.z += s.dir * s.speed * dt;
        if (s.z > s.zMax) s.dir = -1;
        if (s.z < s.zMin) s.dir = 1;
        const x =
          s.fixedX !== undefined
            ? s.fixedX + Math.sin(elapsed * 0.4 + s.phase) * 2.2
            : riverCenterX(s.z) + s.xOffset + Math.sin(elapsed * 0.35 + s.phase) * 1.4;
        const bob = Math.sin(elapsed * 1.8 + s.phase) * 0.04;
        s.root.position.set(x, s.surfaceY + bob, s.z);
        s.root.rotation.y = s.dir > 0 ? 0 : Math.PI;
        s.neckGroup.rotation.x = Math.sin(elapsed * 1.1 + s.phase) * 0.08;
      }

      // 4. Update hopping Rabbits (playful arcs + scatter if player gets close)
      for (let i = 0; i < rabbits.length; i++) {
        const r = rabbits[i];
        const dxP = r.x - playerX;
        const dzP = r.z - playerZ;
        const dSq = dxP * dxP + dzP * dzP;
        if (dSq > 22500) continue; // > 150 m skip

        const nearPlayer = dSq < 32.0 && Math.abs(r.y - playerY) < 4.5;
        if (nearPlayer && r.scaredTimer <= 0) {
          r.scaredTimer = 2.4;
          r.isHopping = true;
          const pDist = Math.max(0.1, Math.sqrt(dSq));
          r.targetX = r.x + (dxP / pDist) * 7.5;
          r.targetZ = r.z + (dzP / pDist) * 7.5;
        }
        if (r.scaredTimer > 0) r.scaredTimer -= dt;

        // Ear wiggle always adds life
        r.leftEar.rotation.x = -0.18 + Math.sin(elapsed * 4.5 + r.phase) * 0.1;
        r.rightEar.rotation.x = -0.18 + Math.sin(elapsed * 4.5 + r.phase + 0.7) * 0.1;

        if (!r.isHopping) {
          r.pauseTimer -= dt;
          r.headGroup.rotation.y = Math.sin(elapsed * 2.2 + r.phase) * 0.42;
          r.headGroup.rotation.x = 0.06 + Math.sin(elapsed * 1.8 + r.phase) * 0.08;
          if (r.pauseTimer <= 0) {
            r.isHopping = true;
            const ang = Math.random() * Math.PI * 2;
            const rad = 2.0 + Math.random() * r.homeRadius;
            r.targetX = r.homeX + Math.cos(ang) * rad;
            r.targetZ = r.homeZ + Math.sin(ang) * rad;
          }
          continue;
        }

        const dx = r.targetX - r.x;
        const dz = r.targetZ - r.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 0.5) {
          r.isHopping = false;
          r.pauseTimer = 1.6 + Math.random() * 3.2;
          r.hopPhase = 0;
          const gY = r.onSkyIsland
            ? HANUMAN_ISLAND_SPEC.deckY
            : Math.max(RIVER_SURFACE_Y + 0.15, groundHeightAt(r.x, r.z));
          r.root.position.set(r.x, gY, r.z);
          continue;
        }

        const spd = r.scaredTimer > 0 ? r.speed * 1.85 : r.speed;
        const dirX = dx / dist;
        const dirZ = dz / dist;
        const nx = r.x + dirX * spd * dt;
        const nz = r.z + dirZ * spd * dt;
        if (r.onSkyIsland) {
          const hw = getHanumanIslandHalfWidthAtX(nx);
          if (Math.abs(nz - HANUMAN_ISLAND_SPEC.centerZ) > hw - 4) {
            r.targetX = r.homeX;
            r.targetZ = r.homeZ;
          } else {
            r.x = nx;
            r.z = nz;
          }
        } else {
          const rDist = Math.abs(nx - riverCenterX(nz));
          if (rDist > riverHalfWidth(nz) + 2.2) {
            r.x = nx;
            r.z = nz;
          } else {
            r.targetX = r.homeX;
            r.targetZ = r.homeZ;
          }
        }

        r.hopPhase += dt * (r.scaredTimer > 0 ? 11.5 : 8.2);
        const hopArc = Math.max(0, Math.sin(r.hopPhase)) * (r.scaredTimer > 0 ? 0.52 : 0.34);
        const groundY = r.onSkyIsland
          ? HANUMAN_ISLAND_SPEC.deckY
          : Math.max(RIVER_SURFACE_Y + 0.15, groundHeightAt(r.x, r.z));
        r.y = groundY + hopArc;
        r.yaw = Math.atan2(dirX, dirZ);
        r.root.position.set(r.x, r.y, r.z);
        r.root.rotation.y = r.yaw;
        r.root.rotation.x = Math.cos(r.hopPhase) * -0.18;
      }
    },
  };
}
