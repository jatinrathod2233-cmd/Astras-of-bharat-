import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  Box,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Crosshair,
  Diamond,
  Download,
  Eye,
  EyeOff,
  FileJson,
  FolderOpen,
  Grid3x3,
  Layers,
  Maximize2,
  Move3d,
  Pause,
  Play,
  Plus,
  Repeat,
  RotateCcw,
  Scissors,
  Sliders,
  Sparkles,
  Square,
  Trash2,
  Upload,
} from 'lucide-react';
import { RigStudioEngine } from '../../rigging/RigStudioEngine';
import type {
  AxisId,
  CameraPreset,
  JointType,
  KeyframeInterpolation,
  MechanicalConstraint,
  SegmentationMethod,
  StudioPresetId,
  StudioSnapshot,
  ViewportMode,
} from '../../rigging/types';

interface RigStudioAppProps {
  onClose: () => void;
  onUseInGame?: (source: string | ArrayBuffer, name: string) => void;
}

const PRESET_OPTIONS: ReadonlyArray<{ id: StudioPresetId; label: string }> = [
  { id: 'ROBOT_ARM', label: '6-DOF Robotic Arm' },
  { id: 'CLAMSHELL_GATE', label: 'Clamshell Vault Gate' },
  { id: 'HUMANOID_BOT', label: 'Articulated Biped' },
  { id: 'BULL_GLTF', label: 'Project Bull (GLTF)' },
  { id: 'VIRADHA_GLB', label: 'Project Viradha (GLB)' },
];

const VIEWPORT_MODES: ReadonlyArray<{ id: ViewportMode; label: string }> = [
  { id: 'SOLID', label: 'Solid' },
  { id: 'SEGMENTED', label: 'Segmented' },
  { id: 'WIREFRAME', label: 'Wire' },
  { id: 'XRAY', label: 'X-Ray' },
];

const SEG_METHODS: ReadonlyArray<{ id: SegmentationMethod; label: string }> = [
  { id: 'AUTO', label: 'Auto' },
  { id: 'MESH_PARTS', label: 'Mesh Parts' },
  { id: 'CONNECTIVITY', label: 'Islands' },
  { id: 'SPATIAL_AXIS', label: 'Axis Slice' },
];

const JOINT_TYPES: ReadonlyArray<{ id: JointType; label: string }> = [
  { id: 'HINGE', label: 'Hinge' },
  { id: 'SLIDER', label: 'Slider' },
  { id: 'BALL', label: 'Ball' },
  { id: 'FIXED', label: 'Fixed' },
];

const AXES: ReadonlyArray<AxisId> = ['X', 'Y', 'Z'];

const INTERP_MODES: ReadonlyArray<{ id: KeyframeInterpolation; label: string }> = [
  { id: 'LINEAR', label: 'Linear' },
  { id: 'EASE_IN_OUT', label: 'Ease' },
  { id: 'CUBIC', label: 'Cubic' },
  { id: 'STEP', label: 'Step' },
];

const SPEED_OPTIONS: ReadonlyArray<number> = [0.25, 0.5, 1, 2];

function formatTime(t: number): string {
  return `${t.toFixed(2)}s`;
}

export const RigStudioApp: React.FC<RigStudioAppProps> = ({ onClose, onUseInGame }) => {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const engineRef = useRef<RigStudioEngine | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const timelineLaneRef = useRef<HTMLDivElement | null>(null);

  const [snap, setSnap] = useState<StudioSnapshot | null>(null);
  const [leftOpen, setLeftOpen] = useState(true);
  const [rightOpen, setRightOpen] = useState(true);
  const [bottomOpen, setBottomOpen] = useState(true);
  const [zenHidden, setZenHidden] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [defaultInterp, setDefaultInterp] = useState<KeyframeInterpolation>('EASE_IN_OUT');

  // Timeline drag state refs
  const dragStateRef = useRef<
    | null
    | { kind: 'SCRUB' }
    | { kind: 'KEYFRAME'; constraintId: string; kfId: string }
  >(null);

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new RigStudioEngine(el, (next) => {
      setSnap(next);
    });
    engineRef.current = engine;
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  // Keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'SELECT' ||
          target.tagName === 'TEXTAREA')
      ) {
        return;
      }
      const engine = engineRef.current;
      if (!engine || !snap) return;

      if (e.code === 'Space') {
        e.preventDefault();
        if (snap.playing) engine.pause();
        else engine.play();
      } else if (e.key === 'k' || e.key === 'K') {
        e.preventDefault();
        engine.addOrUpdateKeyframe(undefined, defaultInterp);
      } else if (e.key === 'f' || e.key === 'F') {
        e.preventDefault();
        engine.setCameraPreset('FRAME');
      } else if (e.key === 'h' || e.key === 'H') {
        e.preventDefault();
        setZenHidden((v) => !v);
      } else if ((e.key === 'Delete' || e.key === 'Backspace') && snap.selectedKeyframeId) {
        const activeClip = snap.clips.find((c) => c.id === snap.activeClipId);
        if (!activeClip) return;
        for (const tr of activeClip.tracks) {
          if (tr.keyframes.some((k) => k.id === snap.selectedKeyframeId)) {
            e.preventDefault();
            engine.deleteKeyframe(tr.constraintId, snap.selectedKeyframeId);
            break;
          }
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [snap, defaultInterp]);

  const timeFromClientX = (clientX: number, duration: number): number => {
    const el = timelineLaneRef.current;
    if (!el) return 0;
    const rect = el.getBoundingClientRect();
    const frac = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
    return frac * duration;
  };

  const handleRulerPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    const engine = engineRef.current;
    const activeClip = snap?.clips.find((c) => c.id === snap.activeClipId);
    if (!engine || !activeClip) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = { kind: 'SCRUB' };
    engine.pause();
    engine.seek(timeFromClientX(e.clientX, activeClip.duration));
  };

  const handleRulerPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    const st = dragStateRef.current;
    const engine = engineRef.current;
    const activeClip = snap?.clips.find((c) => c.id === snap.activeClipId);
    if (!st || !engine || !activeClip) return;
    const t = timeFromClientX(e.clientX, activeClip.duration);
    if (st.kind === 'SCRUB') {
      engine.seek(t);
    } else if (st.kind === 'KEYFRAME') {
      engine.moveKeyframe(st.constraintId, st.kfId, t);
    }
  };

  const handleRulerPointerUp = () => {
    dragStateRef.current = null;
  };

  const handleKeyframePointerDown = (
    e: React.PointerEvent<HTMLButtonElement>,
    constraintId: string,
    kfId: string,
    kfTime: number
  ) => {
    e.stopPropagation();
    const engine = engineRef.current;
    if (!engine) return;
    engine.selectConstraint(constraintId);
    engine.selectKeyframe(kfId);
    engine.pause();
    engine.seek(kfTime);
    dragStateRef.current = { kind: 'KEYFRAME', constraintId, kfId };
    timelineLaneRef.current?.setPointerCapture?.(e.pointerId);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const file = e.dataTransfer.files?.[0];
    if (file && /\.(glb|gltf)$/i.test(file.name)) {
      engineRef.current?.loadGlbFile(file);
    }
  };

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      engineRef.current?.loadGlbFile(file);
    }
    e.target.value = '';
  };

  const activeClip = snap?.clips.find((c) => c.id === snap.activeClipId) ?? null;
  const selectedSegment = snap?.segments.find((s) => s.id === snap.selectedSegmentId) ?? null;
  const selectedConstraint =
    snap?.constraints.find((c) => c.id === snap.selectedConstraintId) ?? null;
  const selectedKeyframeInfo = (() => {
    if (!activeClip || !snap?.selectedKeyframeId) return null;
    for (const tr of activeClip.tracks) {
      const kf = tr.keyframes.find((k) => k.id === snap.selectedKeyframeId);
      if (kf) return { constraintId: tr.constraintId, kf };
    }
    return null;
  })();

  const movableConstraints = (snap?.constraints ?? []).filter((c) => c.type !== 'FIXED');
  const duration = activeClip?.duration ?? 4.0;
  const playheadPct = duration > 0 ? Math.max(0, Math.min(100, (snap?.currentTime ?? 0) / duration * 100)) : 0;

  // Build ruler tick marks
  const rulerTicks: number[] = [];
  const tickStep = duration <= 3 ? 0.5 : duration <= 10 ? 1 : 2;
  for (let t = 0; t <= duration + 0.001; t += tickStep) {
    rulerTicks.push(Number(t.toFixed(2)));
  }

  // Hierarchy depth helper
  const orderedSegments = (() => {
    if (!snap) return [];
    const byParent = new Map<string | null, typeof snap.segments>();
    for (const s of snap.segments) {
      const key = s.parentId;
      const arr = byParent.get(key) ?? [];
      arr.push(s);
      byParent.set(key, arr);
    }
    const out: Array<{ seg: (typeof snap.segments)[number]; depth: number }> = [];
    const visited = new Set<string>();
    const walk = (parentId: string | null, depth: number) => {
      const kids = byParent.get(parentId) ?? [];
      for (const k of kids) {
        if (visited.has(k.id)) continue;
        visited.add(k.id);
        out.push({ seg: k, depth });
        walk(k.id, depth + 1);
      }
    };
    walk(null, 0);
    // Safety fallback for any unlinked node
    for (const s of snap.segments) {
      if (!visited.has(s.id)) out.push({ seg: s, depth: 0 });
    }
    return out;
  })();

  const updateNum = (
    c: MechanicalConstraint,
    key: 'minLimit' | 'maxLimit' | 'motorSpeed' | 'motorAmplitude',
    raw: string
  ) => {
    const val = parseFloat(raw);
    if (Number.isNaN(val)) return;
    engineRef.current?.updateConstraint(c.id, { [key]: val });
  };

  const updatePivotAxis = (c: MechanicalConstraint, axis: 'x' | 'y' | 'z', raw: string) => {
    const val = parseFloat(raw);
    if (Number.isNaN(val)) return;
    engineRef.current?.updateConstraint(c.id, {
      pivot: { ...c.pivot, [axis]: val },
    });
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-[#0E1117] text-[#E6ECF5] select-none overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
        setDragOver(true);
      }}
      onDragLeave={() => setDragOver(false)}
      onDrop={handleDrop}
    >
      {/* Hidden GLB/GLTF File Picker */}
      <input
        ref={fileInputRef}
        type="file"
        accept=".glb,.gltf"
        className="hidden"
        onChange={handleFilePick}
      />

      {/* Top Precision Toolbar */}
      <header className="relative z-20 flex h-11 shrink-0 items-center justify-between gap-2 border-b border-[#252E3D] bg-[#151A23] px-2.5 overflow-x-auto">
        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-7 items-center gap-1 rounded border border-[#2D3849] bg-[#1D2430] px-2 text-[11px] font-medium text-[#CBD5E1] hover:border-[#38BDF8] hover:text-white cursor-pointer whitespace-nowrap shrink-0"
            title="Return to game"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Back to Game</span>
          </button>

          <div className="h-4 w-px bg-[#2A3445] shrink-0" />

          <div className="flex items-center gap-1.5 shrink-0">
            <Box className="h-4 w-4 text-[#38BDF8]" aria-hidden="true" />
            <span className="text-[12px] font-semibold tracking-tight text-[#F1F5F9] whitespace-nowrap">
              KineticRig Studio
            </span>
          </div>

          <select
            value={snap?.activePreset === 'UPLOADED' ? 'UPLOADED' : snap?.activePreset ?? 'ROBOT_ARM'}
            onChange={(e) => {
              const v = e.target.value;
              if (v !== 'UPLOADED') {
                engineRef.current?.loadPreset(v as StudioPresetId);
              }
            }}
            aria-label="Select 3D rig preset"
            className="h-7 rounded border border-[#2D3849] bg-[#1D2430] px-2 text-[11px] font-medium text-[#E6ECF5] outline-none hover:border-[#38BDF8] cursor-pointer shrink-0"
          >
            {snap?.activePreset === 'UPLOADED' && (
              <option value="UPLOADED">{snap.modelName}</option>
            )}
            {PRESET_OPTIONS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </div>

        {/* Center Viewport & Camera Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center rounded border border-[#2B3546] bg-[#10141B] p-0.5 shrink-0">
            {VIEWPORT_MODES.map((m) => (
              <button
                key={m.id}
                type="button"
                onClick={() => engineRef.current?.setViewportMode(m.id)}
                className={`h-6 rounded px-2 text-[10.5px] font-medium whitespace-nowrap shrink-0 cursor-pointer transition-colors ${
                  snap?.viewportMode === m.id
                    ? 'bg-[#38BDF8] text-[#0B1117] font-semibold'
                    : 'text-[#9FB0C4] hover:text-white'
                }`}
              >
                {m.label}
              </button>
            ))}
          </div>

          <div className="hidden lg:flex items-center rounded border border-[#2B3546] bg-[#10141B] p-0.5 shrink-0">
            {(['PERSP', 'FRONT', 'SIDE', 'TOP'] as CameraPreset[]).map((cam) => (
              <button
                key={cam}
                type="button"
                onClick={() => engineRef.current?.setCameraPreset(cam)}
                className="h-6 rounded px-1.5 text-[10px] font-medium text-[#9FB0C4] hover:bg-[#1D2430] hover:text-white whitespace-nowrap shrink-0 cursor-pointer"
              >
                {cam === 'PERSP' ? 'Persp' : cam === 'FRONT' ? 'Front' : cam === 'SIDE' ? 'Side' : 'Top'}
              </button>
            ))}
            <button
              type="button"
              onClick={() => engineRef.current?.setCameraPreset('FRAME')}
              title="Frame model (F)"
              className="inline-flex h-6 w-6 items-center justify-center rounded text-[#9FB0C4] hover:bg-[#1D2430] hover:text-white cursor-pointer"
            >
              <Maximize2 className="h-3 w-3" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Right File & Export Controls */}
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex h-7 items-center gap-1 rounded border border-[#38BDF8]/60 bg-[#132638] px-2.5 text-[11px] font-medium text-[#BAE6FD] hover:bg-[#19354F] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Import GLB</span>
          </button>

          <button
            type="button"
            onClick={() => engineRef.current?.exportAnimatedGlb()}
            className="inline-flex h-7 items-center gap-1 rounded border border-[#F59E0B]/70 bg-[#2A1F10] px-2.5 text-[11px] font-medium text-[#FDE68A] hover:bg-[#3A2A14] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Export GLB</span>
          </button>

          {onUseInGame && (snap?.activePreset === 'UPLOADED' || snap?.activePreset === 'VIRADHA_GLB' || snap?.activePreset === 'BULL_GLTF') && (
            <button
              type="button"
              onClick={() => {
                const src = engineRef.current?.getActiveGameSource();
                if (src) {
                  onUseInGame(src.source, src.name);
                  onClose();
                }
              }}
              className="inline-flex h-7 items-center gap-1 rounded bg-emerald-400 px-2.5 text-[11px] font-semibold text-[#08130D] hover:bg-emerald-300 whitespace-nowrap shrink-0 cursor-pointer"
              title="Automatically rig skeleton & animations and play as this character in the game"
            >
              <Play className="h-3 w-3 fill-current" aria-hidden="true" />
              <span>Play in Game</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => engineRef.current?.exportRigJson()}
            title="Export JSON rig manifest"
            className="inline-flex h-7 items-center gap-1 rounded border border-[#2D3849] bg-[#1D2430] px-2 text-[11px] font-medium text-[#CBD5E1] hover:border-[#38BDF8] whitespace-nowrap shrink-0 cursor-pointer"
          >
            <FileJson className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="hidden sm:inline">JSON</span>
          </button>
        </div>
      </header>

      {/* Main Split Workspace */}
      <div className="relative flex flex-1 min-h-0 overflow-hidden">
        {/* Left Sidebar: Segmentation, Viewport Helpers & Segment Hierarchy */}
        {!zenHidden && (
          <aside
            className={`relative z-10 flex shrink-0 flex-col border-r border-[#252E3D] bg-[#151A23] transition-[width] duration-150 ${
              leftOpen ? 'w-[258px]' : 'w-8'
            }`}
          >
            <button
              type="button"
              onClick={() => setLeftOpen((v) => !v)}
              title={leftOpen ? 'Collapse hierarchy panel' : 'Expand hierarchy panel'}
              className="flex h-8 w-full shrink-0 items-center justify-between border-b border-[#232C3B] px-2 text-[11px] font-semibold text-[#CBD5E1] hover:bg-[#1B2230] cursor-pointer"
            >
              {leftOpen && (
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Layers className="h-3.5 w-3.5 text-[#38BDF8]" aria-hidden="true" />
                  <span>Rig &amp; Segmentation</span>
                </span>
              )}
              {leftOpen ? (
                <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
            </button>

            {leftOpen && snap && (
              <div
                className="flex-1 overflow-y-auto p-2.5 space-y-3"
                style={{ touchAction: 'pan-y' }}
              >
                {/* Auto Segmentation Controls */}
                <section className="space-y-2 rounded border border-[#242D3C] bg-[#11151D] p-2.5">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-[#E6ECF5]">
                      Auto-Segmentation
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#7F90A6]">
                      {snap.meshStats.segmentCount} parts
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-1">
                    {SEG_METHODS.map((m) => (
                      <button
                        key={m.id}
                        type="button"
                        onClick={() => engineRef.current?.runSegmentation(m.id)}
                        className={`h-6 rounded border px-1.5 text-[10px] font-medium cursor-pointer transition-colors ${
                          snap.segmentationMethod === m.id
                            ? 'border-[#38BDF8] bg-[#153147] text-[#E0F2FE]'
                            : 'border-[#273142] bg-[#1A212D] text-[#9FB0C4] hover:text-white'
                        }`}
                      >
                        {m.label}
                      </button>
                    ))}
                  </div>

                  {snap.segmentationMethod === 'SPATIAL_AXIS' && (
                    <div className="space-y-1">
                      <div className="flex items-center justify-between text-[10px] text-[#9FB0C4]">
                        <span>Axis Slices</span>
                        <span className="font-mono-tabular text-[#E6ECF5]">
                          {snap.spatialSliceCount}
                        </span>
                      </div>
                      <input
                        type="range"
                        min={2}
                        max={12}
                        step={1}
                        value={snap.spatialSliceCount}
                        onChange={(e) =>
                          engineRef.current?.runSegmentation(
                            'SPATIAL_AXIS',
                            Number(e.target.value)
                          )
                        }
                        className="w-full accent-[#38BDF8] cursor-pointer"
                      />
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      engineRef.current?.runSegmentation(
                        snap.segmentationMethod,
                        snap.spatialSliceCount
                      )
                    }
                    className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded bg-[#38BDF8] text-[11px] font-semibold text-[#0B1117] hover:bg-[#5CC9F9] cursor-pointer"
                  >
                    <Scissors className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Auto-Segment &amp; Rig</span>
                  </button>
                </section>

                {/* Exploded View & Viewport Overlays */}
                <section className="space-y-2 rounded border border-[#242D3C] bg-[#11151D] p-2.5">
                  <div className="space-y-1">
                    <div className="flex items-center justify-between text-[10.5px]">
                      <span className="text-[#CBD5E1] font-medium">Exploded View</span>
                      <span className="font-mono-tabular text-[#38BDF8]">
                        {Math.round(snap.explodeAmount * 100)}%
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={snap.explodeAmount}
                      onChange={(e) =>
                        engineRef.current?.setExplodeAmount(Number(e.target.value))
                      }
                      className="w-full accent-[#F59E0B] cursor-pointer"
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-1 pt-0.5">
                    {(
                      [
                        ['showRigHelpers', 'Rig Pins', Crosshair],
                        ['showLimitArcs', 'Limit Arcs', RotateCcw],
                        ['showGrid', 'Grid', Grid3x3],
                        ['showWireOverlay', 'Wire Edges', Box],
                        ['showAxes', 'Axes', Move3d],
                        ['pivotGizmoActive', 'Pivot Gizmo', Move3d],
                      ] as const
                    ).map(([key, label, Icon]) => {
                      const on = snap[key];
                      return (
                        <button
                          key={key}
                          type="button"
                          onClick={() => engineRef.current?.setToggle(key, !on)}
                          className={`inline-flex h-6 items-center gap-1 rounded border px-1.5 text-[10px] font-medium cursor-pointer transition-colors ${
                            on
                              ? key === 'pivotGizmoActive'
                                ? 'border-[#F59E0B] bg-[#2D210E] text-[#FDE68A]'
                                : 'border-[#38BDF8]/75 bg-[#122B3F] text-[#BAE6FD]'
                              : 'border-[#273142] bg-[#1A212D] text-[#8B9BB0] hover:text-white'
                          }`}
                        >
                          <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
                          <span className="truncate">{label}</span>
                        </button>
                      );
                    })}
                  </div>
                </section>

                {/* Clickable Segment Hierarchy Tree */}
                <section className="space-y-1.5">
                  <div className="flex items-center justify-between px-0.5">
                    <span className="text-[11px] font-semibold text-[#CBD5E1]">
                      Segment Hierarchy
                    </span>
                    <span className="font-mono-tabular text-[10px] text-[#7F90A6]">
                      {snap.meshStats.triangleCount.toLocaleString()} tris
                    </span>
                  </div>

                  <div className="space-y-0.5">
                    {orderedSegments.map(({ seg, depth }) => {
                      const selected = seg.id === snap.selectedSegmentId;
                      const joint = snap.constraints.find((c) => c.segmentId === seg.id);
                      return (
                        <div
                          key={seg.id}
                          style={{ paddingLeft: `${6 + Math.min(depth, 6) * 11}px` }}
                          className={`group flex h-7 items-center justify-between gap-1 rounded pr-1 text-[11px] cursor-pointer transition-colors ${
                            selected
                              ? 'bg-[#173046] text-[#F0F9FF]'
                              : 'text-[#B5C4D6] hover:bg-[#1C2330]'
                          }`}
                          onClick={() => engineRef.current?.selectSegment(seg.id)}
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            <span
                              className="h-2.5 w-2.5 rounded-[2px] shrink-0"
                              style={{ backgroundColor: seg.color }}
                            />
                            <span className="truncate font-medium">{seg.name}</span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            {joint && (
                              <span
                                className={`font-mono-tabular text-[9px] px-1 rounded ${
                                  joint.type === 'FIXED'
                                    ? 'text-[#7F90A6]'
                                    : joint.type === 'SLIDER'
                                    ? 'bg-[#2A200E] text-[#FBBF24]'
                                    : 'bg-[#122738] text-[#7DD3FC]'
                                }`}
                              >
                                {joint.type === 'HINGE'
                                  ? `H·${joint.axis}`
                                  : joint.type === 'SLIDER'
                                  ? `S·${joint.axis}`
                                  : joint.type === 'BALL'
                                  ? 'B'
                                  : 'FX'}
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                engineRef.current?.toggleSegmentVisibility(seg.id);
                              }}
                              title={seg.visible ? 'Hide segment' : 'Show segment'}
                              className="flex h-5 w-5 items-center justify-center rounded text-[#7F90A6] hover:text-white cursor-pointer"
                            >
                              {seg.visible ? (
                                <Eye className="h-3 w-3" aria-hidden="true" />
                              ) : (
                                <EyeOff className="h-3 w-3 text-[#64748B]" aria-hidden="true" />
                              )}
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            )}
          </aside>
        )}

        {/* Center 3D Technical Rigging Viewport */}
        <main className="relative flex-1 min-w-0 overflow-hidden bg-[#0E1117]">
          <div
            ref={mountRef}
            className="h-full w-full"
            style={{ touchAction: 'none' }}
          />

          {/* Compact Corner Viewport Readout (no backdrop-blur, minimal chrome) */}
          {snap && !zenHidden && (
            <div className="pointer-events-none absolute left-2.5 top-2.5 flex items-center gap-2 rounded border border-[#263042] bg-[#11151D]/90 px-2.5 py-1 font-mono-tabular text-[10px] text-[#9FB0C4]">
              <span className="text-[#E6ECF5] font-medium">{snap.modelName}</span>
              <span className="text-[#3C4A60]">|</span>
              <span>
                {snap.meshStats.dimensions.x} × {snap.meshStats.dimensions.y} ×{' '}
                {snap.meshStats.dimensions.z} m
              </span>
              <span className="text-[#3C4A60]">|</span>
              <span>{snap.meshStats.constraintCount} joints</span>
            </div>
          )}

          {/* Subtle Bottom-Left Status Note */}
          {snap && !zenHidden && (
            <div className="pointer-events-none absolute bottom-2.5 left-2.5 rounded border border-[#242D3C] bg-[#11151D]/90 px-2 py-0.5 text-[10px] text-[#94A3B8]">
              {snap.statusText} · Press H to toggle panels
            </div>
          )}

          {zenHidden && (
            <button
              type="button"
              onClick={() => setZenHidden(false)}
              className="absolute right-3 top-3 rounded border border-[#38BDF8]/60 bg-[#11151D] px-2.5 py-1 text-[11px] font-medium text-[#BAE6FD] cursor-pointer"
            >
              Show Panels (H)
            </button>
          )}

          {/* Loading Overlay */}
          {snap?.isLoading && (
            <div className="absolute inset-0 z-30 flex items-center justify-center bg-[#0E1117]/80">
              <div className="rounded border border-[#38BDF8]/50 bg-[#151A23] px-5 py-3 text-center space-y-1">
                <div className="text-xs font-semibold text-[#E6ECF5]">{snap.statusText}</div>
                <div className="text-[11px] text-[#94A3B8]">Parsing geometry and solving seams</div>
              </div>
            </div>
          )}

          {/* Error Toast */}
          {snap?.errorText && (
            <div className="absolute bottom-3 right-3 z-30 max-w-[340px] rounded border border-rose-400/60 bg-[#261115] px-3 py-2 text-[11px] text-rose-200">
              {snap.errorText}
            </div>
          )}

          {/* Drag-and-Drop GLB Import Overlay */}
          {dragOver && (
            <div className="pointer-events-none absolute inset-3 z-40 flex flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed border-[#38BDF8] bg-[#0D1A26]/88 text-[#E0F2FE]">
              <FolderOpen className="h-9 w-9 text-[#38BDF8]" aria-hidden="true" />
              <div className="text-sm font-semibold">Drop .GLB or .GLTF to Auto-Rig</div>
              <div className="text-xs text-[#9FB0C4]">
                Automatically segments meshes and generates mechanical joint constraints
              </div>
            </div>
          )}
        </main>

        {/* Right Sidebar: Constraint Inspector */}
        {!zenHidden && (
          <aside
            className={`relative z-10 flex shrink-0 flex-col border-l border-[#252E3D] bg-[#151A23] transition-[width] duration-150 ${
              rightOpen ? 'w-[272px]' : 'w-8'
            }`}
          >
            <button
              type="button"
              onClick={() => setRightOpen((v) => !v)}
              title={rightOpen ? 'Collapse inspector' : 'Expand inspector'}
              className="flex h-8 w-full shrink-0 items-center justify-between border-b border-[#232C3B] px-2 text-[11px] font-semibold text-[#CBD5E1] hover:bg-[#1B2230] cursor-pointer"
            >
              {rightOpen ? (
                <ChevronRight className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              ) : (
                <ChevronLeft className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              )}
              {rightOpen && (
                <span className="inline-flex items-center gap-1.5 truncate">
                  <Sliders className="h-3.5 w-3.5 text-[#F59E0B]" aria-hidden="true" />
                  <span>Constraint Inspector</span>
                </span>
              )}
            </button>

            {rightOpen && snap && (
              <div
                className="flex-1 overflow-y-auto p-2.5 space-y-3"
                style={{ touchAction: 'pan-y' }}
              >
                {selectedSegment ? (
                  <>
                    {/* Selected Segment Header & Parent Link */}
                    <section className="space-y-2 rounded border border-[#242D3C] bg-[#11151D] p-2.5">
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          <span
                            className="h-3 w-3 rounded-[2px] shrink-0"
                            style={{ backgroundColor: selectedSegment.color }}
                          />
                          <span className="truncate text-[12px] font-semibold text-[#F1F5F9]">
                            {selectedSegment.name}
                          </span>
                        </div>
                        <span className="font-mono-tabular text-[10px] text-[#7F90A6] shrink-0">
                          {selectedSegment.triangleCount} tris
                        </span>
                      </div>

                      <div className="space-y-1">
                        <label className="block text-[10px] font-medium text-[#94A3B8]">
                          Parent Segment
                        </label>
                        <select
                          value={selectedSegment.parentId ?? ''}
                          onChange={(e) =>
                            engineRef.current?.reparentSegment(
                              selectedSegment.id,
                              e.target.value || null
                            )
                          }
                          className="h-7 w-full rounded border border-[#2B3546] bg-[#1A212D] px-2 text-[11px] text-[#E6ECF5] outline-none cursor-pointer"
                        >
                          <option value="">None (Root Body)</option>
                          {snap.segments
                            .filter((s) => s.id !== selectedSegment.id)
                            .map((s) => (
                              <option key={s.id} value={s.id}>
                                {s.name}
                              </option>
                            ))}
                        </select>
                      </div>
                    </section>

                    {selectedConstraint ? (
                      <>
                        {/* Joint Type & Axis */}
                        <section className="space-y-2 rounded border border-[#242D3C] bg-[#11151D] p-2.5">
                          <div className="space-y-1">
                            <span className="text-[10px] font-medium text-[#94A3B8]">
                              Mechanical Constraint
                            </span>
                            <div className="grid grid-cols-4 gap-1">
                              {JOINT_TYPES.map((jt) => (
                                <button
                                  key={jt.id}
                                  type="button"
                                  onClick={() =>
                                    engineRef.current?.updateConstraint(selectedConstraint.id, {
                                      type: jt.id,
                                    })
                                  }
                                  className={`h-6 rounded border text-[10px] font-medium cursor-pointer ${
                                    selectedConstraint.type === jt.id
                                      ? 'border-[#F59E0B] bg-[#302310] text-[#FDE68A]'
                                      : 'border-[#273142] bg-[#1A212D] text-[#9FB0C4] hover:text-white'
                                  }`}
                                >
                                  {jt.label}
                                </button>
                              ))}
                            </div>
                          </div>

                          {selectedConstraint.type !== 'FIXED' && (
                            <div className="space-y-1">
                              <span className="text-[10px] font-medium text-[#94A3B8]">
                                Joint Axis
                              </span>
                              <div className="grid grid-cols-3 gap-1">
                                {AXES.map((ax) => (
                                  <button
                                    key={ax}
                                    type="button"
                                    onClick={() =>
                                      engineRef.current?.updateConstraint(selectedConstraint.id, {
                                        axis: ax,
                                      })
                                    }
                                    className={`h-6 rounded border font-mono-tabular text-[11px] font-semibold cursor-pointer ${
                                      selectedConstraint.axis === ax
                                        ? ax === 'X'
                                          ? 'border-rose-400 bg-rose-500/20 text-rose-200'
                                          : ax === 'Y'
                                          ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                          : 'border-sky-400 bg-sky-500/20 text-sky-200'
                                        : 'border-[#273142] bg-[#1A212D] text-[#9FB0C4]'
                                    }`}
                                  >
                                    {ax}
                                  </button>
                                ))}
                              </div>
                            </div>
                          )}
                        </section>

                        {/* Live Value Slider & Hard Limits */}
                        {selectedConstraint.type !== 'FIXED' && (
                          <section className="space-y-2.5 rounded border border-[#242D3C] bg-[#11151D] p-2.5">
                            <div className="space-y-1">
                              <div className="flex items-center justify-between text-[10.5px]">
                                <span className="font-medium text-[#CBD5E1]">
                                  {selectedConstraint.type === 'SLIDER'
                                    ? 'Live Displacement'
                                    : 'Live Angle'}
                                </span>
                                <span className="font-mono-tabular font-semibold text-[#F59E0B]">
                                  {selectedConstraint.value.toFixed(
                                    selectedConstraint.type === 'SLIDER' ? 2 : 1
                                  )}
                                  {selectedConstraint.type === 'SLIDER' ? ' m' : '°'}
                                </span>
                              </div>
                              <input
                                type="range"
                                min={selectedConstraint.minLimit}
                                max={selectedConstraint.maxLimit}
                                step={selectedConstraint.type === 'SLIDER' ? 0.01 : 0.5}
                                value={selectedConstraint.value}
                                onChange={(e) =>
                                  engineRef.current?.setConstraintValue(
                                    selectedConstraint.id,
                                    Number(e.target.value)
                                  )
                                }
                                className="w-full accent-[#F59E0B] cursor-pointer"
                              />
                            </div>

                            <div className="grid grid-cols-2 gap-2">
                              <div className="space-y-0.5">
                                <label className="text-[10px] text-[#94A3B8]">
                                  Min ({selectedConstraint.type === 'SLIDER' ? 'm' : '°'})
                                </label>
                                <input
                                  type="number"
                                  step={selectedConstraint.type === 'SLIDER' ? 0.05 : 5}
                                  value={selectedConstraint.minLimit}
                                  onChange={(e) =>
                                    updateNum(selectedConstraint, 'minLimit', e.target.value)
                                  }
                                  className="h-7 w-full rounded border border-[#2B3546] bg-[#1A212D] px-2 font-mono-tabular text-[11px] text-[#E6ECF5] outline-none"
                                />
                              </div>
                              <div className="space-y-0.5">
                                <label className="text-[10px] text-[#94A3B8]">
                                  Max ({selectedConstraint.type === 'SLIDER' ? 'm' : '°'})
                                </label>
                                <input
                                  type="number"
                                  step={selectedConstraint.type === 'SLIDER' ? 0.05 : 5}
                                  value={selectedConstraint.maxLimit}
                                  onChange={(e) =>
                                    updateNum(selectedConstraint, 'maxLimit', e.target.value)
                                  }
                                  className="h-7 w-full rounded border border-[#2B3546] bg-[#1A212D] px-2 font-mono-tabular text-[11px] text-[#E6ECF5] outline-none"
                                />
                              </div>
                            </div>

                            <button
                              type="button"
                              onClick={() =>
                                engineRef.current?.addOrUpdateKeyframe(
                                  selectedConstraint.id,
                                  defaultInterp
                                )
                              }
                              className="inline-flex h-7 w-full items-center justify-center gap-1.5 rounded border border-[#38BDF8]/60 bg-[#13293D] text-[11px] font-medium text-[#BAE6FD] hover:bg-[#193650] cursor-pointer"
                            >
                              <Diamond className="h-3 w-3 text-[#38BDF8]" aria-hidden="true" />
                              <span>Key Current Value (K)</span>
                            </button>
                          </section>
                        )}

                        {/* Joint Pivot Coordinates + Gizmo Toggle */}
                        <section className="space-y-2 rounded border border-[#242D3C] bg-[#11151D] p-2.5">
                          <div className="flex items-center justify-between">
                            <span className="text-[10.5px] font-medium text-[#CBD5E1]">
                              Pivot Origin (m)
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                engineRef.current?.setToggle(
                                  'pivotGizmoActive',
                                  !snap.pivotGizmoActive
                                )
                              }
                              className={`inline-flex h-5 items-center gap-1 rounded border px-1.5 text-[9.5px] font-medium cursor-pointer ${
                                snap.pivotGizmoActive
                                  ? 'border-[#F59E0B] bg-[#302310] text-[#FDE68A]'
                                  : 'border-[#2B3546] bg-[#1A212D] text-[#9FB0C4]'
                              }`}
                            >
                              <Move3d className="h-2.5 w-2.5" aria-hidden="true" />
                              <span>{snap.pivotGizmoActive ? 'Gizmo On' : 'Edit Gizmo'}</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-1.5">
                            {(['x', 'y', 'z'] as const).map((ax) => (
                              <div key={ax} className="space-y-0.5">
                                <label className="block font-mono-tabular text-[9.5px] text-[#7F90A6] uppercase">
                                  {ax}
                                </label>
                                <input
                                  type="number"
                                  step={0.02}
                                  value={selectedConstraint.pivot[ax]}
                                  onChange={(e) =>
                                    updatePivotAxis(selectedConstraint, ax, e.target.value)
                                  }
                                  className="h-7 w-full rounded border border-[#2B3546] bg-[#1A212D] px-1.5 font-mono-tabular text-[10.5px] text-[#E6ECF5] outline-none"
                                />
                              </div>
                            ))}
                          </div>
                        </section>

                        {/* Motorized Joint Oscillator */}
                        {selectedConstraint.type !== 'FIXED' && (
                          <section className="space-y-2 rounded border border-[#242D3C] bg-[#11151D] p-2.5">
                            <div className="flex items-center justify-between">
                              <span className="text-[10.5px] font-medium text-[#CBD5E1]">
                                Motor Drive
                              </span>
                              <button
                                type="button"
                                onClick={() =>
                                  engineRef.current?.updateConstraint(selectedConstraint.id, {
                                    motorEnabled: !selectedConstraint.motorEnabled,
                                  })
                                }
                                className={`h-5 rounded border px-2 text-[10px] font-semibold cursor-pointer ${
                                  selectedConstraint.motorEnabled
                                    ? 'border-emerald-400 bg-emerald-500/20 text-emerald-200'
                                    : 'border-[#2B3546] bg-[#1A212D] text-[#8B9BB0]'
                                }`}
                              >
                                {selectedConstraint.motorEnabled ? 'Active' : 'Off'}
                              </button>
                            </div>
                            {selectedConstraint.motorEnabled && (
                              <div className="grid grid-cols-2 gap-2">
                                <div className="space-y-0.5">
                                  <label className="text-[10px] text-[#94A3B8]">Speed</label>
                                  <input
                                    type="number"
                                    step={0.2}
                                    min={0.1}
                                    max={8}
                                    value={selectedConstraint.motorSpeed}
                                    onChange={(e) =>
                                      updateNum(selectedConstraint, 'motorSpeed', e.target.value)
                                    }
                                    className="h-7 w-full rounded border border-[#2B3546] bg-[#1A212D] px-2 font-mono-tabular text-[11px] text-[#E6ECF5] outline-none"
                                  />
                                </div>
                                <div className="space-y-0.5">
                                  <label className="text-[10px] text-[#94A3B8]">Amplitude</label>
                                  <input
                                    type="number"
                                    step={selectedConstraint.type === 'SLIDER' ? 0.05 : 5}
                                    min={0}
                                    value={selectedConstraint.motorAmplitude}
                                    onChange={(e) =>
                                      updateNum(
                                        selectedConstraint,
                                        'motorAmplitude',
                                        e.target.value
                                      )
                                    }
                                    className="h-7 w-full rounded border border-[#2B3546] bg-[#1A212D] px-2 font-mono-tabular text-[11px] text-[#E6ECF5] outline-none"
                                  />
                                </div>
                              </div>
                            )}
                          </section>
                        )}
                      </>
                    ) : (
                      <div className="rounded border border-[#242D3C] bg-[#11151D] p-3 text-[11px] text-[#94A3B8]">
                        This is the root body segment. Select a parent segment above to attach a
                        mechanical joint.
                      </div>
                    )}
                  </>
                ) : (
                  <div className="rounded border border-[#242D3C] bg-[#11151D] p-3 text-[11px] text-[#94A3B8]">
                    Click any mesh part in the viewport or hierarchy list to inspect its mechanical
                    constraint and pivot limits.
                  </div>
                )}
              </div>
            )}
          </aside>
        )}
      </div>

      {/* Bottom Collapsible Keyframe Timeline Dock */}
      {!zenHidden && (
        <section
          className={`relative z-20 flex shrink-0 flex-col border-t border-[#252E3D] bg-[#151A23] transition-[height] duration-150 ${
            bottomOpen ? 'h-[196px]' : 'h-9'
          }`}
        >
          {/* Transport Header Bar */}
          <div className="flex h-9 shrink-0 items-center justify-between gap-2 border-b border-[#232C3B] px-2.5 overflow-x-auto">
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={() => (snap?.playing ? engineRef.current?.pause() : engineRef.current?.play())}
                className="inline-flex h-6 w-7 items-center justify-center rounded bg-[#38BDF8] text-[#0B1117] hover:bg-[#5CC9F9] cursor-pointer"
                title="Play / Pause (Space)"
              >
                {snap?.playing ? (
                  <Pause className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                ) : (
                  <Play className="h-3.5 w-3.5 fill-current" aria-hidden="true" />
                )}
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.stop()}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#2D3849] bg-[#1D2430] text-[#CBD5E1] hover:text-white cursor-pointer"
                title="Stop & Reset"
              >
                <Square className="h-3 w-3 fill-current" aria-hidden="true" />
              </button>
              <button
                type="button"
                onClick={() => engineRef.current?.setLoop(!snap?.loop)}
                className={`inline-flex h-6 w-6 items-center justify-center rounded border cursor-pointer ${
                  snap?.loop
                    ? 'border-[#38BDF8] bg-[#132C42] text-[#7DD3FC]'
                    : 'border-[#2D3849] bg-[#1D2430] text-[#7F90A6]'
                }`}
                title="Toggle Loop"
              >
                <Repeat className="h-3 w-3" aria-hidden="true" />
              </button>

              <span className="ml-1 font-mono-tabular text-[11px] font-medium text-[#E6ECF5] whitespace-nowrap">
                {formatTime(snap?.currentTime ?? 0)}{' '}
                <span className="text-[#64748B]">/ {formatTime(duration)}</span>
              </span>

              <div className="flex items-center rounded border border-[#273142] bg-[#10141B] p-0.5 ml-1">
                {SPEED_OPTIONS.map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => engineRef.current?.setPlaybackRate(sp)}
                    className={`h-5 rounded px-1.5 font-mono-tabular text-[9.5px] cursor-pointer ${
                      snap?.playbackRate === sp
                        ? 'bg-[#283548] text-white font-semibold'
                        : 'text-[#8B9BB0] hover:text-white'
                    }`}
                  >
                    {sp}×
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              <select
                value={snap?.activeClipId ?? ''}
                onChange={(e) => engineRef.current?.selectClip(e.target.value)}
                aria-label="Active animation clip"
                className="h-6 rounded border border-[#2D3849] bg-[#1D2430] px-2 text-[10.5px] text-[#E6ECF5] outline-none cursor-pointer"
              >
                {(snap?.clips ?? []).map((cl) => (
                  <option key={cl.id} value={cl.id}>
                    {cl.name}
                  </option>
                ))}
              </select>

              <button
                type="button"
                onClick={() =>
                  engineRef.current?.createNewClip(`Take ${(snap?.clips.length ?? 0) + 1}`, 4.0)
                }
                title="Create new animation clip"
                className="inline-flex h-6 items-center gap-1 rounded border border-[#2D3849] bg-[#1D2430] px-1.5 text-[10px] text-[#CBD5E1] hover:border-[#38BDF8] whitespace-nowrap cursor-pointer"
              >
                <Plus className="h-3 w-3" aria-hidden="true" />
                <span>Clip</span>
              </button>

              <button
                type="button"
                onClick={() => engineRef.current?.generateAutoDemoClip()}
                title="Auto-generate procedural cycle across all joints"
                className="inline-flex h-6 items-center gap-1 rounded border border-[#F59E0B]/60 bg-[#281E0E] px-2 text-[10px] font-medium text-[#FDE68A] hover:bg-[#362712] whitespace-nowrap cursor-pointer"
              >
                <Sparkles className="h-3 w-3" aria-hidden="true" />
                <span>Auto Animate</span>
              </button>

              <div className="h-4 w-px bg-[#2A3445]" />

              <select
                value={selectedKeyframeInfo ? selectedKeyframeInfo.kf.interpolation : defaultInterp}
                onChange={(e) => {
                  const val = e.target.value as KeyframeInterpolation;
                  setDefaultInterp(val);
                  if (selectedKeyframeInfo) {
                    engineRef.current?.updateKeyframeInterpolation(
                      selectedKeyframeInfo.constraintId,
                      selectedKeyframeInfo.kf.id,
                      val
                    );
                  }
                }}
                aria-label="Keyframe interpolation curve"
                className="h-6 rounded border border-[#2D3849] bg-[#1D2430] px-1.5 text-[10px] text-[#CBD5E1] outline-none cursor-pointer"
              >
                {INTERP_MODES.map((im) => (
                  <option key={im.id} value={im.id}>
                    {im.label}
                  </option>
                ))}
              </select>

              <button
                type="button"
                disabled={!selectedConstraint || selectedConstraint.type === 'FIXED'}
                onClick={() => engineRef.current?.addOrUpdateKeyframe(undefined, defaultInterp)}
                className="inline-flex h-6 items-center gap-1 rounded border border-[#38BDF8]/60 bg-[#13293D] px-2 text-[10px] font-medium text-[#BAE6FD] disabled:opacity-40 whitespace-nowrap cursor-pointer"
                title="Insert keyframe at playhead (K)"
              >
                <Diamond className="h-2.5 w-2.5" aria-hidden="true" />
                <span>Add Key</span>
              </button>

              <button
                type="button"
                disabled={!selectedKeyframeInfo}
                onClick={() => {
                  if (selectedKeyframeInfo) {
                    engineRef.current?.deleteKeyframe(
                      selectedKeyframeInfo.constraintId,
                      selectedKeyframeInfo.kf.id
                    );
                  }
                }}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#2D3849] bg-[#1D2430] text-[#94A3B8] hover:border-rose-400 hover:text-rose-300 disabled:opacity-35 cursor-pointer"
                title="Delete selected keyframe"
              >
                <Trash2 className="h-3 w-3" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => setBottomOpen((v) => !v)}
                className="inline-flex h-6 w-6 items-center justify-center rounded border border-[#2D3849] bg-[#1D2430] text-[#CBD5E1] cursor-pointer"
                title={bottomOpen ? 'Collapse timeline' : 'Expand timeline'}
              >
                {bottomOpen ? (
                  <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                ) : (
                  <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                )}
              </button>
            </div>
          </div>

          {/* Scrollable Track Rows + Interactive Time Ruler */}
          {bottomOpen && (
            <div className="flex flex-1 min-h-0 overflow-hidden bg-[#10141C]">
              {/* Track Labels Column */}
              <div className="flex w-[168px] shrink-0 flex-col border-r border-[#232C3B] bg-[#131821]">
                <div className="flex h-6 shrink-0 items-center justify-between border-b border-[#232C3B] px-2 text-[10px] text-[#7F90A6]">
                  <span>Joint Tracks</span>
                  <span className="font-mono-tabular">{movableConstraints.length}</span>
                </div>
                <div className="flex-1 overflow-y-auto" style={{ touchAction: 'pan-y' }}>
                  {movableConstraints.map((c) => {
                    const selected = c.id === snap?.selectedConstraintId;
                    return (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => engineRef.current?.selectConstraint(c.id)}
                        className={`flex h-7 w-full items-center justify-between gap-1 border-b border-[#1C2330] px-2 text-left text-[10.5px] cursor-pointer ${
                          selected
                            ? 'bg-[#173046] text-[#F0F9FF] font-medium'
                            : 'text-[#9FB0C4] hover:bg-[#19202C]'
                        }`}
                      >
                        <span className="truncate">{c.name.replace(/ Joint$/, '')}</span>
                        <span className="font-mono-tabular text-[9px] text-[#64748B] shrink-0">
                          {c.axis}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Time Ruler & Keyframe Diamond Lanes */}
              <div
                ref={timelineLaneRef}
                className="relative flex flex-1 flex-col min-w-0 overflow-x-hidden overflow-y-auto"
                style={{ touchAction: 'none' }}
                onPointerMove={handleRulerPointerMove}
                onPointerUp={handleRulerPointerUp}
                onPointerCancel={handleRulerPointerUp}
              >
                {/* Ruler Bar */}
                <div
                  onPointerDown={handleRulerPointerDown}
                  className="sticky top-0 z-10 h-6 w-full shrink-0 border-b border-[#232C3B] bg-[#131821] cursor-ew-resize"
                >
                  {rulerTicks.map((tk) => {
                    const pct = (tk / Math.max(0.01, duration)) * 100;
                    return (
                      <div
                        key={tk}
                        className="pointer-events-none absolute bottom-0 flex flex-col items-start"
                        style={{ left: `${pct}%` }}
                      >
                        <span className="pl-1 font-mono-tabular text-[9px] text-[#7F90A6] leading-none mb-0.5">
                          {tk.toFixed(tk % 1 === 0 ? 0 : 1)}s
                        </span>
                        <span className="h-1.5 w-px bg-[#334155]" />
                      </div>
                    );
                  })}
                </div>

                {/* Keyframe Lanes */}
                <div className="relative flex-1">
                  {/* Subtle vertical grid lines */}
                  {rulerTicks.map((tk) => (
                    <div
                      key={`g_${tk}`}
                      className="pointer-events-none absolute inset-y-0 w-px bg-[#1B2330]"
                      style={{ left: `${(tk / Math.max(0.01, duration)) * 100}%` }}
                    />
                  ))}

                  {movableConstraints.map((c) => {
                    const tr = activeClip?.tracks.find((t) => t.constraintId === c.id);
                    const selected = c.id === snap?.selectedConstraintId;
                    return (
                      <div
                        key={`lane_${c.id}`}
                        className={`relative h-7 border-b border-[#1A212E] ${
                          selected ? 'bg-[#132231]/65' : ''
                        }`}
                        onDoubleClick={(e) => {
                          const t = timeFromClientX(e.clientX, duration);
                          engineRef.current?.selectConstraint(c.id);
                          engineRef.current?.seek(t);
                          engineRef.current?.addOrUpdateKeyframe(c.id, defaultInterp);
                        }}
                      >
                        {/* Active duration span bar connecting first to last keyframe */}
                        {tr && tr.keyframes.length >= 2 && (
                          <div
                            className="pointer-events-none absolute top-1/2 h-[2px] -translate-y-1/2 bg-[#38BDF8]/35"
                            style={{
                              left: `${(tr.keyframes[0].time / Math.max(0.01, duration)) * 100}%`,
                              width: `${
                                ((tr.keyframes[tr.keyframes.length - 1].time - tr.keyframes[0].time) /
                                  Math.max(0.01, duration)) *
                                100
                              }%`,
                            }}
                          />
                        )}

                        {tr?.keyframes.map((kf) => {
                          const pct = (kf.time / Math.max(0.01, duration)) * 100;
                          const isKfSel = kf.id === snap?.selectedKeyframeId;
                          return (
                            <button
                              key={kf.id}
                              type="button"
                              onPointerDown={(e) =>
                                handleKeyframePointerDown(e, c.id, kf.id, kf.time)
                              }
                              title={`${c.name}: ${kf.value} at ${kf.time.toFixed(2)}s (${kf.interpolation})`}
                              className={`absolute top-1/2 h-2.5 w-2.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border cursor-ew-resize transition-transform ${
                                isKfSel
                                  ? 'scale-125 border-white bg-[#F59E0B] z-10'
                                  : 'border-[#0B1117] bg-[#38BDF8] hover:scale-125 hover:bg-[#7DD3FC]'
                              }`}
                              style={{ left: `${pct}%` }}
                            />
                          );
                        })}
                      </div>
                    );
                  })}

                  {/* Vertical Playhead Line */}
                  <div
                    className="pointer-events-none absolute inset-y-0 z-20 w-[1.5px] bg-[#F59E0B]"
                    style={{ left: `${playheadPct}%` }}
                  >
                    <div className="absolute -top-1 left-1/2 h-2.5 w-2.5 -translate-x-1/2 rotate-45 bg-[#F59E0B]" />
                  </div>
                </div>
              </div>
            </div>
          )}
        </section>
      )}
    </div>
  );
};
