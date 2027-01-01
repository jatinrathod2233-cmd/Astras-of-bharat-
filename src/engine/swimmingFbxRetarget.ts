import * as THREE from 'three';
import { FBXLoader } from 'three/examples/jsm/loaders/FBXLoader.js';

export interface SwimmingPoseSample {
  hipOffsetY: number;
  torsoRotX: number;
  torsoRotY: number;
  torsoRotZ: number;
  headRotX: number;
  headRotY: number;
  leftArmX: number;
  leftArmZ: number;
  rightArmX: number;
  rightArmZ: number;
  leftElbowX: number;
  rightElbowX: number;
  leftLegX: number;
  leftLegZ: number;
  rightLegX: number;
  rightLegZ: number;
  leftKneeX: number;
  rightKneeX: number;
  leftAnkleX: number;
  rightAnkleX: number;
}

interface SampledSwimmingClip {
  duration: number;
  frameCount: number;
  hipOffsetY: Float32Array;
  torsoRotX: Float32Array;
  torsoRotY: Float32Array;
  torsoRotZ: Float32Array;
  headRotX: Float32Array;
  headRotY: Float32Array;
  leftArmX: Float32Array;
  leftArmZ: Float32Array;
  rightArmX: Float32Array;
  rightArmZ: Float32Array;
  leftElbowX: Float32Array;
  rightElbowX: Float32Array;
  leftLegX: Float32Array;
  leftLegZ: Float32Array;
  rightLegX: Float32Array;
  rightLegZ: Float32Array;
  leftKneeX: Float32Array;
  rightKneeX: Float32Array;
  leftAnkleX: Float32Array;
  rightAnkleX: Float32Array;
}

const SAMPLE_COUNT = 64;
const SWIMMING_FBX_URL = '/animations/Swimming.fbx';

let cachedClip: SampledSwimmingClip | null = null;
let loadPromise: Promise<boolean> | null = null;

function clamp(v: number, min: number, max: number): number {
  return v < min ? min : v > max ? max : v;
}

function unwrapAngle(prev: number, curr: number): number {
  let d = curr - prev;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return prev + d;
}

function findMixamoBone(root: THREE.Object3D, suffix: string): THREE.Object3D | null {
  const target = suffix.toLowerCase();
  let exact: THREE.Object3D | null = null;
  let fuzzy: THREE.Object3D | null = null;
  root.traverse((obj) => {
    const n = obj.name.toLowerCase();
    // Skip duplicate skin mesh names like "mixamorig:Hips_skin"
    if (n.endsWith('_skin')) return;
    if (n === `mixamorig:${target}` || n === `mixamorig${target}` || n === target) {
      exact = obj;
    } else if (!fuzzy && n.endsWith(`:${target}`)) {
      fuzzy = obj;
    }
  });
  return exact ?? fuzzy;
}

function disposeObjectTree(root: THREE.Object3D): void {
  root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (mesh.geometry) {
      mesh.geometry.dispose();
    }
    if (mesh.material) {
      const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
      for (const m of mats) {
        const std = m as THREE.MeshStandardMaterial;
        std.map?.dispose();
        std.normalMap?.dispose();
        std.roughnessMap?.dispose();
        std.metalnessMap?.dispose();
        std.emissiveMap?.dispose();
        m.dispose();
      }
    }
  });
}

/**
 * Retargets Mixamo Swimming.fbx via 3D bone-direction vectors into a compact
 * cyclic table compatible with CharacterRig (heroes + swimming NPCs).
 * Completely immune to FBX T-pose roll offsets & Z-up/Y-up conversion quirks.
 */
function sampleMixamoSwimmingClip(
  fbxRoot: THREE.Object3D,
  clip: THREE.AnimationClip
): SampledSwimmingClip | null {
  const hips = findMixamoBone(fbxRoot, 'Hips');
  const spine2 =
    findMixamoBone(fbxRoot, 'Spine2') ??
    findMixamoBone(fbxRoot, 'Spine1') ??
    findMixamoBone(fbxRoot, 'Spine');
  const head = findMixamoBone(fbxRoot, 'Head') ?? findMixamoBone(fbxRoot, 'Neck');
  const leftArm = findMixamoBone(fbxRoot, 'LeftArm');
  const leftForeArm = findMixamoBone(fbxRoot, 'LeftForeArm');
  const leftHand = findMixamoBone(fbxRoot, 'LeftHand');
  const rightArm = findMixamoBone(fbxRoot, 'RightArm');
  const rightForeArm = findMixamoBone(fbxRoot, 'RightForeArm');
  const rightHand = findMixamoBone(fbxRoot, 'RightHand');
  const leftUpLeg = findMixamoBone(fbxRoot, 'LeftUpLeg');
  const leftLeg = findMixamoBone(fbxRoot, 'LeftLeg');
  const leftFoot = findMixamoBone(fbxRoot, 'LeftFoot');
  const rightUpLeg = findMixamoBone(fbxRoot, 'RightUpLeg');
  const rightLeg = findMixamoBone(fbxRoot, 'RightLeg');
  const rightFoot = findMixamoBone(fbxRoot, 'RightFoot');

  if (
    !hips ||
    !spine2 ||
    !leftArm ||
    !leftForeArm ||
    !leftHand ||
    !rightArm ||
    !rightForeArm ||
    !rightHand ||
    !leftUpLeg ||
    !leftLeg ||
    !leftFoot ||
    !rightUpLeg ||
    !rightLeg ||
    !rightFoot
  ) {
    return null;
  }

  const duration = Math.max(0.25, clip.duration);
  const out: SampledSwimmingClip = {
    duration,
    frameCount: SAMPLE_COUNT,
    hipOffsetY: new Float32Array(SAMPLE_COUNT),
    torsoRotX: new Float32Array(SAMPLE_COUNT),
    torsoRotY: new Float32Array(SAMPLE_COUNT),
    torsoRotZ: new Float32Array(SAMPLE_COUNT),
    headRotX: new Float32Array(SAMPLE_COUNT),
    headRotY: new Float32Array(SAMPLE_COUNT),
    leftArmX: new Float32Array(SAMPLE_COUNT),
    leftArmZ: new Float32Array(SAMPLE_COUNT),
    rightArmX: new Float32Array(SAMPLE_COUNT),
    rightArmZ: new Float32Array(SAMPLE_COUNT),
    leftElbowX: new Float32Array(SAMPLE_COUNT),
    rightElbowX: new Float32Array(SAMPLE_COUNT),
    leftLegX: new Float32Array(SAMPLE_COUNT),
    leftLegZ: new Float32Array(SAMPLE_COUNT),
    rightLegX: new Float32Array(SAMPLE_COUNT),
    rightLegZ: new Float32Array(SAMPLE_COUNT),
    leftKneeX: new Float32Array(SAMPLE_COUNT),
    rightKneeX: new Float32Array(SAMPLE_COUNT),
    leftAnkleX: new Float32Array(SAMPLE_COUNT),
    rightAnkleX: new Float32Array(SAMPLE_COUNT),
  };

  const mixer = new THREE.AnimationMixer(fbxRoot);
  const action = mixer.clipAction(clip);
  action.play();

  const pHips = new THREE.Vector3();
  const pSpine = new THREE.Vector3();
  const pHead = new THREE.Vector3();
  const pLA = new THREE.Vector3();
  const pLFA = new THREE.Vector3();
  const pLH = new THREE.Vector3();
  const pRA = new THREE.Vector3();
  const pRFA = new THREE.Vector3();
  const pRH = new THREE.Vector3();
  const pLUL = new THREE.Vector3();
  const pLL = new THREE.Vector3();
  const pLF = new THREE.Vector3();
  const pRUL = new THREE.Vector3();
  const pRL = new THREE.Vector3();
  const pRF = new THREE.Vector3();

  const uTorso = new THREE.Vector3();
  const rShoulder = new THREE.Vector3();
  const fTorso = new THREE.Vector3();
  const rTorso = new THREE.Vector3();
  const mTorso = new THREE.Matrix4();
  const qTorso = new THREE.Quaternion();
  const qTorsoInv = new THREE.Quaternion();
  const eTorso = new THREE.Euler(0, 0, 0, 'YXZ');

  const v1 = new THREE.Vector3();
  const v2 = new THREE.Vector3();

  // First pass: measure average hip Y and facing sign across frame 0
  mixer.setTime(0);
  fbxRoot.updateMatrixWorld(true);
  leftArm.getWorldPosition(pLA);
  rightArm.getWorldPosition(pRA);
  hips.getWorldPosition(pHips);
  spine2.getWorldPosition(pSpine);
  const refLen = Math.max(0.01, pHips.distanceTo(pSpine));
  const rawHipYs: number[] = [];

  for (let i = 0; i < SAMPLE_COUNT; i++) {
    const t = (i / SAMPLE_COUNT) * duration;
    mixer.setTime(t);
    fbxRoot.updateMatrixWorld(true);

    hips.getWorldPosition(pHips);
    spine2.getWorldPosition(pSpine);
    if (head) head.getWorldPosition(pHead);
    leftArm.getWorldPosition(pLA);
    leftForeArm.getWorldPosition(pLFA);
    leftHand.getWorldPosition(pLH);
    rightArm.getWorldPosition(pRA);
    rightForeArm.getWorldPosition(pRFA);
    rightHand.getWorldPosition(pRH);
    leftUpLeg.getWorldPosition(pLUL);
    leftLeg.getWorldPosition(pLL);
    leftFoot.getWorldPosition(pLF);
    rightUpLeg.getWorldPosition(pRUL);
    rightLeg.getWorldPosition(pRL);
    rightFoot.getWorldPosition(pRF);

    rawHipYs.push(pHips.y);

    // Torso orthonormal basis (CharacterRig faces +Z, left shoulder = +X, up = +Y)
    uTorso.subVectors(pSpine, pHips).normalize();
    rShoulder.subVectors(pLA, pRA).normalize();
    fTorso.crossVectors(rShoulder, uTorso).normalize();
    if (fTorso.lengthSq() < 0.001) fTorso.set(0, -1, 0);
    rTorso.crossVectors(uTorso, fTorso).normalize();

    mTorso.makeBasis(rTorso, uTorso, fTorso);
    qTorso.setFromRotationMatrix(mTorso);
    qTorsoInv.copy(qTorso).invert();
    eTorso.setFromQuaternion(qTorso, 'YXZ');

    // Straight streamlined prone swimming posture (zero crooked twisting/folding)
    out.torsoRotX[i] = clamp(eTorso.x, 0.72, 1.12);
    out.torsoRotY[i] = clamp(eTorso.y, -0.10, 0.10);
    out.torsoRotZ[i] = clamp(eTorso.z, -0.10, 0.10);

    // Head lifted slightly relative to prone torso so swimmer breathes/looks forward
    if (head) {
      v1.subVectors(pHead, pSpine).normalize().applyQuaternion(qTorsoInv);
      const rawHeadPitch = Math.atan2(v1.z, Math.max(0.1, v1.y));
      out.headRotX[i] = clamp(-out.torsoRotX[i] * 0.58 + rawHeadPitch * 0.35, -0.95, 0.2);
      out.headRotY[i] = clamp(-Math.atan2(v1.x, Math.max(0.1, v1.y)) * 0.5, -0.55, 0.55);
    } else {
      out.headRotX[i] = -out.torsoRotX[i] * 0.55;
      out.headRotY[i] = 0;
    }

    // Left Arm (in torso local space: rest hangs along -Y, forward is +Z, outward is +X)
    v1.subVectors(pLFA, pLA).normalize().applyQuaternion(qTorsoInv);
    const lArmXRaw = Math.atan2(-v1.z, -v1.y);
    out.leftArmX[i] = i === 0 ? lArmXRaw : unwrapAngle(out.leftArmX[i - 1], lArmXRaw);
    out.leftArmZ[i] = clamp(Math.asin(clamp(v1.x, -1, 1)), -0.35, 1.25);

    // Right Arm (in torso local space: outward is -X)
    v1.subVectors(pRFA, pRA).normalize().applyQuaternion(qTorsoInv);
    const rArmXRaw = Math.atan2(-v1.z, -v1.y);
    out.rightArmX[i] = i === 0 ? rArmXRaw : unwrapAngle(out.rightArmX[i - 1], rArmXRaw);
    out.rightArmZ[i] = clamp(Math.asin(clamp(v1.x, -1, 1)), -1.25, 0.35);

    // Elbow flexion (negative rotation.x bends forward in CharacterRig)
    v1.subVectors(pLFA, pLA).normalize();
    v2.subVectors(pLH, pLFA).normalize();
    out.leftElbowX[i] = -clamp(Math.acos(clamp(v1.dot(v2), -1, 1)), 0.06, 2.05);

    v1.subVectors(pRFA, pRA).normalize();
    v2.subVectors(pRH, pRFA).normalize();
    out.rightElbowX[i] = -clamp(Math.acos(clamp(v1.dot(v2), -1, 1)), 0.06, 2.05);

    // Left & Right Legs kept straight & aligned horizontally behind the swimmer with subtle flutter kick
    v1.subVectors(pLL, pLUL).normalize().applyQuaternion(qTorsoInv);
    out.leftLegX[i] = clamp(Math.atan2(-v1.z, -v1.y), -0.18, 0.18);
    out.leftLegZ[i] = clamp(Math.asin(clamp(v1.x, -0.5, 0.5)), -0.06, 0.08);

    v1.subVectors(pRL, pRUL).normalize().applyQuaternion(qTorsoInv);
    out.rightLegX[i] = clamp(Math.atan2(-v1.z, -v1.y), -0.18, 0.18);
    out.rightLegZ[i] = clamp(Math.asin(clamp(v1.x, -0.5, 0.5)), -0.08, 0.06);

    // Keep knees straight (virtually zero bending/frog-crouch while swimming)
    v1.subVectors(pLL, pLUL).normalize();
    v2.subVectors(pLF, pLL).normalize();
    out.leftKneeX[i] = clamp(Math.acos(clamp(v1.dot(v2), -1, 1)), 0.02, 0.12);

    v1.subVectors(pRL, pRUL).normalize();
    v2.subVectors(pRF, pRL).normalize();
    out.rightKneeX[i] = clamp(Math.acos(clamp(v1.dot(v2), -1, 1)), 0.02, 0.12);

    // Clean plantar-flexed streamlined ankles
    out.leftAnkleX[i] = clamp(0.32 + out.leftKneeX[i] * 0.25, 0.26, 0.48);
    out.rightAnkleX[i] = clamp(0.32 + out.rightKneeX[i] * 0.25, 0.26, 0.48);
  }

  // Center hip vertical oscillation around 0 (scaled conservatively to meters)
  let avgHipY = 0;
  for (let i = 0; i < SAMPLE_COUNT; i++) avgHipY += rawHipYs[i];
  avgHipY /= SAMPLE_COUNT;
  const meterScale = clamp(0.45 / refLen, 0.002, 1.0);
  for (let i = 0; i < SAMPLE_COUNT; i++) {
    out.hipOffsetY[i] = clamp((rawHipYs[i] - avgHipY) * meterScale, -0.09, 0.09);
  }

  // 2-pass cyclic Gaussian smoothing so Swimming.fbx strokes glide with zero frame jitter
  const smoothCyclic = (arr: Float32Array) => {
    const tmp = new Float32Array(SAMPLE_COUNT);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const p = arr[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT];
        const c = arr[i];
        const n = arr[(i + 1) % SAMPLE_COUNT];
        tmp[i] = p * 0.22 + c * 0.56 + n * 0.22;
      }
      arr.set(tmp);
    }
  };
  const smoothCyclicAngle = (arr: Float32Array) => {
    const tmp = new Float32Array(SAMPLE_COUNT);
    for (let pass = 0; pass < 2; pass++) {
      for (let i = 0; i < SAMPLE_COUNT; i++) {
        const c = arr[i];
        const p = unwrapAngle(c, arr[(i - 1 + SAMPLE_COUNT) % SAMPLE_COUNT]);
        const n = unwrapAngle(c, arr[(i + 1) % SAMPLE_COUNT]);
        tmp[i] = p * 0.22 + c * 0.56 + n * 0.22;
      }
      arr.set(tmp);
    }
  };

  smoothCyclic(out.hipOffsetY);
  smoothCyclic(out.torsoRotX);
  smoothCyclic(out.torsoRotY);
  smoothCyclic(out.torsoRotZ);
  smoothCyclic(out.headRotX);
  smoothCyclic(out.headRotY);
  smoothCyclicAngle(out.leftArmX);
  smoothCyclic(out.leftArmZ);
  smoothCyclicAngle(out.rightArmX);
  smoothCyclic(out.rightArmZ);
  smoothCyclic(out.leftElbowX);
  smoothCyclic(out.rightElbowX);
  smoothCyclic(out.leftLegX);
  smoothCyclic(out.leftLegZ);
  smoothCyclic(out.rightLegX);
  smoothCyclic(out.rightLegZ);
  smoothCyclic(out.leftKneeX);
  smoothCyclic(out.rightKneeX);
  smoothCyclic(out.leftAnkleX);
  smoothCyclic(out.rightAnkleX);

  mixer.stopAllAction();
  mixer.uncacheRoot(fbxRoot);
  return out;
}

/**
 * Loads animationAOB/Swimming.fbx (copied to /animations/Swimming.fbx) once,
 * samples all 64 cyclic keyframes into compact Float32Arrays, and immediately
 * frees the heavy 20 MB FBX mesh/textures from memory.
 */
export function preloadSwimmingFbxAnimation(): Promise<boolean> {
  if (cachedClip) return Promise.resolve(true);
  if (loadPromise) return loadPromise;

  loadPromise = new Promise<boolean>((resolve) => {
    const loader = new FBXLoader();
    loader.load(
      SWIMMING_FBX_URL,
      (fbx) => {
        try {
          const clip = fbx.animations?.[0];
          if (clip && clip.tracks.length > 0) {
            cachedClip = sampleMixamoSwimmingClip(fbx, clip);
          }
          disposeObjectTree(fbx);
          resolve(Boolean(cachedClip));
        } catch {
          disposeObjectTree(fbx);
          resolve(false);
        }
      },
      undefined,
      () => {
        resolve(false);
      }
    );
  });

  return loadPromise;
}

export function isSwimmingFbxReady(): boolean {
  return cachedClip !== null;
}

/**
 * Smoothly interpolates the sampled Swimming.fbx animation cycle at cycle01 ∈ [0..1)
 * with zero heap allocations per frame.
 */
export function sampleSwimmingFbxPose(
  cycle01: number,
  out: SwimmingPoseSample
): boolean {
  const c = cachedClip;
  if (!c) return false;
  const n = c.frameCount;
  let u = cycle01 % 1;
  if (u < 0) u += 1;
  const f = u * n;
  const i0 = Math.floor(f) % n;
  const i1 = (i0 + 1) % n;
  const alpha = f - Math.floor(f);

  const lerpArr = (arr: Float32Array) => arr[i0] + (arr[i1] - arr[i0]) * alpha;
  const lerpAngleArr = (arr: Float32Array) => {
    let d = arr[i1] - arr[i0];
    while (d > Math.PI) d -= Math.PI * 2;
    while (d < -Math.PI) d += Math.PI * 2;
    return arr[i0] + d * alpha;
  };

  out.hipOffsetY = lerpArr(c.hipOffsetY);
  out.torsoRotX = lerpArr(c.torsoRotX);
  out.torsoRotY = lerpArr(c.torsoRotY);
  out.torsoRotZ = lerpArr(c.torsoRotZ);
  out.headRotX = lerpArr(c.headRotX);
  out.headRotY = lerpArr(c.headRotY);
  out.leftArmX = lerpAngleArr(c.leftArmX);
  out.leftArmZ = lerpArr(c.leftArmZ);
  out.rightArmX = lerpAngleArr(c.rightArmX);
  out.rightArmZ = lerpArr(c.rightArmZ);
  out.leftElbowX = lerpArr(c.leftElbowX);
  out.rightElbowX = lerpArr(c.rightElbowX);
  out.leftLegX = lerpArr(c.leftLegX);
  out.leftLegZ = lerpArr(c.leftLegZ);
  out.rightLegX = lerpArr(c.rightLegX);
  out.rightLegZ = lerpArr(c.rightLegZ);
  out.leftKneeX = lerpArr(c.leftKneeX);
  out.rightKneeX = lerpArr(c.rightKneeX);
  out.leftAnkleX = lerpArr(c.leftAnkleX);
  out.rightAnkleX = lerpArr(c.rightAnkleX);
  return true;
}

export function getSwimmingFbxDuration(): number {
  return cachedClip?.duration ?? 2.2;
}
