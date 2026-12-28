'use client';

// /play/city — quality pass 13 (`city.peopleGreetLines`, ships 0): the one line a city person says, as a chip over them on the
// canvas (the mode places it: lib/adventure/city/cityReactView.ts; city-c10's name chips are drawn the same way). With the switch
// at 0 the mode never writes the store, so this draws nothing. Not a control: it cannot be tapped and takes no pointer.

import { useSyncExternalStore } from 'react';
import { cityPeopleUi, type PeopleLine as Line } from '@/lib/adventure/city/cityReact';

const NONE = (): Line | null => null;

export function PeopleLine({ on }: { on: boolean }) {
  const line = useSyncExternalStore(cityPeopleUi.subscribe, cityPeopleUi.getSnapshot, NONE);
  if (!on || !line) return null;
  const over = line.x !== null && line.y !== null;
  return (
    <div className="pointer-events-none absolute inset-0 z-[5]">
      <p role="status" aria-live="polite" data-testid="city-people-line" style={over ? { left: line.x ?? 0, top: line.y ?? 0 } : undefined}
        className={`absolute max-w-[16rem] rounded-2xl bg-fel-backdrop-75 px-3 py-1.5 text-center text-sm font-bold text-white ${over ? '-translate-x-1/2 -translate-y-full' : 'bottom-28 left-1/2 -translate-x-1/2'}`}>
        {line.who && <span className="text-fel-gold">{line.who}: </span>}{line.text}
      </p>
    </div>
  );
}
