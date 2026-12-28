'use client';

// A piece of screen that ships behind a switch at 0 should cost a player nothing, its download included. `whenOn(on, load)` is
// that piece's stand-in: it draws nothing and asks for nothing until the switch reads on, and only then fetches the file.
//   on     the switch, read in the browser after the first paint (so the server's markup and the first paint agree) and again
//          whenever the feel panel changes
//   load   () => import('…').then((m) => m.Piece)
// A file that does not arrive (offline, an old tab) leaves the place empty; it never takes the page down with it.

import { Suspense, lazy, useSyncExternalStore, type ComponentType } from 'react';
import { subscribeFeel } from '@/lib/feel-panel/feel';

const OFF = (): boolean => false;

export function whenOn<P extends object>(on: () => boolean, load: () => Promise<ComponentType<P>>): (props: P) => JSX.Element | null {
  const Piece = lazy(() => load().then((c) => ({ default: c }), () => ({ default: (() => null) as ComponentType<P> }))) as unknown as ComponentType<P>;
  return function WhenOn(props: P) {
    return useSyncExternalStore(subscribeFeel, on, OFF) ? <Suspense fallback={null}><Piece {...props} /></Suspense> : null;
  };
}
