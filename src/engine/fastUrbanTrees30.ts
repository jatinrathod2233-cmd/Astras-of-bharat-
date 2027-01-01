import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import {
  ADIVASI_VILLAGE_CENTER_X,
  ADIVASI_VILLAGE_CENTER_Z,
  type CircleCollider,
  groundHeightAt,
  RISHI_VILLAGE_CENTER_X,
  RISHI_VILLAGE_CENTER_Z,
  RIVER_SURFACE_Y,
  riverCenterX,
  riverHalfWidth,
} from './worldData';

export interface FastUrbanTreeSpec {
  id: string;
  zone: 'ADIVASI' | 'TAPOVAN' | 'AYODHYA';
  x: number;
  z: number;
  /** Target total tree height in meters */
  height: number;
  yaw: number;
  seed: number;
}

/**
 * Exactly 30 high-detail urban/jungle trees placed across:
 *  - 10 in the lush forest ring around Adivasi Gram (960, 1480)
 *  - 10 in the sacred jungle perimeter around Tapovan / Rishi Ashram (1650, 1150)
 *  - 10 in the green jungles surrounding Ayodhya (west, north, east, south groves)
 */
export const FAST_URBAN_TREE_SPECS: FastUrbanTreeSpec[] = [
  // --- 10 trees: Adivasi Gram Jungle ---
  { id: 'FUT_A01', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X - 138, z: ADIVASI_VILLAGE_CENTER_Z - 64, height: 22.5, yaw: 0.4, seed: 7101 },
  { id: 'FUT_A02', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X - 156, z: ADIVASI_VILLAGE_CENTER_Z + 48, height: 20.0, yaw: 1.9, seed: 7102 },
  { id: 'FUT_A03', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X - 102, z: ADIVASI_VILLAGE_CENTER_Z + 128, height: 24.0, yaw: 3.1, seed: 7103 },
  { id: 'FUT_A04', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X - 18, z: ADIVASI_VILLAGE_CENTER_Z + 148, height: 19.5, yaw: 4.5, seed: 7104 },
  { id: 'FUT_A05', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X + 86, z: ADIVASI_VILLAGE_CENTER_Z + 132, height: 23.0, yaw: 5.2, seed: 7105 },
  { id: 'FUT_A06', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X + 146, z: ADIVASI_VILLAGE_CENTER_Z + 62, height: 21.0, yaw: 2.3, seed: 7106 },
  { id: 'FUT_A07', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X + 154, z: ADIVASI_VILLAGE_CENTER_Z - 58, height: 23.5, yaw: 0.9, seed: 7107 },
  { id: 'FUT_A08', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X + 94, z: ADIVASI_VILLAGE_CENTER_Z - 134, height: 19.0, yaw: 3.8, seed: 7108 },
  { id: 'FUT_A09', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X - 14, z: ADIVASI_VILLAGE_CENTER_Z - 152, height: 22.0, yaw: 5.8, seed: 7109 },
  { id: 'FUT_A10', zone: 'ADIVASI', x: ADIVASI_VILLAGE_CENTER_X - 108, z: ADIVASI_VILLAGE_CENTER_Z - 122, height: 21.5, yaw: 2.7, seed: 7110 },

  // --- 10 trees: Tapovan / Rishi Ashram Jungle (clear of Viradha arena & huts) ---
  { id: 'FUT_T01', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X - 136, z: RISHI_VILLAGE_CENTER_Z - 56, height: 23.0, yaw: 0.6, seed: 7201 },
  { id: 'FUT_T02', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X - 148, z: RISHI_VILLAGE_CENTER_Z + 72, height: 20.5, yaw: 2.1, seed: 7202 },
  { id: 'FUT_T03', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X - 92, z: RISHI_VILLAGE_CENTER_Z + 144, height: 24.5, yaw: 3.6, seed: 7203 },
  { id: 'FUT_T04', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X + 18, z: RISHI_VILLAGE_CENTER_Z + 158, height: 21.5, yaw: 4.9, seed: 7204 },
  { id: 'FUT_T05', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X + 112, z: RISHI_VILLAGE_CENTER_Z + 128, height: 23.5, yaw: 1.3, seed: 7205 },
  { id: 'FUT_T06', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X + 156, z: RISHI_VILLAGE_CENTER_Z + 38, height: 20.0, yaw: 5.5, seed: 7206 },
  { id: 'FUT_T07', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X + 146, z: RISHI_VILLAGE_CENTER_Z - 76, height: 24.0, yaw: 2.9, seed: 7207 },
  { id: 'FUT_T08', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X + 78, z: RISHI_VILLAGE_CENTER_Z - 142, height: 19.5, yaw: 4.1, seed: 7208 },
  { id: 'FUT_T09', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X - 24, z: RISHI_VILLAGE_CENTER_Z - 148, height: 22.5, yaw: 0.2, seed: 7209 },
  { id: 'FUT_T10', zone: 'TAPOVAN', x: RISHI_VILLAGE_CENTER_X - 104, z: RISHI_VILLAGE_CENTER_Z - 126, height: 21.0, yaw: 3.4, seed: 7210 },

  // --- 10 trees: Ayodhya Outer Jungles & Groves (clear of palace, roads & Sarayu River) ---
  { id: 'FUT_Y01', zone: 'AYODHYA', x: -178, z: -78, height: 22.0, yaw: 0.8, seed: 7301 },
  { id: 'FUT_Y02', zone: 'AYODHYA', x: -206, z: 24, height: 24.0, yaw: 2.4, seed: 7302 },
  { id: 'FUT_Y03', zone: 'AYODHYA', x: -168, z: 122, height: 20.5, yaw: 4.0, seed: 7303 },
  { id: 'FUT_Y04', zone: 'AYODHYA', x: -116, z: -178, height: 23.0, yaw: 5.1, seed: 7304 },
  { id: 'FUT_Y05', zone: 'AYODHYA', x: -96, z: 196, height: 21.5, yaw: 1.7, seed: 7305 },
  { id: 'FUT_Y06', zone: 'AYODHYA', x: 162, z: -158, height: 23.5, yaw: 3.2, seed: 7306 },
  { id: 'FUT_Y07', zone: 'AYODHYA', x: 184, z: 146, height: 22.5, yaw: 4.7, seed: 7307 },
  { id: 'FUT_Y08', zone: 'AYODHYA', x: 256, z: -154, height: 20.0, yaw: 0.5, seed: 7308 },
  { id: 'FUT_Y09', zone: 'AYODHYA', x: 298, z: 178, height: 24.0, yaw: 2.8, seed: 7309 },
  { id: 'FUT_Y10', zone: 'AYODHYA', x: 236, z: 226, height: 21.0, yaw: 5.6, seed: 7310 },
];

export interface FastUrbanTrees30System {
  group: THREE.Group;
  circleColliders: CircleCollider[];
  treeCount: number;
  dispose: () => void;
}

interface ExtractedGlbImage {
  blobUrl: string;
  mimeType: string;
}

/**
 * Extracts embedded images straight from a GLB binary buffer (crucial because
 * fast_urban_tree.glb uses KHR_materials_pbrSpecularGlossiness which Three.js
 * GLTFLoader no longer binds automatically).
 */
function extractGlbImages(arrayBuffer: ArrayBuffer): ExtractedGlbImage[] {
  const view = new DataView(arrayBuffer);
  if (view.byteLength < 20) return [];
  const magic = view.getUint32(0, true);
  if (magic !== 0x46546c67) return []; // 'glTF'

  const jsonLen = view.getUint32(12, true);
  const jsonBytes = new Uint8Array(arrayBuffer, 20, jsonLen);
  const jsonText = new TextDecoder().decode(jsonBytes);
  const gltf = JSON.parse(jsonText) as {
    images?: Array<{ bufferView?: number; mimeType?: string }>;
    bufferViews?: Array<{ byteOffset?: number; byteLength?: number }>;
  };

  const binHeaderOffset = 20 + jsonLen;
  if (binHeaderOffset + 8 > view.byteLength) return [];
  const binStart = binHeaderOffset + 8;

  const images = gltf.images ?? [];
  const bufferViews = gltf.bufferViews ?? [];
  const result: ExtractedGlbImage[] = [];

  for (let i = 0; i < images.length; i++) {
    const im = images[i];
    if (typeof im.bufferView !== 'number') {
      result.push({ blobUrl: '', mimeType: '' });
      continue;
    }
    const bv = bufferViews[im.bufferView];
    if (!bv || typeof bv.byteLength !== 'number') {
      result.push({ blobUrl: '', mimeType: '' });
      continue;
    }
    const offset = binStart + (bv.byteOffset ?? 0);
    const slice = new Uint8Array(arrayBuffer, offset, bv.byteLength);
    const mimeType = im.mimeType || 'image/png';
    const blob = new Blob([slice], { type: mimeType });
    result.push({ blobUrl: URL.createObjectURL(blob), mimeType });
  }
  return result;
}

function finalizeTexture(
  rawTex: THREE.Texture,
  isColor: boolean,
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

  finalTex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  finalTex.wrapS = THREE.RepeatWrapping;
  finalTex.wrapT = THREE.RepeatWrapping;
  finalTex.flipY = false; // glTF UV convention!
  finalTex.generateMipmaps = true;
  finalTex.minFilter = THREE.LinearMipmapLinearFilter;
  finalTex.magFilter = THREE.LinearFilter;
  finalTex.anisotropy = maxAniso;
  finalTex.needsUpdate = true;
  return finalTex;
}

function safeGroundY(x: number, z: number): number {
  const h = groundHeightAt(x, z);
  const rc = riverCenterX(z);
  const rw = riverHalfWidth(z);
  if (Math.abs(x - rc) < rw + 12 && h < RIVER_SURFACE_Y) {
    return RIVER_SURFACE_Y + 0.05;
  }
  return h;
}

export function buildFastUrbanTrees30System(
  isMobile: boolean,
  isSoftwareGl: boolean,
  maxAnisotropy: number,
  targetColliders: CircleCollider[]
): FastUrbanTrees30System {
  const group = new THREE.Group();
  group.name = 'FastUrbanJungleTrees30';
  const circleColliders: CircleCollider[] = [];
  const disposableGeos: THREE.BufferGeometry[] = [];
  const disposableMats: THREE.Material[] = [];
  const disposableTexs: THREE.Texture[] = [];
  let disposed = false;

  // Register trunk colliders synchronously so navigation is consistent while GLB streams in
  for (let i = 0; i < FAST_URBAN_TREE_SPECS.length; i++) {
    const sp = FAST_URBAN_TREE_SPECS[i];
    const gy = safeGroundY(sp.x, sp.z);
    const col: CircleCollider = {
      x: sp.x,
      z: sp.z,
      radius: Math.max(0.85, sp.height * 0.048),
      height: sp.height * 0.55,
      baseY: gy - 0.3,
    };
    circleColliders.push(col);
    targetColliders.push(col);
  }

  // Load fast_urban_tree.glb asynchronously in one fetch (extracting KHR_materials_pbrSpecularGlossiness maps cleanly)
  void (async () => {
    const blobUrls: string[] = [];
    try {
      const resp = await fetch('/models/fast_urban_tree.glb');
      if (!resp.ok || disposed) return;
      const buffer = await resp.arrayBuffer();
      if (disposed) return;

      const extracted = extractGlbImages(buffer);
      for (const e of extracted) {
        if (e.blobUrl) blobUrls.push(e.blobUrl);
      }

      const texLoader = new THREE.TextureLoader();
      const maxDim = isSoftwareGl ? 512 : isMobile ? 1024 : 2048;
      const aniso = Math.min(maxAnisotropy, isMobile ? 4 : 8);

      // Embedded GLB image slots: 0 = leaf diffuse RGBA PNG, 2 = normal map PNG, 3 = trunk diffuse JPEG
      const [rawLeafDiff, rawNormal, rawTrunkDiff] = await Promise.all([
        extracted[0]?.blobUrl ? texLoader.loadAsync(extracted[0].blobUrl) : Promise.resolve(null),
        !isSoftwareGl && extracted[2]?.blobUrl
          ? texLoader.loadAsync(extracted[2].blobUrl)
          : Promise.resolve(null),
        extracted[3]?.blobUrl ? texLoader.loadAsync(extracted[3].blobUrl) : Promise.resolve(null),
      ]);

      // Free temporary Blob URLs right after image decode
      for (const u of blobUrls) URL.revokeObjectURL(u);
      blobUrls.length = 0;

      if (disposed) {
        rawLeafDiff?.dispose();
        rawNormal?.dispose();
        rawTrunkDiff?.dispose();
        return;
      }

      const leafDiffTex = rawLeafDiff ? finalizeTexture(rawLeafDiff, true, maxDim, aniso) : null;
      const normalTex = rawNormal ? finalizeTexture(rawNormal, false, maxDim, aniso) : null;
      const trunkDiffTex = rawTrunkDiff ? finalizeTexture(rawTrunkDiff, true, maxDim, aniso) : null;
      if (leafDiffTex) disposableTexs.push(leafDiffTex);
      if (normalTex) disposableTexs.push(normalTex);
      if (trunkDiffTex) disposableTexs.push(trunkDiffTex);

      const leafMat = new THREE.MeshStandardMaterial({
        map: leafDiffTex,
        normalMap: normalTex,
        normalScale: new THREE.Vector2(0.75, 0.75),
        color: 0xe6f2dc,
        alphaTest: 0.36,
        transparent: false,
        side: THREE.DoubleSide,
        roughness: 0.80,
        metalness: 0.0,
        envMapIntensity: 0.22,
      });

      const trunkMat = new THREE.MeshStandardMaterial({
        map: trunkDiffTex,
        normalMap: normalTex,
        normalScale: new THREE.Vector2(0.85, 0.85),
        color: 0xddd4c5,
        side: THREE.DoubleSide,
        roughness: 0.92,
        metalness: 0.02,
        envMapIntensity: 0.22,
      });
      disposableMats.push(leafMat, trunkMat);

      const gltfLoader = new GLTFLoader();
      const gltf = await gltfLoader.parseAsync(buffer, '');
      if (disposed) return;

      gltf.scene.updateMatrixWorld(true);

      const parts: Array<{ geo: THREE.BufferGeometry; isLeaf: boolean; name: string }> = [];
      const overallBox = new THREE.Box3();
      let trunkGeoWorld: THREE.BufferGeometry | null = null;

      gltf.scene.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (!mesh.isMesh || !mesh.geometry) return;
        const geo = mesh.geometry.clone();
        geo.applyMatrix4(mesh.matrixWorld);
        geo.computeBoundingBox();
        if (geo.boundingBox) {
          overallBox.union(geo.boundingBox);
        }
        const mName = (mesh.name || '').toLowerCase();
        const matName = Array.isArray(mesh.material)
          ? (mesh.material[0]?.name || '').toLowerCase()
          : (mesh.material?.name || '').toLowerCase();
        const isLeaf = mName.includes('treetop') || matName.includes('treetop');
        if (!isLeaf && !trunkGeoWorld) {
          trunkGeoWorld = geo;
        }
        parts.push({ geo, isLeaf, name: mesh.name || (isLeaf ? 'LeafPart' : 'TrunkPart') });
      });

      if (parts.length === 0 || overallBox.isEmpty()) return;

      // Center XZ on the exact lower trunk base so yaw rotation keeps every tree firmly planted
      const minY = overallBox.min.y;
      const totalH = Math.max(0.001, overallBox.max.y - overallBox.min.y);
      let pivotX = (overallBox.min.x + overallBox.max.x) * 0.5;
      let pivotZ = (overallBox.min.z + overallBox.max.z) * 0.5;
      if (trunkGeoWorld) {
        const tPos = (trunkGeoWorld as THREE.BufferGeometry).attributes.position as THREE.BufferAttribute;
        const baseThresh = minY + totalH * 0.14;
        let sx = 0;
        let sz = 0;
        let cnt = 0;
        for (let i = 0; i < tPos.count; i++) {
          const py = tPos.getY(i);
          if (py <= baseThresh) {
            sx += tPos.getX(i);
            sz += tPos.getZ(i);
            cnt++;
          }
        }
        if (cnt > 0) {
          pivotX = sx / cnt;
          pivotZ = sz / cnt;
        }
      }

      const normScale = 1.0 / totalH;
      const dummy = new THREE.Object3D();
      const tintColor = new THREE.Color();

      for (let p = 0; p < parts.length; p++) {
        const part = parts[p];
        part.geo.translate(-pivotX, -minY, -pivotZ);
        part.geo.scale(normScale, normScale, normScale);
        part.geo.computeBoundingBox();
        part.geo.computeBoundingSphere();
        disposableGeos.push(part.geo);

        const inst = new THREE.InstancedMesh(
          part.geo,
          part.isLeaf ? leafMat : trunkMat,
          FAST_URBAN_TREE_SPECS.length
        );
        inst.name = `FastUrbanTree30_${part.name}_${p}`;
        inst.castShadow = !isMobile;
        inst.receiveShadow = true;

        for (let i = 0; i < FAST_URBAN_TREE_SPECS.length; i++) {
          const sp = FAST_URBAN_TREE_SPECS[i];
          const gy = safeGroundY(sp.x, sp.z);
          dummy.position.set(sp.x, gy - 0.35, sp.z);
          dummy.rotation.set(0, sp.yaw, 0);
          dummy.scale.setScalar(sp.height);
          dummy.updateMatrix();
          inst.setMatrixAt(i, dummy.matrix);

          if (part.isLeaf) {
            // Subtle organic foliage variation across the 30 jungle trees
            const v = 0.88 + ((sp.seed * 17) % 19) * 0.01;
            tintColor.setRGB(v * 0.96, Math.min(1.06, v * 1.04), v * 0.88);
            inst.setColorAt(i, tintColor);
          }
        }

        inst.instanceMatrix.needsUpdate = true;
        if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
        inst.computeBoundingSphere();
        group.add(inst);
      }

      // Free temporary parsed GLTF meshes we didn't keep
      gltf.scene.traverse((obj) => {
        const m = obj as THREE.Mesh;
        if (m.isMesh) {
          m.geometry?.dispose();
          const mats = Array.isArray(m.material) ? m.material : [m.material];
          for (const mat of mats) mat?.dispose();
        }
      });
    } catch {
      for (const u of blobUrls) URL.revokeObjectURL(u);
    }
  })();

  return {
    group,
    circleColliders,
    treeCount: FAST_URBAN_TREE_SPECS.length,
    dispose: () => {
      disposed = true;
      for (const tex of disposableTexs) tex.dispose();
      for (const geo of disposableGeos) geo.dispose();
      for (const mat of disposableMats) mat.dispose();
    },
  };
}
