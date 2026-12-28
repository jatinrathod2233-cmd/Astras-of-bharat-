import React from 'react';
import {
  Compass,
  Hand,
  Lock,
  Maximize2,
  Minimize2,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  User,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type {
  HanumanSiddhiHudState,
  HanumanSizeMode,
  PlayableHeroId,
} from '../types/world';

interface HanumanSiddhiHUDProps {
  activeHeroId: PlayableHeroId;
  state: HanumanSiddhiHudState;
  hasBottomPrompt: boolean;
  onSetSizeMode: (mode: HanumanSizeMode) => void;
  onLiftCaptives: () => void;
  onQuickTravel: (dest: 'DEMON_VILLAGE' | 'AYODHYA') => void;
  onResetMission: () => void;
}

export const HanumanSiddhiHUD: React.FC<HanumanSiddhiHUDProps> = React.memo(
  ({
    activeHeroId,
    state,
    hasBottomPrompt,
    onSetSizeMode,
    onLiftCaptives,
    onQuickTravel,
    onResetMission,
  }) => {
    const { t } = useLanguage();

    const showControls =
      state.missionActive ||
      (activeHeroId === 'HANUMAN' &&
        (state.animaUnlocked || state.mahimaUnlocked));

    if (!showControls) return null;

    const progressPct =
      state.missionStage === 1
        ? Math.min(100, (state.rescuedCount / Math.max(1, state.totalCaptives)) * 100)
        : state.missionStage === 2
        ? Math.min(100, (state.gatesPassed / Math.max(1, state.totalGates)) * 100)
        : state.missionStage === 3
        ? Math.min(100, (state.bouldersSmashed / Math.max(1, state.totalBoulders)) * 100)
        : 100;

    const progressLabel =
      state.missionStage === 1
        ? `${state.rescuedCount}/${state.totalCaptives} ${t.safe}`
        : state.missionStage === 2
        ? `${state.gatesPassed}/${state.totalGates} ${t.gates}`
        : state.missionStage === 3
        ? `${state.bouldersSmashed}/${state.totalBoulders} ${t.boulders}`
        : t.mastered;

    const localizedMissionTitle =
      state.missionStage === 1
        ? t.missionTexts.sundara_rescue_50?.title ?? state.missionTitle
        : state.missionStage === 2
        ? t.missionTexts.sundara_anima_gates?.title ?? state.missionTitle
        : state.missionStage === 3
        ? t.missionTexts.sundara_mahima_boulders?.title ?? state.missionTitle
        : t.mastered;

    const localizedHint =
      state.missionStage === 4
        ? t.masteryDoneHint
        : state.carryingCount > 0
        ? t.carryingPrompt
        : t.followArrows;

    const shouldTravelToAyodhya = state.carryingCount > 0;
    const travelLabel = shouldTravelToAyodhya ? t.toAyodhya : t.toDemonVillage;
    const travelDest: 'DEMON_VILLAGE' | 'AYODHYA' = shouldTravelToAyodhya
      ? 'AYODHYA'
      : 'DEMON_VILLAGE';

    const canLift =
      state.missionActive &&
      state.nearCaptivesCount > 0 &&
      state.carryingCount < state.carryCap;

    const mahimaScaleLabel =
      state.mahimaLevel >= 2 ? '2.4×' : state.mahimaLevel === 1 ? '1.75×' : '50/50';

    return (
      <>
        {/* Top-Center Compact Sundara Kanda Rescue Mission Tracker (below Divine Astras card) */}
        {state.missionActive && (
          <div className="pointer-events-none absolute top-[84px] sm:top-[78px] left-1/2 -translate-x-1/2 z-20 w-[min(330px,calc(100vw-260px))] min-w-[190px]">
            <div className="pointer-events-auto rounded-md border border-amber-400/45 bg-[#0D1016]/92 px-2.5 py-1.5 shadow-lg">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <Sparkles className="h-3 w-3 shrink-0 text-amber-300" aria-hidden="true" />
                  <span className="truncate text-[10.5px] font-semibold text-[#FAF3E3]">
                    {localizedMissionTitle}
                  </span>
                </div>
                <span className="font-mono-tabular shrink-0 text-[10px] font-bold text-amber-300">
                  {progressLabel}
                </span>
              </div>

              {/* Compact progress bar */}
              <div className="mt-1 h-1.5 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    state.missionStage === 4 || state.carryingCount > 0
                      ? 'bg-emerald-400'
                      : 'bg-amber-400'
                  }`}
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="mt-1 flex items-center justify-between gap-1.5">
                <span className="truncate text-[9.5px] leading-tight text-[#D6CEBC]">
                  {localizedHint}
                </span>

                <div className="flex items-center gap-1 shrink-0">
                  {(shouldTravelToAyodhya || !state.atDemonVillage) &&
                    state.missionStage < 4 && (
                      <button
                        type="button"
                        onClick={() => onQuickTravel(travelDest)}
                        className={`inline-flex h-5 items-center gap-1 rounded border px-1.5 text-[9px] font-semibold cursor-pointer transition-colors ${
                          shouldTravelToAyodhya
                            ? 'border-emerald-400/60 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/35'
                            : 'border-amber-300/50 bg-amber-500/20 text-amber-100 hover:bg-amber-500/35'
                        }`}
                      >
                        <Compass className="h-2.5 w-2.5" aria-hidden="true" />
                        <span>{travelLabel}</span>
                      </button>
                    )}

                  {state.missionStage === 4 && (
                    <button
                      type="button"
                      onClick={onResetMission}
                      title={t.replay}
                      className="inline-flex h-5 items-center gap-1 rounded border border-amber-300/40 bg-white/5 px-1.5 text-[9px] font-semibold text-amber-100 hover:border-amber-300/75 cursor-pointer"
                    >
                      <RotateCcw className="h-2.5 w-2.5" aria-hidden="true" />
                      <span>{t.replay}</span>
                    </button>
                  )}
                </div>
              </div>

              {state.carryingCount > 0 && (
                <div className="mt-1 flex items-center gap-1 text-[9.5px] font-semibold text-emerald-300">
                  <ShieldCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>
                    {state.carryingCount}/{state.carryCap} · {t.carryingPrompt}
                  </span>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Right-Edge Compact Siddhi Size Manipulation Bar */}
        <div className="pointer-events-auto absolute top-[216px] right-2.5 z-20 flex flex-col items-end gap-1">
          <div className="rounded-md border border-amber-300/35 bg-[#0D1016]/86 p-1 flex flex-col gap-1 shadow-md">
            <div className="px-1 flex items-center justify-between gap-2">
              <span className="text-[8.5px] font-bold uppercase tracking-wider text-amber-300/90">
                {t.siddhi}
              </span>
              <span className="font-mono-tabular text-[8.5px] font-semibold text-[#E8DFC8]">
                {state.currentScale.toFixed(2)}×
              </span>
            </div>

            {/* Anima (Shrink) */}
            <button
              type="button"
              onClick={() => onSetSizeMode('ANIMA')}
              className={`inline-flex h-6 w-[108px] items-center justify-between rounded border px-1.5 text-[9.5px] font-semibold cursor-pointer transition-colors ${
                state.sizeMode === 'ANIMA'
                  ? 'border-sky-400 bg-sky-500/25 text-sky-100'
                  : state.animaUnlocked
                  ? 'border-sky-400/35 bg-white/5 text-[#F7F1E3] hover:border-sky-400/80'
                  : 'border-white/10 bg-black/35 text-white/45'
              }`}
            >
              <span className="inline-flex items-center gap-1 truncate">
                {state.animaUnlocked ? (
                  <Minimize2 className="h-2.5 w-2.5 text-sky-300 shrink-0" aria-hidden="true" />
                ) : (
                  <Lock className="h-2.5 w-2.5 text-white/40 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{t.anima}</span>
              </span>
              <span className="font-mono-tabular text-[8.5px] opacity-85 shrink-0">
                {state.animaUnlocked ? 'Z·0.36×' : '25/50'}
              </span>
            </button>

            {/* Normal */}
            <button
              type="button"
              onClick={() => onSetSizeMode('NORMAL')}
              className={`inline-flex h-6 w-[108px] items-center justify-between rounded border px-1.5 text-[9.5px] font-semibold cursor-pointer transition-colors ${
                state.sizeMode === 'NORMAL'
                  ? 'border-amber-300 bg-amber-500/25 text-amber-100'
                  : 'border-amber-200/25 bg-white/5 text-[#F7F1E3] hover:border-amber-300/70'
              }`}
            >
              <span className="inline-flex items-center gap-1 truncate">
                <User className="h-2.5 w-2.5 text-amber-300 shrink-0" aria-hidden="true" />
                <span className="truncate">{t.normal}</span>
              </span>
              <span className="font-mono-tabular text-[8.5px] opacity-85 shrink-0">N·1.0×</span>
            </button>

            {/* Mahima (Giant) */}
            <button
              type="button"
              onClick={() => onSetSizeMode('MAHIMA')}
              className={`inline-flex h-6 w-[108px] items-center justify-between rounded border px-1.5 text-[9.5px] font-semibold cursor-pointer transition-colors ${
                state.sizeMode === 'MAHIMA'
                  ? 'border-orange-400 bg-orange-500/25 text-orange-100'
                  : state.mahimaUnlocked
                  ? 'border-orange-400/35 bg-white/5 text-[#F7F1E3] hover:border-orange-400/80'
                  : 'border-white/10 bg-black/35 text-white/45'
              }`}
            >
              <span className="inline-flex items-center gap-1 truncate">
                {state.mahimaUnlocked ? (
                  <Maximize2 className="h-2.5 w-2.5 text-orange-300 shrink-0" aria-hidden="true" />
                ) : (
                  <Lock className="h-2.5 w-2.5 text-white/40 shrink-0" aria-hidden="true" />
                )}
                <span className="truncate">{t.mahima}</span>
              </span>
              <span className="font-mono-tabular text-[8.5px] opacity-85 shrink-0">
                {state.mahimaUnlocked ? `M·${mahimaScaleLabel}` : '50/50'}
              </span>
            </button>
          </div>
        </div>

        {/* Contextual Bottom-Center Lift Captives Prompt */}
        {canLift && (
          <div
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 ${
              hasBottomPrompt ? 'bottom-[110px]' : 'bottom-[68px]'
            }`}
          >
            <button
              type="button"
              onClick={onLiftCaptives}
              className="pointer-events-auto inline-flex items-center gap-2 rounded-md border border-amber-300 bg-[#0D1016]/94 px-3.5 py-2 text-left text-[#FAF3E3] shadow-lg active:scale-[0.97] transition-transform cursor-pointer"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded border border-amber-300/70 bg-amber-400/20 shrink-0">
                <Hand className="h-4 w-4 text-amber-300" aria-hidden="true" />
              </div>
              <div className="leading-tight">
                <div className="text-[11px] font-semibold">
                  {t.liftCaptives} ({Math.min(state.nearCaptivesCount, state.carryCap - state.carryingCount)})
                </div>
                <div className="text-[9.5px] text-amber-200/85">
                  {t.pressEOrTap} · {state.carryingCount}/{state.carryCap}
                </div>
              </div>
            </button>
          </div>
        )}
      </>
    );
  }
);

HanumanSiddhiHUD.displayName = 'HanumanSiddhiHUD';
