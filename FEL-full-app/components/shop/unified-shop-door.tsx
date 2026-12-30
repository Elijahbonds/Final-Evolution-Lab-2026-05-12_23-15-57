'use client';

import { useState, type ReactNode } from 'react';
import { isP7PurpleGlassOn } from '@/lib/ui/phase7/switches';

export interface UnifiedShopDoorProps {
  storeSlot: ReactNode;
  walletSlot: ReactNode;
  initialTab?: 'store' | 'wallet';
}

export function UnifiedShopDoor({ storeSlot, walletSlot, initialTab = 'store' }: UnifiedShopDoorProps) {
  const [tab, setTab] = useState<'store' | 'wallet'>(initialTab);
  const glass = isP7PurpleGlassOn();

  // the owner picked cyan and gold for the menus (2026-12-30): the chosen tab is cyan; the purple goes with the purple glass only
  const picked = glass ? 'bg-fel-violet text-white' : 'bg-fel-cyan text-fel-bg';

  return (
    <div
      data-testid="p7-unified-shop-door"
      {...(glass ? { 'data-fel-p7-glass': '1' } : {})}
      className="mx-auto max-w-5xl px-4 pt-5 pb-20"
    >
      <div role="tablist" aria-label="Shop sections" className="mb-5 flex gap-2">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'store'}
          onClick={() => setTab('store')}
          className={`inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold ${
            tab === 'store'
              ? picked
              : 'border border-fel-wire-15 bg-white/[0.06] text-fel-soft'
          }`}
        >
          Store
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'wallet'}
          onClick={() => setTab('wallet')}
          className={`inline-flex min-h-[44px] items-center justify-center rounded-full px-5 text-sm font-semibold ${
            tab === 'wallet'
              ? picked
              : 'border border-fel-wire-15 bg-white/[0.06] text-fel-soft'
          }`}
        >
          Wallet
        </button>
      </div>
      <div role="tabpanel">{tab === 'store' ? storeSlot : walletSlot}</div>
    </div>
  );
}
