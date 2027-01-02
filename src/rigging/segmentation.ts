import * as THREE from 'three';
import type {
  AxisId,
  JointType,
  MechanicalConstraint,
  RigSegment,
  SegmentationMethod,
  Vec3,
} from './types';

export const SEGMENT_PALETTE: readonly string[] = [
  '#38BDF8', // cyan
  '#F59E0B', // amber
  '#34D399', // emerald
  '#F87171', // coral
  '#A78BFA', // violet
  '#2DD4BF', // teal
  '#FB923C', // orange
  '#60A5FA', // blue
  '#FACC15', // yellow
  '#E879F9', // orchid
  '#4ADE80', // lime
  '#F472B6', // rose
];

export interface SegmentedPartResult {
  id: string;
  name: string;
  color: string;
  mesh: THREE.Mesh;
  vertexCount: number;
  triangleCount: number;
  bbox: THREE.Box3;
  centroid: THREE.Vector3;
  size: THREE.Vector3;
  /** Optional preset metadata so procedural CAD rigs can preserve exact engineered pins */
  hintParentId?: string | null;
  hintJointType?: JointType;
  hintAxis?: AxisId;
  hintPivot?: Vec3;
  hintMinLimit?: number;
  hintMaxLimit?: number;
}

export interface AutoRigBuildOutput {
  parts: SegmentedPartResult[];
  segments: RigSegment[];
  constraints: MechanicalConstraint[];
  rootSegmentId: string | null;
}

function toVec3(v: THREE.Vector3): Vec3 {
  return {
    x: Number(v.x.toFixed(4)),
    y: Number(v.y.toFixed(4)),
    z: Number(v.z.toFixed(4)),
  };
}

/**
 * Computes a clean cloned non-indexed BufferGeometry baked into world space
 * with valid normals and exact bounding box metadata.
 */
function extractWorldGeometry(mesh: THREE.Mesh): THREE.BufferGeometry | null {
  const src = mesh.geometry;
  if (!src) return null;
  const posAttr = src.attributes.position;
  if (!posAttr || posAttr.count < 3) return null;

  const cloned = src.clone();
  mesh.updateMatrixWorld(true);
  cloned.applyMatrix4(mesh.matrixWorld);

  // Strip skinning attributes when decomposing into rigid mechanical segments
  cloned.deleteAttribute('skinIndex');
  cloned.deleteAttribute('skinWeight');

  if (!cloned.attributes.normal) {
    cloned.computeVertexNormals();
  }
  cloned.computeBoundingBox();
  cloned.computeBoundingSphere();
  return cloned;
}

/**
 * Builds a subset BufferGeometry containing only the given triangle indices
 * (indices refer to triplets inside a non-indexed world-space geometry).
 */
function sliceNonIndexedGeometry(
  nonIdx: THREE.BufferGeometry,
  triIndices: number[]
): THREE.BufferGeometry {
  const triCount = triIndices.length;
  const vertCount = triCount * 3;
  const dst = new THREE.BufferGeometry();

  const srcPos = nonIdx.attributes.position as THREE.BufferAttribute;
  const posArr = new Float32Array(vertCount * 3);

  const srcNorm = nonIdx.attributes.normal as THREE.BufferAttribute | undefined;
  const normArr = srcNorm ? new Float32Array(vertCount * 3) : null;

  const srcUv = nonIdx.attributes.uv as THREE.BufferAttribute | undefined;
  const uvArr = srcUv ? new Float32Array(vertCount * 2) : null;

  const srcCol = nonIdx.attributes.color as THREE.BufferAttribute | undefined;
  const colArr = srcCol ? new Float32Array(vertCount * srcCol.itemSize) : null;

  for (let i = 0; i < triCount; i++) {
    const t = triIndices[i];
    for (let k = 0; k < 3; k++) {
      const sv = t * 3 + k;
      const dv = i * 3 + k;
      posArr[dv * 3] = srcPos.getX(sv);
      posArr[dv * 3 + 1] = srcPos.getY(sv);
      posArr[dv * 3 + 2] = srcPos.getZ(sv);
      if (normArr && srcNorm) {
        normArr[dv * 3] = srcNorm.getX(sv);
        normArr[dv * 3 + 1] = srcNorm.getY(sv);
        normArr[dv * 3 + 2] = srcNorm.getZ(sv);
      }
      if (uvArr && srcUv) {
        uvArr[dv * 2] = srcUv.getX(sv);
        uvArr[dv * 2 + 1] = srcUv.getY(sv);
      }
      if (colArr && srcCol) {
        for (let c = 0; c < srcCol.itemSize; c++) {
          colArr[dv * srcCol.itemSize + c] = srcCol.array[sv * srcCol.itemSize + c];
        }
      }
    }
  }

  dst.setAttribute('position', new THREE.BufferAttribute(posArr, 3));
  if (normArr) dst.setAttribute('normal', new THREE.BufferAttribute(normArr, 3));
  else dst.computeVertexNormals();
  if (uvArr) dst.setAttribute('uv', new THREE.BufferAttribute(uvArr, 2));
  if (colArr && srcCol) dst.setAttribute('color', new THREE.BufferAttribute(colArr, srcCol.itemSize));
  dst.computeBoundingBox();
  dst.computeBoundingSphere();
  return dst;
}

/**
 * Splits a BufferGeometry into connected geometric islands using spatially quantized
 * vertex welding + Union-Find across triangle faces. Caps at maxIslands by merging
 * tiny islands into their nearest large neighbor so micro-screws don't flood the tree.
 */
function splitByConnectedComponents(
  geo: THREE.BufferGeometry,
  maxIslands = 20
): THREE.BufferGeometry[] {
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position as THREE.BufferAttribute;
  const triCount = Math.floor(pos.count / 3);
  if (triCount <= 0) {
    nonIdx.dispose();
    return [];
  }

  nonIdx.computeBoundingBox();
  const box = nonIdx.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);
  const diag = Math.max(0.001, size.length());
  // Spatial weld tolerance proportional to overall mesh extent
  const invTol = 1 / (diag * 0.0008);

  const parent = new Int32Array(triCount);
  const rank = new Int8Array(triCount);
  for (let i = 0; i < triCount; i++) parent[i] = i;

  const find = (x: number): number => {
    let r = x;
    while (parent[r] !== r) r = parent[r];
    let c = x;
    while (parent[c] !== r) {
      const next = parent[c];
      parent[c] = r;
      c = next;
    }
    return r;
  };

  const union = (a: number, b: number) => {
    let ra = find(a);
    let rb = find(b);
    if (ra === rb) return;
    if (rank[ra] < rank[rb]) {
      const tmp = ra;
      ra = rb;
      rb = tmp;
    }
    parent[rb] = ra;
    if (rank[ra] === rank[rb]) rank[ra]++;
  };

  const vertOwner = new Map<string, number>();
  for (let t = 0; t < triCount; t++) {
    for (let k = 0; k < 3; k++) {
      const vi = t * 3 + k;
      const kx = Math.round(pos.getX(vi) * invTol);
      const ky = Math.round(pos.getY(vi) * invTol);
      const kz = Math.round(pos.getZ(vi) * invTol);
      const key = `${kx},${ky},${kz}`;
      const existing = vertOwner.get(key);
      if (existing !== undefined) {
        union(t, existing);
      } else {
        vertOwner.set(key, t);
      }
    }
  }

  const groups = new Map<number, number[]>();
  for (let t = 0; t < triCount; t++) {
    const root = find(t);
    let arr = groups.get(root);
    if (!arr) {
      arr = [];
      groups.set(root, arr);
    }
    arr.push(t);
  }

  // Filter out microscopic slivers & keep top islands
  const sorted = Array.from(groups.values()).sort((a, b) => b.length - a.length);
  if (sorted.length <= 1) {
    nonIdx.dispose();
    return [geo.clone()];
  }

  const kept: number[][] = [];
  const mergedTail: number[] = [];
  for (let i = 0; i < sorted.length; i++) {
    if (i < maxIslands && sorted[i].length >= Math.max(4, Math.floor(triCount * 0.008))) {
      kept.push(sorted[i]);
    } else {
      mergedTail.push(...sorted[i]);
    }
  }
  if (kept.length === 0) {
    nonIdx.dispose();
    return [geo.clone()];
  }
  if (mergedTail.length > 0 && kept.length < maxIslands) {
    kept[kept.length - 1].push(...mergedTail);
  } else if (mergedTail.length > 0) {
    kept[0].push(...mergedTail);
  }

  const out = kept.map((tris) => sliceNonIndexedGeometry(nonIdx, tris));
  nonIdx.dispose();
  return out;
}

/**
 * Slices a monolithic mesh into `sliceCount` articulated segments along its
 * dominant principal bounding axis (great for single-shell limbs, arms, or pillars).
 */
function splitBySpatialAxis(
  geo: THREE.BufferGeometry,
  sliceCount: number
): THREE.BufferGeometry[] {
  const k = Math.max(2, Math.min(12, Math.round(sliceCount)));
  const nonIdx = geo.index ? geo.toNonIndexed() : geo.clone();
  if (!nonIdx.attributes.normal) nonIdx.computeVertexNormals();
  const pos = nonIdx.attributes.position as THREE.BufferAttribute;
  const triCount = Math.floor(pos.count / 3);
  if (triCount < k * 2) {
    nonIdx.dispose();
    return [geo.clone()];
  }

  nonIdx.computeBoundingBox();
  const box = nonIdx.boundingBox!;
  const size = new THREE.Vector3();
  box.getSize(size);

  let axis: 'x' | 'y' | 'z' = 'y';
  if (size.x >= size.y && size.x >= size.z) axis = 'x';
  else if (size.z >= size.y && size.z >= size.x) axis = 'z';

  const minVal = box.min[axis];
  const span = Math.max(0.0001, size[axis]);

  const buckets: number[][] = Array.from({ length: k }, () => []);
  for (let t = 0; t < triCount; t++) {
    const v0 = t * 3;
    const avg =
      axis === 'x'
        ? (pos.getX(v0) + pos.getX(v0 + 1) + pos.getX(v0 + 2)) / 3
        : axis === 'y'
        ? (pos.getY(v0) + pos.getY(v0 + 1) + pos.getY(v0 + 2)) / 3
        : (pos.getZ(v0) + pos.getZ(v0 + 1) + pos.getZ(v0 + 2)) / 3;
    const norm = Math.max(0, Math.min(0.9999, (avg - minVal) / span));
    const idx = Math.floor(norm * k);
    buckets[idx].push(t);
  }

  const out: THREE.BufferGeometry[] = [];
  for (const b of buckets) {
    if (b.length > 0) out.push(sliceNonIndexedGeometry(nonIdx, b));
  }
  nonIdx.dispose();
  return out.length > 0 ? out : [geo.clone()];
}

function getBoxSurfaceDistance(a: THREE.Box3, b: THREE.Box3): number {
  const dx = Math.max(a.min.x - b.max.x, 0, b.min.x - a.max.x);
  const dy = Math.max(a.min.y - b.max.y, 0, b.min.y - a.max.y);
  const dz = Math.max(a.min.z - b.max.z, 0, b.min.z - a.max.z);
  return Math.hypot(dx, dy, dz);
}

/**
 * Computes the mechanical seam pivot between parent and child bounding boxes.
 */
function computeJointPivot(parent: SegmentedPartResult, child: SegmentedPartResult): THREE.Vector3 {
  // Clamp child centroid onto the intersection seam region of the two bounding boxes
  const seamMinX = Math.max(parent.bbox.min.x, child.bbox.min.x);
  const seamMaxX = Math.min(parent.bbox.max.x, child.bbox.max.x);
  const seamMinY = Math.max(parent.bbox.min.y, child.bbox.min.y);
  const seamMaxY = Math.min(parent.bbox.max.y, child.bbox.max.y);
  const seamMinZ = Math.max(parent.bbox.min.z, child.bbox.min.z);
  const seamMaxZ = Math.min(parent.bbox.max.z, child.bbox.max.z);

  const px =
    seamMinX <= seamMaxX
      ? (seamMinX + seamMaxX) * 0.5
      : THREE.MathUtils.clamp((parent.centroid.x + child.centroid.x) * 0.5, child.bbox.min.x, child.bbox.max.x);
  const py =
    seamMinY <= seamMaxY
      ? (seamMinY + seamMaxY) * 0.5
      : THREE.MathUtils.clamp((parent.centroid.y + child.centroid.y) * 0.5, child.bbox.min.y, child.bbox.max.y);
  const pz =
    seamMinZ <= seamMaxZ
      ? (seamMinZ + seamMaxZ) * 0.5
      : THREE.MathUtils.clamp((parent.centroid.z + child.centroid.z) * 0.5, child.bbox.min.z, child.bbox.max.z);

  return new THREE.Vector3(px, py, pz);
}

function inferJointSpec(
  parent: SegmentedPartResult,
  child: SegmentedPartResult
): { type: JointType; axis: AxisId; minLimit: number; maxLimit: number } {
  const dir = child.centroid.clone().sub(parent.centroid);
  const ax = Math.abs(dir.x);
  const ay = Math.abs(dir.y);
  const az = Math.abs(dir.z);
  const cSize = child.size;
  const maxDim = Math.max(cSize.x, cSize.y, cSize.z, 0.001);
  const minDim = Math.max(0.001, Math.min(cSize.x, cSize.y, cSize.z));
  const aspect = maxDim / minDim;

  // Compact near-cubic link with significant offset behaves well as a ball/gimbal joint
  if (child.name.toLowerCase().includes('head') || child.name.toLowerCase().includes('wrist')) {
    return { type: 'BALL', axis: 'X', minLimit: -45, maxLimit: 45 };
  }
  if (child.name.toLowerCase().includes('piston') || child.name.toLowerCase().includes('slider') || child.name.toLowerCase().includes('jaw')) {
    const slideAxis: AxisId = ax >= ay && ax >= az ? 'X' : ay >= az ? 'Y' : 'Z';
    return { type: 'SLIDER', axis: slideAxis, minLimit: -0.35, maxLimit: 0.35 };
  }
  // Vertical turret or waist spin
  if (child.name.toLowerCase().includes('turret') || child.name.toLowerCase().includes('base') || child.name.toLowerCase().includes('pelvis')) {
    return { type: 'HINGE', axis: 'Y', minLimit: -150, maxLimit: 150 };
  }
  if (ay > ax * 1.4 && ay > az * 1.4 && aspect < 2.2) {
    return { type: 'HINGE', axis: 'Y', minLimit: -120, maxLimit: 120 };
  }
  // Elongated horizontal or vertical limb bends perpendicular to limb vector
  if (ax >= ay && ax >= az) {
    return { type: 'HINGE', axis: 'Z', minLimit: -90, maxLimit: 90 };
  }
  if (ay >= az) {
    return { type: 'HINGE', axis: 'Z', minLimit: -85, maxLimit: 85 };
  }
  return { type: 'HINGE', axis: 'X', minLimit: -85, maxLimit: 85 };
}

/**
 * Automatically segments any imported Three.js Object3D (GLB/GLTF or procedural assembly),
 * establishes a parent-child kinematic tree, computes exact joint pin pivots at contact
 * seams, and infers mechanical constraints (Hinge / Slider / Ball / Fixed).
 */
export function autoSegmentAndRigObject(
  sourceRoot: THREE.Object3D,
  method: SegmentationMethod,
  spatialSliceCount = 4
): AutoRigBuildOutput {
  sourceRoot.updateMatrixWorld(true);

  const sourceMeshes: THREE.Mesh[] = [];
  sourceRoot.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh && m.geometry && m.geometry.attributes.position?.count >= 3) {
      sourceMeshes.push(m);
    }
  });

  const parts: SegmentedPartResult[] = [];
  let partCounter = 0;

  const pushPart = (
    name: string,
    geo: THREE.BufferGeometry,
    srcMat: THREE.Material | THREE.Material[],
    hints?: {
      id?: string;
      parentId?: string | null;
      jointType?: JointType;
      axis?: AxisId;
      pivot?: Vec3;
      minLimit?: number;
      maxLimit?: number;
    }
  ) => {
    const idx = partCounter++;
    const color = SEGMENT_PALETTE[idx % SEGMENT_PALETTE.length];
    const clonedMat = Array.isArray(srcMat) ? srcMat.map((m) => m.clone()) : srcMat.clone();
    const mesh = new THREE.Mesh(geo, clonedMat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;

    geo.computeBoundingBox();
    const bbox = geo.boundingBox ? geo.boundingBox.clone() : new THREE.Box3();
    const centroid = new THREE.Vector3();
    const size = new THREE.Vector3();
    bbox.getCenter(centroid);
    bbox.getSize(size);

    const posCount = geo.attributes.position.count;
    const triCount = geo.index ? Math.floor(geo.index.count / 3) : Math.floor(posCount / 3);
    const id = hints?.id ?? `seg_${idx}`;
    mesh.name = name || `Segment_${idx + 1}`;
    mesh.userData.segmentId = id;
    mesh.userData.originalMaterial = clonedMat;

    parts.push({
      id,
      name: mesh.name,
      color,
      mesh,
      vertexCount: posCount,
      triangleCount: triCount,
      bbox,
      centroid,
      size,
      hintParentId: hints?.parentId,
      hintJointType: hints?.jointType,
      hintAxis: hints?.axis,
      hintPivot: hints?.pivot,
      hintMinLimit: hints?.minLimit,
      hintMaxLimit: hints?.maxLimit,
    });
  };

  // Decide effective segmentation strategy for AUTO mode
  let effectiveMethod: Exclude<SegmentationMethod, 'AUTO'> = 'MESH_PARTS';
  if (method === 'AUTO') {
    if (sourceMeshes.length >= 2) {
      effectiveMethod = 'MESH_PARTS';
    } else if (sourceMeshes.length === 1) {
      effectiveMethod = 'CONNECTIVITY';
    }
  } else {
    effectiveMethod = method;
  }

  for (let mi = 0; mi < sourceMeshes.length; mi++) {
    const srcMesh = sourceMeshes[mi];
    const worldGeo = extractWorldGeometry(srcMesh);
    if (!worldGeo) continue;
    const baseName = srcMesh.name || `Mesh_${mi + 1}`;
    const ud = srcMesh.userData ?? {};

    if (effectiveMethod === 'MESH_PARTS') {
      pushPart(baseName, worldGeo, srcMesh.material, {
        id: ud.rigId,
        parentId: ud.rigParentId,
        jointType: ud.rigJointType,
        axis: ud.rigAxis,
        pivot: ud.rigPivot,
        minLimit: ud.rigMinLimit,
        maxLimit: ud.rigMaxLimit,
      });
    } else if (effectiveMethod === 'CONNECTIVITY') {
      const islands = splitByConnectedComponents(worldGeo, sourceMeshes.length > 1 ? 6 : 18);
      worldGeo.dispose();
      if (islands.length === 1 && sourceMeshes.length === 1 && method === 'AUTO') {
        // Monolithic single island — gracefully slice along dominant axis so user gets an animated rig!
        const slices = splitBySpatialAxis(islands[0], spatialSliceCount);
        islands[0].dispose();
        slices.forEach((sg, si) => {
          pushPart(`${baseName}_Part${si + 1}`, sg, srcMesh.material);
        });
      } else {
        islands.forEach((ig, ii) => {
          const suffix = islands.length > 1 ? `_Island${ii + 1}` : '';
          pushPart(`${baseName}${suffix}`, ig, srcMesh.material);
        });
      }
    } else {
      // SPATIAL_AXIS
      const slices = splitBySpatialAxis(worldGeo, sourceMeshes.length > 1 ? Math.max(2, Math.floor(spatialSliceCount / 2)) : spatialSliceCount);
      worldGeo.dispose();
      slices.forEach((sg, si) => {
        pushPart(`${baseName}_Slice${si + 1}`, sg, srcMesh.material);
      });
    }
  }

  if (parts.length === 0) {
    return { parts: [], segments: [], constraints: [], rootSegmentId: null };
  }

  // Check if procedural CAD assembly already supplied explicit kinematic hints
  const hasAllHints = parts.some((p) => p.hintParentId !== undefined);
  const partMap = new Map(parts.map((p) => [p.id, p]));

  // Select root segment (lowest + largest sturdy base if no explicit root hint)
  let rootPart = parts[0];
  if (hasAllHints) {
    rootPart = parts.find((p) => p.hintParentId === null) ?? parts[0];
  } else {
    let bestScore = -Infinity;
    for (const p of parts) {
      const vol = Math.max(0.001, p.size.x * p.size.y * p.size.z);
      const lowScore = -p.bbox.min.y * 2.5;
      const nameBonus = /base|frame|root|pelvis|torso|body|chassis/i.test(p.name) ? 8.0 : 0;
      const score = lowScore + Math.log10(vol + 1) * 1.6 + nameBonus;
      if (score > bestScore) {
        bestScore = score;
        rootPart = p;
      }
    }
  }

  // Build parent-child spanning tree (Prim's closest contact seam if auto-inferred)
  const parentOf = new Map<string, string | null>();
  if (hasAllHints) {
    for (const p of parts) {
      const validParent = p.hintParentId && partMap.has(p.hintParentId) ? p.hintParentId : null;
      parentOf.set(p.id, p.id === rootPart.id ? null : validParent ?? rootPart.id);
    }
  } else {
    const visited = new Set<string>([rootPart.id]);
    parentOf.set(rootPart.id, null);

    while (visited.size < parts.length) {
      let bestChild: SegmentedPartResult | null = null;
      let bestParent: SegmentedPartResult | null = null;
      let bestDist = Infinity;

      for (const candidate of parts) {
        if (visited.has(candidate.id)) continue;
        for (const vId of visited) {
          const vp = partMap.get(vId)!;
          const surfDist = getBoxSurfaceDistance(vp.bbox, candidate.bbox);
          const centDist = vp.centroid.distanceTo(candidate.centroid);
          const score = surfDist * 4.0 + centDist * 0.4;
          if (score < bestDist) {
            bestDist = score;
            bestChild = candidate;
            bestParent = vp;
          }
        }
      }

      if (!bestChild || !bestParent) break;
      parentOf.set(bestChild.id, bestParent.id);
      visited.add(bestChild.id);
    }
  }

  const segments: RigSegment[] = [];
  const constraints: MechanicalConstraint[] = [];

  for (const p of parts) {
    const pId = parentOf.get(p.id) ?? null;
    const parentPart = pId ? partMap.get(pId) ?? null : null;

    let pivotVec: THREE.Vector3;
    let jointType: JointType;
    let axis: AxisId;
    let minLimit: number;
    let maxLimit: number;

    if (p.hintPivot) {
      pivotVec = new THREE.Vector3(p.hintPivot.x, p.hintPivot.y, p.hintPivot.z);
    } else if (parentPart) {
      pivotVec = computeJointPivot(parentPart, p);
    } else {
      pivotVec = new THREE.Vector3(p.centroid.x, p.bbox.min.y, p.centroid.z);
    }

    if (p.hintJointType) {
      jointType = p.hintJointType;
      axis = p.hintAxis ?? 'Z';
      minLimit = p.hintMinLimit ?? (jointType === 'SLIDER' ? -0.5 : -90);
      maxLimit = p.hintMaxLimit ?? (jointType === 'SLIDER' ? 0.5 : 90);
    } else if (!parentPart) {
      jointType = 'FIXED';
      axis = 'Y';
      minLimit = 0;
      maxLimit = 0;
    } else {
      const inferred = inferJointSpec(parentPart, p);
      jointType = inferred.type;
      axis = inferred.axis;
      minLimit = inferred.minLimit;
      maxLimit = inferred.maxLimit;
    }

    segments.push({
      id: p.id,
      name: p.name,
      color: p.color,
      parentId: pId,
      vertexCount: p.vertexCount,
      triangleCount: p.triangleCount,
      bboxMin: toVec3(p.bbox.min),
      bboxMax: toVec3(p.bbox.max),
      centroid: toVec3(p.centroid),
      pivot: toVec3(pivotVec),
      visible: true,
      locked: false,
    });

    if (parentPart) {
      constraints.push({
        id: `jnt_${p.id}`,
        name: `${p.name} Joint`,
        segmentId: p.id,
        parentSegmentId: parentPart.id,
        type: jointType,
        axis,
        pivot: toVec3(pivotVec),
        minLimit,
        maxLimit,
        value: 0,
        valueSecondary: 0,
        motorEnabled: false,
        motorSpeed: 1.2,
        motorAmplitude: Math.min(45, (maxLimit - minLimit) * 0.4),
        stiffness: 12,
        damping: 0.82,
      });
    }
  }

  return {
    parts,
    segments,
    constraints,
    rootSegmentId: rootPart.id,
  };
}
