/**
 * THE KICKS, WITH NO THIRD BUTTON (lane/open-fire). `combat.stickStrikes`, 0 as shipped (new feel: waits for a film and the owner).
 *
 * The string book has a kick button that the Adventure's hand never had, so eight of its 21 strikes could not be thrown by anybody
 * (host/strikeReach.test.ts). At 1, two stick moves reach them. "Back" is away from the foe, as for the special and the sweep:
 *
 *   LIGHT, stick back   is the kick button. On its own the back spin kick; inside a string whatever the book says a kick is there:
 *                       light, KICK = high kick · KICK, KICK = roundhouse · light, light, KICK = whirl · heavy, KICK, heavy = spinning elbow ·
 *                       KICK, light, heavy = spiral launcher · at a launched foe = air hook.
 *   HEAVY, stick back   as the SECOND press of a string is the uppercut that does not launch. First press: the special, as before.
 *                       Third press: the sweep, as before.
 * What an existing press loses: light with the stick back was a jab (a cross, a sweep) and is now a kick. In the player's own air nothing
 * changes. Players only: the bots' and the partner's strings are the ones they were tuned with.
 *
 * lane/fight-moves owns the book (strings.ts): the table is written up in docs/handoff/open-fire.md for them. Pure.
 */
import { MOVES, StringBook, type HordeMove, type MoveOpts, type StickDir } from '@/lib/babylon/core/HordeDynamics';
import { feel } from '@/lib/feel-panel/feel';

export const STICK_STRIKES = 0;
export const stickStrikesOn = (): boolean => feel('combat.stickStrikes', STICK_STRIKES) >= 0.5;

/** The books in a player's hands (combat/index marks them); every other fighter's strings are untouched. */
const players = new WeakSet<object>();
export const playersBook = (book: object): void => { players.add(book); };

/** What this press throws because of the stick, or null: the book's own answer stands. */
export function stickStrike(book: unknown, input: 'light' | 'heavy', dir: StickDir, now: number, opts: MoveOpts): HordeMove | null {
  if (dir !== 'b' || opts.airborne || !(book instanceof StringBook) || !players.has(book) || !stickStrikesOn()) return null;
  const opener = book.opensAt(now);
  if (input === 'light') return book.press('B', opener ? 'b' : 'n', now, opts);
  return !opener && book.history.length === 1 && !opts.air ? book.pressMove(MOVES.uppercutLink, 'Y', now) : null;
}
