import React, { useCallback, useRef, useState } from 'react';
import {
  Flame,
  Navigation,
  ArrowUp,
  Zap,
  Crosshair,
  EyeOff,
  Eye,
  Compass,
  Crown,
  Sparkles,
  Swords,
  Wind,
  Hand,
} from 'lucide-react';
import { ASTRA_CONFIG } from '../engine/astraConfig';
import { HERO_PROFILES } from '../engine/heroProfiles';
import {
  AstraId,
  AstraStatusEntry,
  MountKind,
  PlayableHeroId,
} from '../types/world';
import { soundEngine } from '../utils/audio';
import {
  computeControlPixelRect,
  CONTROL_META,
  ControlId,
  ControlLayoutMap,
} from '../utils/controlLayout';
import { AstraIconBadge } from './AstraIcons';
import {
  clampWheelCenter,
  DivyastraRadialWheel,
  getHoveredAstraFromPoint,
} from './DivyastraRadialWheel';

interface TouchActionPadProps {
  chakraCooldown: number;
  chakraMaxCooldown: number;
  mountKind: MountKind;
  nearMountLabel: string | null;
  nearMountFull: boolean;
  inMultiplayer: boolean;
  mountedSeatIndex: 0 | 1 | null;
  canSwitchSeat: boolean;
  nearThrone: boolean;
  onThrone: boolean;
  sprintActive: boolean;
  stealthActive: boolean;
  stealthSpotted: boolean;
  autoDriveActive: boolean;
  selectedAstra: AstraId | null;
  astras: AstraStatusEntry[];
  astraEnergy: number;
  astraCooldowns: Record<AstraId, number>;
  brahmastraAimReady: boolean;
  brahmastraSummoning: boolean;
  activeHeroId: PlayableHeroId;
  isFlying: boolean;
  heroAbilityCooldown: number;
  heroAbilityMaxCooldown: number;
  controlLayout: ControlLayoutMap;
  viewport: { w: number; h: number };
  stageRef?: React.RefObject<HTMLDivElement | null>;
  moveControlsActive?: boolean;
  onMoveControl?: (id: ControlId, nx: number, ny: number) => void;
  onFireStart: () => void;
  onFireEnd: () => void;
  onAstra: () => void;
  onSelectAstra: (id: AstraId) => void;
  onShootAstra: () => void;
  onOpenAstraBag?: () => void;
  onHeroSpecial: () => void;
  onToggleFly: () => void;
  onJump: () => void;
  onToggleSprint: () => void;
  onInteract: () => void;
  onSwitchSeat: () => void;
  onToggleStealth: () => void;
  onToggleAutoDrive: () => void;
  isUnarmed?: boolean;
  hanumanGadaState?: 'HAND' | 'FLYING_TO_PALACE' | 'AT_PALACE' | 'RETURNING';
  onTogglePunch?: () => void;
  onRecallGada?: () => void;
}

export const TouchActionPad: React.FC<TouchActionPadProps> = React.memo(
  ({
    chakraCooldown,
    chakraMaxCooldown,
    mountKind,
    nearMountLabel,
    nearMountFull,
    inMultiplayer,
    mountedSeatIndex,
    canSwitchSeat,
    nearThrone,
    onThrone,
    sprintActive,
    stealthActive,
    stealthSpotted,
    autoDriveActive,
    selectedAstra,
    astras,
    astraEnergy,
    astraCooldowns,
    brahmastraAimReady,
    brahmastraSummoning,
    activeHeroId,
    isFlying,
    heroAbilityCooldown,
    heroAbilityMaxCooldown,
    controlLayout,
    viewport,
    stageRef,
    moveControlsActive = false,
    onMoveControl,
    onFireStart,
    onFireEnd,
    onAstra,
    onSelectAstra,
    onShootAstra,
    onOpenAstraBag,
    onHeroSpecial,
    onToggleFly,
    onJump,
    onToggleSprint,
    onInteract,
    onSwitchSeat,
    onToggleStealth,
    onToggleAutoDrive,
    isUnarmed = false,
    hanumanGadaState = 'HAND',
    onTogglePunch,
    onRecallGada,
  }) => {
    const [wheelOpen, setWheelOpen] = useState(false);
    const [wheelCenter, setWheelCenter] = useState<{ x: number; y: number }>({
      x: 140,
      y: 360,
    });
    const [hoveredAstra, setHoveredAstra] = useState<AstraId | null>(null);
    const hoveredRef = useRef<AstraId | null>(null);
    const wheelPointerIdRef = useRef<number | null>(null);

    const canChakra = chakraCooldown <= 0.05;
    const maxCd = Math.max(1, chakraMaxCooldown);
    const chargePct = Math.max(
      0,
      Math.min(100, Math.round((1 - chakraCooldown / maxCd) * 100))
    );
    const isMounted = mountKind !== 'NONE';
    const showMountBtn = isMounted || nearMountLabel !== null;
    const showThroneBtn = nearThrone || onThrone;
    const mountedName =
      mountKind === 'ELEPHANT'
        ? 'Elephant'
        : mountKind === 'HORSE'
        ? 'Ashva'
        : 'Ratha';

    const unlockedCount = astras.filter((a) => a.unlocked).length;
    const activeCfg = selectedAstra ? ASTRA_CONFIG[selectedAstra] : null;
    const activeCd = selectedAstra ? astraCooldowns[selectedAstra] ?? 0 : 0;
    const activeEnergyCost = activeCfg ? Math.max(1, activeCfg.energyCost) : 1;
    const activeEnergyPct = activeCfg
      ? Math.max(0, Math.min(100, Math.round((astraEnergy / activeEnergyCost) * 100)))
      : 0;
    const hasEnergy = activeCfg ? astraEnergy >= activeCfg.energyCost : false;
    const canShootAstra =
      !brahmastraSummoning &&
      Boolean(selectedAstra) &&
      (brahmastraAimReady || (activeCd <= 0.05 && hasEnergy));
    const shootShortName = activeCfg
      ? activeCfg.name.replace('astra', '').replace('vy', 'v')
      : 'Pick Astra';

    const heroCfg = HERO_PROFILES[activeHeroId];
    const canHeroSpecial = heroAbilityCooldown <= 0.05;
    const heroSpecMaxCd = Math.max(1, heroAbilityMaxCooldown);
    const heroSpecChargePct = Math.max(
      0,
      Math.min(100, Math.round((1 - heroAbilityCooldown / heroSpecMaxCd) * 100))
    );

    const dragRef = useRef<{
      id: ControlId;
      pointerId: number;
      startClientX: number;
      startClientY: number;
      startNx: number;
      startNy: number;
    } | null>(null);

    const getWrapperStyle = (id: ControlId): React.CSSProperties => {
      const meta = CONTROL_META[id];
      const rect = computeControlPixelRect(
        id,
        controlLayout[id],
        viewport.w,
        viewport.h
      );
      return {
        left: `${rect.left}px`,
        top: `${rect.top}px`,
        width: `${meta.baseWidth}px`,
        height: `${meta.baseHeight}px`,
        transform: `scale(${rect.scale})`,
        transformOrigin: 'top left',
        touchAction: 'none',
        zIndex: moveControlsActive && id === 'FIRE_BOW' ? 40 : undefined,
      };
    };

    const makeDragHandlers = (id: ControlId) => {
      if (!moveControlsActive || !onMoveControl) return {};
      return {
        onPointerDown: (e: React.PointerEvent<HTMLDivElement>) => {
          e.stopPropagation();
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          dragRef.current = {
            id,
            pointerId: e.pointerId,
            startClientX: e.clientX,
            startClientY: e.clientY,
            startNx: controlLayout[id].nx,
            startNy: controlLayout[id].ny,
          };
        },
        onPointerMove: (e: React.PointerEvent<HTMLDivElement>) => {
          const d = dragRef.current;
          if (!d || d.id !== id || d.pointerId !== e.pointerId) return;
          e.stopPropagation();
          const dx = (e.clientX - d.startClientX) / Math.max(1, viewport.w);
          const dy = (e.clientY - d.startClientY) / Math.max(1, viewport.h);
          onMoveControl(id, d.startNx + dx, d.startNy + dy);
        },
        onPointerUp: (e: React.PointerEvent<HTMLDivElement>) => {
          if (dragRef.current?.pointerId === e.pointerId) {
            e.stopPropagation();
            dragRef.current = null;
          }
        },
        onPointerCancel: () => {
          dragRef.current = null;
        },
      };
    };

    const toStageCoords = useCallback(
      (clientX: number, clientY: number) => {
        const bounds = stageRef?.current?.getBoundingClientRect();
        return {
          x: bounds ? clientX - bounds.left : clientX,
          y: bounds ? clientY - bounds.top : clientY,
        };
      },
      [stageRef]
    );

    const handleWheelDown = useCallback(
      (e: React.PointerEvent<HTMLButtonElement>) => {
        e.stopPropagation();
        if (unlockedCount === 0) return;
        e.currentTarget.setPointerCapture(e.pointerId);
        wheelPointerIdRef.current = e.pointerId;
        const local = toStageCoords(e.clientX, e.clientY);
        const offsetX = local.x > viewport.w * 0.5 ? -56 : 56;
        const offsetY = local.y < viewport.h * 0.35 ? 70 : -74;
        const clamped = clampWheelCenter(
          local.x + offsetX,
          local.y + offsetY,
          viewport.w,
          viewport.h
        );
        setWheelCenter(clamped);
        hoveredRef.current = selectedAstra;
        setHoveredAstra(selectedAstra);
        setWheelOpen(true);
      },
      [unlockedCount, selectedAstra, viewport.w, viewport.h, toStageCoords]
    );

    const handleWheelMove = useCallback(
      (e: React.PointerEvent<HTMLButtonElement>) => {
        if (wheelPointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        const local = toStageCoords(e.clientX, e.clientY);
        const next = getHoveredAstraFromPoint(
          wheelCenter.x,
          wheelCenter.y,
          local.x,
          local.y,
          astras
        );
        if (next !== hoveredRef.current) {
          hoveredRef.current = next;
          setHoveredAstra(next);
          if (next) {
            soundEngine.playWheelTick();
          }
        }
      },
      [wheelCenter, astras, toStageCoords]
    );

    const handleWheelUp = useCallback(
      (e: React.PointerEvent<HTMLButtonElement>) => {
        if (wheelPointerIdRef.current !== e.pointerId) return;
        e.stopPropagation();
        wheelPointerIdRef.current = null;
        const picked = hoveredRef.current;
        hoveredRef.current = null;
        setHoveredAstra(null);
        setWheelOpen(false);
        if (picked) {
          onSelectAstra(picked);
        }
      },
      [onSelectAstra]
    );

    return (
      <>
        <DivyastraRadialWheel
          open={wheelOpen}
          centerX={wheelCenter.x}
          centerY={wheelCenter.y}
          hoveredAstra={hoveredAstra}
          selectedAstra={selectedAstra}
          astras={astras}
          astraEnergy={astraEnergy}
          cooldowns={astraCooldowns}
        />

        {/* Contextual Simhasana Throne Sit / Rise OR Mount / Dismount Trigger */}
        {(showThroneBtn || (!onThrone && showMountBtn)) && (
          <div
            style={getWrapperStyle('INTERACT')}
            className="absolute z-20 select-none pointer-events-auto"
          >
            {showThroneBtn ? (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onInteract();
                }}
                className="flex h-full w-full items-center justify-center gap-1 rounded-md border border-amber-300/85 bg-[#D99B26]/90 px-2 text-[9.5px] font-semibold text-[#101319] active:scale-95 transition-transform whitespace-nowrap cursor-pointer"
              >
                <Crown className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {onThrone ? 'Rise Throne (E)' : 'Sit Throne (E)'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onInteract();
                }}
                className={`flex h-full w-full items-center justify-center gap-1 rounded-md border px-2 text-[9.5px] font-semibold active:scale-95 transition-transform whitespace-nowrap cursor-pointer ${
                  !isMounted && nearMountFull
                    ? 'border-rose-400/70 bg-[#2A1015]/85 text-rose-200'
                    : 'border-amber-300/80 bg-[#D99B26]/85 text-[#101319]'
                }`}
              >
                <Navigation className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {isMounted
                    ? `Exit ${mountedName} (E)`
                    : nearMountFull
                    ? `${nearMountLabel} Full (2/2)`
                    : `Mount ${nearMountLabel} (E)`}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Paved-Path Auto-Drive (Driver) or Switch Seat (Passenger in LAN Multiplayer) */}
        {isMounted && (
          <div
            style={getWrapperStyle('AUTO_DRIVE')}
            className="absolute z-20 select-none pointer-events-auto"
          >
            {inMultiplayer && mountedSeatIndex === 1 ? (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onSwitchSeat();
                }}
                className={`flex h-full w-full items-center justify-center gap-1 rounded-md border px-2 text-[9.5px] font-semibold active:scale-95 transition-colors whitespace-nowrap cursor-pointer ${
                  canSwitchSeat
                    ? 'border-amber-300/75 bg-[#D99B26]/85 text-[#101319]'
                    : 'border-amber-200/25 bg-[#12161F]/70 text-[#C9C1B2]'
                }`}
              >
                <Compass className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {canSwitchSeat ? 'Take Reins (G)' : 'Passenger (2/2)'}
                </span>
              </button>
            ) : (
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleAutoDrive();
                }}
                className={`flex h-full w-full items-center justify-center gap-1 rounded-md border px-2 text-[9.5px] font-semibold active:scale-95 transition-colors whitespace-nowrap cursor-pointer ${
                  autoDriveActive
                    ? 'border-emerald-300/85 bg-emerald-600/75 text-[#F7F1E3]'
                    : 'border-amber-200/35 bg-[#12161F]/70 text-[#EFE9DC]'
                }`}
              >
                <Compass className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="truncate">
                  {autoDriveActive ? 'Auto-Drive On (V)' : 'Auto-Drive (V)'}
                </span>
              </button>
            )}
          </div>
        )}

        {/* Divyastra Wheel Hold Button (opens Astra Bag if none collected yet) */}
        <div
          style={getWrapperStyle('ASTRA_WHEEL')}
          className="absolute z-20 select-none pointer-events-auto"
        >
          <button
            type="button"
            onPointerDown={(e) => {
              if (unlockedCount === 0) {
                e.stopPropagation();
                onOpenAstraBag?.();
                return;
              }
              handleWheelDown(e);
            }}
            onPointerMove={handleWheelMove}
            onPointerUp={handleWheelUp}
            onPointerCancel={handleWheelUp}
            aria-label={
              unlockedCount > 0
                ? 'Hold to open Divyastra Radial Wheel'
                : 'Open Astra Inventory Bag'
            }
            className={`flex h-full w-full items-center justify-center gap-1 rounded-md border px-1.5 transition-colors cursor-pointer ${
              unlockedCount > 0
                ? 'border-amber-300/65 bg-[#1B1626]/90 text-amber-200 active:bg-amber-500/25'
                : 'border-amber-300/40 bg-[#141722]/85 text-amber-200/90 active:bg-amber-500/20'
            }`}
          >
            {selectedAstra ? (
              <AstraIconBadge id={selectedAstra} size={20} unlocked active />
            ) : (
              <Sparkles className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
            )}
            <span className="text-[9px] font-semibold leading-none whitespace-nowrap">
              {unlockedCount > 0 ? 'દિવ્યાસ્ત્ર' : 'Astras'}
            </span>
          </button>
        </div>

        {/* Dedicated Shoot Astra Button (high-contrast icon + energy bar; opens Bag if none equipped) */}
        <div
          style={getWrapperStyle('SHOOT_ASTRA')}
          {...makeDragHandlers('SHOOT_ASTRA')}
          className={`absolute z-20 select-none pointer-events-auto ${
            moveControlsActive
              ? 'cursor-grab active:cursor-grabbing ring-1 ring-amber-300/80 ring-dashed rounded-md'
              : ''
          }`}
        >
          <button
            type="button"
            disabled={!moveControlsActive && Boolean(activeCfg) && !canShootAstra}
            onPointerDown={(e) => {
              if (moveControlsActive) return;
              e.stopPropagation();
              if (!activeCfg) {
                onOpenAstraBag?.();
                return;
              }
              if (canShootAstra) onShootAstra();
            }}
            aria-label={
              activeCfg
                ? `Shoot ${activeCfg.name} (X)`
                : 'Open Astra Bag to equip an Astra for shooting'
            }
            style={
              activeCfg
                ? {
                    borderColor: brahmastraAimReady
                      ? '#FDE68A'
                      : canShootAstra
                      ? activeCfg.cssAccent
                      : `${activeCfg.cssAccent}66`,
                  }
                : undefined
            }
            className={`relative overflow-hidden flex h-full w-full flex-col items-center justify-center rounded-md border px-1 transition-colors ${
              !activeCfg
                ? 'border-amber-300/45 bg-[#151822]/88 text-[#F5EEDF] active:bg-amber-500/25 cursor-pointer'
                : brahmastraAimReady
                ? 'bg-amber-500/40 text-amber-50 cursor-pointer'
                : canShootAstra
                ? 'bg-[#1D1528]/92 text-[#F7F1E3] active:bg-amber-500/30 cursor-pointer'
                : 'bg-[#12151F]/88 text-[#C9C1B2] cursor-not-allowed'
            }`}
          >
            <div className="flex items-center justify-center gap-0.5 leading-none">
              {selectedAstra ? (
                <AstraIconBadge
                  id={selectedAstra}
                  size={15}
                  unlocked={canShootAstra || brahmastraAimReady}
                  active={canShootAstra || brahmastraAimReady}
                />
              ) : (
                <Crosshair className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
              )}
              <span className="font-mono-tabular text-[9px] font-bold tracking-tight whitespace-nowrap">
                {!activeCfg
                  ? 'Shoot'
                  : brahmastraSummoning
                  ? 'Cast...'
                  : brahmastraAimReady
                  ? 'Fire!'
                  : activeCd > 0.1
                  ? `${Math.ceil(activeCd)}s`
                  : !hasEnergy
                  ? 'Low'
                  : 'Shoot'}
              </span>
            </div>
            <span className="mt-0.5 text-[7.5px] leading-none text-[#DDD4C4] truncate max-w-[52px]">
              {shootShortName}
            </span>
            {activeCfg && (
              <span
                className="absolute bottom-0 left-0 h-1 transition-all duration-150"
                style={{
                  width: `${brahmastraAimReady ? 100 : activeEnergyPct}%`,
                  backgroundColor: activeCfg.cssAccent,
                }}
              />
            )}
          </button>
        </div>

        {/* Bow / Fire Button (directly draggable when moveControlsActive is enabled!) */}
        <div
          style={getWrapperStyle('FIRE_BOW')}
          {...makeDragHandlers('FIRE_BOW')}
          className={`absolute z-20 select-none pointer-events-auto ${
            moveControlsActive
              ? 'cursor-grab active:cursor-grabbing ring-2 ring-amber-300 ring-dashed rounded-md'
              : ''
          }`}
        >
          <button
            type="button"
            onPointerDown={(e) => {
              if (moveControlsActive) return;
              e.stopPropagation();
              onFireStart();
            }}
            onPointerUp={(e) => {
              if (moveControlsActive) return;
              e.stopPropagation();
              onFireEnd();
            }}
            onPointerLeave={moveControlsActive ? undefined : onFireEnd}
            onPointerCancel={moveControlsActive ? undefined : onFireEnd}
            className={`flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-md border px-2 text-[#F5EEDF] transition-colors ${
              moveControlsActive
                ? 'border-amber-300 bg-amber-500/35 pointer-events-none'
                : isUnarmed
                ? 'border-orange-300/85 bg-[#3A1E0E]/80 active:bg-orange-500/40 cursor-pointer'
                : 'border-amber-300/45 bg-[#12161F]/55 active:bg-amber-500/30 cursor-pointer'
            }`}
          >
            {isUnarmed ? (
              <Hand className="h-3.5 w-3.5 text-orange-300" aria-hidden="true" />
            ) : (
              <Crosshair className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
            )}
            <span className="text-[9px] font-semibold">
              {moveControlsActive ? 'Drag Bow' : isUnarmed ? 'Punch' : 'Bow'}
            </span>
          </button>
        </div>

        {/* Sudarshan Chakra Button */}
        <div
          style={getWrapperStyle('CHAKRA')}
          className="absolute z-20 select-none pointer-events-auto"
        >
          <button
            type="button"
            disabled={!canChakra}
            onPointerDown={(e) => {
              e.stopPropagation();
              onAstra();
            }}
            aria-label={
              canChakra
                ? 'Throw Sudarshan Chakra'
                : `Sudarshan Chakra recharging, ${Math.ceil(chakraCooldown)} seconds remaining`
            }
            className={`relative overflow-hidden flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-md border px-2 transition-colors ${
              canChakra
                ? 'border-orange-400/75 bg-[#2A1812]/65 text-[#F5EEDF] active:bg-orange-500/35 cursor-pointer'
                : 'border-amber-200/15 bg-[#10131A]/55 text-[#9B9384] cursor-not-allowed'
            }`}
          >
            <Flame
              className={`h-3.5 w-3.5 ${
                canChakra ? 'text-orange-400' : 'text-orange-400/45'
              }`}
              aria-hidden="true"
            />
            <span className="font-mono-tabular text-[9px] font-semibold">
              {canChakra ? 'Chakra' : `${Math.ceil(chakraCooldown)}s`}
            </span>
            <span
              className={`absolute bottom-0 left-0 h-0.5 transition-all duration-150 ${
                canChakra ? 'bg-orange-400' : 'bg-amber-400/70'
              }`}
              style={{ width: `${chargePct}%` }}
            />
          </button>
        </div>

        {/* Jump & Sprint Buttons (hidden while driving Ratha or seated on Throne) */}
        {mountKind !== 'RATHA' && !onThrone && (
          <>
            <div
              style={getWrapperStyle('JUMP')}
              className="absolute z-20 select-none pointer-events-auto"
            >
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onJump();
                }}
                className="flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-md border border-amber-200/20 bg-[#12161F]/55 px-2 text-[#EFE9DC] active:bg-amber-500/20 cursor-pointer"
              >
                <ArrowUp className="h-3 w-3 text-amber-200" aria-hidden="true" />
                <span className="text-[9px] font-medium">Jump</span>
              </button>
            </div>

            <div
              style={getWrapperStyle('SPRINT')}
              className="absolute z-20 select-none pointer-events-auto"
            >
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onToggleSprint();
                }}
                className={`flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-md border px-2 cursor-pointer ${
                  sprintActive
                    ? 'border-amber-400/80 bg-amber-500/30 text-amber-200'
                    : 'border-amber-200/20 bg-[#12161F]/55 text-[#EFE9DC]'
                }`}
              >
                <Zap className="h-3 w-3 text-amber-300" aria-hidden="true" />
                <span className="text-[9px] font-medium">
                  {sprintActive ? 'Run' : 'Sprint'}
                </span>
              </button>
            </div>
          </>
        )}

        {/* Hero Signature Power Button (B) */}
        <div
          style={getWrapperStyle('HERO_SPECIAL')}
          className="absolute z-20 select-none pointer-events-auto"
        >
          <button
            type="button"
            disabled={!canHeroSpecial}
            onPointerDown={(e) => {
              e.stopPropagation();
              if (canHeroSpecial) onHeroSpecial();
            }}
            aria-label={
              canHeroSpecial
                ? `Activate ${heroCfg.specialName}`
                : `${heroCfg.specialName} recharging, ${Math.ceil(heroAbilityCooldown)} seconds remaining`
            }
            style={
              canHeroSpecial
                ? { borderColor: heroCfg.accentHex }
                : undefined
            }
            className={`relative overflow-hidden flex h-full w-full flex-col items-center justify-center gap-0.5 rounded-md border px-1.5 transition-colors ${
              canHeroSpecial
                ? 'bg-[#251713]/80 text-[#F5EEDF] active:brightness-125 cursor-pointer'
                : 'border-amber-200/15 bg-[#10131A]/55 text-[#9B9384] cursor-not-allowed'
            }`}
          >
            <Swords
              className="h-3.5 w-3.5"
              style={{ color: canHeroSpecial ? heroCfg.accentHex : '#7A7468' }}
              aria-hidden="true"
            />
            <span className="font-mono-tabular text-[8.5px] font-semibold leading-none whitespace-nowrap">
              {canHeroSpecial
                ? `${heroCfg.specialShort} (B)`
                : `${Math.ceil(heroAbilityCooldown)}s`}
            </span>
            <span
              className="absolute bottom-0 left-0 h-0.5 transition-all duration-150"
              style={{
                width: `${heroSpecChargePct}%`,
                backgroundColor: heroCfg.accentHex,
              }}
            />
          </button>
        </div>

        {/* Hanuman Aerial Flight Toggle (U) */}
        {heroCfg.canFly && mountKind === 'NONE' && !onThrone && (
          <div
            style={getWrapperStyle('FLY_TOGGLE')}
            className="absolute z-20 select-none pointer-events-auto"
          >
            <button
              type="button"
              onPointerDown={(e) => {
                e.stopPropagation();
                onToggleFly();
              }}
              className={`flex h-full w-full items-center justify-center gap-1 rounded-md border px-2 cursor-pointer transition-colors whitespace-nowrap ${
                isFlying
                  ? 'border-sky-300/90 bg-sky-500/35 text-sky-100'
                  : 'border-amber-300/45 bg-[#12161F]/70 text-[#EFE9DC]'
              }`}
            >
              <Wind className="h-3 w-3 text-sky-300 shrink-0" aria-hidden="true" />
              <span className="text-[9px] font-semibold">
                {isFlying ? 'Land (U)' : 'Fly (U)'}
              </span>
            </button>
          </div>
        )}

        {/* Universal Punch / Unequip Weapon Button (below HERO_SPECIAL; hidden while mounted or on Throne) */}
        {mountKind === 'NONE' && !onThrone && (() => {
          const specRect = computeControlPixelRect(
            'HERO_SPECIAL',
            controlLayout.HERO_SPECIAL,
            viewport.w,
            viewport.h
          );
          const punchBaseH = CONTROL_META.JUMP.baseHeight;
          const punchTop = Math.min(
            viewport.h - Math.round(punchBaseH * specRect.scale) - 8,
            specRect.top + Math.round(specRect.h) + 6
          );
          const isHanuman = activeHeroId === 'HANUMAN';
          const showEquipLabel = isUnarmed && !isHanuman;
          return (
            <div
              style={{
                left: `${specRect.left}px`,
                top: `${punchTop}px`,
                width: `${CONTROL_META.HERO_SPECIAL.baseWidth}px`,
                height: `${punchBaseH}px`,
                transform: `scale(${specRect.scale})`,
                transformOrigin: 'top left',
                touchAction: 'none',
              }}
              className="absolute z-20 select-none pointer-events-auto"
            >
              <button
                type="button"
                onPointerDown={(e) => {
                  e.stopPropagation();
                  onTogglePunch?.();
                }}
                aria-label={
                  showEquipLabel
                    ? 'Re-equip weapon (P)'
                    : isUnarmed
                    ? 'Punch bare-handed (P)'
                    : 'Put weapon away to punch (P)'
                }
                className={`flex h-full w-full items-center justify-center gap-1 rounded-md border px-1.5 cursor-pointer transition-colors whitespace-nowrap active:scale-95 ${
                  showEquipLabel
                    ? 'border-amber-300/80 bg-[#281E10]/85 text-amber-200'
                    : isUnarmed
                    ? 'border-orange-300/90 bg-orange-600/45 text-orange-100'
                    : 'border-amber-200/35 bg-[#12161F]/70 text-[#EFE9DC] active:bg-orange-500/25'
                }`}
              >
                {showEquipLabel ? (
                  <Swords className="h-3.5 w-3.5 text-amber-300 shrink-0" aria-hidden="true" />
                ) : (
                  <Hand className="h-3.5 w-3.5 text-orange-300 shrink-0" aria-hidden="true" />
                )}
                <span className="text-[9px] font-semibold">
                  {showEquipLabel ? 'Equip' : 'Punch'}
                </span>
              </button>
            </div>
          );
        })()}

        {/* Hanuman-ONLY Small Floating Gada Send / Mjolnir Recall Button */}
        {activeHeroId === 'HANUMAN' && mountKind === 'NONE' && !onThrone && (() => {
          const flyRect = computeControlPixelRect(
            'FLY_TOGGLE',
            controlLayout.FLY_TOGGLE,
            viewport.w,
            viewport.h
          );
          const gadaH = 32;
          const gadaTop = Math.max(8, Math.round(flyRect.top - (gadaH * flyRect.scale + 6)));
          const isAway =
            hanumanGadaState === 'AT_PALACE' || hanumanGadaState === 'FLYING_TO_PALACE';
          const isReturning = hanumanGadaState === 'RETURNING';
          return (
            <div
              style={{
                left: `${flyRect.left}px`,
                top: `${gadaTop}px`,
                width: `${CONTROL_META.FLY_TOGGLE.baseWidth}px`,
                height: `${gadaH}px`,
                transform: `scale(${flyRect.scale})`,
                transformOrigin: 'top left',
                touchAction: 'none',
              }}
              className="absolute z-20 select-none pointer-events-auto"
            >
              <button
                type="button"
                disabled={isReturning}
                onPointerDown={(e) => {
                  e.stopPropagation();
                  if (!isReturning) onRecallGada?.();
                }}
                aria-label={
                  isAway
                    ? 'Recall Vajra Gada from Floating Island Palace (Y)'
                    : isReturning
                    ? 'Vajra Gada flying to hand'
                    : 'Send Vajra Gada to Floating Island Palace (Y)'
                }
                className={`flex h-full w-full items-center justify-center gap-1 rounded-md border px-1.5 transition-all whitespace-nowrap active:scale-95 ${
                  isReturning
                    ? 'border-amber-200/80 bg-amber-500/45 text-amber-50 cursor-wait'
                    : isAway
                    ? 'border-amber-300 bg-[#3B240C]/92 text-amber-200 shadow-[0_0_12px_rgba(251,191,36,0.55)] animate-pulse cursor-pointer'
                    : 'border-amber-400/55 bg-[#1B150E]/75 text-amber-200/90 hover:bg-[#2C1E0E]/85 cursor-pointer'
                }`}
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-3.5 w-3.5 shrink-0 text-amber-300"
                  fill="currentColor"
                  aria-hidden="true"
                >
                  <circle cx="12" cy="7.5" r="4.6" />
                  <path d="M12 1.8l1.2 2.2h-2.4L12 1.8z" />
                  <rect x="10.8" y="11.5" width="2.4" height="9.2" rx="1" />
                  <path d="M9.6 20.5h4.8L12 22.8l-2.4-2.3z" />
                </svg>
                <span className="text-[9px] font-semibold leading-none">
                  {isReturning ? 'Flying' : isAway ? 'Call' : 'Gada'}
                </span>
              </button>
            </div>
          );
        })()}

        {/* Universal Stealth Toggle */}
        <div
          style={getWrapperStyle('STEALTH')}
          className="absolute z-20 select-none pointer-events-auto"
        >
          <button
            type="button"
            onPointerDown={(e) => {
              e.stopPropagation();
              onToggleStealth();
            }}
            className={`flex h-full w-full items-center justify-center gap-1.5 rounded-md border px-2 cursor-pointer transition-colors ${
              stealthActive
                ? stealthSpotted
                  ? 'border-rose-400/80 bg-rose-600/35 text-rose-200'
                  : 'border-sky-400/80 bg-sky-600/35 text-sky-200'
                : 'border-amber-200/20 bg-[#12161F]/55 text-[#EFE9DC]'
            }`}
          >
            {stealthActive && stealthSpotted ? (
              <Eye className="h-3 w-3 text-rose-300" aria-hidden="true" />
            ) : (
              <EyeOff className="h-3 w-3 text-sky-300" aria-hidden="true" />
            )}
            <span className="text-[9px] font-semibold">
              {stealthActive
                ? stealthSpotted
                  ? 'Spotted (C)'
                  : 'Stealth On (C)'
                : 'Stealth (C)'}
            </span>
          </button>
        </div>
      </>
    );
  }
);

