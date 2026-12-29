'use client';

// /play/city — lane/city-c4a (phase 4 part A, the arts and the party; docs/WORLD-LOCATIONS-SPEC.md §6 phase 4, §5.3).
//   ArtsCardBody   an arts door's card: what it is, a drained line (its door still opens: owner pick 3), its games and pages one tap
//                  each (C3's card layout), and "Go inside" where the place has a room (city.artsRooms). Inside, the desk's ring shows
//                  the same card without "Go inside"; the way out's ring shows "Step outside".
//   useRoomFade    the short fade to black round going in and coming out (§5.3: "You enter through a door with a short fade"): the
//                  page goes dark, asks the mode (cityRooms.roomUi), and comes back up once the mode has moved you.
// The city is never a step in front: every button opens the page or the game directly, inside or out.

import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { DoorClosed, DoorOpen, Play } from 'lucide-react';
import { serviceOpens, type ServiceFlags } from '@/lib/adventure/city/cityServiceLinks';
import type { ArtsDoor } from '@/lib/adventure/city/cityArts';
import type { ArtsOpen } from '@/lib/adventure/city/cityArtsLinks';
import { roomUi } from '@/lib/adventure/city/interior/cityRooms';
import { cityOpensSplit } from '@/lib/adventure/city/cityClosedRooms';
import { SoonLines } from './soonLines';

/** The fade's length each way (ms). [TUNE] */
export const ROOM_FADE_MS = 220;

/** A card's buttons with these switches: a game reads "Play …" (as the shelf names it), a page its own words. A page in a room that
 *  is not open is not a button (owner 2026-12-26: "Show 'Opens soon'"): artsSoon lists those, and the card says so in a line. */
export function artsButtons(door: Pick<ArtsDoor, 'opens'>, flags: ServiceFlags): Array<ArtsOpen & { game: boolean; words: string }> {
  return cityOpensSplit(serviceOpens(door, flags)).open.map((o) => ({ ...o, game: !!o.mode, words: o.mode ? `Play ${o.label}` : o.label }));
}
/** The card's buttons whose room is closed today (lib/nav/rooms.ts): drawn as "<its words>: Opens soon", never as a button. */
export function artsSoon(door: Pick<ArtsDoor, 'opens'>, flags: ServiceFlags): ArtsOpen[] {
  return cityOpensSplit(serviceOpens(door, flags)).soon;
}

export function ArtsCardBody({ door, flags, signedIn, canEnter, onOpen, onEnter }: {
  door: Pick<ArtsDoor, 'line' | 'note' | 'isDrained' | 'drained' | 'opens'>; flags: ServiceFlags; signedIn: boolean; canEnter: boolean;
  onOpen: (o: { href: string; game: boolean }) => void; onEnter: () => void;
}) {
  const opens = artsButtons(door, flags);
  const soon = artsSoon(door, flags);
  return (
    <>
      <p data-testid="city-arts-line" className="text-base text-fel-white-80">{door.line}</p>
      {door.note && <p data-testid="city-arts-note" className="text-sm text-fel-white-70">{door.note}</p>}
      {door.isDrained && door.drained && <p data-testid="city-arts-drained" className="text-sm text-fel-white-70">{door.drained}</p>}
      <div className={`grid gap-2 ${opens.length > 2 ? 'grid-cols-2' : 'grid-cols-1'}`}>
        {opens.map((o, i) => (
          <button key={o.href} type="button" data-testid={i === 0 ? 'city-arts-open' : `city-arts-open-${i}`} onClick={() => onOpen(o)}
            className={`inline-flex min-h-[44px] min-w-0 items-center justify-center gap-1 rounded-xl bg-[#facc15] px-2 text-center text-sm font-bold leading-tight text-black ${i === 0 && opens.length % 2 === 1 && opens.length > 2 ? 'col-span-2' : ''}`}>
            {o.game && <Play aria-hidden className="h-4 w-4 shrink-0" />} {o.game && !signedIn ? `Sign in: ${o.words}` : o.words}
          </button>
        ))}
      </div>
      <SoonLines soon={soon} />
      {canEnter && (
        <button type="button" data-testid="city-arts-enter" onClick={onEnter}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-fel-them/60 px-4 text-base font-bold text-white">
          <DoorOpen aria-hidden className="h-4 w-4" /> Go inside
        </button>
      )}
    </>
  );
}

export function RoomExitBody({ name, onExit }: { name: string; onExit: () => void }) {
  return (
    <button type="button" data-testid="city-room-exit" onClick={onExit} className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-fel-them px-4 text-base font-bold text-black">
      <DoorClosed aria-hidden className="h-4 w-4" /> Step outside{name ? ` of ${name.replace(/ \(.*\)$/, '')}` : ''}
    </button>
  );
}

/** The fade round going in and out, and the room you are in (null: the street). */
export function useRoomFade(): { inside: string | null; dark: boolean; enter: (id: string) => void; exit: () => void } {
  const room = useSyncExternalStore(roomUi.subscribe, roomUi.getSnapshot, roomUi.getSnapshot);
  const [dark, setDark] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const first = useRef(true);
  // the mode moved you (in or out): come back up
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setDark(false), ROOM_FADE_MS / 2);
  }, [room.inside]);
  useEffect(() => () => { if (timer.current) clearTimeout(timer.current); }, []);
  const ask = (fn: () => void) => {
    setDark(true);
    if (timer.current) clearTimeout(timer.current);
    // after the fade, ask the mode; if it never answers (an unknown room), come back up anyway
    timer.current = setTimeout(() => { fn(); timer.current = setTimeout(() => setDark(false), ROOM_FADE_MS * 4); }, ROOM_FADE_MS);
  };
  return { inside: room.inside, dark, enter: (id) => ask(() => roomUi.enter(id)), exit: () => ask(() => roomUi.exit()) };
}

export function RoomFadeLayer({ dark }: { dark: boolean }) {
  return <div aria-hidden data-testid="city-room-fade" className={`pointer-events-none absolute inset-0 z-[25] bg-black transition-opacity ${dark ? 'opacity-100' : 'opacity-0'}`} style={{ transitionDuration: `${ROOM_FADE_MS}ms` }} />;
}
