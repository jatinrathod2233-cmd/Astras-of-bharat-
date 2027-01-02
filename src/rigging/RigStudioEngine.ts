import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { TransformControls } from 'three/addons/controls/TransformControls.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type {
  AnimationClipData,
  AxisId,
  CameraPreset,
  JointType,
  KeyframeInterpolation,
  MechanicalConstraint,
  MeshStats,
  RigExportManifest,
  RigSegment,
  SegmentationMethod,
  StudioPresetId,
  StudioSnapshot,
  Vec3,
  ViewportMode,
} from './types';
import { autoSegmentAndRigObject, type SegmentedPartResult } from './segmentation';
import {
  bakeClipToThreeAnimationClip,
  buildAutoDemoClip,
  clampConstraintValue,
  evaluateTrackAtTime,
  upsertKeyframe,
} from './constraintSolver';
import { buildProceduralPreset } from './proceduralSamples';

interface ConstraintHelperRefs {
  staticGroup: THREE.Group;
  needle?: THREE.Object3D;
  carriage?: THREE.Object3D;
  colorMat?: THREE.MeshBasicMaterial | THREE.LineBasicMaterial;
}

const PRESET_MODEL_URLS: Partial<Record<StudioPresetId, { url: string; label: string }>> = {
  BULL_GLTF: { url: '/models/pashu/Bull.gltf', label: 'Project Bull (GLTF)' },
  VIRADHA_GLB: { url: '/models/viradha.glb', label: 'Project Viradha (GLB)' },
};

function detectSoftwareWebGL(): boolean {
  try {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl2') || canvas.getContext('webgl');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    if (!ext) return false;
    const rendererStr = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) || '');
    return /swiftshader|llvmpipe|software|mesa offscreen|subzero/i.test(rendererStr);
  } catch {
    return false;
  }
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

function sanitizeFilename(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'rigged_model';
}

function makeAxisQuaternion(axis: AxisId): THREE.Quaternion {
  const q = new THREE.Quaternion();
  if (axis === 'X') {
    q.setFromAxisAngle(new THREE.Vector3(0, 0, 1), -Math.PI / 2);
  } else if (axis === 'Z') {
    q.setFromAxisAngle(new THREE.Vector3(1, 0, 0), Math.PI / 2);
  }
  return q;
}

function makeArcLocalPoints(
  axis: AxisId,
  minDeg: number,
  maxDeg: number,
  radius: number,
  steps = 36
): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  const start = THREE.MathUtils.degToRad(minDeg);
  const end = THREE.MathUtils.degToRad(maxDeg);
  for (let i = 0; i <= steps; i++) {
    const a = THREE.MathUtils.lerp(start, end, i / steps);
    // Rotate starting from reference radial direction matching needle at angle=0
    if (axis === 'X') {
      pts.push(new THREE.Vector3(0, Math.cos(a) * radius, Math.sin(a) * radius));
    } else if (axis === 'Y') {
      pts.push(new THREE.Vector3(Math.sin(a) * radius, 0, Math.cos(a) * radius));
    } else {
      pts.push(new THREE.Vector3(-Math.sin(a) * radius, Math.cos(a) * radius, 0));
    }
  }
  return pts;
}

function makeRadialVector(axis: AxisId, deg: number, radius: number): THREE.Vector3 {
  const a = THREE.MathUtils.degToRad(deg);
  if (axis === 'X') return new THREE.Vector3(0, Math.cos(a) * radius, Math.sin(a) * radius);
  if (axis === 'Y') return new THREE.Vector3(Math.sin(a) * radius, 0, Math.cos(a) * radius);
  return new THREE.Vector3(-Math.sin(a) * radius, Math.cos(a) * radius, 0);
}

function makeSectorGeometry(
  axis: AxisId,
  minDeg: number,
  maxDeg: number,
  innerR: number,
  outerR: number,
  segments = 32
): THREE.BufferGeometry {
  const pts: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  const safeSpan = Math.max(2, Math.abs(maxDeg - minDeg));
  const count = Math.max(6, Math.ceil((safeSpan / 180) * segments));
  for (let i = 0; i <= count; i++) {
    const deg = THREE.MathUtils.lerp(minDeg, maxDeg, i / count);
    const pIn = makeRadialVector(axis, deg, innerR);
    const pOut = makeRadialVector(axis, deg, outerR);
    pts.push(pIn.x, pIn.y, pIn.z, pOut.x, pOut.y, pOut.z);
    uvs.push(i / count, 0, i / count, 1);
    if (i < count) {
      const a = i * 2;
      const b = a + 1;
      const c = a + 2;
      const d = a + 3;
      indices.push(a, b, c, b, d, c);
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export class RigStudioEngine {
  private container: HTMLElement;
  private onSnapshot: (snap: StudioSnapshot) => void;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private transformControls: TransformControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRT: THREE.WebGLRenderTarget;
  private resizeObserver: ResizeObserver;

  private gridMinor: THREE.GridHelper;
  private gridMajor: THREE.GridHelper;
  private axesHelper: THREE.AxesHelper;
  private groundPlane: THREE.Mesh;

  private rigRoot = new THREE.Group();
  private sourceObject: THREE.Group | null = null;
  private lastSourceRef: {
    source: string | ArrayBuffer;
    name: string;
  } | null = null;
  private partsById = new Map<string, SegmentedPartResult>();
  private pivotObjects = new Map<string, THREE.Group>();
  private restPositions = new Map<string, THREE.Vector3>();
  private explodeDirs = new Map<string, THREE.Vector3>();
  private segmentMeshes = new Map<string, THREE.Mesh>();
  private wireOverlays = new Map<string, THREE.LineSegments>();
  private segmentedMats = new Map<string, THREE.MeshStandardMaterial>();
  private wireframeMats = new Map<string, THREE.MeshBasicMaterial>();
  private xrayMats = new Map<string, THREE.MeshStandardMaterial>();
  private constraintHelpers = new Map<string, ConstraintHelperRefs>();
  private gizmoAnchor = new THREE.Object3D();

  // Animation & camera scratch objects (zero per-frame GC)
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private pointerDownPos = new THREE.Vector2();
  private scratchQuatA = new THREE.Quaternion();
  private scratchQuatB = new THREE.Quaternion();
  private scratchAxisX = new THREE.Vector3(1, 0, 0);
  private scratchAxisY = new THREE.Vector3(0, 1, 0);
  private scratchAxisZ = new THREE.Vector3(0, 0, 1);
  private scratchVec = new THREE.Vector3();
  private scratchBox = new THREE.Box3();
  private scratchCenter = new THREE.Vector3();
  private scratchSize = new THREE.Vector3();

  private camGoalPos: THREE.Vector3 | null = null;
  private camGoalTarget: THREE.Vector3 | null = null;
  private explodeCurrent = 0;
  private explodeTarget = 0;
  private motorClock = 0;
  private lastEmitTime = 0;
  private rafId: number | null = null;
  private lastFrameMs = 0;
  private disposed = false;
  private isDraggingGizmo = false;
  private sceneRadius = 2.6;
  private sceneCenter = new THREE.Vector3(0, 1.3, 0);
  private gltfLoader = new GLTFLoader();

  // Studio state
  private state: StudioSnapshot = {
    modelName: '6-DOF Robotic Arm',
    activePreset: 'ROBOT_ARM',
    segments: [],
    constraints: [],
    clips: [],
    activeClipId: null,
    selectedSegmentId: null,
    selectedConstraintId: null,
    selectedKeyframeId: null,
    currentTime: 0,
    playing: true,
    loop: true,
    playbackRate: 1.0,
    viewportMode: 'SOLID',
    showRigHelpers: true,
    showLimitArcs: true,
    showGrid: true,
    showAxes: true,
    showWireOverlay: false,
    pivotGizmoActive: false,
    explodeAmount: 0,
    segmentationMethod: 'AUTO',
    spatialSliceCount: 4,
    meshStats: {
      segmentCount: 0,
      constraintCount: 0,
      vertexCount: 0,
      triangleCount: 0,
      dimensions: { x: 0, y: 0, z: 0 },
    },
    isLoading: false,
    statusText: 'Ready',
    errorText: null,
  };

  constructor(container: HTMLElement, onSnapshot: (snap: StudioSnapshot) => void) {
    this.container = container;
    this.onSnapshot = onSnapshot;
    this.isSoftwareGl = detectSoftwareWebGL();

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
      alpha: false,
    });
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color('#0E1117');
    this.scene.fog = new THREE.Fog('#0E1117', 16, 48);

    // RoomEnvironment reflections for machined steel / brass / anodized slate
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    const roomEnv = new RoomEnvironment();
    this.envRT = this.pmremGenerator.fromScene(roomEnv, 0.04);
    this.scene.environment = this.envRT.texture;
    roomEnv.dispose();

    this.camera = new THREE.PerspectiveCamera(42, width / height, 0.05, 160);
    this.camera.position.set(5.4, 3.8, 5.8);

    // 3-point technical studio lighting (same intensities regardless of GPU/software GL)
    const hemi = new THREE.HemisphereLight('#C8DCF4', '#1B2230', 0.9);
    this.scene.add(hemi);

    const keyLight = new THREE.DirectionalLight('#FFF4E2', 2.4);
    keyLight.position.set(6.5, 9.5, 6.2);
    if (!this.isSoftwareGl) {
      keyLight.castShadow = true;
      keyLight.shadow.mapSize.set(2048, 2048);
      keyLight.shadow.camera.near = 1;
      keyLight.shadow.camera.far = 30;
      const d = 5.5;
      keyLight.shadow.camera.left = -d;
      keyLight.shadow.camera.right = d;
      keyLight.shadow.camera.top = d;
      keyLight.shadow.camera.bottom = -d;
      keyLight.shadow.bias = -0.0005;
      keyLight.shadow.normalBias = 0.03;
    }
    this.scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight('#7CC8FF', 0.95);
    rimLight.position.set(-6, 4.5, -5.5);
    this.scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight('#E2E8F0', 0.45);
    fillLight.position.set(-4, 2.0, 6.0);
    this.scene.add(fillLight);

    // Technical drafting grid + ground plane
    this.gridMinor = new THREE.GridHelper(18, 36, '#1E2836', '#161D29');
    this.gridMinor.position.y = 0.001;
    this.scene.add(this.gridMinor);

    this.gridMajor = new THREE.GridHelper(18, 9, '#2D3E55', '#233043');
    this.gridMajor.position.y = 0.002;
    this.scene.add(this.gridMajor);

    this.axesHelper = new THREE.AxesHelper(1.6);
    this.axesHelper.position.set(-4.5, 0.01, -4.5);
    this.scene.add(this.axesHelper);

    const groundGeo = new THREE.CircleGeometry(14, 48);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: '#11161F',
      roughness: 0.94,
      metalness: 0.06,
    });
    this.groundPlane = new THREE.Mesh(groundGeo, groundMat);
    this.groundPlane.receiveShadow = true;
    this.groundPlane.position.y = -0.001;
    this.scene.add(this.groundPlane);

    this.rigRoot.name = 'RigAssemblyRoot';
    this.scene.add(this.rigRoot);
    this.scene.add(this.gizmoAnchor);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.07;
    this.controls.target.set(0.25, 1.35, 0);
    this.controls.minDistance = 0.8;
    this.controls.maxDistance = 32;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.addEventListener('start', () => {
      this.camGoalPos = null;
      this.camGoalTarget = null;
    });
    this.controls.addEventListener('change', () => {
      this.ensureLoop();
    });

    this.transformControls = new TransformControls(this.camera, this.renderer.domElement);
    this.transformControls.setMode('translate');
    this.transformControls.setSize(0.75);
    this.transformControls.addEventListener('dragging-changed', (ev) => {
      this.isDraggingGizmo = Boolean(ev.value);
      this.controls.enabled = !this.isDraggingGizmo;
      if (!this.isDraggingGizmo && this.state.selectedConstraintId) {
        // Snap-commit updated world pivot once drag finishes
        this.commitGizmoPivot();
      }
      this.ensureLoop();
    });
    this.transformControls.addEventListener('objectChange', () => {
      if (this.isDraggingGizmo && this.state.selectedConstraintId) {
        this.previewGizmoPivot();
        this.ensureLoop();
      }
    });
    this.scene.add(this.transformControls.getHelper());
    this.transformControls.detach();

    // Pointer selection
    this.renderer.domElement.addEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.addEventListener('pointerup', this.handlePointerUp);

    this.resizeObserver = new ResizeObserver(this.handleResize);
    this.resizeObserver.observe(container);

    // Load default 6-DOF Robotic Arm preset right away
    this.loadPreset('ROBOT_ARM');
    this.ensureLoop();
  }

  private handleResize = () => {
    if (this.disposed) return;
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    this.renderSingleFrame();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.set(e.clientX, e.clientY);
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.isDraggingGizmo) return;
    const dist = Math.hypot(
      e.clientX - this.pointerDownPos.x,
      e.clientY - this.pointerDownPos.y
    );
    if (dist > 5) return; // Was an orbit drag, not a click

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;

    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const targets: THREE.Object3D[] = [];
    this.segmentMeshes.forEach((m) => {
      if (m.visible) targets.push(m);
    });
    const hits = this.raycaster.intersectObjects(targets, false);
    if (hits.length > 0) {
      const segId = hits[0].object.userData.segmentId as string | undefined;
      if (segId) {
        this.selectSegment(segId);
      }
    }
  };

  private emit(force = false): void {
    const now = performance.now();
    if (!force && now - this.lastEmitTime < 45) return;
    this.lastEmitTime = now;
    this.onSnapshot({
      ...this.state,
      segments: this.state.segments.map((s) => ({ ...s, pivot: { ...s.pivot } })),
      constraints: this.state.constraints.map((c) => ({ ...c, pivot: { ...c.pivot } })),
      clips: this.state.clips.map((cl) => ({
        ...cl,
        tracks: cl.tracks.map((tr) => ({
          ...tr,
          keyframes: tr.keyframes.map((k) => ({ ...k })),
        })),
      })),
    });
  }

  private ensureLoop(): void {
    if (this.disposed || this.rafId !== null) return;
    this.lastFrameMs = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private needsContinuousFrames(): boolean {
    if (this.state.playing && this.getActiveClip()) return true;
    if (this.state.constraints.some((c) => c.motorEnabled && c.type !== 'FIXED')) return true;
    if (this.camGoalPos || this.camGoalTarget) return true;
    if (Math.abs(this.explodeCurrent - this.explodeTarget) > 0.001) return true;
    if (this.isDraggingGizmo) return true;
    return false;
  }

  private tick = (now: number) => {
    this.rafId = null;
    if (this.disposed) return;

    const rawDt = (now - this.lastFrameMs) / 1000;
    this.lastFrameMs = now;
    const dt = Math.min(rawDt, 0.05);

    let uiDirty = false;

    // Advance playback clock
    const activeClip = this.getActiveClip();
    if (this.state.playing && activeClip) {
      let nextTime = this.state.currentTime + dt * this.state.playbackRate;
      if (nextTime >= activeClip.duration) {
        if (this.state.loop) {
          nextTime = nextTime % Math.max(0.01, activeClip.duration);
        } else {
          nextTime = activeClip.duration;
          this.state.playing = false;
        }
      } else if (nextTime < 0) {
        nextTime = 0;
      }
      this.state.currentTime = nextTime;
      this.evaluateAllConstraintsAtTime(nextTime, dt);
      uiDirty = true;
    } else if (this.state.constraints.some((c) => c.motorEnabled && c.type !== 'FIXED')) {
      this.motorClock += dt;
      this.evaluateMotorsOnly();
      uiDirty = true;
    }

    // Smooth exploded view damping
    if (Math.abs(this.explodeCurrent - this.explodeTarget) > 0.0008) {
      this.explodeCurrent = THREE.MathUtils.damp(this.explodeCurrent, this.explodeTarget, 9, dt);
      this.applyTransforms();
    }

    // Smooth camera preset transitions
    if (this.camGoalPos && this.camGoalTarget) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.camGoalPos.x, 7.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.camGoalPos.y, 7.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.camGoalPos.z, 7.5, dt);
      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.camGoalTarget.x, 7.5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.camGoalTarget.y, 7.5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.camGoalTarget.z, 7.5, dt);
      if (
        this.camera.position.distanceTo(this.camGoalPos) < 0.02 &&
        this.controls.target.distanceTo(this.camGoalTarget) < 0.02
      ) {
        this.camera.position.copy(this.camGoalPos);
        this.controls.target.copy(this.camGoalTarget);
        this.camGoalPos = null;
        this.camGoalTarget = null;
      }
    }

    const dampingChanged = this.controls.update();
    this.renderSingleFrame();

    if (uiDirty) {
      this.emit(false);
    }

    if (this.needsContinuousFrames() || dampingChanged) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };

  private renderSingleFrame(): void {
    this.renderer.render(this.scene, this.camera);
  }

  private getActiveClip(): AnimationClipData | undefined {
    if (!this.state.activeClipId) return undefined;
    return this.state.clips.find((cl) => cl.id === this.state.activeClipId);
  }

  private evaluateAllConstraintsAtTime(timeSec: number, dt: number): void {
    this.motorClock += dt;
    const clip = this.getActiveClip();
    for (const c of this.state.constraints) {
      if (c.type === 'FIXED') {
        c.value = 0;
        continue;
      }
      if (c.motorEnabled) {
        const mid = (c.minLimit + c.maxLimit) * 0.5;
        const raw = mid + Math.sin(this.motorClock * c.motorSpeed) * c.motorAmplitude;
        c.value = Number(clampConstraintValue(c, raw).toFixed(3));
        continue;
      }
      if (clip) {
        const track = clip.tracks.find((tr) => tr.constraintId === c.id);
        if (track && track.keyframes.length > 0) {
          c.value = Number(clampConstraintValue(c, evaluateTrackAtTime(track, timeSec, c.value)).toFixed(3));
        }
      }
    }
    this.applyTransforms();
  }

  private evaluateMotorsOnly(): void {
    for (const c of this.state.constraints) {
      if (c.motorEnabled && c.type !== 'FIXED') {
        const mid = (c.minLimit + c.maxLimit) * 0.5;
        const raw = mid + Math.sin(this.motorClock * c.motorSpeed) * c.motorAmplitude;
        c.value = Number(clampConstraintValue(c, raw).toFixed(3));
      }
    }
    this.applyTransforms();
  }

  private clearRigResources(preserveMeshes = false): void {
    this.transformControls.detach();
    this.pivotObjects.forEach((g) => {
      g.parent?.remove(g);
    });
    this.rigRoot.clear();

    if (!preserveMeshes) {
      this.segmentMeshes.forEach((m) => {
        m.geometry.dispose();
        const orig = m.userData.originalMaterial as THREE.Material | THREE.Material[] | undefined;
        const origArr = orig ? (Array.isArray(orig) ? orig : [orig]) : [];
        origArr.forEach((mat) => mat.dispose());
      });
      this.partsById.clear();
    } else {
      this.segmentMeshes.forEach((m) => {
        m.parent?.remove(m);
        const wire = this.wireOverlays.get(m.userData.segmentId as string);
        if (wire) m.remove(wire);
      });
    }

    this.wireOverlays.forEach((l) => {
      l.geometry.dispose();
      (l.material as THREE.Material).dispose();
    });
    this.segmentedMats.forEach((m) => m.dispose());
    this.wireframeMats.forEach((m) => m.dispose());
    this.xrayMats.forEach((m) => m.dispose());

    this.constraintHelpers.forEach((h) => {
      h.staticGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          arr.forEach((mat) => mat.dispose());
        }
      });
    });

    this.pivotObjects.clear();
    this.restPositions.clear();
    this.explodeDirs.clear();
    this.segmentMeshes.clear();
    this.wireOverlays.clear();
    this.segmentedMats.clear();
    this.wireframeMats.clear();
    this.xrayMats.clear();
    this.constraintHelpers.clear();
  }

  private disposeSourceObject(): void {
    if (!this.sourceObject) return;
    this.sourceObject.traverse((obj) => {
      const m = obj as THREE.Mesh;
      if (m.isMesh) {
        m.geometry?.dispose();
        const mats = Array.isArray(m.material) ? m.material : [m.material];
        mats.forEach((mat) => mat?.dispose());
      }
    });
    this.sourceObject = null;
  }

  private normalizeImportedObject(root: THREE.Group): void {
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root);
    if (box.isEmpty()) return;

    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(0.001, size.x, size.y, size.z);
    const targetSpan = 3.2;
    const scale = targetSpan / maxDim;

    root.scale.multiplyScalar(scale);
    root.updateMatrixWorld(true);

    const scaledBox = new THREE.Box3().setFromObject(root);
    const scaledCenter = new THREE.Vector3();
    scaledBox.getCenter(scaledCenter);
    root.position.x -= scaledCenter.x;
    root.position.z -= scaledCenter.z;
    root.position.y -= scaledBox.min.y;
    root.updateMatrixWorld(true);
  }

  private rebuildRigHierarchy(
    parts: SegmentedPartResult[],
    segments: RigSegment[],
    constraints: MechanicalConstraint[],
    preserveMeshes = false
  ): void {
    this.clearRigResources(preserveMeshes);

    const segMap = new Map<string, RigSegment>();
    segments.forEach((s) => segMap.set(s.id, s));

    // Whole assembly centroid for exploded view direction vectors
    const totalBox = new THREE.Box3();
    parts.forEach((p) => {
      this.partsById.set(p.id, p);
      totalBox.union(p.bbox);
    });
    const assemblyCenter = new THREE.Vector3();
    totalBox.getCenter(assemblyCenter);
    const assemblySize = new THREE.Vector3();
    totalBox.getSize(assemblySize);
    this.sceneCenter.copy(assemblyCenter);
    this.sceneRadius = Math.max(1.2, assemblySize.length() * 0.5);

    // Create pivot groups
    for (const seg of segments) {
      const g = new THREE.Group();
      g.name = `Pivot_${seg.id}`;
      g.userData.segmentId = seg.id;
      this.pivotObjects.set(seg.id, g);
    }

    // Attach pivots in parent-child order with exact local rest offsets
    for (const seg of segments) {
      const pivotG = this.pivotObjects.get(seg.id)!;
      const parentSeg = seg.parentId ? segMap.get(seg.parentId) : undefined;
      const parentPivot = parentSeg ? this.pivotObjects.get(parentSeg.id) : undefined;

      if (parentSeg && parentPivot) {
        const lx = seg.pivot.x - parentSeg.pivot.x;
        const ly = seg.pivot.y - parentSeg.pivot.y;
        const lz = seg.pivot.z - parentSeg.pivot.z;
        pivotG.position.set(lx, ly, lz);
        this.restPositions.set(seg.id, new THREE.Vector3(lx, ly, lz));
        parentPivot.add(pivotG);
      } else {
        pivotG.position.set(seg.pivot.x, seg.pivot.y, seg.pivot.z);
        this.restPositions.set(seg.id, new THREE.Vector3(seg.pivot.x, seg.pivot.y, seg.pivot.z));
        this.rigRoot.add(pivotG);
      }

      const part = this.partsById.get(seg.id);
      if (part) {
        const mesh = part.mesh;
        // Shift mesh inversely so baked world vertices sit right at rest pose around pivot (0,0,0)
        mesh.position.set(-seg.pivot.x, -seg.pivot.y, -seg.pivot.z);
        mesh.rotation.set(0, 0, 0);
        mesh.visible = seg.visible;
        pivotG.add(mesh);
        this.segmentMeshes.set(seg.id, mesh);

        // Explode vector away from assembly centroid
        const dir = new THREE.Vector3(
          seg.centroid.x - assemblyCenter.x,
          seg.centroid.y - assemblyCenter.y,
          seg.centroid.z - assemblyCenter.z
        );
        if (dir.lengthSq() < 0.0001) dir.set(0, 1, 0);
        else dir.normalize();
        this.explodeDirs.set(seg.id, dir);

        // Pre-build alternate viewport materials
        const color = new THREE.Color(seg.color);
        this.segmentedMats.set(
          seg.id,
          new THREE.MeshStandardMaterial({
            color,
            roughness: 0.44,
            metalness: 0.24,
          })
        );
        this.wireframeMats.set(
          seg.id,
          new THREE.MeshBasicMaterial({
            color,
            wireframe: true,
          })
        );
        this.xrayMats.set(
          seg.id,
          new THREE.MeshStandardMaterial({
            color,
            transparent: true,
            opacity: 0.22,
            roughness: 0.5,
            metalness: 0.1,
            depthWrite: false,
          })
        );

        // Edge crease overlay
        const edgeGeo = new THREE.EdgesGeometry(mesh.geometry, 28);
        const edgeMat = new THREE.LineBasicMaterial({
          color: '#E6ECF5',
          transparent: true,
          opacity: 0.28,
        });
        const wire = new THREE.LineSegments(edgeGeo, edgeMat);
        wire.visible = this.state.showWireOverlay && seg.visible;
        mesh.add(wire);
        this.wireOverlays.set(seg.id, wire);
      }
    }

    // Build mechanical constraint visual helpers
    this.rebuildConstraintHelpers(constraints, segments);

    // Update stats
    let totalVerts = 0;
    let totalTris = 0;
    segments.forEach((s) => {
      totalVerts += s.vertexCount;
      totalTris += s.triangleCount;
    });
    this.state.meshStats = {
      segmentCount: segments.length,
      constraintCount: constraints.length,
      vertexCount: totalVerts,
      triangleCount: totalTris,
      dimensions: {
        x: Number(assemblySize.x.toFixed(2)),
        y: Number(assemblySize.y.toFixed(2)),
        z: Number(assemblySize.z.toFixed(2)),
      },
    };

    this.applyViewportMode();
    this.applyTransforms();
    this.syncGizmoAttachment();
  }

  private rebuildConstraintHelpers(
    constraints: MechanicalConstraint[],
    segments: RigSegment[]
  ): void {
    this.constraintHelpers.forEach((h) => {
      h.staticGroup.parent?.remove(h.staticGroup);
      h.staticGroup.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) mesh.geometry.dispose();
        if (mesh.material) {
          const arr = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          arr.forEach((mat) => mat.dispose());
        }
      });
    });
    this.constraintHelpers.clear();

    const segMap = new Map(segments.map((s) => [s.id, s]));
    const pinScale = THREE.MathUtils.clamp(this.sceneRadius * 0.14, 0.18, 0.55);

    for (const c of constraints) {
      const seg = segMap.get(c.segmentId);
      const parentSeg = c.parentSegmentId ? segMap.get(c.parentSegmentId) : undefined;
      if (!seg) continue;

      const isSelected = c.id === this.state.selectedConstraintId;
      const accentHex = isSelected ? '#F59E0B' : '#38BDF8';
      const parentPivotObj = parentSeg ? this.pivotObjects.get(parentSeg.id) : this.rigRoot;
      if (!parentPivotObj) continue;

      const staticGroup = new THREE.Group();
      staticGroup.name = `Helper_${c.id}`;
      if (parentSeg) {
        staticGroup.position.set(
          c.pivot.x - parentSeg.pivot.x,
          c.pivot.y - parentSeg.pivot.y,
          c.pivot.z - parentSeg.pivot.z
        );
      } else {
        staticGroup.position.set(c.pivot.x, c.pivot.y, c.pivot.z);
      }
      parentPivotObj.add(staticGroup);

      const helperRefs: ConstraintHelperRefs = { staticGroup };

      if (c.type === 'HINGE') {
        // Steel hinge pin rod aligned to joint axis
        const pinGeo = new THREE.CylinderGeometry(pinScale * 0.09, pinScale * 0.09, pinScale * 1.45, 14);
        const pinMat = new THREE.MeshStandardMaterial({
          color: accentHex,
          roughness: 0.28,
          metalness: 0.65,
          emissive: accentHex,
          emissiveIntensity: isSelected ? 0.5 : 0.18,
          depthTest: false,
        });
        const pinMesh = new THREE.Mesh(pinGeo, pinMat);
        pinMesh.quaternion.copy(makeAxisQuaternion(c.axis));
        pinMesh.renderOrder = 20;
        staticGroup.add(pinMesh);

        // End flange collars
        const capGeo = new THREE.CylinderGeometry(pinScale * 0.16, pinScale * 0.16, pinScale * 0.08, 14);
        const capA = new THREE.Mesh(capGeo, pinMat);
        const capB = new THREE.Mesh(capGeo.clone(), pinMat);
        const offsetVec = new THREE.Vector3(0, pinScale * 0.7, 0).applyQuaternion(pinMesh.quaternion);
        capA.position.copy(offsetVec);
        capB.position.copy(offsetVec).multiplyScalar(-1);
        capA.quaternion.copy(pinMesh.quaternion);
        capB.quaternion.copy(pinMesh.quaternion);
        capA.renderOrder = 20;
        capB.renderOrder = 20;
        staticGroup.add(capA, capB);

        // Translucent angular limit arc sector
        const arcGroup = new THREE.Group();
        arcGroup.visible = this.state.showLimitArcs;
        const arcR = pinScale * 1.15;
        const sectorGeo = makeSectorGeometry(c.axis, c.minLimit, c.maxLimit, arcR * 0.42, arcR);
        const sectorMat = new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: isSelected ? 0.34 : 0.14,
          side: THREE.DoubleSide,
          depthWrite: false,
          depthTest: false,
        });
        const sector = new THREE.Mesh(sectorGeo, sectorMat);
        sector.renderOrder = 18;
        arcGroup.add(sector);

        const arcPts = makeArcLocalPoints(c.axis, c.minLimit, c.maxLimit, arcR);
        const arcLineGeo = new THREE.BufferGeometry().setFromPoints(arcPts);
        const arcLineMat = new THREE.LineBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: isSelected ? 0.95 : 0.48,
          depthTest: false,
        });
        const arcLine = new THREE.Line(arcLineGeo, arcLineMat);
        arcLine.renderOrder = 19;
        arcGroup.add(arcLine);

        // Live angle needle
        const needleGeo = new THREE.BufferGeometry().setFromPoints([
          new THREE.Vector3(0, 0, 0),
          makeRadialVector(c.axis, c.value, arcR * 1.06),
        ]);
        const needleMat = new THREE.LineBasicMaterial({
          color: '#FFFFFF',
          depthTest: false,
        });
        const needle = new THREE.Line(needleGeo, needleMat);
        needle.renderOrder = 22;
        arcGroup.add(needle);

        staticGroup.add(arcGroup);
        helperRefs.needle = needle;
        helperRefs.colorMat = sectorMat;
      } else if (c.type === 'SLIDER') {
        const axisDir =
          c.axis === 'X'
            ? new THREE.Vector3(1, 0, 0)
            : c.axis === 'Y'
            ? new THREE.Vector3(0, 1, 0)
            : new THREE.Vector3(0, 0, 1);
        const pMin = axisDir.clone().multiplyScalar(c.minLimit);
        const pMax = axisDir.clone().multiplyScalar(c.maxLimit);
        const railGeo = new THREE.BufferGeometry().setFromPoints([pMin, pMax]);
        const railMat = new THREE.LineBasicMaterial({
          color: accentHex,
          depthTest: false,
        });
        const rail = new THREE.Line(railGeo, railMat);
        rail.renderOrder = 20;
        staticGroup.add(rail);

        const stopGeo = new THREE.BoxGeometry(pinScale * 0.16, pinScale * 0.16, pinScale * 0.16);
        const stopMat = new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: isSelected ? 0.9 : 0.55,
          depthTest: false,
        });
        const sA = new THREE.Mesh(stopGeo, stopMat);
        const sB = new THREE.Mesh(stopGeo.clone(), stopMat);
        sA.position.copy(pMin);
        sB.position.copy(pMax);
        sA.renderOrder = 20;
        sB.renderOrder = 20;
        staticGroup.add(sA, sB);

        const carriageGeo = new THREE.OctahedronGeometry(pinScale * 0.14);
        const carriageMat = new THREE.MeshBasicMaterial({ color: '#FFFFFF', depthTest: false });
        const carriage = new THREE.Mesh(carriageGeo, carriageMat);
        carriage.renderOrder = 22;
        staticGroup.add(carriage);
        helperRefs.carriage = carriage;
      } else if (c.type === 'BALL') {
        const r = pinScale * 0.68;
        const ringGeo = new THREE.TorusGeometry(r, r * 0.04, 8, 36);
        const ringMat = new THREE.MeshBasicMaterial({
          color: accentHex,
          transparent: true,
          opacity: isSelected ? 0.85 : 0.36,
          depthTest: false,
        });
        const r1 = new THREE.Mesh(ringGeo, ringMat);
        const r2 = new THREE.Mesh(ringGeo.clone(), ringMat);
        r2.rotation.y = Math.PI / 2;
        const r3 = new THREE.Mesh(ringGeo.clone(), ringMat);
        r3.rotation.x = Math.PI / 2;
        r1.renderOrder = 19;
        r2.renderOrder = 19;
        r3.renderOrder = 19;
        staticGroup.add(r1, r2, r3);
      } else {
        // FIXED rigid bracket diamond
        const diaGeo = new THREE.OctahedronGeometry(pinScale * 0.18);
        const diaMat = new THREE.MeshBasicMaterial({
          color: isSelected ? '#F59E0B' : '#64748B',
          wireframe: true,
          depthTest: false,
        });
        const dia = new THREE.Mesh(diaGeo, diaMat);
        dia.renderOrder = 18;
        staticGroup.add(dia);
      }

      staticGroup.visible = this.state.showRigHelpers;
      this.constraintHelpers.set(c.id, helperRefs);
    }
  }

  private applyViewportMode(): void {
    const mode = this.state.viewportMode;
    this.segmentMeshes.forEach((mesh, segId) => {
      const isSelected = segId === this.state.selectedSegmentId;
      let mat: THREE.Material | THREE.Material[];
      if (mode === 'SEGMENTED') {
        mat = this.segmentedMats.get(segId)!;
      } else if (mode === 'WIREFRAME') {
        mat = this.wireframeMats.get(segId)!;
      } else if (mode === 'XRAY') {
        mat = this.xrayMats.get(segId)!;
      } else {
        mat = mesh.userData.originalMaterial as THREE.Material | THREE.Material[];
      }
      mesh.material = mat;

      // Subtle selection emissive highlight on Standard materials
      const mats = Array.isArray(mat) ? mat : [mat];
      mats.forEach((m) => {
        const std = m as THREE.MeshStandardMaterial;
        if (std.emissive) {
          if (isSelected) {
            std.emissive.set('#38BDF8');
            std.emissiveIntensity = mode === 'XRAY' ? 0.5 : 0.18;
          } else {
            std.emissive.set('#000000');
            std.emissiveIntensity = 0;
          }
        }
      });

      const wire = this.wireOverlays.get(segId);
      if (wire) {
        wire.visible = this.state.showWireOverlay && mesh.visible && mode !== 'WIREFRAME';
      }
    });
  }

  private applyTransforms(): void {
    const pinScale = THREE.MathUtils.clamp(this.sceneRadius * 0.14, 0.18, 0.55);
    const arcR = pinScale * 1.15;

    // Reset root/fixed pivots with exploded offset
    this.pivotObjects.forEach((pivot, segId) => {
      const rest = this.restPositions.get(segId);
      const dir = this.explodeDirs.get(segId);
      if (rest && dir) {
        pivot.position.set(
          rest.x + dir.x * this.explodeCurrent * this.sceneRadius * 0.55,
          rest.y + dir.y * this.explodeCurrent * this.sceneRadius * 0.55,
          rest.z + dir.z * this.explodeCurrent * this.sceneRadius * 0.55
        );
      }
      pivot.quaternion.identity();
    });

    for (const c of this.state.constraints) {
      const pivot = this.pivotObjects.get(c.segmentId);
      const rest = this.restPositions.get(c.segmentId);
      const dir = this.explodeDirs.get(c.segmentId);
      if (!pivot || !rest) continue;

      const v = clampConstraintValue(c, c.value);
      const explodeOffset = this.explodeCurrent * this.sceneRadius * 0.55;
      const ex = dir ? dir.x * explodeOffset : 0;
      const ey = dir ? dir.y * explodeOffset : 0;
      const ez = dir ? dir.z * explodeOffset : 0;

      if (c.type === 'SLIDER') {
        pivot.position.set(
          rest.x + ex + (c.axis === 'X' ? v : 0),
          rest.y + ey + (c.axis === 'Y' ? v : 0),
          rest.z + ez + (c.axis === 'Z' ? v : 0)
        );
      } else if (c.type === 'HINGE') {
        const ax =
          c.axis === 'X'
            ? this.scratchAxisX
            : c.axis === 'Y'
            ? this.scratchAxisY
            : this.scratchAxisZ;
        pivot.quaternion.setFromAxisAngle(ax, THREE.MathUtils.degToRad(v));
      } else if (c.type === 'BALL') {
        const rad = THREE.MathUtils.degToRad(v);
        const rad2 = THREE.MathUtils.degToRad(c.valueSecondary ?? 0);
        this.scratchQuatA.setFromAxisAngle(this.scratchAxisX, rad);
        this.scratchQuatB.setFromAxisAngle(this.scratchAxisZ, rad2 || rad * 0.35);
        pivot.quaternion.copy(this.scratchQuatA).multiply(this.scratchQuatB);
      }

      // Sync visual needle / carriage helper
      const h = this.constraintHelpers.get(c.id);
      if (h?.needle && c.type === 'HINGE') {
        const tip = makeRadialVector(c.axis, v, arcR * 1.06);
        const pos = (h.needle as THREE.Line).geometry.attributes.position as THREE.BufferAttribute;
        pos.setXYZ(1, tip.x, tip.y, tip.z);
        pos.needsUpdate = true;
      }
      if (h?.carriage && c.type === 'SLIDER') {
        h.carriage.position.set(
          c.axis === 'X' ? v : 0,
          c.axis === 'Y' ? v : 0,
          c.axis === 'Z' ? v : 0
        );
      }
    }
  }

  private syncGizmoAttachment(): void {
    const active = this.state.pivotGizmoActive && this.state.selectedConstraintId;
    if (!active) {
      this.transformControls.detach();
      return;
    }
    const c = this.state.constraints.find((x) => x.id === this.state.selectedConstraintId);
    if (!c) {
      this.transformControls.detach();
      return;
    }
    const pivot = this.pivotObjects.get(c.segmentId);
    if (!pivot) {
      this.transformControls.detach();
      return;
    }
    this.rigRoot.updateMatrixWorld(true);
    pivot.getWorldPosition(this.scratchVec);
    this.gizmoAnchor.position.copy(this.scratchVec);
    this.transformControls.attach(this.gizmoAnchor);
  }

  private previewGizmoPivot(): void {
    const c = this.state.constraints.find((x) => x.id === this.state.selectedConstraintId);
    if (!c) return;
    const h = this.constraintHelpers.get(c.id);
    if (h) {
      const parentObj = h.staticGroup.parent;
      if (parentObj) {
        parentObj.updateMatrixWorld(true);
        const local = parentObj.worldToLocal(this.gizmoAnchor.position.clone());
        h.staticGroup.position.copy(local);
      }
    }
  }

  private commitGizmoPivot(): void {
    const c = this.state.constraints.find((x) => x.id === this.state.selectedConstraintId);
    if (!c) return;
    // Only valid cleanly at rest pose offset relative to rigRoot
    this.rigRoot.updateMatrixWorld(true);
    const wp = this.rigRoot.worldToLocal(this.gizmoAnchor.position.clone());
    this.updateConstraint(c.id, {
      pivot: {
        x: Number(wp.x.toFixed(3)),
        y: Number(wp.y.toFixed(3)),
        z: Number(wp.z.toFixed(3)),
      },
    });
  }

  private frameCamera(preset: CameraPreset): void {
    this.scratchBox.setFromObject(this.rigRoot);
    if (this.scratchBox.isEmpty()) {
      this.scratchCenter.set(0, 1.2, 0);
      this.scratchSize.set(2.5, 2.5, 2.5);
    } else {
      this.scratchBox.getCenter(this.scratchCenter);
      this.scratchBox.getSize(this.scratchSize);
    }
    const maxDim = Math.max(1.2, this.scratchSize.x, this.scratchSize.y, this.scratchSize.z);
    const dist = maxDim * 2.15;

    this.camGoalTarget = this.scratchCenter.clone();
    if (preset === 'FRONT') {
      this.camGoalPos = this.scratchCenter.clone().add(new THREE.Vector3(0, maxDim * 0.08, dist));
    } else if (preset === 'SIDE') {
      this.camGoalPos = this.scratchCenter.clone().add(new THREE.Vector3(dist, maxDim * 0.08, 0));
    } else if (preset === 'TOP') {
      this.camGoalPos = this.scratchCenter.clone().add(new THREE.Vector3(0.01, dist * 1.15, 0.01));
    } else {
      this.camGoalPos = this.scratchCenter
        .clone()
        .add(new THREE.Vector3(dist * 0.78, dist * 0.48, dist * 0.85));
    }
    this.ensureLoop();
  }

  // ---------- Public Studio API ----------

  public loadPreset(presetId: StudioPresetId): void {
    this.state.errorText = null;
    if (presetId === 'BULL_GLTF' || presetId === 'VIRADHA_GLB') {
      const meta = PRESET_MODEL_URLS[presetId]!;
      this.state.isLoading = true;
      this.state.activePreset = presetId;
      this.state.statusText = `Loading ${meta.label}...`;
      this.emit(true);

      this.gltfLoader.load(
        meta.url,
        (gltf) => {
          if (this.disposed) return;
          this.lastSourceRef = { source: meta.url, name: meta.label };
          this.installLoadedObject(gltf.scene, meta.label, presetId, 'AUTO');
        },
        undefined,
        () => {
          if (this.disposed) return;
          this.state.isLoading = false;
          this.state.errorText = `Could not load ${meta.url}. Check that the asset exists under /public/models/.`;
          this.state.statusText = 'Load failed';
          this.emit(true);
        }
      );
      return;
    }

    const bundle = buildProceduralPreset(presetId);
    this.lastSourceRef = null;
    this.disposeSourceObject();
    this.sourceObject = bundle.root;
    this.state.activePreset = presetId;
    this.state.modelName = bundle.name;
    this.state.segmentationMethod = 'AUTO';
    this.state.isLoading = false;
    this.state.currentTime = 0;

    const rig = autoSegmentAndRigObject(bundle.root, 'MESH_PARTS', this.state.spatialSliceCount);
    this.state.segments = rig.segments;
    this.state.constraints = rig.constraints;
    this.state.clips = [bundle.defaultClip];
    this.state.activeClipId = bundle.defaultClip.id;
    this.state.selectedConstraintId =
      rig.constraints.find((c) => c.type !== 'FIXED')?.id ?? rig.constraints[0]?.id ?? null;
    this.state.selectedSegmentId =
      rig.constraints.find((c) => c.id === this.state.selectedConstraintId)?.segmentId ??
      rig.rootSegmentId;
    this.state.playing = true;
    this.state.statusText = `Rigged ${rig.segments.length} parts, ${rig.constraints.length} joints`;

    this.rebuildRigHierarchy(rig.parts, rig.segments, rig.constraints);
    this.evaluateAllConstraintsAtTime(0, 0);
    this.frameCamera('PERSP');
    this.emit(true);
  }

  public loadGlbFile(file: File): void {
    this.state.isLoading = true;
    this.state.errorText = null;
    this.state.statusText = `Reading ${file.name}...`;
    this.emit(true);

    const reader = new FileReader();
    reader.onload = () => {
      if (this.disposed) return;
      const buffer = reader.result as ArrayBuffer;
      this.loadGlbArrayBuffer(buffer, file.name.replace(/\.(glb|gltf)$/i, ''));
    };
    reader.onerror = () => {
      this.state.isLoading = false;
      this.state.errorText = `Failed to read ${file.name}.`;
      this.emit(true);
    };
    reader.readAsArrayBuffer(file);
  }

  public loadGlbArrayBuffer(buffer: ArrayBuffer, label: string): void {
    const copy = buffer.slice(0);
    this.gltfLoader.parse(
      buffer,
      '',
      (gltf) => {
        if (this.disposed) return;
        this.lastSourceRef = { source: copy, name: label };
        this.installLoadedObject(gltf.scene, label, 'UPLOADED', this.state.segmentationMethod);
      },
      () => {
        if (this.disposed) return;
        this.state.isLoading = false;
        this.state.errorText = `Could not parse "${label}". Ensure it is a valid binary .glb or self-contained .gltf file.`;
        this.state.statusText = 'Parse error';
        this.emit(true);
      }
    );
  }

  private installLoadedObject(
    loadedRoot: THREE.Group,
    label: string,
    presetKey: StudioPresetId | 'UPLOADED',
    method: SegmentationMethod
  ): void {
    this.normalizeImportedObject(loadedRoot);
    this.disposeSourceObject();
    this.sourceObject = loadedRoot;
    this.state.modelName = label;
    this.state.activePreset = presetKey;
    this.state.isLoading = false;
    this.state.errorText = null;
    this.runSegmentation(method, this.state.spatialSliceCount);
    this.frameCamera('PERSP');
  }

  public runSegmentation(method: SegmentationMethod, sliceCount?: number): void {
    if (!this.sourceObject) return;
    if (sliceCount !== undefined) {
      this.state.spatialSliceCount = Math.max(2, Math.min(12, Math.round(sliceCount)));
    }
    this.state.segmentationMethod = method;

    const rig = autoSegmentAndRigObject(this.sourceObject, method, this.state.spatialSliceCount);
    if (rig.segments.length === 0) {
      this.state.errorText = 'No valid triangle meshes found in the model.';
      this.emit(true);
      return;
    }

    this.state.segments = rig.segments;
    this.state.constraints = rig.constraints;
    const autoClip = buildAutoDemoClip(rig.constraints);
    this.state.clips = [autoClip];
    this.state.activeClipId = autoClip.id;
    this.state.currentTime = 0;
    this.state.playing = autoClip.tracks.length > 0;
    this.state.selectedConstraintId =
      rig.constraints.find((c) => c.type !== 'FIXED')?.id ?? rig.constraints[0]?.id ?? null;
    this.state.selectedSegmentId =
      rig.constraints.find((c) => c.id === this.state.selectedConstraintId)?.segmentId ??
      rig.rootSegmentId;
    this.state.statusText = `Auto-rigged ${rig.segments.length} segments (${method})`;

    this.rebuildRigHierarchy(rig.parts, rig.segments, rig.constraints);
    this.evaluateAllConstraintsAtTime(0, 0);
    this.ensureLoop();
    this.emit(true);
  }

  public selectSegment(segmentId: string | null): void {
    this.state.selectedSegmentId = segmentId;
    if (segmentId) {
      const c = this.state.constraints.find((x) => x.segmentId === segmentId);
      this.state.selectedConstraintId = c ? c.id : null;
    } else {
      this.state.selectedConstraintId = null;
    }
    this.applyViewportMode();
    this.rebuildConstraintHelpers(this.state.constraints, this.state.segments);
    this.syncGizmoAttachment();
    this.renderSingleFrame();
    this.emit(true);
  }

  public selectConstraint(constraintId: string | null): void {
    this.state.selectedConstraintId = constraintId;
    if (constraintId) {
      const c = this.state.constraints.find((x) => x.id === constraintId);
      if (c) this.state.selectedSegmentId = c.segmentId;
    }
    this.applyViewportMode();
    this.rebuildConstraintHelpers(this.state.constraints, this.state.segments);
    this.syncGizmoAttachment();
    this.renderSingleFrame();
    this.emit(true);
  }

  public updateConstraint(
    constraintId: string,
    patch: Partial<
      Pick<
        MechanicalConstraint,
        | 'type'
        | 'axis'
        | 'minLimit'
        | 'maxLimit'
        | 'pivot'
        | 'motorEnabled'
        | 'motorSpeed'
        | 'motorAmplitude'
      >
    >
  ): void {
    const c = this.state.constraints.find((x) => x.id === constraintId);
    if (!c) return;

    const oldType = c.type;
    Object.assign(c, patch);
    if (patch.type && patch.type !== oldType) {
      if (patch.type === 'SLIDER') {
        c.minLimit = -0.45;
        c.maxLimit = 0.45;
        c.value = 0;
        c.motorAmplitude = 0.35;
      } else if (patch.type === 'FIXED') {
        c.minLimit = 0;
        c.maxLimit = 0;
        c.value = 0;
        c.motorEnabled = false;
      } else {
        c.minLimit = -90;
        c.maxLimit = 90;
        c.value = clampConstraintValue(c, c.value);
        c.motorAmplitude = 45;
      }
    }
    if (c.minLimit > c.maxLimit) {
      const tmp = c.minLimit;
      c.minLimit = c.maxLimit;
      c.maxLimit = tmp;
    }
    c.value = clampConstraintValue(c, c.value);

    // If pivot moved, sync matching segment pivot & rebuild local offsets cleanly
    if (patch.pivot) {
      const seg = this.state.segments.find((s) => s.id === c.segmentId);
      if (seg) seg.pivot = { ...patch.pivot };
      const rebuiltParts = Array.from(this.partsById.values());
      this.rebuildRigHierarchy(rebuiltParts, this.state.segments, this.state.constraints, true);
    } else {
      this.rebuildConstraintHelpers(this.state.constraints, this.state.segments);
      this.applyTransforms();
    }

    if (patch.motorEnabled) this.ensureLoop();
    this.renderSingleFrame();
    this.emit(true);
  }

  public reparentSegment(segmentId: string, newParentId: string | null): void {
    const seg = this.state.segments.find((s) => s.id === segmentId);
    if (!seg || segmentId === newParentId) return;

    // Guard against cycles
    let walk = newParentId;
    while (walk) {
      if (walk === segmentId) return;
      const p = this.state.segments.find((s) => s.id === walk);
      walk = p?.parentId ?? null;
    }

    seg.parentId = newParentId;
    const existing = this.state.constraints.find((c) => c.segmentId === segmentId);
    if (!newParentId) {
      this.state.constraints = this.state.constraints.filter((c) => c.segmentId !== segmentId);
    } else if (existing) {
      existing.parentSegmentId = newParentId;
    } else {
      this.state.constraints.push({
        id: `jnt_${segmentId}`,
        name: `${seg.name} Joint`,
        segmentId,
        parentSegmentId: newParentId,
        type: 'HINGE',
        axis: 'Z',
        pivot: { ...seg.pivot },
        minLimit: -90,
        maxLimit: 90,
        value: 0,
        motorEnabled: false,
        motorSpeed: 1.2,
        motorAmplitude: 40,
        stiffness: 12,
        damping: 0.82,
      });
    }

    const rebuiltParts = Array.from(this.partsById.values());
    this.rebuildRigHierarchy(rebuiltParts, this.state.segments, this.state.constraints, true);
    this.emit(true);
  }

  public toggleSegmentVisibility(segmentId: string): void {
    const seg = this.state.segments.find((s) => s.id === segmentId);
    if (!seg) return;
    seg.visible = !seg.visible;
    const mesh = this.segmentMeshes.get(segmentId);
    if (mesh) mesh.visible = seg.visible;
    const wire = this.wireOverlays.get(segmentId);
    if (wire) {
      wire.visible = this.state.showWireOverlay && seg.visible && this.state.viewportMode !== 'WIREFRAME';
    }
    this.renderSingleFrame();
    this.emit(true);
  }

  public setConstraintValue(constraintId: string, value: number): void {
    const c = this.state.constraints.find((x) => x.id === constraintId);
    if (!c) return;
    this.state.playing = false;
    c.value = Number(clampConstraintValue(c, value).toFixed(3));
    this.applyTransforms();
    this.renderSingleFrame();
    this.emit(true);
  }

  public setCameraPreset(preset: CameraPreset): void {
    this.frameCamera(preset);
  }

  public setViewportMode(mode: ViewportMode): void {
    this.state.viewportMode = mode;
    this.applyViewportMode();
    this.renderSingleFrame();
    this.emit(true);
  }

  public setExplodeAmount(val: number): void {
    const clamped = Math.max(0, Math.min(1, val));
    this.state.explodeAmount = clamped;
    this.explodeTarget = clamped;
    this.ensureLoop();
    this.emit(true);
  }

  public setToggle(
    key:
      | 'showRigHelpers'
      | 'showLimitArcs'
      | 'showGrid'
      | 'showAxes'
      | 'showWireOverlay'
      | 'pivotGizmoActive',
    value: boolean
  ): void {
    this.state[key] = value;
    if (key === 'showGrid') {
      this.gridMinor.visible = value;
      this.gridMajor.visible = value;
    } else if (key === 'showAxes') {
      this.axesHelper.visible = value;
    } else if (key === 'showRigHelpers' || key === 'showLimitArcs') {
      this.rebuildConstraintHelpers(this.state.constraints, this.state.segments);
    } else if (key === 'showWireOverlay') {
      this.applyViewportMode();
    } else if (key === 'pivotGizmoActive') {
      this.syncGizmoAttachment();
    }
    this.renderSingleFrame();
    this.emit(true);
  }

  public play(): void {
    if (!this.getActiveClip() && !this.state.constraints.some((c) => c.motorEnabled)) {
      this.generateAutoDemoClip();
      return;
    }
    this.state.playing = true;
    this.ensureLoop();
    this.emit(true);
  }

  public pause(): void {
    this.state.playing = false;
    this.emit(true);
  }

  public stop(): void {
    this.state.playing = false;
    this.state.currentTime = 0;
    this.evaluateAllConstraintsAtTime(0, 0);
    this.renderSingleFrame();
    this.emit(true);
  }

  public seek(timeSec: number): void {
    const clip = this.getActiveClip();
    const maxT = clip ? clip.duration : 4;
    const t = Math.max(0, Math.min(maxT, timeSec));
    this.state.currentTime = t;
    this.evaluateAllConstraintsAtTime(t, 0);
    this.renderSingleFrame();
    this.emit(true);
  }

  public setPlaybackRate(rate: number): void {
    this.state.playbackRate = Math.max(0.25, Math.min(2.0, rate));
    this.emit(true);
  }

  public setLoop(loop: boolean): void {
    this.state.loop = loop;
    this.emit(true);
  }

  public selectClip(clipId: string): void {
    if (!this.state.clips.some((cl) => cl.id === clipId)) return;
    this.state.activeClipId = clipId;
    this.state.currentTime = 0;
    this.state.selectedKeyframeId = null;
    this.evaluateAllConstraintsAtTime(0, 0);
    this.renderSingleFrame();
    this.emit(true);
  }

  public createNewClip(name: string, duration = 4.0): void {
    const clip: AnimationClipData = {
      id: `clip_${Date.now()}`,
      name: name.trim() || `Take ${this.state.clips.length + 1}`,
      duration: Math.max(0.5, Math.min(30, duration)),
      fps: 30,
      loop: true,
      tracks: [],
    };
    this.state.clips.push(clip);
    this.state.activeClipId = clip.id;
    this.state.currentTime = 0;
    this.state.playing = false;
    this.emit(true);
  }

  public generateAutoDemoClip(): void {
    const clip = buildAutoDemoClip(this.state.constraints);
    this.state.clips.push(clip);
    this.state.activeClipId = clip.id;
    this.state.currentTime = 0;
    this.state.playing = true;
    this.state.statusText = 'Generated procedural animation cycle';
    this.ensureLoop();
    this.emit(true);
  }

  public updateClipDuration(duration: number): void {
    const clip = this.getActiveClip();
    if (!clip) return;
    clip.duration = Math.max(0.5, Math.min(30, duration));
    if (this.state.currentTime > clip.duration) this.state.currentTime = clip.duration;
    this.emit(true);
  }

  public selectKeyframe(kfId: string | null): void {
    this.state.selectedKeyframeId = kfId;
    this.emit(true);
  }

  public addOrUpdateKeyframe(
    constraintId?: string,
    interpolation: KeyframeInterpolation = 'EASE_IN_OUT'
  ): void {
    const cid = constraintId ?? this.state.selectedConstraintId;
    if (!cid) return;
    const c = this.state.constraints.find((x) => x.id === cid);
    if (!c || c.type === 'FIXED') return;

    let clipIdx = this.state.clips.findIndex((cl) => cl.id === this.state.activeClipId);
    if (clipIdx < 0) {
      this.createNewClip('Keyed Take', 4.0);
      clipIdx = this.state.clips.length - 1;
    }
    const updated = upsertKeyframe(
      this.state.clips[clipIdx],
      c.id,
      this.state.currentTime,
      c.value,
      interpolation
    );
    this.state.clips[clipIdx] = updated;
    const tr = updated.tracks.find((t) => t.constraintId === c.id);
    const added = tr?.keyframes.find((k) => Math.abs(k.time - this.state.currentTime) < 0.04);
    this.state.selectedKeyframeId = added?.id ?? null;
    this.state.statusText = `Keyed ${c.name} at ${this.state.currentTime.toFixed(2)}s`;
    this.emit(true);
  }

  public moveKeyframe(constraintId: string, kfId: string, newTime: number): void {
    const clip = this.getActiveClip();
    if (!clip) return;
    const tr = clip.tracks.find((t) => t.constraintId === constraintId);
    if (!tr) return;
    const kf = tr.keyframes.find((k) => k.id === kfId);
    if (!kf) return;
    kf.time = Number(Math.max(0, Math.min(clip.duration, newTime)).toFixed(3));
    tr.keyframes.sort((a, b) => a.time - b.time);
    this.evaluateAllConstraintsAtTime(this.state.currentTime, 0);
    this.renderSingleFrame();
    this.emit(false);
  }

  public updateKeyframeInterpolation(
    constraintId: string,
    kfId: string,
    interp: KeyframeInterpolation
  ): void {
    const clip = this.getActiveClip();
    if (!clip) return;
    const tr = clip.tracks.find((t) => t.constraintId === constraintId);
    const kf = tr?.keyframes.find((k) => k.id === kfId);
    if (!kf) return;
    kf.interpolation = interp;
    this.evaluateAllConstraintsAtTime(this.state.currentTime, 0);
    this.renderSingleFrame();
    this.emit(true);
  }

  public deleteKeyframe(constraintId: string, kfId: string): void {
    const clip = this.getActiveClip();
    if (!clip) return;
    const tr = clip.tracks.find((t) => t.constraintId === constraintId);
    if (!tr) return;
    tr.keyframes = tr.keyframes.filter((k) => k.id !== kfId);
    if (this.state.selectedKeyframeId === kfId) this.state.selectedKeyframeId = null;
    this.evaluateAllConstraintsAtTime(this.state.currentTime, 0);
    this.renderSingleFrame();
    this.emit(true);
  }

  public exportAnimatedGlb(): void {
    // Temporarily hide technical helpers & wire overlays so exported GLB is clean
    const prevHelpers = this.state.showRigHelpers;
    const prevWire = this.state.showWireOverlay;
    this.constraintHelpers.forEach((h) => (h.staticGroup.visible = false));
    this.wireOverlays.forEach((w) => (w.visible = false));

    // Reset explode offset cleanly during bake
    const savedExplode = this.explodeCurrent;
    this.explodeCurrent = 0;
    this.applyTransforms();

    // Ensure original PBR materials are active for export
    this.segmentMeshes.forEach((m) => {
      m.material = m.userData.originalMaterial as THREE.Material | THREE.Material[];
    });

    const animations: THREE.AnimationClip[] = this.state.clips.map((cl) =>
      bakeClipToThreeAnimationClip(cl, this.state.constraints, this.pivotObjects, this.restPositions)
    );

    const exporter = new GLTFExporter();
    exporter.parse(
      this.rigRoot,
      (result) => {
        if (result instanceof ArrayBuffer) {
          const blob = new Blob([result], { type: 'model/gltf-binary' });
          downloadBlob(blob, `${sanitizeFilename(this.state.modelName)}_rigged.glb`);
          this.state.statusText = 'Exported animated GLB';
        }
        // Restore studio state
        this.explodeCurrent = savedExplode;
        this.constraintHelpers.forEach((h) => (h.staticGroup.visible = prevHelpers));
        this.applyViewportMode();
        this.applyTransforms();
        this.renderSingleFrame();
        this.emit(true);
      },
      () => {
        this.explodeCurrent = savedExplode;
        this.constraintHelpers.forEach((h) => (h.staticGroup.visible = prevHelpers));
        this.applyViewportMode();
        this.applyTransforms();
        this.state.showWireOverlay = prevWire;
        this.state.errorText = 'GLB export failed. Try switching to Solid view before exporting.';
        this.emit(true);
      },
      { binary: true, animations }
    );
  }

  public exportRigJson(): void {
    const manifest: RigExportManifest = {
      format: 'KineticRigStudio/v1',
      exportedAt: new Date().toISOString(),
      modelName: this.state.modelName,
      segments: this.state.segments,
      constraints: this.state.constraints,
      clips: this.state.clips,
    };
    const blob = new Blob([JSON.stringify(manifest, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${sanitizeFilename(this.state.modelName)}_rig.json`);
    this.state.statusText = 'Exported rig JSON manifest';
    this.emit(true);
  }

  public getActiveGameSource(): { source: string | ArrayBuffer; name: string } | null {
    return this.lastSourceRef;
  }

  public dispose(): void {
    this.disposed = true;
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    this.renderer.domElement.removeEventListener('pointerdown', this.handlePointerDown);
    this.renderer.domElement.removeEventListener('pointerup', this.handlePointerUp);
    this.transformControls.dispose();
    this.controls.dispose();
    this.clearRigResources();
    this.disposeSourceObject();
    this.groundPlane.geometry.dispose();
    (this.groundPlane.material as THREE.Material).dispose();
    this.envRT.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }
}
