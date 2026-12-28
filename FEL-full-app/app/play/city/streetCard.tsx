'use client';

// /play/city — lane/homes-cities (homes.city, ships 0): the card of a building made from a template: at its door ("Go inside"), at its keeper
// (its real pages, one tap each; a page in a closed room is an "Opens soon" line), and at the way out.

import { DoorClosed, DoorOpen, Play } from 'lucide-react';
import { streetBuilding } from '@/lib/homes/cityStreet';
import { cityOpensSplit } from '@/lib/adventure/city/cityClosedRooms';
import { SoonLines } from './soonLines';

const base = (id: string): string => id.replace(/^room\./, '').replace(/\.(out|desk)$/, '');
/** The building a walk-up id belongs to (its door, its keeper, its way out). */
export const streetSpot = (id: string | null | undefined): string | null => (id && streetBuilding(base(id)) ? base(id) : null);

const GOLD = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black';
const LINE = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-fel-them/60 px-4 text-base font-bold text-white';

export function StreetCardBody({ spotId, signedIn, onOpen, onEnter, onExit }: { spotId: string; signedIn: boolean; onOpen: (building: string, href: string, game: boolean) => void; onEnter: (building: string) => void; onExit: () => void }) {
  const id = base(spotId), b = streetBuilding(id);
  if (!b) return null;
  if (spotId.startsWith('room.')) return <button type="button" data-testid="street-exit" onClick={onExit} className={GOLD}><DoorClosed aria-hidden className="h-4 w-4" /> Step outside</button>;
  const { open, soon } = cityOpensSplit(b.opens), door = spotId === id;
  return (
    <>
      <p data-testid="street-line" className="text-base text-fel-white-80">{b.line}</p>
      {door && <button type="button" data-testid="street-enter" onClick={() => onEnter(id)} className={GOLD}><DoorOpen aria-hidden className="h-4 w-4" /> Go inside</button>}
      {open.map((o, i) => (
        <button key={o.href} type="button" data-testid={i ? `street-open-${i}` : 'street-open'} onClick={() => onOpen(id, o.href, !!o.game)} className={door || i ? LINE : GOLD}>
          {o.game && <Play aria-hidden className="h-4 w-4" />} {o.game && !signedIn ? `Sign in: ${o.label}` : o.label}
        </button>
      ))}
      <SoonLines soon={soon} />
    </>
  );
}
