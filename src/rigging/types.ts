export type JointType = 'HINGE' | 'SLIDER' | 'BALL' | 'FIXED';

export type AxisId = 'X' | 'Y' | 'Z';

export type SegmentationMethod = 'AUTO' | 'MESH_PARTS' | 'CONNECTIVITY' | 'SPATIAL_AXIS';

export type KeyframeInterpolation = 'LINEAR' | 'EASE_IN_OUT' | 'CUBIC' | 'STEP';

export type ViewportMode = 'SOLID' | 'SEGMENTED' | 'WIREFRAME' | 'XRAY';

export type CameraPreset = 'PERSP' | 'FRONT' | 'SIDE' | 'TOP' | 'FRAME';

export type StudioPresetId =
  | 'ROBOT_ARM'
  | 'CLAMSHELL_GATE'
  | 'HUMANOID_BOT'
  | 'BULL_GLTF'
  | 'VIRADHA_GLB';

export interface Vec3 {
  x: number;
  y: number;
  z: number;
}

export interface RigSegment {
  id: string;
  name: string;
  color: string;
  parentId: string | null;
  vertexCount: number;
  triangleCount: number;
  bboxMin: Vec3;
  bboxMax: Vec3;
  centroid: Vec3;
  /** World-space pivot coordinate at load/rest pose (also matches joint pin origin) */
  pivot: Vec3;
  visible: boolean;
  locked: boolean;
}

export interface MechanicalConstraint {
  id: string;
  name: string;
  segmentId: string;
  parentSegmentId: string | null;
  type: JointType;
  axis: AxisId;
  /** Pivot in world coordinates at rest pose */
  pivot: Vec3;
  /** For HINGE / BALL: degrees. For SLIDER: meters. */
  minLimit: number;
  maxLimit: number;
  /** Live joint value (deg or meters) */
  value: number;
  /** Secondary axis value for BALL joints (deg) */
  valueSecondary?: number;
  motorEnabled: boolean;
  motorSpeed: number;
  motorAmplitude: number;
  stiffness: number;
  damping: number;
}

export interface Keyframe {
  id: string;
  time: number;
  value: number;
  interpolation: KeyframeInterpolation;
}

export interface AnimationTrack {
  constraintId: string;
  keyframes: Keyframe[];
}

export interface AnimationClipData {
  id: string;
  name: string;
  duration: number;
  fps: number;
  loop: boolean;
  tracks: AnimationTrack[];
}

export interface MeshStats {
  segmentCount: number;
  constraintCount: number;
  vertexCount: number;
  triangleCount: number;
  dimensions: Vec3;
}

export interface StudioSnapshot {
  modelName: string;
  activePreset: StudioPresetId | 'UPLOADED';
  segments: RigSegment[];
  constraints: MechanicalConstraint[];
  clips: AnimationClipData[];
  activeClipId: string | null;
  selectedSegmentId: string | null;
  selectedConstraintId: string | null;
  selectedKeyframeId: string | null;
  currentTime: number;
  playing: boolean;
  loop: boolean;
  playbackRate: number;
  viewportMode: ViewportMode;
  showRigHelpers: boolean;
  showLimitArcs: boolean;
  showGrid: boolean;
  showAxes: boolean;
  showWireOverlay: boolean;
  pivotGizmoActive: boolean;
  explodeAmount: number;
  segmentationMethod: SegmentationMethod;
  spatialSliceCount: number;
  meshStats: MeshStats;
  isLoading: boolean;
  statusText: string;
  errorText: string | null;
}

export interface RigExportManifest {
  format: 'KineticRigStudio/v1';
  exportedAt: string;
  modelName: string;
  segments: RigSegment[];
  constraints: MechanicalConstraint[];
  clips: AnimationClipData[];
}
