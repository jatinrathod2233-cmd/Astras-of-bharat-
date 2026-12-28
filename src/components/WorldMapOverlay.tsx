import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Eye, Navigation, X } from 'lucide-react';
import {
  ATLAS_VIEW_BOUNDS,
  AtlasViewMode,
  getCachedAtlasBaseLayer,
} from '../engine/mapRenderer';
import {
  ASHVA_STABLE_POS,
  DEMON_VILLAGE_CENTER_X,
  DEMON_VILLAGE_CENTER_Z,
  HATHI_STABLE_POS,
  PALACE_CORE_POS,
  RISHI_VILLAGE_CENTER_X,
  RISHI_VILLAGE_CENTER_Z,
  riverCenterX,
  SABHA_HALL_POS,
  STEPWELL_POS,
  TRAINING_GROUND_POS,
} from '../engine/worldData';
import { RadarBlip } from '../types/world';

export interface WorldMapLandmark {
  id: string;
  label: string;
  subtitle: string;
  x: number;
  z: number;
  color: string;
  icon: 'VILLAGE' | 'PALACE' | 'TRAINING' | 'RIVER' | 'STEPWELL' | 'MOUNTAIN' | 'GATE' | 'OUTPOST' | 'STABLE';
  isVillage?: boolean;
  showIn?: AtlasViewMode[];
}

export const WORLD_MAP_LANDMARKS: WorldMapLandmark[] = [
  {
    id: 'AYODHYA_VILLAGE',
    label: 'Ayodhya Village',
    subtitle: 'Central city & Mahadev plaza',
    x: 0,
    z: 0,
    color: '#F59E0B',
    icon: 'VILLAGE',
    isVillage: true,
    showIn: ['REALM', 'AYODHYA'],
  },
  {
    id: 'ROYAL_PALACE',
    label: 'Royal Palace',
    subtitle: 'Seven-story palace & Sabha',
    x: PALACE_CORE_POS.x,
    z: PALACE_CORE_POS.z,
    color: '#FCD34D',
    icon: 'PALACE',
    showIn: ['REALM', 'AYODHYA'],
  },
  {
    id: 'SABHA_HALL',
    label: 'Sabha Hall',
    subtitle: 'Royal court pavilion',
    x: SABHA_HALL_POS.x,
    z: SABHA_HALL_POS.z,
    color: '#FBBF24',
    icon: 'PALACE',
    showIn: ['AYODHYA'],
  },
  {
    id: 'TRAINING_GROUNDS',
    label: 'Astra-Shala',
    subtitle: 'Weapon training grounds',
    x: TRAINING_GROUND_POS.x,
    z: TRAINING_GROUND_POS.z,
    color: '#38BDF8',
    icon: 'TRAINING',
    showIn: ['REALM', 'AYODHYA'],
  },
  {
    id: 'HATHI_STABLE',
    label: 'Hathi Stable',
    subtitle: 'Royal elephant pavilion',
    x: HATHI_STABLE_POS.x,
    z: HATHI_STABLE_POS.z,
    color: '#D6A35C',
    icon: 'STABLE',
    showIn: ['AYODHYA'],
  },
  {
    id: 'ASHVA_STABLE',
    label: 'Ashva Stable',
    subtitle: 'Chariot horse courtyard',
    x: ASHVA_STABLE_POS.x,
    z: ASHVA_STABLE_POS.z,
    color: '#D6A35C',
    icon: 'STABLE',
    showIn: ['AYODHYA'],
  },
  {
    id: 'SARAYU_GHAT',
    label: 'Sarayu Nadi',
    subtitle: 'Sacred river & stone bridges',
    x: riverCenterX(0),
    z: 0,
    color: '#22D3EE',
    icon: 'RIVER',
    showIn: ['REALM', 'AYODHYA'],
  },
  {
    id: 'MOUNTAIN_FOUNTAIN',
    label: 'Mountain Fountain',
    subtitle: 'Sarayu waterfall source',
    x: riverCenterX(-212),
    z: -212,
    color: '#7DD3FC',
    icon: 'RIVER',
    showIn: ['REALM', 'AYODHYA'],
  },
  {
    id: 'SURYA_KUND',
    label: 'Surya-Kund',
    subtitle: 'Terraced stepwell',
    x: STEPWELL_POS.x,
    z: STEPWELL_POS.z,
    color: '#60A5FA',
    icon: 'STEPWELL',
    showIn: ['REALM', 'AYODHYA'],
  },
  {
    id: 'HIMALAYAS',
    label: 'Himalayan Peaks',
    subtitle: 'Mountain trails & gardens',
    x: 0,
    z: -480,
    color: '#E2E8F0',
    icon: 'MOUNTAIN',
    showIn: ['REALM'],
  },
  {
    id: 'FRONTIER_GATE',
    label: 'Frontier Torana',
    subtitle: 'Eastern highway checkpoint',
    x: 2214,
    z: 0,
    color: '#F97316',
    icon: 'GATE',
    showIn: ['REALM', 'EASTERN'],
  },
  {
    id: 'RISHI_ASHRAM',
    label: 'Rishi Ashram (Tapovan)',
    subtitle: '50 Rishis, Yagya & Viradha Mukti',
    x: RISHI_VILLAGE_CENTER_X,
    z: RISHI_VILLAGE_CENTER_Z,
    color: '#34D399',
    icon: 'VILLAGE',
    isVillage: true,
    showIn: ['REALM', 'EASTERN'],
  },
  {
    id: 'DEMON_VILLAGE',
    label: 'Demon Village',
    subtitle: 'Eastern outpost & rescue camp',
    x: DEMON_VILLAGE_CENTER_X,
    z: DEMON_VILLAGE_CENTER_Z,
    color: '#F43F5E',
    icon: 'OUTPOST',
    isVillage: true,
    showIn: ['REALM', 'EASTERN'],
  },
  {
    id: 'DAKSHIN_KAILASH',
    label: 'Dakshin Kailash (1 km)',
    subtitle: 'South Himalaya snow summit',
    x: -560,
    z: 3040,
    color: '#BAE6FD',
    icon: 'MOUNTAIN',
    showIn: ['SOUTH_HIMALAYA'],
  },
  {
    id: 'MAHA_HIMAVAN',
    label: 'Maha-Himavan (2.3 km)',
    subtitle: 'Highest storm-bound peak',
    x: 660,
    z: 3180,
    color: '#FDBA74',
    icon: 'MOUNTAIN',
    showIn: ['SOUTH_HIMALAYA'],
  },
];

// Clean custom vector emblem glyphs for cartographic landmark markers
function LandmarkGlyph({ icon }: { icon: WorldMapLandmark['icon'] }) {
  switch (icon) {
    case 'PALACE':
      return (
        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 fill-current" aria-hidden="true">
          <path d="M8 1L5.5 5H3v3H2v6h12V8h-1V5h-2.5L8 1zm0 2.6L9.4 6H6.6L8 3.6zM4 9h2v3H4V9zm6 0h2v3h-2V9z" />
        </svg>
      );
    case 'VILLAGE':
      return (
        <svg viewBox="0 0 16 16" className="h-3 w-3 fill-current" aria-hidden="true">
          <path d="M8 1.8L2 6.8h1.5V14h3.5V9.8h2V14h3.5V6.8H14L8 1.8z" />
        </svg>
      );
    case 'OUTPOST':
      return (
        <svg viewBox="0 0 16 16" className="h-3 w-3 fill-current" aria-hidden="true">
          <path d="M3 2h2.5v2h1.5V2h2v2h1.5V2H13v4l-1.2 1.2V14H4.2V7.2L3 6V2zm3.8 6.5V12h2.4V8.5H6.8z" />
        </svg>
      );
    case 'TRAINING':
      return (
        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 fill-current" aria-hidden="true">
          <path d="M13.5 2L9.2 6.3 7.6 4.7 6.2 6.1l1.6 1.6L3 12.5 3.5 13l4.8-4.8 1.6 1.6 1.4-1.4-1.6-1.6L14 2.5 13.5 2z" />
        </svg>
      );
    case 'RIVER':
      return (
        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 stroke-current fill-none" strokeWidth="1.8" aria-hidden="true">
          <path d="M1.5 6c2-2 4 2 6.5 0s4.5 2 6.5 0M1.5 10.5c2-2 4 2 6.5 0s4.5 2 6.5 0" strokeLinecap="round" />
        </svg>
      );
    case 'STEPWELL':
      return (
        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 stroke-current fill-none" strokeWidth="1.6" aria-hidden="true">
          <rect x="2" y="2" width="12" height="12" />
          <rect x="5" y="5" width="6" height="6" />
        </svg>
      );
    case 'MOUNTAIN':
      return (
        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 fill-current" aria-hidden="true">
          <path d="M8 2.5l5.8 10.5H2.2L8 2.5zm0 3L6.2 8.8h3.6L8 5.5z" />
        </svg>
      );
    case 'GATE':
      return (
        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 fill-current" aria-hidden="true">
          <path d="M2 3h12v2H12v9h-2V8.5a2 2 0 10-4 0V14H4V5H2V3z" />
        </svg>
      );
    case 'STABLE':
      return (
        <svg viewBox="0 0 16 16" className="h-2.5 w-2.5 fill-current" aria-hidden="true">
          <path d="M8 2.2L2 6v2h1v6h10V8h1V6L8 2.2zM5 8h6v4H5V8z" />
        </svg>
      );
  }
}

interface WorldMapOverlayProps {
  open: boolean;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  blips: RadarBlip[];
  villageViewActive: boolean;
  onClose: () => void;
  onFocusLandmark: (landmark: WorldMapLandmark) => void;
  onExitVillageView: () => void;
}

const CANVAS_W = 1280;
const CANVAS_H = 620;

export const WorldMapOverlay: React.FC<WorldMapOverlayProps> = ({
  open,
  playerX,
  playerZ,
  playerYaw,
  blips,
  villageViewActive,
  onClose,
  onFocusLandmark,
  onExitVillageView,
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const [viewMode, setViewMode] = useState<AtlasViewMode>('REALM');
  const [cursorCoords, setCursorCoords] = useState<{ x: number; z: number } | null>(null);

  const bounds = ATLAS_VIEW_BOUNDS[viewMode];

  const visibleLandmarks = useMemo(
    () =>
      WORLD_MAP_LANDMARKS.filter(
        (lm) => !lm.showIn || lm.showIn.includes(viewMode)
      ),
    [viewMode]
  );

  // Stop all pointer/mouse/touch/wheel propagation so gameplay underneath stays isolated
  const halt = (e: React.SyntheticEvent) => {
    e.stopPropagation();
  };

  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    ctx.clearRect(0, 0, w, h);

    // Blit cached high-detail cartographic terrain + contours + river + roads + footprints + compass rose
    const base = getCachedAtlasBaseLayer(viewMode, w, h);
    ctx.drawImage(base, 0, 0, w, h);

    const spanX = bounds.maxX - bounds.minX;
    const spanZ = bounds.maxZ - bounds.minZ;
    const project = (wx: number, wz: number): [number, number] => [
      ((wx - bounds.minX) / spanX) * w,
      ((wz - bounds.minZ) / spanZ) * h,
    ];

    // Live mission / objective / ally / enemy blips overlaid over base cartography
    for (let i = 0; i < blips.length; i++) {
      const b = blips[i];
      if (
        b.x < bounds.minX ||
        b.x > bounds.maxX ||
        b.z < bounds.minZ ||
        b.z > bounds.maxZ
      ) {
        continue;
      }
      const [bx, by] = project(b.x, b.z);
      if (b.kind === 'WAYPOINT' || b.kind === 'ASTRA_OBJECTIVE') {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.45)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 16, 0, Math.PI * 2);
        ctx.stroke();

        ctx.strokeStyle = '#FACC15';
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        ctx.arc(bx, by, 9, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = '#FEF08A';
        ctx.beginPath();
        ctx.moveTo(bx, by - 5.5);
        ctx.lineTo(bx + 5, by);
        ctx.lineTo(bx, by + 5.5);
        ctx.lineTo(bx - 5, by);
        ctx.closePath();
        ctx.fill();
      } else if (b.kind === 'RATHA') {
        ctx.fillStyle = '#FBBF24';
        ctx.strokeStyle = '#2B1B08';
        ctx.lineWidth = 1.2;
        ctx.fillRect(bx - 4, by - 3.2, 8, 6.4);
        ctx.strokeRect(bx - 4, by - 3.2, 8, 6.4);
      } else if (b.kind === 'ALLY_PLAYER') {
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#FFFDF5';
        ctx.lineWidth = 1.6;
        ctx.beginPath();
        ctx.arc(bx, by, 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (b.kind === 'COMMANDER') {
        ctx.fillStyle = '#FB7185';
        ctx.strokeStyle = '#2A0810';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(bx, by - 5.8);
        ctx.lineTo(bx + 5.2, by);
        ctx.lineTo(bx, by + 5.8);
        ctx.lineTo(bx - 5.2, by);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (b.kind === 'ENEMY') {
        ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.strokeStyle = 'rgba(32, 10, 10, 0.7)';
        ctx.lineWidth = 0.8;
        ctx.beginPath();
        ctx.arc(bx, by, 3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    }

    // Hero live directional chevron + soft halo + view-direction wedge
    const clampedX = Math.max(bounds.minX, Math.min(bounds.maxX, playerX));
    const clampedZ = Math.max(bounds.minZ, Math.min(bounds.maxZ, playerZ));
    const [px, py] = project(clampedX, clampedZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerYaw);

    const coneGrad = ctx.createRadialGradient(0, 0, 2, 0, 0, 46);
    coneGrad.addColorStop(0, 'rgba(56, 189, 248, 0.34)');
    coneGrad.addColorStop(1, 'rgba(56, 189, 248, 0)');
    ctx.fillStyle = coneGrad;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 46, -Math.PI / 2 - 0.36, -Math.PI / 2 + 0.36);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(56, 189, 248, 0.25)';
    ctx.beginPath();
    ctx.arc(0, 0, 15, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#38BDF8';
    ctx.strokeStyle = '#FFFDF5';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(0, -11);
    ctx.lineTo(-7.5, 8);
    ctx.lineTo(0, 4.2);
    ctx.lineTo(7.5, 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }, [open, viewMode, bounds, playerX, playerZ, playerYaw, blips]);

  if (!open) return null;

  const toPct = (wx: number, wz: number) => ({
    left: `${((wx - bounds.minX) / (bounds.maxX - bounds.minX)) * 100}%`,
    top: `${((wz - bounds.minZ) / (bounds.maxZ - bounds.minZ)) * 100}%`,
  });

  const handleCanvasMove = (e: React.MouseEvent<HTMLDivElement>) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const nx = (e.clientX - rect.left) / rect.width;
    const nz = (e.clientY - rect.top) / rect.height;
    setCursorCoords({
      x: bounds.minX + nx * (bounds.maxX - bounds.minX),
      z: bounds.minZ + nz * (bounds.maxZ - bounds.minZ),
    });
  };

  const ayodhyaVillage = WORLD_MAP_LANDMARKS[0];
  const demonVillage = WORLD_MAP_LANDMARKS[WORLD_MAP_LANDMARKS.length - 1];
  const cursorDist = cursorCoords
    ? Math.round(Math.hypot(cursorCoords.x - playerX, cursorCoords.z - playerZ))
    : null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Full World Atlas"
      onPointerDown={halt}
      onPointerUp={halt}
      onPointerMove={halt}
      onMouseDown={halt}
      onMouseUp={halt}
      onClick={halt}
      onTouchStart={halt}
      onTouchEnd={halt}
      onWheel={halt}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#06090F]/84 backdrop-blur-sm p-3 sm:p-6"
    >
      <div className="relative flex w-full max-w-6xl flex-col overflow-hidden rounded-lg border border-amber-300/45 bg-[#0C111A] shadow-2xl">
        {/* Top Bar — clean single-row atlas header */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-amber-200/20 px-4 py-3">
          <div className="flex items-center gap-3 min-w-0">
            <Compass className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-sm sm:text-base font-bold tracking-wide text-[#F7F1E3] whitespace-nowrap">
              Kosala World Atlas
            </h2>
            <span className="hidden md:inline font-mono-tabular text-[11px] text-amber-200/75 whitespace-nowrap">
              Hero {Math.round(playerX)}m, {Math.round(playerZ)}m
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Functional Region Zoom Segmented Control */}
            <div
              role="group"
              aria-label="Map region view"
              className="flex items-center rounded-md border border-amber-200/25 bg-[#121824] p-0.5"
            >
              {(
                [
                  ['REALM', 'Full Realm'],
                  ['AYODHYA', 'Ayodhya'],
                  ['EASTERN', 'East Outpost'],
                  ['SOUTH_HIMALAYA', 'South Himalaya'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  onClick={() => setViewMode(id)}
                  className={`px-2.5 py-1 text-[11px] font-semibold rounded transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                    viewMode === id
                      ? 'bg-amber-400/22 text-amber-200'
                      : 'text-[#C8C0AF] hover:text-[#F7F1E3]'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => onFocusLandmark(ayodhyaVillage)}
              className="inline-flex h-8 items-center gap-1.5 rounded-md border border-amber-300/55 bg-amber-400/18 px-3 text-xs font-semibold text-amber-200 hover:bg-amber-400/28 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Eye className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Village View</span>
            </button>

            <button
              type="button"
              onClick={() => onFocusLandmark(demonVillage)}
              className="hidden sm:inline-flex h-8 items-center gap-1.5 rounded-md border border-rose-300/45 bg-rose-400/15 px-3 text-xs font-semibold text-rose-200 hover:bg-rose-400/25 cursor-pointer transition-colors whitespace-nowrap shrink-0"
            >
              <Navigation className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Eastern Village</span>
            </button>

            {villageViewActive && (
              <button
                type="button"
                onClick={onExitVillageView}
                className="inline-flex h-8 items-center rounded-md border border-emerald-300/45 bg-emerald-400/15 px-2.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-400/25 cursor-pointer transition-colors whitespace-nowrap shrink-0"
              >
                Hero Cam
              </button>
            )}

            <button
              type="button"
              onClick={onClose}
              aria-label="Close world map"
              className="inline-flex h-8 w-8 items-center justify-center rounded-md border border-amber-200/30 bg-[#151C28] text-[#F7F1E3] hover:border-amber-300 hover:text-amber-300 cursor-pointer transition-colors shrink-0"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Interactive Cartographic Canvas + Clickable Emblem Landmark Markers */}
        <div
          onMouseMove={handleCanvasMove}
          onMouseLeave={() => setCursorCoords(null)}
          className="relative aspect-[128/62] w-full max-h-[70vh] overflow-hidden bg-[#121D16]"
        >
          <canvas
            ref={canvasRef}
            width={CANVAS_W}
            height={CANVAS_H}
            className="block h-full w-full"
          />

          {/* Interactive Landmark & Village Markers */}
          {visibleLandmarks.map((lm) => {
            const pos = toPct(lm.x, lm.z);
            return (
              <button
                key={lm.id}
                type="button"
                onClick={() => onFocusLandmark(lm)}
                style={{ left: pos.left, top: pos.top }}
                title={`${lm.label} — ${lm.subtitle}`}
                className="group absolute -translate-x-1/2 -translate-y-1/2 flex flex-col items-center gap-0.5 cursor-pointer focus:outline-none z-10"
              >
                <span
                  className={`flex items-center justify-center rounded-full border-2 border-[#FFF8E6] text-[#0D1016] shadow-lg transition-transform duration-150 group-hover:scale-125 ${
                    lm.isVillage ? 'h-6 w-6' : 'h-4.5 w-4.5'
                  }`}
                  style={{ backgroundColor: lm.color }}
                >
                  <LandmarkGlyph icon={lm.icon} />
                </span>
                <span className="whitespace-nowrap rounded bg-[#0A0E15]/88 px-1.5 py-0.5 text-[10px] font-semibold tracking-wide text-[#F7F1E3] border border-amber-200/30 shadow group-hover:border-amber-300 group-hover:text-amber-200">
                  {lm.label}
                </span>
              </button>
            );
          })}
        </div>

        {/* Clean Unboxed Footer Legend & Live Cursor Readout (Zero Pills) */}
        <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1.5 border-t border-amber-200/18 bg-[#0A0E15] px-4 py-2 text-[11px] text-[#E4DCC8]">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-sky-400 border border-white" />
              Hero
            </span>
            <span aria-hidden="true" className="text-amber-200/35">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2 w-3.5 rounded-sm bg-[#2B9EB3]" />
              Sarayu Nadi
            </span>
            <span aria-hidden="true" className="text-amber-200/35">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-4 bg-[#E4C585]" />
              Royal Highway
            </span>
            <span aria-hidden="true" className="text-amber-200/35">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-400" />
              Ayodhya
            </span>
            <span aria-hidden="true" className="text-amber-200/35">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-rose-400" />
              Outpost
            </span>
            <span aria-hidden="true" className="text-amber-200/35">·</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rotate-45 bg-amber-300 border border-yellow-100" />
              Objective
            </span>
          </div>

          <div className="font-mono-tabular text-[11px] text-amber-200/80 whitespace-nowrap">
            {cursorCoords && cursorDist !== null
              ? `Cursor ${Math.round(cursorCoords.x)}m, ${Math.round(cursorCoords.z)}m · ${cursorDist}m away`
              : 'Click any marker to focus camera · Esc to close'}
          </div>
        </div>
      </div>
    </div>
  );
};
