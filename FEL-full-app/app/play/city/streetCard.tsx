'use client';

// /play/city — lane/homes-cities (homes.city, ships 0): the card of a building made from a template, at its keeper: its real pages, one tap
// each; a page in a closed room is an "Opens soon" line. Its door has no card: it opens as you come, and you walk in (lib/homes/walkIn.ts).

import { Play } from 'lucide-react';
import { streetBuilding } from '@/lib/homes/cityStreet';
import { cityOpensSplit } from '@/lib/adventure/city/cityClosedRooms';
import { SoonLines } from './soonLines';

const base = (id: string): string => id.replace(/\.desk$/, '');
/** The building a walk-up id belongs to (its keeper). */
export const streetSpot = (id: string | null | undefined): string | null => (id?.endsWith('.desk') && streetBuilding(base(id)) ? base(id) : null);

const GOLD = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black';
const LINE = 'inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-fel-them/60 px-4 text-base font-bold text-white';

export function StreetCardBody({ spotId, signedIn, onOpen }: { spotId: string; signedIn: boolean; onOpen: (building: string, href: string, game: boolean) => void }) {
  const id = base(spotId), b = streetBuilding(id);
  if (!b) return null;
  const { open, soon } = cityOpensSplit(b.opens);
  return (
    <>
      <p data-testid="street-line" className="text-base text-fel-white-80">{b.line}</p>
      {open.map((o, i) => (
        <button key={o.href} type="button" data-testid={i ? `street-open-${i}` : 'street-open'} onClick={() => onOpen(id, o.href, !!o.game)} className={i ? LINE : GOLD}>
          {o.game && <Play aria-hidden className="h-4 w-4" />} {o.game && !signedIn ? `Sign in: ${o.label}` : o.label}
        </button>
      ))}
      <SoonLines soon={soon} />
    </>
  );
}
