'use client';

// /play/city — lane/homes-cities (city.storeDoor, ships 0): the card at the Build Store's door. One button goes in. While the store is shut (its own
// server switch, or its own gate: app/play/city/page.tsx) the line says so and there is no button, so the door never opens on a missing page.

import { DoorOpen } from 'lucide-react';
import { STORE_CARD, STORE_HREF } from '@/lib/adventure/city/storeDoor';
import { cityPageOpen, citySoonLine } from '@/lib/adventure/city/cityClosedRooms';

export function StoreDoorCard({ open, onEnter }: { open: boolean; onEnter: (href: string) => void }) {
  return (
    <>
      <p data-testid="store-door-line" className="text-base text-fel-white-80">{STORE_CARD.line}</p>
      {open && cityPageOpen(STORE_HREF)
        ? <button type="button" data-testid="store-door-enter" onClick={() => onEnter(STORE_HREF)} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black"><DoorOpen aria-hidden className="h-5 w-5" /> {STORE_CARD.opens[0].label}</button>
        : <p data-testid="store-door-soon" className="rounded-xl border border-fel-wire-15 px-4 py-3 text-sm font-bold text-fel-white-80">{citySoonLine(STORE_CARD.name)}</p>}
    </>
  );
}
