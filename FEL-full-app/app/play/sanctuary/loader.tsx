'use client';

import dynamicImport from 'next/dynamic';
import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { GameLoading } from '@/components/games/game-loading';

// The Babylon stage is client-only (WebGL); the page stays a server component (its metadata and the session read).
const Stage = dynamicImport(() => import('./stage').then((m) => ({ default: m.SanctuaryStage })), { ssr: false, loading: () => <GameLoading className="min-h-[60vh]" /> });

/** The way out is drawn HERE, outside the stage's chunk (the Coast's rule): on screen from the first paint, never a dead end. */
export function SanctuaryLoader({ signedIn }: { signedIn: boolean }) {
  return (
    <>
      <Stage signedIn={signedIn} />
      <Link href="/play" data-testid="sanctuary-back" aria-label="Back to Play"
        className="fixed left-3 top-3 z-30 inline-flex min-h-[44px] min-w-[44px] items-center gap-1 rounded-full bg-black/60 px-3 text-base font-bold text-white">
        <ChevronLeft aria-hidden className="h-5 w-5" /> Play
      </Link>
    </>
  );
}
