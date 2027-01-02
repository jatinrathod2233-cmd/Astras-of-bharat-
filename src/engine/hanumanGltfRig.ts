import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import type { CharacterRig } from './models';
import type { ProceduralTextures } from './textures';

const HANUMAN_V1_URL = '/models/hanuman/hanumanv1.glb';
const FLYING_HANUMAN_FBX_URL = '/models/hanuman/flying_hanuman.fbx';
const HANUMAN_TARGET_HEIGHT = 2.08;

export interface HanumanV1BoneSet {
  hips: THREE.Bone | null;
  spineLower: THREE.Bone | null;
  spineMid: THREE.Bone | null;
  spineUpper: THREE.Bone | null;
  neck: THREE.Bone | null;
  head: THREE.Bone | null;
  leftShoulder: THREE.Bone | null;
  leftArm: THREE.Bone | null;
  leftForeArm: THREE.Bone | null;
  leftHand: THREE.Bone | null;
  rightShoulder: THREE.Bone | null;
  rightArm: THREE.Bone | null;
  rightForeArm: THREE.Bone | null;
  rightHand: THREE.Bone | null;
  leftUpLeg: THREE.Bone | null;
  leftLeg: THREE.Bone | null;
  leftFoot: THREE.Bone | null;
  leftToeBase: THREE.Bone | null;
  rightUpLeg: THREE.Bone | null;
  rightLeg: THREE.Bone | null;
  rightFoot: THREE.Bone | null;
  rightToeBase: THREE.Bone | null;
}

export interface HanumanV1SoleOffsets {
  leftFoot: number;
  rightFoot: number;
  leftToe: number;
  rightToe: number;
}

export interface HanumanV1FlyBonePair {
  target: THREE.Bone;
  source: THREE.Bone;
  sourceRestWorldInv: THREE.Quaternion;
  /** Aligns Hanuman A-pose limb direction into Mixamo T-pose rest direction */
  alignQ: THREE.Quaternion;
  /** True for limbs that need exact T-pose->A-pose blend during hover slerp */
  isLimb: boolean;
}

export interface HanumanV1FlyRetarget {
  ready: boolean;
  fbxRoot: THREE.Group;
  mixer: THREE.AnimationMixer;
  action: THREE.AnimationAction;
  pairs: HanumanV1FlyBonePair[];
  blendWeight: number;
  dispose: () => void;
}

export interface HanumanV1Controller {
  ready: boolean;
  wrapper: THREE.Group;
  modelScene: THREE.Group;
  mixer: THREE.AnimationMixer;
  walkAction: THREE.AnimationAction | null;
  flyRetarget: HanumanV1FlyRetarget | null;
  bones: HanumanV1BoneSet;
  /** True bind-pose world quaternion of each bone in character-root space */
  restWorldQuat: Map<THREE.Bone, THREE.Quaternion>;
  /** True bind-pose hips local position (preserved verbatim to avoid Z-up FBX axis drift) */
  restHipsPos: THREE.Vector3;
  /** Rest hip height in meters inside rig.root space (around ~1.08m) */
  restHipY: number;
  /** Bind-pose vertical placement of modelScene inside wrapper so feet sit flush at Y=0 */
  baseModelY: number;
  /** Live smoothed vertical offset in wrapper-local meters (foot contact snap / swim buoyancy / sit) */
  groundOffsetY: number;
  /** Exact bind-pose height of foot/toe bones above Y=0 sole plane (wrapper-local meters) */
  soleOffsets: HanumanV1SoleOffsets;
  /** Native walk blend weight [0..1] for smooth transitions */
  walkWeight: number;
  /** Optional glowing Kankal (25-bone skeleton overlay) toggle */
  kankalMarkers: THREE.Object3D[];
  kankalVisible: boolean;
  /** Attached Gada mace parented to real RightHand_015 bone */
  attachedGada: THREE.Object3D | null;
  /** Live scratch math (zero GC in render loop) */
  dispose: () => void;
}

export interface HanumanV1AnimContext {
  moveIntensity: number;
  sprinting: boolean;
  grounded: boolean;
  swimming: boolean;
  flying: boolean;
  sitting: boolean;
  aimingBow: boolean;
  punching: boolean;
  gadaState: 'HAND' | 'THROWN' | 'RETURNING' | 'RESTING' | string;
  isUnarmed: boolean;
  dt: number;
  elapsed: number;
  showFirstPersonBody: boolean;
}

// Shared module-level scratch math (zero per-frame GC allocation)
const _qParentWorld = new THREE.Quaternion();
const _qParentInv = new THREE.Quaternion();
const _qRootWorld = new THREE.Quaternion();
const _qRootInv = new THREE.Quaternion();
const _qDelta = new THREE.Quaternion();
const _qDeltaChild = new THREE.Quaternion();
const _qFlare = new THREE.Quaternion();
const _qTargetWorld = new THREE.Quaternion();
const _qLocal = new THREE.Quaternion();
const _qTorsoWorld = new THREE.Quaternion();
const _qSpineHalf = new THREE.Quaternion();
const _qFbxAnim = new THREE.Quaternion();
const _qFbxDelta = new THREE.Quaternion();
const _qId = new THREE.Quaternion();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');
const _handWorld = new THREE.Vector3();
const _footWorld = new THREE.Vector3();
const _vDirA = new THREE.Vector3();
const _vDirB = new THREE.Vector3();

// Cache raw model bytes once so multiple Hanuman spawns never re-fetch over the network
let cachedHanumanGlbBytes: Promise<ArrayBuffer> | null = null;
function fetchHanumanGlbBytes(): Promise<ArrayBuffer> {
  if (!cachedHanumanGlbBytes) {
    cachedHanumanGlbBytes = fetch(HANUMAN_V1_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${HANUMAN_V1_URL}`);
        return res.arrayBuffer();
      })
      .catch((err) => {
        cachedHanumanGlbBytes = null;
        throw err;
      });
  }
  return cachedHanumanGlbBytes;
}

let cachedFlyingFbxBytes: Promise<ArrayBuffer> | null = null;
function fetchFlyingFbxBytes(): Promise<ArrayBuffer> {
  if (!cachedFlyingFbxBytes) {
    cachedFlyingFbxBytes = fetch(FLYING_HANUMAN_FBX_URL)
      .then((res) => {
        if (!res.ok) throw new Error(`HTTP ${res.status} fetching ${FLYING_HANUMAN_FBX_URL}`);
        return res.arrayBuffer();
      })
      .catch((err) => {
        cachedFlyingFbxBytes = null;
        throw err;
      });
  }
  return cachedFlyingFbxBytes;
}

let sharedShadowTex: THREE.CanvasTexture | null = null;
function getSoftContactShadowTexture(): THREE.CanvasTexture {
  if (sharedShadowTex) return sharedShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    const grad = ctx.createRadialGradient(64, 64, 8, 64, 64, 62);
    grad.addColorStop(0, 'rgba(0, 0, 0, 0.52)');
    grad.addColorStop(0.55, 'rgba(0, 0, 0, 0.22)');
    grad.addColorStop(1, 'rgba(0, 0, 0, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 128, 128);
  }
  sharedShadowTex = new THREE.CanvasTexture(canvas);
  sharedShadowTex.needsUpdate = true;
  return sharedShadowTex;
}

function createForgedHanumanGada(textures: ProceduralTextures): THREE.Group {
  const gada = new THREE.Group();
  gada.name = 'HanumanV1_ForgedGada';

  const brassMat = new THREE.MeshStandardMaterial({
    color: 0xd4a138,
    normalMap: textures.armorNormal,
    roughness: 0.32,
    metalness: 0.84,
    envMapIntensity: 0.72,
  });
  const darkIronMat = new THREE.MeshStandardMaterial({
    color: 0x332d2b,
    normalMap: textures.armorNormal,
    roughness: 0.5,
    metalness: 0.68,
    envMapIntensity: 0.48,
  });
  const saffronMat = new THREE.MeshStandardMaterial({
    color: 0xe6710f,
    roughness: 0.82,
    metalness: 0.04,
    side: THREE.DoubleSide,
  });
  const rudraMat = new THREE.MeshStandardMaterial({
    color: 0x4b2416,
    roughness: 0.68,
    metalness: 0.02,
  });

  const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.026, 1.06, 12), darkIronMat);
  shaft.position.y = 0.28;
  shaft.castShadow = true;
  gada.add(shaft);

  for (let i = 0; i < 6; i++) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.0055, 6, 12), rudraMat);
    band.rotation.x = Math.PI / 2;
    band.position.y = -0.18 + i * 0.07;
    gada.add(band);
  }

  const pommel = new THREE.Mesh(new THREE.SphereGeometry(0.042, 12, 10), brassMat);
  pommel.position.y = -0.25;
  gada.add(pommel);

  const tassel = new THREE.Mesh(new THREE.ConeGeometry(0.028, 0.14, 8), saffronMat);
  tassel.rotation.x = Math.PI;
  tassel.position.y = -0.34;
  gada.add(tassel);

  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.032, 0.09, 12), brassMat);
  collar.position.y = 0.72;
  gada.add(collar);

  const maceHead = new THREE.Mesh(new THREE.SphereGeometry(0.145, 16, 14), brassMat);
  maceHead.scale.set(1.0, 1.12, 1.0);
  maceHead.position.y = 0.89;
  maceHead.castShadow = true;
  gada.add(maceHead);

  for (let i = 0; i < 8; i++) {
    const ang = (i / 8) * Math.PI * 2;
    const rib = new THREE.Mesh(new THREE.BoxGeometry(0.024, 0.24, 0.04), darkIronMat);
    rib.position.set(Math.sin(ang) * 0.132, 0.89, Math.cos(ang) * 0.132);
    rib.rotation.y = ang;
    gada.add(rib);

    const stud = new THREE.Mesh(new THREE.ConeGeometry(0.022, 0.055, 6), brassMat);
    stud.position.set(Math.sin(ang) * 0.158, 0.89, Math.cos(ang) * 0.158);
    stud.rotation.z = -Math.PI / 2;
    stud.rotation.y = -ang;
    gada.add(stud);
  }

  const spire = new THREE.Mesh(new THREE.ConeGeometry(0.052, 0.16, 10), brassMat);
  spire.position.y = 1.09;
  gada.add(spire);

  return gada;
}

/**
 * Creates a pure, zero-mesh CharacterRig shell (pivot groups + shadow + aura + forged Gada)
 * strictly for hosting `hanumanv1.glb` — zero legacy/old Hanuman body geometry!
 */
function createPureHanumanShellRig(textures: ProceduralTextures): CharacterRig {
  const root = new THREE.Group();
  root.name = 'HanumanV1_Root';

  const shadowGeo = new THREE.PlaneGeometry(1.18, 1.18);
  shadowGeo.rotateX(-Math.PI / 2);
  const contactShadow = new THREE.Mesh(
    shadowGeo,
    new THREE.MeshBasicMaterial({
      map: getSoftContactShadowTexture(),
      transparent: true,
      depthWrite: false,
      opacity: 0.65,
    })
  );
  contactShadow.position.y = 0.015;
  root.add(contactShadow);

  const torso = new THREE.Group();
  torso.position.set(0, 0.96, 0);
  root.add(torso);

  const headGroup = new THREE.Group();
  headGroup.position.set(0, 0.78, 0);
  torso.add(headGroup);

  const leftArm = new THREE.Group();
  leftArm.position.set(-0.28, 0.56, 0);
  const leftElbow = new THREE.Group();
  leftElbow.position.set(0, -0.295, 0);
  const leftHandAnchor = new THREE.Object3D();
  leftHandAnchor.position.set(0, -0.295, 0);
  leftElbow.add(leftHandAnchor);
  leftArm.add(leftElbow);
  torso.add(leftArm);

  const rightArm = new THREE.Group();
  rightArm.position.set(0.28, 0.56, 0);
  const rightElbow = new THREE.Group();
  rightElbow.position.set(0, -0.295, 0);
  const rightHandAnchor = new THREE.Object3D();
  rightHandAnchor.position.set(0, -0.295, 0);
  rightElbow.add(rightHandAnchor);
  rightArm.add(rightElbow);
  torso.add(rightArm);

  const leftLeg = new THREE.Group();
  leftLeg.position.set(-0.14, 0.93, 0);
  const leftKnee = new THREE.Group();
  leftKnee.position.set(0, -0.44, 0);
  const leftAnkle = new THREE.Group();
  leftAnkle.position.set(0, -0.43, 0);
  leftKnee.add(leftAnkle);
  leftLeg.add(leftKnee);
  root.add(leftLeg);

  const rightLeg = new THREE.Group();
  rightLeg.position.set(0.14, 0.93, 0);
  const rightKnee = new THREE.Group();
  rightKnee.position.set(0, -0.44, 0);
  const rightAnkle = new THREE.Group();
  rightAnkle.position.set(0, -0.43, 0);
  rightKnee.add(rightAnkle);
  rightLeg.add(rightKnee);
  root.add(rightLeg);

  const heroAuraMesh = new THREE.Mesh(
    new THREE.TorusGeometry(0.5, 0.011, 6, 22),
    new THREE.MeshBasicMaterial({
      color: 0xffa62b,
      transparent: true,
      opacity: 0.52,
    })
  );
  heroAuraMesh.position.set(0, 1.56, -0.2);
  heroAuraMesh.visible = false;
  root.add(heroAuraMesh);

  // Forged golden Gada hidden until hanumanv1.glb mounts and attaches it to RightHand_015
  const meleeWeaponGroup = createForgedHanumanGada(textures);
  meleeWeaponGroup.visible = false;
  rightElbow.add(meleeWeaponGroup);

  return {
    root,
    leftLeg,
    rightLeg,
    leftKnee,
    rightKnee,
    leftAnkle,
    rightAnkle,
    leftArm,
    rightArm,
    leftElbow,
    rightElbow,
    torso,
    headGroup,
    leftHandAnchor,
    rightHandAnchor,
    tailSegments: [],
    meleeWeaponGroup,
    heroAuraMesh,
    contactShadow,
  };
}

function findBoneByRegex(root: THREE.Object3D, pattern: RegExp): THREE.Bone | null {
  let found: THREE.Bone | null = null;
  root.traverse((obj) => {
    if (!found && (obj as THREE.Bone).isBone && pattern.test(obj.name)) {
      found = obj as THREE.Bone;
    }
  });
  return found;
}

/**
 * Sets a bone's rotation using an exact **character-root-space delta quaternion**
 * relative to its true bind pose (`restWorldQuat`), completely eliminating twisted
 * arms or backwards knees caused by arbitrary FBX/Sketchfab bone roll axes!
 */
function applyRootSpaceDelta(
  bone: THREE.Bone | null,
  worldDeltaQ: THREE.Quaternion,
  ctrl: HanumanV1Controller
): void {
  if (!bone) return;
  const restQ = ctrl.restWorldQuat.get(bone);
  if (!restQ) return;

  // targetWorld = rootWorld * worldDelta * restInRoot
  _qTargetWorld.copy(_qRootWorld).multiply(worldDeltaQ).multiply(restQ);

  if (bone.parent) {
    bone.parent.updateMatrixWorld(true);
    bone.parent.getWorldQuaternion(_qParentWorld);
    _qParentInv.copy(_qParentWorld).invert();
    _qLocal.copy(_qParentInv).multiply(_qTargetWorld);
    bone.quaternion.copy(_qLocal);
  } else {
    bone.quaternion.copy(_qTargetWorld);
  }
  bone.updateMatrixWorld(true);
}

/**
 * Measures the lowest foot/toe bone in `wrapper`-local space relative to the bind-pose sole
 * plane (`Y = 0`) and smoothly snaps `modelScene.position.y` so Hanuman's feet stay firmly
 * planted on the ground across Idle, Walk, Fast Walk, Sprint, Punch, and Landing.
 */
function applyGroundFootSnap(ctrl: HanumanV1Controller, dt: number): void {
  const b = ctrl.bones;
  // Reset temporarily to baseModelY so measurement has zero feedback loop
  ctrl.modelScene.position.y = ctrl.baseModelY;
  ctrl.wrapper.updateMatrixWorld(true);

  let minFootY = Infinity;
  const checkContact = (bone: THREE.Bone | null, soleOff: number) => {
    if (!bone) return;
    bone.getWorldPosition(_footWorld);
    ctrl.wrapper.worldToLocal(_footWorld);
    const contactY = _footWorld.y - soleOff;
    if (contactY < minFootY) minFootY = contactY;
  };

  checkContact(b.leftFoot, ctrl.soleOffsets.leftFoot);
  checkContact(b.rightFoot, ctrl.soleOffsets.rightFoot);
  checkContact(b.leftToeBase, ctrl.soleOffsets.leftToe);
  checkContact(b.rightToeBase, ctrl.soleOffsets.rightToe);

  if (Number.isFinite(minFootY)) {
    const targetOffset = THREE.MathUtils.clamp(-minFootY, -0.45, 0.45);
    ctrl.groundOffsetY = THREE.MathUtils.damp(ctrl.groundOffsetY, targetOffset, 24, dt);
  }
  ctrl.modelScene.position.y = ctrl.baseModelY + ctrl.groundOffsetY;
  ctrl.modelScene.updateMatrixWorld(true);
}

function syncHandAnchors(rig: CharacterRig, bones: HanumanV1BoneSet): void {
  if (bones.rightHand && rig.rightHandAnchor && rig.rightHandAnchor.parent) {
    bones.rightHand.getWorldPosition(_handWorld);
    rig.rightHandAnchor.parent.worldToLocal(_handWorld);
    rig.rightHandAnchor.position.copy(_handWorld);
  }
  if (bones.leftHand && rig.leftHandAnchor && rig.leftHandAnchor.parent) {
    bones.leftHand.getWorldPosition(_handWorld);
    rig.leftHandAnchor.parent.worldToLocal(_handWorld);
    rig.leftHandAnchor.position.copy(_handWorld);
  }
}

function buildSkeletonVisualOverlay(bones: HanumanV1BoneSet): THREE.Object3D[] {
  const markers: THREE.Object3D[] = [];
  const jointGeo = new THREE.SphereGeometry(0.032, 8, 8);
  const jointMat = new THREE.MeshBasicMaterial({
    color: '#F59E0B',
    depthTest: false,
    transparent: true,
    opacity: 0.9,
  });

  const allBones: Array<THREE.Bone | null> = [
    bones.hips,
    bones.spineLower,
    bones.spineMid,
    bones.spineUpper,
    bones.neck,
    bones.head,
    bones.leftShoulder,
    bones.leftArm,
    bones.leftForeArm,
    bones.leftHand,
    bones.rightShoulder,
    bones.rightArm,
    bones.rightForeArm,
    bones.rightHand,
    bones.leftUpLeg,
    bones.leftLeg,
    bones.leftFoot,
    bones.leftToeBase,
    bones.rightUpLeg,
    bones.rightLeg,
    bones.rightFoot,
    bones.rightToeBase,
  ];

  for (const b of allBones) {
    if (!b) continue;
    const sphere = new THREE.Mesh(jointGeo, jointMat);
    // Counteract Sketchfab 100× centimeter scale inside bone local space!
    sphere.scale.setScalar(100);
    sphere.renderOrder = 40;
    sphere.visible = false;
    b.add(sphere);
    markers.push(sphere);
  }

  return markers;
}

/**
 * Exclusively loads the user's rigged `/models/hanuman/hanumanv1.glb` (30k-vertex textured PBR
 * Hanuman + 25-bone skeleton) with zero old/legacy Hanuman fallback meshes, while keeping
 * Hanuman's golden **Gada**, Mixamo flying animation, swimming, combat, and ALL A-to-Z animations!
 */
export function createHanumanV1Rig(
  textures: ProceduralTextures,
  maxAnisotropy: number
): CharacterRig {
  const rig = createPureHanumanShellRig(textures);

  // Stream & cache the user's real hanumanv1.glb and mount it exclusively inside rig.root
  const loader = new GLTFLoader();
  const loadHanumanGlb = (retriesLeft: number) => {
    fetchHanumanGlbBytes()
      .then((buf) => {
        return new Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>(
          (resolve, reject) => {
            loader.parse(
              buf.slice(0),
              '/models/hanuman/',
              (gltf) => resolve(gltf),
              (err) => reject(err)
            );
          }
        );
      })
      .then((gltf) => {
        const modelScene = gltf.scene;
        modelScene.name = 'HanumanV1_GLB_Scene';

      // Enable crisp PBR shadows & anisotropy on every embedded texture
      modelScene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh) return;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false; // prevents pop during fast jumps/swims
        const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
        mats.forEach((m) => {
          const std = m as THREE.MeshStandardMaterial;
          if (std.map) {
            std.map.colorSpace = THREE.SRGBColorSpace;
            std.map.anisotropy = maxAnisotropy;
          }
          if (std.normalMap) std.normalMap.anisotropy = maxAnisotropy;
          if (std.roughnessMap) std.roughnessMap.anisotropy = maxAnisotropy;
          if (std.metalnessMap) std.metalnessMap.anisotropy = maxAnisotropy;
          // Ensure solid crisp rendering
          if (std.isMeshStandardMaterial) {
            std.roughness = THREE.MathUtils.clamp(std.roughness, 0.35, 0.92);
          }
        });
      });

      // Normalize height (~2.08m), center X/Z, plant feet strictly flush on Y=0 facing +Z
      // Account for rig.root's own HANUMAN_WARRIOR_SCALE so visual world height is exact 2.08m
      const rootScale = Math.max(0.01, rig.root.scale.y || 1);
      const localTargetHeight = HANUMAN_TARGET_HEIGHT / rootScale;

      modelScene.updateMatrixWorld(true);
      const rawBox = new THREE.Box3().setFromObject(modelScene);
      const rawSize = new THREE.Vector3();
      rawBox.getSize(rawSize);
      const scaleFactor = localTargetHeight / Math.max(0.01, rawSize.y);

      const wrapper = new THREE.Group();
      wrapper.name = 'HanumanV1_Wrapper';
      wrapper.add(modelScene);
      modelScene.scale.multiplyScalar(scaleFactor);
      modelScene.updateMatrixWorld(true);

      const scaledBox = new THREE.Box3().setFromObject(modelScene);
      const scaledCenter = new THREE.Vector3();
      scaledBox.getCenter(scaledCenter);
      modelScene.position.x -= scaledCenter.x;
      modelScene.position.z -= scaledCenter.z;
      modelScene.position.y -= scaledBox.min.y;
      wrapper.updateMatrixWorld(true);

      // Record exact grounded modelScene Y offset
      const baseModelY = modelScene.position.y;

      // Extract real 25-bone Sketchfab humanoid skeleton
      const bones: HanumanV1BoneSet = {
        hips: findBoneByRegex(modelScene, /^Hips/i),
        spineLower: findBoneByRegex(modelScene, /^Spine02/i),
        spineMid: findBoneByRegex(modelScene, /^Spine01/i),
        spineUpper: findBoneByRegex(modelScene, /^Spine_03|^Spine$/i),
        neck: findBoneByRegex(modelScene, /^neck/i),
        head: findBoneByRegex(modelScene, /^Head_05|^Head$/i),
        leftShoulder: findBoneByRegex(modelScene, /^LeftShoulder/i),
        leftArm: findBoneByRegex(modelScene, /^LeftArm/i),
        leftForeArm: findBoneByRegex(modelScene, /^LeftForeArm/i),
        leftHand: findBoneByRegex(modelScene, /^LeftHand/i),
        rightShoulder: findBoneByRegex(modelScene, /^RightShoulder/i),
        rightArm: findBoneByRegex(modelScene, /^RightArm/i),
        rightForeArm: findBoneByRegex(modelScene, /^RightForeArm/i),
        rightHand: findBoneByRegex(modelScene, /^RightHand/i),
        leftUpLeg: findBoneByRegex(modelScene, /^LeftUpLeg/i),
        leftLeg: findBoneByRegex(modelScene, /^LeftLeg/i),
        leftFoot: findBoneByRegex(modelScene, /^LeftFoot/i),
        leftToeBase: findBoneByRegex(modelScene, /^LeftToeBase/i),
        rightUpLeg: findBoneByRegex(modelScene, /^RightUpLeg/i),
        rightLeg: findBoneByRegex(modelScene, /^RightLeg/i),
        rightFoot: findBoneByRegex(modelScene, /^RightFoot/i),
        rightToeBase: findBoneByRegex(modelScene, /^RightToeBase/i),
      };

      // Measure each foot/toe bone's exact height above the Y=0 sole plane in wrapper-local meters
      const measureSoleOffset = (bone: THREE.Bone | null, fallback: number): number => {
        if (!bone) return fallback;
        bone.getWorldPosition(_footWorld);
        wrapper.worldToLocal(_footWorld);
        return _footWorld.y;
      };
      const soleOffsets: HanumanV1SoleOffsets = {
        leftFoot: measureSoleOffset(bones.leftFoot, 0.092),
        rightFoot: measureSoleOffset(bones.rightFoot, 0.092),
        leftToe: measureSoleOffset(bones.leftToeBase, 0.029),
        rightToe: measureSoleOffset(bones.rightToeBase, 0.029),
      };

      // Cache exact bind-pose world quaternions in wrapper-local space
      const restWorldQuat = new Map<THREE.Bone, THREE.Quaternion>();
      modelScene.traverse((obj) => {
        if ((obj as THREE.Bone).isBone) {
          const b = obj as THREE.Bone;
          const q = new THREE.Quaternion();
          b.getWorldQuaternion(q);
          restWorldQuat.set(b, q);
        }
      });

      const restHipsPos = bones.hips ? bones.hips.position.clone() : new THREE.Vector3();
      const restHipsWorld = new THREE.Vector3();
      if (bones.hips) {
        bones.hips.getWorldPosition(restHipsWorld);
        wrapper.worldToLocal(restHipsWorld);
      } else {
        restHipsWorld.set(0, localTargetHeight * 0.52, 0);
      }

      // Setup native walking_man AnimationMixer for ultra-smooth mocap stride
      const mixer = new THREE.AnimationMixer(modelScene);
      let walkAction: THREE.AnimationAction | null = null;
      if (gltf.animations && gltf.animations.length > 0) {
        walkAction = mixer.clipAction(gltf.animations[0]);
        walkAction.setLoop(THREE.LoopRepeat, Infinity);
        walkAction.enabled = true;
        walkAction.play();
      }

      // Build optional toggleable Kankal bone overlay
      const kankalMarkers = buildSkeletonVisualOverlay(bones);

      // Re-parent Hanuman's forged golden Gada right into his real RightHand_015 bone!
      let attachedGada: THREE.Object3D | null = null;
      if (rig.meleeWeaponGroup && bones.rightHand) {
        attachedGada = rig.meleeWeaponGroup;
        attachedGada.parent?.remove(attachedGada);
        bones.rightHand.add(attachedGada);
        // Compensate accurately for Sketchfab's FBX scale node (0.01) & model normalization
        wrapper.updateMatrixWorld(true);
        const handWorldScale = new THREE.Vector3();
        bones.rightHand.getWorldScale(handWorldScale);
        const safeHandScale = Math.max(1e-4, handWorldScale.y);
        attachedGada.scale.setScalar((rootScale * 0.95) / safeHandScale);
        attachedGada.position.set(0, 6.0, 4.0);
        attachedGada.rotation.set(Math.PI * 0.5, 0, 0);
        attachedGada.visible = true;
      }

      if (rig.heroAuraMesh) rig.heroAuraMesh.visible = true;
      wrapper.visible = true;
      rig.root.add(wrapper);
      rig.root.updateMatrixWorld(true);

      // Capture pure bind-pose world bone direction vectors inside wrapper-local space
      // BEFORE any animation mixer updates run, for exact Mixamo T-pose -> A-pose retargeting!
      const measureHanumanDir = (a: THREE.Bone | null, b: THREE.Bone | null): THREE.Vector3 | null => {
        if (!a || !b) return null;
        const pa = new THREE.Vector3();
        const pb = new THREE.Vector3();
        a.getWorldPosition(pa);
        b.getWorldPosition(pb);
        wrapper.worldToLocal(pa);
        wrapper.worldToLocal(pb);
        const dir = pb.sub(pa);
        return dir.lengthSq() > 1e-6 ? dir.normalize() : null;
      };
      const hanumanBindDirs: Partial<Record<keyof HanumanV1BoneSet, THREE.Vector3 | null>> = {
        leftArm: measureHanumanDir(bones.leftArm, bones.leftForeArm),
        leftForeArm: measureHanumanDir(bones.leftForeArm, bones.leftHand),
        rightArm: measureHanumanDir(bones.rightArm, bones.rightForeArm),
        rightForeArm: measureHanumanDir(bones.rightForeArm, bones.rightHand),
        leftUpLeg: measureHanumanDir(bones.leftUpLeg, bones.leftLeg),
        leftLeg: measureHanumanDir(bones.leftLeg, bones.leftFoot),
        leftFoot: measureHanumanDir(bones.leftFoot, bones.leftToeBase),
        rightUpLeg: measureHanumanDir(bones.rightUpLeg, bones.rightLeg),
        rightLeg: measureHanumanDir(bones.rightLeg, bones.rightFoot),
        rightFoot: measureHanumanDir(bones.rightFoot, bones.rightToeBase),
      };

      const ctrl: HanumanV1Controller = {
        ready: true,
        wrapper,
        modelScene,
        mixer,
        walkAction,
        flyRetarget: null,
        bones,
        restWorldQuat,
        restHipsPos,
        restHipY: restHipsWorld.y,
        baseModelY,
        groundOffsetY: 0,
        soleOffsets,
        walkWeight: 0,
        kankalMarkers,
        kankalVisible: false,
        attachedGada,
        dispose: () => {
          mixer.stopAllAction();
          ctrl.flyRetarget?.dispose();
          wrapper.traverse((obj) => {
            const m = obj as THREE.Mesh;
            if (m.isMesh) {
              m.geometry?.dispose();
              const mats = Array.isArray(m.material) ? m.material : [m.material];
              mats.forEach((mt) => mt?.dispose());
            }
          });
        },
      };

      rig.root.userData.hanumanV1 = ctrl;

      // Load user's Mixamo flying animation asynchronously (cached bytes across all spawns)
      fetchFlyingFbxBytes()
        .then((buf) => {
          const fbxLoader = new FBXLoader();
          const fbxRoot = fbxLoader.parse(buf.slice(0), '');
          if (!fbxRoot.animations || fbxRoot.animations.length === 0) return;

          fbxRoot.updateMatrixWorld(true);
          const fbxBones = new Map<string, THREE.Bone>();
          fbxRoot.traverse((obj) => {
            if ((obj as THREE.Bone).isBone) {
              fbxBones.set(obj.name, obj as THREE.Bone);
            }
          });

          const getFbxDir = (aName: string, bName: string): THREE.Vector3 | null => {
            const ba = fbxBones.get(aName);
            const bb = fbxBones.get(bName);
            if (!ba || !bb) return null;
            const pa = new THREE.Vector3();
            const pb = new THREE.Vector3();
            ba.getWorldPosition(pa);
            bb.getWorldPosition(pb);
            const dir = pb.sub(pa);
            return dir.lengthSq() > 1e-6 ? dir.normalize() : null;
          };

          const specs: Array<{
            targetKey: keyof HanumanV1BoneSet;
            fbxName: string;
            fbxChildName?: string;
            isLimb: boolean;
          }> = [
            { targetKey: 'hips', fbxName: 'mixamorigHips', isLimb: false },
            { targetKey: 'spineLower', fbxName: 'mixamorigSpine', isLimb: false },
            { targetKey: 'spineMid', fbxName: 'mixamorigSpine1', isLimb: false },
            { targetKey: 'spineUpper', fbxName: 'mixamorigSpine2', isLimb: false },
            { targetKey: 'neck', fbxName: 'mixamorigNeck', isLimb: false },
            { targetKey: 'head', fbxName: 'mixamorigHead', isLimb: false },
            { targetKey: 'leftShoulder', fbxName: 'mixamorigLeftShoulder', isLimb: false },
            { targetKey: 'leftArm', fbxName: 'mixamorigLeftArm', fbxChildName: 'mixamorigLeftForeArm', isLimb: true },
            { targetKey: 'leftForeArm', fbxName: 'mixamorigLeftForeArm', fbxChildName: 'mixamorigLeftHand', isLimb: true },
            { targetKey: 'rightShoulder', fbxName: 'mixamorigRightShoulder', isLimb: false },
            { targetKey: 'rightArm', fbxName: 'mixamorigRightArm', fbxChildName: 'mixamorigRightForeArm', isLimb: true },
            { targetKey: 'rightForeArm', fbxName: 'mixamorigRightForeArm', fbxChildName: 'mixamorigRightHand', isLimb: true },
            { targetKey: 'leftUpLeg', fbxName: 'mixamorigLeftUpLeg', fbxChildName: 'mixamorigLeftLeg', isLimb: true },
            { targetKey: 'leftLeg', fbxName: 'mixamorigLeftLeg', fbxChildName: 'mixamorigLeftFoot', isLimb: true },
            { targetKey: 'leftFoot', fbxName: 'mixamorigLeftFoot', fbxChildName: 'mixamorigLeftToeBase', isLimb: true },
            { targetKey: 'rightUpLeg', fbxName: 'mixamorigRightUpLeg', fbxChildName: 'mixamorigRightLeg', isLimb: true },
            { targetKey: 'rightLeg', fbxName: 'mixamorigRightLeg', fbxChildName: 'mixamorigRightFoot', isLimb: true },
            { targetKey: 'rightFoot', fbxName: 'mixamorigRightFoot', fbxChildName: 'mixamorigRightToeBase', isLimb: true },
          ];

          const pairs: HanumanV1FlyBonePair[] = [];
          for (const spec of specs) {
            const target = bones[spec.targetKey];
            const source = fbxBones.get(spec.fbxName);
            if (!target || !source) continue;

            const sourceRestWorldInv = new THREE.Quaternion();
            source.getWorldQuaternion(sourceRestWorldInv);
            sourceRestWorldInv.invert();

            const alignQ = new THREE.Quaternion();
            if (spec.isLimb && spec.fbxChildName) {
              const hanDir = hanumanBindDirs[spec.targetKey];
              const fbxDir = getFbxDir(spec.fbxName, spec.fbxChildName);
              if (hanDir && fbxDir) {
                alignQ.setFromUnitVectors(hanDir, fbxDir);
              }
            }

            pairs.push({
              target,
              source,
              sourceRestWorldInv,
              alignQ,
              isLimb: spec.isLimb,
            });
          }

          // Strip root hips position track so the flying clip runs strictly in-place
          const rawClip = fbxRoot.animations[0];
          const inPlaceTracks = rawClip.tracks.filter(
            (t) => !(t.name.endsWith('.position') && t.name.includes('Hips'))
          );
          const flyClip = new THREE.AnimationClip(rawClip.name, rawClip.duration, inPlaceTracks);

          const flyMixer = new THREE.AnimationMixer(fbxRoot);
          const flyAction = flyMixer.clipAction(flyClip);
          flyAction.setLoop(THREE.LoopRepeat, Infinity);
          flyAction.enabled = true;
          flyAction.play();

          ctrl.flyRetarget = {
            ready: true,
            fbxRoot,
            mixer: flyMixer,
            action: flyAction,
            pairs,
            blendWeight: 0,
            dispose: () => {
              flyMixer.stopAllAction();
            },
          };
        })
        .catch((err) => {
          console.warn('Could not load flying_hanuman.fbx; keeping procedural flight pose:', err);
        });
      })
      .catch((err) => {
        if (retriesLeft > 0) {
          window.setTimeout(() => loadHanumanGlb(retriesLeft - 1), 600);
          return;
        }
        console.error('Could not load /models/hanuman/hanumanv1.glb:', err);
      });
  };
  loadHanumanGlb(1);

  return rig;
}

/**
 * Toggles the glowing bone/joint Kankal overlay directly on `hanumanv1.glb`.
 */
export function setHanumanV1SkeletonVisible(rig: CharacterRig, visible: boolean): void {
  const ctrl = rig.root.userData.hanumanV1 as HanumanV1Controller | undefined;
  if (!ctrl) return;
  ctrl.kankalVisible = visible;
  for (const m of ctrl.kankalMarkers) m.visible = visible;
}

/**
 * Synchronizes `hanumanv1.glb`'s real 25-bone skeleton every frame with ALL A-to-Z
 * game animations: Idle, Fast Run-Style Walk (native mocap stride), Sprint,
 * Clean Freestyle Swim (straight trailing legs & lifted head), Jump, Punch, Sit,
 * Flight, Bow Aim, & dynamic per-frame ground foot snapping!
 */
export function syncHanumanV1Animation(rig: CharacterRig, ctx: HanumanV1AnimContext): void {
  const ctrl = rig.root.userData.hanumanV1 as HanumanV1Controller | undefined;
  if (!ctrl || !ctrl.ready) return;

  // Toggle visibility cleanly for 1P View so camera isn't blocked by Hanuman's own face
  ctrl.wrapper.visible = ctx.showFirstPersonBody;
  rig.root.updateMatrixWorld(true);

  // Keep Gada visibility synced with unarmed / thrown state
  if (ctrl.attachedGada) {
    ctrl.attachedGada.visible = !ctx.isUnarmed && ctx.gadaState === 'HAND';
  }

  // Decide when to blend in the model's native walking_man mocap clip
  const useNativeWalk =
    ctx.grounded &&
    !ctx.swimming &&
    !ctx.flying &&
    !ctx.sitting &&
    !ctx.aimingBow &&
    !ctx.punching &&
    ctx.moveIntensity > 0.14 &&
    ctrl.walkAction !== null;

  const targetWalkW = useNativeWalk ? 1 : 0;
  ctrl.walkWeight = THREE.MathUtils.damp(ctrl.walkWeight, targetWalkW, 16, ctx.dt);

  let mixerUpdated = false;
  if (ctrl.walkWeight > 0.02 && ctrl.walkAction && useNativeWalk) {
    // Keep energetic run-like brisk stride speed even in normal walking mode
    const timeScale = ctx.sprinting
      ? 1.88
      : THREE.MathUtils.lerp(1.42, 1.62, ctx.moveIntensity);
    ctrl.walkAction.timeScale = timeScale;
    ctrl.mixer.update(ctx.dt);
    ctrl.modelScene.updateMatrixWorld(true);
    mixerUpdated = true;
  }

  // Compute rig root world orientation so every bone delta is strictly exact in world space
  rig.root.getWorldQuaternion(_qRootWorld);
  _qRootInv.copy(_qRootWorld).invert();

  const b = ctrl.bones;

  // 1. Native fast walk / sprint branch (with athletic forward lean + live foot-to-ground contact snap!)
  if (useNativeWalk && ctrl.walkWeight > 0.5) {
    if (mixerUpdated && b.spineMid?.parent) {
      const leanPitch = ctx.sprinting ? 0.18 : THREE.MathUtils.lerp(0.08, 0.12, ctx.moveIntensity);
      _euler.set(leanPitch, 0, 0);
      _qDelta.setFromEuler(_euler);
      _qLocal.copy(_qRootWorld).multiply(_qDelta).multiply(_qRootInv);
      b.spineMid.parent.getWorldQuaternion(_qParentWorld);
      _qParentInv.copy(_qParentWorld).invert();
      b.spineMid.quaternion.premultiply(_qParentInv.multiply(_qLocal).multiply(_qParentWorld));
    }
    applyGroundFootSnap(ctrl, ctx.dt);
    syncHandAnchors(rig, b);
    return;
  }

  // Lock hips local position to true bind pose so Sketchfab's Z-up FBX armature root NEVER
  // drifts Hanuman horizontally when vertical offsets are applied!
  if (b.hips) {
    b.hips.position.copy(ctrl.restHipsPos);
  }

  // Reset shoulders cleanly so zero shrug carries over from walking_man mocap
  applyRootSpaceDelta(b.leftShoulder, _qId, ctrl);
  applyRootSpaceDelta(b.rightShoulder, _qId, ctrl);

  // 2. Dedicated pristine freestyle swimming branch (eliminates twisted torso & keeps legs straight!)
  if (ctx.swimming) {
    const moveBlend = THREE.MathUtils.clamp(ctx.moveIntensity * 1.4, 0, 1);
    const strokePhase = ctx.elapsed * (ctx.sprinting ? 6.8 : 5.4);
    const kickPhase = ctx.elapsed * (ctx.sprinting ? 13.5 : 10.2);

    // Whole-body prone pitch from hips (head forward +Z, chest facing water -Y, legs trailing -Z)
    const bodyPitch = THREE.MathUtils.lerp(0.68, 1.24, moveBlend);
    const bodyRoll = Math.sin(strokePhase) * 0.14 * moveBlend;
    const bodyYaw = Math.sin(strokePhase) * 0.08 * moveBlend;

    _euler.set(bodyPitch, bodyYaw, bodyRoll);
    _qTorsoWorld.setFromEuler(_euler);
    applyRootSpaceDelta(b.hips, _qTorsoWorld, ctrl);

    // Smooth spinal extension (gentle chest lift, ZERO pretzel kink)
    _euler.set(bodyPitch - 0.04, bodyYaw * 0.9, bodyRoll * 0.85);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.spineLower, _qDelta, ctrl);

    _euler.set(bodyPitch - 0.08, bodyYaw * 0.7, bodyRoll * 0.7);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.spineMid, _qDelta, ctrl);

    _euler.set(bodyPitch - 0.12, bodyYaw * 0.5, bodyRoll * 0.5);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.spineUpper, _qDelta, ctrl);

    // Lift neck & head cleanly above water surface looking straight forward (+Z)
    _euler.set(THREE.MathUtils.lerp(0.28, 0.56, moveBlend), 0, 0);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.neck, _qDelta, ctrl);

    _euler.set(THREE.MathUtils.lerp(0.06, 0.18, moveBlend), 0, 0);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.head, _qDelta, ctrl);

    // Arms: blend smoothly between gentle breast-scull treading and full alternating freestyle circle
    const treadWave = ctx.elapsed * 2.6;
    const leftTreadX = -0.58 + Math.sin(treadWave) * 0.16;
    const rightTreadX = -0.58 + Math.sin(treadWave + Math.PI * 0.5) * 0.16;
    const leftTreadFlare = 0.52 + Math.cos(treadWave) * 0.22;
    const rightTreadFlare = -(0.52 + Math.cos(treadWave + Math.PI * 0.5) * 0.22);

    const leftSwimX = strokePhase;
    const rightSwimX = strokePhase + Math.PI;
    const leftSwimFlex = 0.28 + Math.max(0, Math.sin(leftSwimX + 0.6)) * 0.42;
    const rightSwimFlex = 0.28 + Math.max(0, Math.sin(rightSwimX + 0.6)) * 0.42;

    const lArmX = THREE.MathUtils.lerp(leftTreadX, leftSwimX, moveBlend);
    const lFlareZ = THREE.MathUtils.lerp(leftTreadFlare, 0.28, moveBlend);
    const lFlex = THREE.MathUtils.lerp(0.62, leftSwimFlex, moveBlend);

    const rArmX = THREE.MathUtils.lerp(rightTreadX, rightSwimX, moveBlend);
    const rFlareZ = THREE.MathUtils.lerp(rightTreadFlare, -0.28, moveBlend);
    const rFlex = THREE.MathUtils.lerp(0.62, rightSwimFlex, moveBlend);

    // Apply outward shoulder flare BEFORE X-axis sweep so arms never clip torso/head!
    _qFlare.setFromEuler(_euler.set(0, 0, lFlareZ));
    _qDelta.setFromEuler(_euler.set(lArmX, 0, 0)).multiply(_qFlare);
    applyRootSpaceDelta(b.leftArm, _qDelta, ctrl);
    _qDeltaChild.setFromEuler(_euler.set(lArmX - lFlex, 0, 0)).multiply(_qFlare);
    applyRootSpaceDelta(b.leftForeArm, _qDeltaChild, ctrl);

    _qFlare.setFromEuler(_euler.set(0, 0, rFlareZ));
    _qDelta.setFromEuler(_euler.set(rArmX, 0, 0)).multiply(_qFlare);
    applyRootSpaceDelta(b.rightArm, _qDelta, ctrl);
    _qDeltaChild.setFromEuler(_euler.set(rArmX - rFlex, 0, 0)).multiply(_qFlare);
    applyRootSpaceDelta(b.rightForeArm, _qDeltaChild, ctrl);

    // Legs: strictly straight trailing streamline with crisp flutter kick & pointed toes
    const leftKick = Math.sin(kickPhase) * THREE.MathUtils.lerp(0.18, 0.20, moveBlend);
    const rightKick = -leftKick;

    _euler.set(bodyPitch + leftKick, 0, 0.06);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.leftUpLeg, _qDelta, ctrl);
    _euler.set(bodyPitch + leftKick + 0.06, 0, 0.04);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.leftLeg, _qDelta, ctrl);
    _euler.set(bodyPitch + leftKick + 0.38, 0, 0);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.leftFoot, _qDelta, ctrl);
    applyRootSpaceDelta(b.leftToeBase, _qDelta, ctrl);

    _euler.set(bodyPitch + rightKick, 0, -0.06);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.rightUpLeg, _qDelta, ctrl);
    _euler.set(bodyPitch + rightKick + 0.06, 0, -0.04);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.rightLeg, _qDelta, ctrl);
    _euler.set(bodyPitch + rightKick + 0.38, 0, 0);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.rightFoot, _qDelta, ctrl);
    applyRootSpaceDelta(b.rightToeBase, _qDelta, ctrl);

    // Subtle vertical buoyancy bob near surface
    const swimSurfaceLift =
      THREE.MathUtils.lerp(0.02, 0.14, moveBlend) + Math.sin(ctx.elapsed * 2.4) * 0.04;
    ctrl.groundOffsetY = THREE.MathUtils.damp(ctrl.groundOffsetY, swimSurfaceLift, 10, ctx.dt);
    ctrl.modelScene.position.y = ctrl.baseModelY + ctrl.groundOffsetY;
    ctrl.modelScene.updateMatrixWorld(true);
    syncHandAnchors(rig, b);
    return;
  }

  // 3. Flying pose — plays the user's real Mixamo `Flying hanuman ji.fbx` animation via exact
  //    world-space retargeting with T-pose -> A-pose limb alignment (falls back smoothly while loading!)
  if (ctx.flying) {
    const fly = ctrl.flyRetarget;
    if (fly && fly.ready) {
      fly.action.timeScale = ctx.sprinting ? 1.25 : THREE.MathUtils.lerp(0.85, 1.08, ctx.moveIntensity);
      fly.mixer.update(ctx.dt);
      fly.fbxRoot.updateMatrixWorld(true);

      // Gentle forward tilt while hovering stationary -> 100% exact artist flight pose when moving
      const hoverFactor = THREE.MathUtils.lerp(
        0.65,
        1.0,
        THREE.MathUtils.clamp(ctx.moveIntensity * 1.4, 0, 1)
      );

      for (let i = 0; i < fly.pairs.length; i++) {
        const pair = fly.pairs[i];
        pair.source.getWorldQuaternion(_qFbxAnim);
        // exact mapping: hanumanRestDir -> fbxRestDir -> fbxAnimDir
        _qFbxDelta.copy(_qFbxAnim).multiply(pair.sourceRestWorldInv).multiply(pair.alignQ);
        if (hoverFactor < 0.999) {
          _qFbxDelta.slerpQuaternions(_qId, _qFbxDelta, hoverFactor);
        }
        applyRootSpaceDelta(pair.target, _qFbxDelta, ctrl);

        // Keep toes aligned cleanly with flying feet
        if (pair.target === b.leftFoot && b.leftToeBase) {
          applyRootSpaceDelta(b.leftToeBase, _qFbxDelta, ctrl);
        } else if (pair.target === b.rightFoot && b.rightToeBase) {
          applyRootSpaceDelta(b.rightToeBase, _qFbxDelta, ctrl);
        }
      }

      // Subtle living sky-hover float wave
      const flyHoverBob = Math.sin(ctx.elapsed * 2.2) * 0.04;
      ctrl.groundOffsetY = THREE.MathUtils.damp(ctrl.groundOffsetY, flyHoverBob, 10, ctx.dt);
      ctrl.modelScene.position.y = ctrl.baseModelY + ctrl.groundOffsetY;
      ctrl.modelScene.updateMatrixWorld(true);
      syncHandAnchors(rig, b);
      return;
    }

    // Procedural fallback only while flying_hanuman.fbx is downloading on first frame
    const flyPitch = THREE.MathUtils.lerp(0.45, 1.08, THREE.MathUtils.clamp(ctx.moveIntensity * 1.25, 0, 1));
    const sway = Math.sin(ctx.elapsed * 2.2) * 0.05;
    _euler.set(flyPitch, 0, sway);
    _qTorsoWorld.setFromEuler(_euler);
    applyRootSpaceDelta(b.hips, _qTorsoWorld, ctrl);
    applyRootSpaceDelta(b.spineLower, _qTorsoWorld, ctrl);
    applyRootSpaceDelta(b.spineMid, _qTorsoWorld, ctrl);
    applyRootSpaceDelta(b.spineUpper, _qTorsoWorld, ctrl);

    _euler.set(flyPitch * 0.42, 0, 0);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.neck, _qDelta, ctrl);
    _euler.set(flyPitch * 0.15, 0, 0);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.head, _qDelta, ctrl);

    _qFlare.setFromEuler(_euler.set(0, 0, 0.32));
    _qDelta.setFromEuler(_euler.set(0.35, 0, 0)).multiply(_qFlare);
    applyRootSpaceDelta(b.leftArm, _qDelta, ctrl);
    _qDeltaChild.setFromEuler(_euler.set(0.18, 0, 0)).multiply(_qFlare);
    applyRootSpaceDelta(b.leftForeArm, _qDeltaChild, ctrl);

    _qFlare.setFromEuler(_euler.set(0, 0, -0.22));
    _qDelta.setFromEuler(_euler.set(-1.75, 0, 0)).multiply(_qFlare);
    applyRootSpaceDelta(b.rightArm, _qDelta, ctrl);
    _qDeltaChild.setFromEuler(_euler.set(-1.62, 0, 0)).multiply(_qFlare);
    applyRootSpaceDelta(b.rightForeArm, _qDeltaChild, ctrl);

    _euler.set(flyPitch, 0, 0.08);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.leftUpLeg, _qDelta, ctrl);
    _euler.set(flyPitch + 0.22, 0, 0.05);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.leftLeg, _qDelta, ctrl);
    _euler.set(flyPitch + 0.42, 0, 0);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.leftFoot, _qDelta, ctrl);
    applyRootSpaceDelta(b.leftToeBase, _qDelta, ctrl);

    _euler.set(flyPitch, 0, -0.06);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.rightUpLeg, _qDelta, ctrl);
    _euler.set(flyPitch + 0.06, 0, -0.04);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.rightLeg, _qDelta, ctrl);
    _euler.set(flyPitch + 0.36, 0, 0);
    _qDelta.setFromEuler(_euler);
    applyRootSpaceDelta(b.rightFoot, _qDelta, ctrl);
    applyRootSpaceDelta(b.rightToeBase, _qDelta, ctrl);

    ctrl.groundOffsetY = THREE.MathUtils.damp(ctrl.groundOffsetY, 0, 12, ctx.dt);
    ctrl.modelScene.position.y = ctrl.baseModelY + ctrl.groundOffsetY;
    ctrl.modelScene.updateMatrixWorld(true);
    syncHandAnchors(rig, b);
    return;
  }

  // 4. All other states (Idle, Jump, Sit, Punch, Bow Aim, Gada Catch) driven cleanly from live CharacterRig
  // Torso & Spine (split torso pitch/yaw smoothly across lower & upper spine)
  _qTorsoWorld.setFromEuler(rig.torso.rotation);
  _qSpineHalf.slerpQuaternions(_qId, _qTorsoWorld, 0.5);
  applyRootSpaceDelta(b.hips, _qId, ctrl);
  applyRootSpaceDelta(b.spineLower, _qSpineHalf, ctrl);
  applyRootSpaceDelta(b.spineMid, _qTorsoWorld, ctrl);
  applyRootSpaceDelta(b.spineUpper, _qTorsoWorld, ctrl);

  // Neck & Head (split gentle look across neck & head)
  const hRot = rig.headGroup?.rotation;
  const hX = hRot ? hRot.x : 0;
  const hY = hRot ? hRot.y : 0;
  const hZ = hRot ? hRot.z : 0;
  _euler.set(hX * 0.35, hY * 0.35, hZ * 0.35);
  _qDelta.setFromEuler(_euler).premultiply(_qTorsoWorld);
  applyRootSpaceDelta(b.neck, _qDelta, ctrl);
  _euler.set(hX, hY, hZ);
  _qDelta.setFromEuler(_euler).premultiply(_qTorsoWorld);
  applyRootSpaceDelta(b.head, _qDelta, ctrl);

  // Arms & Elbows (hanumanv1.glb: Left is +X, Right is -X, facing +Z)
  _euler.set(rig.leftArm.rotation.x, rig.leftArm.rotation.y, -rig.leftArm.rotation.z + 0.14);
  _qDelta.setFromEuler(_euler).premultiply(_qTorsoWorld);
  applyRootSpaceDelta(b.leftArm, _qDelta, ctrl);

  _euler.set(rig.leftElbow.rotation.x, 0, 0);
  _qDeltaChild.setFromEuler(_euler).premultiply(_qDelta);
  applyRootSpaceDelta(b.leftForeArm, _qDeltaChild, ctrl);

  _euler.set(rig.rightArm.rotation.x, rig.rightArm.rotation.y, -rig.rightArm.rotation.z - 0.14);
  _qDelta.setFromEuler(_euler).premultiply(_qTorsoWorld);
  applyRootSpaceDelta(b.rightArm, _qDelta, ctrl);

  _euler.set(rig.rightElbow.rotation.x, 0, 0);
  _qDeltaChild.setFromEuler(_euler).premultiply(_qDelta);
  applyRootSpaceDelta(b.rightForeArm, _qDeltaChild, ctrl);

  // Legs, Knees, Ankles & Toes
  _euler.set(rig.leftLeg.rotation.x, 0, rig.leftLeg.rotation.z);
  _qDelta.setFromEuler(_euler);
  applyRootSpaceDelta(b.leftUpLeg, _qDelta, ctrl);
  _euler.set(rig.leftKnee.rotation.x, 0, 0);
  _qDeltaChild.setFromEuler(_euler).premultiply(_qDelta);
  applyRootSpaceDelta(b.leftLeg, _qDeltaChild, ctrl);
  _euler.set(rig.leftAnkle.rotation.x, 0, 0);
  _qDelta.setFromEuler(_euler).premultiply(_qDeltaChild);
  applyRootSpaceDelta(b.leftFoot, _qDelta, ctrl);
  applyRootSpaceDelta(b.leftToeBase, _qDelta, ctrl);

  _euler.set(rig.rightLeg.rotation.x, 0, rig.rightLeg.rotation.z);
  _qDelta.setFromEuler(_euler);
  applyRootSpaceDelta(b.rightUpLeg, _qDelta, ctrl);
  _euler.set(rig.rightKnee.rotation.x, 0, 0);
  _qDeltaChild.setFromEuler(_euler).premultiply(_qDelta);
  applyRootSpaceDelta(b.rightLeg, _qDeltaChild, ctrl);
  _euler.set(rig.rightAnkle.rotation.x, 0, 0);
  _qDelta.setFromEuler(_euler).premultiply(_qDeltaChild);
  applyRootSpaceDelta(b.rightFoot, _qDelta, ctrl);
  applyRootSpaceDelta(b.rightToeBase, _qDelta, ctrl);

  // Ground foot-to-floor contact snap across Idle, Punch, Bow Aim, and Landing!
  if (ctx.grounded && !ctx.sitting) {
    applyGroundFootSnap(ctrl, ctx.dt);
  } else {
    const targetAirY = ctx.sitting ? -0.22 : 0;
    ctrl.groundOffsetY = THREE.MathUtils.damp(ctrl.groundOffsetY, targetAirY, 14, ctx.dt);
    ctrl.modelScene.position.y = ctrl.baseModelY + ctrl.groundOffsetY;
    ctrl.modelScene.updateMatrixWorld(true);
  }

  // Sync hand anchors so Astras / VFX / Brahmastra lotus spawn right from Hanuman's real palms!
  syncHandAnchors(rig, b);
}
