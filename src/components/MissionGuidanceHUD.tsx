import React from 'react';
import {
  CheckCircle2,
  Hand,
  Maximize2,
  Minimize2,
  Navigation,
  X,
} from 'lucide-react';
import { useLanguage } from '../i18n/LanguageContext';
import type { HanumanSizeMode, MissionGuideHudState } from '../types/world';

interface MissionGuidanceHUDProps {
  guide: MissionGuideHudState | null;
  hideTopCompass?: boolean;
  onQuickTravelToGuide: () => void;
  onDismissGuide: () => void;
  onLiftCaptives: () => void;
  onSetSizeMode: (mode: HanumanSizeMode) => void;
  onInteract: () => void;
}

export const MissionGuidanceHUD: React.FC<MissionGuidanceHUDProps> = React.memo(
  ({
    guide,
    hideTopCompass = false,
    onQuickTravelToGuide,
    onDismissGuide,
    onLiftCaptives,
    onSetSizeMode,
    onInteract,
  }) => {
    const { t } = useLanguage();
    if (!guide) return null;

    const mText = t.missionTexts[guide.missionId];
    const title = mText?.title ?? guide.missionId;
    const steps = guide.isDeliverMode ? t.deliverSteps : mText?.steps ?? [];

    return (
      <>
        {/* Top-Center Directional Arrow Compass Strip (below Divine Astras objective card) */}
        {!hideTopCompass && (
          <div className="pointer-events-none absolute top-[84px] sm:top-[78px] left-1/2 -translate-x-1/2 z-20 max-w-[min(340px,calc(100vw-260px))] min-w-[190px]">
            <div
              className="pointer-events-auto flex items-center gap-2 rounded-md border bg-[#0D1016]/92 px-2.5 py-1.5 shadow-lg"
              style={{ borderColor: `${guide.accentHex}88` }}
            >
              {/* Rotating live directional arrow */}
              <div
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
                style={{
                  borderColor: `${guide.accentHex}99`,
                  backgroundColor: `${guide.accentHex}1F`,
                }}
              >
                <Navigation
                  className="h-3.5 w-3.5 transition-transform duration-75"
                  style={{
                    color: guide.accentHex,
                    transform: `rotate(${Math.round(guide.relativeAngleDeg)}deg)`,
                  }}
                  aria-hidden="true"
                />
              </div>

              <div className="min-w-0 flex-1 leading-tight">
                <div className="flex items-center justify-between gap-2">
                  <span className="truncate text-[10.5px] font-semibold text-[#FAF3E3]">
                    {title}
                  </span>
                  <span
                    className="font-mono-tabular shrink-0 text-[10px] font-bold"
                    style={{ color: guide.accentHex }}
                  >
                    {guide.arrived
                      ? '✓'
                      : `${Math.round(guide.distanceM)}${t.distanceMeters}`}
                  </span>
                </div>
                <div className="text-[9px] text-[#CBC2B0] truncate">
                  {guide.arrived ? t.destinationReached : t.followArrows}
                </div>
              </div>

              {!guide.arrived && (
                <button
                  type="button"
                  onClick={onQuickTravelToGuide}
                  className="rounded border px-1.5 py-0.5 text-[9px] font-semibold text-[#FAF3E3] hover:brightness-125 cursor-pointer shrink-0"
                  style={{
                    borderColor: `${guide.accentHex}88`,
                    backgroundColor: `${guide.accentHex}28`,
                  }}
                >
                  {t.goToObjective}
                </button>
              )}

              <button
                type="button"
                onClick={onDismissGuide}
                aria-label={t.clearGuide}
                className="text-[#9E9688] hover:text-amber-200 cursor-pointer shrink-0"
              >
                <X className="h-3 w-3" aria-hidden="true" />
              </button>
            </div>
          </div>
        )}

        {/* Clear On-Screen Destination Reached Action Instructions Card */}
        {guide.arrived && steps.length > 0 && (
          <div
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 w-[min(360px,calc(100vw-28px))] ${
              hideTopCompass ? 'top-[152px] sm:top-[146px]' : 'top-[142px] sm:top-[136px]'
            }`}
          >
            <div
              className="pointer-events-auto rounded-lg border-2 bg-[#0D1016]/96 px-3.5 py-2.5 shadow-2xl space-y-1.5"
              style={{ borderColor: guide.accentHex }}
            >
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 min-w-0">
                  <CheckCircle2
                    className="h-4 w-4 shrink-0"
                    style={{ color: guide.accentHex }}
                    aria-hidden="true"
                  />
                  <span
                    className="text-[10.5px] font-bold uppercase tracking-wider truncate"
                    style={{ color: guide.accentHex }}
                  >
                    {t.destinationReached} · {t.actionsRequired}
                  </span>
                </div>
                <span className="text-[10px] font-semibold text-[#EAE2D2] truncate max-w-[120px]">
                  {title}
                </span>
              </div>

              <ol className="space-y-0.5 pl-3.5 list-decimal text-[11px] leading-snug text-[#FAF3E3]">
                {steps.map((step, i) => (
                  <li key={i}>{step}</li>
                ))}
              </ol>

              {/* Direct one-tap action shortcut matching the arrival step */}
              {guide.quickAction !== 'NONE' && (
                <div className="pt-1 flex justify-end">
                  {guide.quickAction === 'LIFT' && (
                    <button
                      type="button"
                      onClick={onLiftCaptives}
                      className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-400/20 px-3 py-1 text-[10.5px] font-bold text-amber-100 hover:bg-amber-400/35 cursor-pointer"
                    >
                      <Hand className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                      <span>{t.liftCaptives} (E)</span>
                    </button>
                  )}
                  {guide.quickAction === 'ANIMA' && (
                    <button
                      type="button"
                      onClick={() => onSetSizeMode('ANIMA')}
                      className="inline-flex items-center gap-1.5 rounded border border-sky-400 bg-sky-500/20 px-3 py-1 text-[10.5px] font-bold text-sky-100 hover:bg-sky-500/35 cursor-pointer"
                    >
                      <Minimize2 className="h-3.5 w-3.5 text-sky-300" aria-hidden="true" />
                      <span>{t.anima} (Z · 0.36×)</span>
                    </button>
                  )}
                  {guide.quickAction === 'MAHIMA' && (
                    <button
                      type="button"
                      onClick={() => onSetSizeMode('MAHIMA')}
                      className="inline-flex items-center gap-1.5 rounded border border-orange-400 bg-orange-500/20 px-3 py-1 text-[10.5px] font-bold text-orange-100 hover:bg-orange-500/35 cursor-pointer"
                    >
                      <Maximize2 className="h-3.5 w-3.5 text-orange-300" aria-hidden="true" />
                      <span>{t.mahima} (M)</span>
                    </button>
                  )}
                  {guide.quickAction === 'INTERACT' && (
                    <button
                      type="button"
                      onClick={onInteract}
                      className="inline-flex items-center gap-1.5 rounded border border-amber-300 bg-amber-400/20 px-3 py-1 text-[10.5px] font-bold text-amber-100 hover:bg-amber-400/35 cursor-pointer"
                    >
                      <span>{t.pressEOrTap}</span>
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        )}
      </>
    );
  }
);

MissionGuidanceHUD.displayName = 'MissionGuidanceHUD';
