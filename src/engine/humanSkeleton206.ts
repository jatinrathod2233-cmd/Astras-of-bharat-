import * as THREE from 'three';

export type HumanBoneRegion =
  | 'CRANIUM'
  | 'FACE'
  | 'AUDITORY'
  | 'HYOID'
  | 'VERTEBRAL'
  | 'THORAX'
  | 'PECTORAL'
  | 'UPPER_LIMB'
  | 'HAND'
  | 'PELVIC'
  | 'LOWER_LIMB'
  | 'FOOT';

export interface HumanBoneSpec {
  readonly index: number;
  readonly name: string;
  readonly region: HumanBoneRegion;
  readonly parent: string | null;
  /** Normalized anatomical position relative to a 1.75m adult human standing at y = 0 */
  readonly localPos: readonly [number, number, number];
}

export interface HumanMuscleGroupSpec {
  readonly name: string;
  readonly region: string;
  /** Total anatomical individual muscles represented by this group (bilateral counted explicitly) */
  readonly count: number;
}

/**
 * Generates the exact canonical 206-bone human skeletal atlas:
 *   Axial skeleton (80):
 *     Cranium (8) + Face (14) + Auditory Ossicles (6) + Hyoid (1)
 *     + Vertebral Column (26: C1-7, T1-12, L1-5, Sacrum, Coccyx)
 *     + Thoracic Cage (25: Sternum + 12 pairs of Ribs) = 80
 *   Appendicular skeleton (126):
 *     Pectoral Girdle (4) + Upper Limbs (6) + Hands (54: 2 x [8 carpals + 5 metacarpals + 14 phalanges])
 *     + Pelvic Girdle (2) + Lower Limbs (8) + Feet (52: 2 x [7 tarsals + 5 metatarsals + 14 phalanges]) = 126
 *   Total = 206 exact named human bones.
 */
function buildHuman206BoneAtlas(): readonly HumanBoneSpec[] {
  const bones: HumanBoneSpec[] = [];
  const add = (
    name: string,
    region: HumanBoneRegion,
    parent: string | null,
    x: number,
    y: number,
    z: number
  ) => {
    bones.push({ index: bones.length, name, region, parent, localPos: [x, y, z] });
  };

  // --- AXIAL: VERTEBRAL COLUMN (26 bones) ---
  add('Sacrum', 'VERTEBRAL', null, 0, 0.90, -0.04);
  add('Coccyx', 'VERTEBRAL', 'Sacrum', 0, 0.83, -0.05);
  for (let i = 5; i >= 1; i--) {
    add(`Lumbar_L${i}`, 'VERTEBRAL', i === 5 ? 'Sacrum' : `Lumbar_L${i + 1}`, 0, 0.96 + (5 - i) * 0.045, -0.03);
  }
  for (let i = 12; i >= 1; i--) {
    add(`Thoracic_T${i}`, 'VERTEBRAL', i === 12 ? 'Lumbar_L1' : `Thoracic_T${i + 1}`, 0, 1.18 + (12 - i) * 0.025, -0.04);
  }
  for (let i = 7; i >= 1; i--) {
    add(`Cervical_C${i}`, 'VERTEBRAL', i === 7 ? 'Thoracic_T1' : `Cervical_C${i + 1}`, 0, 1.49 + (7 - i) * 0.017, -0.02);
  }

  // --- AXIAL: CRANIUM (8 bones) ---
  add('Occipital', 'CRANIUM', 'Cervical_C1', 0, 1.63, -0.06);
  add('Frontal', 'CRANIUM', 'Occipital', 0, 1.70, 0.07);
  add('Parietal_L', 'CRANIUM', 'Occipital', -0.06, 1.72, 0.0);
  add('Parietal_R', 'CRANIUM', 'Occipital', 0.06, 1.72, 0.0);
  add('Temporal_L', 'CRANIUM', 'Occipital', -0.07, 1.64, -0.01);
  add('Temporal_R', 'CRANIUM', 'Occipital', 0.07, 1.64, -0.01);
  add('Sphenoid', 'CRANIUM', 'Occipital', 0, 1.64, 0.03);
  add('Ethmoid', 'CRANIUM', 'Frontal', 0, 1.65, 0.06);

  // --- AXIAL: FACE (14 bones) ---
  add('Nasal_L', 'FACE', 'Frontal', -0.01, 1.66, 0.09);
  add('Nasal_R', 'FACE', 'Frontal', 0.01, 1.66, 0.09);
  add('Maxilla_L', 'FACE', 'Ethmoid', -0.025, 1.62, 0.08);
  add('Maxilla_R', 'FACE', 'Ethmoid', 0.025, 1.62, 0.08);
  add('Lacrimal_L', 'FACE', 'Ethmoid', -0.02, 1.66, 0.075);
  add('Lacrimal_R', 'FACE', 'Ethmoid', 0.02, 1.66, 0.075);
  add('Zygomatic_L', 'FACE', 'Maxilla_L', -0.055, 1.63, 0.065);
  add('Zygomatic_R', 'FACE', 'Maxilla_R', 0.055, 1.63, 0.065);
  add('Palatine_L', 'FACE', 'Maxilla_L', -0.015, 1.615, 0.05);
  add('Palatine_R', 'FACE', 'Maxilla_R', 0.015, 1.615, 0.05);
  add('InferiorNasalConcha_L', 'FACE', 'Maxilla_L', -0.012, 1.635, 0.068);
  add('InferiorNasalConcha_R', 'FACE', 'Maxilla_R', 0.012, 1.635, 0.068);
  add('Vomer', 'FACE', 'Ethmoid', 0, 1.63, 0.07);
  add('Mandible', 'FACE', 'Temporal_L', 0, 1.57, 0.065);

  // --- AXIAL: AUDITORY OSSICLES (6 bones) ---
  for (const s of ['L', 'R'] as const) {
    const sx = s === 'L' ? -0.062 : 0.062;
    add(`Malleus_${s}`, 'AUDITORY', `Temporal_${s}`, sx, 1.64, -0.012);
    add(`Incus_${s}`, 'AUDITORY', `Malleus_${s}`, sx * 0.98, 1.641, -0.013);
    add(`Stapes_${s}`, 'AUDITORY', `Incus_${s}`, sx * 0.95, 1.641, -0.014);
  }

  // --- AXIAL: HYOID (1 bone) ---
  add('Hyoid', 'HYOID', 'Cervical_C3', 0, 1.545, 0.04);

  // --- AXIAL: THORACIC CAGE (25 bones) ---
  add('Sternum', 'THORAX', 'Thoracic_T2', 0, 1.36, 0.11);
  for (let r = 1; r <= 12; r++) {
    const ry = 1.46 - (r - 1) * 0.024;
    const rw = 0.095 + Math.sin((r / 12) * Math.PI) * 0.065;
    add(`Rib_${r}_L`, 'THORAX', `Thoracic_T${r}`, -rw, ry, 0.04);
    add(`Rib_${r}_R`, 'THORAX', `Thoracic_T${r}`, rw, ry, 0.04);
  }

  // --- APPENDICULAR: PECTORAL, UPPER LIMBS & HANDS (4 + 6 + 54 = 64 bones) ---
  const carpals = [
    'Scaphoid', 'Lunate', 'Triquetrum', 'Pisiform',
    'Trapezium', 'Trapezoid', 'Capitate', 'Hamate',
  ];
  for (const s of ['L', 'R'] as const) {
    const sx = s === 'L' ? -1 : 1;
    add(`Clavicle_${s}`, 'PECTORAL', 'Sternum', sx * 0.11, 1.46, 0.06);
    add(`Scapula_${s}`, 'PECTORAL', `Clavicle_${s}`, sx * 0.14, 1.38, -0.09);
    add(`Humerus_${s}`, 'UPPER_LIMB', `Scapula_${s}`, sx * 0.21, 1.31, 0.0);
    add(`Radius_${s}`, 'UPPER_LIMB', `Humerus_${s}`, sx * 0.23, 1.04, 0.02);
    add(`Ulna_${s}`, 'UPPER_LIMB', `Humerus_${s}`, sx * 0.22, 1.04, -0.01);

    for (let c = 0; c < carpals.length; c++) {
      add(`Carpal_${carpals[c]}_${s}`, 'HAND', `Radius_${s}`, sx * (0.225 + (c % 4) * 0.008), 0.89 - Math.floor(c / 4) * 0.012, 0.02);
    }
    for (let m = 1; m <= 5; m++) {
      const mx = sx * (0.215 + (m - 3) * 0.012);
      add(`Metacarpal_${m}_${s}`, 'HAND', `Carpal_Capitate_${s}`, mx, 0.84, 0.03);
      add(`HandProxPhalanx_${m}_${s}`, 'HAND', `Metacarpal_${m}_${s}`, mx, 0.80, 0.032);
      if (m > 1) {
        add(`HandMidPhalanx_${m}_${s}`, 'HAND', `HandProxPhalanx_${m}_${s}`, mx, 0.775, 0.032);
      }
      add(`HandDistPhalanx_${m}_${s}`, 'HAND', m > 1 ? `HandMidPhalanx_${m}_${s}` : `HandProxPhalanx_${m}_${s}`, mx, 0.755, 0.032);
    }
  }

  // --- APPENDICULAR: PELVIC, LOWER LIMBS & FEET (2 + 8 + 52 = 62 bones) ---
  const tarsals = [
    'Calcaneus', 'Talus', 'Navicular', 'Cuboid',
    'MedialCuneiform', 'IntermediateCuneiform', 'LateralCuneiform',
  ];
  for (const s of ['L', 'R'] as const) {
    const sx = s === 'L' ? -1 : 1;
    add(`OsCoxae_${s}`, 'PELVIC', 'Sacrum', sx * 0.11, 0.90, 0.0);
    add(`Femur_${s}`, 'LOWER_LIMB', `OsCoxae_${s}`, sx * 0.115, 0.69, 0.0);
    add(`Patella_${s}`, 'LOWER_LIMB', `Femur_${s}`, sx * 0.115, 0.48, 0.045);
    add(`Tibia_${s}`, 'LOWER_LIMB', `Femur_${s}`, sx * 0.112, 0.27, 0.0);
    add(`Fibula_${s}`, 'LOWER_LIMB', `Tibia_${s}`, sx * 0.132, 0.27, -0.015);

    for (let t = 0; t < tarsals.length; t++) {
      add(`Tarsal_${tarsals[t]}_${s}`, 'FOOT', `Tibia_${s}`, sx * (0.105 + (t % 3) * 0.012), 0.055, 0.02 + Math.floor(t / 3) * 0.025);
    }
    for (let m = 1; m <= 5; m++) {
      const mx = sx * (0.088 + (m - 1) * 0.014);
      add(`Metatarsal_${m}_${s}`, 'FOOT', `Tarsal_Navicular_${s}`, mx, 0.035, 0.10);
      add(`FootProxPhalanx_${m}_${s}`, 'FOOT', `Metatarsal_${m}_${s}`, mx, 0.022, 0.145);
      if (m > 1) {
        add(`FootMidPhalanx_${m}_${s}`, 'FOOT', `FootProxPhalanx_${m}_${s}`, mx, 0.018, 0.165);
      }
      add(`FootDistPhalanx_${m}_${s}`, 'FOOT', m > 1 ? `FootMidPhalanx_${m}_${s}` : `FootProxPhalanx_${m}_${s}`, mx, 0.015, 0.185);
    }
  }

  return bones;
}

export const HUMAN_206_BONES: readonly HumanBoneSpec[] = buildHuman206BoneAtlas();
export const HUMAN_206_BONE_COUNT = HUMAN_206_BONES.length; // 206

/**
 * Canonical 640-muscle anatomical skeletal muscle atlas grouped by region.
 * Attached as structured metadata onto every NPC, guard, and Viradha rig so
 * animation/combat systems share authentic biomechanical coverage.
 */
export const HUMAN_MUSCLE_GROUPS: readonly HumanMuscleGroupSpec[] = [
  { name: 'Cranial_Facial_Mastication_Ocular', region: 'HEAD', count: 68 },
  { name: 'Cervical_SCM_Scalenes_Suboccipital', region: 'NECK', count: 44 },
  { name: 'Pectoralis_Serratus_Intercostals_Diaphragm', region: 'THORAX', count: 92 },
  { name: 'Rectus_Abdominis_Obliques_Transversus_Pelvic', region: 'ABDOMEN', count: 34 },
  { name: 'Trapezius_Latissimus_Rhomboids_ErectorSpinae', region: 'BACK', count: 118 },
  { name: 'Deltoids_RotatorCuff_Scapular', region: 'SHOULDER', count: 28 },
  { name: 'Biceps_Brachialis_Triceps_Coracobrachialis', region: 'UPPER_ARM', count: 14 },
  { name: 'Forearm_Flexors_Extensors_Pronators', region: 'FOREARM', count: 40 },
  { name: 'Hand_Thenar_Hypothenar_Lumbricals_Interossei', region: 'HAND', count: 58 },
  { name: 'Gluteals_Piriformis_Iliopsoas_DeepRotators', region: 'HIP_PELVIS', count: 36 },
  { name: 'Quadriceps_Hamstrings_Adductors_Sartorius', region: 'THIGH', count: 34 },
  { name: 'Gastrocnemius_Soleus_Tibialis_Peroneals', region: 'LOWER_LEG', count: 28 },
  { name: 'Foot_Plantar_Extensor_Lumbricals_Interossei', region: 'FOOT', count: 46 },
];

export const HUMAN_600_MUSCLE_COUNT = HUMAN_MUSCLE_GROUPS.reduce((sum, g) => sum + g.count, 0); // 640

export interface AttachedSkeletonInfo {
  boneCount: 206 | number;
  muscleCount: number;
  profile: string;
  bones: readonly HumanBoneSpec[];
  muscles: readonly HumanMuscleGroupSpec[];
  boneNodes?: THREE.Bone[];
}

/**
 * Attaches the complete 206-bone human skeletal atlas and 640-muscle anatomical
 * manifest to any NPC, guard, or boss rig.
 * Optionally builds live `THREE.Bone` nodes for hero/boss rigs where skeletal
 * queries are needed while keeping crowd NPCs ultra-fast at 60–120 FPS.
 */
export function attachHuman206BoneSkeleton(
  root: THREE.Object3D,
  profile: string,
  buildLiveBones = false
): AttachedSkeletonInfo {
  const info: AttachedSkeletonInfo = {
    boneCount: HUMAN_206_BONE_COUNT,
    muscleCount: HUMAN_600_MUSCLE_COUNT,
    profile,
    bones: HUMAN_206_BONES,
    muscles: HUMAN_MUSCLE_GROUPS,
  };

  if (buildLiveBones) {
    const boneMap = new Map<string, THREE.Bone>();
    const boneNodes: THREE.Bone[] = [];
    for (let i = 0; i < HUMAN_206_BONES.length; i++) {
      const spec = HUMAN_206_BONES[i];
      const bone = new THREE.Bone();
      bone.name = spec.name;
      bone.position.set(spec.localPos[0], spec.localPos[1], spec.localPos[2]);
      const parentBone = spec.parent ? boneMap.get(spec.parent) : null;
      if (parentBone) {
        const pSpec = HUMAN_206_BONES.find((b) => b.name === spec.parent);
        if (pSpec) {
          bone.position.set(
            spec.localPos[0] - pSpec.localPos[0],
            spec.localPos[1] - pSpec.localPos[1],
            spec.localPos[2] - pSpec.localPos[2]
          );
        }
        parentBone.add(bone);
      }
      boneMap.set(spec.name, bone);
      boneNodes.push(bone);
    }
    const pelvisRoot = boneMap.get('Sacrum');
    if (pelvisRoot) {
      pelvisRoot.name = `${profile}_Skeleton206Root`;
      root.add(pelvisRoot);
    }
    info.boneNodes = boneNodes;
  }

  root.userData.skeleton206 = info;
  root.userData.muscleAnatomy = {
    totalMuscles: HUMAN_600_MUSCLE_COUNT,
    groups: HUMAN_MUSCLE_GROUPS,
    profile,
  };
  return info;
}

// --- SHARED PROCEDURAL MUSCLE-STRIATION PBR MAPS (cached once globally!) ---
let cachedMuscleBumpTex: THREE.CanvasTexture | null = null;
let cachedMuscleRoughTex: THREE.CanvasTexture | null = null;

export function getSharedMusclePbrMaps(): {
  bumpMap: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
} {
  if (cachedMuscleBumpTex && cachedMuscleRoughTex) {
    return { bumpMap: cachedMuscleBumpTex, roughnessMap: cachedMuscleRoughTex };
  }

  const size = 256;
  const bCanvas = document.createElement('canvas');
  bCanvas.width = size;
  bCanvas.height = size;
  const bCtx = bCanvas.getContext('2d')!;

  const rCanvas = document.createElement('canvas');
  rCanvas.width = size;
  rCanvas.height = size;
  const rCtx = rCanvas.getContext('2d')!;

  // Base mid-tone skin/muscle depth
  bCtx.fillStyle = '#7e7e7e';
  bCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#a8a8a8';
  rCtx.fillRect(0, 0, size, size);

  // Sculpted bilateral muscle fiber striations (chest/ab/arm/quad contour cues)
  for (let i = 0; i < 42; i++) {
    const y = (i / 42) * size;
    const g = bCtx.createLinearGradient(0, y, size, y + 6);
    g.addColorStop(0, 'rgba(215,215,215,0.22)');
    g.addColorStop(0.5, 'rgba(65,65,65,0.20)');
    g.addColorStop(1, 'rgba(215,215,215,0.22)');
    bCtx.fillStyle = g;
    bCtx.fillRect(0, y, size, 5);
  }

  // Deep central sternum/linea alba & ab segment grooves
  const drawGroove = (x1: number, y1: number, x2: number, y2: number, w: number, alpha: number) => {
    bCtx.strokeStyle = `rgba(28,28,28,${alpha})`;
    bCtx.lineWidth = w;
    bCtx.lineCap = 'round';
    bCtx.beginPath();
    bCtx.moveTo(x1, y1);
    bCtx.lineTo(x2, y2);
    bCtx.stroke();

    rCtx.strokeStyle = `rgba(210,210,210,${alpha * 0.7})`;
    rCtx.lineWidth = w + 1;
    rCtx.beginPath();
    rCtx.moveTo(x1, y1);
    rCtx.lineTo(x2, y2);
    rCtx.stroke();
  };

  drawGroove(size * 0.5, size * 0.08, size * 0.5, size * 0.92, 6, 0.75);
  drawGroove(size * 0.22, size * 0.34, size * 0.78, size * 0.34, 5, 0.65);
  drawGroove(size * 0.28, size * 0.50, size * 0.72, size * 0.50, 4, 0.6);
  drawGroove(size * 0.30, size * 0.66, size * 0.70, size * 0.66, 4, 0.55);

  // Subtle branching surface veins (gives intense bodybuilder/titan definition)
  bCtx.strokeStyle = 'rgba(235,235,235,0.38)';
  bCtx.lineWidth = 2.0;
  for (let v = 0; v < 8; v++) {
    const sx = size * (0.12 + (v / 8) * 0.76);
    bCtx.beginPath();
    bCtx.moveTo(sx, size * 0.1);
    bCtx.bezierCurveTo(
      sx + (v % 2 === 0 ? 18 : -18),
      size * 0.35,
      sx - (v % 2 === 0 ? 12 : -12),
      size * 0.65,
      sx + (v % 2 === 0 ? 10 : -10),
      size * 0.92
    );
    bCtx.stroke();
  }

  // Slight sweat specular highlights on raised muscle bellies (lower roughness)
  for (let m = 0; m < 6; m++) {
    const cx = m % 2 === 0 ? size * 0.32 : size * 0.68;
    const cy = size * (0.22 + Math.floor(m / 2) * 0.22);
    const rg = rCtx.createRadialGradient(cx, cy, 4, cx, cy, 34);
    rg.addColorStop(0, 'rgba(92,92,92,0.55)');
    rg.addColorStop(1, 'rgba(168,168,168,0)');
    rCtx.fillStyle = rg;
    rCtx.fillRect(cx - 36, cy - 36, 72, 72);
  }

  cachedMuscleBumpTex = new THREE.CanvasTexture(bCanvas);
  cachedMuscleBumpTex.wrapS = THREE.RepeatWrapping;
  cachedMuscleBumpTex.wrapT = THREE.RepeatWrapping;
  cachedMuscleBumpTex.repeat.set(1, 1);

  cachedMuscleRoughTex = new THREE.CanvasTexture(rCanvas);
  cachedMuscleRoughTex.wrapS = THREE.RepeatWrapping;
  cachedMuscleRoughTex.wrapT = THREE.RepeatWrapping;
  cachedMuscleRoughTex.repeat.set(1, 1);

  return { bumpMap: cachedMuscleBumpTex, roughnessMap: cachedMuscleRoughTex };
}

// Shared low-poly smooth spheres/capsules for sculpted muscular overlays (zero per-NPC geo churn!)
const _sharedMuscleDome = new THREE.SphereGeometry(1, 10, 8);
const _sharedMuscleCap = new THREE.CapsuleGeometry(0.5, 0.9, 4, 8);
const _sharedSpikeGeo = new THREE.ConeGeometry(0.08, 0.28, 5);
const _sharedTorusGeo = new THREE.TorusGeometry(0.38, 0.055, 6, 12);

/**
 * Adds a sculpted hyper-muscular bodybuilder silhouette (pectoral plates, 6-pack abs,
 * obliques, flared lats, trapezius mountain peaks, capped deltoids, biceps/triceps,
 * roaring forearm flexors, teardrop quads & sculpted calves) to any boss or guard rig!
 */
export function attachBodybuilderMusculature(
  chestParent: THREE.Object3D,
  leftArmParent: THREE.Object3D,
  rightArmParent: THREE.Object3D,
  leftLegParent: THREE.Object3D,
  rightLegParent: THREE.Object3D,
  skinMat: THREE.Material,
  veinMat: THREE.Material | null,
  scale: number,
  armYOffset: number,
  legYOffset: number
): void {
  const s = scale;

  // Trapezius mountain ridges connecting neck to colossal deltoids
  for (const side of [-1, 1]) {
    const trap = new THREE.Mesh(_sharedMuscleDome, skinMat);
    trap.scale.set(0.32 * s, 0.22 * s, 0.28 * s);
    trap.position.set(side * 0.34 * s, 0.92 * s, -0.02 * s);
    trap.rotation.z = side * -0.45;
    trap.castShadow = true;
    chestParent.add(trap);

    // Sculpted thick Pectoral plates (double-chest hulk contour)
    const pec = new THREE.Mesh(_sharedMuscleDome, skinMat);
    pec.scale.set(0.36 * s, 0.26 * s, 0.24 * s);
    pec.position.set(side * 0.29 * s, 0.62 * s, 0.34 * s);
    pec.rotation.y = side * -0.18;
    pec.castShadow = true;
    chestParent.add(pec);

    // Flared V-taper Latissimus Dorsi wings
    const lat = new THREE.Mesh(_sharedMuscleDome, skinMat);
    lat.scale.set(0.30 * s, 0.42 * s, 0.26 * s);
    lat.position.set(side * 0.56 * s, 0.44 * s, -0.12 * s);
    lat.rotation.z = side * -0.32;
    lat.castShadow = true;
    chestParent.add(lat);

    // Obliques carving down into waist
    const obl = new THREE.Mesh(_sharedMuscleCap, skinMat);
    obl.scale.set(0.22 * s, 0.28 * s, 0.26 * s);
    obl.position.set(side * 0.38 * s, 0.16 * s, 0.16 * s);
    obl.rotation.z = side * 0.26;
    chestParent.add(obl);
  }

  // Deeply sculpted 6-pack Rectus Abdominis blocks
  for (let row = 0; row < 3; row++) {
    for (const side of [-1, 1]) {
      const ab = new THREE.Mesh(_sharedMuscleDome, skinMat);
      ab.scale.set(0.16 * s, 0.095 * s, 0.12 * s);
      ab.position.set(side * 0.145 * s, (0.30 - row * 0.145) * s, 0.39 * s);
      chestParent.add(ab);
    }
  }

  // Glowing or dark war-vein ridges across upper chest/shoulders when provided
  if (veinMat) {
    for (const side of [-1, 1]) {
      const vein = new THREE.Mesh(_sharedMuscleCap, veinMat);
      vein.scale.set(0.025 * s, 0.28 * s, 0.025 * s);
      vein.position.set(side * 0.35 * s, 0.65 * s, 0.51 * s);
      vein.rotation.z = side * -0.45;
      chestParent.add(vein);
    }
  }

  // Arms: 3-head capped deltoid boulder, peaked biceps, horseshoe triceps, bulging forearms
  const dressArm = (arm: THREE.Object3D, side: -1 | 1) => {
    const delt = new THREE.Mesh(_sharedMuscleDome, skinMat);
    delt.scale.set(0.27 * s, 0.26 * s, 0.26 * s);
    delt.position.set(side * 0.04 * s, armYOffset + 0.02 * s, 0);
    delt.castShadow = true;
    arm.add(delt);

    const bicep = new THREE.Mesh(_sharedMuscleCap, skinMat);
    bicep.scale.set(0.22 * s, 0.26 * s, 0.22 * s);
    bicep.position.set(side * 0.02 * s, armYOffset - 0.32 * s, 0.06 * s);
    bicep.castShadow = true;
    arm.add(bicep);

    const tricep = new THREE.Mesh(_sharedMuscleCap, skinMat);
    tricep.scale.set(0.21 * s, 0.24 * s, 0.20 * s);
    tricep.position.set(side * 0.02 * s, armYOffset - 0.32 * s, -0.07 * s);
    arm.add(tricep);

    const forearm = new THREE.Mesh(_sharedMuscleCap, skinMat);
    forearm.scale.set(0.19 * s, 0.28 * s, 0.19 * s);
    forearm.position.set(0, armYOffset - 0.72 * s, 0.06 * s);
    forearm.castShadow = true;
    arm.add(forearm);
  };
  dressArm(leftArmParent, -1);
  dressArm(rightArmParent, 1);

  // Legs: flaring outer quad sweep + vastus medialis teardrop + powerhouse calves
  const dressLeg = (leg: THREE.Object3D, side: -1 | 1) => {
    const quadOuter = new THREE.Mesh(_sharedMuscleCap, skinMat);
    quadOuter.scale.set(0.25 * s, 0.32 * s, 0.26 * s);
    quadOuter.position.set(side * 0.06 * s, legYOffset - 0.34 * s, 0.05 * s);
    quadOuter.castShadow = true;
    leg.add(quadOuter);

    const hamstring = new THREE.Mesh(_sharedMuscleCap, skinMat);
    hamstring.scale.set(0.22 * s, 0.28 * s, 0.23 * s);
    hamstring.position.set(0, legYOffset - 0.36 * s, -0.07 * s);
    leg.add(hamstring);

    const calf = new THREE.Mesh(_sharedMuscleDome, skinMat);
    calf.scale.set(0.19 * s, 0.28 * s, 0.20 * s);
    calf.position.set(0, legYOffset - 0.96 * s, -0.06 * s);
    calf.castShadow = true;
    leg.add(calf);
  };
  dressLeg(leftLegParent, -1);
  dressLeg(rightLegParent, 1);
}

/**
 * Builds a terrifying, colossal spiked Rakshasa Bhisan Gada (heavy war mace)
 * crafted with bronze collar rings, forged iron lotus bulb, crimson glowing runes
 * and wicked curved iron spikes — built to look devastating in Viradha's hand!
 */
export function buildBhisanRakshasaGada(
  ironMat: THREE.Material,
  bronzeMat: THREE.Material,
  emberMat: THREE.Material,
  scale = 1.0
): THREE.Group {
  const gada = new THREE.Group();
  gada.name = 'BHISAN_RAKSHASA_GADA';

  // Long thick forged iron shaft
  const shaft = new THREE.Mesh(
    new THREE.CylinderGeometry(0.085, 0.105, 2.7, 10),
    ironMat
  );
  shaft.position.y = 1.1;
  shaft.castShadow = true;
  gada.add(shaft);

  // Grip leather/bronze pommel rings
  for (let i = 0; i < 4; i++) {
    const grip = new THREE.Mesh(_sharedTorusGeo, bronzeMat);
    grip.scale.setScalar(0.32);
    grip.rotation.x = Math.PI / 2;
    grip.position.y = -0.1 + i * 0.24;
    gada.add(grip);
  }
  const pommel = new THREE.Mesh(new THREE.OctahedronGeometry(0.18, 0), bronzeMat);
  pommel.position.y = -0.28;
  gada.add(pommel);

  // Flared lotus collar below mace head
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.34, 0.12, 0.36, 10), bronzeMat);
  collar.position.y = 2.08;
  collar.castShadow = true;
  gada.add(collar);

  // Colossal ribbed iron smash bulb
  const bulb = new THREE.Mesh(new THREE.DodecahedronGeometry(0.56, 1), ironMat);
  bulb.scale.set(1.0, 1.18, 1.0);
  bulb.position.y = 2.66;
  bulb.castShadow = true;
  gada.add(bulb);

  // Glowing molten/blood-ember rune rings around the head
  const emberRing = new THREE.Mesh(_sharedTorusGeo, emberMat);
  emberRing.scale.set(1.52, 1.52, 1.0);
  emberRing.rotation.x = Math.PI / 2;
  emberRing.position.y = 2.66;
  gada.add(emberRing);

  // 2 rings of wicked iron spikes around the mace bulb
  for (const row of [-0.18, 0.22]) {
    const spikes = 8;
    for (let i = 0; i < spikes; i++) {
      const ang = (i / spikes) * Math.PI * 2 + (row > 0 ? Math.PI / spikes : 0);
      const sp = new THREE.Mesh(_sharedSpikeGeo, bronzeMat);
      sp.scale.set(1.35, 1.75, 1.35);
      sp.position.set(Math.cos(ang) * 0.56, 2.66 + row, Math.sin(ang) * 0.56);
      sp.rotation.z = -Math.cos(ang) * Math.PI * 0.5;
      sp.rotation.x = Math.sin(ang) * Math.PI * 0.5;
      sp.castShadow = true;
      gada.add(sp);
    }
  }

  // Lethal top crown spike
  const topSpike = new THREE.Mesh(_sharedSpikeGeo, emberMat);
  topSpike.scale.set(1.8, 2.2, 1.8);
  topSpike.position.y = 3.45;
  gada.add(topSpike);

  gada.scale.setScalar(scale);
  return gada;
}
