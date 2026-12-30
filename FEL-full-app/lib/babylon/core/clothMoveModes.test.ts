// art.clothMove (trailing hems and sleeves) stays away from the dunk modes and the locked ones, whatever its switch says (lane/cloth-bar, 2026-12-29).
import { afterEach, describe, expect, it } from 'vitest';
import { resetFeelForTests, setFeelOverride, setFeelSession, setFeelUser } from '@/lib/feel-panel/feel';
import { MODES } from '../modes/registry';
import { LOCKED_MODES, isLockedMode } from '../scene/lookPolicy';
import { CLOTH_MOVE_STILL, clothMoveOn } from './clothSway';

const on = () => { setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothMove', 1); };
afterEach(() => resetFeelForTests());
describe('where the clothes may trail', () => {
  it('ships on (the owner, 2026-12-29, "Yes to the picks"), and at 0 it is off everywhere', () => { expect(clothMoveOn('onevone')).toBe(true); setFeelUser(true); setFeelSession(null); setFeelOverride('art.clothMove', 0); for (const m of Object.keys(MODES)) expect(clothMoveOn(m), m).toBe(false); });
  it('switched on, still off in the Dunk Contest, Dunk Duel, Karate Endless and every Physics Arena', () => {
    on(); const arenas = Object.keys(MODES).filter((m) => m.startsWith('physics_arena')); expect(arenas.length).toBeGreaterThanOrEqual(5); expect([...CLOTH_MOVE_STILL]).toEqual(['dunk', 'dunkduel']);
    for (const m of ['dunk', 'dunkduel', 'karate', ...LOCKED_MODES, ...arenas]) expect(clothMoveOn(m), m).toBe(false);
  });
  it('and on in every other mode, Karate VS and 1v1 among them', () => {
    on(); const rest = Object.keys(MODES).filter((m) => !isLockedMode(m) && !CLOTH_MOVE_STILL.has(m)); expect(rest).toEqual(expect.arrayContaining(['onevone', 'karate_vs']));
    for (const m of [...rest, 'karate-vs']) expect(clothMoveOn(m), m).toBe(true);
  });
});
