import * as THREE from 'three';
import type {
  AnimationClipData,
  AxisId,
  JointType,
  StudioPresetId,
  Vec3,
} from './types';

export interface ProceduralSampleBundle {
  name: string;
  root: THREE.Group;
  defaultClip: AnimationClipData;
}

interface RigHint {
  id: string;
  parentId: string | null;
  jointType: JointType;
  axis: AxisId;
  pivot: Vec3;
  minLimit: number;
  maxLimit: number;
}

function attachRigHint(mesh: THREE.Mesh, hint: RigHint): THREE.Mesh {
  mesh.name = hint.id;
  mesh.userData.rigId = hint.id;
  mesh.userData.rigParentId = hint.parentId;
  mesh.userData.rigJointType = hint.jointType;
  mesh.userData.rigAxis = hint.axis;
  mesh.userData.rigPivot = hint.pivot;
  mesh.userData.rigMinLimit = hint.minLimit;
  mesh.userData.rigMaxLimit = hint.maxLimit;
  return mesh;
}

function makeBrushedMetalTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d')!;
  ctx.fillStyle = '#c8cdd4';
  ctx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y++) {
    const v = 182 + Math.floor(Math.sin(y * 1.9) * 14 + Math.cos(y * 5.3) * 8);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(0, y, 256, 1);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeStudioCadMaterials() {
  const brushed = makeBrushedMetalTexture();
  return {
    castIron: new THREE.MeshStandardMaterial({
      color: 0x262c36,
      roughness: 0.72,
      metalness: 0.42,
    }),
    machinedSteel: new THREE.MeshStandardMaterial({
      color: 0xb9c2cf,
      map: brushed,
      roughness: 0.28,
      metalness: 0.9,
    }),
    anodizedSlate: new THREE.MeshStandardMaterial({
      color: 0x3b485a,
      roughness: 0.44,
      metalness: 0.58,
    }),
    industrialAmber: new THREE.MeshStandardMaterial({
      color: 0xe69a28,
      roughness: 0.36,
      metalness: 0.22,
    }),
    safetyCyan: new THREE.MeshStandardMaterial({
      color: 0x2596be,
      roughness: 0.38,
      metalness: 0.25,
    }),
    matteRubber: new THREE.MeshStandardMaterial({
      color: 0x1c2026,
      roughness: 0.92,
      metalness: 0.04,
    }),
    brushedBrass: new THREE.MeshStandardMaterial({
      color: 0xc8a256,
      roughness: 0.3,
      metalness: 0.88,
    }),
  };
}

/**
 * Helper: combines several sub-meshes positioned in world space into one clean
 * rigid segment mesh (still preserving sharp normals & single material finish).
 */
function buildBoxPart(
  w: number,
  h: number,
  d: number,
  pos: [number, number, number],
  mat: THREE.Material,
  hint: RigHint,
  rot?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  return attachRigHint(mesh, hint);
}

function buildCylPart(
  rt: number,
  rb: number,
  h: number,
  seg: number,
  pos: [number, number, number],
  mat: THREE.Material,
  hint: RigHint,
  rot?: [number, number, number]
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, seg), mat);
  mesh.position.set(pos[0], pos[1], pos[2]);
  if (rot) mesh.rotation.set(rot[0], rot[1], rot[2]);
  return attachRigHint(mesh, hint);
}

function buildRobotArmSample(): ProceduralSampleBundle {
  const root = new THREE.Group();
  root.name = 'KR6_IndustrialArm';
  const m = makeStudioCadMaterials();

  // Baseplate seated strictly flush on Y = 0
  const base = buildCylPart(0.82, 0.9, 0.24, 24, [0, 0.12, 0], m.castIron, {
    id: 'Base_Mount',
    parentId: null,
    jointType: 'FIXED',
    axis: 'Y',
    pivot: { x: 0, y: 0, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  // Rotating Turret Pedestal (Y-axis Hinge)
  const turret = buildCylPart(0.46, 0.62, 0.72, 20, [0, 0.6, 0], m.anodizedSlate, {
    id: 'Turret_Yaw',
    parentId: 'Base_Mount',
    jointType: 'HINGE',
    axis: 'Y',
    pivot: { x: 0, y: 0.24, z: 0 },
    minLimit: -160,
    maxLimit: 160,
  });

  // Lower Shoulder Servo Drum (fixed to turret visually via rigid collar)
  const shoulderDrum = buildCylPart(
    0.26,
    0.26,
    0.84,
    20,
    [0, 1.02, 0],
    m.machinedSteel,
    {
      id: 'Shoulder_Clevis',
      parentId: 'Turret_Yaw',
      jointType: 'FIXED',
      axis: 'Z',
      pivot: { x: 0, y: 0.96, z: 0 },
      minLimit: 0,
      maxLimit: 0,
    },
    [Math.PI / 2, 0, 0]
  );

  // Lower Boom Arm (Z-axis Hinge at shoulder pin)
  const lowerArm = buildBoxPart(0.32, 1.56, 0.34, [0, 1.76, 0], m.industrialAmber, {
    id: 'Boom_Arm',
    parentId: 'Shoulder_Clevis',
    jointType: 'HINGE',
    axis: 'Z',
    pivot: { x: 0, y: 1.02, z: 0 },
    minLimit: -72,
    maxLimit: 72,
  });

  // Elbow Servo Housing
  const elbowHub = buildCylPart(
    0.23,
    0.23,
    0.52,
    20,
    [0, 2.52, 0],
    m.castIron,
    {
      id: 'Elbow_Housing',
      parentId: 'Boom_Arm',
      jointType: 'HINGE',
      axis: 'Z',
      pivot: { x: 0, y: 2.52, z: 0 },
      minLimit: -115,
      maxLimit: 95,
    },
    [Math.PI / 2, 0, 0]
  );

  // Forearm Beam extending along +X from elbow
  const forearm = buildBoxPart(1.38, 0.24, 0.26, [0.68, 2.52, 0], m.machinedSteel, {
    id: 'Forearm_Link',
    parentId: 'Elbow_Housing',
    jointType: 'FIXED',
    axis: 'Z',
    pivot: { x: 0.0, y: 2.52, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  // Wrist Gimbal (Ball joint)
  const wrist = buildCylPart(
    0.16,
    0.16,
    0.26,
    18,
    [1.46, 2.52, 0],
    m.brushedBrass,
    {
      id: 'Wrist_Gimbal',
      parentId: 'Forearm_Link',
      jointType: 'BALL',
      axis: 'Z',
      pivot: { x: 1.37, y: 2.52, z: 0 },
      minLimit: -55,
      maxLimit: 55,
    },
    [0, 0, Math.PI / 2]
  );

  // Gripper Rail Carriage
  const gripperHead = buildBoxPart(0.14, 0.16, 0.56, [1.66, 2.52, 0], m.castIron, {
    id: 'Gripper_Carriage',
    parentId: 'Wrist_Gimbal',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: 1.59, y: 2.52, z: 0 },
    minLimit: -180,
    maxLimit: 180,
  });

  // Twin Linear Sliding Gripper Jaws (Z-axis Sliders!)
  const jawLeft = buildBoxPart(0.36, 0.12, 0.08, [1.91, 2.52, -0.17], m.safetyCyan, {
    id: 'Jaw_Left',
    parentId: 'Gripper_Carriage',
    jointType: 'SLIDER',
    axis: 'Z',
    pivot: { x: 1.73, y: 2.52, z: -0.17 },
    minLimit: -0.14,
    maxLimit: 0.11,
  });

  const jawRight = buildBoxPart(0.36, 0.12, 0.08, [1.91, 2.52, 0.17], m.safetyCyan, {
    id: 'Jaw_Right',
    parentId: 'Gripper_Carriage',
    jointType: 'SLIDER',
    axis: 'Z',
    pivot: { x: 1.73, y: 2.52, z: 0.17 },
    minLimit: -0.11,
    maxLimit: 0.14,
  });

  // Accent bolts & collar caps (visual depth)
  const capRing = buildCylPart(0.49, 0.49, 0.08, 24, [0, 0.28, 0], m.brushedBrass, {
    id: 'Slew_Ring',
    parentId: 'Base_Mount',
    jointType: 'FIXED',
    axis: 'Y',
    pivot: { x: 0, y: 0.24, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  root.add(
    base,
    capRing,
    turret,
    shoulderDrum,
    lowerArm,
    elbowHub,
    forearm,
    wrist,
    gripperHead,
    jawLeft,
    jawRight
  );

  const defaultClip: AnimationClipData = {
    id: 'clip_pick_place',
    name: 'Pick & Place',
    duration: 5.0,
    fps: 30,
    loop: true,
    tracks: [
      {
        constraintId: 'jnt_Turret_Yaw',
        keyframes: [
          { id: 'kf_ty_0', time: 0, value: -38, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_ty_1', time: 1.4, value: -38, interpolation: 'CUBIC' },
          { id: 'kf_ty_2', time: 2.8, value: 52, interpolation: 'CUBIC' },
          { id: 'kf_ty_3', time: 3.9, value: 52, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_ty_4', time: 5.0, value: -38, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Boom_Arm',
        keyframes: [
          { id: 'kf_ba_0', time: 0, value: 12, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_ba_1', time: 1.1, value: -28, interpolation: 'CUBIC' },
          { id: 'kf_ba_2', time: 2.2, value: 18, interpolation: 'CUBIC' },
          { id: 'kf_ba_3', time: 3.4, value: -24, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_ba_4', time: 5.0, value: 12, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Elbow_Housing',
        keyframes: [
          { id: 'kf_eh_0', time: 0, value: -18, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_eh_1', time: 1.1, value: -42, interpolation: 'CUBIC' },
          { id: 'kf_eh_2', time: 2.3, value: 16, interpolation: 'CUBIC' },
          { id: 'kf_eh_3', time: 3.4, value: -38, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_eh_4', time: 5.0, value: -18, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Wrist_Gimbal',
        keyframes: [
          { id: 'kf_wg_0', time: 0, value: 12, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_wg_1', time: 1.4, value: -26, interpolation: 'CUBIC' },
          { id: 'kf_wg_2', time: 3.0, value: 24, interpolation: 'CUBIC' },
          { id: 'kf_wg_3', time: 5.0, value: 12, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Jaw_Left',
        keyframes: [
          { id: 'kf_jl_0', time: 0, value: -0.08, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_jl_1', time: 1.2, value: 0.08, interpolation: 'STEP' },
          { id: 'kf_jl_2', time: 3.5, value: -0.08, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_jl_3', time: 5.0, value: -0.08, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Jaw_Right',
        keyframes: [
          { id: 'kf_jr_0', time: 0, value: 0.08, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_jr_1', time: 1.2, value: -0.08, interpolation: 'STEP' },
          { id: 'kf_jr_2', time: 3.5, value: 0.08, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_jr_3', time: 5.0, value: 0.08, interpolation: 'EASE_IN_OUT' },
        ],
      },
    ],
  };

  return { name: '6-DOF Robotic Arm', root, defaultClip };
}

function buildClamshellGateSample(): ProceduralSampleBundle {
  const root = new THREE.Group();
  root.name = 'Clamshell_VaultGate';
  const m = makeStudioCadMaterials();

  const plinth = buildBoxPart(3.6, 0.2, 1.1, [0, 0.1, 0], m.castIron, {
    id: 'Floor_Plinth',
    parentId: null,
    jointType: 'FIXED',
    axis: 'Y',
    pivot: { x: 0, y: 0, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  const pillarL = buildBoxPart(0.32, 2.3, 0.56, [-1.52, 1.35, 0], m.anodizedSlate, {
    id: 'Pillar_Left',
    parentId: 'Floor_Plinth',
    jointType: 'FIXED',
    axis: 'Y',
    pivot: { x: -1.52, y: 0.2, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  const pillarR = buildBoxPart(0.32, 2.3, 0.56, [1.52, 1.35, 0], m.anodizedSlate, {
    id: 'Pillar_Right',
    parentId: 'Floor_Plinth',
    jointType: 'FIXED',
    axis: 'Y',
    pivot: { x: 1.52, y: 0.2, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  const lintel = buildBoxPart(3.48, 0.36, 0.62, [0, 2.68, 0], m.castIron, {
    id: 'Header_Beam',
    parentId: 'Pillar_Left',
    jointType: 'FIXED',
    axis: 'X',
    pivot: { x: 0, y: 2.5, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  const doorLeft = buildBoxPart(1.32, 2.24, 0.18, [-0.68, 1.32, 0], m.machinedSteel, {
    id: 'Door_Left',
    parentId: 'Pillar_Left',
    jointType: 'HINGE',
    axis: 'Y',
    pivot: { x: -1.35, y: 1.32, z: 0 },
    minLimit: 0,
    maxLimit: 105,
  });

  const doorRight = buildBoxPart(1.32, 2.24, 0.18, [0.68, 1.32, 0], m.machinedSteel, {
    id: 'Door_Right',
    parentId: 'Pillar_Right',
    jointType: 'HINGE',
    axis: 'Y',
    pivot: { x: 1.35, y: 1.32, z: 0 },
    minLimit: -105,
    maxLimit: 0,
  });

  const boltSlider = buildBoxPart(0.68, 0.14, 0.26, [0, 1.32, 0.14], m.industrialAmber, {
    id: 'Lock_Bolt',
    parentId: 'Header_Beam',
    jointType: 'SLIDER',
    axis: 'Y',
    pivot: { x: 0, y: 1.32, z: 0.14 },
    minLimit: 0,
    maxLimit: 1.05,
  });

  const pinL = buildCylPart(0.08, 0.08, 2.1, 14, [-1.35, 1.32, 0], m.brushedBrass, {
    id: 'HingePin_Left',
    parentId: 'Door_Left',
    jointType: 'FIXED',
    axis: 'Y',
    pivot: { x: -1.35, y: 1.32, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  const pinR = buildCylPart(0.08, 0.08, 2.1, 14, [1.35, 1.32, 0], m.brushedBrass, {
    id: 'HingePin_Right',
    parentId: 'Door_Right',
    jointType: 'FIXED',
    axis: 'Y',
    pivot: { x: 1.35, y: 1.32, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  root.add(plinth, pillarL, pillarR, lintel, doorLeft, doorRight, boltSlider, pinL, pinR);

  const defaultClip: AnimationClipData = {
    id: 'clip_gate_cycle',
    name: 'Unlock & Open',
    duration: 4.5,
    fps: 30,
    loop: true,
    tracks: [
      {
        constraintId: 'jnt_Lock_Bolt',
        keyframes: [
          { id: 'kf_lb_0', time: 0, value: 0, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_lb_1', time: 0.8, value: 0.96, interpolation: 'STEP' },
          { id: 'kf_lb_2', time: 3.6, value: 0.96, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_lb_3', time: 4.4, value: 0, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Door_Left',
        keyframes: [
          { id: 'kf_dl_0', time: 0, value: 0, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_dl_1', time: 0.85, value: 0, interpolation: 'CUBIC' },
          { id: 'kf_dl_2', time: 2.1, value: 88, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_dl_3', time: 3.5, value: 0, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_dl_4', time: 4.5, value: 0, interpolation: 'LINEAR' },
        ],
      },
      {
        constraintId: 'jnt_Door_Right',
        keyframes: [
          { id: 'kf_dr_0', time: 0, value: 0, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_dr_1', time: 0.85, value: 0, interpolation: 'CUBIC' },
          { id: 'kf_dr_2', time: 2.1, value: -88, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_dr_3', time: 3.5, value: 0, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_dr_4', time: 4.5, value: 0, interpolation: 'LINEAR' },
        ],
      },
    ],
  };

  return { name: 'Clamshell Vault Gate', root, defaultClip };
}

function buildHumanoidBotSample(): ProceduralSampleBundle {
  const root = new THREE.Group();
  root.name = 'Articulated_Biped';
  const m = makeStudioCadMaterials();

  const pelvis = buildBoxPart(0.56, 0.24, 0.34, [0, 1.06, 0], m.castIron, {
    id: 'Pelvis',
    parentId: null,
    jointType: 'FIXED',
    axis: 'Y',
    pivot: { x: 0, y: 1.06, z: 0 },
    minLimit: 0,
    maxLimit: 0,
  });

  const torso = buildBoxPart(0.68, 0.72, 0.38, [0, 1.56, 0], m.anodizedSlate, {
    id: 'Torso',
    parentId: 'Pelvis',
    jointType: 'HINGE',
    axis: 'Y',
    pivot: { x: 0, y: 1.18, z: 0 },
    minLimit: -45,
    maxLimit: 45,
  });

  const head = buildBoxPart(0.34, 0.36, 0.34, [0, 2.14, 0], m.machinedSteel, {
    id: 'Head',
    parentId: 'Torso',
    jointType: 'BALL',
    axis: 'Y',
    pivot: { x: 0, y: 1.94, z: 0 },
    minLimit: -55,
    maxLimit: 55,
  });

  const armL = buildCylPart(0.095, 0.085, 0.62, 14, [-0.48, 1.54, 0], m.industrialAmber, {
    id: 'Arm_Left',
    parentId: 'Torso',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: -0.48, y: 1.82, z: 0 },
    minLimit: -110,
    maxLimit: 65,
  });

  const forearmL = buildCylPart(0.075, 0.065, 0.52, 14, [-0.48, 0.96, 0], m.machinedSteel, {
    id: 'Forearm_Left',
    parentId: 'Arm_Left',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: -0.48, y: 1.22, z: 0 },
    minLimit: -120,
    maxLimit: 10,
  });

  const armR = buildCylPart(0.095, 0.085, 0.62, 14, [0.48, 1.54, 0], m.industrialAmber, {
    id: 'Arm_Right',
    parentId: 'Torso',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: 0.48, y: 1.82, z: 0 },
    minLimit: -110,
    maxLimit: 65,
  });

  const forearmR = buildCylPart(0.075, 0.065, 0.52, 14, [0.48, 0.96, 0], m.machinedSteel, {
    id: 'Forearm_Right',
    parentId: 'Arm_Right',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: 0.48, y: 1.22, z: 0 },
    minLimit: -120,
    maxLimit: 10,
  });

  const thighL = buildCylPart(0.125, 0.105, 0.52, 14, [-0.18, 0.72, 0], m.safetyCyan, {
    id: 'Thigh_Left',
    parentId: 'Pelvis',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: -0.18, y: 0.96, z: 0 },
    minLimit: -75,
    maxLimit: 65,
  });

  const shinL = buildCylPart(0.1, 0.085, 0.48, 14, [-0.18, 0.24, 0], m.matteRubber, {
    id: 'Shin_Left',
    parentId: 'Thigh_Left',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: -0.18, y: 0.48, z: 0 },
    minLimit: 0,
    maxLimit: 115,
  });

  const thighR = buildCylPart(0.125, 0.105, 0.52, 14, [0.18, 0.72, 0], m.safetyCyan, {
    id: 'Thigh_Right',
    parentId: 'Pelvis',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: 0.18, y: 0.96, z: 0 },
    minLimit: -75,
    maxLimit: 65,
  });

  const shinR = buildCylPart(0.1, 0.085, 0.48, 14, [0.18, 0.24, 0], m.matteRubber, {
    id: 'Shin_Right',
    parentId: 'Thigh_Right',
    jointType: 'HINGE',
    axis: 'X',
    pivot: { x: 0.18, y: 0.48, z: 0 },
    minLimit: 0,
    maxLimit: 115,
  });

  root.add(pelvis, torso, head, armL, forearmL, armR, forearmR, thighL, shinL, thighR, shinR);

  const defaultClip: AnimationClipData = {
    id: 'clip_biped_walk',
    name: 'Walk Cycle',
    duration: 2.0,
    fps: 30,
    loop: true,
    tracks: [
      {
        constraintId: 'jnt_Torso',
        keyframes: [
          { id: 'kf_t_0', time: 0, value: -10, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_t_1', time: 1.0, value: 10, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_t_2', time: 2.0, value: -10, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Arm_Left',
        keyframes: [
          { id: 'kf_al_0', time: 0, value: 32, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_al_1', time: 1.0, value: -36, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_al_2', time: 2.0, value: 32, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Arm_Right',
        keyframes: [
          { id: 'kf_ar_0', time: 0, value: -36, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_ar_1', time: 1.0, value: 32, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_ar_2', time: 2.0, value: -36, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Forearm_Left',
        keyframes: [
          { id: 'kf_fl_0', time: 0, value: -18, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_fl_1', time: 1.0, value: -42, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_fl_2', time: 2.0, value: -18, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Forearm_Right',
        keyframes: [
          { id: 'kf_fr_0', time: 0, value: -42, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_fr_1', time: 1.0, value: -18, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_fr_2', time: 2.0, value: -42, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Thigh_Left',
        keyframes: [
          { id: 'kf_thl_0', time: 0, value: -34, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_thl_1', time: 1.0, value: 28, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_thl_2', time: 2.0, value: -34, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Thigh_Right',
        keyframes: [
          { id: 'kf_thr_0', time: 0, value: 28, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_thr_1', time: 1.0, value: -34, interpolation: 'EASE_IN_OUT' },
          { id: 'kf_thr_2', time: 2.0, value: 28, interpolation: 'EASE_IN_OUT' },
        ],
      },
      {
        constraintId: 'jnt_Shin_Left',
        keyframes: [
          { id: 'kf_sl_0', time: 0, value: 8, interpolation: 'CUBIC' },
          { id: 'kf_sl_1', time: 0.5, value: 46, interpolation: 'CUBIC' },
          { id: 'kf_sl_2', time: 1.0, value: 12, interpolation: 'CUBIC' },
          { id: 'kf_sl_3', time: 2.0, value: 8, interpolation: 'CUBIC' },
        ],
      },
      {
        constraintId: 'jnt_Shin_Right',
        keyframes: [
          { id: 'kf_sr_0', time: 0, value: 12, interpolation: 'CUBIC' },
          { id: 'kf_sr_1', time: 1.0, value: 8, interpolation: 'CUBIC' },
          { id: 'kf_sr_2', time: 1.5, value: 46, interpolation: 'CUBIC' },
          { id: 'kf_sr_3', time: 2.0, value: 12, interpolation: 'CUBIC' },
        ],
      },
    ],
  };

  return { name: 'Articulated Biped Rig', root, defaultClip };
}

export function buildProceduralPreset(
  presetId: Exclude<StudioPresetId, 'BULL_GLTF' | 'VIRADHA_GLB'>
): ProceduralSampleBundle {
  if (presetId === 'CLAMSHELL_GATE') return buildClamshellGateSample();
  if (presetId === 'HUMANOID_BOT') return buildHumanoidBotSample();
  return buildRobotArmSample();
}
