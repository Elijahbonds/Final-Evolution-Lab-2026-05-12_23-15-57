'use client';

import { useEffect, useState } from 'react';
import dynamicImport from 'next/dynamic';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { GameLoading } from '@/components/games/game-loading';
import { cityShellOn } from '@/lib/adventure/city/cityUi';
import type { ServiceFlags } from '@/lib/adventure/city/cityServiceLinks';   // lane/city-c3: the server switches a service page waits on

// The Babylon stage is client-only (WebGL); the page stays a server component (its metadata and the session read).
const Stage = dynamicImport(() => import('./stage').then((m) => ({ default: m.CityStage })), { ssr: false, loading: () => <GameLoading className="min-h-[60vh]" /> });

/** city.shellOn 0: the route stays, and says the city is coming, with the way to Venice (where the city's west side already is). */
export function CityComingSoon() {
  return (
    <div data-testid="city-coming-soon" className="flex min-h-[100dvh] items-center justify-center bg-black p-4 text-white">
      <div className="w-full max-w-sm rounded-2xl border border-fel-wire-15 bg-fel-wash-5 p-5 text-center">
        <p className="text-lg font-bold">Lanternside is coming soon</p>
        <p className="mt-2 text-base text-fel-white-80">The city is still being built. Venice Beach, its west side, is open now.</p>
        <Link href="/play/venice" data-testid="city-to-venice" className="mt-4 inline-flex min-h-[44px] items-center justify-center rounded-xl bg-[#facc15] px-4 text-base font-bold text-black">Go to Venice Beach</Link>
      </div>
    </div>
  );
}

export function CityLoader({ signedIn, flags, storeOpen }: { signedIn: boolean; flags?: ServiceFlags; /** lane/homes-cities: the Build Store would let this visitor in */ storeOpen?: boolean }) {
  // the knob is the player's (feel panel), read on the client; null until read, so neither the city nor the card flashes first
  const [on, setOn] = useState<boolean | null>(null);
  useEffect(() => { setOn(cityShellOn()); }, []);
  // the way back is here, outside the client-only stage, so it is in the server's HTML from the first paint (Venice's lesson)
  return (
    <>
      {on === true && <Stage signedIn={signedIn} flags={flags} storeOpen={storeOpen} />}
      {on === false && <CityComingSoon />}
      <Link href="/play" data-testid="city-back" aria-label="Back to Play"
        className="fixed left-3 top-3 z-20 inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold text-white">
        <ChevronLeft aria-hidden className="h-5 w-5" /> Play
      </Link>
    </>
  );
}
