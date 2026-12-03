// arenaSports — the Physics Arena's tabs (/play/arena?sport=): which sports are on show, the mode each one mounts, its key line,
// and the session key its games are saved under. Moved here out of app/play/arena/stage.tsx unchanged (PASS-3, 2026-12-02) so the
// tabs can be tested (app/ is outside vitest's includes), and the soccer 3v3's own tab added behind arena.soccer3v3Tab (OFF).

import { ARENA_MODE_ID } from '../modes/PhysicsArenaMode';
import { ARENA_3PT_MODE_ID } from '../modes/PhysicsArena3ptMode';
import { ARENA_3V3_MODE_ID } from '../modes/PhysicsArena3v3Mode';
import { ARENA_SOCCER_MODE_ID } from '../modes/PhysicsArenaSoccerMode';
import { ARENA_SOCCER_3V3_MODE_ID } from '../modes/PhysicsArenaSoccer3v3Mode';
import type { ArenaSessionKey } from '@/lib/sessions/arenaScore';
import { arenaSoccer3v3On, arenaSoccer3v3TabOn, arenaSoccerOn } from './arenaConfig';
import { ARENA_SESSION_KEY } from './arenaRun';

/** The arena's sports so far (docs/PHYSICS-ARENA-PLAN.md §5): `?sport=` picks one. */
export const SPORTS = [
  { id: 'hoops', mode: ARENA_MODE_ID, label: '1v1', keys: 'Move WASD · Sprint Shift · Shoot hold L, let go at the top · Jump J · Pass K · Reach I · Cross Q · View C' },
  { id: 'threes', mode: ARENA_3V3_MODE_ID, label: '3v3', keys: 'Move WASD · Sprint Shift · Shoot hold L · Jump J · Pass K (toward the stick) · Call for it / reach I · Cross Q · View C' },
  // look pass (LOOK-PASS-AUDIT finding 12 c): "3-Point" wrapped to two lines on an upright phone; there it reads "3PT"
  { id: 'threepoint', mode: ARENA_3PT_MODE_ID, label: '3-Point', short: '3PT', keys: 'Shoot hold L (or J), let go at the top of the jump · View C' },
  // plan §9 (arena.soccer): soccer 1v1 in the cage
  // (the keys: J is A, the pass; K is B and I is Y, both the tackle: InputBus KEYMAP)
  { id: 'soccer', mode: ARENA_SOCCER_MODE_ID, label: 'Soccer', keys: 'Move WASD · Sprint Shift · Shoot hold L, let go to strike · Pass hold J · Tackle K · Curl: the stick across the aim · View C' },
] as const;
/** plan §9 slice 2 (arena.soccer3v3): the Soccer tab plays 3v3 with keepers. Its games are not posted yet (its XP is a later step). */
export const SOCCER_3V3 = { mode: ARENA_SOCCER_3V3_MODE_ID, keys: 'Move WASD · Sprint Shift · Shoot hold L · Pass hold J (toward the stick) · Tackle K · Call for it I · Switch player Q · View C' };
/** PASS-3 (gameplay audit 2026-12-02, soccer P1: "Enable Arena Soccer 3v3 behind a knob, off by default"; arena.soccer3v3Tab): the
 *  soccer 3v3 with keepers on a tab of its own, after the Soccer tab, so the 1v1 and the 3v3 can both be played (arena.soccer3v3
 *  swaps what the Soccer tab plays instead). Shown only with arena.soccer too. Its games are not posted (no session key yet). */
export const SOCCER_3V3_TAB = { id: 'soccer3v3', mode: ARENA_SOCCER_3V3_MODE_ID, label: 'Soccer 3v3', short: 'S3v3', keys: SOCCER_3V3.keys } as const;
/** A tab: one of the sports, or the soccer 3v3's own tab. */
export type ArenaSport = (typeof SPORTS)[number] | typeof SOCCER_3V3_TAB;
/** The mode a sport mounts, and its key line. */
export const played = (x: ArenaSport): { mode: string; keys: string } => (x.id === 'soccer' && arenaSoccer3v3On() ? SOCCER_3V3 : x);
/** The tabs on show: soccer only with arena.soccer; the soccer 3v3's own tab only with arena.soccer and arena.soccer3v3Tab. */
export const shownSports = (): ArenaSport[] => {
  const shown: ArenaSport[] = SPORTS.filter((x) => x.id !== 'soccer' || arenaSoccerOn());
  if (arenaSoccerOn() && arenaSoccer3v3TabOn()) shown.push(SOCCER_3V3_TAB);
  return shown;
};
export function sportOf(search: string): ArenaSport {
  let id = 'hoops';
  try { id = new URLSearchParams(search).get('sport') ?? 'hoops'; } catch { /* hoops */ }
  return shownSports().find((x) => x.id === id) ?? SPORTS[0];
}
/** The session key a tab's games are saved under, or null: the soccer 3v3's own tab posts nothing yet (as arena.soccer3v3's swap). */
export function arenaSessionKeyOf(x: ArenaSport): ArenaSessionKey | null {
  return x.id === 'soccer3v3' ? null : ARENA_SESSION_KEY[x.id];
}
