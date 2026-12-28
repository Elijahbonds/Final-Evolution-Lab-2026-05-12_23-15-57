// lane/open-fire: which strikes the two strike buttons can really make. Every string of light / heavy up to four presses, with every
// stick direction and every situation, through the combat's own pressString. What stays out needs the book's kick button, which the
// Adventure's hand does not have.
import { afterEach, expect, it } from 'vitest';
import { setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { playersBook, STICK_STRIKES } from '../combat/stickStrikes';
import { StringBook, type MoveOpts, type StickDir } from '../../core/HordeDynamics';
import { ADVENTURE_MOVES, pressString, type StrikeInput } from '../combat/strings';

const DIRS: readonly StickDir[] = ['n', 'f', 'b'];
const BUTTONS: readonly StrikeInput[] = ['light', 'heavy'];
const SITUATIONS: readonly MoveOpts[] = [{}, { air: true }, { airborne: true }, { close: true }, { afterDash: true }];

afterEach(() => { setFeelOverride('combat.stickStrikes', STICK_STRIKES); setFeelUser(false); });

/** No press makes these with combat.stickStrikes at 0, as shipped; at 1 the stick does. */
const NO_WAY_IN = ['airHook', 'backSpin', 'kick', 'roundhouse', 'spinElbow', 'typhoon', 'uppercutLink', 'whirl'];

function reachable(): Set<string> {
  const seen = new Set<string>();
  const walk = (string: { kind: StrikeInput; dir: StickDir; opts: MoveOpts }[]): void => {
    if (string.length) { const book = new StringBook(); playersBook(book); let id = ''; string.forEach((p, i) => { id = pressString(book, p.kind, p.dir, i * 0.2, p.opts).id; }); seen.add(id); }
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

it('combat.stickStrikes 1: every strike in the book has a way in, on two buttons and the stick', () => {
  setFeelUser(true); setFeelSession(null); setFeelOverride('combat.stickStrikes', 1);
  const seen = reachable();
  expect(Object.keys(ADVENTURE_MOVES).filter((id) => !seen.has(id))).toEqual([]);
});

/** The table as agreed with lane/fight-moves: L light, H heavy, a small b = the stick pulled back. */
const TABLE: readonly [presses: string, move: string, air?: boolean][] = [
  ['Lb', 'backSpin'], ['L Lb', 'kick'], ['Lb Lb', 'roundhouse'], ['L L Lb', 'whirl'], ['Lb Lb Lb', 'whirl'], ['H Lb H', 'spinElbow'], ['Lb L H', 'typhoon'], ['Lb Lb H', 'typhoon'],
  ['L Hb', 'uppercutLink'], ['Lb', 'airHook', true],
  ['L L L', 'uppercut'], ['L L H', 'hammer'], ['L L Hb', 'sweep'], ['Hb', 'heavy'], ['L', 'jab'], ['H', 'heavy'],   // as before
];
const last = (presses: string, air = false, player = true): string => {
  const book = new StringBook(); if (player) playersBook(book);
  let id = '';
  presses.split(' ').forEach((p, i) => { id = pressString(book, p[0] === 'L' ? 'light' : 'heavy', p[1] === 'b' ? 'b' : 'n', i * 0.2, { air }).id; });
  return id;
};
it('the table', () => {
  setFeelUser(true); setFeelSession(null); setFeelOverride('combat.stickStrikes', 1);
  for (const [p, move, air] of TABLE) expect(last(p, air), p).toBe(move);
  expect(last('Lb', false, false)).toBe('jab');   // a bot's book is as it was
});
