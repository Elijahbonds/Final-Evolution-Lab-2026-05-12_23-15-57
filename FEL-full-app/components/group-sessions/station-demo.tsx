'use client';

// GROUP-SESSIONS (2026-12-29): the exercise demo on a station's card (plan section 16), on the library's own stage
// (components/library/exercise-stage.tsx: the athlete's own avatar doing the exercise). Which loop plays is the
// library's rule, asked through lib/group-sessions/stationDemo.ts. No clip is chosen or authored here.
//
// THE FALLBACK IS NEUTRAL: where the library has no faithful loop for the station's entry, where 3D is off on the
// device, or where the stage would not start, the card shows the station's name and one plain line, in the library's
// own words. It never shows a different movement and never an empty box.
//
// The stage is megabytes (Babylon and the body), so it is loaded only when this is drawn (next/dynamic, no server
// render), and the athlete's screen draws this only between sets: while the athlete is working, the camera's reader
// has the phone to itself (components/group-sessions/athlete-view.tsx).
import { useState } from 'react';
import dynamic from 'next/dynamic';
import { TYPE } from '@/lib/design/type';
import { heldGearOn } from '@/lib/library/heldGearKnob';
import { stationDemo } from '@/lib/group-sessions/stationDemo';
import type { Station } from '@/lib/group-sessions/template';

const ExerciseStage = dynamic(() => import('@/components/library/exercise-stage'), { ssr: false, loading: () => null });

const threeDisabled = typeof process !== 'undefined' && process.env.NEXT_PUBLIC_DISABLE_3D === '1';
const NO_MUSCLES = { primary: [], secondary: [] } as const;

/** The words on the card. All three are the exercise library's own (components/library/library-demo.tsx); none is new. */
export const DEMO_W = {
  tag: 'Demo',
  none: 'No 3D demo for this one yet.',
  off: '3D is off on this device.',
} as const;

export function StationDemo({ station }: { station: Station }) {
  const pick = threeDisabled ? null : stationDemo(station);
  const [state, setState] = useState<'loading' | 'ready' | 'failed'>('loading');
  const shown = pick !== null && state !== 'failed';
  return (
    <div data-gs-demo={shown ? state : 'none'} data-gs-demo-clip={pick?.clip ?? ''} className="relative h-full w-full overflow-hidden bg-fel-surface">
      {/* the stage says "Loading your athlete…" itself until its first moving frame */}
      {shown && pick && (
        <ExerciseStage view="demo" clip={pick.clip} hold={pick.hold} muscles={NO_MUSCLES} side="front" {...(heldGearOn() ? { equipment: pick.equipment } : {})} onState={setState} />
      )}
      {!shown && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1 p-3 text-center" role="note">
          <p className={`${TYPE.small} text-white`}>{station.name}</p>
          <p className={`${TYPE.small} text-fel-soft`}>{threeDisabled ? DEMO_W.off : DEMO_W.none}</p>
        </div>
      )}
      <span className={`${TYPE.label} pointer-events-none absolute bottom-2 left-2 rounded bg-fel-bg px-2 py-0.5 text-fel-soft`}>{DEMO_W.tag}</span>
    </div>
  );
}
