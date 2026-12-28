// lane/open-fire: which strikes the two strike buttons can really make. Every string of light / heavy up to four presses, with every
// stick direction and every situation, through the combat's own pressString. What stays out needs the book's kick button, which the
// Adventure's hand does not have.
import { expect, it } from 'vitest';
import { StringBook, type MoveOpts, type StickDir } from '../../core/HordeDynamics';
import { ADVENTURE_MOVES, pressString, type StrikeInput } from '../combat/strings';

const DIRS: readonly StickDir[] = ['n', 'f', 'b'];
const BUTTONS: readonly StrikeInput[] = ['light', 'heavy'];
const SITUATIONS: readonly MoveOpts[] = [{}, { air: true }, { airborne: true }, { close: true }, { afterDash: true }];

/** No press makes these today: they need a third strike button (or a stick variant); a new way in takes its row out. */
const NO_WAY_IN = ['airHook', 'backSpin', 'kick', 'roundhouse', 'spinElbow', 'typhoon', 'uppercutLink', 'whirl'];

function reachable(): Set<string> {
  const seen = new Set<string>();
  const walk = (string: { kind: StrikeInput; dir: StickDir; opts: MoveOpts }[]): void => {
    if (string.length) { const book = new StringBook(); let id = ''; string.forEach((p, i) => { id = pressString(book, p.kind, p.dir, i * 0.2, p.opts).id; }); seen.add(id); }
    if (string.length >= 3) return;
    for (const kind of BUTTONS) for (const dir of DIRS) for (const opts of SITUATIONS) walk([...string, { kind, dir, opts }]);
  };
  walk([]);
  return seen;
}

it('every strike in the book has a way in, but for the listed ones', () => {
  const seen = reachable();
  expect(Object.keys(ADVENTURE_MOVES).filter((id) => !seen.has(id)).sort()).toEqual([...NO_WAY_IN].sort());
});
