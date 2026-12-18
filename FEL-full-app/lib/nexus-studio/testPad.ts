// lane/made-mp (WORLD-LOCATIONS-SPEC §4e, "Testing without friends: the test pad"). The maker plays a multiplayer draft alone:
//   - BOT PLAYERS in the extra seats (modeBot.ts createSeatBot: walks its aim to a target and presses the action);
//   - A SECOND LOCAL PLAYER on the same screen: a second set of keys, a second gamepad, or a party pad (Controller Link,
//     lib/controller-link/modeBridge.ts toMadeSeat) — every one of them becomes the same seat input;
//   - (the two-tab loopback against a local netd is the probe's: scripts/probes/made-mp/, lib/net/madeGame.ts).
//
// Pure: no DOM, no Babylon, no network. The page feeds it the keys and pads it reads and a dt; it runs the host's match
// (modeMatch.ts). Practice only, like every made game: nothing is posted, nothing is kept.

import { modeSeats, type StudioModeDef } from './modeDef';
import { createMadeMatch, type MadeMatch, type MatchResult, type MatchSnapshot } from './modeMatch';
import { createSeatBot } from './modeBot';

/** Who sits in a seat on the test pad (`pad`: a party-room pad past the first two, Stage A). */
export type PadSeatKind = 'maker' | 'local2' | 'pad' | 'bot' | 'empty';

export interface TestPadOptions {
  /** a second local player in seat 2 (a second gamepad, the second keys, or a party pad) */
  local2?: boolean;
  /** bots in every seat nobody sits in (default on) */
  bots?: boolean;
  /** how many seats to fill (default the def's players.max) */
  seats?: number;
  /** the party room (Stage A): this many seats are pads on this screen (the first two are the maker's and player 2's) */
  pads?: number;
}

/** The seats of a test-pad match: the maker first, then the local player 2 when asked, then bots (or empty seats). */
export function testPadSeats(def: StudioModeDef, o: TestPadOptions = {}): PadSeatKind[] {
  const max = modeSeats(def).max;
  const n = Math.max(1, Math.min(max, Math.round(o.seats ?? max)));
  const out: PadSeatKind[] = ['maker'];
  const pads = Math.max(0, Math.round(o.pads ?? 0));
  for (let i = 1; i < n; i++) out.push(i === 1 && (o.local2 || pads > 1) ? 'local2' : i < pads ? 'pad' : o.bots === false ? 'empty' : 'bot');
  return out;
}

/** One seat's input for a frame: where the reticle moves (board metres per second, from a stick or keys), or where it is (a pointer),
 *  and the presses since the last frame. */
export interface SeatInput { vel?: [number, number]; at?: [number, number]; presses?: number }

/** How fast keys and sticks move the reticle (board metres per second). assumption: (flagged) a new number: crosses the 7.3 m goal
 *  mouth in about two seconds, like a cursor; the owner tunes it on the pad. */
export const AIM_SPEED = 3.6;

/** The second local player's keys (the first plays on the arrows / WASD and Space, the page's own). */
export const P2_KEYS = { up: 'KeyI', left: 'KeyJ', down: 'KeyK', right: 'KeyL', press: 'Enter' } as const;
export const P1_KEYS = { up: ['ArrowUp', 'KeyW'], left: ['ArrowLeft', 'KeyA'], down: ['ArrowDown', 'KeyS'], right: ['ArrowRight', 'KeyD'], press: ['Space'] } as const;

/** Held keys → a reticle velocity for one player's key set. */
export function keysToVel(held: ReadonlySet<string>, keys: { up: string | readonly string[]; left: string | readonly string[]; down: string | readonly string[]; right: string | readonly string[] }): [number, number] {
  const on = (k: string | readonly string[]) => (typeof k === 'string' ? held.has(k) : k.some((x) => held.has(x)));
  return [((on(keys.right) ? 1 : 0) - (on(keys.left) ? 1 : 0)) * AIM_SPEED, ((on(keys.up) ? 1 : 0) - (on(keys.down) ? 1 : 0)) * AIM_SPEED];
}

/** A gamepad's left stick (deadzoned) → a reticle velocity; its A button is the press (edge-detected by the caller). */
export function stickToVel(x: number, y: number, dead = 0.18): [number, number] {
  const m = Math.hypot(x, y);
  if (!Number.isFinite(m) || m < dead) return [0, 0];
  return [x * AIM_SPEED, -y * AIM_SPEED];
}

export interface TestPadRun {
  readonly seats: readonly PadSeatKind[];
  readonly match: MadeMatch;
  /** One frame: local seats' input applied, bots decide, the match advances by dt. */
  step(dt: number, input: ReadonlyMap<number, SeatInput>): MatchSnapshot;
  readonly done: boolean;
  result(): MatchResult | null;
}

export function createTestPad(def: StudioModeDef, seed: number, o: TestPadOptions = {}): TestPadRun {
  const seats = testPadSeats(def, o);
  // empty seats are always the tail (testPadSeats): they stay free (a late joiner may take one when the def allows it)
  const active = seats.filter((k) => k !== 'empty').length;
  const match = createMadeMatch(def, { seed, seats: seats.length, active });
  const bots = seats.map((k, i) => (k === 'bot' ? createSeatBot(def, i) : null));
  return {
    seats, match,
    step(dt, input) {
      const s = match.snapshot();
      for (let i = 0; i < seats.length; i++) {
        const bot = bots[i];
        if (bot) { bot(s, match); continue; }
        const inp = input.get(i);
        if (!inp) continue;
        const me = s.seats[i];
        if (inp.at) match.aim(i, inp.at[0], inp.at[1]);
        else if (inp.vel && (inp.vel[0] || inp.vel[1])) match.aim(i, me.aim[0] + inp.vel[0] * dt, me.aim[1] + inp.vel[1] * dt);
        for (let k = 0; k < (inp.presses ?? 0); k++) match.press(i);
      }
      match.tick(dt);
      return match.snapshot();
    },
    get done() { return match.done; },
    result: () => match.result(),
  };
}
