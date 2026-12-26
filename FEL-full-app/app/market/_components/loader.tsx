'use client';

import dynamic from 'next/dynamic';
import { GameLoading } from '@/components/games/game-loading';

const spinner = () => (
  <GameLoading className="h-[80vh] bg-fel-bg" label="Loading the market…" />
);

const MarketplaceHub = dynamic(() => import('@/lib/babylon/marketplace/MarketplaceHub'), { ssr: false, loading: spinner });

export function MarketLoader() {
  return (
    // QUALITY-PLAN Q3: the room sits in the app's page column (it was full-bleed, edge to edge on a phone)
    <div className="min-h-screen bg-fel-bg">
      <main className="mx-auto max-w-[1080px] px-5 pb-28 pt-8 md:pt-10">
        <MarketplaceHub />
      </main>
    </div>
  );
}
