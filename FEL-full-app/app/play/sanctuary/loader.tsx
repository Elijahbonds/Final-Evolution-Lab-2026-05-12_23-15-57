'use client';

import { useEffect, useState } from 'react';
import dynamicImport from 'next/dynamic';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { GameLoading } from '@/components/games/game-loading';
import { cityBackFor } from '@/lib/adventure/city/cityLinks';   // lane/city-c2: opened from the city's Garden Gate, the way out is the city
import { sailTo } from '@/lib/adventure/world/sail';   // lane/travel (world.seams): out through the haze, without a page
import { sanctuaryBackFor } from '@/lib/sanctuary/door';   // lane/sanctuary-finish: opened from the Coast's gate sign or the story's end card

// The Babylon stage is client-only (WebGL); the page stays a server component (its metadata and the session read).
const Stage = dynamicImport(() => import('./stage').then((m) => ({ default: m.SanctuaryStage })), { ssr: false, loading: () => <GameLoading className="min-h-[60vh]" /> });

/** The way out is drawn HERE, outside the stage's chunk (the Coast's rule): on screen from the first paint, never a dead end. */
export function SanctuaryLoader({ signedIn }: { signedIn: boolean }) {
  // lane/city-c2 (city.returnExits): opened from the city's Garden Gate (?from=city&spot=), the way out is the city, beside the gate
  const [city, setCity] = useState<{ href: string; label: string } | null>(null);
  // lane/sanctuary-finish: from the Coast's gate sign or the story's end card (?from=coast | story), the way out goes back there
  useEffect(() => { try { setCity(cityBackFor(window.location.search) ?? sanctuaryBackFor(window.location.search)); } catch { /* Play */ } }, []);
  const cls = 'fixed left-3 top-3 z-30 inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold text-white';
  return (
    <>
      <Stage signedIn={signedIn} />
      {city ? (
        <Link href={city.href} onClick={(e) => { if (city.label !== 'Story' && sailTo(city.label === 'City' ? 'city' : 'coast')) e.preventDefault(); }} data-testid={city.label === 'City' ? 'sanctuary-back-city' : 'sanctuary-back-door'} aria-label={city.label === 'City' ? 'Back to the city' : `Back to the ${city.label === 'Coast' ? 'Coast' : 'story'}`} className={cls}>
          <ChevronLeft aria-hidden className="h-5 w-5" /> {city.label}
        </Link>
      ) : (
      <Link href="/play" data-testid="sanctuary-back" aria-label="Back to Play"
        className="fixed left-3 top-3 z-30 inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-full bg-fel-backdrop-60 px-3 text-base font-bold text-white">
        <ChevronLeft aria-hidden className="h-5 w-5" /> Play
      </Link>
      )}
    </>
  );
}
