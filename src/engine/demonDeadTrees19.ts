import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  type CircleCollider,
  DEMON_VOLCANOES,
  groundHeightAt,
} from './worldData';

export interface DemonDeadTreeSpec {
  id: string;
  x: number;
  z: number;
  height: number;
  yaw: number;
  leanX: number;
  leanZ: number;
  seed: number;
}

/**
 * Exactly 19 gnarled dead trees (treeaob.glb) scattered across the volcanic ash
 * grounds of Demon Village (X: 2225..2525, Z: -145..145).
 * EVERY spot is strictly clear of all 3 volcanoes (east flank X >= 2566),
 * all black mountains, Demon Village structures/huts, and the main entrance road.
 */
export const DEMON_DEAD_TREE_SPECS: DemonDeadTreeSpec[] = [
  // Approach flanks near Demon Village West Gate (x: 2225..2380)
  { id: 'DDT_01', x: 2238, z: -48, height: 15.5, yaw: 0.4, leanX: 0.04, leanZ: -0.02, seed: 8101 },
  { id: 'DDT_02', x: 2246, z: 54, height: 17.0, yaw: 2.1, leanX: -0.03, leanZ: 0.04, seed: 8102 },
  { id: 'DDT_03', x: 2282, z: -86, height: 14.0, yaw: 3.7, leanX: 0.05, leanZ: 0.02, seed: 8103 },
  { id: 'DDT_04', x: 2292, z: 88, height: 18.5, yaw: 5.0, leanX: -0.04, leanZ: -0.03, seed: 8104 },
  { id: 'DDT_05', x: 2318, z: -36, height: 13.5, yaw: 1.3, leanX: 0.02, leanZ: 0.04, seed: 8105 },
  { id: 'DDT_06', x: 2328, z: 42, height: 16.0, yaw: 4.2, leanX: -0.05, leanZ: 0.01, seed: 8106 },
  { id: 'DDT_07', x: 2358, z: -104, height: 17.5, yaw: 2.8, leanX: 0.03, leanZ: -0.04, seed: 8107 },
  { id: 'DDT_08', x: 2368, z: 108, height: 15.0, yaw: 0.9, leanX: -0.02, leanZ: 0.05, seed: 8108 },

  // Mid ash plains around outer Demon Village (x: 2385..2455)
  { id: 'DDT_09', x: 2394, z: -56, height: 18.0, yaw: 3.4, leanX: 0.04, leanZ: 0.03, seed: 8109 },
  { id: 'DDT_10', x: 2402, z: 58, height: 14.5, yaw: 5.6, leanX: -0.03, leanZ: -0.04, seed: 8110 },
  { id: 'DDT_11', x: 2418, z: -116, height: 16.5, yaw: 1.8, leanX: 0.02, leanZ: 0.03, seed: 8111 },
  { id: 'DDT_12', x: 2426, z: 118, height: 19.0, yaw: 4.7, leanX: -0.04, leanZ: 0.02, seed: 8112 },
  { id: 'DDT_13', x: 2442, z: -68, height: 13.0, yaw: 2.5, leanX: 0.05, leanZ: -0.02, seed: 8113 },

  // Outer north, south & village-edge flats (strictly west/far from all volcanoes & craters!)
  { id: 'DDT_14', x: 2456, z: 102, height: 16.0, yaw: 0.2, leanX: -0.03, leanZ: 0.03, seed: 8114 },
  { id: 'DDT_15', x: 2468, z: -98, height: 17.5, yaw: 3.9, leanX: 0.04, leanZ: -0.03, seed: 8115 },
  { id: 'DDT_16', x: 2486, z: -136, height: 15.0, yaw: 5.2, leanX: -0.02, leanZ: 0.04, seed: 8116 },
  { id: 'DDT_17', x: 2498, z: 126, height: 18.0, yaw: 1.5, leanX: 0.03, leanZ: -0.02, seed: 8117 },
  { id: 'DDT_18', x: 2528, z: 86, height: 14.0, yaw: 4.1, leanX: -0.04, leanZ: -0.03, seed: 8118 },
  { id: 'DDT_19', x: 2508, z: 162, height: 16.5, yaw: 2.2, leanX: 0.02, leanZ: 0.04, seed: 8119 },
];

export interface DemonDeadTrees19System {
  group: THREE.Group;
  circleColliders: CircleCollider[];
  treeCount: number;
  dispose: () => void;
}

/** Strict safety guard ensuring NO dead tree ever lands on or inside any volcano cone or apron. */
function isClearOfVolcanoes(x: number, z: number): boolean {
  for (let i = 0; i < DEMON_VOLCANOES.length; i++) {
    const v = DEMON_VOLCANOES[i];
    if (Math.hypot(x - v.x, z - v.z) < v.radius + 22) {
      return false;
    }
  }
  return true;
}

function finalizeDeadBarkTex(
  rawTex: THREE.Texture,
  maxDim: number,
  maxAniso: number
): THREE.Texture {
  const img = rawTex.image as HTMLImageElement | undefined;
  let finalTex: THREE.Texture = rawTex;

  if (img && img.width > 0 && img.height > 0 && Math.max(img.width, img.height) > maxDim) {
    const scale = maxDim / Math.max(img.width, img.height);
    const cw = Math.max(256, Math.round(img.width * scale));
    const ch = Math.max(256, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = cw;
    canvas.height = ch;
    const ctx = canvas.getContext('2d');
    if (ctx) {
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, 0, 0, cw, ch);
      rawTex.dispose();
      finalTex = new THREE.CanvasTexture(canvas);
    }
  }

  finalTex.colorSpace = THREE.SRGBColorSpace;
  finalTex.wrapS = THREE.RepeatWrapping;
  finalTex.wrapT = THREE.RepeatWrapping;
  finalTex.flipY = false; // glTF UV convention
  finalTex.generateMipmaps = true;
  finalTex.minFilter = THREE.LinearMipmapLinearFilter;
  finalTex.magFilter = THREE.LinearFilter;
  finalTex.anisotropy = maxAniso;
  finalTex.needsUpdate = true;
  return finalTex;
}

export function buildDemonDeadTrees19System(
  isMobile: boolean,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  targetColliders: CircleCollider[]
): DemonDeadTrees19System {
  const group = new THREE.Group();
  group.name = 'DemonVillageDeadTrees19';
  const circleColliders: CircleCollider[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];
  let disposed = false;

  const safeSpecs = DEMON_DEAD_TREE_SPECS.filter((sp) => isClearOfVolcanoes(sp.x, sp.z));

  // Register smooth trunk colliders immediately
  for (let i = 0; i < safeSpecs.length; i++) {
    const sp = safeSpecs[i];
    const gy = groundHeightAt(sp.x, sp.z);
    const col: CircleCollider = {
      x: sp.x,
      z: sp.z,
      radius: Math.max(0.75, sp.height * 0.055),
      height: sp.height * 0.55,
      baseY: gy - 0.3,
    };
    circleColliders.push(col);
    targetColliders.push(col);
  }

  void (async () => {
    try {
      const loader = new GLTFLoader();
      const gltf = await loader.loadAsync('/models/treeaob.glb');
      if (disposed) {
        gltf.scene.traverse((obj) => {
          const m = obj as THREE.Mesh;
          if (m.isMesh) {
            m.geometry?.dispose();
            const mats = Array.isArray(m.material) ? m.material : [m.material];
            for (const mat of mats) mat?.dispose();
          }
        });
        return;
      }

      gltf.scene.updateMatrixWorld(true);

      const parts: THREE.BufferGeometry[] = [];
      const overallBox = new THREE.Box3();
      let sourceTex: THREE.Texture | null = null;

      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const geo = mesh.geometry.clone();
        geo.applyMatrix4(mesh.matrixWorld);
        geo.computeBoundingBox();
        if (geo.boundingBox) overallBox.union(geo.boundingBox);
        parts.push(geo);

        if (!sourceTex) {
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const mat of mats) {
            const stdMat = mat as THREE.MeshStandardMaterial & { map?: THREE.Texture | null };
            if (stdMat?.map) {
              sourceTex = stdMat.map;
              break;
            }
          }
        }
      });

      if (parts.length === 0 || overallBox.isEmpty()) return;

      // Convert unlit KHR_materials_unlit 4K texture into lit, natural matte PBR bark
      const maxDim = isSoftwareGl ? 512 : isMobile ? 1024 : 2048;
      const aniso = Math.min(maxAnisotropy, isMobile ? 4 : 8);
      const barkTex = sourceTex
        ? finalizeDeadBarkTex(sourceTex, maxDim, aniso)
        : null;
      if (barkTex) disposableTexs.push(barkTex);

      const deadBarkMat = new THREE.MeshStandardMaterial({
        map: barkTex,
        color: 0xc2b8ae, // natural charred ash-weathered dead wood tone matching Demon Village
        roughness: 0.94,
        metalness: 0.02,
        envMapIntensity: 0.20,
        side: THREE.DoubleSide,
      });
      disposableMats.push(deadBarkMat);

      // Compute exact trunk-base XZ pivot from lowest 12% of vertices so rotations keep roots centered
      const minY = overallBox.min.y;
      const totalH = Math.max(0.001, overallBox.max.y - overallBox.min.y);
      const baseThresh = minY + totalH * 0.12;
      let sx = 0;
      let sz = 0;
      let cnt = 0;
      for (let p = 0; p < parts.length; p++) {
        const pos = parts[p].attributes.position as THREE.BufferAttribute;
        for (let i = 0; i < pos.count; i++) {
          if (pos.getY(i) <= baseThresh) {
            sx += pos.getX(i);
            sz += pos.getZ(i);
            cnt++;
          }
        }
      }
      const pivotX = cnt > 0 ? sx / cnt : (overallBox.min.x + overallBox.max.x) * 0.5;
      const pivotZ = cnt > 0 ? sz / cnt : (overallBox.min.z + overallBox.max.z) * 0.5;
      const normScale = 1.0 / totalH;

      const dummy = new THREE.Object3D();
      const tint = new THREE.Color();

      for (let p = 0; p < parts.length; p++) {
        const geo = parts[p];
        geo.translate(-pivotX, -minY, -pivotZ);
        geo.scale(normScale, normScale, normScale);
        geo.computeBoundingBox();
        geo.computeBoundingSphere();
        disposableGeos.push(geo);

        const inst = new THREE.InstancedMesh(geo, deadBarkMat, safeSpecs.length);
        inst.name = `DemonDeadTree19_Part_${p}`;
        inst.castShadow = !isMobile;
        inst.receiveShadow = true;

        for (let i = 0; i < safeSpecs.length; i++) {
          const sp = safeSpecs[i];
          const gy = groundHeightAt(sp.x, sp.z);
          dummy.position.set(sp.x, gy - 0.35, sp.z);
          dummy.rotation.order = 'YXZ';
          dummy.rotation.set(sp.leanX, sp.yaw, sp.leanZ);
          dummy.scale.setScalar(sp.height);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);

          const shade = 0.80 + ((sp.seed * 13) % 19) * 0.014;
          tint.setRGB(shade * 1.02, shade * 0.96, shade * 0.92);
          inst.setColorAt(i, tint);
        }

        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        group.add(inst);
      }

      // Free temporary parsed GLTF meshes/materials (keep barkTex which is tracked above)
      gltf.scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) mat?.dispose();
        }
      });
    } catch {
      // Silently ignore if dead tree asset fails to load
    }
  })();

  return {
    group,
    circleColliders,
    treeCount: safeSpecs.length,
    dispose: () => {
      disposed = true;
      for (const tex of disposableTexs) tex.dispose();
      for (const geo of disposableGeos) geo.dispose();
      for (const mat of disposableMats) mat.dispose();
    },
  };
}
