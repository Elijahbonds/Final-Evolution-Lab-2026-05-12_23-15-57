'use client';

// lane/travel (travel.flow, 0): the touch deck's two extra verbs and the hint line for the ways of moving in the open world.
//   A  JUMP, never relabelled: a new label lets go of a held press (touch2k slotSig), and the jump held through the take-off is the climb.
//      What the next press does is in the hint line. (A tag over the button was tried: on a phone it lies on its neighbours.)
//   X  BOARD / OFF (D-pad down); while flying it readies the board for the landing
//   Y  DOWN, only while flying (L1)
// Everything reads the mode's own store (lib/adventure/travel/travel); with the knob at 0 the store stays empty and nothing changes.

import { useMemo, useSyncExternalStore } from 'react';
import { SLOT_COLOR, type VerbButton } from '@/lib/babylon/ui/modeVerbs';
import { travelUi, type TravelState } from '@/lib/adventure/travel/travel';

type Deck = Partial<Record<'A' | 'B' | 'X' | 'Y', Partial<VerbButton>>>;

/** Pure: what the deck shows for a way of moving (undefined: the deck as it is). `strikes` (world.showMoves on): on foot X and Y are the strikes and
 *  the board stays on the d-pad; flying, riding and beside the plane they are travel's. */
export function travelDeck(s: TravelState, strikes = false): Deck | undefined {
  if (!s.on || (strikes && s.way === 'foot' && s.plane !== 'near')) return undefined;
  const inPlane = s.way === 'plane', fly = s.way === 'fly' || inPlane || s.way === 'partner', riding = s.way === 'board' || s.way === 'bike';
  const deck: Deck = {};
  if (inPlane || s.plane === 'near') deck.X = { label: inPlane ? 'OUT' : 'PLANE', color: SLOT_COLOR.X, emit: { t: 'dpad', dir: 'down', pressed: true } };
  else if (s.way === 'partner' || (s.wing && !riding)) deck.X = { label: s.way === 'partner' ? 'OFF' : s.wing === 'here' ? 'RIDE' : 'CALL', color: SLOT_COLOR.X, emit: { t: 'dpad', dir: 'down', pressed: true } };
  else if (s.board || riding) deck.X = { label: riding ? 'OFF' : fly && s.ready ? 'READY' : 'BOARD', color: SLOT_COLOR.X, emit: { t: 'dpad', dir: 'down', pressed: true } };
  if (fly) deck.Y = { label: 'DOWN', color: SLOT_COLOR.Y, emit: { t: 'button', btn: 'L1', pressed: true } };
  return deck;
}

export type HintFor = 'pad' | 'keys' | 'touch';

/** Pure: the hint line. The deck names its own buttons, so a phone's line only says what JUMP does. */
export function travelHint(s: TravelState, on: HintFor): string {
  if (!s.on) return '';
  const jump = on === 'touch' ? 'JUMP' : on === 'pad' ? 'A' : 'Space', dash = on === 'touch' ? 'DASH' : on === 'pad' ? 'B' : 'Shift', hook = on === 'pad' ? 'R1' : 'E';
  if (s.kit?.wall) return `${jump} off the wall`;
  if (s.kit?.charge) return `${jump} now for a high jump`;
  if (s.kit?.hook && on !== 'touch' && s.plane !== 'near') return `${hook} hooks you up to the roof ahead · ${jump} twice to fly`;   // a phone has the button
  if (s.kit?.superJump && s.way === 'foot' && !s.air && !s.plane && !s.wing) return `${jump} twice to fly · hold ${dash} first to jump high`;
  if (s.way === 'plane' && s.plane) return s.plane === 'edge' ? 'No landing here' : 'Too short to land here';
  if (on === 'touch' && s.way === 'plane') return 'Stick to roll and turn, hold JUMP to climb';
  if (on === 'touch' && s.plane === 'near') return 'PLANE to get in';
  if (on === 'touch' && s.way === 'partner') return 'Hold JUMP to climb, OFF to fly beside it';
  if (on === 'touch' && s.wing && s.way === 'fly') return s.wing === 'here' ? 'RIDE to get on your partner' : 'CALL your partner';
  if (on === 'touch') return s.way === 'fly' ? 'Hold JUMP to climb' : s.air ? 'JUMP again to fly' : 'JUMP twice to fly';
  const pad = on === 'pad';
  const k = pad ? { jump: 'A', ride: 'D-pad down', down: 'L1', dash: 'B' } : { jump: 'Space', ride: '2', down: 'Q', dash: 'Shift' };
  if (s.way === 'plane') return `Hold ${k.jump} to lift and climb · ${k.down} down · hold ${k.dash} for power · ${k.ride} out`;
  if (s.plane === 'near') return `${k.ride} to get in the plane`;
  if (s.way === 'partner') return `${k.jump} up · ${k.down} down · hold ${k.dash} for speed · ${k.ride} off`;
  if (s.way === 'fly' && s.wing) return `${k.jump} up · ${k.down} down · hold ${k.dash} for speed · ${k.ride} ${s.wing === 'here' ? 'to ride your partner' : 'to whistle for your partner'}`;
  if (s.way === 'fly') return `${k.jump} up · ${k.down} down · hold ${k.dash} for speed${s.board ? ` · ${k.ride} ${s.ready ? 'board ready' : 'board for the landing'}` : ''}`;
  if (s.air) return `${k.jump} again to fly`;
  if (s.way !== 'foot') return `${k.jump} to jump · ${k.ride} to step off`;
  return `${k.jump} twice to fly${s.board ? ` · ${k.ride} for your board` : ''}`;
}

const useTravel = (): TravelState => useSyncExternalStore(travelUi.subscribe, travelUi.getSnapshot, travelUi.getSnapshot);

export function useTravelDeck(strikes = false): Deck | undefined {
  const s = useTravel();
  return useMemo(() => travelDeck(s, strikes), [s, strikes]);
}

/** `below`: under the page's own top row; the Coast's magic row holds the top of a sideways phone, so the line sits under it there. */
export function TravelHint({ on, below = false, press }: { on: HintFor; below?: boolean; /** sends a button press to the game: with it, a phone gets the hook's own button while a roof is in reach */ press?: (down: boolean) => void }) {
  const s = useTravel();
  if (!s.on) return null;
  return <>{on === 'touch' && press && s.kit?.hook && s.plane !== 'near' && (
    <button type="button" data-testid="travel-hook" onPointerDown={(e) => { e.preventDefault(); press(true); }} onPointerUp={() => press(false)} onPointerCancel={() => press(false)} onPointerLeave={() => press(false)}
      className="pointer-events-auto absolute bottom-[21rem] right-6 z-30 h-16 w-16 rounded-full border-2 border-fel-cyan bg-fel-backdrop-60 text-xs font-bold landscape:bottom-[13.5rem]">HOOK</button>)}
  <p data-testid="travel-hint" className={`pointer-events-none absolute left-1/2 z-20 -translate-x-1/2 whitespace-nowrap rounded-full bg-fel-backdrop-60 px-4 py-2 text-sm font-bold ${on === 'touch' ? (below ? 'top-[7.25rem] landscape:top-[10rem]' : 'top-[4.25rem]') : below ? 'bottom-24' : 'bottom-4'}`}>{travelHint(s, on)}</p></>;
}
