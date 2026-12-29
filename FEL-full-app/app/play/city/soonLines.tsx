'use client';

// /play/city: a door to a room that is not open (owner, decision card 2026-12-26: "Show 'Opens soon'"). The button's own words and
// the owner's phrase, as a line: no button, no link, nothing to press. lib/adventure/city/cityClosedRooms.ts decides which buttons.
import { DoorClosed } from 'lucide-react';
import { CITY_DOOR_SOON } from '@/lib/adventure/city/cityClosedRooms';

export function SoonLines({ soon }: { soon: ReadonlyArray<{ label: string }> }) {
  if (!soon.length) return null;
  return (
    <>
      {soon.map((o) => (
        <p key={o.label} data-testid="city-door-soon" role="status" className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-fel-wire-15 px-3 text-sm text-fel-white-70">
          <DoorClosed aria-hidden className="h-4 w-4 shrink-0" />
          <span className="min-w-0"><span className="font-bold text-fel-white-80">{o.label}</span>: {CITY_DOOR_SOON}</span>
        </p>
      ))}
    </>
  );
}
