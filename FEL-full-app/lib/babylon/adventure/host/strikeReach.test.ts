// lane/open-fire: which strikes the two strike buttons can really make. Every string of light / heavy up to three presses, with every
// stick direction and every situation, the way the combat resolves a press: the stick strikes first (strings.ts stickStrike, lane/fight-moves:
// one table for both lanes since the join; dash.test.ts plays it in the running combat), else the string book.
import { expect, it } from 'vitest';
import { StringBook, type MoveOpts, type StickDir } from '../../core/HordeDynamics';
import { ADVENTURE_MOVES, pressString, STICK_STRIKES, stickStrike, throwStick, type StickWay, type StrikeInput } from '../combat/strings';

const WAYS: readonly StickWay[] = ['n', 'f', 'b', 's'];
const BUTTONS: readonly StrikeInput[] = ['light', 'heavy'];
const SITUATIONS: readonly MoveOpts[] = [{}, { air: true }, { airborne: true }, { close: true }, { afterDash: true }];

/** No press makes these from the book alone (combat.stickStrikesV1 at 0): they need the kick button, which the Adventure's hand does not have. */
const NO_WAY_IN = ['airHook', 'backSpin', 'kick', 'roundhouse', 'spinElbow', 'typhoon', 'uppercutLink', 'whirl'];

function reachable(byStick: boolean): Set<string> {
  const seen = new Set<string>();
  type Press = { kind: StrikeInput; way: StickWay; opts: MoveOpts };
  const last = (string: readonly Press[]): string => {
    const book = new StringBook(); let id = '';
    string.forEach((p, i) => {
      const now = i * 0.2, link = book.opensAt(now) ? 1 : book.history.length + 1;
      const s = byStick ? stickStrike(p.kind, p.way, { link, air: !!p.opts.air, airborne: !!p.opts.airborne, afterDash: !!p.opts.afterDash }) : null;
      id = (s ? throwStick(book, s, p.kind, now) : pressString(book, p.kind, (p.way === 's' ? 'n' : p.way) as StickDir, now, p.opts)).id;
    });
    return id;
  };
  const walk = (string: Press[]): void => {
    if (string.length) seen.add(last(string));
    if (string.length >= 3) return;
    for (const kind of BUTTONS) for (const way of WAYS) for (const opts of SITUATIONS) walk([...string, { kind, way, opts }]);
  };
  walk([]);
  return seen;
}
const missing = (byStick: boolean): string[] => { const seen = reachable(byStick); return Object.keys(ADVENTURE_MOVES).filter((id) => !seen.has(id)).sort(); };

it('every strike in the book has a way in, but for the listed ones', () => { expect(missing(false)).toEqual([...NO_WAY_IN].sort()); });
it('combat.stickStrikesV1 1: every strike in the book has a way in, on two buttons and the stick', () => {
  expect(missing(true)).toEqual([]);
  expect(STICK_STRIKES.map((s) => s.move).sort()).toEqual([...NO_WAY_IN].sort());
});
