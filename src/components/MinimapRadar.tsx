import React, { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { RadarBlip } from '../types/world';
import {
  BRIDGE_Z_LIST,
  BUILDING_LOCATIONS,
  DEMON_VILLAGE_CENTER_X,
  DEMON_VILLAGE_CENTER_Z,
  DEMON_VILLAGE_STRUCTURES,
  getDemonZoneBlend,
  GIANT_BANYAN_TREES,
  groundHeightAt,
  PALACE_CORE_POS,
  PAVED_ROADS,
  ADIVASI_VILLAGE_CENTER_X,
  ADIVASI_VILLAGE_CENTER_Z,
  RISHI_VILLAGE_CENTER_X,
  RISHI_VILLAGE_CENTER_Z,
  riverCenterX,
  riverHalfWidth,
  SABHA_HALL_POS,
  STEPWELL_POS,
  SOUTH_HIMALAYA_PEAKS,
  TRAINING_GROUND_POS,
  WATERFALL_SKY_ISLANDS,
} from '../engine/worldData';
import { HANUMAN_ISLAND_SPEC } from '../engine/hanumanSanctuary';
import {
  VIRADHA_ARENA_X,
  VIRADHA_ARENA_Z,
  VIRADHA_PIT_X,
  VIRADHA_PIT_Z,
} from '../engine/rishiVillageViradha';

interface MinimapRadarProps {
  playerX: number;
  playerZ: number;
  playerYaw: number;
  blips: RadarBlip[];
  onOpenMap?: () => void;
}

const RADAR_SIZE = 128; // crisp HiDPI logical drawing buffer
const CENTER = RADAR_SIZE / 2;
const INNER_R = CENTER - 11;
const BASE_SCALE = 0.56; // 1.0x maps ~95m radius cleanly around the player
const MAX_R = INNER_R - 4;
const MIN_DRAW_INTERVAL_MS = 65;

// Zoom levels from tight closeup (1.4x ≈ 68m) all the way out to full realm radar (0.02x ≈ 5.0km)
const ZOOM_LEVELS = [1.4, 1.0, 0.58, 0.32, 0.16, 0.08, 0.04, 0.02] as const;

// Small local terrain patch cache so the minimap shows real biome/elevation shading without heavy CPU cost
const TERRAIN_PATCH_PX = 40;

export const MinimapRadar: React.FC<MinimapRadarProps> = React.memo(
  ({ playerX, playerZ, playerYaw, blips, onOpenMap }) => {
    const canvasRef = useRef<HTMLCanvasElement | null>(null);
    const lastDrawTsRef = useRef<number>(0);
    const [zoomIdx, setZoomIdx] = useState<number>(1); // default 1.0x
    const [northUp, setNorthUp] = useState<boolean>(false); // toggle Google Maps North-Up vs Heading-Up
    const zoomFactor = ZOOM_LEVELS[zoomIdx];
    const SCALE = BASE_SCALE * zoomFactor;
    const viewRadiusM = Math.round(INNER_R / SCALE);
    const mapAngle = northUp ? 0 : -playerYaw;
    const terrainPatchRef = useRef<{
      canvas: HTMLCanvasElement;
      cx: number;
      cz: number;
      span: number;
    } | null>(null);

    const handleZoomOut = (e: React.SyntheticEvent) => {
      e.stopPropagation();
      lastDrawTsRef.current = 0; // force immediate redraw on zoom tap
      setZoomIdx((idx) => Math.min(ZOOM_LEVELS.length - 1, idx + 1));
    };

    const handleZoomIn = (e: React.SyntheticEvent) => {
      e.stopPropagation();
      lastDrawTsRef.current = 0;
      setZoomIdx((idx) => Math.max(0, idx - 1));
    };

    const handleWheel = (e: React.WheelEvent) => {
      e.stopPropagation();
      lastDrawTsRef.current = 0;
      if (e.deltaY > 0) {
        setZoomIdx((idx) => Math.min(ZOOM_LEVELS.length - 1, idx + 1));
      } else if (e.deltaY < 0) {
        setZoomIdx((idx) => Math.max(0, idx - 1));
      }
    };

    useEffect(() => {
      const now = performance.now();
      if (now - lastDrawTsRef.current < MIN_DRAW_INTERVAL_MS) return;
      lastDrawTsRef.current = now;

      const canvas = canvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      // Refresh local terrain biome patch whenever hero moves or zoom level changes
      const worldHalfSpan = INNER_R / SCALE + Math.max(24, (INNER_R / SCALE) * 0.25);
      const moveThresh = Math.max(8, worldHalfSpan * 0.08);
      let patch = terrainPatchRef.current;
      if (
        !patch ||
        Math.abs(patch.span - worldHalfSpan) > 4 ||
        Math.hypot(playerX - patch.cx, playerZ - patch.cz) > moveThresh
      ) {
        const pCanvas = patch?.canvas ?? document.createElement('canvas');
        pCanvas.width = TERRAIN_PATCH_PX;
        pCanvas.height = TERRAIN_PATCH_PX;
        const pCtx = pCanvas.getContext('2d');
        if (pCtx) {
          const img = pCtx.createImageData(TERRAIN_PATCH_PX, TERRAIN_PATCH_PX);
          const data = img.data;
          for (let iy = 0; iy < TERRAIN_PATCH_PX; iy++) {
            const wz = playerZ + ((iy + 0.5) / TERRAIN_PATCH_PX - 0.5) * 2 * worldHalfSpan;
            for (let ix = 0; ix < TERRAIN_PATCH_PX; ix++) {
              const wx = playerX + ((ix + 0.5) / TERRAIN_PATCH_PX - 0.5) * 2 * worldHalfSpan;
              const h = groundHeightAt(wx, wz);
              const demonBlend = getDemonZoneBlend(wx, wz);
              let r = 46;
              let g = 78;
              let b = 46;
              if (h > 40) {
                r = 165;
                g = 168;
                b = 160;
              } else if (h > 18) {
                r = 60;
                g = 86;
                b = 58;
              } else if (h > 4) {
                r = 72;
                g = 96;
                b = 52;
              }
              if (demonBlend > 0) {
                r = r * (1 - demonBlend) + 86 * demonBlend;
                g = g * (1 - demonBlend) + 46 * demonBlend;
                b = b * (1 - demonBlend) + 48 * demonBlend;
              }
              const idx = (iy * TERRAIN_PATCH_PX + ix) * 4;
              data[idx] = r;
              data[idx + 1] = g;
              data[idx + 2] = b;
              data[idx + 3] = 255;
            }
          }
          pCtx.putImageData(img, 0, 0);
          patch = { canvas: pCanvas, cx: playerX, cz: playerZ, span: worldHalfSpan };
          terrainPatchRef.current = patch;
        }
      }

      ctx.clearRect(0, 0, RADAR_SIZE, RADAR_SIZE);

      const cos = Math.cos(mapAngle);
      const sin = Math.sin(mapAngle);

      const projectRaw = (wx: number, wz: number): [number, number] => {
        const dx = wx - playerX;
        const dz = wz - playerZ;
        const rx = dx * cos - dz * sin;
        const rz = dx * sin + dz * cos;
        return [CENTER + rx * SCALE, CENTER + rz * SCALE];
      };

      const projectClamped = (wx: number, wz: number): [number, number] => {
        const [sx, sy] = projectRaw(wx, wz);
        const ox = sx - CENTER;
        const oy = sy - CENTER;
        const dSq = ox * ox + oy * oy;
        if (dSq > MAX_R * MAX_R) {
          const inv = MAX_R / Math.sqrt(dSq);
          return [CENTER + ox * inv, CENTER + oy * inv];
        }
        return [sx, sy];
      };

      // Outer antique bronze bezel ring
      const bezelGrad = ctx.createLinearGradient(0, 0, RADAR_SIZE, RADAR_SIZE);
      bezelGrad.addColorStop(0, '#4E391B');
      bezelGrad.addColorStop(0.35, '#1B1D24');
      bezelGrad.addColorStop(0.65, '#3E2D15');
      bezelGrad.addColorStop(1, '#12151C');
      ctx.fillStyle = bezelGrad;
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, CENTER - 1, 0, Math.PI * 2);
      ctx.fill();

      // Clipped circular map viewport
      ctx.save();
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, INNER_R, 0, Math.PI * 2);
      ctx.clip();

      // 1. Local real biome terrain background
      if (patch) {
        ctx.save();
        ctx.translate(CENTER, CENTER);
        ctx.rotate(mapAngle);
        const dxOff = (patch.cx - playerX) * SCALE;
        const dzOff = (patch.cz - playerZ) * SCALE;
        const drawSize = worldHalfSpan * 2 * SCALE;
        ctx.imageSmoothingEnabled = true;
        ctx.drawImage(patch.canvas, dxOff - drawSize / 2, dzOff - drawSize / 2, drawSize, drawSize);
        ctx.restore();
      } else {
        ctx.fillStyle = '#243C29';
        ctx.fillRect(0, 0, RADAR_SIZE, RADAR_SIZE);
      }

      // 2. Subtle atmospheric vignette
      const vig = ctx.createRadialGradient(CENTER, CENTER, INNER_R * 0.4, CENTER, CENTER, INNER_R);
      vig.addColorStop(0, 'rgba(255, 240, 200, 0.04)');
      vig.addColorStop(1, 'rgba(6, 10, 14, 0.56)');
      ctx.fillStyle = vig;
      ctx.fillRect(0, 0, RADAR_SIZE, RADAR_SIZE);

      // 3. Real paved road segments
      ctx.lineCap = 'round';
      for (const r of PAVED_ROADS) {
        const x0 = r.axis === 'X' ? r.minSpan : r.fixedCoord;
        const x1 = r.axis === 'X' ? r.maxSpan : r.fixedCoord;
        const z0 = r.axis === 'Z' ? r.minSpan : r.fixedCoord;
        const z1 = r.axis === 'Z' ? r.maxSpan : r.fixedCoord;
        const [p0x, p0y] = projectRaw(x0, z0);
        const [p1x, p1y] = projectRaw(x1, z1);
        const roadW = Math.max(3.5, r.halfWidth * 2 * SCALE);

        ctx.strokeStyle = 'rgba(28, 20, 12, 0.55)';
        ctx.lineWidth = roadW + 2;
        ctx.beginPath();
        ctx.moveTo(p0x, p0y);
        ctx.lineTo(p1x, p1y);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(226, 194, 128, 0.78)';
        ctx.lineWidth = roadW;
        ctx.beginPath();
        ctx.moveTo(p0x, p0y);
        ctx.lineTo(p1x, p1y);
        ctx.stroke();
      }

      // 4. Continuous true-width meandering Sarayu River (scales smoothly when zoomed out)
      const riverSpan = Math.min(2600, Math.round(worldHalfSpan + 30));
      const riverStep = Math.max(10, Math.round(riverSpan / 18));
      const leftPts: [number, number][] = [];
      const rightPts: [number, number][] = [];
      const midPts: [number, number][] = [];
      for (let dz = -riverSpan; dz <= riverSpan; dz += riverStep) {
        const wz = playerZ + dz;
        if (wz < -216) continue;
        const cx = riverCenterX(wz);
        const hw = riverHalfWidth(wz);
        leftPts.push(projectRaw(cx - hw, wz));
        rightPts.push(projectRaw(cx + hw, wz));
        midPts.push(projectRaw(cx, wz));
      }
      if (midPts.length > 1) {
        ctx.beginPath();
        ctx.moveTo(leftPts[0][0], leftPts[0][1]);
        for (let i = 1; i < leftPts.length; i++) ctx.lineTo(leftPts[i][0], leftPts[i][1]);
        for (let i = rightPts.length - 1; i >= 0; i--) ctx.lineTo(rightPts[i][0], rightPts[i][1]);
        ctx.closePath();
        ctx.fillStyle = '#2596B0';
        ctx.fill();
        ctx.strokeStyle = 'rgba(202, 176, 122, 0.65)';
        ctx.lineWidth = Math.max(1.0, Math.min(1.6, 1.5 * zoomFactor + 0.5));
        ctx.stroke();

        ctx.strokeStyle = 'rgba(186, 230, 253, 0.45)';
        ctx.lineWidth = 1.1;
        ctx.setLineDash([4, 6]);
        ctx.beginPath();
        ctx.moveTo(midPts[0][0], midPts[0][1]);
        for (let i = 1; i < midPts.length; i++) ctx.lineTo(midPts[i][0], midPts[i][1]);
        ctx.stroke();
        ctx.setLineDash([]);
      }

      // Stone bridges crossing river
      for (const bz of BRIDGE_Z_LIST) {
        if (Math.abs(bz - playerZ) > worldHalfSpan + 20) continue;
        const rcx = riverCenterX(bz);
        const rhw = riverHalfWidth(bz);
        const [b0x, b0y] = projectRaw(rcx - rhw - 3, bz);
        const [b1x, b1y] = projectRaw(rcx + rhw + 3, bz);
        ctx.strokeStyle = '#E8CE8E';
        ctx.lineWidth = Math.max(2.6, 5 * Math.min(1, zoomFactor + 0.3));
        ctx.lineCap = 'butt';
        ctx.beginPath();
        ctx.moveTo(b0x, b0y);
        ctx.lineTo(b1x, b1y);
        ctx.stroke();
      }

      // 5. Real nearby architectural footprints
      const drawDotFootprint = (wx: number, wz: number, hw: number, hd: number, fill: string, stroke: string) => {
        if (Math.abs(wx - playerX) > worldHalfSpan + 25 || Math.abs(wz - playerZ) > worldHalfSpan + 25) return;
        const [fx, fy] = projectRaw(wx, wz);
        ctx.save();
        ctx.translate(fx, fy);
        ctx.rotate(mapAngle);
        const rw = Math.max(2.2, hw * 2 * SCALE);
        const rd = Math.max(2.2, hd * 2 * SCALE);
        ctx.fillStyle = fill;
        ctx.strokeStyle = stroke;
        ctx.lineWidth = 0.7;
        ctx.fillRect(-rw / 2, -rd / 2, rw, rd);
        ctx.strokeRect(-rw / 2, -rd / 2, rw, rd);
        ctx.restore();
      };

      drawDotFootprint(PALACE_CORE_POS.x, PALACE_CORE_POS.z, 24, 18, '#B84A32', '#F8DB85');
      drawDotFootprint(SABHA_HALL_POS.x, SABHA_HALL_POS.z, 13, 8, '#C88D42', '#F8E3A3');
      drawDotFootprint(TRAINING_GROUND_POS.x, TRAINING_GROUND_POS.z, 13, 11, '#8D774F', '#E2CFA0');
      drawDotFootprint(STEPWELL_POS.x, STEPWELL_POS.z, 11, 11, '#1E7EA6', '#D7C093');
      for (const bl of BUILDING_LOCATIONS) {
        drawDotFootprint(bl.x, bl.z, 6 * bl.scale, 5 * bl.scale, bl.type === 'TEMPLE' ? '#D97706' : '#9B653E', '#F3D69A');
      }
      for (const st of DEMON_VILLAGE_STRUCTURES) {
        drawDotFootprint(st.x, st.z, st.kind === 'CITADEL' ? 14 : 5, st.kind === 'CITADEL' ? 12 : 4.5, '#5C1E26', '#FB7185');
      }

      // Adivasi Gram (20 Huts) amber ring & central hearth dot
      if (
        Math.abs(ADIVASI_VILLAGE_CENTER_X - playerX) <= worldHalfSpan + 110 &&
        Math.abs(ADIVASI_VILLAGE_CENTER_Z - playerZ) <= worldHalfSpan + 110
      ) {
        const [ax, ay] = projectRaw(ADIVASI_VILLAGE_CENTER_X, ADIVASI_VILLAGE_CENTER_Z);
        const r = Math.max(5.0, 56 * SCALE);
        ctx.fillStyle = 'rgba(217, 119, 6, 0.24)';
        ctx.strokeStyle = 'rgba(251, 191, 36, 0.9)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(ax, ay, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = '#F97316';
        ctx.beginPath();
        ctx.arc(ax, ay, Math.max(1.8, 4 * SCALE), 0, Math.PI * 2);
        ctx.fill();
      }

      // Rishi Village (Tapovan) sacred emerald grove, Yagya Kund & Viradha Boss Arena + Burial Pit
      if (
        Math.abs(RISHI_VILLAGE_CENTER_X - playerX) <= worldHalfSpan + 110 &&
        Math.abs(RISHI_VILLAGE_CENTER_Z - playerZ) <= worldHalfSpan + 110
      ) {
        const [rx, ry] = projectRaw(RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z);
        const groveR = Math.max(5.5, 68 * SCALE);
        ctx.fillStyle = 'rgba(16, 185, 129, 0.24)';
        ctx.strokeStyle = 'rgba(110, 231, 183, 0.85)';
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.arc(rx, ry, groveR, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Central glowing Yagya Kund
        ctx.fillStyle = '#FBBF24';
        ctx.strokeStyle = '#FFFBEB';
        ctx.lineWidth = 0.7;
        ctx.beginPath();
        ctx.arc(rx, ry, Math.max(2.0, 4.5 * SCALE), 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();

        // Viradha Boss Arena ring (crimson-amber)
        const [ax, ay] = projectRaw(VIRADHA_ARENA_X, VIRADHA_ARENA_Z);
        ctx.strokeStyle = 'rgba(251, 113, 133, 0.92)';
        ctx.lineWidth = 1.15;
        ctx.beginPath();
        ctx.arc(ax, ay, Math.max(3.2, 16 * SCALE), 0, Math.PI * 2);
        ctx.stroke();

        // Burial pit marker
        drawDotFootprint(VIRADHA_PIT_X, VIRADHA_PIT_Z, 5.5, 3.5, '#3B1D12', '#FB923C');
      }

      // Hanuman 2 km Sky Sanctuary Island (translucent sky-blue rounded strip)
      if (
        Math.abs(HANUMAN_ISLAND_SPEC.centerX - playerX) <= worldHalfSpan + HANUMAN_ISLAND_SPEC.halfLenX &&
        Math.abs(HANUMAN_ISLAND_SPEC.centerZ - playerZ) <= worldHalfSpan + HANUMAN_ISLAND_SPEC.halfWidZ
      ) {
        const [sx0, sy0] = projectRaw(HANUMAN_ISLAND_SPEC.centerX - HANUMAN_ISLAND_SPEC.halfLenX * 0.75, HANUMAN_ISLAND_SPEC.centerZ);
        const [sx1, sy1] = projectRaw(HANUMAN_ISLAND_SPEC.centerX + HANUMAN_ISLAND_SPEC.halfLenX * 0.75, HANUMAN_ISLAND_SPEC.centerZ);
        ctx.strokeStyle = 'rgba(125, 211, 252, 0.75)';
        ctx.lineWidth = Math.max(2.4, 34 * SCALE);
        ctx.lineCap = 'round';
        ctx.setLineDash([4, 3]);
        ctx.beginPath();
        ctx.moveTo(sx0, sy0);
        ctx.lineTo(sx1, sy1);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      // Colossal sacred Banyan tree canopies visible within current radar zoom
      for (const bt of GIANT_BANYAN_TREES) {
        if (Math.abs(bt.x - playerX) > worldHalfSpan + 30 || Math.abs(bt.z - playerZ) > worldHalfSpan + 30) continue;
        const [bx, by] = projectRaw(bt.x, bt.z);
        const rad = Math.max(2.6, 16 * bt.scale * SCALE);
        ctx.fillStyle = 'rgba(46, 125, 50, 0.86)';
        ctx.strokeStyle = 'rgba(199, 232, 161, 0.72)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      // 11 Floating Waterfall Sky Islands (cyan diamond markers)
      for (const isl of WATERFALL_SKY_ISLANDS) {
        if (Math.abs(isl.x - playerX) > worldHalfSpan + 30 || Math.abs(isl.z - playerZ) > worldHalfSpan + 30) continue;
        const [ix, iy] = projectRaw(isl.x, isl.z);
        const sz = Math.max(2.5, 4.2 * Math.min(1, zoomFactor + 0.45));
        ctx.fillStyle = 'rgba(56, 189, 248, 0.9)';
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.moveTo(ix, iy - sz);
        ctx.lineTo(ix + sz, iy);
        ctx.lineTo(ix, iy + sz);
        ctx.lineTo(ix - sz, iy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
      // Southern Himalayan Snow Peaks (crisp white-ice mountain triangles)
      for (const pk of SOUTH_HIMALAYA_PEAKS) {
        if (!pk.isMain) continue;
        if (Math.abs(pk.x - playerX) > worldHalfSpan + 120 || Math.abs(pk.z - playerZ) > worldHalfSpan + 120) continue;
        const [px, py] = projectRaw(pk.x, pk.z);
        const ps = 5.4;
        ctx.fillStyle = '#F0F9FF';
        ctx.strokeStyle = '#38BDF8';
        ctx.lineWidth = 1.0;
        ctx.beginPath();
        ctx.moveTo(px, py - ps);
        ctx.lineTo(px + ps, py + ps * 0.75);
        ctx.lineTo(px - ps, py + ps * 0.75);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }

      // 6. Subtle range rings & hairlines
      ctx.strokeStyle = 'rgba(247, 232, 188, 0.14)';
      ctx.lineWidth = 0.9;
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, INNER_R * 0.62, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = 'rgba(247, 232, 188, 0.10)';
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, INNER_R * 0.3, 0, Math.PI * 2);
      ctx.stroke();

      // Forward facing view-cone arc
      ctx.save();
      ctx.translate(CENTER, CENTER);
      ctx.rotate(northUp ? playerYaw : 0);
      const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, INNER_R * 0.85);
      coneGrad.addColorStop(0, 'rgba(125, 211, 252, 0.24)');
      coneGrad.addColorStop(1, 'rgba(125, 211, 252, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.arc(0, 0, INNER_R * 0.85, -Math.PI / 2 - 0.42, -Math.PI / 2 + 0.42);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Edge-ring directional pips for key distant destinations (Tapovan, Demon Village, Sky Island)
      const edgePOIs: [number, number, string][] = [
        [RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z, '#34D399'],
        [ADIVASI_VILLAGE_CENTER_X, ADIVASI_VILLAGE_CENTER_Z, '#F59E0B'],
        [DEMON_VILLAGE_CENTER_X, DEMON_VILLAGE_CENTER_Z, '#FB7185'],
        [HANUMAN_ISLAND_SPEC.centerX, HANUMAN_ISLAND_SPEC.centerZ, '#38BDF8'],
      ];
      for (const [ex, ez, color] of edgePOIs) {
        const [rx, ry] = projectRaw(ex, ez);
        const distPx = Math.hypot(rx - CENTER, ry - CENTER);
        if (distPx > MAX_R - 1) {
          const ang = Math.atan2(ry - CENTER, rx - CENTER);
          const px = CENTER + Math.cos(ang) * (MAX_R - 1.5);
          const py = CENTER + Math.sin(ang) * (MAX_R - 1.5);
          ctx.save();
          ctx.translate(px, py);
          ctx.rotate(ang);
          ctx.fillStyle = color;
          ctx.strokeStyle = '#0D1016';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.moveTo(4.2, 0);
          ctx.lineTo(-2.4, -2.6);
          ctx.lineTo(-2.4, 2.6);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.restore();
        }
      }

      // 7. Radar Blips
      for (let i = 0; i < blips.length; i++) {
        const b = blips[i];
        const [px, py] = projectClamped(b.x, b.z);
        if (b.kind === 'WAYPOINT') {
          ctx.strokeStyle = '#FCD34D';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(px, py, 6, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#FEF08A';
          ctx.beginPath();
          ctx.arc(px, py, 2.4, 0, Math.PI * 2);
          ctx.fill();
        } else if (b.kind === 'ASTRA_OBJECTIVE') {
          ctx.strokeStyle = '#FFE082';
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(px, py, 7, 0, Math.PI * 2);
          ctx.stroke();

          ctx.fillStyle = '#F59E0B';
          ctx.beginPath();
          ctx.moveTo(px, py - 4.8);
          ctx.lineTo(px + 4.2, py);
          ctx.lineTo(px, py + 4.8);
          ctx.lineTo(px - 4.2, py);
          ctx.closePath();
          ctx.fill();
        } else if (b.kind === 'RATHA') {
          ctx.fillStyle = '#FBBF24';
          ctx.strokeStyle = '#3B250A';
          ctx.lineWidth = 1;
          ctx.fillRect(px - 3, py - 2.6, 6, 5.2);
          ctx.strokeRect(px - 3, py - 2.6, 6, 5.2);
        } else if (b.kind === 'ALLY_PLAYER') {
          ctx.fillStyle = '#38BDF8';
          ctx.strokeStyle = '#F7F1E3';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px, py - 4.4);
          ctx.lineTo(px + 3.8, py);
          ctx.lineTo(px, py + 4.4);
          ctx.lineTo(px - 3.8, py);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else if (b.kind === 'COMMANDER') {
          ctx.fillStyle = '#FF4D2E';
          ctx.strokeStyle = '#FEE2E2';
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(px, py - 4.6);
          ctx.lineTo(px + 4.2, py);
          ctx.lineTo(px, py + 4.6);
          ctx.lineTo(px - 4.2, py);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
        } else {
          ctx.fillStyle = '#EF4444';
          ctx.strokeStyle = 'rgba(20, 10, 10, 0.8)';
          ctx.lineWidth = 0.8;
          ctx.beginPath();
          ctx.arc(px, py, 3, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      }

      // 8. Hero center chevron
      ctx.save();
      ctx.translate(CENTER, CENTER);
      ctx.rotate(northUp ? playerYaw : 0);
      ctx.fillStyle = '#38BDF8';
      ctx.strokeStyle = '#FFFDF5';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(0, -6.5);
      ctx.lineTo(-5, 5);
      ctx.lineTo(0, 2.6);
      ctx.lineTo(5, 5);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();

      ctx.restore();

      // Inner gold hairline ring around clipped viewport
      ctx.strokeStyle = 'rgba(245, 205, 112, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.arc(CENTER, CENTER, INNER_R, 0, Math.PI * 2);
      ctx.stroke();

      // Compass degree ticks along brass bezel
      for (let deg = 0; deg < 360; deg += 30) {
        const ang = (deg * Math.PI) / 180 + mapAngle - Math.PI / 2;
        const r0 = INNER_R + 1.5;
        const r1 = deg % 90 === 0 ? CENTER - 2.5 : INNER_R + 4.5;
        ctx.strokeStyle = deg === 0 ? '#F97316' : 'rgba(245, 205, 112, 0.58)';
        ctx.lineWidth = deg % 90 === 0 ? 1.5 : 0.9;
        ctx.beginPath();
        ctx.moveTo(CENTER + Math.cos(ang) * r0, CENTER + Math.sin(ang) * r0);
        ctx.lineTo(CENTER + Math.cos(ang) * r1, CENTER + Math.sin(ang) * r1);
        ctx.stroke();
      }

      // Rotating cardinal compass letters on bezel
      const cardinals: [string, number, string][] = [
        ['N', -Math.PI / 2, '#FB923C'],
        ['E', 0, '#F5DEB3'],
        ['S', Math.PI / 2, '#F5DEB3'],
        ['W', Math.PI, '#F5DEB3'],
      ];
      ctx.font = '700 9px "Cinzel", Georgia, serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      for (const [label, baseAngle, color] of cardinals) {
        const a = baseAngle + mapAngle;
        const lx = CENTER + Math.cos(a) * (INNER_R + 5.8);
        const ly = CENTER + Math.sin(a) * (INNER_R + 5.8);
        ctx.fillStyle = '#0D1016';
        ctx.beginPath();
        ctx.arc(lx, ly, 5.2, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = color;
        ctx.fillText(label, lx, ly + 0.5);
      }
    }, [playerX, playerZ, playerYaw, blips, zoomFactor, SCALE, northUp, mapAngle]);

    const halt = (e: React.SyntheticEvent) => {
      e.stopPropagation();
    };

    const rangeLabel = viewRadiusM >= 1000 ? `${(viewRadiusM / 1000).toFixed(1)}km` : `${viewRadiusM}m`;

    return (
      <div
        className="pointer-events-auto relative shrink-0 select-none"
        onPointerDown={halt}
        onPointerUp={halt}
        onMouseDown={halt}
        onMouseUp={halt}
        onTouchStart={halt}
        onTouchEnd={halt}
        onWheel={handleWheel}
      >
        <div
          role="button"
          tabIndex={0}
          onClick={(e) => {
            e.stopPropagation();
            onOpenMap?.();
          }}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              e.stopPropagation();
              onOpenMap?.();
            }
          }}
          title="Open World Atlas (scroll wheel to zoom)"
          aria-label="Open full-screen world map"
          className="group relative block h-[104px] w-[104px] sm:h-[118px] sm:w-[118px] overflow-hidden rounded-full border border-amber-300/70 bg-[#0D1016] hover:border-amber-200 focus:outline-none cursor-pointer transition-transform duration-150 hover:scale-[1.02] shadow-lg"
        >
          <canvas
            ref={canvasRef}
            width={RADAR_SIZE}
            height={RADAR_SIZE}
            className="block h-full w-full"
          />
        </div>

        {/* Compact +/- zoom & North-Up control pill seated cleanly below the circular bezel */}
        <div
          className="mt-1 flex items-center justify-center"
          onClick={halt}
          onPointerDown={halt}
          onPointerUp={halt}
          onMouseDown={halt}
          onMouseUp={halt}
          onTouchStart={halt}
          onTouchEnd={halt}
        >
          <div className="flex items-center gap-0.5 rounded-full border border-amber-300/50 bg-[#090D14]/92 px-1.5 py-0.5 shadow-md">
            <button
              type="button"
              onClick={handleZoomOut}
              onPointerDown={halt}
              onMouseDown={halt}
              disabled={zoomIdx >= ZOOM_LEVELS.length - 1}
              aria-label="Zoom out mini-map"
              title="Zoom out"
              className="flex h-4 w-4 items-center justify-center rounded-full text-amber-200 hover:bg-amber-300/25 disabled:opacity-35 cursor-pointer"
            >
              <Minus className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
            <span className="min-w-[28px] text-center font-mono-tabular text-[8px] font-semibold text-amber-100/95 leading-none">
              {rangeLabel}
            </span>
            <button
              type="button"
              onClick={handleZoomIn}
              onPointerDown={halt}
              onMouseDown={halt}
              disabled={zoomIdx <= 0}
              aria-label="Zoom in mini-map"
              title="Zoom in"
              className="flex h-4 w-4 items-center justify-center rounded-full text-amber-200 hover:bg-amber-300/25 disabled:opacity-35 cursor-pointer"
            >
              <Plus className="h-2.5 w-2.5" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                lastDrawTsRef.current = 0;
                setNorthUp((v) => !v);
              }}
              onPointerDown={halt}
              onMouseDown={halt}
              aria-label={northUp ? 'Switch to heading-up rotation' : 'Lock north up'}
              title={northUp ? 'North-Up (tap to rotate)' : 'Heading-Up (tap for North-Up)'}
              className={`ml-0.5 flex h-4 w-4 items-center justify-center rounded-full text-[7.5px] font-bold cursor-pointer ${
                northUp ? 'bg-amber-400 text-[#0D1016]' : 'text-amber-200/85 hover:bg-amber-300/25'
              }`}
            >
              N
            </button>
          </div>
        </div>
      </div>
    );
  }
);
