import React, { useEffect, useState } from 'react';
import { Coins, ShoppingBag, Sparkles, X } from 'lucide-react';
import {
  BAZAAR_ITEMS,
  BAZAAR_SHOPS,
  type BazaarItemDef,
  type BazaarShopId,
} from '../engine/bazaarShopsAndSages';

interface BazaarShopModalProps {
  open: boolean;
  shopId: BazaarShopId | null;
  goldMudras: number;
  inventory: Record<string, number>;
  onClose: () => void;
  onBuyItem: (item: BazaarItemDef) => void;
  onSellItem: (item: BazaarItemDef) => void;
  onEatItem: (item: BazaarItemDef) => void;
}

export const BazaarShopModal: React.FC<BazaarShopModalProps> = ({
  open,
  shopId,
  goldMudras,
  inventory,
  onClose,
  onBuyItem,
  onSellItem,
  onEatItem,
}) => {
  const [tab, setTab] = useState<'BUY' | 'SELL'>('BUY');

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !shopId) return null;

  const shop = BAZAAR_SHOPS.find((s) => s.id === shopId);
  if (!shop) return null;

  const shopItems = BAZAAR_ITEMS.filter((it) => it.shopId === shopId);
  const ownedItems = BAZAAR_ITEMS.filter((it) => (inventory[it.id] ?? 0) > 0);
  const halt = (e: React.SyntheticEvent) => e.stopPropagation();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${shop.title} Shop`}
      onPointerDown={halt}
      onPointerUp={halt}
      onMouseDown={halt}
      onMouseUp={halt}
      onClick={halt}
      onTouchStart={halt}
      onTouchEnd={halt}
      onWheel={halt}
      className="pointer-events-auto fixed inset-0 z-50 flex items-center justify-center bg-[#06090F]/75 backdrop-blur-sm p-4"
    >
      <div className="relative flex w-full max-w-lg flex-col overflow-hidden rounded-xl border border-amber-300/50 bg-[#0F141E] shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-amber-200/20 px-4 py-3">
          <div>
            <h2 className="font-display text-base font-bold text-[#F7F1E3]">
              {shop.title}
            </h2>
            <p className="text-[11px] text-amber-200/75">{shop.vendorName} · Ayodhya Bazaar</p>
          </div>
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 rounded-full border border-amber-300/45 bg-amber-400/15 px-3 py-1">
              <Coins className="h-3.5 w-3.5 text-amber-300" aria-hidden="true" />
              <span className="font-mono-tabular text-xs font-bold text-amber-200">
                {goldMudras} Mudra
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close shop"
              className="flex h-7 w-7 items-center justify-center rounded-full border border-amber-200/25 text-amber-100 hover:bg-amber-300/15 cursor-pointer"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Buy / Sell Tabs */}
        <div className="flex gap-1 border-b border-amber-200/15 bg-[#0A0E16] px-4 py-2">
          <button
            type="button"
            onClick={() => setTab('BUY')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'BUY'
                ? 'bg-amber-400/25 text-amber-200 border border-amber-300/40'
                : 'text-[#C8C0AF] hover:text-[#F7F1E3]'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5" aria-hidden="true" />
            Buy (Khareedo)
          </button>
          <button
            type="button"
            onClick={() => setTab('SELL')}
            className={`flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold cursor-pointer ${
              tab === 'SELL'
                ? 'bg-amber-400/25 text-amber-200 border border-amber-300/40'
                : 'text-[#C8C0AF] hover:text-[#F7F1E3]'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
            Bag / Sell ({ownedItems.reduce((acc, it) => acc + (inventory[it.id] ?? 0), 0)})
          </button>
        </div>

        {/* Items List */}
        <div className="max-h-[340px] space-y-2 overflow-y-auto p-4">
          {tab === 'BUY' ? (
            shopItems.map((item) => {
              const canAfford = goldMudras >= item.buyPrice;
              const owned = inventory[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/15 bg-[#161C29] px-3 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-7 w-7 shrink-0 rounded-full border border-white/25 shadow-inner"
                      style={{ backgroundColor: item.colorHex }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F7F1E3] truncate">
                        {item.name}
                        {owned > 0 && (
                          <span className="ml-2 text-[11px] font-medium text-amber-300/85">
                            ×{owned}
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-[#B8B09E]">
                        {item.gujaratiNote} · +{item.hpRestore} HP · +{item.energyRestore} Energy
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={!canAfford}
                    onClick={() => onBuyItem(item)}
                    className="shrink-0 rounded-md bg-amber-400 px-3 py-1.5 text-xs font-bold text-[#14110A] hover:bg-amber-300 disabled:opacity-40 cursor-pointer"
                  >
                    {item.buyPrice} Mudra
                  </button>
                </div>
              );
            })
          ) : ownedItems.length === 0 ? (
            <div className="py-8 text-center text-xs text-[#A8A090]">
              Bag khali che — Buy tab mathi Jalebi, Mithai ke Fruits khareedo!
            </div>
          ) : (
            ownedItems.map((item) => {
              const qty = inventory[item.id] ?? 0;
              return (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 rounded-lg border border-amber-200/15 bg-[#161C29] px-3 py-2.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="h-7 w-7 shrink-0 rounded-full border border-white/25"
                      style={{ backgroundColor: item.colorHex }}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#F7F1E3] truncate">
                        {item.name} <span className="text-amber-300">×{qty}</span>
                      </div>
                      <div className="text-[11px] text-[#B8B09E]">
                        +{item.hpRestore} HP · +{item.energyRestore} Energy
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onEatItem(item)}
                      className="rounded-md border border-emerald-400/45 bg-emerald-500/20 px-2.5 py-1.5 text-xs font-semibold text-emerald-200 hover:bg-emerald-500/30 cursor-pointer"
                    >
                      Eat
                    </button>
                    <button
                      type="button"
                      onClick={() => onSellItem(item)}
                      className="rounded-md bg-amber-400 px-2.5 py-1.5 text-xs font-bold text-[#14110A] hover:bg-amber-300 cursor-pointer"
                    >
                      Sell +{item.sellPrice}
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>
    </div>
  );
};
