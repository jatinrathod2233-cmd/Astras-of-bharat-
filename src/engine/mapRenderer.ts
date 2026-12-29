import {
  ASHVA_STABLE_POS,
  BRIDGE_HALF_WIDTH,
  BRIDGE_Z_LIST,
  BUILDING_LOCATIONS,
  DEMON_VILLAGE_BLEND_RADIUS,
  DEMON_VILLAGE_CENTER_X,
  DEMON_VILLAGE_CENTER_Z,
  DEMON_VILLAGE_STRUCTURES,
  DEMON_VOLCANOES,
  getDemonZoneBlend,
  GIANT_BANYAN_TREES,
  groundHeightAt,
  WATERFALL_SKY_ISLANDS,
  HATHI_STABLE_POS,
  isInsideDemonVillage,
  PALACE_CORE_POS,
  PAVED_ROADS,
  ADIVASI_VILLAGE_CENTER_X,
  ADIVASI_VILLAGE_CENTER_Z,
  RISHI_VILLAGE_CENTER_X,
  RISHI_VILLAGE_CENTER_Z,
  riverCenterX,
  riverHalfWidth,
  SABHA_HALL_POS,
  SERVANT_QUARTERS_POS,
  SOUTH_HIMALAYA_PEAKS,
  STEPWELL_POS,
  TRAINING_GROUND_POS,
} from './worldData';
import { HANUMAN_ISLAND_SPEC } from './hanumanSanctuary';
import {
  VIRADHA_ARENA_X,
  VIRADHA_ARENA_Z,
  VIRADHA_PIT_X,
  VIRADHA_PIT_Z,
} from './rishiVillageViradha';

export interface MapViewportBounds {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

export type AtlasViewMode = 'REALM' | 'AYODHYA' | 'TAPOVAN' | 'EASTERN' | 'SOUTH_HIMALAYA';

export const ATLAS_VIEW_BOUNDS: Record<AtlasViewMode, MapViewportBounds> = {
  REALM: {
    minX: -560,
    maxX: 2960,
    minZ: -960,
    maxZ: 1460,
  },
  AYODHYA: {
    minX: -155,
    maxX: 155,
    minZ: -210,
    maxZ: 120,
  },
  TAPOVAN: {
    minX: RISHI_VILLAGE_CENTER_X - 180,
    maxX: RISHI_VILLAGE_CENTER_X + 180,
    minZ: RISHI_VILLAGE_CENTER_Z - 140,
    maxZ: RISHI_VILLAGE_CENTER_Z + 140,
  },
  EASTERN: {
    minX: 2160,
    maxX: 2880,
    minZ: -320,
    maxZ: 320,
  },
  SOUTH_HIMALAYA: {
    minX: -2000,
    maxX: 2100,
    minZ: 2150,
    maxZ: 4200,
  },
};

// Lightweight deterministic hash for organic parchment noise & forest clusters
function hash2(ix: number, iz: number): number {
  const n = Math.sin(ix * 127.1 + iz * 311.7) * 43758.5453123;
  return n - Math.floor(n);
}

interface TerrainColorRGB {
  r: number;
  g: number;
  b: number;
}

function mixRGB(a: TerrainColorRGB, b: TerrainColorRGB, t: number): TerrainColorRGB {
  const k = Math.max(0, Math.min(1, t));
  return {
    r: a.r + (b.r - a.r) * k,
    g: a.g + (b.g - a.g) * k,
    b: a.b + (b.b - a.b) * k,
  };
}

// Curated cartographic palette: warm sunlit sage plains, ochre frontier, slate-ivory Himalaya, muted basalt east
const COL_DEEP_VALLEY: TerrainColorRGB = { r: 44, g: 76, b: 48 };
const COL_PLAIN_SAGE: TerrainColorRGB = { r: 80, g: 112, b: 64 };
const COL_PLAIN_WARM: TerrainColorRGB = { r: 124, g: 132, b: 78 };
const COL_FOOTHILL_PINE: TerrainColorRGB = { r: 62, g: 94, b: 58 };
const COL_ALPINE_ROCK: TerrainColorRGB = { r: 132, g: 136, b: 132 };
const COL_SNOW_PEAK: TerrainColorRGB = { r: 235, g: 229, b: 214 };
const COL_STEPPE_OCHRE: TerrainColorRGB = { r: 150, g: 128, b: 84 };
const COL_VOLCANIC_ASH: TerrainColorRGB = { r: 88, g: 66, b: 58 };
const COL_VOLCANIC_CRUST: TerrainColorRGB = { r: 122, g: 74, b: 54 };
const COL_RIVER_BED: TerrainColorRGB = { r: 20, g: 82, b: 102 };
const COL_SAND_BANK: TerrainColorRGB = { r: 188, g: 164, b: 114 };

function biomeColor(wx: number, wz: number, elev: number): TerrainColorRGB {
  // Subtle organic grain
  const grain = (hash2(Math.floor(wx * 0.14), Math.floor(wz * 0.14)) - 0.5) * 0.08;

  // Riverbank sand transition
  if (wz >= -212) {
    const rcx = riverCenterX(wz);
    const rhw = riverHalfWidth(wz);
    const dist = Math.abs(wx - rcx);
    if (dist < rhw + 1.5) return COL_RIVER_BED;
    if (dist < rhw + 11) {
      const bankT = (dist - (rhw + 1.5)) / 9.5;
      const base = biomeBaseColor(wx, wz, elev, grain);
      return mixRGB(COL_SAND_BANK, base, bankT);
    }
  }

  return biomeBaseColor(wx, wz, elev, grain);
}

function biomeBaseColor(wx: number, wz: number, elev: number, grain: number): TerrainColorRGB {
  const demonBlend = getDemonZoneBlend(wx, wz);

  let base: TerrainColorRGB;
  if (elev < 0.8) {
    base = mixRGB(COL_DEEP_VALLEY, COL_PLAIN_SAGE, Math.max(0, (elev + 1.5) / 2.3));
  } else if (elev < 9) {
    base = mixRGB(COL_PLAIN_SAGE, COL_PLAIN_WARM, (elev - 0.8) / 8.2 + grain);
  } else if (elev < 24) {
    base = mixRGB(COL_FOOTHILL_PINE, COL_PLAIN_WARM, 0.25 + grain);
  } else if (elev < 42) {
    base = mixRGB(COL_FOOTHILL_PINE, COL_ALPINE_ROCK, (elev - 24) / 18);
  } else if (elev < 280) {
    base = mixRGB(COL_ALPINE_ROCK, COL_SNOW_PEAK, Math.min(1, (elev - 42) / 140));
  } else {
    base = mixRGB(COL_SNOW_PEAK, { r: 210, g: 234, b: 255 }, Math.min(0.75, (elev - 280) / 1800));
  }

  // Only the fixed Demon Village oval is volcanic; all other land stays normal green/golden meadow
  if (demonBlend > 0) {
    const volc = elev > 12 ? COL_VOLCANIC_CRUST : COL_VOLCANIC_ASH;
    base = mixRGB(base, volc, demonBlend * (elev > 30 ? 0.65 : 0.92));
  }

  return base;
}

const layerCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates and caches a high-detail cartographic base layer (relief hillshading,
 * contour lines, biome washes, riverbanks, forest tufts, roads, bridges, and footprints).
 */
export function getCachedAtlasBaseLayer(
  mode: AtlasViewMode,
  width: number,
  height: number
): HTMLCanvasElement {
  const key = `${mode}:${width}x${height}`;
  const existing = layerCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const b = ATLAS_VIEW_BOUNDS[mode];
  const spanX = b.maxX - b.minX;
  const spanZ = b.maxZ - b.minZ;
  const project = (wx: number, wz: number): [number, number] => [
    ((wx - b.minX) / spanX) * width,
    ((wz - b.minZ) / spanZ) * height,
  ];
  const pxPerMeter = width / spanX;

  // 1. Sample real 3D terrain heightfield onto lower-res grid for fast hillshading + contours
  const gw = mode === 'REALM' ? 280 : 220;
  const gh = Math.round((gw * height) / width);
  const heights = new Float32Array((gw + 1) * (gh + 1));

  for (let iy = 0; iy <= gh; iy++) {
    const wz = b.minZ + (iy / gh) * spanZ;
    for (let ix = 0; ix <= gw; ix++) {
      const wx = b.minX + (ix / gw) * spanX;
      heights[iy * (gw + 1) + ix] = groundHeightAt(wx, wz);
    }
  }

  // Render hillshaded relief ImageData
  const reliefCanvas = document.createElement('canvas');
  reliefCanvas.width = gw;
  reliefCanvas.height = gh;
  const rCtx = reliefCanvas.getContext('2d');
  if (rCtx) {
    const img = rCtx.createImageData(gw, gh);
    const data = img.data;
    const dxMeters = spanX / gw;
    const dzMeters = spanZ / gh;
    // Soft NW cartographic illumination
    const lx = -0.62;
    const ly = 0.65;
    const lz = -0.44;
    const reliefAmp = mode === 'REALM' ? 2.15 : 1.55;

    for (let iy = 0; iy < gh; iy++) {
      const wz = b.minZ + ((iy + 0.5) / gh) * spanZ;
      for (let ix = 0; ix < gw; ix++) {
        const wx = b.minX + ((ix + 0.5) / gw) * spanX;
        const hC = heights[iy * (gw + 1) + ix];
        const hE = heights[iy * (gw + 1) + Math.min(gw, ix + 1)];
        const hW = heights[iy * (gw + 1) + Math.max(0, ix - 1)];
        const hS = heights[Math.min(gh, iy + 1) * (gw + 1) + ix];
        const hN = heights[Math.max(0, iy - 1) * (gw + 1) + ix];

        const dHdx = ((hE - hW) / (2 * dxMeters)) * reliefAmp;
        const dHdz = ((hS - hN) / (2 * dzMeters)) * reliefAmp;
        const nx = -dHdx;
        const ny = 1.0;
        const nz = -dHdz;
        const invLen = 1 / Math.sqrt(nx * nx + ny * ny + nz * nz);
        const dot = (nx * lx + ny * ly + nz * lz) * invLen;
        const shade = Math.max(0.62, Math.min(1.22, 0.72 + dot * 0.48));

        const c = biomeColor(wx, wz, hC);
        const idx = (iy * gw + ix) * 4;
        data[idx] = Math.min(255, Math.max(0, c.r * shade));
        data[idx + 1] = Math.min(255, Math.max(0, c.g * shade));
        data[idx + 2] = Math.min(255, Math.max(0, c.b * shade));
        data[idx + 3] = 255;
      }
    }
    rCtx.putImageData(img, 0, 0);
    ctx.imageSmoothingEnabled = true;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(reliefCanvas, 0, 0, width, height);
  }

  // 2. Subtle warm vellum/atlas toning wash so gold lines & icons stay crisp
  const vellumGrad = ctx.createRadialGradient(
    width * 0.42,
    height * 0.5,
    width * 0.1,
    width * 0.5,
    height * 0.5,
    width * 0.75
  );
  vellumGrad.addColorStop(0, 'rgba(248, 236, 198, 0.05)');
  vellumGrad.addColorStop(1, 'rgba(14, 18, 22, 0.32)');
  ctx.fillStyle = vellumGrad;
  ctx.fillRect(0, 0, width, height);

  // 3. Delicate Topographic Contour Lines from sampled heightfield
  const cellW = width / gw;
  const cellH = height / gh;
  const minorStep = mode === 'REALM' ? 10 : 4;
  const majorStep = mode === 'REALM' ? 30 : 12;

  ctx.lineCap = 'round';
  for (let level = minorStep; level <= 90; level += minorStep) {
    const isMajor = level % majorStep === 0;
    ctx.strokeStyle = isMajor ? 'rgba(24, 20, 14, 0.24)' : 'rgba(28, 24, 16, 0.12)';
    ctx.lineWidth = isMajor ? 1.1 : 0.6;
    ctx.beginPath();
    for (let iy = 0; iy < gh; iy++) {
      for (let ix = 0; ix < gw; ix++) {
        const i0 = iy * (gw + 1) + ix;
        const h00 = heights[i0];
        const h10 = heights[i0 + 1];
        const h01 = heights[i0 + gw + 1];
        // Lightweight vertical & horizontal edge crossings keep frame generation ultra-fast
        const c00 = h00 >= level;
        if (c00 !== h10 >= level) {
          const t = (level - h00) / (h10 - h00 || 1e-4);
          const px = (ix + t) * cellW;
          const py = iy * cellH;
          ctx.moveTo(px - 0.6, py + cellH * 0.35);
          ctx.lineTo(px + 0.6, py - cellH * 0.35);
        }
        if (c00 !== h01 >= level) {
          const t = (level - h00) / (h01 - h00 || 1e-4);
          const px = ix * cellW;
          const py = (iy + t) * cellH;
          ctx.moveTo(px - cellW * 0.35, py);
          ctx.lineTo(px + cellW * 0.35, py);
        }
      }
    }
    ctx.stroke();
  }

  // 4. Hand-drawn miniature forest groves (deterministic clusters avoiding roads & river)
  const treeCount = mode === 'REALM' ? 240 : 120;
  for (let i = 0; i < treeCount; i++) {
    const u = hash2(i * 1.7 + 3, 9.1);
    const v = hash2(4.3, i * 2.3 + 11);
    const wx = b.minX + u * spanX;
    const wz = b.minZ + v * spanZ;
    // Skip road corridor, open river, and central palace plaza
    if (Math.abs(wz) < (mode === 'REALM' ? 32 : 11)) continue;
    if (wz >= -212 && Math.abs(wx - riverCenterX(wz)) < riverHalfWidth(wz) + 14) continue;
    if (Math.hypot(wx, wz + 75) < 58 && mode !== 'EASTERN') continue;
    if (Math.hypot(wx - RISHI_VILLAGE_CENTER_X, wz - RISHI_VILLAGE_CENTER_Z) < 115) continue;
    if (isInsideDemonVillage(wx, wz)) continue; // Keep fixed volcanic village core sparse

    const elev = groundHeightAt(wx, wz);
    if (elev > 34) continue;
    const [tx, ty] = project(wx, wz);
    const rad = (mode === 'REALM' ? 2.6 : 4.2) + hash2(i, 77) * (mode === 'REALM' ? 2.6 : 3.4);

    // Subtle soft ground shadow + layered olive canopy
    ctx.fillStyle = 'rgba(12, 22, 14, 0.28)';
    ctx.beginPath();
    ctx.arc(tx + 1.2, ty + 1.5, rad, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = elev > 14 ? 'rgba(42, 74, 48, 0.78)' : 'rgba(54, 92, 49, 0.72)';
    ctx.beginPath();
    ctx.arc(tx, ty, rad, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = 'rgba(124, 158, 86, 0.35)';
    ctx.beginPath();
    ctx.arc(tx - rad * 0.26, ty - rad * 0.26, rad * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }

  // 5. Volcanic Caldera Illustrations (Eastern Demon Mountains)
  for (const v of DEMON_VOLCANOES) {
    if (v.x < b.minX - 90 || v.x > b.maxX + 90 || v.z < b.minZ - 90 || v.z > b.maxZ + 90) continue;
    const [vx, vy] = project(v.x, v.z);
    const vr = Math.max(10, v.radius * pxPerMeter);

    // Radial basalt mountain cone
    const coneGrad = ctx.createRadialGradient(vx - vr * 0.15, vy - vr * 0.15, vr * 0.1, vx, vy, vr);
    coneGrad.addColorStop(0, '#2B181A');
    coneGrad.addColorStop(0.32, '#522C2A');
    coneGrad.addColorStop(0.75, '#4A3832');
    coneGrad.addColorStop(1, 'rgba(60, 44, 38, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.arc(vx, vy, vr, 0, Math.PI * 2);
    ctx.fill();

    // Fine slope hachure lines radiating from crater
    ctx.strokeStyle = 'rgba(24, 14, 14, 0.45)';
    ctx.lineWidth = 0.8;
    for (let a = 0; a < 14; a++) {
      const ang = (a / 14) * Math.PI * 2;
      ctx.beginPath();
      ctx.moveTo(vx + Math.cos(ang) * vr * 0.25, vy + Math.sin(ang) * vr * 0.25);
      ctx.lineTo(vx + Math.cos(ang) * vr * 0.78, vy + Math.sin(ang) * vr * 0.78);
      ctx.stroke();
    }

    // Glowing caldera magma core
    const lavaGrad = ctx.createRadialGradient(vx, vy, 0.5, vx, vy, vr * 0.24);
    lavaGrad.addColorStop(0, '#FFE08A');
    lavaGrad.addColorStop(0.45, '#F97316');
    lavaGrad.addColorStop(1, 'rgba(220, 38, 38, 0)');
    ctx.fillStyle = lavaGrad;
    ctx.beginPath();
    ctx.arc(vx, vy, vr * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }

  // 6. Crisp Survey Graticule & Coordinate Ticks
  const gridXStep = mode === 'REALM' ? 400 : 50;
  const gridZStep = mode === 'REALM' ? 200 : 50;
  ctx.strokeStyle = 'rgba(248, 232, 184, 0.11)';
  ctx.lineWidth = 0.8;
  ctx.setLineDash([4, 6]);
  for (let gx = Math.ceil(b.minX / gridXStep) * gridXStep; gx <= b.maxX; gx += gridXStep) {
    const [px] = project(gx, 0);
    ctx.beginPath();
    ctx.moveTo(px, 0);
    ctx.lineTo(px, height);
    ctx.stroke();
  }
  for (let gz = Math.ceil(b.minZ / gridZStep) * gridZStep; gz <= b.maxZ; gz += gridZStep) {
    const [, py] = project(0, gz);
    ctx.beginPath();
    ctx.moveTo(0, py);
    ctx.lineTo(width, py);
    ctx.stroke();
  }
  ctx.setLineDash([]);

  // 7. Continuous Unbroken Sarayu Nadi River Spline (True Variable Width, ends cleanly before South Himalaya)
  const rzStart = Math.max(-218, b.minZ - 20);
  const rzEnd = Math.min(2210, b.maxZ + 20);
  const rzStep = mode === 'REALM' || mode === 'SOUTH_HIMALAYA' ? 8 : 3;
  const leftBank: [number, number][] = [];
  const rightBank: [number, number][] = [];
  const centerLine: [number, number][] = [];
  const deepLeft: [number, number][] = [];
  const deepRight: [number, number][] = [];

  for (let rz = rzStart; rz <= rzEnd; rz += rzStep) {
    const cx = riverCenterX(rz);
    const hw = riverHalfWidth(rz);
    centerLine.push(project(cx, rz));
    leftBank.push(project(cx - hw - 1.5, rz));
    rightBank.push(project(cx + hw + 1.5, rz));
    deepLeft.push(project(cx - hw * 0.62, rz));
    deepRight.push(project(cx + hw * 0.62, rz));
  }

  if (centerLine.length > 2) {
    const traceRibbon = (l: [number, number][], r: [number, number][]) => {
      ctx.beginPath();
      ctx.moveTo(l[0][0], l[0][1]);
      for (let i = 1; i < l.length; i++) ctx.lineTo(l[i][0], l[i][1]);
      for (let i = r.length - 1; i >= 0; i--) ctx.lineTo(r[i][0], r[i][1]);
      ctx.closePath();
    };

    // Dark river bank rim
    ctx.strokeStyle = 'rgba(26, 48, 42, 0.55)';
    ctx.lineWidth = mode === 'REALM' ? 3 : 4;
    traceRibbon(leftBank, rightBank);
    ctx.stroke();

    // Shallow turquoise water ribbon
    ctx.fillStyle = '#2B9EB3';
    traceRibbon(leftBank, rightBank);
    ctx.fill();

    // Deep sapphire inner channel
    ctx.fillStyle = '#156A8A';
    traceRibbon(deepLeft, deepRight);
    ctx.fill();

    // Sunlit ripple specular highlight
    ctx.strokeStyle = 'rgba(202, 240, 248, 0.55)';
    ctx.lineWidth = mode === 'REALM' ? 1.2 : 1.8;
    ctx.setLineDash(mode === 'REALM' ? [8, 12] : [14, 18]);
    ctx.beginPath();
    ctx.moveTo(centerLine[0][0], centerLine[0][1]);
    for (let i = 1; i < centerLine.length; i++) {
      ctx.lineTo(centerLine[i][0], centerLine[i][1]);
    }
    ctx.stroke();
    ctx.setLineDash([]);

    // Sacred Himalayan Mountain Fountain plunge pool at z = -212 if visible
    if (b.minZ <= -195) {
      const [hx, hy] = project(riverCenterX(-212), -212);
      const springR = mode === 'REALM' ? 14 : 24;
      const springGrad = ctx.createRadialGradient(hx, hy, 1, hx, hy, springR);
      springGrad.addColorStop(0, '#FFFFFF');
      springGrad.addColorStop(0.32, '#BAE6FD');
      springGrad.addColorStop(0.68, '#2B9EB3');
      springGrad.addColorStop(1, 'rgba(43,158,179,0)');
      ctx.fillStyle = springGrad;
      ctx.beginPath();
      ctx.arc(hx, hy, springR, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = 'rgba(240, 249, 255, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(hx, hy, springR * 0.56, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  // 8. Real Road Network (Cased sandstone royal highways + avenues)
  for (const r of PAVED_ROADS) {
    let x0: number, z0: number, x1: number, z1: number;
    if (r.axis === 'X') {
      x0 = r.minSpan;
      x1 = r.maxSpan;
      z0 = r.fixedCoord;
      z1 = r.fixedCoord;
    } else {
      x0 = r.fixedCoord;
      x1 = r.fixedCoord;
      z0 = r.minSpan;
      z1 = r.maxSpan;
    }
    const [px0, py0] = project(x0, z0);
    const [px1, py1] = project(x1, z1);
    const roadPx = Math.max(mode === 'REALM' ? 3.2 : 5, r.halfWidth * 2 * pxPerMeter);

    // Outer dark umber casing
    ctx.strokeStyle = 'rgba(42, 30, 18, 0.72)';
    ctx.lineWidth = roadPx + 2.4;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px0, py0);
    ctx.lineTo(px1, py1);
    ctx.stroke();

    // Sandstone paved surface
    ctx.strokeStyle = r.id === 'EW_HIGHWAY' ? '#E4C585' : '#D5B87B';
    ctx.lineWidth = roadPx;
    ctx.beginPath();
    ctx.moveTo(px0, py0);
    ctx.lineTo(px1, py1);
    ctx.stroke();

    // Subtle centerline milestone stitch for primary highway
    if (r.id === 'EW_HIGHWAY') {
      ctx.strokeStyle = 'rgba(110, 74, 32, 0.45)';
      ctx.lineWidth = 0.9;
      ctx.setLineDash([6, 8]);
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.lineTo(px1, py1);
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  // Stone Arch Bridges over the Sarayu River
  for (const bz of BRIDGE_Z_LIST) {
    if (bz < b.minZ - 20 || bz > b.maxZ + 20) continue;
    const rcx = riverCenterX(bz);
    const rhw = riverHalfWidth(bz);
    const [bx0, by0] = project(rcx - rhw - 4, bz);
    const [bx1, by1] = project(rcx + rhw + 4, bz);
    const bw = Math.max(6, BRIDGE_HALF_WIDTH * 2 * pxPerMeter);
    ctx.strokeStyle = '#3B2814';
    ctx.lineWidth = bw + 3;
    ctx.lineCap = 'butt';
    ctx.beginPath();
    ctx.moveTo(bx0, by0);
    ctx.lineTo(bx1, by1);
    ctx.stroke();
    ctx.strokeStyle = '#F2DDA8';
    ctx.lineWidth = bw;
    ctx.beginPath();
    ctx.moveTo(bx0, by0);
    ctx.lineTo(bx1, by1);
    ctx.stroke();
    // Parapet rails
    ctx.strokeStyle = '#8C5E26';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx0, by0 - bw * 0.5);
    ctx.lineTo(bx1, by1 - bw * 0.5);
    ctx.moveTo(bx0, by0 + bw * 0.5);
    ctx.lineTo(bx1, by1 + bw * 0.5);
    ctx.stroke();
  }

  // 9. Exact Architectural Footprints (Ayodhya + Eastern Outpost)
  const drawRectPlan = (
    wx: number,
    wz: number,
    halfW: number,
    halfD: number,
    fill: string,
    stroke: string,
    minPx = 4
  ) => {
    if (wx < b.minX - 60 || wx > b.maxX + 60 || wz < b.minZ - 60 || wz > b.maxZ + 60) return;
    const [px, py] = project(wx, wz);
    const rw = Math.max(minPx, halfW * 2 * pxPerMeter);
    const rd = Math.max(minPx, halfD * 2 * pxPerMeter);
    ctx.fillStyle = 'rgba(12, 10, 8, 0.35)';
    ctx.fillRect(px - rw / 2 + 1.5, py - rd / 2 + 1.5, rw, rd);
    ctx.fillStyle = fill;
    ctx.strokeStyle = stroke;
    ctx.lineWidth = 1.2;
    ctx.fillRect(px - rw / 2, py - rd / 2, rw, rd);
    ctx.strokeRect(px - rw / 2, py - rd / 2, rw, rd);
  };

  // Mahadev Central Plaza roundabout ring
  {
    const [px, py] = project(0, 0);
    const rad = Math.max(5, 16 * pxPerMeter);
    ctx.fillStyle = 'rgba(229, 200, 134, 0.85)';
    ctx.strokeStyle = '#6E4C20';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(px, py, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#B8762E';
    ctx.beginPath();
    ctx.arc(px, py, Math.max(2, rad * 0.28), 0, Math.PI * 2);
    ctx.fill();
  }

  // Seven-story Royal Palace (layered stepped courtyard)
  drawRectPlan(PALACE_CORE_POS.x, PALACE_CORE_POS.z, 26, 20, '#9E3E2A', '#F6D379', 9);
  drawRectPlan(PALACE_CORE_POS.x, PALACE_CORE_POS.z, 17, 13, '#C75832', '#FBE39C', 6);
  drawRectPlan(PALACE_CORE_POS.x, PALACE_CORE_POS.z, 8, 6, '#F5C557', '#FFF6DC', 3);

  // Sabha Hall, Training Grounds, Stables, Servant Quarters
  drawRectPlan(SABHA_HALL_POS.x, SABHA_HALL_POS.z, 14, 9, '#C28B44', '#F8E3A3', 6);
  drawRectPlan(TRAINING_GROUND_POS.x, TRAINING_GROUND_POS.z, 14, 12, '#8F7B55', '#E8D5A0', 5);
  drawRectPlan(HATHI_STABLE_POS.x, HATHI_STABLE_POS.z, 9, 7, '#7A5438', '#D9B97E', 4);
  drawRectPlan(ASHVA_STABLE_POS.x, ASHVA_STABLE_POS.z, 9, 6, '#7A5438', '#D9B97E', 4);
  drawRectPlan(SERVANT_QUARTERS_POS.x, SERVANT_QUARTERS_POS.z, 9, 7, '#996D45', '#D9B97E', 4);

  // Surya-Kund Terraced Stepwell (concentric azure pool)
  if (
    STEPWELL_POS.x >= b.minX - 40 &&
    STEPWELL_POS.x <= b.maxX + 40 &&
    STEPWELL_POS.z >= b.minZ - 40 &&
    STEPWELL_POS.z <= b.maxZ + 40
  ) {
    const [sx, sy] = project(STEPWELL_POS.x, STEPWELL_POS.z);
    const outer = Math.max(7, 13 * pxPerMeter);
    ctx.fillStyle = '#B89B6E';
    ctx.strokeStyle = '#523C22';
    ctx.lineWidth = 1;
    ctx.fillRect(sx - outer, sy - outer, outer * 2, outer * 2);
    ctx.strokeRect(sx - outer, sy - outer, outer * 2, outer * 2);
    ctx.fillStyle = '#D7C093';
    ctx.fillRect(sx - outer * 0.72, sy - outer * 0.72, outer * 1.44, outer * 1.44);
    ctx.fillStyle = '#1E7EA6';
    ctx.fillRect(sx - outer * 0.44, sy - outer * 0.44, outer * 0.88, outer * 0.88);
  }

  // Temples & Bazaar Pavilions
  for (const bl of BUILDING_LOCATIONS) {
    if (bl.type === 'TEMPLE') {
      drawRectPlan(bl.x, bl.z, 6.5 * bl.scale, 6.5 * bl.scale, '#D97706', '#FEF3C7', 4.5);
    } else {
      drawRectPlan(bl.x, bl.z, 7.2 * bl.scale, 5.2 * bl.scale, '#A86942', '#F1D49B', 3.5);
    }
  }

  // 20 Colossal Sacred Banyan Trees (Vat Vriksha) rendered as distinct emerald crowns
  for (const bt of GIANT_BANYAN_TREES) {
    if (bt.x < b.minX - 40 || bt.x > b.maxX + 40 || bt.z < b.minZ - 40 || bt.z > b.maxZ + 40) continue;
    const [tx, ty] = project(bt.x, bt.z);
    const rad = Math.max(mode === 'REALM' ? 5.2 : 10, 19 * bt.scale * pxPerMeter);
    ctx.fillStyle = 'rgba(10, 20, 10, 0.38)';
    ctx.beginPath();
    ctx.arc(tx + 1.5, ty + 2, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2E7D32';
    ctx.strokeStyle = '#C7E8A1';
    ctx.lineWidth = mode === 'REALM' ? 1.0 : 1.5;
    ctx.beginPath();
    ctx.arc(tx, ty, rad, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#66BB6A';
    ctx.beginPath();
    ctx.arc(tx - rad * 0.2, ty - rad * 0.2, rad * 0.52, 0, Math.PI * 2);
    ctx.fill();
  }

  // 11 Floating Waterfall Sky Islands (cyan mist halo + gleaming diamond crest)
  for (const isl of WATERFALL_SKY_ISLANDS) {
    if (isl.x < b.minX - 40 || isl.x > b.maxX + 40 || isl.z < b.minZ - 40 || isl.z > b.maxZ + 40) continue;
    const [ix, iy] = project(isl.x, isl.z);
    const sz = mode === 'REALM' ? 5.2 : 8.5;
    ctx.fillStyle = 'rgba(56, 189, 248, 0.28)';
    ctx.beginPath();
    ctx.arc(ix, iy, sz * 1.65, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#0EA5E9';
    ctx.strokeStyle = '#E0F2FE';
    ctx.lineWidth = 1.25;
    ctx.beginPath();
    ctx.moveTo(ix, iy - sz);
    ctx.lineTo(ix + sz * 0.88, iy);
    ctx.lineTo(ix, iy + sz);
    ctx.lineTo(ix - sz * 0.88, iy);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
  }

  // Fixed Demon Village Boundary Ring + Citadel, Watchtowers & Huts
  {
    const [dx, dy] = project(DEMON_VILLAGE_CENTER_X, DEMON_VILLAGE_CENTER_Z);
    const zoneR = DEMON_VILLAGE_BLEND_RADIUS * pxPerMeter;
    const campGrad = ctx.createRadialGradient(dx, dy, 2, dx, dy, zoneR);
    campGrad.addColorStop(0, 'rgba(180, 48, 48, 0.22)');
    campGrad.addColorStop(0.75, 'rgba(140, 38, 38, 0.14)');
    campGrad.addColorStop(1, 'rgba(140, 38, 38, 0)');
    ctx.fillStyle = campGrad;
    ctx.beginPath();
    ctx.arc(dx, dy, zoneR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(251, 113, 133, 0.65)';
    ctx.lineWidth = 1.6;
    ctx.setLineDash([7, 6]);
    ctx.beginPath();
    ctx.arc(dx, dy, zoneR, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);
  }
  // Rishi Village (Tapovan) Clearing, Kutiyas, Sacred Yagya Kund, Viradha Boss Arena & Burial Pit
  if (
    RISHI_VILLAGE_CENTER_X >= b.minX - 180 &&
    RISHI_VILLAGE_CENTER_X <= b.maxX + 180 &&
    RISHI_VILLAGE_CENTER_Z >= b.minZ - 180 &&
    RISHI_VILLAGE_CENTER_Z <= b.maxZ + 180
  ) {
    // Soft forest trail linking Tapovan north toward the Royal Highway
    const [trail0x, trail0y] = project(RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z - 76);
    const [trail1x, trail1y] = project(RISHI_VILLAGE_CENTER_X, 0);
    if (mode === 'REALM' || mode === 'TAPOVAN') {
      ctx.strokeStyle = 'rgba(220, 198, 138, 0.42)';
      ctx.lineWidth = mode === 'TAPOVAN' ? 5 : 2.2;
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(trail0x, trail0y);
      ctx.lineTo(trail1x, trail1y);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    const [rx, ry] = project(RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z);
    const ashramR = Math.max(mode === 'REALM' ? 18 : 42, 82 * pxPerMeter);
    const groveGrad = ctx.createRadialGradient(rx, ry, 2, rx, ry, ashramR);
    groveGrad.addColorStop(0, 'rgba(52, 211, 153, 0.28)');
    groveGrad.addColorStop(0.75, 'rgba(16, 185, 129, 0.16)');
    groveGrad.addColorStop(1, 'rgba(16, 185, 129, 0)');
    ctx.fillStyle = groveGrad;
    ctx.beginPath();
    ctx.arc(rx, ry, ashramR, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(110, 231, 183, 0.72)';
    ctx.lineWidth = mode === 'TAPOVAN' ? 2.0 : 1.3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.arc(rx, ry, ashramR * 0.85, 0, Math.PI * 2);
    ctx.stroke();
    ctx.setLineDash([]);

    // Ashram kutiyas arranged in two concentric rings around the Yagya Kund
    const hutRingR = mode === 'TAPOVAN' ? 42 : 42;
    const hutCount = mode === 'TAPOVAN' ? 12 : 8;
    for (let i = 0; i < hutCount; i++) {
      const ang = (i / hutCount) * Math.PI * 2 + 0.25;
      const hx = RISHI_VILLAGE_CENTER_X + Math.cos(ang) * hutRingR;
      const hz = RISHI_VILLAGE_CENTER_Z - 6 + Math.sin(ang) * (hutRingR * 0.78);
      if (hz > RISHI_VILLAGE_CENTER_Z + 10) continue; // Keep south side open for Viradha Arena
      drawRectPlan(hx, hz, 4.2, 3.6, '#A16207', '#FDE68A', mode === 'TAPOVAN' ? 6 : 3);
    }

    // Glowing Sacred Yagya Kund at Tapovan center
    const ykR = Math.max(3.5, 6 * pxPerMeter);
    ctx.fillStyle = '#F59E0B';
    ctx.strokeStyle = '#FFFBEB';
    ctx.lineWidth = 1.2;
    ctx.fillRect(rx - ykR, ry - ykR, ykR * 2, ykR * 2);
    ctx.strokeRect(rx - ykR, ry - ykR, ykR * 2, ykR * 2);
    ctx.fillStyle = '#FEF08A';
    ctx.beginPath();
    ctx.arc(rx, ry, ykR * 0.45, 0, Math.PI * 2);
    ctx.fill();

    // Viradha Boss Arena (crimson-amber ring)
    const [ax, ay] = project(VIRADHA_ARENA_X, VIRADHA_ARENA_Z);
    const arenaR = Math.max(mode === 'REALM' ? 7 : 18, 18 * pxPerMeter);
    ctx.fillStyle = 'rgba(225, 29, 72, 0.16)';
    ctx.beginPath();
    ctx.arc(ax, ay, arenaR, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(251, 113, 133, 0.85)';
    ctx.lineWidth = mode === 'TAPOVAN' ? 2.0 : 1.2;
    ctx.beginPath();
    ctx.arc(ax, ay, arenaR, 0, Math.PI * 2);
    ctx.stroke();

    // Viradha Earth Pit ("khadda")
    drawRectPlan(VIRADHA_PIT_X, VIRADHA_PIT_Z, 5.5, 3.5, '#29150E', '#F97316', mode === 'TAPOVAN' ? 7 : 3);
  }

  // Hanuman 2 km Floating Sky Island (translucent sky plateau ribbon above the Royal Highway)
  if (mode === 'REALM' || mode === 'EASTERN') {
    const [hx0, hy0] = project(
      HANUMAN_ISLAND_SPEC.centerX - HANUMAN_ISLAND_SPEC.halfLenX * 0.85,
      HANUMAN_ISLAND_SPEC.centerZ + 95
    );
    const [hx1, hy1] = project(
      HANUMAN_ISLAND_SPEC.centerX + HANUMAN_ISLAND_SPEC.halfLenX * 0.85,
      HANUMAN_ISLAND_SPEC.centerZ + 95
    );
    const deckH = Math.max(10, 42 * pxPerMeter);
    ctx.fillStyle = 'rgba(56, 189, 248, 0.14)';
    ctx.strokeStyle = 'rgba(186, 230, 253, 0.72)';
    ctx.lineWidth = 1.4;
    ctx.setLineDash([8, 5]);
    ctx.beginPath();
    ctx.roundRect(hx0, hy0 - deckH / 2, hx1 - hx0, deckH, deckH * 0.48);
    ctx.fill();
    ctx.stroke();
    ctx.setLineDash([]);
    // Golden temple crest at island center
    const [hcx, hcy] = project(HANUMAN_ISLAND_SPEC.centerX, HANUMAN_ISLAND_SPEC.centerZ + 95);
    ctx.fillStyle = '#FCD34D';
    ctx.beginPath();
    ctx.moveTo(hcx, hcy - 5);
    ctx.lineTo(hcx + 5, hcy);
    ctx.lineTo(hcx, hcy + 5);
    ctx.lineTo(hcx - 5, hcy);
    ctx.closePath();
    ctx.fill();
  }

  for (const st of DEMON_VILLAGE_STRUCTURES) {
    if (st.kind === 'CITADEL') {
      drawRectPlan(st.x, st.z, 15 * st.scale, 13 * st.scale, '#5C1E26', '#F59E0B', 7);
      drawRectPlan(st.x, st.z, 7 * st.scale, 6 * st.scale, '#991B1B', '#FCD34D', 3.5);
    } else if (st.kind === 'TOWER') {
      drawRectPlan(st.x, st.z, 5.5 * st.scale, 5.5 * st.scale, '#422026', '#FB7185', 4);
    } else {
      drawRectPlan(st.x, st.z, 5.2 * st.scale, 4.4 * st.scale, '#4B322C', '#D97757', 3.5);
    }
  }

  // 10. Italic Serif Geographic Region Labels directly etched into terrain
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  const drawRegionLabel = (
    text: string,
    wx: number,
    wz: number,
    sizePx: number,
    color = 'rgba(255, 245, 218, 0.62)',
    angle = 0
  ) => {
    if (wx < b.minX + 20 || wx > b.maxX - 20 || wz < b.minZ + 20 || wz > b.maxZ - 20) return;
    const [lx, ly] = project(wx, wz);
    ctx.save();
    ctx.translate(lx, ly);
    ctx.rotate(angle);
    ctx.font = `italic 600 ${sizePx}px "Source Serif 4", Georgia, serif`;
    ctx.fillStyle = 'rgba(12, 16, 20, 0.55)';
    ctx.fillText(text, 1, 1.5);
    ctx.fillStyle = color;
    ctx.fillText(text, 0, 0);
    ctx.restore();
  };

  if (mode === 'REALM') {
    drawRegionLabel('H I M A L A Y A   R A N G E S', 260, -760, 15, 'rgba(241, 245, 249, 0.72)');
    drawRegionLabel('Kosala Plains', 460, 320, 15, 'rgba(247, 236, 198, 0.56)');
    drawRegionLabel('Royal Highway · 2.5 km', 1240, -56, 12, 'rgba(248, 224, 158, 0.64)');
    drawRegionLabel('Hanuman Sky Island (175m↑)', HANUMAN_ISLAND_SPEC.centerX, HANUMAN_ISLAND_SPEC.centerZ + 178, 11, 'rgba(186, 230, 253, 0.88)');
    drawRegionLabel('Tapovan · Rishi Ashram', RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z + 135, 13, 'rgba(167, 243, 208, 0.88)');
    drawRegionLabel('Adivasi Gram (20 Huts)', ADIVASI_VILLAGE_CENTER_X, ADIVASI_VILLAGE_CENTER_Z + 125, 12, 'rgba(253, 214, 138, 0.9)');
    drawRegionLabel('Sarayu Nadi', riverCenterX(620) + 135, 620, 12, 'rgba(186, 230, 253, 0.82)', -0.24);
    drawRegionLabel('Ashlands', 2660, 250, 13, 'rgba(253, 186, 158, 0.56)');
  } else if (mode === 'AYODHYA') {
    drawRegionLabel('Royal Palace Precinct', 0, -148, 12, 'rgba(253, 230, 138, 0.82)');
    drawRegionLabel('Sarayu Ghats', riverCenterX(45) + 4, 45, 11, 'rgba(186, 230, 253, 0.88)', -1.48);
    drawRegionLabel('Panchavati Grove', -102, -16, 11, 'rgba(220, 238, 192, 0.74)');
    drawRegionLabel('South Bazaar', 0, 88, 11, 'rgba(247, 236, 198, 0.74)');
  } else if (mode === 'TAPOVAN') {
    drawRegionLabel('Yagya Kund & Kutiyas', RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z - 64, 13, 'rgba(253, 230, 138, 0.88)');
    drawRegionLabel('Viradha Boss Arena', VIRADHA_ARENA_X, VIRADHA_ARENA_Z - 26, 12, 'rgba(254, 202, 202, 0.92)');
    drawRegionLabel('Earth Pit (Burial Site)', VIRADHA_PIT_X, VIRADHA_PIT_Z + 22, 11, 'rgba(253, 186, 116, 0.88)');
    drawRegionLabel('Trail to Ayodhya Highway ↑', RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z - 110, 11, 'rgba(247, 236, 198, 0.72)');
  } else if (mode === 'EASTERN') {
    drawRegionLabel('Demon Village Outpost', 2500, -96, 13, 'rgba(254, 202, 202, 0.8)');
    drawRegionLabel('Volcanic Ridge', 2630, 10, 11, 'rgba(253, 186, 116, 0.76)', -1.35);
    drawRegionLabel('Frontier Torana Road', 2280, -32, 11, 'rgba(248, 224, 158, 0.72)');
  } else {
    drawRegionLabel('S O U T H E R N   H I M A L A Y A S   ·   B L I Z Z A R D   Z O N E', 50, 2340, 14, 'rgba(224, 242, 254, 0.88)');
    for (const pk of SOUTH_HIMALAYA_PEAKS) {
      if (!pk.isMain) continue;
      const [px, py] = project(pk.x, pk.z);
      ctx.fillStyle = pk.height > 1500 ? '#F97316' : '#38BDF8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(px, py - 9);
      ctx.lineTo(px + 9, py + 7);
      ctx.lineTo(px - 9, py + 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      drawRegionLabel(pk.name, pk.x, pk.z + 110, 12, 'rgba(255, 255, 255, 0.94)');
    }
  }

  // 11. Subtle double hairline border & ornate gold corner brackets etched inside the canvas
  ctx.strokeStyle = 'rgba(240, 199, 104, 0.32)';
  ctx.lineWidth = 1.2;
  ctx.strokeRect(10, 10, width - 20, height - 20);
  ctx.strokeStyle = 'rgba(240, 199, 104, 0.16)';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(15, 15, width - 30, height - 30);

  // Corner L-ornaments
  const cl = 18;
  ctx.strokeStyle = 'rgba(246, 205, 106, 0.72)';
  ctx.lineWidth = 2;
  const corners: [number, number, number, number][] = [
    [10, 10, 1, 1],
    [width - 10, 10, -1, 1],
    [10, height - 10, 1, -1],
    [width - 10, height - 10, -1, -1],
  ];
  for (const [cx, cy, dx, dy] of corners) {
    ctx.beginPath();
    ctx.moveTo(cx + dx * cl, cy);
    ctx.lineTo(cx, cy);
    ctx.lineTo(cx, cy + dy * cl);
    ctx.stroke();
  }

  // 12. Hand-drawn 8-point Compass Rose in Top-Right inside margin
  drawCompassRose(ctx, width - 56, 56, 26);

  // 13. Accurate Cartographic Distance Scale Bar (Bottom Center-Right)
  const scaleMeters = mode === 'REALM' || mode === 'SOUTH_HIMALAYA' ? 500 : mode === 'EASTERN' || mode === 'TAPOVAN' ? 100 : 50;
  const scalePx = scaleMeters * pxPerMeter;
  const sx1 = width - 28;
  const sx0 = sx1 - scalePx;
  const sy = height - 42;
  ctx.fillStyle = 'rgba(10, 14, 20, 0.65)';
  ctx.fillRect(sx0 - 10, sy - 16, scalePx + 20, 26);
  ctx.strokeStyle = 'rgba(245, 205, 112, 0.45)';
  ctx.lineWidth = 1;
  ctx.strokeRect(sx0 - 10, sy - 16, scalePx + 20, 26);

  // Alternating black/gold bar
  ctx.fillStyle = '#F5CD70';
  ctx.fillRect(sx0, sy - 2, scalePx * 0.5, 4);
  ctx.fillStyle = '#1E2532';
  ctx.fillRect(sx0 + scalePx * 0.5, sy - 2, scalePx * 0.5, 4);
  ctx.strokeStyle = '#F5CD70';
  ctx.lineWidth = 0.8;
  ctx.strokeRect(sx0, sy - 2, scalePx, 4);

  ctx.font = '600 9.5px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = '#F7EED6';
  ctx.textAlign = 'left';
  ctx.fillText('0', sx0, sy - 8);
  ctx.textAlign = 'center';
  ctx.fillText(`${scaleMeters / 2}m`, sx0 + scalePx * 0.5, sy - 8);
  ctx.textAlign = 'right';
  ctx.fillText(`${scaleMeters}m`, sx1, sy - 8);

  // 14. Coordinate Axis Ticks along top edge
  ctx.font = '500 9px "JetBrains Mono", ui-monospace, monospace';
  ctx.fillStyle = 'rgba(245, 224, 172, 0.56)';
  ctx.textAlign = 'center';
  for (let gx = Math.ceil(b.minX / gridXStep) * gridXStep; gx <= b.maxX; gx += gridXStep) {
    const [px] = project(gx, 0);
    if (px < 46 || px > width - 98) continue;
    ctx.fillText(`${gx}m`, px, 23);
  }

  layerCache.set(key, canvas);
  return canvas;
}

function drawCompassRose(ctx: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Subtle dark frosted disc backing
  ctx.fillStyle = 'rgba(11, 15, 22, 0.72)';
  ctx.beginPath();
  ctx.arc(0, 0, r + 9, 0, Math.PI * 2);
  ctx.fill();

  ctx.strokeStyle = 'rgba(245, 205, 112, 0.55)';
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.arc(0, 0, r + 4, 0, Math.PI * 2);
  ctx.stroke();

  ctx.strokeStyle = 'rgba(245, 205, 112, 0.25)';
  ctx.beginPath();
  ctx.arc(0, 0, r - 4, 0, Math.PI * 2);
  ctx.stroke();

  // Diagonal minor points (NE, SE, SW, NW)
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate(Math.PI / 4 + (i * Math.PI) / 2);
    ctx.fillStyle = '#C99A42';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.74);
    ctx.lineTo(r * 0.14, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = '#6B4F20';
    ctx.beginPath();
    ctx.moveTo(0, -r * 0.74);
    ctx.lineTo(-r * 0.14, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  // Cardinal major points (N, E, S, W)
  for (let i = 0; i < 4; i++) {
    ctx.save();
    ctx.rotate((i * Math.PI) / 2);
    ctx.fillStyle = i === 0 ? '#F97316' : '#F6D379';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(r * 0.2, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = i === 0 ? '#B45309' : '#8A6627';
    ctx.beginPath();
    ctx.moveTo(0, -r);
    ctx.lineTo(-r * 0.2, 0);
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  ctx.fillStyle = '#FFF6DC';
  ctx.beginPath();
  ctx.arc(0, 0, 2.4, 0, Math.PI * 2);
  ctx.fill();

  ctx.font = '700 8.5px "Cinzel", Georgia, serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#FCD34D';
  ctx.fillText('N', 0, -r - 12);
  ctx.fillStyle = 'rgba(247,238,214,0.82)';
  ctx.fillText('S', 0, r + 12);
  ctx.fillText('E', r + 12, 0);
  ctx.fillText('W', -r - 12, 0);

  ctx.restore();
}

export type MapLayerStyle = 'TERRAIN' | 'CLEAN';

export const FULL_WORLD_BOUNDS: MapViewportBounds = {
  minX: -2200,
  maxX: 3400,
  minZ: -1200,
  maxZ: 4200,
};

const slippyCache = new Map<string, HTMLCanvasElement>();

/**
 * Renders a borderless continuous terrain relief bitmap for Google Maps-style
 * pan/zoom viewports (with zero baked UI chrome, compass, or borders so vector
 * roads, rivers, buildings, and pins stay razor-sharp at every zoom level).
 */
export function getCachedSlippyTerrainTile(
  style: MapLayerStyle = 'TERRAIN',
  bounds: MapViewportBounds = FULL_WORLD_BOUNDS,
  gridW = 240,
  gridH = 230
): HTMLCanvasElement {
  const key = `slippy:${style}:${bounds.minX}:${bounds.maxX}:${bounds.minZ}:${bounds.maxZ}:${gridW}x${gridH}`;
  const existing = slippyCache.get(key);
  if (existing) return existing;

  const canvas = document.createElement('canvas');
  canvas.width = gridW;
  canvas.height = gridH;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const spanX = bounds.maxX - bounds.minX;
  const spanZ = bounds.maxZ - bounds.minZ;
  const heights = new Float32Array((gridW + 1) * (gridH + 1));

  for (let iy = 0; iy <= gridH; iy++) {
    const wz = bounds.minZ + (iy / gridH) * spanZ;
    for (let ix = 0; ix <= gridW; ix++) {
      const wx = bounds.minX + (ix / gridW) * spanX;
      heights[iy * (gridW + 1) + ix] = groundHeightAt(wx, wz);
    }
  }

  const img = ctx.createImageData(gridW, gridH);
  const data = img.data;
  const dxMeters = spanX / gridW;
  const dzMeters = spanZ / gridH;
  const lx = -0.62;
  const ly = 0.65;
  const lz = -0.44;

  for (let iy = 0; iy < gridH; iy++) {
    const wz = bounds.minZ + ((iy + 0.5) / gridH) * spanZ;
    for (let ix = 0; ix < gridW; ix++) {
      const wx = bounds.minX + ((ix + 0.5) / gridW) * spanX;
      const hC = heights[iy * (gridW + 1) + ix];
      const hE = heights[iy * (gridW + 1) + Math.min(gridW, ix + 1)];
      const hW = heights[iy * (gridW + 1) + Math.max(0, ix - 1)];
      const hS = heights[Math.min(gridH, iy + 1) * (gridW + 1) + ix];
      const hN = heights[Math.max(0, iy - 1) * (gridW + 1) + ix];

      let col: TerrainColorRGB;
      if (style === 'CLEAN') {
        const demonBlend = getDemonZoneBlend(wx, wz);
        if (wz >= -212 && wz <= 2215 && Math.abs(wx - riverCenterX(wz)) < riverHalfWidth(wz) + 2) {
          col = { r: 162, g: 214, b: 238 };
        } else if (demonBlend > 0.25) {
          col = mixRGB({ r: 222, g: 226, b: 220 }, { r: 204, g: 174, b: 170 }, demonBlend);
        } else if (hC > 95) {
          col = { r: 232, g: 236, b: 238 };
        } else if (hC > 22) {
          col = { r: 205, g: 222, b: 196 };
        } else {
          col = { r: 224, g: 232, b: 216 };
        }
        // Subtle hillshade hint even in Clean Google-Maps vector mode
        const dHdx = ((hE - hW) / (2 * dxMeters)) * 0.9;
        const dHdz = ((hS - hN) / (2 * dzMeters)) * 0.9;
        const nx = -dHdx;
        const nz = -dHdz;
        const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        const dot = (nx * lx + ly + nz * lz) * inv;
        const s = 0.88 + dot * 0.16;
        col = { r: col.r * s, g: col.g * s, b: col.b * s };
      } else {
        const dHdx = ((hE - hW) / (2 * dxMeters)) * 2.0;
        const dHdz = ((hS - hN) / (2 * dzMeters)) * 2.0;
        const nx = -dHdx;
        const nz = -dHdz;
        const inv = 1 / Math.sqrt(nx * nx + 1 + nz * nz);
        const dot = (nx * lx + ly + nz * lz) * inv;
        const shade = Math.max(0.62, Math.min(1.22, 0.72 + dot * 0.48));
        const base = biomeColor(wx, wz, hC);
        col = { r: base.r * shade, g: base.g * shade, b: base.b * shade };
      }

      const idx = (iy * gridW + ix) * 4;
      data[idx] = Math.min(255, Math.max(0, col.r));
      data[idx + 1] = Math.min(255, Math.max(0, col.g));
      data[idx + 2] = Math.min(255, Math.max(0, col.b));
      data[idx + 3] = 255;
    }
  }

  ctx.putImageData(img, 0, 0);
  slippyCache.set(key, canvas);
  return canvas;
}

