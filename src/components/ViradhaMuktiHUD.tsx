import React from 'react';
import {
  CheckCircle2,
  Compass,
  Hand,
  Hammer,
  MessageSquare,
  ShieldAlert,
  Sparkles,
  Swords,
} from 'lucide-react';
import type { ViradhaMoveKind, ViradhaMuktiHudState } from '../types/world';

interface ViradhaMuktiHUDProps {
  state: ViradhaMuktiHudState;
  showMissionHint?: boolean;
  onAcceptMessenger: () => void;
  onTriggerMove: (move: ViradhaMoveKind) => void;
  onContinueAfterBrahma: () => void;
  onTravelToVillage: () => void;
}

export const ViradhaMuktiHUD: React.FC<ViradhaMuktiHUDProps> = React.memo(
  ({
    state,
    showMissionHint = false,
    onAcceptMessenger,
    onTriggerMove,
    onContinueAfterBrahma,
    onTravelToVillage,
  }) => {
    const isCinematic =
      state.phase === 'BRAHMA_APPEAR' || state.phase === 'FINISHER_BURIAL';

    const flashAlpha = Math.max(0, Math.min(1, state.impactFlashAlpha ?? 0));
    const finStages = [
      { id: 'SPLIT_EARTH', label: '1. धरती फाड़ो' },
      { id: 'GADA_KO', label: '2. गदा प्रहार' },
      { id: 'LIFT_AND_THROW', label: '3. उठाकर फेंको' },
      { id: 'KICK_SEAL', label: '4. लात से बंद' },
    ] as const;

    // Show cinematic letterbox overlays for Brahma appearance & 4-stage Burial Finisher
    if (isCinematic) {
      return (
        <div className="pointer-events-none fixed inset-0 z-40 flex flex-col justify-between">
          {flashAlpha > 0.02 && (
            <div
              className="fixed inset-0 bg-amber-200/75"
              style={{ opacity: flashAlpha * 0.56 }}
            />
          )}
          {/* Top cinematic letterbox bar */}
          <div className="w-full h-16 sm:h-18 bg-gradient-to-b from-black/95 via-black/85 to-transparent flex flex-col items-center justify-center gap-1.5 px-4">
            {state.phase === 'BRAHMA_APPEAR' && (
              <div className="flex items-center gap-2 rounded-full border border-amber-300/60 bg-amber-500/20 px-4 py-1 text-xs font-bold tracking-wide text-amber-200 shadow-lg">
                <Sparkles className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
                <span>ब्रह्मदेव प्रकट · समय रुका हुआ है</span>
              </div>
            )}
            {state.phase === 'FINISHER_BURIAL' && (
              <>
                <div className="flex items-center gap-2 rounded-full border border-emerald-300/50 bg-emerald-950/80 px-4 py-1 text-xs font-bold tracking-wide text-emerald-200 shadow-lg">
                  <Swords className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
                  <span>विराध मुक्ति — महा-अंत</span>
                </div>
                <div className="flex items-center gap-1.5 sm:gap-2">
                  {finStages.map((s) => {
                    const active = state.finisherStage === s.id;
                    return (
                      <span
                        key={s.id}
                        className={`rounded px-2 py-0.5 text-[9.5px] sm:text-[10.5px] font-semibold transition-colors ${
                          active
                            ? 'bg-amber-400 text-[#0F0B04] shadow'
                            : 'bg-black/60 text-amber-100/55 border border-amber-300/20'
                        }`}
                      >
                        {s.label}
                      </span>
                    );
                  })}
                </div>
              </>
            )}
          </div>

          {/* Bottom cinematic letterbox bar with Hindi dialogue & Continue CTA */}
          <div className="w-full bg-gradient-to-t from-black/95 via-black/90 to-transparent pt-6 pb-5 px-4 sm:px-6 flex flex-col items-center gap-3">
            {state.phase === 'BRAHMA_APPEAR' && state.brahmaHindiLine && (
              <>
                <div className="max-w-2xl w-full rounded-xl border border-amber-300/55 bg-[#120e07]/95 px-4 py-3 text-center shadow-[0_0_40px_rgba(245,158,11,0.28)]">
                  <div className="text-[11px] font-bold uppercase tracking-widest text-amber-300 mb-1">
                    {state.brahmaSpeakerLabel ?? 'ब्रह्मदेव (Lord Brahma)'}
                  </div>
                  <p className="text-sm sm:text-base font-semibold leading-relaxed text-[#FFF7E6]">
                    “{state.brahmaHindiLine}”
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onContinueAfterBrahma}
                  className="pointer-events-auto inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 px-6 py-2.5 text-xs sm:text-sm font-bold text-[#0F0B04] shadow-lg hover:brightness-110 active:scale-[0.98] transition cursor-pointer"
                >
                  <span>आगे बढ़ें · विराध को जीवित दफ़न करें</span>
                </button>
              </>
            )}

            {state.phase === 'FINISHER_BURIAL' && state.cinematicCaption && (
              <div className="max-w-xl w-full rounded-lg border border-amber-300/45 bg-[#100d09]/92 px-4 py-2.5 text-center shadow-xl space-y-1.5">
                <p className="text-sm sm:text-base font-bold text-amber-200">
                  {state.cinematicCaption}
                </p>
                <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full bg-gradient-to-r from-amber-400 to-emerald-400 transition-all duration-100"
                    style={{ width: `${Math.round((state.finisherProgress ?? 0) * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        </div>
      );
    }

    return (
      <div className="pointer-events-none fixed inset-0 z-30">
        {/* Act 1: Near Distressed Rishi Messenger in Ayodhya */}
        {state.unlocked && state.phase === 'MESSENGER_AYODHYA' && state.nearMessenger && (
          <div className="fixed bottom-28 sm:bottom-24 left-1/2 -translate-x-1/2 px-3 w-full max-w-md flex justify-center">
            <button
              type="button"
              onClick={onAcceptMessenger}
              className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-amber-300/80 bg-[#141008]/95 px-5 py-3 text-left shadow-[0_10px_30px_rgba(0,0,0,0.65)] hover:bg-[#1E170B] active:scale-[0.98] transition cursor-pointer"
            >
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-amber-400/20 border border-amber-300/50">
                <MessageSquare className="h-4 w-4 text-amber-300" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <div className="text-xs font-bold text-amber-200">
                  ऋषि से बात करें · Viradha Mukti
                </div>
                <div className="text-[11px] text-[#EDE5D2] leading-tight">
                  Listen to fleeing Rishi & save 50 Rishis & wives
                </div>
              </div>
            </button>
          </div>
        )}

        {/* Act 2: Go to Rishi Village / Defeat 6 Guards — collapsed by default behind the ? button below minimap */}
        {showMissionHint && (state.phase === 'GO_TO_VILLAGE' || state.phase === 'CLEAR_GUARDS') && (
          <div className="fixed top-[88px] sm:top-[82px] left-1/2 -translate-x-1/2 px-3 max-w-sm w-[calc(100vw-24px)] flex justify-center">
            <div className="pointer-events-auto flex items-center gap-3 rounded-lg border border-emerald-400/50 bg-[#0A1310]/94 px-3 py-2 shadow-xl">
              <div className="min-w-0">
                <div className="text-[11px] font-bold text-emerald-300 truncate">
                  {state.phase === 'GO_TO_VILLAGE'
                    ? 'Viradha Mukti · Rishi Ashram'
                    : `Defeat Viradha Guards: ${state.guardsDefeated}/${state.guardsTotal}`}
                </div>
                <div className="text-[10px] text-[#CFE6DC] truncate">
                  {state.rishisCount} Rishis & {state.wivesCount} Wives captured · Tapovan
                </div>
              </div>
              {!state.inRishiVillage && (
                <button
                  type="button"
                  onClick={onTravelToVillage}
                  className="inline-flex shrink-0 items-center gap-1 rounded-md bg-emerald-400 px-2.5 py-1.5 text-[10.5px] font-bold text-[#05140E] hover:bg-emerald-300 cursor-pointer"
                >
                  <Compass className="h-3 w-3" aria-hidden="true" />
                  <span>Travel</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Act 3: Colossal Viradha Boss Fight + 3 Hero Combat Moves */}
        {state.phase === 'BOSS_FIGHT' && (
          <>
            {flashAlpha > 0.02 && (
              <div
                className="fixed inset-0 bg-amber-200/70"
                style={{ opacity: flashAlpha * 0.48 }}
              />
            )}
            {/* Ultra-slim Boss HP Strip (never blocks mobile screen; full hint toggles via ? below minimap) */}
            <div className="fixed top-2.5 left-1/2 -translate-x-1/2 w-[min(56vw,260px)] sm:w-[300px]">
              <div className="rounded-md border border-rose-400/60 bg-[#16090C]/90 px-2.5 py-1 shadow-lg">
                <div className="flex items-center justify-between gap-1.5 text-[9.5px] sm:text-[10.5px] font-bold mb-0.5">
                  <div className="flex items-center gap-1 min-w-0">
                    <span className="text-rose-200 tracking-wide truncate">
                      विराध
                    </span>
                    {state.viradhaStunned && (
                      <span className="rounded bg-amber-400 px-1 py-0 text-[8px] font-black text-[#120A02] uppercase shrink-0">
                        STUN
                      </span>
                    )}
                  </div>
                  <span className="font-mono-tabular text-rose-300 shrink-0 text-[9px]">
                    {state.viradhaHp}/{state.viradhaMaxHp}
                  </span>
                </div>
                <div className="h-1.5 w-full overflow-hidden rounded-full bg-black/70 border border-rose-300/25">
                  <div
                    className={`h-full transition-all duration-150 ${
                      state.viradhaStunned
                        ? 'bg-gradient-to-r from-amber-300 via-yellow-300 to-orange-400'
                        : 'bg-gradient-to-r from-rose-600 via-red-500 to-amber-400'
                    }`}
                    style={{
                      width: `${Math.max(4, Math.min(100, (state.viradhaHp / state.viradhaMaxHp) * 100))}%`,
                    }}
                  />
                </div>
              </div>

              {showMissionHint && (
                <div className="mt-1.5 rounded-md border border-amber-300/65 bg-[#120C06]/95 px-2.5 py-1.5 text-[10px] text-amber-100 text-center shadow-lg">
                  Immune to Astras & Weapons — use <b>X</b>, <b>Gada</b> & <b>Gala Pakad</b>!
                </div>
              )}

              {showMissionHint && state.immunityNotice && (
                <div className="mt-1.5 flex items-center justify-center gap-1.5 rounded-md border border-amber-300/70 bg-amber-950/92 px-2.5 py-1 text-[10px] font-semibold text-amber-200 shadow-lg">
                  <ShieldAlert className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
                  <span className="text-center">{state.immunityNotice}</span>
                </div>
              )}
            </div>

            {/* Bottom 3 Special Combat Buttons: X / Gada / Gala Pakad */}
            <div className="fixed bottom-24 sm:bottom-10 left-1/2 -translate-x-1/2 flex items-center gap-2 sm:gap-3 px-2">
              <button
                type="button"
                disabled={state.moveCooldownSec > 0 || state.activeMove !== null}
                onClick={() => onTriggerMove('DHAKKA')}
                className="pointer-events-auto flex flex-col items-center gap-0.5 rounded-xl border border-amber-300/65 bg-[#1B140A]/94 px-4 sm:px-5 py-2.5 text-amber-100 shadow-xl hover:bg-[#2B1F0F] active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <Hand className="h-4 w-4 text-amber-300" aria-hidden="true" />
                <span className="text-[12px] font-extrabold tracking-wide">X</span>
                <span className="text-[9px] text-amber-200/75">महा-प्रहार</span>
              </button>
              <button
                type="button"
                disabled={state.moveCooldownSec > 0 || state.activeMove !== null}
                onClick={() => onTriggerMove('GADA')}
                className="pointer-events-auto flex flex-col items-center gap-0.5 rounded-xl border border-yellow-300/75 bg-[#201706]/95 px-3.5 sm:px-5 py-2.5 text-yellow-100 shadow-xl hover:bg-[#33250A] active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <Hammer className="h-4 w-4 text-yellow-300" aria-hidden="true" />
                <span className="text-[11px] font-bold">Gada</span>
                <span className="text-[9px] text-yellow-200/80">गदा प्रहार</span>
              </button>
              <button
                type="button"
                disabled={state.moveCooldownSec > 0 || state.activeMove !== null}
                onClick={() => onTriggerMove('NECK_GRAB')}
                className="pointer-events-auto flex flex-col items-center gap-0.5 rounded-xl border border-rose-300/70 bg-[#200B11]/95 px-3.5 sm:px-5 py-2.5 text-rose-100 shadow-xl hover:bg-[#33111B] active:scale-95 disabled:opacity-50 cursor-pointer"
              >
                <Swords className="h-4 w-4 text-rose-300" aria-hidden="true" />
                <span className="text-[11px] font-bold">Gala Pakad</span>
                <span className="text-[9px] text-rose-200/80">गला पकड़</span>
              </button>
            </div>
          </>
        )}

        {/* Act 6: Victory Badge while visiting the freed Rishi Village (toggled via ? button) */}
        {showMissionHint && state.phase === 'COMPLETE' && state.inRishiVillage && (
          <div className="fixed top-[88px] sm:top-[82px] left-1/2 -translate-x-1/2 px-3">
            <div className="flex items-center gap-2 rounded-lg border border-emerald-400/60 bg-[#071A12]/92 px-3.5 py-2 text-xs font-semibold text-emerald-200 shadow-xl">
              <CheckCircle2 className="h-4 w-4 text-emerald-300 shrink-0" aria-hidden="true" />
              <span>Viradha Mukti Complete · All {state.rishisCount} Rishis & Wives Freed!</span>
            </div>
          </div>
        )}
      </div>
    );
  }
);
