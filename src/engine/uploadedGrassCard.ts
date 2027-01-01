import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { attachDynamicWindShader } from './proceduralTreesPbr';

/**
 * Authoritative loader & shared GPU asset bank for the user's real uploaded
 * 3D grass bundle (`grass/scene-1.gltf` + `grass/scene.bin` + 4 PBR maps),
 * copied into `/public/models/grass_reeds/`.
 *
 * Sub-meshes inside `scene.gltf`:
 *   1. `Grass_Reeds_LOD0_GrassBase_0` — dense wildflower/grass meadow carpet
 *      (`GrassBase_baseColor.png` + `GrassBase_normal.png`).
 *   2. `Grass_Reeds_LOD0_Grass_Reeds_0` — taller swaying grass reed stalks
 *      (`Grass_Reeds_baseColor.png` + `Grass_Reeds_normal.png`).
 *
 * Both sub-geometries have their exact Sketchfab node transform baked directly
 * into vertex space (+Y strictly UP, centered at X=0/Z=0, roots flush at Y=0)
 * and scaled cleanly so `GrassBase` spans ~10.0 m across (height ~1.08 m) and
 * `Grass_Reeds` rises proportionally (~1.62 m tall) right in the center.
 */

const REAL_GRASS_GLTF_URL = '/models/grass_reeds/scene.gltf';
const TARGET_BASE_SPAN_METERS = 10.0;

export interface RealGrassReedsBundle {
  baseGeo: THREE.BufferGeometry;
  baseMat: THREE.MeshStandardMaterial;
  reedsGeo: THREE.BufferGeometry;
  reedsMat: THREE.MeshStandardMaterial;
  baseHeight: number;
  reedsHeight: number;
}

let _bundlePromise: Promise<RealGrassReedsBundle> | null = null;
let _resolvedBundle: RealGrassReedsBundle | null = null;
let _fallbackPlaceholderGeo: THREE.BufferGeometry | null = null;
let _fallbackHiddenMat: THREE.MeshStandardMaterial | null = null;

// Single-mesh upgrade queue (used by banyanAndPrimates & any individual Group placements)
let _sharedFallbackTex: THREE.Texture | null = null;
let _sharedFallbackMat: THREE.MeshStandardMaterial | null = null;
let _sharedCardGeo: THREE.BufferGeometry | null = null;

function getTinyPlaceholderGeo(): THREE.BufferGeometry {
  if (!_fallbackPlaceholderGeo) {
    _fallbackPlaceholderGeo = new THREE.PlaneGeometry(0.01, 0.01);
  }
  return _fallbackPlaceholderGeo;
}

function getHiddenPlaceholderMat(): THREE.MeshStandardMaterial {
  if (!_fallbackHiddenMat) {
    _fallbackHiddenMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      visible: false,
    });
  }
  return _fallbackHiddenMat;
}

function configureGrassPbrMaterial(
  srcMat: THREE.Material,
  maxAnisotropy: number,
  heightSpan: number,
  isReeds: boolean
): THREE.MeshStandardMaterial {
  const std = srcMat instanceof THREE.MeshStandardMaterial ? srcMat.clone() : new THREE.MeshStandardMaterial();
  const aniso = Math.min(8, Math.max(1, maxAnisotropy));

  if (std.map) {
    std.map.colorSpace = THREE.SRGBColorSpace;
    std.map.anisotropy = aniso;
    std.map.minFilter = THREE.LinearMipmapLinearFilter;
    std.map.magFilter = THREE.LinearFilter;
    std.map.needsUpdate = true;
  }
  if (std.normalMap) {
    std.normalMap.anisotropy = aniso;
    std.normalMap.needsUpdate = true;
  }

  std.color.setHex(0xffffff);
  std.transparent = false;
  std.depthWrite = true;
  std.alphaTest = isReeds ? 0.34 : 0.38;
  std.side = THREE.DoubleSide;
  std.roughness = isReeds ? 0.84 : 0.88;
  std.metalness = 0.0;
  std.envMapIntensity = 0.28;
  std.normalScale.set(0.75, 0.75);

  return attachDynamicWindShader(std, {
    mode: 'GRASS',
    baseY: 0,
    heightSpan: Math.max(0.6, heightSpan),
    swayAmp: isReeds ? 0.34 : 0.20,
    flutterAmp: isReeds ? 0.085 : 0.048,
    speed: isReeds ? 2.15 : 2.35,
  });
}

function bakeScaledCenteredGeo(
  mesh: THREE.Mesh,
  offset: THREE.Vector3,
  scaleFactor: number
): THREE.BufferGeometry {
  const geo = mesh.geometry.clone();
  geo.applyMatrix4(mesh.matrixWorld);
  geo.translate(-offset.x, -offset.y, -offset.z);
  geo.scale(scaleFactor, scaleFactor, scaleFactor);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

/**
 * Loads and caches the user's real `/models/grass_reeds/scene.gltf` bundle once.
 */
export function loadRealGrassReedsGltf(maxAnisotropy = 4): Promise<RealGrassReedsBundle> {
  if (_bundlePromise) return _bundlePromise;

  _bundlePromise = new Promise<RealGrassReedsBundle>((resolve, reject) => {
    const loader = new GLTFLoader();
    loader.load(
      REAL_GRASS_GLTF_URL,
      (gltf) => {
        const root = gltf.scene;
        root.updateMatrixWorld(true);

        let baseMesh: THREE.Mesh | null = null;
        let reedsMesh: THREE.Mesh | null = null;

        root.traverse((obj) => {
          if (!(obj instanceof THREE.Mesh)) return;
          const n = obj.name || '';
          const mName =
            obj.material instanceof THREE.Material ? obj.material.name || '' : '';
          if (/reeds_0|grass_reeds$/i.test(n) && !/base/i.test(n) && !/base/i.test(mName)) {
            reedsMesh = obj;
          } else if (/grassbase/i.test(n) || /grassbase/i.test(mName)) {
            baseMesh = obj;
          } else if (!baseMesh) {
            baseMesh = obj;
          } else if (!reedsMesh) {
            reedsMesh = obj;
          }
        });

        if (!baseMesh && !reedsMesh) {
          reject(new Error('No grass meshes found inside /models/grass_reeds/scene.gltf'));
          return;
        }

        const primaryBase: THREE.Mesh = baseMesh ?? reedsMesh!;
        const primaryReeds: THREE.Mesh = reedsMesh ?? primaryBase;

        // Measure combined world bounding box after baking full Sketchfab transform hierarchy
        const tmpBaseBox = new THREE.Box3().setFromObject(primaryBase);
        const tmpReedsBox = new THREE.Box3().setFromObject(primaryReeds);
        const combinedBox = tmpBaseBox.clone().union(tmpReedsBox);

        const size = new THREE.Vector3();
        const center = new THREE.Vector3();
        combinedBox.getSize(size);
        combinedBox.getCenter(center);

        const horizontalSpan = Math.max(size.x, size.z, 0.001);
        const scaleFactor = TARGET_BASE_SPAN_METERS / horizontalSpan;
        const offset = new THREE.Vector3(center.x, combinedBox.min.y, center.z);

        const baseGeo = bakeScaledCenteredGeo(primaryBase, offset, scaleFactor);
        const reedsGeo = bakeScaledCenteredGeo(primaryReeds, offset, scaleFactor);

        const baseH =
          baseGeo.boundingBox ? Math.max(0.5, baseGeo.boundingBox.max.y - baseGeo.boundingBox.min.y) : 1.05;
        const reedsH =
          reedsGeo.boundingBox ? Math.max(0.8, reedsGeo.boundingBox.max.y - reedsGeo.boundingBox.min.y) : 1.65;

        const baseSrcMat = Array.isArray(primaryBase.material)
          ? primaryBase.material[0]
          : primaryBase.material;
        const reedsSrcMat = Array.isArray(primaryReeds.material)
          ? primaryReeds.material[0]
          : primaryReeds.material;

        const baseMat = configureGrassPbrMaterial(baseSrcMat, maxAnisotropy, baseH, false);
        const reedsMat = configureGrassPbrMaterial(reedsSrcMat, maxAnisotropy, reedsH, true);

        const bundle: RealGrassReedsBundle = {
          baseGeo,
          baseMat,
          reedsGeo,
          reedsMat,
          baseHeight: baseH,
          reedsHeight: reedsH,
        };
        _resolvedBundle = bundle;
        resolve(bundle);
      },
      undefined,
      (err) => {
        console.warn('[RealGrass] Failed to load /models/grass_reeds/scene.gltf:', err);
        reject(err);
      }
    );
  });

  return _bundlePromise;
}

export function getLoadedRealGrassBundle(): RealGrassReedsBundle | null {
  return _resolvedBundle;
}

/**
 * Attaches the real `GrassBase` & `Grass_Reeds` geometries + PBR materials
 * onto a pair of pre-positioned `InstancedMesh` layers. Until the async GLTF
 * finishes loading, both layers stay cleanly invisible (zero fake/old grass).
 */
export function attachRealGrassReedsPair(
  baseInst: THREE.InstancedMesh,
  reedsInst: THREE.InstancedMesh,
  maxAnisotropy = 4
): void {
  const apply = (bundle: RealGrassReedsBundle) => {
    baseInst.geometry = bundle.baseGeo;
    baseInst.material = bundle.baseMat;
    baseInst.receiveShadow = true;
    baseInst.castShadow = false;
    baseInst.computeBoundingSphere();
    baseInst.visible = true;

    reedsInst.geometry = bundle.reedsGeo;
    reedsInst.material = bundle.reedsMat;
    reedsInst.receiveShadow = true;
    reedsInst.castShadow = false;
    reedsInst.computeBoundingSphere();
    reedsInst.visible = true;
  };

  if (_resolvedBundle) {
    apply(_resolvedBundle);
    return;
  }

  baseInst.visible = false;
  reedsInst.visible = false;
  void loadRealGrassReedsGltf(maxAnisotropy)
    .then(apply)
    .catch(() => {
      // Keep cleanly hidden if GLTF somehow fails
    });
}

/**
 * Creates a fresh placeholder InstancedMesh ready to be upgraded immediately by
 * `attachRealGrassReedsPair(...)`.
 */
export function createPlaceholderGrassInstancedMesh(count: number): THREE.InstancedMesh {
  const mesh = new THREE.InstancedMesh(getTinyPlaceholderGeo(), getHiddenPlaceholderMat(), count);
  mesh.visible = false;
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  return mesh;
}

/**
 * Creates a single non-instanced real grass Group (base + reeds) used around
 * individual landmarks like colossal Banyan tree boulders.
 */
export function createRealGrassTuftGroup(scale = 1, yaw = 0, maxAnisotropy = 4): THREE.Group {
  const g = new THREE.Group();
  g.rotation.y = yaw;
  const s = scale * 0.24; // ~2.4 m wide lush patch beside boulders
  g.scale.set(s, s * 1.15, s);

  const apply = (bundle: RealGrassReedsBundle) => {
    const baseM = new THREE.Mesh(bundle.baseGeo, bundle.baseMat);
    baseM.receiveShadow = true;
    const reedsM = new THREE.Mesh(bundle.reedsGeo, bundle.reedsMat);
    reedsM.receiveShadow = true;
    g.add(baseM, reedsM);
  };

  if (_resolvedBundle) {
    apply(_resolvedBundle);
  } else {
    void loadRealGrassReedsGltf(maxAnisotropy)
      .then(apply)
      .catch(() => {
        // Keep clean on error
      });
  }
  return g;
}

// ---------------------------------------------------------------------------
// Legacy compatibility exports (kept so any older callers still compile cleanly)
// ---------------------------------------------------------------------------
export function getUploadedGrassGeometry(): THREE.BufferGeometry {
  if (!_sharedCardGeo) {
    _sharedCardGeo = getTinyPlaceholderGeo();
  }
  return _sharedCardGeo;
}

export function getUploadedGrassTexture(maxAnisotropy = 4): THREE.Texture {
  if (!_sharedFallbackTex) {
    const loader = new THREE.TextureLoader();
    const tex = loader.load('/models/grass_reeds/textures/GrassBase_baseColor.png');
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.flipY = false;
    tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    _sharedFallbackTex = tex;
  }
  return _sharedFallbackTex;
}

export function getUploadedGrassMaterial(
  maxAnisotropy = 4,
  _options?: { swayAmp?: number; flutterAmp?: number; speed?: number; variant?: 'default' | 'soft' }
): THREE.MeshStandardMaterial {
  if (_resolvedBundle) return _resolvedBundle.baseMat;
  if (!_sharedFallbackMat) {
    _sharedFallbackMat = getHiddenPlaceholderMat();
    void loadRealGrassReedsGltf(maxAnisotropy);
  }
  return _sharedFallbackMat;
}
