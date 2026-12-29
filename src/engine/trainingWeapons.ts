import * as THREE from 'three';
import { TrainingWeaponId } from '../types/world';

export interface TrainingWeaponSpec {
  id: TrainingWeaponId;
  name: string;
  shortName: string;
  category: string;
  accentHex: string;
  colorHex: number;
  damageMult: number;
  description: string;
  handRotX: number;
  handRotZ: number;
  handPosY: number;
  handScale: number;
}

export const TRAINING_WEAPON_ORDER: readonly TrainingWeaponId[] = [
  'GADA',
  'BHALA',
  'KHADGA',
  'PARASHU',
  'TRISHUL',
  'TALWAR',
] as const;

export const TRAINING_WEAPON_SPECS: Record<TrainingWeaponId, TrainingWeaponSpec> = {
  GADA: {
    id: 'GADA',
    name: 'Vajra Gada',
    shortName: 'Gada',
    category: 'Heavy Mace',
    accentHex: '#F59E0B',
    colorHex: 0xf59e0b,
    damageMult: 1.55,
    description: 'Massive fluted golden mace forged for crushing strikes.',
    handRotX: Math.PI * 0.44,
    handRotZ: 0,
    handPosY: -0.29,
    handScale: 0.92,
  },
  BHALA: {
    id: 'BHALA',
    name: 'Surya Bhala',
    shortName: 'Bhala',
    category: 'Royal Spear',
    accentHex: '#FB7185',
    colorHex: 0xe11d48,
    damageMult: 1.25,
    description: 'Longbalanced leaf-bladed spear with swift piercing reach.',
    handRotX: Math.PI * 0.46,
    handRotZ: 0,
    handPosY: -0.28,
    handScale: 0.88,
  },
  KHADGA: {
    id: 'KHADGA',
    name: 'Chandra Khadga',
    shortName: 'Khadga',
    category: 'Sacred Sword',
    accentHex: '#38BDF8',
    colorHex: 0x38bdf8,
    damageMult: 1.32,
    description: 'Crescent-edged celestial blade gleaming like moonlight.',
    handRotX: Math.PI * 0.46,
    handRotZ: 0,
    handPosY: -0.28,
    handScale: 0.98,
  },
  PARASHU: {
    id: 'PARASHU',
    name: 'Parashu Axe',
    shortName: 'Parashu',
    category: 'Battle Axe',
    accentHex: '#F97316',
    colorHex: 0xf97316,
    damageMult: 1.5,
    description: 'Broad curved war axe famed for shattering demon armor.',
    handRotX: Math.PI * 0.45,
    handRotZ: 0,
    handPosY: -0.28,
    handScale: 0.92,
  },
  TRISHUL: {
    id: 'TRISHUL',
    name: 'Rudra Trishul',
    shortName: 'Trishul',
    category: 'Divine Trident',
    accentHex: '#FACC15',
    colorHex: 0xfacc15,
    damageMult: 1.48,
    description: 'Three-pronged golden trident radiating sacred energy.',
    handRotX: Math.PI * 0.46,
    handRotZ: 0,
    handPosY: -0.28,
    handScale: 0.86,
  },
  TALWAR: {
    id: 'TALWAR',
    name: 'Dharma Talwar',
    shortName: 'Talwar',
    category: 'Royal Blade',
    accentHex: '#34D399',
    colorHex: 0x10b981,
    damageMult: 1.22,
    description: 'Agile royal sabre with emerald-inlaid disc guard.',
    handRotX: Math.PI * 0.47,
    handRotZ: 0,
    handPosY: -0.28,
    handScale: 1.0,
  },
};

/**
 * Builds a clean, distinctive 3D PBR weapon mesh oriented upright along +Y with grip at (0, 0, 0).
 * Uses standard Three.js materials only (zero custom shader vNormal risk).
 */
export function createTrainingWeaponMesh(id: TrainingWeaponId, scale = 1.0): THREE.Group {
  const g = new THREE.Group();
  g.name = `TrainingWeapon_${id}`;

  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xf0be4b,
    roughness: 0.24,
    metalness: 0.9,
  });
  const steelMat = new THREE.MeshStandardMaterial({
    color: 0xd4dde6,
    roughness: 0.2,
    metalness: 0.94,
  });
  const woodMat = new THREE.MeshStandardMaterial({
    color: 0x6b3e1f,
    roughness: 0.78,
    metalness: 0.04,
  });
  const crimsonMat = new THREE.MeshStandardMaterial({
    color: 0xb91c1c,
    roughness: 0.42,
    metalness: 0.3,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: TRAINING_WEAPON_SPECS[id].colorHex,
    emissive: TRAINING_WEAPON_SPECS[id].colorHex,
    emissiveIntensity: 0.26,
    roughness: 0.28,
    metalness: 0.65,
  });

  if (id === 'GADA') {
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.028, 0.34, 8), crimsonMat);
    grip.position.y = 0.04;
    g.add(grip);

    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.048, 8, 8), goldMat);
    pommel.position.y = -0.14;
    g.add(pommel);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.03, 0.78, 10), goldMat);
    shaft.position.y = 0.56;
    g.add(shaft);

    const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.034, 0.14, 10), goldMat);
    neck.position.y = 0.92;
    g.add(neck);

    const head = new THREE.Mesh(new THREE.SphereGeometry(0.165, 14, 12), goldMat);
    head.scale.set(1.0, 1.18, 1.0);
    head.position.y = 1.14;
    head.castShadow = true;
    g.add(head);

    const band = new THREE.Mesh(new THREE.TorusGeometry(0.168, 0.018, 6, 14), accentMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = 1.14;
    g.add(band);

    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.18, 8), goldMat);
    finial.position.y = 1.38;
    g.add(finial);
  } else if (id === 'BHALA') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.68, 8), woodMat);
    shaft.position.y = 0.54;
    shaft.castShadow = false;
    g.add(shaft);

    const butt = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.12, 6), goldMat);
    butt.rotation.x = Math.PI;
    butt.position.y = -0.34;
    g.add(butt);

    const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.042, 0.032, 0.14, 8), goldMat);
    collar.position.y = 1.36;
    g.add(collar);

    const blade = new THREE.Mesh(new THREE.ConeGeometry(0.072, 0.42, 4), steelMat);
    blade.scale.set(1.2, 1.0, 0.28);
    blade.position.y = 1.62;
    blade.castShadow = true;
    g.add(blade);

    const gem = new THREE.Mesh(new THREE.OctahedronGeometry(0.042, 0), accentMat);
    gem.position.y = 1.41;
    g.add(gem);
  } else if (id === 'KHADGA') {
    const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.038, 8, 8), goldMat);
    pommel.position.y = -0.11;
    g.add(pommel);

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.02, 0.19, 8), crimsonMat);
    hilt.position.y = 0.0;
    g.add(hilt);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.032, 0.045), goldMat);
    guard.position.y = 0.11;
    g.add(guard);

    const gem = new THREE.Mesh(new THREE.SphereGeometry(0.026, 8, 6), accentMat);
    gem.position.set(0, 0.11, 0.024);
    g.add(gem);

    const bladeLower = new THREE.Mesh(new THREE.BoxGeometry(0.056, 0.68, 0.014), steelMat);
    bladeLower.position.y = 0.46;
    bladeLower.castShadow = false;
    g.add(bladeLower);

    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.26, 4), steelMat);
    tip.scale.set(0.95, 1.0, 0.26);
    tip.position.y = 0.93;
    g.add(tip);
  } else if (id === 'PARASHU') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.028, 1.42, 8), woodMat);
    shaft.position.y = 0.52;
    shaft.castShadow = false;
    g.add(shaft);

    const socket = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.04, 0.24, 8), goldMat);
    socket.position.y = 1.08;
    g.add(socket);

    // Broad crescent axe blade
    const axeBody = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.024, 14, 1, false, -0.5, 2.2), steelMat);
    axeBody.rotation.z = Math.PI / 2;
    axeBody.rotation.y = Math.PI / 2;
    axeBody.position.set(0.11, 1.08, 0);
    axeBody.castShadow = false;
    g.add(axeBody);

    const edgeAccent = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.34, 0.03), accentMat);
    edgeAccent.position.set(0.22, 1.08, 0);
    g.add(edgeAccent);

    const topSpike = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.24, 6), goldMat);
    topSpike.position.y = 1.32;
    g.add(topSpike);
  } else if (id === 'TRISHUL') {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.025, 1.48, 8), goldMat);
    shaft.position.y = 0.5;
    shaft.castShadow = false;
    g.add(shaft);

    const crossbar = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.024, 8, 16, Math.PI), goldMat);
    crossbar.rotation.z = Math.PI;
    crossbar.position.y = 1.24;
    g.add(crossbar);

    // Center prong
    const midProng = new THREE.Mesh(new THREE.ConeGeometry(0.036, 0.42, 6), accentMat);
    midProng.position.y = 1.44;
    midProng.castShadow = false;
    g.add(midProng);

    // Side prongs
    [-0.16, 0.16].forEach((px) => {
      const sideProng = new THREE.Mesh(new THREE.ConeGeometry(0.026, 0.32, 6), goldMat);
      sideProng.position.set(px, 1.39, 0);
      sideProng.rotation.z = px > 0 ? -0.14 : 0.14;
      g.add(sideProng);
    });

    const collar = new THREE.Mesh(new THREE.SphereGeometry(0.052, 8, 8), crimsonMat);
    collar.position.y = 1.22;
    g.add(collar);
  } else {
    // TALWAR
    const pommelDisc = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.052, 0.02, 10), goldMat);
    pommelDisc.rotation.z = Math.PI / 2;
    pommelDisc.position.y = -0.12;
    g.add(pommelDisc);

    const hilt = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.022, 0.18, 8), accentMat);
    hilt.position.y = -0.01;
    g.add(hilt);

    const guard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.026, 0.05), goldMat);
    guard.position.y = 0.095;
    g.add(guard);

    const lowerBlade = new THREE.Mesh(new THREE.BoxGeometry(0.046, 0.44, 0.014), steelMat);
    lowerBlade.position.set(0.008, 0.32, 0);
    lowerBlade.rotation.z = -0.06;
    lowerBlade.castShadow = false;
    g.add(lowerBlade);

    const upperBlade = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.42, 0.012), steelMat);
    upperBlade.position.set(0.048, 0.72, 0);
    upperBlade.rotation.z = -0.18;
    upperBlade.castShadow = false;
    g.add(upperBlade);
  }

  g.scale.setScalar(scale);
  return g;
}

export interface TrainingWeaponStand {
  id: TrainingWeaponId;
  x: number;
  y: number;
  z: number;
  displayMesh: THREE.Group;
  ringMesh: THREE.Mesh;
}

export interface TrainingWeaponsWorld {
  group: THREE.Group;
  stands: TrainingWeaponStand[];
  update: (elapsedSec: number, ownedSet: ReadonlySet<TrainingWeaponId>) => void;
  findNearestStand: (px: number, py: number, pz: number, radius?: number) => TrainingWeaponStand | null;
}

/**
 * Places 6 glowing golden weapon pickup pedestals neatly inside the Astra-Shala Training Zone.
 */
export function buildTrainingWeaponsWorld(
  centerX: number,
  centerZ: number,
  baseY: number
): TrainingWeaponsWorld {
  const group = new THREE.Group();
  group.name = 'TrainingZoneWeaponStands';

  const plinthMat = new THREE.MeshStandardMaterial({
    color: 0xb9925c,
    roughness: 0.72,
    metalness: 0.14,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xe3b142,
    roughness: 0.3,
    metalness: 0.85,
  });

  // Two clean facing rows along the open sparring arena — unmistakable & easy to walk up to!
  const offsets: Array<[number, number]> = [
    [-4.2, -3.6],
    [0.0, -3.6],
    [4.2, -3.6],
    [-4.2, 3.6],
    [0.0, 3.6],
    [4.2, 3.6],
  ];

  const stands: TrainingWeaponStand[] = [];
  for (let i = 0; i < TRAINING_WEAPON_ORDER.length; i++) {
    const id = TRAINING_WEAPON_ORDER[i];
    const spec = TRAINING_WEAPON_SPECS[id];
    const [ox, oz] = offsets[i];
    const sx = centerX + ox;
    const sz = centerZ + oz;

    const standGroup = new THREE.Group();
    standGroup.position.set(sx, baseY, sz);
    group.add(standGroup);

    const base = new THREE.Mesh(new THREE.CylinderGeometry(0.66, 0.82, 0.36, 8), plinthMat);
    base.position.y = 0.18;
    base.receiveShadow = true;
    base.castShadow = true;
    standGroup.add(base);

    const topCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.62, 0.1, 8), trimMat);
    topCollar.position.y = 0.39;
    standGroup.add(topCollar);

    const ringMat = new THREE.MeshBasicMaterial({
      color: spec.colorHex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    });
    const ringMesh = new THREE.Mesh(new THREE.RingGeometry(0.88, 1.08, 28), ringMat);
    ringMesh.rotation.x = -Math.PI / 2;
    ringMesh.position.y = 0.16;
    standGroup.add(ringMesh);

    const displayMesh = createTrainingWeaponMesh(id, 1.15);
    displayMesh.position.set(0, 1.15, 0);
    displayMesh.rotation.z = 0.22;
    standGroup.add(displayMesh);

    stands.push({
      id,
      x: sx,
      y: baseY,
      z: sz,
      displayMesh,
      ringMesh,
    });
  }

  return {
    group,
    stands,
    update(elapsedSec, ownedSet) {
      for (let i = 0; i < stands.length; i++) {
        const st = stands[i];
        const owned = ownedSet.has(st.id);
        st.displayMesh.position.y = 1.12 + Math.sin(elapsedSec * 2.2 + i * 1.1) * 0.1;
        st.displayMesh.rotation.y = elapsedSec * (owned ? 0.55 : 1.15) + i * 0.9;
        const ringMat = st.ringMesh.material as THREE.MeshBasicMaterial;
        ringMat.opacity = owned
          ? 0.24
          : 0.55 + Math.sin(elapsedSec * 3.0 + i) * 0.25;
        const s = owned ? 0.95 : 1.0 + Math.sin(elapsedSec * 2.6 + i) * 0.06;
        st.ringMesh.scale.set(s, s, 1);
      }
    },
    findNearestStand(px, py, pz, radius = 3.4) {
      let best: TrainingWeaponStand | null = null;
      let bestDistSq = radius * radius;
      for (let i = 0; i < stands.length; i++) {
        const st = stands[i];
        if (Math.abs(py - st.y) > 3.5) continue;
        const dx = px - st.x;
        const dz = pz - st.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestDistSq) {
          bestDistSq = dSq;
          best = st;
        }
      }
      return best;
    },
  };
}
