'use client';

// /play/city — lane/city-finish: the house's two small parts of the card.
//   EnterRoomButton  "Go inside" on a house card whose place has a room (city.houseRooms: Evolution Hall's wings, the Nexus Classroom
//                    and Help Desk; cityHouseRooms), as the arts card's own.
//   DailyCardLines   (§4c item 7 of docs/WORLD-LOCATIONS-SPEC.md) the daily card challenge on the Callboard. One featured
// card a day (GET /api/city/life's `daily`: a published card of a verified adult, CARD-SAFE-1, picked by the date), with its maker's
// own "Beat my card" link. Each button opens its page directly: the card page (/card/<slug>) or the challenge page (/c/<code>), whose
// rules are its own (48 hours, guest play, receipts). No daily card today: nothing is shown. Nothing is written anywhere.

import { DoorOpen, IdCard, Swords } from 'lucide-react';
import { cardHref, challengeHref, type DailyCityCard } from '@/lib/adventure/city/cityLifeLinks';

export function DailyCardLines({ daily, onOpen }: { daily: DailyCityCard | undefined; onOpen: (href: string) => void }) {
  if (!daily) return null;
  return (
    <div data-testid="city-daily-card" className="flex flex-col gap-2 rounded-lg border border-[#C9A46A]/60 p-2">
      <p className="text-sm font-bold text-fel-them">Today&apos;s card to beat</p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" data-testid="city-daily-card-open" onClick={() => onOpen(cardHref(daily.slug))}
          className="inline-flex min-h-[44px] min-w-0 items-center gap-2 rounded-xl border border-fel-wire-20 bg-white/[0.06] px-3 text-left text-sm font-bold leading-tight text-white">
          <IdCard aria-hidden className="h-4 w-4 shrink-0" style={{ color: daily.accent }} />
          <span className="min-w-0 truncate">{daily.displayName}</span>
        </button>
        <button type="button" data-testid="city-daily-card-beat" onClick={() => onOpen(challengeHref(daily.code))}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-3 text-sm font-bold text-black">
          <Swords aria-hidden className="h-4 w-4" /> Beat my card
        </button>
      </div>
    </div>
  );
}

export function EnterRoomButton({ onEnter }: { onEnter: () => void }) {
  return (
    <button type="button" data-testid="city-house-enter" onClick={onEnter}
      className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-fel-them/60 px-4 text-base font-bold text-white">
      <DoorOpen aria-hidden className="h-4 w-4" /> Go inside
    </button>
  );
}
