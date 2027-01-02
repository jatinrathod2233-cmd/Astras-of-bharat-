import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import type { CharacterRig } from './models';
import { createHeroContactShadow } from './cinematicRenderPipeline';

export type CharacterAnimState =
  | 'IDLE'
  | 'WALK'
  | 'RUN'
  | 'SWIM'
  | 'JUMP'
  | 'PUNCH'
  | 'SIT'
  | 'FLY'
  | 'BOW_AIM';

export const CHARACTER_ANIM_STATES: ReadonlyArray<{ id: CharacterAnimState; label: string }> = [
  { id: 'IDLE', label: 'Idle' },
  { id: 'WALK', label: 'Walk' },
  { id: 'RUN', label: 'Run' },
  { id: 'SWIM', label: 'Swim' },
  { id: 'JUMP', label: 'Jump' },
  { id: 'PUNCH', label: 'Punch' },
  { id: 'SIT', label: 'Sit' },
  { id: 'FLY', label: 'Fly' },
  { id: 'BOW_AIM', label: 'Bow Aim' },
];

export interface HumanoidLandmarks {
  height: number;
  width: number;
  depth: number;
  footY: number;
  ankleY: number;
  kneeY: number;
  hipY: number;
  crotchY: number;
  waistY: number;
  chestY: number;
  shoulderY: number;
  neckY: number;
  headY: number;
  topY: number;
  hipX: number;
  shoulderX: number;
  elbowX: number;
  elbowY: number;
  wristX: number;
  wristY: number;
  isTPose: boolean;
  relaxedArmDropRad: number;
  detectedSkeletonName: string | null;
  boneCount: number;
  vertexCount: number;
  meshCount: number;
  usedExistingSkeleton: boolean;
}

export interface AutoRiggedHeroResult {
  name: string;
  rig: CharacterRig;
  landmarks: HumanoidLandmarks;
  skeletonHelper: THREE.Group;
  skinnedMeshes: THREE.SkinnedMesh[];
  bones: Record<BoneName, THREE.Bone>;
  skeleton: THREE.Skeleton;
  dispose: () => void;
}

export interface AutoRigOptions {
  targetHeight?: number;
  flipFacing?: boolean;
  showSkeleton?: boolean;
  /** Automatically relax T-pose / wide A-pose arms down into natural standing pose (default: true) */
  relaxArms?: boolean;
  /** Optional explicit arm drop override in radians (positive drops left/right symmetrically) */
  customArmDropRad?: number;
}

const BONE_NAMES = [
  'Hips',
  'Torso',
  'Head',
  'LeftArm',
  'LeftElbow',
  'RightArm',
  'RightElbow',
  'LeftLeg',
  'LeftKnee',
  'LeftAnkle',
  'RightLeg',
  'RightKnee',
  'RightAnkle',
] as const;

export type BoneName = (typeof BONE_NAMES)[number];

interface BoneSlot {
  name: BoneName;
  pivot: THREE.Group;
  bone: THREE.Bone;
  parentSlot: BoneSlot | null;
  worldRestPos: THREE.Vector3;
}

/**
 * Checks whether an imported GLB already carries a named humanoid skeleton (Mixamo,
 * ReadyPlayerMe, Blender Rigify, Unreal/Unity, Meshy, Tripo, etc.) and extracts
 * normalized diagnostic info so we can log/report it cleanly.
 */
function inspectExistingSkeleton(root: THREE.Object3D): {
  found: boolean;
  name: string | null;
  boneCount: number;
} {
  let boneCount = 0;
  let sampleName: string | null = null;
  root.traverse((obj) => {
    if ((obj as THREE.Bone).isBone) {
      boneCount++;
      if (!sampleName && /hips|pelvis|root|spine/i.test(obj.name)) {
        sampleName = obj.name;
      }
    }
  });
  if (boneCount >= 8) {
    return { found: true, name: sampleName ?? `Skeleton (${boneCount} bones)`, boneCount };
  }
  return { found: false, name: null, boneCount };
}

/**
 * Analyzes world-space vertices of a normalized upright character mesh (feet at Y=0,
 * centered on X/Z, facing +Z) to detect real anatomical joint landmarks automatically
 * (works for T-pose, A-pose, and relaxed standing character meshes).
 */
function detectHumanoidLandmarks(
  meshes: THREE.Mesh[],
  existingSkelInfo: { found: boolean; name: string | null; boneCount: number }
): HumanoidLandmarks {
  const box = new THREE.Box3();
  let totalVerts = 0;
  const xs: number[] = [];
  const ys: number[] = [];

  for (const m of meshes) {
    const pos = m.geometry.attributes.position as THREE.BufferAttribute | undefined;
    if (!pos) continue;
    totalVerts += pos.count;
    const stride = Math.max(
      1,
      Math.floor(pos.count / Math.max(2000, Math.floor(24000 / meshes.length)))
    );
    const v = new THREE.Vector3();
    for (let i = 0; i < pos.count; i += stride) {
      v.fromBufferAttribute(pos, i);
      box.expandByPoint(v);
      xs.push(v.x);
      ys.push(v.y);
    }
  }

  const size = new THREE.Vector3();
  box.getSize(size);
  const height = Math.max(0.5, size.y);
  const width = Math.max(0.2, size.x);
  const depth = Math.max(0.15, size.z);
  const footY = box.min.y;
  const topY = box.max.y;

  const measureSliceWidth = (fracLow: number, fracHigh: number) => {
    const y0 = footY + height * fracLow;
    const y1 = footY + height * fracHigh;
    let minX = Infinity;
    let maxX = -Infinity;
    let sumAbsX = 0;
    let count = 0;
    for (let i = 0; i < ys.length; i++) {
      const y = ys[i];
      if (y >= y0 && y <= y1) {
        if (xs[i] < minX) minX = xs[i];
        if (xs[i] > maxX) maxX = xs[i];
        sumAbsX += Math.abs(xs[i]);
        count++;
      }
    }
    return {
      minX: Number.isFinite(minX) ? minX : -width * 0.25,
      maxX: Number.isFinite(maxX) ? maxX : width * 0.25,
      span: Number.isFinite(minX) ? maxX - minX : width * 0.5,
      meanAbsX: count > 0 ? sumAbsX / count : width * 0.14,
      count,
    };
  };

  // Detect true crotch split height by checking for empty gap around x≈0 between legs
  const hasLegGapAt = (frac: number): boolean => {
    const y0 = footY + height * (frac - 0.015);
    const y1 = footY + height * (frac + 0.015);
    let innerCount = 0;
    let outerCount = 0;
    const innerHalf = height * 0.022;
    const outerHalf = height * 0.16;
    for (let i = 0; i < ys.length; i++) {
      if (ys[i] >= y0 && ys[i] <= y1) {
        const ax = Math.abs(xs[i]);
        if (ax < innerHalf) innerCount++;
        else if (ax < outerHalf) outerCount++;
      }
    }
    return outerCount > 8 && innerCount <= outerCount * 0.08;
  };

  let detectedCrotchFrac = 0.455;
  for (let f = 0.34; f <= 0.53; f += 0.015) {
    if (!hasLegGapAt(f)) {
      detectedCrotchFrac = THREE.MathUtils.clamp(f - 0.01, 0.38, 0.50);
      break;
    }
  }

  const upperChest = measureSliceWidth(0.72, 0.84);
  const midTorso = measureSliceWidth(0.58, 0.70);
  const waistSlice = measureSliceWidth(0.52, 0.60);
  const hipSlice = measureSliceWidth(0.42, 0.52);
  const thighSlice = measureSliceWidth(0.24, 0.35);

  const isTPose = upperChest.span > Math.max(hipSlice.span * 1.48, height * 0.62);

  const ankleY = footY + height * 0.055;
  const kneeY = footY + height * (detectedCrotchFrac * 0.62);
  const crotchY = footY + height * detectedCrotchFrac;
  const hipY = footY + height * THREE.MathUtils.clamp(detectedCrotchFrac + 0.06, 0.47, 0.54);
  const waistY = footY + height * 0.585;
  const chestY = footY + height * 0.725;
  const shoulderY = footY + height * 0.805;
  const neckY = footY + height * 0.845;
  const headY = footY + height * 0.88;

  const hipX = THREE.MathUtils.clamp(
    Math.max(thighSlice.meanAbsX * 0.88, height * 0.058),
    height * 0.048,
    height * 0.11
  );

  const torsoHalfWidth = isTPose
    ? THREE.MathUtils.clamp(
        Math.min(waistSlice.span * 0.5, height * 0.135),
        height * 0.085,
        height * 0.135
      )
    : THREE.MathUtils.clamp(midTorso.span * 0.34, height * 0.095, height * 0.145);

  const shoulderX = torsoHalfWidth * (isTPose ? 1.05 : 1.02);

  let elbowX: number;
  let elbowY: number;
  let wristX: number;
  let wristY: number;

  if (isTPose) {
    const reach = Math.max(upperChest.span * 0.5, shoulderX + height * 0.22);
    elbowX = THREE.MathUtils.lerp(shoulderX, reach, 0.48);
    elbowY = shoulderY - height * 0.015;
    wristX = THREE.MathUtils.lerp(shoulderX, reach, 0.88);
    wristY = shoulderY - height * 0.025;
  } else {
    elbowX = shoulderX + (upperChest.span * 0.5 - shoulderX) * 0.45;
    elbowY = footY + height * 0.63;
    wristX = Math.max(elbowX + height * 0.02, upperChest.span * 0.42);
    wristY = footY + height * 0.47;
  }

  return {
    height,
    width,
    depth,
    footY,
    ankleY,
    kneeY,
    hipY,
    crotchY,
    waistY,
    chestY,
    shoulderY,
    neckY,
    headY,
    topY,
    hipX,
    shoulderX,
    elbowX,
    elbowY,
    wristX,
    wristY,
    isTPose,
    relaxedArmDropRad: 0,
    detectedSkeletonName: existingSkelInfo.name,
    boneCount: BONE_NAMES.length,
    vertexCount: totalVerts,
    meshCount: meshes.length,
    usedExistingSkeleton: existingSkelInfo.found,
  };
}

function pointToSegmentDist(
  p: THREE.Vector3,
  a: THREE.Vector3,
  b: THREE.Vector3
): number {
  const abx = b.x - a.x;
  const aby = b.y - a.y;
  const abz = b.z - a.z;
  const abLenSq = abx * abx + aby * aby + abz * abz;
  let t = 0;
  if (abLenSq > 1e-6) {
    t = THREE.MathUtils.clamp(
      ((p.x - a.x) * abx + (p.y - a.y) * aby + (p.z - a.z) * abz) / abLenSq,
      0,
      1
    );
  }
  const cx = a.x + abx * t;
  const cy = a.y + aby * t;
  const cz = a.z + abz * t;
  return Math.hypot(p.x - cx, p.y - cy, p.z - cz);
}

/**
 * Smoothly rotates T-pose / wide A-pose arms down into a natural standing hero stance
 * around the shoulder pivots directly on the vertex & normal buffers so EVERY game
 * animation (Idle, Walk, Run, Swim, Jump, Punch, Sit, Fly, Bow) plays with zero
 * airplane T-pose arms!
 */
function bakeArmRelaxationOntoMeshes(
  extractedMeshes: Array<{ geo: THREE.BufferGeometry; mat: THREE.Material | THREE.Material[]; name: string }>,
  lm: HumanoidLandmarks,
  dropRad: number
): void {
  if (dropRad < 0.04) return;

  const sL = new THREE.Vector3(-lm.shoulderX, lm.shoulderY, 0);
  const sR = new THREE.Vector3(lm.shoulderX, lm.shoulderY, 0);
  const qLeft = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), dropRad);
  const qRight = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 0, 1), -dropRad);
  const qId = new THREE.Quaternion();
  const qBlend = new THREE.Quaternion();

  const torsoCoreX = lm.shoulderX * 0.86;
  const armBandMinY = lm.isTPose
    ? lm.shoulderY - lm.height * 0.145
    : lm.crotchY - lm.height * 0.02;
  const armBandMaxY = lm.shoulderY + lm.height * 0.1;
  const edgeIn = torsoCoreX * 0.88;
  const edgeOut = torsoCoreX * (lm.isTPose ? 1.18 : 1.12);

  const smoothstep = (e0: number, e1: number, x: number): number => {
    const t = THREE.MathUtils.clamp((x - e0) / Math.max(1e-5, e1 - e0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  const v = new THREE.Vector3();
  const n = new THREE.Vector3();

  for (const item of extractedMeshes) {
    const pos = item.geo.attributes.position as THREE.BufferAttribute;
    const norm = item.geo.attributes.normal as THREE.BufferAttribute | undefined;

    for (let i = 0; i < pos.count; i++) {
      v.fromBufferAttribute(pos, i);
      const absX = Math.abs(v.x);
      if (absX <= edgeIn || v.y < armBandMinY || v.y > armBandMaxY) continue;

      const isLeft = v.x < 0;
      const w = smoothstep(edgeIn, edgeOut, absX);
      if (w <= 0.001) continue;

      const pivot = isLeft ? sL : sR;
      const qTarget = isLeft ? qLeft : qRight;
      qBlend.slerpQuaternions(qId, qTarget, w);

      v.sub(pivot).applyQuaternion(qBlend).add(pivot);
      pos.setXYZ(i, v.x, v.y, v.z);

      if (norm) {
        n.fromBufferAttribute(norm, i).applyQuaternion(qBlend).normalize();
        norm.setXYZ(i, n.x, n.y, n.z);
      }
    }

    pos.needsUpdate = true;
    if (norm) norm.needsUpdate = true;
    item.geo.computeBoundingBox();
    item.geo.computeBoundingSphere();
  }

  // Update elbow & wrist landmarks identically so bones, hand anchors, and weights match!
  const elL = new THREE.Vector3(-lm.elbowX, lm.elbowY, 0).sub(sL).applyQuaternion(qLeft).add(sL);
  const wrL = new THREE.Vector3(-lm.wristX, lm.wristY, 0).sub(sL).applyQuaternion(qLeft).add(sL);
  lm.elbowX = Math.abs(elL.x);
  lm.elbowY = elL.y;
  lm.wristX = Math.abs(wrL.x);
  lm.wristY = wrL.y;
  lm.relaxedArmDropRad = dropRad;
  lm.isTPose = false;
}

/**
 * Assigns smooth, anatomically separated skin weights (`skinIndex`, `skinWeight`)
 * across all vertices of a baked geometry so legs never fuse, arms stay clean of the
 * torso ribs, and knees/elbows/shoulders bend smoothly during game animations!
 */
function computeHumanoidSkinAttributes(
  geo: THREE.BufferGeometry,
  lm: HumanoidLandmarks,
  boneIndexMap: Record<BoneName, number>
): void {
  const pos = geo.attributes.position as THREE.BufferAttribute;
  const count = pos.count;
  const skinIndices = new Uint16Array(count * 4);
  const skinWeights = new Float32Array(count * 4);

  const p = new THREE.Vector3();
  const sShoulderL = new THREE.Vector3(-lm.shoulderX, lm.shoulderY, 0);
  const sElbowL = new THREE.Vector3(-lm.elbowX, lm.elbowY, 0);
  const sWristL = new THREE.Vector3(-lm.wristX, lm.wristY, 0);
  const sShoulderR = new THREE.Vector3(lm.shoulderX, lm.shoulderY, 0);
  const sElbowR = new THREE.Vector3(lm.elbowX, lm.elbowY, 0);
  const sWristR = new THREE.Vector3(lm.wristX, lm.wristY, 0);

  const torsoCoreX = lm.shoulderX * 0.86;
  const hipBlendHalf = lm.height * 0.045;
  const kneeBlendHalf = lm.height * 0.038;
  const ankleBlendHalf = lm.height * 0.025;
  const neckBlendHalf = lm.height * 0.03;

  const smoothstep = (edge0: number, edge1: number, x: number): number => {
    const t = THREE.MathUtils.clamp((x - edge0) / Math.max(1e-5, edge1 - edge0), 0, 1);
    return t * t * (3 - 2 * t);
  };

  for (let i = 0; i < count; i++) {
    p.fromBufferAttribute(pos, i);
    const absX = Math.abs(p.x);
    const isLeft = p.x < 0;

    const w: Array<[number, number]> = [];
    const addW = (name: BoneName, val: number) => {
      if (val > 0.0005) w.push([boneIndexMap[name], val]);
    };

    if (p.y < lm.hipY + hipBlendHalf) {
      const legFactor = 1 - smoothstep(lm.hipY - hipBlendHalf, lm.hipY + hipBlendHalf, p.y);
      const torsoFactor = 1 - legFactor;

      if (torsoFactor > 0.001) {
        addW('Torso', torsoFactor);
      }

      if (legFactor > 0.001) {
        const sideBlend =
          p.y > lm.crotchY
            ? smoothstep(-lm.height * 0.02, lm.height * 0.02, p.x)
            : p.x >= 0
            ? 1
            : 0;

        const wAnkle = 1 - smoothstep(lm.ankleY - ankleBlendHalf, lm.ankleY + ankleBlendHalf, p.y);
        const wKneeToAnkle = 1 - smoothstep(lm.kneeY - kneeBlendHalf, lm.kneeY + kneeBlendHalf, p.y);
        const thighW = Math.max(0, 1 - wKneeToAnkle);
        const shinW = Math.max(0, wKneeToAnkle - wAnkle);
        const footW = wAnkle;

        const rShare = sideBlend * legFactor;
        const lShare = (1 - sideBlend) * legFactor;

        if (lShare > 0.001) {
          addW('LeftLeg', thighW * lShare);
          addW('LeftKnee', shinW * lShare);
          addW('LeftAnkle', footW * lShare);
        }
        if (rShare > 0.001) {
          addW('RightLeg', thighW * rShare);
          addW('RightKnee', shinW * rShare);
          addW('RightAnkle', footW * rShare);
        }
      }
    } else if (p.y > lm.neckY - neckBlendHalf && absX < torsoCoreX * 0.92) {
      const headFactor = smoothstep(lm.neckY - neckBlendHalf, lm.neckY + neckBlendHalf, p.y);
      addW('Head', headFactor);
      addW('Torso', 1 - headFactor);
    } else {
      const sh = isLeft ? sShoulderL : sShoulderR;
      const el = isLeft ? sElbowL : sElbowR;
      const wr = isLeft ? sWristL : sWristR;

      const dUpper = pointToSegmentDist(p, sh, el);
      const dFore = pointToSegmentDist(p, el, wr);
      const dArm = Math.min(dUpper, dFore);

      const armBandMinY = lm.crotchY - lm.height * 0.06;
      const armBandMaxY = lm.shoulderY + lm.height * 0.1;

      const clearlyOutOfTorso =
        absX > torsoCoreX * 0.94 && p.y >= armBandMinY && p.y <= armBandMaxY;

      let armBlend = 0;
      if (clearlyOutOfTorso) {
        const edgeIn = torsoCoreX * 0.9;
        const edgeOut = torsoCoreX * 1.1;
        armBlend = smoothstep(edgeIn, edgeOut, absX);
        if (p.y < lm.hipY + lm.height * 0.08 && dArm > lm.height * 0.095) {
          armBlend = 0;
        }
      }

      if (armBlend > 0.001) {
        const upperArmName: BoneName = isLeft ? 'LeftArm' : 'RightArm';
        const foreArmName: BoneName = isLeft ? 'LeftElbow' : 'RightElbow';

        const foreBias = smoothstep(-lm.height * 0.028, lm.height * 0.028, dUpper - dFore);
        addW(upperArmName, armBlend * (1 - foreBias));
        addW(foreArmName, armBlend * foreBias);
        addW('Torso', 1 - armBlend);
      } else {
        addW('Torso', 1);
      }
    }

    w.sort((a, b) => b[1] - a[1]);
    let sum = 0;
    const take = Math.min(4, w.length);
    for (let k = 0; k < take; k++) sum += w[k][1];

    if (sum <= 1e-5) {
      skinIndices[i * 4] = boneIndexMap.Torso;
      skinWeights[i * 4] = 1;
    } else {
      for (let k = 0; k < take; k++) {
        skinIndices[i * 4 + k] = w[k][0];
        skinWeights[i * 4 + k] = w[k][1] / sum;
      }
    }
  }

  geo.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
  geo.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
}

function buildVisualKankal(slots: Record<BoneName, BoneSlot>, scale: number): THREE.Group {
  const overlay = new THREE.Group();
  overlay.name = 'AutoRig_Kankal_Overlay';

  const jointGeo = new THREE.SphereGeometry(Math.max(0.024, scale * 0.017), 10, 10);
  const jointMat = new THREE.MeshBasicMaterial({
    color: '#F59E0B',
    depthTest: false,
    transparent: true,
    opacity: 0.94,
  });
  const boneMat = new THREE.MeshBasicMaterial({
    color: '#38BDF8',
    depthTest: false,
    transparent: true,
    opacity: 0.88,
  });

  const up = new THREE.Vector3(0, 1, 0);
  const addedMarkers: THREE.Object3D[] = [];

  for (const name of BONE_NAMES) {
    const slot = slots[name];
    const sphere = new THREE.Mesh(jointGeo, jointMat);
    sphere.renderOrder = 40;
    slot.pivot.add(sphere);
    addedMarkers.push(sphere);

    if (slot.parentSlot) {
      const localOffset = slot.pivot.position.clone();
      const len = localOffset.length();
      if (len > 0.02) {
        const stickGeo = new THREE.CylinderGeometry(
          Math.max(0.008, scale * 0.006),
          Math.max(0.012, scale * 0.009),
          len,
          8
        );
        const stick = new THREE.Mesh(stickGeo, boneMat);
        stick.position.copy(localOffset).multiplyScalar(0.5);
        stick.quaternion.setFromUnitVectors(up, localOffset.clone().normalize());
        stick.renderOrder = 39;
        slot.parentSlot.pivot.add(stick);
        addedMarkers.push(stick);
      }
    }
  }

  overlay.userData.markers = addedMarkers;
  overlay.userData.disposeMarkers = () => {
    addedMarkers.forEach((m) => {
      m.parent?.remove(m);
      const mesh = m as THREE.Mesh;
      if (mesh.geometry && mesh.geometry !== jointGeo) mesh.geometry.dispose();
    });
    jointGeo.dispose();
    jointMat.dispose();
    boneMat.dispose();
  };
  return overlay;
}

export function setKankalVisibility(result: AutoRiggedHeroResult, visible: boolean): void {
  const markers = result.skeletonHelper.userData.markers as THREE.Object3D[] | undefined;
  if (!markers) return;
  for (const m of markers) m.visible = visible;
}

/**
 * Resets a CharacterRig smoothly back to neutral standing pose.
 */
export function resetCharacterRigPose(rig: CharacterRig, hipY = 0.94): void {
  rig.torso.position.y = hipY;
  rig.leftLeg.position.y = hipY;
  rig.rightLeg.position.y = hipY;
  rig.torso.rotation.set(0, 0, 0);
  rig.headGroup?.rotation.set(0, 0, 0);
  rig.leftLeg.rotation.set(0, 0, 0);
  rig.rightLeg.rotation.set(0, 0, 0);
  rig.leftKnee.rotation.set(0, 0, 0);
  rig.rightKnee.rotation.set(0, 0, 0);
  rig.leftAnkle.rotation.set(0, 0, 0);
  rig.rightAnkle.rotation.set(0, 0, 0);
  rig.leftArm.rotation.set(0, 0, 0);
  rig.rightArm.rotation.set(0, 0, 0);
  rig.leftElbow.rotation.set(0, 0, 0);
  rig.rightElbow.rotation.set(0, 0, 0);
}

/**
 * Drives ALL A-to-Z game animations (`IDLE`, `WALK`, `RUN`, `SWIM`, `JUMP`, `PUNCH`,
 * `SIT`, `FLY`, `BOW_AIM`) on any auto-rigged `CharacterRig` matching exact
 * Astras of Bharata joint sign conventions (+Z forward, -X left, +X right).
 */
export function applyCharacterAnimPose(
  result: AutoRiggedHeroResult,
  state: CharacterAnimState,
  elapsedSec: number
): void {
  const rig = result.rig;
  const baseHipY = result.landmarks.hipY;
  const t = elapsedSec;

  resetCharacterRigPose(rig, baseHipY);

  switch (state) {
    case 'IDLE': {
      const breath = Math.sin(t * 2.1);
      rig.torso.rotation.x = breath * 0.025;
      rig.headGroup?.rotation.set(Math.sin(t * 1.1) * 0.03, Math.sin(t * 0.7) * 0.06, 0);
      rig.leftArm.rotation.set(0.05 + breath * 0.02, 0, 0.08 + breath * 0.02);
      rig.rightArm.rotation.set(0.05 - breath * 0.02, 0, -0.08 - breath * 0.02);
      rig.leftElbow.rotation.x = -0.18;
      rig.rightElbow.rotation.x = -0.18;
      break;
    }
    case 'WALK': {
      const p = t * 5.2;
      const bob = Math.abs(Math.sin(p)) * 0.035;
      rig.torso.position.y = baseHipY + bob;
      rig.leftLeg.position.y = baseHipY + bob;
      rig.rightLeg.position.y = baseHipY + bob;
      rig.torso.rotation.set(0.06, Math.sin(p) * 0.12, Math.cos(p) * 0.03);
      rig.leftLeg.rotation.x = Math.sin(p) * 0.52;
      rig.rightLeg.rotation.x = -Math.sin(p) * 0.52;
      rig.leftKnee.rotation.x = Math.max(0, -Math.cos(p)) * 0.72;
      rig.rightKnee.rotation.x = Math.max(0, Math.cos(p)) * 0.72;
      rig.leftAnkle.rotation.x = -rig.leftLeg.rotation.x * 0.28;
      rig.rightAnkle.rotation.x = -rig.rightLeg.rotation.x * 0.28;
      rig.leftArm.rotation.set(-Math.sin(p) * 0.45, 0, 0.08);
      rig.rightArm.rotation.set(Math.sin(p) * 0.45, 0, -0.08);
      rig.leftElbow.rotation.x = -0.28 - Math.max(0, Math.sin(p)) * 0.22;
      rig.rightElbow.rotation.x = -0.28 - Math.max(0, -Math.sin(p)) * 0.22;
      break;
    }
    case 'RUN': {
      const p = t * 9.8;
      const bob = Math.abs(Math.sin(p)) * 0.085;
      rig.torso.position.y = baseHipY + bob;
      rig.leftLeg.position.y = baseHipY + bob;
      rig.rightLeg.position.y = baseHipY + bob;
      rig.torso.rotation.set(0.24, Math.sin(p) * 0.2, Math.cos(p) * 0.04);
      rig.headGroup?.rotation.set(-0.18, -Math.sin(p) * 0.08, 0);
      rig.leftLeg.rotation.x = Math.sin(p) * 0.88;
      rig.rightLeg.rotation.x = -Math.sin(p) * 0.88;
      rig.leftKnee.rotation.x = Math.max(0.08, -Math.cos(p)) * 1.18;
      rig.rightKnee.rotation.x = Math.max(0.08, Math.cos(p)) * 1.18;
      rig.leftAnkle.rotation.x = Math.sin(p) * 0.2;
      rig.rightAnkle.rotation.x = -Math.sin(p) * 0.2;
      rig.leftArm.rotation.set(-Math.sin(p) * 0.85, 0, 0.14);
      rig.rightArm.rotation.set(Math.sin(p) * 0.85, 0, -0.14);
      rig.leftElbow.rotation.x = -0.95;
      rig.rightElbow.rotation.x = -0.95;
      break;
    }
    case 'SWIM': {
      // Horizontal freestyle swim with straight trailing legs (exact game rule!)
      const p = t * 4.4;
      rig.torso.rotation.set(1.38, Math.sin(p) * 0.22, 0);
      rig.headGroup?.rotation.set(-1.12, 0, 0);
      // Straight legs fluttering gently — never bent forward at knees!
      rig.leftLeg.rotation.x = 1.48 + Math.sin(p * 2.2) * 0.24;
      rig.rightLeg.rotation.x = 1.48 - Math.sin(p * 2.2) * 0.24;
      rig.leftKnee.rotation.x = 0.06;
      rig.rightKnee.rotation.x = 0.06;
      rig.leftAnkle.rotation.x = 0.35;
      rig.rightAnkle.rotation.x = 0.35;
      // Alternating overhead freestyle strokes
      rig.leftArm.rotation.set(-Math.PI * 0.5 + Math.cos(p) * 1.35, 0, 0.22);
      rig.rightArm.rotation.set(-Math.PI * 0.5 - Math.cos(p) * 1.35, 0, -0.22);
      rig.leftElbow.rotation.x = -0.35;
      rig.rightElbow.rotation.x = -0.35;
      break;
    }
    case 'JUMP': {
      const p = (Math.sin(t * 3.8) + 1) * 0.5;
      const lift = Math.sin(p * Math.PI) * 0.55;
      rig.torso.position.y = baseHipY + lift;
      rig.leftLeg.position.y = baseHipY + lift;
      rig.rightLeg.position.y = baseHipY + lift;
      rig.torso.rotation.x = 0.14 * Math.sin(p * Math.PI);
      rig.leftLeg.rotation.x = -0.58 * Math.sin(p * Math.PI);
      rig.rightLeg.rotation.x = 0.26 * Math.sin(p * Math.PI);
      rig.leftKnee.rotation.x = 0.85 * Math.sin(p * Math.PI);
      rig.rightKnee.rotation.x = 0.42 * Math.sin(p * Math.PI);
      rig.leftArm.rotation.set(-1.15 * Math.sin(p * Math.PI), 0, 0.28);
      rig.rightArm.rotation.set(-1.15 * Math.sin(p * Math.PI), 0, -0.28);
      rig.leftElbow.rotation.x = -0.45;
      rig.rightElbow.rotation.x = -0.45;
      break;
    }
    case 'PUNCH': {
      const cycle = t * 5.2;
      const alt = Math.sin(cycle) >= 0;
      const hit = Math.pow(Math.abs(Math.sin(cycle)), 0.7);
      rig.torso.rotation.set(0.14, (alt ? -0.36 : 0.36) * hit, 0);
      rig.leftLeg.rotation.x = -0.26;
      rig.rightLeg.rotation.x = 0.28;
      rig.leftKnee.rotation.x = 0.28;
      rig.rightKnee.rotation.x = 0.18;
      if (alt) {
        rig.rightArm.rotation.set(-1.52 * hit, 0, -0.1);
        rig.rightElbow.rotation.x = -0.12;
        rig.leftArm.rotation.set(-0.55, 0, 0.25);
        rig.leftElbow.rotation.x = -1.35;
      } else {
        rig.leftArm.rotation.set(-1.52 * hit, 0, 0.1);
        rig.leftElbow.rotation.x = -0.12;
        rig.rightArm.rotation.set(-0.55, 0, -0.25);
        rig.rightElbow.rotation.x = -1.35;
      }
      break;
    }
    case 'SIT': {
      const breath = Math.sin(t * 2.1) * 0.02;
      rig.torso.position.y = baseHipY - 0.16;
      rig.leftLeg.position.y = baseHipY - 0.16;
      rig.rightLeg.position.y = baseHipY - 0.16;
      rig.torso.rotation.x = -0.04 + breath;
      rig.leftLeg.rotation.x = -1.46;
      rig.rightLeg.rotation.x = -1.46;
      rig.leftKnee.rotation.x = 1.38;
      rig.rightKnee.rotation.x = 1.38;
      rig.leftAnkle.rotation.x = 0.08;
      rig.rightAnkle.rotation.x = 0.08;
      rig.leftArm.rotation.set(-0.76, 0, 0.1);
      rig.rightArm.rotation.set(-0.76, 0, -0.1);
      rig.leftElbow.rotation.x = -0.72;
      rig.rightElbow.rotation.x = -0.72;
      break;
    }
    case 'FLY': {
      const hover = Math.sin(t * 2.8) * 0.14;
      rig.torso.position.y = baseHipY + 0.35 + hover;
      rig.leftLeg.position.y = baseHipY + 0.35 + hover;
      rig.rightLeg.position.y = baseHipY + 0.35 + hover;
      rig.torso.rotation.x = 0.92;
      if (rig.headGroup) rig.headGroup.rotation.x = -0.72;
      rig.leftLeg.rotation.x = 1.05;
      rig.rightLeg.rotation.x = 0.9;
      rig.leftKnee.rotation.x = 0.16;
      rig.rightKnee.rotation.x = 0.38;
      rig.leftArm.rotation.set(-2.6, 0, 0.12);
      rig.rightArm.rotation.set(-0.35, 0, -0.22);
      rig.leftElbow.rotation.x = -0.1;
      rig.rightElbow.rotation.x = -0.5;
      break;
    }
    case 'BOW_AIM': {
      const breath = Math.sin(t * 2.0) * 0.015;
      rig.torso.rotation.set(0.05 + breath, -0.45, 0);
      rig.headGroup?.rotation.set(-0.04, 0.42, 0);
      rig.leftLeg.rotation.x = -0.22;
      rig.rightLeg.rotation.x = 0.24;
      rig.leftKnee.rotation.x = 0.24;
      rig.leftArm.rotation.set(-1.5, 0.35, 0);
      rig.leftElbow.rotation.x = -0.06;
      rig.rightArm.rotation.set(-1.42, -0.2, -0.18);
      rig.rightElbow.rotation.x = -1.65;
      break;
    }
  }
}

/**
 * Automatically converts ANY 3D character (GLB/GLTF) into a fully rigged,
 * smooth-skinned Astras of Bharata `CharacterRig` with a 13-bone Kankal skeleton,
 * automatic T-pose/A-pose arm relaxation, ground seating, and full A-to-Z game
 * animation readiness!
 */
export function autoRigCharacterForGame(
  sourceRoot: THREE.Object3D,
  name: string,
  options: AutoRigOptions = {}
): AutoRiggedHeroResult {
  const targetHeight = options.targetHeight ?? 1.82;
  const flipFacing = options.flipFacing ?? false;
  const showSkeleton = options.showSkeleton ?? false;
  const relaxArms = options.relaxArms ?? true;

  const existingSkelInfo = inspectExistingSkeleton(sourceRoot);

  // Clone subtree & normalize height/ground/center
  const clone = sourceRoot.clone(true);
  clone.updateMatrixWorld(true);

  const rawBox = new THREE.Box3().setFromObject(clone);
  if (rawBox.isEmpty()) {
    throw new Error('Imported 3D model contains no renderable mesh geometry.');
  }

  const rawSize = new THREE.Vector3();
  rawBox.getSize(rawSize);
  const scale = targetHeight / Math.max(0.01, rawSize.y);

  const normGroup = new THREE.Group();
  normGroup.add(clone);
  normGroup.scale.setScalar(scale);
  if (flipFacing) {
    normGroup.rotation.y = Math.PI;
  }
  normGroup.updateMatrixWorld(true);

  const normBox = new THREE.Box3().setFromObject(normGroup);
  const normCenter = new THREE.Vector3();
  normBox.getCenter(normCenter);
  normGroup.position.x -= normCenter.x;
  normGroup.position.z -= normCenter.z;
  normGroup.position.y -= normBox.min.y;
  normGroup.updateMatrixWorld(true);

  const extractedMeshes: Array<{
    geo: THREE.BufferGeometry;
    mat: THREE.Material | THREE.Material[];
    name: string;
  }> = [];
  normGroup.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (!m.isMesh || !m.geometry || !m.geometry.attributes.position) return;
    if (m.geometry.attributes.position.count < 3) return;
    const baked = m.geometry.clone();
    m.updateMatrixWorld(true);
    baked.applyMatrix4(m.matrixWorld);
    baked.deleteAttribute('skinIndex');
    baked.deleteAttribute('skinWeight');
    if (!baked.attributes.normal) baked.computeVertexNormals();
    baked.computeBoundingBox();
    baked.computeBoundingSphere();

    const clonedMat = Array.isArray(m.material)
      ? m.material.map((mt) => mt.clone())
      : m.material.clone();
    extractedMeshes.push({
      geo: baked,
      mat: clonedMat,
      name: m.name || `Part_${extractedMeshes.length + 1}`,
    });
  });

  if (extractedMeshes.length === 0) {
    throw new Error('No triangle meshes found in the imported character file.');
  }

  // Step 1: Detect real anatomical joint landmarks from vertex slices
  const tempMeshes = extractedMeshes.map((e) => new THREE.Mesh(e.geo));
  const lm = detectHumanoidLandmarks(tempMeshes, existingSkelInfo);

  // Step 2: Automatically relax T-pose or wide A-pose arms down into neutral standing stance!
  if (relaxArms) {
    const dx = Math.max(0.001, lm.elbowX - lm.shoulderX);
    const dy = lm.shoulderY - lm.elbowY; // positive when arm hangs downward
    const currentAngleFromDown = Math.atan2(dx, Math.max(-0.5, dy));
    const targetNaturalAngle = 0.16; // ~9° relaxed hero stance beside torso
    const neededDrop =
      options.customArmDropRad !== undefined
        ? options.customArmDropRad
        : currentAngleFromDown > 0.24
        ? THREE.MathUtils.clamp(currentAngleFromDown - targetNaturalAngle, 0, Math.PI * 0.48)
        : 0;
    if (neededDrop > 0.04) {
      bakeArmRelaxationOntoMeshes(extractedMeshes, lm, neededDrop);
    }
  }

  // Step 3: Build hierarchical CharacterRig Groups + inner THREE.Bones
  const root = new THREE.Group();
  root.name = `AutoRig_${name}`;

  const makeSlot = (
    bName: BoneName,
    worldPos: THREE.Vector3,
    parentSlot: BoneSlot | null
  ): BoneSlot => {
    const pivot = new THREE.Group();
    pivot.name = `RigPivot_${bName}`;
    const bone = new THREE.Bone();
    bone.name = `Bone_${bName}`;
    pivot.add(bone);

    if (parentSlot) {
      pivot.position.copy(worldPos).sub(parentSlot.worldRestPos);
      parentSlot.pivot.add(pivot);
    } else {
      pivot.position.copy(worldPos);
      root.add(pivot);
    }
    return {
      name: bName,
      pivot,
      bone,
      parentSlot,
      worldRestPos: worldPos.clone(),
    };
  };

  const hips = makeSlot('Hips', new THREE.Vector3(0, lm.hipY, 0), null);
  const torso = makeSlot('Torso', new THREE.Vector3(0, lm.hipY, 0), null);
  const head = makeSlot('Head', new THREE.Vector3(0, lm.headY, 0), torso);

  const leftArm = makeSlot('LeftArm', new THREE.Vector3(-lm.shoulderX, lm.shoulderY, 0), torso);
  const leftElbow = makeSlot('LeftElbow', new THREE.Vector3(-lm.elbowX, lm.elbowY, 0), leftArm);

  const rightArm = makeSlot('RightArm', new THREE.Vector3(lm.shoulderX, lm.shoulderY, 0), torso);
  const rightElbow = makeSlot('RightElbow', new THREE.Vector3(lm.elbowX, lm.elbowY, 0), rightArm);

  const leftLeg = makeSlot('LeftLeg', new THREE.Vector3(-lm.hipX, lm.hipY, 0), null);
  const leftKnee = makeSlot('LeftKnee', new THREE.Vector3(-lm.hipX, lm.kneeY, 0), leftLeg);
  const leftAnkle = makeSlot('LeftAnkle', new THREE.Vector3(-lm.hipX, lm.ankleY, 0), leftKnee);

  const rightLeg = makeSlot('RightLeg', new THREE.Vector3(lm.hipX, lm.hipY, 0), null);
  const rightKnee = makeSlot('RightKnee', new THREE.Vector3(lm.hipX, lm.kneeY, 0), rightLeg);
  const rightAnkle = makeSlot('RightAnkle', new THREE.Vector3(lm.hipX, lm.ankleY, 0), rightKnee);

  const slots: Record<BoneName, BoneSlot> = {
    Hips: hips,
    Torso: torso,
    Head: head,
    LeftArm: leftArm,
    LeftElbow: leftElbow,
    RightArm: rightArm,
    RightElbow: rightElbow,
    LeftLeg: leftLeg,
    LeftKnee: leftKnee,
    LeftAnkle: leftAnkle,
    RightLeg: rightLeg,
    RightKnee: rightKnee,
    RightAnkle: rightAnkle,
  };

  const leftHandAnchor = new THREE.Object3D();
  leftHandAnchor.name = 'LeftHandAnchor';
  leftHandAnchor.position.set(-(lm.wristX - lm.elbowX), lm.wristY - lm.elbowY, 0);
  leftElbow.pivot.add(leftHandAnchor);

  const rightHandAnchor = new THREE.Object3D();
  rightHandAnchor.name = 'RightHandAnchor';
  rightHandAnchor.position.set(lm.wristX - lm.elbowX, lm.wristY - lm.elbowY, 0);
  rightElbow.pivot.add(rightHandAnchor);

  const boneArray: THREE.Bone[] = BONE_NAMES.map((bn) => slots[bn].bone);
  const bonesRecord = BONE_NAMES.reduce((acc, bn) => {
    acc[bn] = slots[bn].bone;
    return acc;
  }, {} as Record<BoneName, THREE.Bone>);
  const boneIndexMap = BONE_NAMES.reduce((acc, bn, idx) => {
    acc[bn] = idx;
    return acc;
  }, {} as Record<BoneName, number>);

  root.updateMatrixWorld(true);
  const skeleton = new THREE.Skeleton(boneArray);

  const skinnedMeshes: THREE.SkinnedMesh[] = [];
  for (const item of extractedMeshes) {
    computeHumanoidSkinAttributes(item.geo, lm, boneIndexMap);
    const skinned = new THREE.SkinnedMesh(item.geo, item.mat);
    skinned.name = item.name;
    skinned.castShadow = true;
    skinned.receiveShadow = true;
    skinned.frustumCulled = false;
    root.add(skinned);
    skinned.bind(skeleton);
    skinnedMeshes.push(skinned);
  }

  const contactShadow = createHeroContactShadow();
  root.add(contactShadow);

  const skeletonHelper = buildVisualKankal(slots, lm.height);

  const rig: CharacterRig = {
    root,
    torso: torso.pivot,
    headGroup: head.pivot,
    leftLeg: leftLeg.pivot,
    rightLeg: rightLeg.pivot,
    leftKnee: leftKnee.pivot,
    rightKnee: rightKnee.pivot,
    leftAnkle: leftAnkle.pivot,
    rightAnkle: rightAnkle.pivot,
    leftArm: leftArm.pivot,
    rightArm: rightArm.pivot,
    leftElbow: leftElbow.pivot,
    rightElbow: rightElbow.pivot,
    leftHandAnchor,
    rightHandAnchor,
    contactShadow,
  };

  const result: AutoRiggedHeroResult = {
    name,
    rig,
    landmarks: lm,
    skeletonHelper,
    skinnedMeshes,
    bones: bonesRecord,
    skeleton,
    dispose: () => {
      const disposeMarkers = skeletonHelper.userData.disposeMarkers as (() => void) | undefined;
      disposeMarkers?.();
      for (const sm of skinnedMeshes) {
        sm.geometry.dispose();
        const mats = Array.isArray(sm.material) ? sm.material : [sm.material];
        mats.forEach((mt) => mt.dispose());
      }
      skeleton.dispose();
      contactShadow.geometry.dispose();
      (contactShadow.material as THREE.Material).dispose();
    },
  };

  setKankalVisibility(result, showSkeleton);
  return result;
}

export async function loadAndAutoRigCharacterGlb(
  source: string | ArrayBuffer | File,
  name: string,
  options: AutoRigOptions = {}
): Promise<AutoRiggedHeroResult> {
  const loader = new GLTFLoader();
  let sceneRoot: THREE.Group;

  if (typeof source === 'string') {
    const gltf = await loader.loadAsync(source);
    sceneRoot = gltf.scene;
  } else {
    const buffer = source instanceof File ? await source.arrayBuffer() : source;
    const gltf = await new Promise<{ scene: THREE.Group }>((resolve, reject) => {
      loader.parse(buffer, '', resolve, reject);
    });
    sceneRoot = gltf.scene;
  }

  return autoRigCharacterForGame(sceneRoot, name, options);
}
