import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Crosshair,
  Eye,
  Layers,
  MapPin,
  Minus,
  Navigation,
  Plus,
  Search,
  X,
} from 'lucide-react';
import {
  FULL_WORLD_BOUNDS,
  getCachedSlippyTerrainTile,
  MapLayerStyle,
} from '../engine/mapRenderer';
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
  GIANT_BANYAN_TREES,
  HATHI_STABLE_POS,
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
  WATERFALL_SKY_ISLANDS,
} from '../engine/worldData';
import { HANUMAN_ISLAND_SPEC } from '../engine/hanumanSanctuary';
import {
  VIRADHA_ARENA_X,
  VIRADHA_ARENA_Z,
  VIRADHA_PIT_X,
  VIRADHA_PIT_Z,
} from '../engine/rishiVillageViradha';
import { RadarBlip } from '../types/world';

export type LandmarkCategory = 'VILLAGE' | 'BOSS' | 'TEMPLE' | 'NATURE';

export interface WorldMapLandmark {
  id: string;
  label: string;
  subtitle: string;
  keywords: string;
  category: LandmarkCategory;
  x: number;
  z: number;
  color: string;
  defaultZoom: number; // metersPerPx target when jumped to
  isVillage?: boolean;
}

export const WORLD_MAP_LANDMARKS: WorldMapLandmark[] = [
  {
    id: 'AYODHYA_VILLAGE',
    label: 'Ayodhya Village',
    subtitle: 'Central city & Mahadev plaza',
    keywords: 'ayodhya city village main center plaza mahadev home',
    category: 'VILLAGE',
    x: 0,
    z: 0,
    color: '#F59E0B',
    defaultZoom: 0.42,
    isVillage: true,
  },
  {
    id: 'ROYAL_PALACE',
    label: 'Royal Palace',
    subtitle: 'Seven-story palace & Sabha',
    keywords: 'palace mahal rajmahal royal dasharath ram',
    category: 'TEMPLE',
    x: PALACE_CORE_POS.x,
    z: PALACE_CORE_POS.z,
    color: '#FCD34D',
    defaultZoom: 0.34,
  },
  {
    id: 'SABHA_HALL',
    label: 'Sabha Hall',
    subtitle: 'Royal court pavilion',
    keywords: 'sabha court hall darbar throne',
    category: 'TEMPLE',
    x: SABHA_HALL_POS.x,
    z: SABHA_HALL_POS.z,
    color: '#FBBF24',
    defaultZoom: 0.3,
  },
  {
    id: 'TRAINING_GROUNDS',
    label: 'Astra-Shala',
    subtitle: 'Weapon training grounds',
    keywords: 'training weapon sword bow astra shala ground practice',
    category: 'TEMPLE',
    x: TRAINING_GROUND_POS.x,
    z: TRAINING_GROUND_POS.z,
    color: '#38BDF8',
    defaultZoom: 0.32,
  },
  {
    id: 'HATHI_STABLE',
    label: 'Hathi Stable',
    subtitle: 'Royal elephant pavilion',
    keywords: 'hathi elephant stable ride mount',
    category: 'VILLAGE',
    x: HATHI_STABLE_POS.x,
    z: HATHI_STABLE_POS.z,
    color: '#D6A35C',
    defaultZoom: 0.32,
  },
  {
    id: 'ASHVA_STABLE',
    label: 'Ashva Stable',
    subtitle: 'Chariot horse courtyard',
    keywords: 'ashva horse chariot rath stable ride',
    category: 'VILLAGE',
    x: ASHVA_STABLE_POS.x,
    z: ASHVA_STABLE_POS.z,
    color: '#D6A35C',
    defaultZoom: 0.32,
  },
  {
    id: 'SARAYU_GHAT',
    label: 'Sarayu Nadi',
    subtitle: 'Sacred river & stone bridges',
    keywords: 'river sarayu nadi water bridge ghat swim',
    category: 'NATURE',
    x: riverCenterX(0),
    z: 0,
    color: '#22D3EE',
    defaultZoom: 0.55,
  },
  {
    id: 'MOUNTAIN_FOUNTAIN',
    label: 'Mountain Fountain',
    subtitle: 'Sarayu waterfall source',
    keywords: 'fountain waterfall source spring mountain',
    category: 'NATURE',
    x: riverCenterX(-212),
    z: -212,
    color: '#7DD3FC',
    defaultZoom: 0.45,
  },
  {
    id: 'SURYA_KUND',
    label: 'Surya-Kund',
    subtitle: 'Terraced sacred stepwell',
    keywords: 'surya kund stepwell water temple',
    category: 'TEMPLE',
    x: STEPWELL_POS.x,
    z: STEPWELL_POS.z,
    color: '#60A5FA',
    defaultZoom: 0.32,
  },
  {
    id: 'RISHI_ASHRAM',
    label: 'Rishi Ashram (Tapovan)',
    subtitle: '50 Rishis, wives, Kutiyas & Yagya Kund',
    keywords: 'rishi muni ashram tapovan gaam yagya kutiya sage cow deer',
    category: 'VILLAGE',
    x: RISHI_VILLAGE_CENTER_X,
    z: RISHI_VILLAGE_CENTER_Z - 6,
    color: '#34D399',
    defaultZoom: 0.38,
    isVillage: true,
  },
  {
    id: 'ADIVASI_GRAM',
    label: 'Adivasi Gram (20 Huts)',
    subtitle: 'Warli mud village, hearth dance & orchards',
    keywords: 'adivasi gram tribal warli 20 ghar village dance dhol orchard mango apple banana guava',
    category: 'VILLAGE',
    x: ADIVASI_VILLAGE_CENTER_X,
    z: ADIVASI_VILLAGE_CENTER_Z,
    color: '#F59E0B',
    defaultZoom: 0.36,
    isVillage: true,
  },
  {
    id: 'VIRADHA_ARENA',
    label: 'Viradha Boss Arena',
    subtitle: 'Hand-to-hand fight & burial pit',
    keywords: 'viradha boss fight rakshas arena battle brahma',
    category: 'BOSS',
    x: VIRADHA_ARENA_X,
    z: VIRADHA_ARENA_Z,
    color: '#FB7185',
    defaultZoom: 0.25,
  },
  {
    id: 'VIRADHA_PIT',
    label: 'Viradha Burial Pit',
    subtitle: 'Fractured earth pit (khadda)',
    keywords: 'pit khadda burial grave viradha earth',
    category: 'BOSS',
    x: VIRADHA_PIT_X,
    z: VIRADHA_PIT_Z,
    color: '#F97316',
    defaultZoom: 0.22,
  },
  {
    id: 'HANUMAN_SANCTUARY',
    label: 'Hanuman Sky Island',
    subtitle: '2 km floating sanctuary (175m high)',
    keywords: 'hanuman sky island floating castle sanctuary fly',
    category: 'TEMPLE',
    x: HANUMAN_ISLAND_SPEC.centerX,
    z: HANUMAN_ISLAND_SPEC.centerZ,
    color: '#38BDF8',
    defaultZoom: 1.45,
  },
  {
    id: 'FRONTIER_GATE',
    label: 'Frontier Torana',
    subtitle: 'Eastern highway checkpoint',
    keywords: 'gate frontier torana east highway',
    category: 'VILLAGE',
    x: 2214,
    z: 0,
    color: '#F97316',
    defaultZoom: 0.5,
  },
  {
    id: 'DEMON_VILLAGE',
    label: 'Demon Village',
    subtitle: 'Volcanic outpost & 50-NPC rescue camp',
    keywords: 'demon village rakshas danav volcano lanka outpost rescue',
    category: 'BOSS',
    x: DEMON_VILLAGE_CENTER_X,
    z: DEMON_VILLAGE_CENTER_Z,
    color: '#F43F5E',
    defaultZoom: 0.65,
    isVillage: true,
  },
  {
    id: 'HIMALAYAS',
    label: 'Northern Himalayas',
    subtitle: 'Mountain trails, caves & gardens',
    keywords: 'himalaya north mountain snow trail garden cave',
    category: 'NATURE',
    x: 0,
    z: -480,
    color: '#E2E8F0',
    defaultZoom: 1.15,
  },
  {
    id: 'DAKSHIN_KAILASH',
    label: 'Dakshin Kailash',
    subtitle: 'South Himalaya snow summit (1 km)',
    keywords: 'dakshin kailash south himalaya snow peak summit',
    category: 'NATURE',
    x: -560,
    z: 3040,
    color: '#BAE6FD',
    defaultZoom: 1.8,
  },
  {
    id: 'MAHA_HIMAVAN',
    label: 'Maha-Himavan',
    subtitle: 'Highest storm-bound peak (2.3 km)',
    keywords: 'maha himavan peak summit blizzard mountain snow',
    category: 'NATURE',
    x: 660,
    z: 3180,
    color: '#FDBA74',
    defaultZoom: 1.8,
  },
];

const MIN_MPP = 0.16; // max zoom-in (~16cm/px street level)
const MAX_MPP = 6.2;  // max zoom-out (entire realm + South Himalaya fits!)
const DEFAULT_MPP = 2.6;

function formatDistance(meters: number): string {
  if (meters >= 1000) return `${(meters / 1000).toFixed(1)} km`;
  return `${Math.round(meters)} m`;
}

function pickNiceScaleMeters(mpp: number): number {
  const targetPx = 110;
  const rawM = mpp * targetPx;
  const steps = [25, 50, 100, 200, 500, 1000, 2000, 3000];
  let best = steps[0];
  for (const s of steps) {
    if (s <= rawM * 1.35) best = s;
  }
  return best;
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

interface CameraView {
  cx: number;
  cz: number;
  mpp: number; // meters per CSS pixel
}

const AYODHYA_DETAIL_BOUNDS = { minX: -220, maxX: 220, minZ: -260, maxZ: 160 };
const TAPOVAN_DETAIL_BOUNDS = {
  minX: RISHI_VILLAGE_CENTER_X - 180,
  maxX: RISHI_VILLAGE_CENTER_X + 180,
  minZ: RISHI_VILLAGE_CENTER_Z - 160,
  maxZ: RISHI_VILLAGE_CENTER_Z + 160,
};
const DEMON_DETAIL_BOUNDS = { minX: 2160, maxX: 2880, minZ: -320, maxZ: 320 };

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
  const containerRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);

  const [layerStyle, setLayerStyle] = useState<MapLayerStyle>('TERRAIN');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [activeCategory, setActiveCategory] = useState<'ALL' | LandmarkCategory>('ALL');
  const [selectedLandmark, setSelectedLandmark] = useState<WorldMapLandmark | null>(null);
  const [view, setView] = useState<CameraView>({ cx: 900, cz: 450, mpp: DEFAULT_MPP });
  const [cursorCoords, setCursorCoords] = useState<{ x: number; z: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState<{ w: number; h: number }>({ w: 1200, h: 680 });

  // Live animation refs for silky 60 FPS pan/zoom inertia
  const animRef = useRef<{
    targetCx: number;
    targetCz: number;
    targetMpp: number;
    active: boolean;
  }>({ targetCx: 900, targetCz: 450, targetMpp: DEFAULT_MPP, active: false });

  const dragRef = useRef<{
    dragging: boolean;
    moved: boolean;
    startX: number;
    startY: number;
    startCx: number;
    startCz: number;
    pinchDist: number | null;
    pinchMpp: number;
  }>({
    dragging: false,
    moved: false,
    startX: 0,
    startY: 0,
    startCx: 0,
    startCz: 0,
    pinchDist: null,
    pinchMpp: DEFAULT_MPP,
  });

  const activePointersRef = useRef<Map<number, { x: number; y: number }>>(new Map());

  const clampCamera = useCallback((cx: number, cz: number, mpp: number): CameraView => {
    const cMpp = Math.max(MIN_MPP, Math.min(MAX_MPP, mpp));
    const cCx = Math.max(FULL_WORLD_BOUNDS.minX - 400, Math.min(FULL_WORLD_BOUNDS.maxX + 400, cx));
    const cCz = Math.max(FULL_WORLD_BOUNDS.minZ - 400, Math.min(FULL_WORLD_BOUNDS.maxZ + 400, cz));
    return { cx: cCx, cz: cCz, mpp: cMpp };
  }, []);

  const flyTo = useCallback(
    (cx: number, cz: number, mpp: number) => {
      const clamped = clampCamera(cx, cz, mpp);
      animRef.current = {
        targetCx: clamped.cx,
        targetCz: clamped.cz,
        targetMpp: clamped.mpp,
        active: true,
      };
    },
    [clampCamera]
  );

  // Measure map viewport cleanly whenever opened or resized
  useEffect(() => {
    if (!open) return;
    const el = containerRef.current;
    if (!el) return;
    const sync = () => {
      const rect = el.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0) {
        setCanvasSize({ w: Math.round(rect.width), h: Math.round(rect.height) });
      }
    };
    sync();
    window.addEventListener('resize', sync);
    return () => window.removeEventListener('resize', sync);
  }, [open]);

  // Center gently on opening so the player & nearby region are visible right away
  useEffect(() => {
    if (!open) return;
    const init = clampCamera(playerX, playerZ, 2.2);
    setView(init);
    animRef.current = {
      targetCx: init.cx,
      targetCz: init.cz,
      targetMpp: init.mpp,
      active: false,
    };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps

  // Smooth camera glide RAF loop when flying to a search result or recentering
  useEffect(() => {
    if (!open) return;
    let rafId = 0;
    const tick = () => {
      const a = animRef.current;
      if (a.active) {
        setView((prev) => {
          const k = 0.22;
          const nCx = prev.cx + (a.targetCx - prev.cx) * k;
          const nCz = prev.cz + (a.targetCz - prev.cz) * k;
          const nMpp = prev.mpp + (a.targetMpp - prev.mpp) * k;
          if (
            Math.abs(nCx - a.targetCx) < 0.8 &&
            Math.abs(nCz - a.targetCz) < 0.8 &&
            Math.abs(nMpp - a.targetMpp) < 0.008
          ) {
            a.active = false;
            return { cx: a.targetCx, cz: a.targetCz, mpp: a.targetMpp };
          }
          return { cx: nCx, cz: nCz, mpp: nMpp };
        });
      }
      rafId = requestAnimationFrame(tick);
    };
    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [open]);

  // Esc key closes search dropdown or map
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (searchOpen) setSearchOpen(false);
        else onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, searchOpen, onClose]);

  const filteredLandmarks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return WORLD_MAP_LANDMARKS.filter((lm) => {
      if (activeCategory !== 'ALL' && lm.category !== activeCategory) return false;
      if (!q) return true;
      return (
        lm.label.toLowerCase().includes(q) ||
        lm.subtitle.toLowerCase().includes(q) ||
        lm.keywords.toLowerCase().includes(q)
      );
    }).sort((a, b) => {
      const da = Math.hypot(a.x - playerX, a.z - playerZ);
      const db = Math.hypot(b.x - playerX, b.z - playerZ);
      return da - db;
    });
  }, [searchQuery, activeCategory, playerX, playerZ]);

  const visiblePins = useMemo(() => {
    return WORLD_MAP_LANDMARKS.filter((lm) => {
      if (activeCategory !== 'ALL' && lm.category !== activeCategory) return false;
      // Show villages & major places when zoomed way out; reveal detail pins as you zoom in
      if (view.mpp > 3.2 && !lm.isVillage && lm.id !== 'HANUMAN_SANCTUARY' && lm.id !== 'DAKSHIN_KAILASH' && lm.id !== 'MAHA_HIMAVAN' && lm.id !== 'HIMALAYAS') {
        return false;
      }
      if (view.mpp > 1.3 && (lm.id === 'SABHA_HALL' || lm.id === 'HATHI_STABLE' || lm.id === 'ASHVA_STABLE' || lm.id === 'VIRADHA_PIT')) {
        return false;
      }
      return true;
    });
  }, [activeCategory, view.mpp]);

  // Render full Google Maps-style terrain + sharp vector geometry onto the live canvas
  useEffect(() => {
    if (!open) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = canvasSize.w;
    const h = canvasSize.h;
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }

    ctx.save();
    ctx.scale(dpr, dpr);

    // Base ocean/border tone outside cached world relief
    ctx.fillStyle = layerStyle === 'CLEAN' ? '#DCE6D8' : '#16241B';
    ctx.fillRect(0, 0, w, h);

    const mpp = view.mpp;
    const pxPerM = 1 / mpp;
    const project = (wx: number, wz: number): [number, number] => [
      w * 0.5 + (wx - view.cx) * pxPerM,
      h * 0.5 + (wz - view.cz) * pxPerM,
    ];
    const minWX = view.cx - w * 0.5 * mpp;
    const maxWX = view.cx + w * 0.5 * mpp;
    const minWZ = view.cz - h * 0.5 * mpp;
    const maxWZ = view.cz + h * 0.5 * mpp;

    const drawTile = (
      bounds: { minX: number; maxX: number; minZ: number; maxZ: number },
      gw: number,
      gh: number
    ) => {
      if (bounds.maxX < minWX || bounds.minX > maxWX || bounds.maxZ < minWZ || bounds.minZ > maxWZ) {
        return;
      }
      const tile = getCachedSlippyTerrainTile(layerStyle, bounds, gw, gh);
      const [x0, y0] = project(bounds.minX, bounds.minZ);
      const [x1, y1] = project(bounds.maxX, bounds.maxZ);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(tile, x0, y0, x1 - x0, y1 - y0);
    };

    // 1. World overview relief layer + crisp regional detail patches when zoomed in
    drawTile(FULL_WORLD_BOUNDS, 240, 230);
    if (mpp < 2.2) drawTile(AYODHYA_DETAIL_BOUNDS, 180, 172);
    if (mpp < 2.2) drawTile(TAPOVAN_DETAIL_BOUNDS, 150, 134);
    if (mpp < 2.4) drawTile(DEMON_DETAIL_BOUNDS, 170, 150);

    // Subtle map graticule grid lines (clean Google Maps feel)
    const gridStep = mpp > 3 ? 1000 : mpp > 1.2 ? 500 : mpp > 0.5 ? 200 : 100;
    ctx.strokeStyle =
      layerStyle === 'CLEAN' ? 'rgba(60, 82, 70, 0.12)' : 'rgba(255, 240, 195, 0.08)';
    ctx.lineWidth = 1;
    for (let gx = Math.ceil(minWX / gridStep) * gridStep; gx <= maxWX; gx += gridStep) {
      const [px] = project(gx, 0);
      ctx.beginPath();
      ctx.moveTo(px, 0);
      ctx.lineTo(px, h);
      ctx.stroke();
    }
    for (let gz = Math.ceil(minWZ / gridStep) * gridStep; gz <= maxWZ; gz += gridStep) {
      const [, py] = project(0, gz);
      ctx.beginPath();
      ctx.moveTo(0, py);
      ctx.lineTo(w, py);
      ctx.stroke();
    }

    // 2. Sharp Vector Sarayu Nadi River
    const rzStart = Math.max(-216, minWZ - 40);
    const rzEnd = Math.min(2210, maxWZ + 40);
    if (rzEnd > rzStart) {
      const rStep = Math.max(8, Math.round(mpp * 14));
      const leftBank: [number, number][] = [];
      const rightBank: [number, number][] = [];
      for (let rz = rzStart; rz <= rzEnd; rz += rStep) {
        const cx = riverCenterX(rz);
        const hw = riverHalfWidth(rz);
        leftBank.push(project(cx - hw - 1.5, rz));
        rightBank.push(project(cx + hw + 1.5, rz));
      }
      if (leftBank.length > 1) {
        ctx.beginPath();
        ctx.moveTo(leftBank[0][0], leftBank[0][1]);
        for (let i = 1; i < leftBank.length; i++) ctx.lineTo(leftBank[i][0], leftBank[i][1]);
        for (let i = rightBank.length - 1; i >= 0; i--) ctx.lineTo(rightBank[i][0], rightBank[i][1]);
        ctx.closePath();
        ctx.fillStyle = layerStyle === 'CLEAN' ? '#8AC8E8' : '#2596B0';
        ctx.fill();
        ctx.strokeStyle = layerStyle === 'CLEAN' ? '#5BA3CB' : '#185A75';
        ctx.lineWidth = Math.max(1.0, Math.min(2.2, 2.0 * pxPerM));
        ctx.stroke();
      }
    }

    // 3. Roads & Highways (crisp Google Maps cased lines)
    ctx.lineCap = 'round';
    for (const r of PAVED_ROADS) {
      const x0 = r.axis === 'X' ? r.minSpan : r.fixedCoord;
      const x1 = r.axis === 'X' ? r.maxSpan : r.fixedCoord;
      const z0 = r.axis === 'Z' ? r.minSpan : r.fixedCoord;
      const z1 = r.axis === 'Z' ? r.maxSpan : r.fixedCoord;
      const [px0, py0] = project(x0, z0);
      const [px1, py1] = project(x1, z1);
      const roadW = Math.max(r.id === 'EW_HIGHWAY' ? 3.8 : 2.5, r.halfWidth * 2 * pxPerM);

      ctx.strokeStyle = layerStyle === 'CLEAN' ? '#A39880' : 'rgba(32, 22, 12, 0.72)';
      ctx.lineWidth = roadW + 2.2;
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.lineTo(px1, py1);
      ctx.stroke();

      ctx.strokeStyle =
        layerStyle === 'CLEAN'
          ? r.id === 'EW_HIGHWAY'
            ? '#FFFFFF'
            : '#F6F4EF'
          : r.id === 'EW_HIGHWAY'
          ? '#E6C987'
          : '#D4B678';
      ctx.lineWidth = roadW;
      ctx.beginPath();
      ctx.moveTo(px0, py0);
      ctx.lineTo(px1, py1);
      ctx.stroke();
    }

    // Trail linking Tapovan north toward the Royal Highway
    {
      const [tx0, ty0] = project(RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z - 76);
      const [tx1, ty1] = project(RISHI_VILLAGE_CENTER_X, 0);
      ctx.strokeStyle = layerStyle === 'CLEAN' ? '#86A88D' : 'rgba(220, 198, 138, 0.55)';
      ctx.lineWidth = Math.max(1.8, 3.0 * pxPerM);
      ctx.setLineDash([7, 6]);
      ctx.beginPath();
      ctx.moveTo(tx0, ty0);
      ctx.lineTo(tx1, ty1);
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Bridges
    for (const bz of BRIDGE_Z_LIST) {
      const rcx = riverCenterX(bz);
      const rhw = riverHalfWidth(bz);
      const [bx0, by0] = project(rcx - rhw - 4, bz);
      const [bx1, by1] = project(rcx + rhw + 4, bz);
      const bw = Math.max(4.5, BRIDGE_HALF_WIDTH * 2 * pxPerM);
      ctx.strokeStyle = layerStyle === 'CLEAN' ? '#6D6557' : '#3B2814';
      ctx.lineWidth = bw + 2.4;
      ctx.lineCap = 'butt';
      ctx.beginPath();
      ctx.moveTo(bx0, by0);
      ctx.lineTo(bx1, by1);
      ctx.stroke();
      ctx.strokeStyle = layerStyle === 'CLEAN' ? '#FFF8EB' : '#F2DDA8';
      ctx.lineWidth = bw;
      ctx.beginPath();
      ctx.moveTo(bx0, by0);
      ctx.lineTo(bx1, by1);
      ctx.stroke();
    }

    // 4. Crisp Architectural Footprints & Natural Zones
    const drawRectPlan = (
      wx: number,
      wz: number,
      hw: number,
      hd: number,
      fill: string,
      stroke: string,
      minPx = 3
    ) => {
      if (wx + hw < minWX - 40 || wx - hw > maxWX + 40 || wz + hd < minWZ - 40 || wz - hd > maxWZ + 40) return;
      const [px, py] = project(wx, wz);
      const rw = Math.max(minPx, hw * 2 * pxPerM);
      const rd = Math.max(minPx, hd * 2 * pxPerM);
      ctx.fillStyle = fill;
      ctx.strokeStyle = stroke;
      ctx.lineWidth = 1;
      ctx.fillRect(px - rw / 2, py - rd / 2, rw, rd);
      ctx.strokeRect(px - rw / 2, py - rd / 2, rw, rd);
    };

    // Ayodhya Palace, Sabha, Training, Stables, Stepwell & Buildings
    drawRectPlan(PALACE_CORE_POS.x, PALACE_CORE_POS.z, 26, 20, '#9E3E2A', '#F6D379', 6);
    drawRectPlan(PALACE_CORE_POS.x, PALACE_CORE_POS.z, 14, 11, '#E07A3F', '#FFF6DC', 3);
    drawRectPlan(SABHA_HALL_POS.x, SABHA_HALL_POS.z, 14, 9, '#C28B44', '#F8E3A3', 4);
    drawRectPlan(TRAINING_GROUND_POS.x, TRAINING_GROUND_POS.z, 14, 12, '#64748B', '#E2E8F0', 4);
    drawRectPlan(HATHI_STABLE_POS.x, HATHI_STABLE_POS.z, 9, 7, '#7A5438', '#D9B97E', 3);
    drawRectPlan(ASHVA_STABLE_POS.x, ASHVA_STABLE_POS.z, 9, 6, '#7A5438', '#D9B97E', 3);
    drawRectPlan(SERVANT_QUARTERS_POS.x, SERVANT_QUARTERS_POS.z, 9, 7, '#996D45', '#D9B97E', 3);
    drawRectPlan(STEPWELL_POS.x, STEPWELL_POS.z, 12, 12, '#1E7EA6', '#D7C093', 4);

    if (mpp < 1.8) {
      for (const bl of BUILDING_LOCATIONS) {
        drawRectPlan(
          bl.x,
          bl.z,
          6.5 * bl.scale,
          5 * bl.scale,
          bl.type === 'TEMPLE' ? '#D97706' : layerStyle === 'CLEAN' ? '#C7B8A0' : '#9B653E',
          bl.type === 'TEMPLE' ? '#FEF3C7' : '#E6CFA0',
          2.5
        );
      }
    }

    // Demon Village volcanic boundary + structures
    {
      const [dx, dy] = project(DEMON_VILLAGE_CENTER_X, DEMON_VILLAGE_CENTER_Z);
      const zoneR = Math.max(12, DEMON_VILLAGE_BLEND_RADIUS * pxPerM);
      ctx.fillStyle = 'rgba(225, 29, 72, 0.14)';
      ctx.beginPath();
      ctx.arc(dx, dy, zoneR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 113, 133, 0.72)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([6, 5]);
      ctx.beginPath();
      ctx.arc(dx, dy, zoneR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (mpp < 2.2) {
      for (const st of DEMON_VILLAGE_STRUCTURES) {
        drawRectPlan(
          st.x,
          st.z,
          st.kind === 'CITADEL' ? 14 * st.scale : 5 * st.scale,
          st.kind === 'CITADEL' ? 12 * st.scale : 4.5 * st.scale,
          '#5C1E26',
          '#FB7185',
          3
        );
      }
    }
    for (const v of DEMON_VOLCANOES) {
      const [vx, vy] = project(v.x, v.z);
      const vr = Math.max(5, v.radius * pxPerM * 0.45);
      const g = ctx.createRadialGradient(vx, vy, 1, vx, vy, vr);
      g.addColorStop(0, 'rgba(251, 146, 60, 0.75)');
      g.addColorStop(0.55, 'rgba(153, 27, 27, 0.35)');
      g.addColorStop(1, 'rgba(60, 20, 20, 0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(vx, vy, vr, 0, Math.PI * 2);
      ctx.fill();
    }

    // Tapovan / Rishi Ashram Clearing, Kutiyas, Yagya Kund & Viradha Boss Arena + Pit
    {
      const [rx, ry] = project(RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z);
      const ashramR = Math.max(10, 78 * pxPerM);
      ctx.fillStyle = 'rgba(16, 185, 129, 0.18)';
      ctx.beginPath();
      ctx.arc(rx, ry, ashramR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(52, 211, 153, 0.85)';
      ctx.lineWidth = 1.4;
      ctx.setLineDash([5, 4]);
      ctx.beginPath();
      ctx.arc(rx, ry, ashramR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      if (mpp < 1.3) {
        for (let i = 0; i < 12; i++) {
          const ang = (i / 12) * Math.PI * 2;
          const rad = 46 + (i % 2) * 14;
          const hx = RISHI_VILLAGE_CENTER_X + Math.cos(ang) * rad;
          const hz = RISHI_VILLAGE_CENTER_Z + Math.sin(ang) * rad;
          drawRectPlan(hx, hz, 3.8, 3.8, '#A16207', '#FDE68A', 3.5);
        }
        // Yagya Kund center
        drawRectPlan(RISHI_VILLAGE_CENTER_X, RISHI_VILLAGE_CENTER_Z, 4.2, 4.2, '#F59E0B', '#FFFBEB', 4.5);
      }

      // Viradha Boss Arena & Pit
      const [ax, ay] = project(VIRADHA_ARENA_X, VIRADHA_ARENA_Z);
      const arenaR = Math.max(4, 18 * pxPerM);
      ctx.strokeStyle = '#FB7185';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.arc(ax, ay, arenaR, 0, Math.PI * 2);
      ctx.stroke();
      drawRectPlan(VIRADHA_PIT_X, VIRADHA_PIT_Z, 4.5, 3.5, '#29150E', '#F97316', 3.5);
    }

    // Adivasi Gram (20 Curved Warli Houses & Central Hearth Fire)
    {
      const [ax, ay] = project(ADIVASI_VILLAGE_CENTER_X, ADIVASI_VILLAGE_CENTER_Z);
      const vR = Math.max(9, 68 * pxPerM);
      ctx.fillStyle = 'rgba(217, 119, 6, 0.16)';
      ctx.beginPath();
      ctx.arc(ax, ay, vR, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = 'rgba(251, 191, 36, 0.85)';
      ctx.lineWidth = 1.3;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.arc(ax, ay, vR, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);
      if (mpp < 1.3) {
        for (let i = 0; i < 20; i++) {
          const isInner = i < 8;
          const cnt = isInner ? 8 : 12;
          const idx = isInner ? i : i - 8;
          const ang = (idx / cnt) * Math.PI * 2 + (isInner ? 0.18 : 0.42);
          const rad = isInner ? 28.5 : 51 + (idx % 2) * 8.5;
          drawRectPlan(
            ADIVASI_VILLAGE_CENTER_X + Math.cos(ang) * rad,
            ADIVASI_VILLAGE_CENTER_Z + Math.sin(ang) * rad,
            3.6,
            3.6,
            '#9C5634',
            '#FDE68A',
            3.2
          );
        }
        drawRectPlan(ADIVASI_VILLAGE_CENTER_X, ADIVASI_VILLAGE_CENTER_Z, 3.6, 3.6, '#EA580C', '#FEF08A', 4);
      }
    }

    // Hanuman 2 km Floating Sky Island
    {
      const [hx0, hy0] = project(
        HANUMAN_ISLAND_SPEC.centerX - HANUMAN_ISLAND_SPEC.halfLenX * 0.85,
        HANUMAN_ISLAND_SPEC.centerZ
      );
      const [hx1, hy1] = project(
        HANUMAN_ISLAND_SPEC.centerX + HANUMAN_ISLAND_SPEC.halfLenX * 0.85,
        HANUMAN_ISLAND_SPEC.centerZ
      );
      const deckH = Math.max(8, 56 * pxPerM);
      ctx.fillStyle = 'rgba(56, 189, 248, 0.16)';
      ctx.strokeStyle = 'rgba(56, 189, 248, 0.82)';
      ctx.lineWidth = 1.5;
      ctx.setLineDash([7, 5]);
      ctx.beginPath();
      ctx.roundRect(hx0, hy0 - deckH / 2, hx1 - hx0, deckH, deckH * 0.45);
      ctx.fill();
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // Banyans & Sky Waterfall Islands (when zoomed closer)
    if (mpp < 2.6) {
      for (const bt of GIANT_BANYAN_TREES) {
        const [bx, by] = project(bt.x, bt.z);
        const rad = Math.max(2.6, 14 * bt.scale * pxPerM);
        ctx.fillStyle = 'rgba(46, 125, 50, 0.72)';
        ctx.beginPath();
        ctx.arc(bx, by, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const isl of WATERFALL_SKY_ISLANDS) {
        const [ix, iy] = project(isl.x, isl.z);
        const sz = Math.max(3, 4.8);
        ctx.fillStyle = '#0EA5E9';
        ctx.strokeStyle = '#E0F2FE';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(ix, iy - sz);
        ctx.lineTo(ix + sz, iy);
        ctx.lineTo(ix, iy + sz);
        ctx.lineTo(ix - sz, iy);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      }
    }

    // South Himalaya main peaks triangles
    for (const pk of SOUTH_HIMALAYA_PEAKS) {
      if (!pk.isMain) continue;
      const [px, py] = project(pk.x, pk.z);
      ctx.fillStyle = pk.height > 1500 ? '#F97316' : '#38BDF8';
      ctx.strokeStyle = '#FFFFFF';
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(px, py - 8);
      ctx.lineTo(px + 8, py + 6);
      ctx.lineTo(px - 8, py + 6);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
    }

    // 5. Live radar blips (objectives, chariots, allies, boss/enemies)
    for (let i = 0; i < blips.length; i++) {
      const b = blips[i];
      const [bx, by] = project(b.x, b.z);
      if (bx < -20 || bx > w + 20 || by < -20 || by > h + 20) continue;
      if (b.kind === 'WAYPOINT' || b.kind === 'ASTRA_OBJECTIVE') {
        ctx.strokeStyle = 'rgba(250, 204, 21, 0.55)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(bx, by, 14, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = '#FACC15';
        ctx.beginPath();
        ctx.moveTo(bx, by - 6);
        ctx.lineTo(bx + 5.5, by);
        ctx.lineTo(bx, by + 6);
        ctx.lineTo(bx - 5.5, by);
        ctx.closePath();
        ctx.fill();
      } else if (b.kind === 'COMMANDER') {
        ctx.fillStyle = '#FB7185';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 6, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (b.kind === 'ALLY_PLAYER') {
        ctx.fillStyle = '#38BDF8';
        ctx.strokeStyle = '#FFFFFF';
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.arc(bx, by, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (b.kind === 'RATHA') {
        ctx.fillStyle = '#FBBF24';
        ctx.fillRect(bx - 3, by - 2.5, 6, 5);
      } else if (b.kind === 'ENEMY' && mpp < 1.8) {
        ctx.fillStyle = 'rgba(248, 113, 113, 0.85)';
        ctx.beginPath();
        ctx.arc(bx, by, 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // 6. Selected Google Maps-style Teardrop Pin Highlight Ring
    if (selectedLandmark) {
      const [sx, sy] = project(selectedLandmark.x, selectedLandmark.z);
      ctx.strokeStyle = selectedLandmark.color;
      ctx.lineWidth = 2.4;
      ctx.beginPath();
      ctx.arc(sx, sy, 18, 0, Math.PI * 2);
      ctx.stroke();
    }

    // 7. Hero Live Blue Google-Maps Navigation Chevron
    const [px, py] = project(playerX, playerZ);
    ctx.save();
    ctx.translate(px, py);
    ctx.rotate(-playerYaw);
    const cone = ctx.createRadialGradient(0, 0, 2, 0, 0, 42);
    cone.addColorStop(0, 'rgba(66, 133, 244, 0.36)');
    cone.addColorStop(1, 'rgba(66, 133, 244, 0)');
    ctx.fillStyle = cone;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, 42, -Math.PI / 2 - 0.38, -Math.PI / 2 + 0.38);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.arc(0, 0, 9.5, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#2563EB';
    ctx.beginPath();
    ctx.moveTo(0, -7.5);
    ctx.lineTo(-5.5, 5.5);
    ctx.lineTo(0, 2.8);
    ctx.lineTo(5.5, 5.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }, [open, view, canvasSize, layerStyle, playerX, playerZ, playerYaw, blips, selectedLandmark]);

  if (!open) return null;

  const halt = (e: React.SyntheticEvent) => e.stopPropagation();

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    animRef.current.active = false;
    activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    (e.currentTarget as HTMLDivElement).setPointerCapture?.(e.pointerId);

    if (activePointersRef.current.size === 2) {
      const pts = Array.from(activePointersRef.current.values());
      dragRef.current.pinchDist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      dragRef.current.pinchMpp = view.mpp;
      dragRef.current.dragging = false;
    } else {
      dragRef.current = {
        dragging: true,
        moved: false,
        startX: e.clientX,
        startY: e.clientY,
        startCx: view.cx,
        startCz: view.cz,
        pinchDist: null,
        pinchMpp: view.mpp,
      };
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    const rect = e.currentTarget.getBoundingClientRect();
    const lx = e.clientX - rect.left;
    const ly = e.clientY - rect.top;
    setCursorCoords({
      x: view.cx + (lx - rect.width * 0.5) * view.mpp,
      z: view.cz + (ly - rect.height * 0.5) * view.mpp,
    });

    if (activePointersRef.current.has(e.pointerId)) {
      activePointersRef.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }

    if (activePointersRef.current.size === 2 && dragRef.current.pinchDist) {
      const pts = Array.from(activePointersRef.current.values());
      const dist = Math.hypot(pts[0].x - pts[1].x, pts[0].y - pts[1].y);
      if (dist > 10) {
        const nextMpp = dragRef.current.pinchMpp * (dragRef.current.pinchDist / dist);
        setView((prev) => clampCamera(prev.cx, prev.cz, nextMpp));
      }
      return;
    }

    if (dragRef.current.dragging) {
      const dx = e.clientX - dragRef.current.startX;
      const dy = e.clientY - dragRef.current.startY;
      if (Math.hypot(dx, dy) > 4) dragRef.current.moved = true;
      setView(
        clampCamera(
          dragRef.current.startCx - dx * view.mpp,
          dragRef.current.startCz - dy * view.mpp,
          view.mpp
        )
      );
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    activePointersRef.current.delete(e.pointerId);
    if (activePointersRef.current.size < 2) {
      dragRef.current.pinchDist = null;
    }
    if (activePointersRef.current.size === 0) {
      dragRef.current.dragging = false;
    }
  };

  // Cursor-centered Google Maps scroll wheel zoom
  const handleWheel = (e: React.WheelEvent<HTMLDivElement>) => {
    e.stopPropagation();
    animRef.current.active = false;
    const rect = e.currentTarget.getBoundingClientRect();
    const ox = e.clientX - rect.left - rect.width * 0.5;
    const oy = e.clientY - rect.top - rect.height * 0.5;
    const factor = e.deltaY > 0 ? 1.22 : 0.82;
    setView((prev) => {
      const nextMpp = Math.max(MIN_MPP, Math.min(MAX_MPP, prev.mpp * factor));
      const worldX = prev.cx + ox * prev.mpp;
      const worldZ = prev.cz + oy * prev.mpp;
      return clampCamera(worldX - ox * nextMpp, worldZ - oy * nextMpp, nextMpp);
    });
  };

  const handleSelectPlace = (lm: WorldMapLandmark) => {
    setSelectedLandmark(lm);
    setSearchOpen(false);
    setSearchQuery(lm.label);
    flyTo(lm.x, lm.z, lm.defaultZoom);
  };

  const handleZoomStep = (mult: number) => {
    flyTo(view.cx, view.cz, view.mpp * mult);
  };

  const scaleM = pickNiceScaleMeters(view.mpp);
  const scalePx = Math.round(scaleM / view.mpp);
  const scaleLabel = scaleM >= 1000 ? `${scaleM / 1000} km` : `${scaleM} m`;
  const clean = layerStyle === 'CLEAN';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Interactive World Map"
      onClick={halt}
      onMouseDown={halt}
      onTouchStart={halt}
      className="pointer-events-auto fixed inset-0 z-50 flex flex-col bg-[#0B1117]"
    >
      {/* Full-Bleed Google Maps-Style Pan/Zoom Canvas Area */}
      <div
        ref={containerRef}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={() => {
          setCursorCoords(null);
          dragRef.current.dragging = false;
        }}
        onWheel={handleWheel}
        className="relative flex-1 overflow-hidden touch-none select-none cursor-grab active:cursor-grabbing"
      >
        <canvas
          ref={canvasRef}
          className="block h-full w-full pointer-events-none"
        />

        {/* Clickable Google Maps Pins Layer */}
        {visiblePins.map((lm) => {
          const sx = canvasSize.w * 0.5 + (lm.x - view.cx) / view.mpp;
          const sy = canvasSize.h * 0.5 + (lm.z - view.cz) / view.mpp;
          if (sx < -60 || sx > canvasSize.w + 60 || sy < -60 || sy > canvasSize.h + 60) {
            return null;
          }
          const isSelected = selectedLandmark?.id === lm.id;
          return (
            <button
              key={lm.id}
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                if (!dragRef.current.moved) handleSelectPlace(lm);
              }}
              onPointerDown={(e) => e.stopPropagation()}
              style={{ left: sx, top: sy }}
              className="group absolute -translate-x-1/2 -translate-y-full flex flex-col items-center cursor-pointer z-10 focus:outline-none"
              title={`${lm.label} — ${lm.subtitle}`}
            >
              <span
                className={`mb-0.5 whitespace-nowrap rounded px-1.5 py-0.5 text-[10px] font-semibold shadow transition-transform ${
                  clean
                    ? 'bg-white/95 text-[#1F2937] border border-black/15'
                    : 'bg-[#0B0F17]/90 text-[#F7F1E3] border border-amber-200/35'
                } ${isSelected ? 'scale-105 ring-1 ring-amber-300' : ''}`}
              >
                {lm.label}
              </span>
              <span
                className={`flex items-center justify-center rounded-full border-2 border-white shadow-lg transition-transform ${
                  lm.isVillage || isSelected ? 'h-6 w-6 scale-110' : 'h-4.5 w-4.5'
                } group-hover:scale-125`}
                style={{ backgroundColor: lm.color }}
              >
                <MapPin className="h-3 w-3 text-[#0F172A]" aria-hidden="true" />
              </span>
            </button>
          );
        })}

        {/* Floating Top-Left Google Maps Search Box + Category Chips */}
        <div
          onPointerDown={halt}
          onWheel={halt}
          className="absolute top-3 left-3 z-20 w-[min(340px,calc(100vw-72px))] space-y-2"
        >
          <div className="flex items-center gap-2 rounded-xl border border-amber-200/30 bg-[#0E131D]/95 px-3 py-2 shadow-2xl">
            <Search className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
            <input
              ref={searchInputRef}
              type="text"
              value={searchQuery}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setSearchQuery(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && filteredLandmarks.length > 0) {
                  handleSelectPlace(filteredLandmarks[0]);
                }
              }}
              placeholder="Search Tapovan, Viradha, Ayodhya..."
              className="w-full bg-transparent text-xs sm:text-sm text-[#FAF3E3] placeholder-[#9B9588] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedLandmark(null);
                  searchInputRef.current?.focus();
                }}
                aria-label="Clear search"
                className="text-[#9B9588] hover:text-amber-200 cursor-pointer shrink-0"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          {/* Quick Category Filter Chips */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(
              [
                ['ALL', 'All'],
                ['VILLAGE', 'Villages'],
                ['BOSS', 'Boss'],
                ['TEMPLE', 'Temples'],
                ['NATURE', 'Nature'],
              ] as const
            ).map(([cat, label]) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setActiveCategory(cat);
                  setSearchOpen(true);
                }}
                className={`rounded-full border px-2.5 py-1 text-[10.5px] font-semibold cursor-pointer transition-colors shadow ${
                  activeCategory === cat
                    ? 'border-amber-300 bg-amber-400 text-[#14110A]'
                    : 'border-amber-200/25 bg-[#0E131D]/92 text-[#EAE2D2] hover:border-amber-300/60'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          {/* Autocomplete Dropdown Results */}
          {searchOpen && (
            <div className="max-h-[44vh] overflow-y-auto rounded-xl border border-amber-200/25 bg-[#0E131D]/96 shadow-2xl divide-y divide-white/10">
              {filteredLandmarks.length === 0 ? (
                <div className="px-3.5 py-3 text-xs text-[#A8A090]">
                  No places found for “{searchQuery}”
                </div>
              ) : (
                filteredLandmarks.map((lm) => {
                  const dist = Math.hypot(lm.x - playerX, lm.z - playerZ);
                  return (
                    <button
                      key={lm.id}
                      type="button"
                      onClick={() => handleSelectPlace(lm)}
                      className="w-full flex items-center justify-between gap-2.5 px-3 py-2.5 text-left hover:bg-amber-400/12 cursor-pointer transition-colors"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span
                          className="flex h-6 w-6 items-center justify-center rounded-full shrink-0"
                          style={{ backgroundColor: `${lm.color}26`, color: lm.color }}
                        >
                          <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                        </span>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#FAF3E3] truncate">
                            {lm.label}
                          </div>
                          <div className="text-[10px] text-[#ACA496] truncate">
                            {lm.subtitle}
                          </div>
                        </div>
                      </div>
                      <span className="font-mono-tabular text-[10px] font-semibold text-amber-300 shrink-0">
                        {formatDistance(dist)}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Floating Top-Right Compass & Close Button */}
        <div
          onPointerDown={halt}
          className="absolute top-3 right-3 z-20 flex items-center gap-2"
        >
          {villageViewActive && (
            <button
              type="button"
              onClick={onExitVillageView}
              className="inline-flex h-9 items-center rounded-lg border border-emerald-300/50 bg-[#0E131D]/92 px-3 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/20 cursor-pointer shadow-lg"
            >
              Hero Cam
            </button>
          )}
          <div
            title="North Up"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-300/45 bg-[#0E131D]/92 font-display text-xs font-bold text-amber-300 shadow-lg"
          >
            N
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close map"
            className="flex h-9 w-9 items-center justify-center rounded-full border border-amber-200/35 bg-[#0E131D]/95 text-[#FAF3E3] hover:border-amber-300 hover:text-amber-300 cursor-pointer shadow-lg"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Selected Place Info Card (Google Maps bottom-left drawer card) */}
        {selectedLandmark && (
          <div
            onPointerDown={halt}
            onWheel={halt}
            className="absolute bottom-11 sm:bottom-4 left-3 z-20 w-[min(320px,calc(100vw-84px))] rounded-xl border border-amber-300/45 bg-[#0E131D]/96 p-3.5 shadow-2xl space-y-2.5"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full shrink-0"
                    style={{ backgroundColor: selectedLandmark.color }}
                  />
                  <h3 className="text-sm font-bold text-[#FAF3E3] truncate">
                    {selectedLandmark.label}
                  </h3>
                </div>
                <p className="mt-0.5 text-[11px] text-[#C8C0AF]">
                  {selectedLandmark.subtitle}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLandmark(null)}
                aria-label="Close place details"
                className="text-[#9B9588] hover:text-amber-200 cursor-pointer shrink-0"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <div className="flex items-center justify-between gap-2 text-[11px] font-mono-tabular text-amber-200/90">
              <span>
                {formatDistance(
                  Math.hypot(selectedLandmark.x - playerX, selectedLandmark.z - playerZ)
                )}{' '}
                away
              </span>
              <span className="text-[#A8A090]">
                {Math.round(selectedLandmark.x)}m, {Math.round(selectedLandmark.z)}m
              </span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onFocusLandmark(selectedLandmark)}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#14110A] hover:bg-amber-300 cursor-pointer"
              >
                <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                <span>View in 3D</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  flyTo(selectedLandmark.x, selectedLandmark.z, selectedLandmark.defaultZoom)
                }
                className="inline-flex items-center justify-center gap-1 rounded-lg border border-amber-200/30 bg-white/5 px-3 py-1.5 text-xs font-semibold text-[#FAF3E3] hover:border-amber-300/60 cursor-pointer"
              >
                <Navigation className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span>Center</span>
              </button>
            </div>
          </div>
        )}

        {/* Bottom-Right Google Maps Controls Stack: Layer Toggle, GPS Recenter, Zoom +/- */}
        <div
          onPointerDown={halt}
          onWheel={halt}
          className="absolute bottom-4 right-3 z-20 flex flex-col items-end gap-2"
        >
          <button
            type="button"
            onClick={() =>
              setLayerStyle((prev) => (prev === 'TERRAIN' ? 'CLEAN' : 'TERRAIN'))
            }
            title="Switch map layer (Terrain / Clean)"
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-amber-200/35 bg-[#0E131D]/95 px-2.5 text-[11px] font-semibold text-[#FAF3E3] hover:border-amber-300 cursor-pointer shadow-lg"
          >
            <Layers className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            <span>{layerStyle === 'TERRAIN' ? 'Terrain' : 'Clean'}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              flyTo(playerX, playerZ, Math.min(view.mpp, 0.95));
              setSelectedLandmark(null);
            }}
            aria-label="Center on hero location"
            title="My Location (Hero)"
            className="flex h-10 w-10 items-center justify-center rounded-full border border-sky-300/55 bg-[#0E131D]/95 text-sky-300 hover:bg-sky-500/20 cursor-pointer shadow-lg"
          >
            <Crosshair className="h-4.5 w-4.5" aria-hidden="true" />
          </button>

          <div className="flex flex-col overflow-hidden rounded-lg border border-amber-200/35 bg-[#0E131D]/95 shadow-lg">
            <button
              type="button"
              onClick={() => handleZoomStep(0.6)}
              aria-label="Zoom in"
              title="Zoom in"
              className="flex h-9 w-9 items-center justify-center text-[#FAF3E3] hover:bg-amber-400/20 border-b border-white/10 cursor-pointer"
            >
              <Plus className="h-4 w-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => handleZoomStep(1.65)}
              aria-label="Zoom out"
              title="Zoom out"
              className="flex h-9 w-9 items-center justify-center text-[#FAF3E3] hover:bg-amber-400/20 cursor-pointer"
            >
              <Minus className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Bottom-Center Dynamic Google Maps Scale Bar + Cursor Readout */}
        <div className="pointer-events-none absolute bottom-2.5 left-1/2 -translate-x-1/2 z-10 hidden sm:flex items-center gap-3 rounded-full bg-[#0E131D]/82 px-3 py-1 border border-amber-200/20 text-[10px] font-mono-tabular text-[#EAE2D2]">
          <div className="flex items-center gap-1.5">
            <span>{scaleLabel}</span>
            <span
              className="block h-1.5 border-x border-b border-amber-300"
              style={{ width: `${scalePx}px` }}
            />
          </div>
          {cursorCoords && (
            <>
              <span className="text-white/25">|</span>
              <span>
                {Math.round(cursorCoords.x)}m, {Math.round(cursorCoords.z)}m
              </span>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
