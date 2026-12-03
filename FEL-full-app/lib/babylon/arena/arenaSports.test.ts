// PASS-3 (2026-12-02): the soccer 3v3's own arena tab, arena.soccer3v3Tab, OFF by default. With it off the arena's tabs, the mode
// each one mounts and what each posts are exactly as before; with it on (and arena.soccer on) a "Soccer 3v3" tab follows Soccer.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
const knob = vi.hoisted(() => ({ v: new Map<string, number>() }));
vi.mock('../../feel-panel/feel', () => ({ feel: (id: string, def: number) => knob.v.get(id) ?? def }));
afterEach(() => knob.v.clear());
import * as C from './arenaConfig';
import { ARENA_SESSION_KEY } from './arenaRun';
import { SOCCER_3V3, SOCCER_3V3_TAB, SPORTS, arenaSessionKeyOf, played, shownSports, sportOf } from './arenaSports';
import { FEEL_KNOB_BY_ID } from '../../feel-panel/knobs';
import { ARENA_MODE_ID } from '../modes/PhysicsArenaMode';
import { ARENA_3PT_MODE_ID } from '../modes/PhysicsArena3ptMode';
import { ARENA_3V3_MODE_ID } from '../modes/PhysicsArena3v3Mode';
import { ARENA_SOCCER_MODE_ID } from '../modes/PhysicsArenaSoccerMode';
import { ARENA_SOCCER_3V3_MODE_ID } from '../modes/PhysicsArenaSoccer3v3Mode';

const ids = () => shownSports().map((x) => x.id);
const BEFORE = [
  { id: 'hoops', mode: ARENA_MODE_ID, label: '1v1' },
  { id: 'threes', mode: ARENA_3V3_MODE_ID, label: '3v3' },
  { id: 'threepoint', mode: ARENA_3PT_MODE_ID, label: '3-Point' },
  { id: 'soccer', mode: ARENA_SOCCER_MODE_ID, label: 'Soccer' },
];

describe('arena.soccer3v3Tab: the switch', () => {
  it('ships OFF, with its feel-panel row (0/1, Physics arena)', () => {
    expect(C.ARENA_SOCCER_3V3_TAB).toBe(0);
    expect(C.arenaSoccer3v3TabOn()).toBe(false);
    expect(FEEL_KNOB_BY_ID.get('arena.soccer3v3Tab')).toMatchObject({ def: 0, min: 0, max: 1, step: 1, group: 'Physics arena', source: 'lib/babylon/arena/arenaConfig.ts ARENA_SOCCER_3V3_TAB' });
  });
  it('reads on at 1 only', () => {
    knob.v.set('arena.soccer3v3Tab', 1);
    expect(C.arenaSoccer3v3TabOn()).toBe(true);
    knob.v.set('arena.soccer3v3Tab', 0);
    expect(C.arenaSoccer3v3TabOn()).toBe(false);
  });
});

describe('switch OFF (the default): the arena exactly as before', () => {
  it('the same four tabs, in order, mounting the same modes', () => {
    expect(SPORTS.map((x) => ({ id: x.id, mode: x.mode, label: x.label }))).toEqual(BEFORE);
    expect(ids()).toEqual(['hoops', 'threes', 'threepoint', 'soccer']);
    expect(shownSports().map((x) => played(x).mode)).toEqual(BEFORE.map((x) => x.mode));
  });
  it('?sport=soccer3v3 is not reachable: it falls back to hoops, as any unknown sport does', () => {
    expect(sportOf('?sport=soccer3v3').id).toBe('hoops');
    expect(sportOf('?sport=nope').id).toBe('hoops');
    expect(sportOf('').id).toBe('hoops');
    expect(sportOf('?sport=soccer').id).toBe('soccer');
    expect(played(sportOf('?sport=soccer')).mode).toBe(ARENA_SOCCER_MODE_ID);
  });
  it('every tab posts under the same session key as before', () => {
    for (const x of shownSports()) expect(arenaSessionKeyOf(x), x.id).toBe(ARENA_SESSION_KEY[x.id as keyof typeof ARENA_SESSION_KEY]);
  });
  it('arena.soccer 0 still hides soccer (hoops only)', () => {
    knob.v.set('arena.soccer', 0);
    expect(ids()).toEqual(['hoops', 'threes', 'threepoint']);
    expect(sportOf('?sport=soccer').id).toBe('hoops');
  });
  it('arena.soccer3v3 1 still swaps what the Soccer tab plays, with no new tab', () => {
    knob.v.set('arena.soccer3v3', 1);
    expect(ids()).toEqual(['hoops', 'threes', 'threepoint', 'soccer']);
    expect(played(sportOf('?sport=soccer'))).toEqual(SOCCER_3V3);
    expect(sportOf('?sport=soccer3v3').id).toBe('hoops');
  });
});

describe('switch ON: the soccer 3v3 on its own tab', () => {
  it('a "Soccer 3v3" tab after Soccer, mounting the 3v3 with keepers; the 1v1 Soccer tab stays', () => {
    knob.v.set('arena.soccer3v3Tab', 1);
    expect(ids()).toEqual(['hoops', 'threes', 'threepoint', 'soccer', 'soccer3v3']);
    expect(sportOf('?sport=soccer3v3')).toBe(SOCCER_3V3_TAB);
    expect(played(sportOf('?sport=soccer3v3')).mode).toBe(ARENA_SOCCER_3V3_MODE_ID);
    expect(played(sportOf('?sport=soccer')).mode).toBe(ARENA_SOCCER_MODE_ID);
    expect(SOCCER_3V3_TAB.label).toBe('Soccer 3v3');
  });
  it('its games are not posted (no session key yet), as the arena.soccer3v3 swap', () => {
    knob.v.set('arena.soccer3v3Tab', 1);
    expect(arenaSessionKeyOf(SOCCER_3V3_TAB)).toBeNull();
  });
  it('needs arena.soccer too', () => {
    knob.v.set('arena.soccer3v3Tab', 1);
    knob.v.set('arena.soccer', 0);
    expect(ids()).toEqual(['hoops', 'threes', 'threepoint']);
    expect(sportOf('?sport=soccer3v3').id).toBe('hoops');
  });
});

describe('the page reads its tabs from arenaSports', () => {
  const src = readFileSync(join(process.cwd(), 'app/play/arena/stage.tsx'), 'utf8');
  it('stage.tsx has no tab table of its own', () => {
    expect(src).toMatch(/from '@\/lib\/babylon\/arena\/arenaSports'/);
    expect(src).not.toMatch(/const SPORTS = \[/);
    expect(src).not.toMatch(/function sportOf\(/);
  });
  it('a tab with no session key never posts', () => {
    expect(src).toMatch(/const key = arenaSessionKeyOf\(sport\);/);
    expect(src).toMatch(/const posting = key !== null && signedIn && xpOn\(\)/);
  });
});
