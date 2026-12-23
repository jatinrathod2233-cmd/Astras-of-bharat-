import React, { useState } from 'react';
import { Backpack, Check, Crosshair, Trash2, X } from 'lucide-react';
import { ASTRA_CONFIG, ASTRA_ORDER } from '../engine/astraConfig';
import {
  AstraId,
  AstraInventoryEntry,
  AstraPickupToast,
  NearbyAstraPickup,
} from '../types/world';
import { AstraIconBadge } from './AstraIcons';

interface AstraInventoryUIProps {
  inventory: AstraInventoryEntry[];
  nearbyAstra: NearbyAstraPickup | null;
  toast: AstraPickupToast | null;
  bagOpen: boolean;
  hasBottomPrompt: boolean;
  selectedAstra: AstraId | null;
  onToggleBag: () => void;
  onCloseBag: () => void;
  onTapCollectPrompt: () => void;
  onClearInventory: () => void;
  onEquipAstra: (id: AstraId) => void;
  onShootAstra: (id: AstraId) => void;
}

function formatPickupTime(epochMs: number): string {
  try {
    return new Date(epochMs).toLocaleTimeString([], {
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return '';
  }
}

export const AstraInventoryUI: React.FC<AstraInventoryUIProps> = React.memo(
  ({
    inventory,
    nearbyAstra,
    toast,
    bagOpen,
    hasBottomPrompt,
    selectedAstra,
    onToggleBag,
    onCloseBag,
    onTapCollectPrompt,
    onClearInventory,
    onEquipAstra,
    onShootAstra,
  }) => {
    const [confirmClear, setConfirmClear] = useState(false);

    const inventoryById = new Map<AstraId, AstraInventoryEntry>();
    for (let i = 0; i < inventory.length; i++) {
      inventoryById.set(inventory[i].id, inventory[i]);
    }
    const collectedCount = inventoryById.size;

    const handleClose = () => {
      setConfirmClear(false);
      onCloseBag();
    };

    return (
      <>
        {/* Compact Isolated Astra Bag Button (tucked cleanly beneath top-right utility row) */}
        <div className="pointer-events-auto absolute top-[46px] right-2.5 z-20 flex flex-col items-end">
          <button
            type="button"
            onClick={onToggleBag}
            aria-label={`Open Astra Inventory (${collectedCount} of ${ASTRA_ORDER.length} collected)`}
            className={`inline-flex h-7 items-center gap-1.5 rounded-md border px-2 text-[10px] font-semibold whitespace-nowrap cursor-pointer transition-colors ${
              bagOpen
                ? 'border-amber-300 bg-amber-400/20 text-amber-100'
                : 'border-amber-300/35 bg-[#0D1016]/85 text-[#F7F1E3] hover:border-amber-300/75'
            }`}
          >
            <Backpack className="h-3 w-3 text-amber-300 shrink-0" aria-hidden="true" />
            <span>Astra Bag</span>
            <span className="font-mono-tabular text-amber-300">
              {collectedCount}/{ASTRA_ORDER.length}
            </span>
          </button>
        </div>

        {/* Pickup Confirmation Toast */}
        {toast && (
          <div
            role="status"
            aria-live="polite"
            className="pointer-events-none absolute top-[88px] left-1/2 -translate-x-1/2 z-30 flex items-center gap-2.5 rounded-md border bg-[#0D1016]/94 px-3 py-2 shadow-lg transition-all duration-200"
            style={{ borderColor: toast.cssAccent }}
          >
            <AstraIconBadge id={toast.id} size={26} unlocked active />
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-[#F7F1E3]">
                <Check
                  className="h-3 w-3 shrink-0"
                  style={{ color: toast.cssAccent }}
                  aria-hidden="true"
                />
                <span>Added {toast.name} to Inventory</span>
              </div>
              <div className="text-[9px] text-[#C9C1B2]">
                Equipped for Shoot (X) · Core save unchanged
              </div>
            </div>
          </div>
        )}

        {/* Contextual Proximity Touch Prompt (appears only inside a trigger radius) */}
        {nearbyAstra && !bagOpen && (
          <div
            className={`pointer-events-none absolute left-1/2 -translate-x-1/2 z-20 ${
              hasBottomPrompt ? 'bottom-[62px]' : 'bottom-[28px]'
            }`}
          >
            {nearbyAstra.collected ? (
              <div className="flex items-center gap-2 rounded-md border border-amber-300/30 bg-[#0D1016]/88 px-3 py-1.5 text-[#F7F1E3]">
                <AstraIconBadge id={nearbyAstra.id} size={22} unlocked />
                <div className="leading-tight">
                  <div className="text-[10px] font-semibold">{nearbyAstra.name}</div>
                  <div className="flex items-center gap-1 text-[8.5px] text-emerald-300">
                    <Check className="h-2.5 w-2.5 shrink-0" aria-hidden="true" />
                    <span>Already in Inventory</span>
                  </div>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={onTapCollectPrompt}
                aria-label={`Tap to collect ${nearbyAstra.name} into inventory`}
                className="pointer-events-auto flex items-center gap-2.5 rounded-md border bg-[#0D1016]/94 px-3.5 py-2 text-left cursor-pointer active:scale-[0.97] transition-transform"
                style={{ borderColor: nearbyAstra.cssAccent }}
              >
                <AstraIconBadge id={nearbyAstra.id} size={26} unlocked active />
                <div className="leading-tight min-w-0">
                  <div className="text-[11px] font-semibold text-[#F7F1E3] truncate">
                    {nearbyAstra.name}
                  </div>
                  <div className="text-[8.5px] text-[#C9C1B2] truncate">
                    Tap the Astra orb or this prompt
                  </div>
                </div>
                <span
                  className="ml-1 rounded px-2 py-1 text-[9.5px] font-bold uppercase tracking-wide text-[#0D1016] shrink-0"
                  style={{ backgroundColor: nearbyAstra.cssAccent }}
                >
                  Collect
                </span>
              </button>
            )}
          </div>
        )}

        {/* Isolated 5-Slot Astra Inventory Drawer / Modal */}
        {bagOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="Astra Inventory"
            onClick={handleClose}
            className="pointer-events-auto absolute inset-0 z-40 flex items-center justify-center bg-black/60 p-3"
          >
            <div
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-[440px] max-h-[86vh] flex flex-col rounded-lg border border-amber-300/35 bg-[#0D1016] text-[#F7F1E3] shadow-2xl overflow-hidden"
            >
              {/* Header */}
              <div className="flex items-center justify-between gap-2 border-b border-amber-200/15 px-4 py-3">
                <div className="flex items-center gap-2 min-w-0">
                  <Backpack className="h-4 w-4 text-amber-300 shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <h2 className="text-sm font-semibold tracking-wide text-[#F7F1E3] leading-none">
                      Astra Inventory
                    </h2>
                    <p className="mt-1 text-[10px] text-[#C9C1B2] leading-tight">
                      Separate pickup bag · Quest progress &amp; stats stay unchanged
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <span className="font-mono-tabular rounded border border-amber-300/30 bg-amber-400/10 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                    {collectedCount} / {ASTRA_ORDER.length}
                  </span>
                  <button
                    type="button"
                    onClick={handleClose}
                    aria-label="Close Astra Inventory"
                    className="inline-flex h-7 w-7 items-center justify-center rounded border border-amber-200/20 bg-[#151A24] text-[#EFE9DC] hover:border-amber-300/60 cursor-pointer"
                  >
                    <X className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </div>

              {/* 5-Slot List */}
              <div className="flex-1 overflow-y-auto px-4 py-3 space-y-2">
                {ASTRA_ORDER.map((id) => {
                  const cfg = ASTRA_CONFIG[id];
                  const entry = inventoryById.get(id);
                  const collected = Boolean(entry);

                  return (
                    <div
                      key={id}
                      className={`flex items-start gap-3 rounded-md border px-3 py-2.5 ${
                        collected
                          ? 'bg-[#131822]'
                          : 'border-amber-200/10 bg-[#0A0D12]/80 opacity-80'
                      }`}
                      style={collected ? { borderColor: `${cfg.cssAccent}66` } : undefined}
                    >
                      <div className="pt-0.5 shrink-0">
                        <AstraIconBadge
                          id={id}
                          size={34}
                          unlocked={collected}
                          active={collected}
                        />
                      </div>
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="text-xs font-semibold truncate"
                            style={{ color: collected ? cfg.cssAccent : '#A69E8E' }}
                          >
                            {cfg.name}
                          </span>
                          <span
                            className={`text-[9px] font-semibold uppercase tracking-wide shrink-0 ${
                              collected ? 'text-emerald-300' : 'text-[#8C8476]'
                            }`}
                          >
                            {collected ? 'Collected' : 'Uncollected'}
                          </span>
                        </div>
                        <div className="text-[10px] text-[#E6DFCF]/90">{cfg.sanskritTitle}</div>
                        <p className="text-[9.5px] leading-snug text-[#B8B0A0]">
                          {collected ? cfg.oneLineStory : cfg.journalHint}
                        </p>
                        {entry && (
                          <div className="pt-1 flex flex-wrap items-center justify-between gap-2 border-t border-amber-200/10">
                            <div className="flex flex-col text-[8.5px] font-mono-tabular text-[#9A9284] leading-tight">
                              <span>{entry.sourceShrineLabel}</span>
                              <span>{formatPickupTime(entry.collectedAt)}</span>
                            </div>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => onEquipAstra(id)}
                                aria-label={
                                  selectedAstra === id
                                    ? `${cfg.name} equipped`
                                    : `Equip ${cfg.name}`
                                }
                                style={
                                  selectedAstra === id
                                    ? { borderColor: cfg.cssAccent, color: cfg.cssAccent }
                                    : undefined
                                }
                                className={`rounded border px-2 py-1 text-[9.5px] font-semibold transition-colors cursor-pointer ${
                                  selectedAstra === id
                                    ? 'bg-[#1B2230]'
                                    : 'border-amber-200/25 bg-[#161B26] text-[#EFE9DC] hover:border-amber-300/60'
                                }`}
                              >
                                {selectedAstra === id ? 'Equipped' : 'Equip'}
                              </button>
                              <button
                                type="button"
                                onClick={() => onShootAstra(id)}
                                aria-label={`Shoot ${cfg.name} now`}
                                style={{ backgroundColor: cfg.cssAccent }}
                                className="inline-flex items-center gap-1 rounded px-2.5 py-1 text-[9.5px] font-bold text-[#0D1016] hover:brightness-110 active:scale-[0.97] transition-transform cursor-pointer"
                              >
                                <Crosshair className="h-3 w-3 shrink-0" aria-hidden="true" />
                                <span>Shoot</span>
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Footer with Safe Two-Step Inventory-Only Clear */}
              <div className="flex items-center justify-between gap-2 border-t border-amber-200/15 px-4 py-2.5 bg-[#090B10]">
                {confirmClear ? (
                  <div className="flex items-center gap-2">
                    <span className="text-[10px] text-rose-200">Clear bag only?</span>
                    <button
                      type="button"
                      onClick={() => {
                        onClearInventory();
                        setConfirmClear(false);
                      }}
                      className="rounded border border-rose-400/70 bg-rose-500/20 px-2 py-1 text-[10px] font-semibold text-rose-200 hover:bg-rose-500/35 cursor-pointer"
                    >
                      Confirm Clear
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmClear(false)}
                      className="rounded border border-amber-200/20 bg-[#151A24] px-2 py-1 text-[10px] text-[#C9C1B2] hover:border-amber-300/40 cursor-pointer"
                    >
                      Cancel
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    disabled={collectedCount === 0}
                    onClick={() => setConfirmClear(true)}
                    className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-[10px] font-medium transition-colors ${
                      collectedCount === 0
                        ? 'border-amber-200/10 text-[#6F685D] cursor-default'
                        : 'border-amber-200/25 text-[#D8CFC0] hover:border-rose-400/50 hover:text-rose-200 cursor-pointer'
                    }`}
                  >
                    <Trash2 className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Clear Bag</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleClose}
                  className="rounded border border-amber-300/45 bg-amber-400/15 px-3 py-1 text-[10px] font-semibold text-amber-200 hover:bg-amber-400/25 cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
          </div>
        )}
      </>
    );
  }
);
