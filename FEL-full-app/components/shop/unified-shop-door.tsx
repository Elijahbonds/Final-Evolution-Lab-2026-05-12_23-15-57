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
              ? 'bg-fel-violet text-white'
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
              ? 'bg-fel-violet text-white'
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
