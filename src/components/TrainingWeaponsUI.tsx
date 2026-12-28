import React from 'react';
import { Check, Lock, Shield, Swords, X } from 'lucide-react';
import { HERO_PROFILES } from '../engine/heroProfiles';
import {
  TRAINING_WEAPON_ORDER,
  TRAINING_WEAPON_SPECS,
} from '../engine/trainingWeapons';
import {
  PlayableHeroId,
  TrainingWeaponHudState,
  TrainingWeaponId,
} from '../types/world';
import { useLanguage } from '../i18n/LanguageContext';

interface TrainingWeaponsUIProps {
  activeHeroId: PlayableHeroId;
  state: TrainingWeaponHudState;
  drawerOpen: boolean;
  hasBottomPrompt: boolean;
  onToggleDrawer: () => void;
  onCloseDrawer: () => void;
  onPickupNearby: () => void;
  onSelectWeapon: (id: TrainingWeaponId | null) => void;
}

export const TrainingWeaponsUI: React.FC<TrainingWeaponsUIProps> = React.memo(
  ({
    activeHeroId,
    state,
    drawerOpen,
    hasBottomPrompt,
    onToggleDrawer,
    onCloseDrawer,
    onPickupNearby,
    onSelectWeapon,
  }) => {
    const { t } = useLanguage();
    const heroCfg = HERO_PROFILES[activeHeroId];
    const ownedSet = new Set(state.ownedWeapons);
    const activeSpec = state.equippedWeapon
      ? TRAINING_WEAPON_SPECS[state.equippedWeapon]
      : null;

    return (
      <>
        {/* Compact Weapons Button tucked directly below Astra Bag */}
        <div className="pointer-events-auto absolute top-[112px] right-2.5 z-20 flex flex-col items-end">
          <button
            type="button"
            onClick={onToggleDrawer}
            aria-label={`Open Weapons Selector (${state.ownedWeapons.length} of ${TRAINING_WEAPON_ORDER.length} collected)`}
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[10px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              drawerOpen
                ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                : activeSpec
                ? 'bg-[#0D1016]/88 text-[#F7F1E3]'
                : 'border-amber-300/35 bg-[#0D1016]/85 text-[#F7F1E3] hover:border-amber-300/75'
            }`}
            style={
              !drawerOpen && activeSpec
                ? { borderColor: activeSpec.accentHex }
                : undefined
            }
          >
            <Swords
              className="h-3 w-3 shrink-0"
              style={{ color: activeSpec ? activeSpec.accentHex : '#FCD34D' }}
              aria-hidden="true"
            />
            <span>{activeSpec ? activeSpec.shortName : t.weapons}</span>
            <span className="font-mono-tabular text-amber-300">
              {state.ownedWeapons.length}/{TRAINING_WEAPON_ORDER.length}
            </span>
          </button>
        </div>

        {/* Contextual Training Zone Weapon Pickup Prompt */}
        {state.nearbyWeapon && !drawerOpen && (
          <div
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 ${
              hasBottomPrompt ? 'bottom-[62px]' : 'bottom-[28px]'
            }`}
          >
            <button
              type="button"
              onClick={() => {
                if (state.nearbyWeapon?.alreadyOwned) {
                  onSelectWeapon(state.nearbyWeapon.id);
                } else {
                  onPickupNearby();
                }
              }}
              aria-label={
                state.nearbyWeapon.alreadyOwned
                  ? `Equip ${state.nearbyWeapon.name}`
                  : `Pick up ${state.nearbyWeapon.name}`
              }
              className="pointer-events-auto flex items-center gap-2.5 rounded-md border bg-[#0D1016]/94 px-3.5 py-2 text-left cursor-pointer active:scale-[0.97] transition-transform shadow-lg"
              style={{ borderColor: state.nearbyWeapon.accentHex }}
            >
              <div
                className="flex h-7 w-7 items-center justify-center rounded border shrink-0"
                style={{
                  borderColor: state.nearbyWeapon.accentHex,
                  backgroundColor: `${state.nearbyWeapon.accentHex}22`,
                }}
              >
                <Swords
                  className="h-4 w-4"
                  style={{ color: state.nearbyWeapon.accentHex }}
                  aria-hidden="true"
                />
              </div>
              <div className="leading-tight min-w-0">
                <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F7F1E3]">
                  <span className="truncate">{state.nearbyWeapon.name}</span>
                  <span
                    className="font-mono-tabular text-[9px] font-bold"
                    style={{ color: state.nearbyWeapon.accentHex }}
                  >
                    {state.nearbyWeapon.damageMult.toFixed(2)}×
                  </span>
                </div>
                <div className="text-[8.5px] text-[#C9C1B2] truncate">
                  {state.nearbyWeapon.alreadyOwned
                    ? 'Press E or tap to equip (main weapon moves to back)'
                    : 'Press E or tap to pick up (main weapon moves to back)'}
                </div>
              </div>
              <span
                className="ml-1 rounded px-2 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#0D1016] shrink-0"
                style={{ backgroundColor: state.nearbyWeapon.accentHex }}
              >
                {state.nearbyWeapon.alreadyOwned ? t.equip : t.pickUp}
              </span>
            </button>
          </div>
        )}

        {/* Selectable Weapons Drawer (Works for EVERY hero!) */}
        {drawerOpen && (
          <div className="pointer-events-auto fixed inset-0 z-40 flex items-center justify-center bg-black/55 p-3">
            <div className="w-full max-w-[440px] max-h-[88vh] overflow-y-auto rounded-lg border border-amber-300/40 bg-[#0D1016]/96 p-4 shadow-2xl space-y-3">
              <div className="flex items-center justify-between gap-2 border-b border-amber-200/15 pb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <Swords className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-bold text-[#FAF3E3] truncate">
                      Training Zone Weapons
                    </h2>
                    <p className="text-[10px] text-[#C9C1B2] truncate">
                      Every hero can wield any weapon · Main weapon rests on back when swapped
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onCloseDrawer}
                  aria-label="Close weapons selector"
                  className="inline-flex h-7 w-7 items-center justify-center rounded border border-amber-200/20 bg-[#151A24] text-[#DFD7C8] hover:border-amber-300/60 cursor-pointer shrink-0"
                >
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {/* Hero's Own Main Weapon (Always Available — Restores from Back to Hand!) */}
              <button
                type="button"
                onClick={() => {
                  onSelectWeapon(null);
                  onCloseDrawer();
                }}
                className={`w-full flex items-center justify-between gap-2.5 rounded-md border p-2.5 text-left transition-colors cursor-pointer ${
                  state.equippedWeapon === null
                    ? 'border-amber-300 bg-amber-400/15'
                    : 'border-amber-200/20 bg-[#151A24] hover:border-amber-300/50'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <div
                    className="flex h-8 w-8 items-center justify-center rounded border shrink-0"
                    style={{
                      borderColor: heroCfg.accentHex,
                      backgroundColor: `${heroCfg.accentHex}22`,
                    }}
                  >
                    <Shield
                      className="h-4 w-4"
                      style={{ color: heroCfg.accentHex }}
                      aria-hidden="true"
                    />
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FAF3E3]">
                      <span className="truncate">{heroCfg.name} — Main Weapon</span>
                    </div>
                    <div className="text-[10px] text-[#C9C1B2] truncate">
                      {heroCfg.weaponLabel}
                    </div>
                  </div>
                </div>
                {state.equippedWeapon === null ? (
                  <span className="inline-flex items-center gap-1 rounded bg-amber-300 px-2 py-0.5 text-[9.5px] font-bold text-[#0D1016] shrink-0">
                    <Check className="h-3 w-3" aria-hidden="true" />
                    In Hand
                  </span>
                ) : (
                  <span className="rounded border border-amber-300/45 bg-amber-500/10 px-2 py-0.5 text-[9.5px] font-semibold text-amber-200 shrink-0">
                    On Back
                  </span>
                )}
              </button>

              {/* 6 Selectable Training Zone Weapons */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {TRAINING_WEAPON_ORDER.map((id) => {
                  const spec = TRAINING_WEAPON_SPECS[id];
                  const owned = ownedSet.has(id);
                  const equipped = state.equippedWeapon === id;
                  return (
                    <button
                      key={id}
                      type="button"
                      disabled={!owned}
                      onClick={() => {
                        if (!owned) return;
                        onSelectWeapon(id);
                        onCloseDrawer();
                      }}
                      className={`flex flex-col justify-between gap-1.5 rounded-md border p-2.5 text-left transition-colors ${
                        equipped
                          ? 'bg-[#1E1A10] cursor-pointer'
                          : owned
                          ? 'border-amber-200/20 bg-[#151A24] hover:border-amber-300/55 cursor-pointer'
                          : 'border-white/10 bg-[#11151D]/70 opacity-65 cursor-not-allowed'
                      }`}
                      style={equipped ? { borderColor: spec.accentHex } : undefined}
                    >
                      <div className="flex items-start justify-between gap-1.5">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 text-xs font-semibold text-[#FAF3E3]">
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{ backgroundColor: owned ? spec.accentHex : '#5A6170' }}
                            />
                            <span className="truncate">{spec.name}</span>
                          </div>
                          <div className="text-[9.5px] text-[#C9C1B2]">
                            {spec.category}
                          </div>
                        </div>
                        {equipped ? (
                          <Check
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: spec.accentHex }}
                            aria-hidden="true"
                          />
                        ) : !owned ? (
                          <Lock className="h-3 w-3 text-[#7D8596] shrink-0" aria-hidden="true" />
                        ) : null}
                      </div>

                      <div className="flex items-center justify-between gap-2 text-[9px]">
                        <span className="text-[#B8B0A2] truncate">
                          {owned ? spec.description : 'Astra-Shala Training Zone'}
                        </span>
                        <span
                          className="font-mono-tabular font-bold shrink-0"
                          style={{ color: owned ? spec.accentHex : '#7D8596' }}
                        >
                          {spec.damageMult.toFixed(2)}×
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}
      </>
    );
  }
);
