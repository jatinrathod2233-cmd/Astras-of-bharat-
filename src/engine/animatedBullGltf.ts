import * as THREE from 'three';
import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/addons/utils/SkeletonUtils.js';

export type BullAnimState =
  | 'Idle'
  | 'Idle_2'
  | 'Idle_Headlow'
  | 'Eating'
  | 'Walk'
  | 'Gallop'
  | 'Gallop_Jump'
  | 'Jump_toIdle'
  | 'Attack_Headbutt'
  | 'Attack_Kick'
  | 'Idle_HitReact1'
  | 'Idle_HitReact2'
  | 'Death';

export interface BullRigController {
  root: THREE.Group;
  mixer: THREE.AnimationMixer;
  actions: Map<string, THREE.AnimationAction>;
  clipNames: string[];
  setState: (state: BullAnimState, speedScale?: number) => void;
  update: (dt: number) => void;
  dispose: () => void;
}

const BULL_GLTF_URL = '/models/pashu/Bull.gltf';
const TARGET_BULL_HEIGHT = 1.68; // Realistic muscular Indian bull height in meters

let bullGltfCache: GLTF | null = null;
let bullLoadPromise: Promise<GLTF | null> | null = null;

// Exact measured bounding-box grounding metrics computed once after first load
let cachedScale = 0.366;
let cachedOffsetY = 0.02;

function loadBullGltfOnce(): Promise<GLTF | null> {
  if (bullGltfCache) return Promise.resolve(bullGltfCache);
  if (bullLoadPromise) return bullLoadPromise;

  bullLoadPromise = new Promise<GLTF | null>((resolve) => {
    const loader = new GLTFLoader();
    loader.load(
      BULL_GLTF_URL,
      (gltf) => {
        try {
          // Tune materials to natural matte PBR (zero plastic glare!)
          gltf.scene.traverse((obj) => {
            const mesh = obj as THREE.Mesh;
            if (!mesh.isMesh) return;
            mesh.castShadow = true;
            mesh.receiveShadow = true;
            mesh.frustumCulled = false;

            const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
            for (const mat of mats) {
              const std = mat as THREE.MeshStandardMaterial;
              if (!std || !std.isMeshStandardMaterial) continue;
              const n = (std.name || '').toLowerCase();
              std.metalness = 0.0;
              if (n.includes('eye')) {
                std.roughness = 0.22;
                std.envMapIntensity = 0.45;
              } else if (n.includes('horn') || n.includes('hoof') || n.includes('hoov')) {
                std.roughness = 0.58;
                std.envMapIntensity = 0.38;
              } else {
                std.roughness = 0.86;
                std.envMapIntensity = 0.32;
                // Slightly soften ultra-dark coat linear albedo so sculpted muscles read naturally in daylight & shade
                if (n === 'main') {
                  std.color.setRGB(0.085, 0.072, 0.062);
                } else if (n === 'main_light') {
                  std.color.setRGB(0.18, 0.16, 0.13);
                }
              }
              std.needsUpdate = true;
            }
          });

          // Measure exact resting hooves height in model space
          gltf.scene.updateMatrixWorld(true);
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const size = new THREE.Vector3();
          box.getSize(size);
          if (size.y > 0.1) {
            cachedScale = TARGET_BULL_HEIGHT / size.y;
            cachedOffsetY = -box.min.y * cachedScale;
          }
          bullGltfCache = gltf;
          resolve(gltf);
        } catch {
          resolve(null);
        }
      },
      undefined,
      () => {
        resolve(null);
      }
    );
  });

  return bullLoadPromise;
}

/**
 * Instantiates an independent animated Bull.gltf rig inside `parentGroup`
 * with its own skeleton clone, AnimationMixer, and all 13 built-in animation clips.
 */
export function attachAnimatedBullToGroup(
  parentGroup: THREE.Group,
  phaseSeed: number,
  onReady: (controller: BullRigController) => void
): void {
  void loadBullGltfOnce().then((gltf) => {
    if (!gltf) return;

    const clonedScene = SkeletonUtils.clone(gltf.scene) as THREE.Group;
    clonedScene.scale.setScalar(cachedScale);
    clonedScene.position.set(0, cachedOffsetY, 0);
    clonedScene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.isMesh) {
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
      }
    });

    const holder = new THREE.Group();
    holder.name = 'AnimatedBullModel';
    holder.add(clonedScene);
    parentGroup.add(holder);

    const mixer = new THREE.AnimationMixer(clonedScene);
    const actions = new Map<string, THREE.AnimationAction>();
    const clipNames: string[] = [];

    for (const clip of gltf.animations) {
      const action = mixer.clipAction(clip);
      action.clampWhenFinished = clip.name === 'Death';
      action.setLoop(
        clip.name === 'Death' ? THREE.LoopOnce : THREE.LoopRepeat,
        clip.name === 'Death' ? 1 : Infinity
      );
      actions.set(clip.name, action);
      clipNames.push(clip.name);
    }

    let currentState: BullAnimState = 'Idle';
    let currentAction: THREE.AnimationAction | null =
      actions.get('Idle') ?? actions.get(clipNames[0] ?? '') ?? null;
    if (currentAction) {
      currentAction.play();
      // Randomize initial cycle time so bulls never breathe/walk in robotic lockstep
      currentAction.time = phaseSeed * (currentAction.getClip()?.duration ?? 1);
    }

    const baseRate = 0.92 + (phaseSeed % 1) * 0.16;

    const setState = (state: BullAnimState, speedScale = 1.0) => {
      const next = actions.get(state) ?? actions.get('Idle') ?? null;
      if (!next) return;
      if (state === currentState && next === currentAction) {
        next.timeScale = speedScale * baseRate;
        return;
      }
      const prev = currentAction;
      currentState = state;
      currentAction = next;
      next.reset();
      next.setEffectiveTimeScale(speedScale * baseRate);
      next.setEffectiveWeight(1);
      if (prev && prev !== next) {
        next.crossFadeFrom(prev, 0.28, false);
      }
      next.play();
    };

    onReady({
      root: holder,
      mixer,
      actions,
      clipNames,
      setState,
      update: (dt: number) => {
        mixer.update(dt);
      },
      dispose: () => {
        mixer.stopAllAction();
        mixer.uncacheRoot(clonedScene);
        parentGroup.remove(holder);
      },
    });
  });
}

export function preloadAnimatedBullGltf(): void {
  void loadBullGltfOnce();
}
